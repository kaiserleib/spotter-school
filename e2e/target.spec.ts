import { expect, test, type Page } from '@playwright/test';
import {
  angleText,
  collectErrors,
  itemIds,
  shot,
  tapEntry,
  tapItem,
  tapNext,
  waitForGrade,
  waitForScene,
  waitForStep,
  world,
} from './helpers';

// The TARGET setting: the gauge bars are as big as the player says, and the impact on the
// bar is still the grade.

const SHOTS = process.env.TARGET_SHOTS;

function launch(page: Page, lessonId: string): Promise<void> {
  return page.evaluate(
    (lessonId) =>
      (
        window as unknown as {
          __scene: { flow: { launch(d: { lessonId: string; seed: string }): void } };
        }
      ).__scene.flow.launch({ lessonId, seed: 'e2e' }),
    lessonId,
  );
}

function barHeight(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (window as unknown as { __game: { world: { shot: { q: { plateH: number } } } } }).__game.world
        .shot.q.plateH,
  );
}

/** Types the come-up two clicks over (0.2 mil), and returns the grade. */
async function twoClicksOver(page: Page): Promise<{ right: boolean; hit: boolean }> {
  const s = await waitForStep(page, 0);
  expect(s.unit).toBe('mil');
  const counted = (await world(page)).counted;
  await tapEntry(page, angleText(s.truth.elev + 0.2, s.unit));
  return waitForGrade(page, counted);
}

test('TARGET in settings: two clicks out misses the standard bar and hits a 0.6 mil one', async ({
  page,
}, info) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e');
  await waitForScene(page, 'TitleScene');

  await launch(page, 'u1-open');
  await waitForScene(page, 'GameScene');
  await waitForStep(page, 0);
  expect(await barHeight(page)).toBeCloseTo(0.2, 3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-standard.png` });
  const miss = await twoClicksOver(page);
  expect(miss.hit).toBe(false);
  expect(miss.right).toBe(false);
  await tapNext(page);

  // Under a pause, like INPUT: it takes effect with the next question asked.
  await page.keyboard.press('Escape');
  await waitForScene(page, 'PauseOverlay');
  await tapItem(page, 'PauseOverlay', 'settings');
  await waitForScene(page, 'SettingsOverlay');
  expect(await itemIds(page)).toContain('target');
  await tapItem(page, 'SettingsOverlay', 'target');
  await tapItem(page, 'SettingsOverlay', 'target');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-settings.png` });
  await tapItem(page, 'SettingsOverlay', 'done');
  await waitForScene(page, 'PauseOverlay');
  await page.keyboard.press('Escape');
  await waitForScene(page, 'GameScene');

  // The question that was already up keeps its bar; the one after it is the new size.
  const s = await waitForStep(page, 0);
  if ((await barHeight(page)) < 0.5) {
    const counted = (await world(page)).counted;
    await tapEntry(page, angleText(s.truth.elev, s.unit));
    await waitForGrade(page, counted);
    await waitForStep(page, 0);
  }
  expect(await barHeight(page)).toBeCloseTo(0.6, 3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-big.png` });
  const hit = await twoClicksOver(page);
  expect(hit.hit).toBe(true);
  expect(hit.right).toBe(true);
  expect((await shot(page)).grade?.impactY).toBeCloseTo(0.2, 3);
  expect(errors).toEqual([]);
});
