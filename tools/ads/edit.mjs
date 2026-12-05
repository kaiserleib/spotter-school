// Cuts capture.mjs clips into the ad videos:
//   node tools/ads/edit.mjs [rawDir] [outDir]      (dev server running, ffmpeg on PATH)
// Each cut is assembled at logical resolution (240x427) with captions in the game's
// own font, then exported per placement: 9:16, 1:1 and 16:9. Cut lengths are counted
// in beats of the music bed, so every cut lands on the beat.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { SLUG } from '../release/config.mjs';

const BASE = process.env.SHOT_URL ?? 'http://localhost:5141';
const RAW = process.argv[2] ?? 'store/ads/raw';
const OUT = process.argv[3] ?? 'store/ads';
const TMP = `${RAW}/_edit`;
const FPS = 60;
const W = 240;
const H = 427;

// PLACEHOLDER cut lists: the ad ticket replaces them. The bed's bpm is its song's.
const BED = { clip: 'bed', bpm: 120 };
const BEAT = (60 / BED.bpm) * FPS;

/** [clip, first frame, beats, caption?]. Frames are capture.mjs frame numbers (see each log.json). */
const LATE_RUSH = ['late', 60, 8, 'CATCH THE STARS'];
const EARLY = ['early', 120, 8, 'ONE THUMB'];
const END = 'end';
const title = (beats) => ['title', 0, beats, END];

const CUTS = {
  full: [LATE_RUSH, EARLY, ['late', 400, 4], title(8)],
  short: [LATE_RUSH, title(6)],
};

/** The pitch on the end card and the 16:9 side panel. */
const PITCH = ['PLAY FREE', 'NO ADS', 'IPHONE + ANDROID'];

const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });

/** Caption and logo PNGs, drawn in the page with the game's bitmap font and logo. */
async function renderCards(captions) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.goto(`${BASE}/?mute`);
  const cards = await page.evaluate(
    async ({ captions, pitch, W, H }) => {
      const [{ drawText }, { logoCanvas }] = await Promise.all([
        import('/src/gfx/font.ts'),
        import('/src/ui/index.ts'),
      ]);
      const canvas = (w, h) =>
        Object.assign(document.createElement('canvas'), { width: w, height: h });
      /** Text with a 1 px outline, so it reads over any footage. */
      const outlined = (ctx, str, x, y, scale, color) => {
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          drawText(ctx, str, x + dx * scale, y + dy * scale, {
            scale,
            align: 'center',
            color: '#080810',
            shadow: false,
          });
        }
        drawText(ctx, str, x, y, { scale, align: 'center', color, shadowColor: '#080810' });
      };
      const out = {};
      for (const text of captions) {
        const c = canvas(W, H);
        outlined(c.getContext('2d'), text, W / 2, 344, 2, '#ffd84a');
        out[text] = c.toDataURL();
      }
      // The end card's lines sit low on the title screen, clear of the logo.
      const end = canvas(W, H);
      outlined(end.getContext('2d'), `${pitch[0]}. ${pitch[1]}.`, W / 2, 350, 2, '#f8f8f8');
      outlined(end.getContext('2d'), pitch[2], W / 2, 376, 1, '#9fd0ff');
      out.end = end.toDataURL();
      // 16:9 side panels: the logo, and the same pitch stacked.
      out.logo = logoCanvas().toDataURL();
      const p = canvas(140, 76);
      outlined(p.getContext('2d'), pitch[0], 70, 4, 2, '#ffd84a');
      outlined(p.getContext('2d'), pitch[1], 70, 34, 2, '#f8f8f8');
      outlined(p.getContext('2d'), pitch[2], 70, 62, 1, '#9fd0ff');
      out.pitch = p.toDataURL();
      return out;
    },
    { captions, pitch: PITCH, W, H },
  );
  await browser.close();
  const files = {};
  let n = 0;
  for (const [key, url] of Object.entries(cards)) {
    files[key] = `${TMP}/card-${n++}.png`;
    writeFileSync(files[key], Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  }
  return files;
}

/** One cut at logical resolution: lossless video plus the mixed soundtrack. */
function assemble(name, cuts, cards, captioned) {
  const args = [];
  const fc = [];
  const vs = [];
  const as = [];
  let frame = 0;
  let beats = 0;
  const overlays = [];
  cuts.forEach(([clip, from, nBeats, caption], i) => {
    // Round the running total, not each cut, so the cuts never drift off the beat.
    beats += nBeats;
    const n = Math.round(beats * BEAT) - frame;
    const dur = n / FPS;
    args.push(
      '-framerate',
      String(FPS),
      '-start_number',
      String(from),
      '-i',
      `${RAW}/${clip}/%05d.png`,
    );
    fc.push(`[${2 * i}:v]trim=end_frame=${n},setpts=PTS-STARTPTS,format=rgb24[v${i}]`);
    const wav = `${RAW}/${clip}/audio.wav`;
    if (existsSync(wav)) {
      args.push('-ss', (from / FPS).toFixed(4), '-t', dur.toFixed(4), '-i', wav);
      // A few ms of fade either side keeps the cuts from clicking.
      fc.push(
        `[${2 * i + 1}:a]apad,atrim=end=${dur},afade=t=in:d=0.008,afade=t=out:st=${(dur - 0.012).toFixed(4)}:d=0.012[a${i}]`,
      );
    } else {
      args.push('-f', 'lavfi', '-t', dur.toFixed(4), '-i', 'anullsrc=r=48000:cl=stereo');
      fc.push(`[${2 * i + 1}:a]anull[a${i}]`);
    }
    vs.push(`[v${i}]`);
    as.push(`[a${i}]`);
    if (caption && (captioned || caption === END)) {
      // Captions arrive a beat into the cut, once the eye has found the action.
      const lead = caption === END ? 0.5 : BEAT / FPS / 2;
      overlays.push({ file: cards[caption], a: frame / FPS + lead, b: (frame + n) / FPS });
    }
    frame += n;
  });
  const total = frame / FPS;
  const base = 2 * cuts.length;
  fc.push(`${vs.join('')}concat=n=${cuts.length}:v=1:a=0[vcat]`);
  fc.push(`${as.join('')}concat=n=${cuts.length}:v=0:a=1,volume=-4dB[sfx]`);
  let last = 'vcat';
  overlays.forEach((o, k) => {
    args.push('-i', o.file);
    fc.push(
      `[${last}][${base + k}:v]overlay=enable='between(t,${o.a.toFixed(3)},${o.b.toFixed(3)})'[ov${k}]`,
    );
    last = `ov${k}`;
  });
  args.push('-t', total.toFixed(4), '-i', `${RAW}/${BED.clip}/audio.wav`);
  const bed = base + overlays.length;
  fc.push(`[${bed}:a]volume=9dB,afade=t=out:st=${(total - 1).toFixed(3)}:d=1[bed]`);
  fc.push(
    `[sfx][bed]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]`,
  );
  const master = `${TMP}/${name}.mkv`;
  ff([
    ...args,
    '-filter_complex',
    fc.join(';'),
    '-map',
    `[${last}]`,
    '-map',
    '[aout]',
    '-c:v',
    'libx264rgb',
    '-qp',
    '0',
    '-preset',
    'veryfast',
    '-r',
    String(FPS),
    '-c:a',
    'pcm_s16le',
    '-t',
    total.toFixed(4),
    master,
  ]);
  return master;
}

// Nearest-neighbor to an integer multiple first, then area-average down: crisp pixel
// edges at a non-integer scale. The frame behind 1:1 and 16:9 is the footage, blurred.
const sharp = (w, h, up) =>
  `scale=${W * up}:${H * up}:flags=neighbor,scale=${w}:${h}:flags=area,setsar=1`;
const backdrop = (w, h) =>
  `scale=${w}:-2:flags=bilinear,crop=${w}:${h},boxblur=24:2,eq=brightness=-0.22:saturation=1.15`;
const FORMATS = {
  '9x16': { fc: `[0:v]${sharp(1080, 1922, 9)},crop=1080:1920[v]` },
  '1x1': {
    fc: `[0:v]split[a][b];[a]${backdrop(1080, 1080)}[bg];[b]${sharp(608, 1080, 5)}[fg];[bg][fg]overlay=(W-w)/2:0[v]`,
  },
  '16x9': {
    side: true,
    fc:
      `[0:v]split[a][b];[a]${backdrop(1920, 1080)}[bg];[b]${sharp(608, 1080, 5)}[fg];` +
      `[1:v]scale=iw*3:ih*3:flags=neighbor[logo];[2:v]scale=iw*3:ih*3:flags=neighbor[pitch];` +
      `[bg][fg]overlay=(W-w)/2:0[m];[m][logo]overlay=328-w/2:(H-h)/2[n];[n][pitch]overlay=1592-w/2:(H-h)/2[v]`,
  },
};

function exportFormat(master, file, format, cards) {
  const f = FORMATS[format];
  ff([
    '-i',
    master,
    ...(f.side ? ['-i', cards.logo, '-i', cards.pitch] : []),
    '-filter_complex',
    f.fc,
    '-map',
    '[v]',
    '-map',
    '0:a',
    '-c:v',
    'libx264',
    '-crf',
    '15',
    '-preset',
    'slow',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(FPS),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    file,
  ]);
  console.log(file);
}

mkdirSync(TMP, { recursive: true });
mkdirSync(OUT, { recursive: true });
const captions = [
  ...new Set(
    Object.values(CUTS)
      .flat()
      .map((c) => c[3])
      .filter((c) => c && c !== END),
  ),
];
const cards = await renderCards(captions);
const only = process.env.AD_ONLY;
for (const [name, cuts] of Object.entries(CUTS)) {
  if (only && only !== name) continue;
  const master = assemble(name, cuts, cards, true);
  for (const format of Object.keys(FORMATS)) {
    exportFormat(master, `${OUT}/${SLUG}-${name}-${format}.mp4`, format, cards);
  }
  // The same cut without mid-roll captions, to test against.
  const clean = assemble(`${name}-clean`, cuts, cards, false);
  exportFormat(clean, `${OUT}/${SLUG}-${name}-9x16-clean.mp4`, '9x16', cards);
}
