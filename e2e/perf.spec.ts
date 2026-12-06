import { expect, test } from '@playwright/test';
import { installBot } from '../tools/autopilot.mjs';
import { collectErrors, perfReset, perfStats, waitForScene, world } from './helpers';

// Twenty seconds of the Match (whole shots: the busiest the scope gets) with the autopilot
// bot on the controls, measured by the app's own `__perf()`.
//
// The `perf` project runs Chromium with the frame-rate cap off (playwright.config.ts), so
// the sim ticks at its fixed 60 Hz in real time while the page renders as many frames as
// the machine can make. What is measured is the cost of a frame's JavaScript (its ticks
// plus its render pass), which does not depend on the host's display.
//
// Not a gate on speed: the bounds are loose (a 60 Hz frame is 16.7 ms; this measured about
// 0.6 ms locally), there to catch a frame that has become several times dearer. The numbers
// are printed (`PERF {...}`) and attached to the report.
const CI = !!process.env.CI;
const SECONDS = 20;
const WARMUP_MS = 2000;
/** Median over the run of each second's mean JavaScript per frame, ms. */
const MEDIAN_FRAME_MS = CI ? 12 : 8;
/** Share of frames whose JavaScript took over 50 ms (`SLOW_FRAME_MS` in src/debug/overlay.ts). */
const SLOW_FRAME_SHARE = 0.02;

test(`performance: ${SECONDS} s of the Match on autopilot`, async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await page.goto('/?mute&perf&save=all&seed=perf&lesson=match');
  await waitForScene(page, 'GameScene');
  await page.evaluate(installBot, { skill: 'expert' });

  // The first frames build the layers and the glyph caches: not what a string costs.
  await page.waitForTimeout(WARMUP_MS);
  const from = await world(page);
  await perfReset(page);
  // `__perf()` is the last whole second: one reading a second is every window once.
  const windows: number[] = [];
  for (let i = 0; i < SECONDS; i++) {
    await page.waitForTimeout(1000);
    const s = await perfStats(page);
    if (s.frame > 0) windows.push(s.frame);
  }
  const stats = await perfStats(page);
  const to = await world(page);

  const run = stats.run;
  windows.sort((a, b) => a - b);
  const median = windows[Math.floor(windows.length / 2)] ?? 0;
  const numbers = {
    seconds: SECONDS,
    shots: to.counted - from.counted,
    frames: run.frames,
    fps: +(run.frames / SECONDS).toFixed(1),
    ticksPerSecond: +(run.ticks / SECONDS).toFixed(1),
    medianFrameMs: +median.toFixed(3),
    meanFrameMs: +run.frame.toFixed(3),
    simMsPerTick: +run.sim.toFixed(3),
    renderMsPerFrame: +run.render.toFixed(3),
    frameMaxMs: +run.frameMax.toFixed(1),
    slowFrames: run.slowFrames,
    intervalMaxMs: +run.intervalMax.toFixed(1),
    particlesAtEnd: stats.particles,
  };
  console.log(`PERF ${JSON.stringify(numbers)}`);
  await testInfo.attach('perf.json', {
    body: JSON.stringify(numbers, null, 2),
    contentType: 'application/json',
  });

  // The bot really played, and the sim kept its 60 Hz.
  expect(to.phase).toBe('play');
  expect(numbers.shots, 'shots the bot fired').toBeGreaterThanOrEqual(2);
  expect(numbers.ticksPerSecond, 'sim ticks a second').toBeGreaterThan(50);
  expect(windows.length, 'one-second windows read').toBeGreaterThanOrEqual(SECONDS - 2);
  expect(median, 'median JavaScript per frame, ms').toBeLessThan(MEDIAN_FRAME_MS);
  expect(run.slowFrames / run.frames, 'share of frames over 50 ms').toBeLessThan(SLOW_FRAME_SHARE);
  expect(errors).toEqual([]);
});
