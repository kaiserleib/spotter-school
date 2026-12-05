import { expect, test } from '@playwright/test';
import {
  collectErrors,
  elevText,
  pausePoint,
  probe,
  tapEntry,
  tapItem,
  waitForAsk,
  waitForScene,
  type WorldProbe,
} from './helpers';

// The app's spine, by touch: onboarding → title → course → a string (a question answered,
// pause and resume) and a string's end → results → retry. `?mute` keeps it silent,
// `?save=` keeps it off the stored save, `?seed=` makes every run the same deal.
// The full suite is the e2e ticket's (T26).

test('a stored save boots to the title without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid');
  await waitForScene(page, 'TitleScene');
  await tapItem(page, 'TitleScene', 'play');
  await waitForScene(page, 'CourseScene');
  expect(errors).toEqual([]);
});

test('a new player: onboarding in three taps, then the first string by touch', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e');
  await waitForScene(page, 'OnboardingScene');
  await tapItem(page, 'OnboardingScene', 'next');
  await tapItem(page, 'OnboardingScene', 'load-65-140');
  await tapItem(page, 'OnboardingScene', 'done');
  await tapItem(page, 'TitleScene', 'play');
  await tapItem(page, 'CourseScene', 'u1-open');
  await waitForScene(page, 'GameScene');

  const start = (await probe(page)) as WorldProbe;
  expect(start.phase).toBe('play');
  expect(start.lesson).toBe('u1-open');
  expect(start.counted).toBe(0);

  // The first question, answered with the card's own number: a hit.
  await waitForAsk(page);
  expect(((await probe(page)) as WorldProbe).kind).toBe('dope');
  await tapEntry(page, await elevText(page));
  await expect
    .poll(async () => ((await probe(page)) as WorldProbe).counted, { timeout: 10_000 })
    .toBe(1);
  expect(((await probe(page)) as WorldProbe).hits).toBe(1);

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

test('?lesson= and ?t= jump into a string; finishing shows results, and RETRY starts over', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e&lesson=u1-peek&t=11');
  await waitForScene(page, 'GameScene');
  const w = (await probe(page)) as WorldProbe;
  expect(w.lesson).toBe('u1-peek');
  expect(w.counted).toBe(11);
  await waitForAsk(page);
  await tapEntry(page, await elevText(page));
  await waitForScene(page, 'ResultsOverlay', 15_000);
  expect(((await probe(page)) as WorldProbe).phase).toBe('over');
  await tapItem(page, 'ResultsOverlay', 'retry');
  await waitForScene(page, 'GameScene');
  const again = (await probe(page)) as WorldProbe;
  expect(again.lesson).toBe('u1-peek');
  expect(again.counted).toBe(0);
  expect(errors).toEqual([]);
});
