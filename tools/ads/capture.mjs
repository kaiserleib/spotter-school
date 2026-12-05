// Frame-exact gameplay capture for ad creative, from the dev server:
//   npx vite --port 5141
//   node tools/ads/capture.mjs <clip> [outDir]     (clips: see clips.mjs)
// The page's clock is virtual: every captured frame is exactly one 60 Hz display
// frame, so the footage never stutters however slow the capture is. Audio renders
// through an OfflineAudioContext stepped on the same clock, so it is sample-locked
// to the frames. The sim tests' god bot plays (tools/autopilot.mjs). Frames land as PNGs at
// logical resolution next to `audio.wav` and `log.json`; edit.mjs cuts and upscales.
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { installBot } from '../autopilot.mjs';
import { CLIPS } from './clips.mjs';

const BASE = process.env.SHOT_URL ?? 'http://localhost:5141';
const name = process.argv[2];
const OUT = process.argv[3] ?? 'store/ads/raw';
const clip = CLIPS[name];
if (!clip) {
  console.error(`clips: ${Object.keys(CLIPS).join(', ')}`);
  process.exit(1);
}

// 240x427 CSS px at DPR 1 makes the display canvas the logical buffer itself (9:16).
const W = 240;
const H = clip.h ?? 427;
const FPS = 60;
const pre = clip.pre ?? 0;
/** Boot and menus take a few seconds of page clock before the run starts. */
const BOOT_S = 12;

/** Runs in the page before any game code: rAF, timers, performance.now and audio on a stepped clock. */
function virtualClock({ seconds }) {
  let now = 0;
  let next = 1;
  let queue = new Map();
  const timers = new Map();
  window.requestAnimationFrame = (cb) => {
    queue.set(next, cb);
    return next++;
  };
  window.cancelAnimationFrame = (h) => queue.delete(h);
  // The music scheduler pumps from a timer; on the real clock it would fall behind the render.
  window.setTimeout = (cb, ms = 0, ...args) => {
    timers.set(next, { at: now + ms, cb, args });
    return next++;
  };
  window.clearTimeout = (h) => timers.delete(h);
  performance.now = () => now;

  const RATE = 48000;
  let ctx = null;
  let real = null;
  let rendered = null;
  let audioFrames = 0;
  const Offline = window.OfflineAudioContext;
  window.AudioContext = function () {
    ctx = new Offline(2, Math.ceil(RATE * seconds), RATE);
    real = { resume: ctx.resume.bind(ctx), suspend: ctx.suspend.bind(ctx) };
    // The game must see a live context and must not be able to un-pause the render itself.
    Object.defineProperty(ctx, 'state', { get: () => 'running' });
    ctx.resume = () => Promise.resolve();
    ctx.suspend = () => Promise.resolve();
    return ctx;
  };

  /** Renders audio up to the next frame boundary and holds there. */
  async function advanceAudio() {
    if (!ctx) return;
    audioFrames++;
    const held = real.suspend(audioFrames / 60);
    if (rendered === null) rendered = ctx.startRendering();
    else void real.resume();
    await held;
  }

  let shots = 0;
  window.__shots = () => shots;
  window.__audioTime = () => audioFrames / 60;
  window.__step = async (frames, grab, want = 'GameScene') => {
    const canvas = document.getElementById('game');
    const out = [];
    for (let i = 0; i < frames; i++) {
      await advanceAudio();
      now += 1000 / 60;
      for (const [h, t] of timers) {
        if (t.at > now) continue;
        timers.delete(h);
        t.cb(...t.args);
      }
      const run = queue;
      queue = new Map();
      for (const cb of run.values()) cb(now);
      if (!grab) continue;
      // The run ended (results screen): nothing more to film.
      const live = window.__scene?.name?.() === want;
      out.push(live ? canvas.toDataURL('image/png') : null);
      if (live) shots++;
    }
    return out;
  };

  /** Finishes the render and keeps [from, to) seconds as a 16-bit WAV for `__wavChunk`. */
  window.__finishAudio = async (from, to) => {
    if (!ctx || rendered === null) return 0;
    void real.resume();
    const buf = await rendered;
    const a = Math.floor(from * RATE);
    const n = Math.max(0, Math.min(buf.length, Math.floor(to * RATE)) - a);
    const bytes = new Uint8Array(44 + n * 4);
    const v = new DataView(bytes.buffer);
    const tag = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    tag(0, 'RIFF');
    v.setUint32(4, 36 + n * 4, true);
    tag(8, 'WAVEfmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 2, true);
    v.setUint32(24, RATE, true);
    v.setUint32(28, RATE * 4, true);
    v.setUint16(32, 4, true);
    v.setUint16(34, 16, true);
    tag(36, 'data');
    v.setUint32(40, n * 4, true);
    const l = buf.getChannelData(0);
    const r = buf.getChannelData(1);
    for (let i = 0; i < n; i++) {
      v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[a + i])) * 32767, true);
      v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[a + i])) * 32767, true);
    }
    window.__wav = bytes;
    return bytes.length;
  };
  window.__wavChunk = (off, len) => {
    const part = window.__wav.subarray(off, off + len);
    let s = '';
    for (let i = 0; i < part.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, part.subarray(i, i + 0x8000));
    }
    return btoa(s);
  };
}

/** Events worth finding again when choosing cut points (log.json). */
const LOG_EVENTS = ['runStarted', 'lifeLost', 'runOver'];

/** Clips carry effects only: the edit lays one unbroken song under the cuts. */
async function muteMusic() {
  const { getMixer } = await import('/src/audio/audio.ts');
  getMixer()?.music.disconnect();
}

/** A music bed: one song from its first beat, no game sounds. */
async function playBed(song) {
  const [audio, { getMixer }] = await Promise.all([
    import('/src/audio/index.ts'),
    import('/src/audio/audio.ts'),
  ]);
  audio.unlockAudio();
  // The page was loaded with ?mute so the title song stays out of the way until now.
  audio.setMuted(false);
  getMixer().sfx.disconnect();
  audio.stopMusic(0);
  audio.playSong(song);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
  // Menus show a keyboard hint on desktop; the ad is for phones.
  ...(clip.scene && { hasTouch: true, isMobile: true }),
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.addInitScript(virtualClock, { seconds: BOOT_S + pre + clip.len + 2 });
const seed = clip.seed ?? 'ad';
const run = clip.song || clip.scene ? '&mute' : `&god&t=${clip.t}`;
await page.goto(`${BASE}/?save=all&seed=${seed}${run}`);
const step = (n, grab = false) => page.evaluate(([k, g]) => window.__step(k, g), [n, grab]);
const scene = () => page.evaluate(() => window.__scene?.name?.() ?? '');
// rAF is ours, so Playwright's own polling can't be used to wait on the page.
const until = async (want) => {
  for (let i = 0; i < 40 && (await scene()) !== want; i++) {
    await step(20);
    await page.waitForTimeout(50);
    if (i % 2 === 1 && want === 'GameScene') await page.keyboard.press('Enter');
  }
  if ((await scene()) !== want) throw new Error(`never reached ${want} (at "${await scene()}")`);
};

const dir = `${OUT}/${name}`;
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

async function saveAudio(from, to) {
  const size = await page.evaluate(([a, b]) => window.__finishAudio(a, b), [from, to]);
  const parts = [];
  const CHUNK = 3 << 20;
  for (let off = 0; off < size; off += CHUNK) {
    const b64 = await page.evaluate(([o, n]) => window.__wavChunk(o, n), [off, CHUNK]);
    parts.push(Buffer.from(b64, 'base64'));
  }
  if (size > 0) writeFileSync(`${dir}/audio.wav`, Buffer.concat(parts));
}

if (clip.scene) {
  // A menu scene from its first frame (the title's logo drop), filmed as it boots.
  let shot = 0;
  for (let i = 0; i < 200 && shot < clip.len * FPS; i++) {
    const urls = await page.evaluate(([k, w]) => window.__step(k, true, w), [10, clip.scene]);
    for (const u of urls) {
      if (u === null || shot >= clip.len * FPS) continue;
      const file = `${dir}/${String(shot++).padStart(5, '0')}.png`;
      writeFileSync(file, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
    }
    if (shot === 0) await page.waitForTimeout(50);
  }
  console.log(name, `${shot} frames`);
  await browser.close();
  process.exit(0);
}

if (clip.song) {
  await until('TitleScene');
  await page.evaluate(playBed, clip.song);
  const from = await page.evaluate(() => window.__audioTime());
  for (let f = 0; f < clip.len * FPS; f += 120) await step(120);
  await saveAudio(from, from + clip.len);
  console.log(name, 'song', clip.song);
  await browser.close();
  process.exit(0);
}

// `?t=` boots straight into the run.
await until('GameScene');
await step(2);
// The context only exists after a gesture; a key press is one.
await page.keyboard.press('Shift');
await step(2);
await page.evaluate(muteMusic);
await page.evaluate(installBot, { skill: clip.skill ?? 'expert', events: LOG_EVENTS });

const total = Math.round((pre + clip.len) * FPS);
const first = Math.round(pre * FPS);
const cues = (clip.cues ?? []).map((c) => ({ ...c, f: Math.round(c.at * FPS), done: false }));
let shot = 0;
let audioFrom = 0;
for (let f = 0; f < total;) {
  for (const c of cues) {
    if (!c.done && f >= c.f) {
      c.done = true;
      await page.evaluate(`(${c.run})(window.__ad)`);
    }
  }
  const grab = f >= first;
  if (f === first) audioFrom = await page.evaluate(() => window.__audioTime());
  // Run up to the next cue (or the first recorded frame) in one call.
  const stop = Math.min(grab ? total : first, ...cues.filter((c) => !c.done).map((c) => c.f));
  const n = Math.max(1, Math.min(grab ? 30 : 120, stop - f));
  const urls = await step(n, grab);
  for (const u of urls) {
    if (u === null) continue;
    const file = `${dir}/${String(shot++).padStart(5, '0')}.png`;
    writeFileSync(file, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
  }
  f += n;
  if (urls.includes(null)) break;
}
await saveAudio(audioFrom, audioFrom + shot / FPS);
const log = await page.evaluate(() => window.__ad.log);
writeFileSync(`${dir}/log.json`, JSON.stringify({ t0: clip.t + pre, frames: shot, log }, null, 1));
console.log(name, `${shot} frames`, log.map((l) => `${l.ev}@${l.frame}`).join(' '));
if (shot === 0) process.exitCode = 1;
await browser.close();
