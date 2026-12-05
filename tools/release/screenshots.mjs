// Store screenshots from the dev server: `npx vite --port 5141` then
// `node tools/release/screenshots.mjs [outDir]`. Dev flags (?t, ?god, ?save) and the
// `window.__scene` / `window.__game` hooks only exist in dev builds, which is why this
// doesn't run against `dist/`.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import process from 'node:process';
import { installBot } from '../autopilot.mjs';

const BASE = process.env.SHOT_URL ?? 'http://localhost:5141';
const OUT = process.argv[2] ?? 'store/screenshots';

// App Store 6.9" (1290x2796) and Play phone (1080x1920; Play rejects anything taller than 2:1).
const SIZES = {
  ios: { width: 430, height: 932 },
  android: { width: 360, height: 640 },
  // App Store 13" iPad (2048x2732).
  ipad: { width: 1024, height: 1366, scale: 2 },
};

/**
 * [name, query, seconds the bot plays before the shot | null for a menu].
 * PLACEHOLDER moments: `t=` jumps to a point in the run ("jump to moment"); the store
 * ticket lists the real game's photogenic ones (`level=`, `t=`, `save=all`).
 */
const SHOTS = [
  ['1-play', 't=40&god&save=all&seed=shot1', 6],
  ['2-late', 't=110&god&save=all&seed=shot2', 6],
  ['3-title', 'save=all', null],
];

const browser = await chromium.launch();
for (const [platform, { scale = 3, ...viewport }] of Object.entries(SIZES)) {
  // SHOT_PLATFORM=ipad retakes one platform's set.
  if (process.env.SHOT_PLATFORM && platform !== process.env.SHOT_PLATFORM) continue;
  mkdirSync(`${OUT}/${platform}`, { recursive: true });
  for (const [name, query, seconds] of SHOTS) {
    // SHOT_ONLY=title retakes just the shots whose name contains it.
    if (process.env.SHOT_ONLY && !name.includes(process.env.SHOT_ONLY)) continue;
    const ctx = await browser.newContext({
      viewport,
      deviceScaleFactor: scale,
      hasTouch: true,
      isMobile: true,
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('page error:', e.message));
    await page.goto(`${BASE}/?mute&${query}`);
    if (seconds === null) {
      await page.waitForFunction(() => window.__scene?.name() === 'TitleScene');
      await page.waitForTimeout(2500);
    } else {
      await page.waitForFunction(() => !!window.__game?.world);
      await page.evaluate(installBot, {});
      await page.waitForTimeout(seconds * 1000);
    }
    await page.screenshot({ path: `${OUT}/${platform}/${name}.png` });
    console.log(platform, name);
    await ctx.close();
  }
}
await browser.close();
