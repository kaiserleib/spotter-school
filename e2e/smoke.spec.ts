import { expect, test } from '@playwright/test';
import {
  collectErrors,
  Finger,
  pausePoint,
  probe,
  tapItem,
  thumbPoint,
  waitForScene,
  type WorldProbe,
} from './helpers';

// Title → PLAY → a few seconds on the floating stick → pause and resume → the run
// ends → results, all by touch. `?mute` keeps it silent, `?save=fresh` keeps it off
// the stored save, `?seed=` makes every run the same game.
// PLACEHOLDER expectations: the e2e ticket rewrites the middle for the real game.
const URL = '/?mute&save=fresh&seed=e2e';

test('boots to the title without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute');
  await waitForScene(page, 'TitleScene');
  expect(errors).toEqual([]);
});

test('title to play: stick, pause and resume', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(URL);
  await tapItem(page, 'TitleScene', 'play');
  await waitForScene(page, 'GameScene');

  const start = (await probe(page)) as WorldProbe;
  expect(start.phase).toBe('play');
  expect(start.lives).toBe(3);

  // Left, then right, on the floating stick.
  const finger = await Finger.on(page);
  await finger.down(await thumbPoint(page));
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < 30; i++) {
    await finger.offset(i < 15 ? -60 : 60, 0);
    await page.waitForTimeout(100);
    const w = (await probe(page)) as WorldProbe;
    minX = Math.min(minX, w.playerX);
    maxX = Math.max(maxX, w.playerX);
  }
  await finger.up();
  expect(maxX - minX, 'player travel').toBeGreaterThan(60);
  expect(((await probe(page)) as WorldProbe).fallers, 'things are falling').toBeGreaterThan(0);

  // Pause from the HUD button: the sim stops. Resume: it runs again.
  const pause = await pausePoint(page);
  await page.touchscreen.tap(pause.x, pause.y);
  await waitForScene(page, 'PauseOverlay');
  const frozen = (await probe(page)) as WorldProbe;
  await page.waitForTimeout(400);
  expect(((await probe(page)) as WorldProbe).tick).toBe(frozen.tick);
  await tapItem(page, 'PauseOverlay', 'resume');
  await waitForScene(page, 'GameScene');
  await expect
    .poll(async () => ((await probe(page)) as WorldProbe).tick, { timeout: 5000 })
    .toBeGreaterThan(frozen.tick + 10);

  expect(errors).toEqual([]);
});

test('?t= jumps into the run; losing every life shows results, and RETRY starts over', async ({
  page,
}) => {
  const errors = collectErrors(page);
  // Two minutes in, the sky is full: an idle player is out of lives within half a minute.
  await page.goto(`${URL}&t=120`);
  await waitForScene(page, 'GameScene');
  expect(((await probe(page)) as WorldProbe).time).toBeGreaterThanOrEqual(120);
  await waitForScene(page, 'ResultsOverlay', 45_000);
  expect(((await probe(page)) as WorldProbe).lives).toBe(0);
  await tapItem(page, 'ResultsOverlay', 'retry');
  await waitForScene(page, 'GameScene');
  const again = (await probe(page)) as WorldProbe;
  expect(again.lives).toBe(3);
  expect(again.time).toBeLessThan(10);
  expect(errors).toEqual([]);
});
