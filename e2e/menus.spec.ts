import { expect, test } from '@playwright/test';
import {
  activeRifle,
  answerQuestion,
  collectErrors,
  itemIds,
  pausePoint,
  sceneField,
  tapItem,
  waitForAsk,
  waitForScene,
  world,
  type RifleProbe,
} from './helpers';

async function pause(page: Parameters<typeof pausePoint>[0]): Promise<void> {
  const at = await pausePoint(page);
  await page.touchscreen.tap(at.x, at.y);
  await waitForScene(page, 'PauseOverlay');
}

/** Taps a string on the course that should not start, and checks that it didn't. */
async function tapLocked(page: Parameters<typeof tapItem>[0], id: string): Promise<void> {
  await tapItem(page, 'CourseScene', id);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.visibilityState)).toBe('visible');
  await waitForScene(page, 'CourseScene');
}

test('menus: the title leads to every screen, and each leads back', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid');
  await waitForScene(page, 'TitleScene');
  expect(await itemIds(page)).toEqual(['play', 'hunt', 'rifle', 'card', 'stats', 'settings']);

  await tapItem(page, 'TitleScene', 'play');
  await waitForScene(page, 'CourseScene');
  await tapItem(page, 'CourseScene', 'back');

  await tapItem(page, 'TitleScene', 'hunt');
  await waitForScene(page, 'HuntScene');
  await tapItem(page, 'HuntScene', 'back');

  await tapItem(page, 'TitleScene', 'rifle');
  await waitForScene(page, 'RifleScene');
  await tapItem(page, 'RifleScene', 'back');

  await tapItem(page, 'TitleScene', 'card');
  await waitForScene(page, 'CardScene');
  await tapItem(page, 'CardScene', 'back');

  await tapItem(page, 'TitleScene', 'stats');
  await waitForScene(page, 'StatsScene');
  await tapItem(page, 'StatsScene', 'back');

  await tapItem(page, 'TitleScene', 'settings');
  await waitForScene(page, 'SettingsOverlay');
  expect(await itemIds(page)).toEqual(expect.arrayContaining(['haptics', 'privacy', 'reset']));
  await tapItem(page, 'SettingsOverlay', 'done');
  await waitForScene(page, 'TitleScene');

  // The course's header is the rifle in use, and the dope card has a way to it too.
  await tapItem(page, 'TitleScene', 'play');
  await tapItem(page, 'CourseScene', 'rifle');
  await waitForScene(page, 'RifleScene');
  await tapItem(page, 'RifleScene', 'back');
  await tapItem(page, 'TitleScene', 'card');
  await tapItem(page, 'CardScene', 'rifle');
  await waitForScene(page, 'RifleScene');
  await tapItem(page, 'RifleScene', 'back');
  await waitForScene(page, 'TitleScene');
  expect(errors).toEqual([]);
});

test('the course for a new player: only the first string starts', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e');
  await tapItem(page, 'OnboardingScene', 'next');
  await tapItem(page, 'OnboardingScene', 'load-65-140');
  await tapItem(page, 'OnboardingScene', 'done');
  await tapItem(page, 'TitleScene', 'play');
  await waitForScene(page, 'CourseScene');
  const ids = await itemIds(page);
  // Cold Bore comes with unit 1's patch.
  expect(ids).not.toContain('coldbore');
  expect(ids).toEqual(expect.arrayContaining(['u1-open', 'u1-peek', 'u1-test', 'u2-open']));

  await tapLocked(page, 'u1-peek');
  await tapLocked(page, 'u1-test');
  await tapLocked(page, 'u2-open');
  await tapItem(page, 'CourseScene', 'u1-open');
  await waitForScene(page, 'GameScene');
  expect((await world(page)).lesson).toBe('u1-open');
  expect(errors).toEqual([]);
});

test('the course four units in: Cold Bore is there, and unit 5 opens one string at a time', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e');
  await tapItem(page, 'TitleScene', 'play');
  await waitForScene(page, 'CourseScene');
  expect(await itemIds(page)).toContain('coldbore');

  // Unit 5's card-open string is done, so PEEK is open and the Qualification still locked.
  await tapLocked(page, 'u5-test');
  await tapItem(page, 'CourseScene', 'u5-peek');
  await waitForScene(page, 'GameScene');
  expect((await world(page)).lesson).toBe('u5-peek');

  // Back on the course, Cold Bore starts a review of what is due.
  await pause(page);
  await tapItem(page, 'PauseOverlay', 'quit');
  await tapItem(page, 'CourseScene', 'coldbore');
  await waitForScene(page, 'GameScene');
  expect((await world(page)).lesson).toBe('coldbore');
  await waitForAsk(page);
  expect(errors).toEqual([]);
});

test('pause: resume, settings, restart and quit', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e&lesson=u1-open');
  await waitForScene(page, 'GameScene');
  expect((await answerQuestion(page)).right).toBe(true);
  expect((await world(page)).counted).toBe(1);

  await pause(page);
  expect(await itemIds(page)).toEqual(['resume', 'restart', 'settings', 'quit']);
  const frozen = await world(page);
  await page.waitForTimeout(300);
  expect((await world(page)).tick).toBe(frozen.tick);

  // Settings from inside a string can't reset the save under it.
  await tapItem(page, 'PauseOverlay', 'settings');
  await waitForScene(page, 'SettingsOverlay');
  expect(await itemIds(page)).not.toContain('reset');
  await tapItem(page, 'SettingsOverlay', 'done');
  await waitForScene(page, 'PauseOverlay');
  expect((await world(page)).tick).toBe(frozen.tick);

  await tapItem(page, 'PauseOverlay', 'resume');
  await waitForScene(page, 'GameScene');
  await expect.poll(async () => (await world(page)).tick).toBeGreaterThan(frozen.tick + 10);
  expect((await world(page)).counted).toBe(1);

  await pause(page);
  await tapItem(page, 'PauseOverlay', 'restart');
  await waitForScene(page, 'GameScene');
  await expect.poll(async () => (await world(page)).counted).toBe(0);
  expect((await world(page)).lesson).toBe('u1-open');
  await waitForAsk(page);

  await pause(page);
  await tapItem(page, 'PauseOverlay', 'quit');
  await waitForScene(page, 'CourseScene');
  expect(errors).toEqual([]);
});

test('the Match: a shot, then END MATCH from the pause menu shows the results', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e&lesson=match');
  await waitForScene(page, 'GameScene');
  const g = await answerQuestion(page);
  expect(g.hit).toBe(true);

  await pause(page);
  expect(await itemIds(page)).toEqual(['resume', 'restart', 'settings', 'end', 'quit']);
  await tapItem(page, 'PauseOverlay', 'end');
  await waitForScene(page, 'ResultsOverlay');
  const end = await world(page);
  expect(end.phase).toBe('over');
  expect(end.counted).toBe(1);
  expect(end.hits).toBe(1);
  expect(errors).toEqual([]);
});

test('the rifle screen: muzzle velocity typed on the pad changes the readout and the rifle', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid');
  await tapItem(page, 'TitleScene', 'rifle');
  await waitForScene(page, 'RifleScene');
  const before = await activeRifle(page);
  const readout = await sceneField<string>(page, 'readout');
  expect(readout.length).toBeGreaterThan(0);

  // A slower load than the one saved, a digit at a time.
  const mv = before.mv - 210;
  await tapItem(page, 'RifleScene', 'f-mv');
  await expect.poll(() => itemIds(page)).toContain('pad-enter');
  for (const d of String(mv)) await tapItem(page, 'RifleScene', `pad-d${d}`);
  expect(await sceneField<string>(page, 'entry')).toBe(String(mv));
  await tapItem(page, 'RifleScene', 'pad-enter');
  await expect.poll(() => itemIds(page)).toContain('f-mv');
  expect((await sceneField<RifleProbe>(page, 'draft')).mv).toBe(mv);
  // The readout is the solver's answer for the draft: a slower bullet needs more of both.
  const after = await sceneField<string>(page, 'readout');
  expect(after).not.toBe(readout);
  // Nothing is saved until the screen is left.
  expect((await activeRifle(page)).mv).toBe(before.mv);

  // Leaving with a change that moves the dope asks first: it resets what was learned.
  await tapItem(page, 'RifleScene', 'back');
  await expect.poll(() => itemIds(page)).toEqual(['keep', 'save', 'discard']);
  await tapItem(page, 'RifleScene', 'keep');
  await expect.poll(() => itemIds(page)).toContain('f-mv');
  await tapItem(page, 'RifleScene', 'back');
  await expect.poll(() => itemIds(page)).toEqual(['keep', 'save', 'discard']);
  await tapItem(page, 'RifleScene', 'save');
  await waitForScene(page, 'TitleScene');
  expect((await activeRifle(page)).mv).toBe(mv);
  expect(errors).toEqual([]);
});

test('the dope card: STEP changes the rows, and PRINT prints', async ({ page }) => {
  const errors = collectErrors(page);
  // The card prints from a hidden frame, so the stub goes into every frame of the page.
  await page.addInitScript(() => {
    window.print = () => {
      const top = window.top as unknown as { __printed?: number };
      top.__printed = (top.__printed ?? 0) + 1;
    };
  });
  const printed = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { __printed?: number }).__printed ?? 0);

  await page.goto('/?mute&save=mid');
  await tapItem(page, 'TitleScene', 'card');
  await waitForScene(page, 'CardScene');
  expect(await itemIds(page)).toEqual(expect.arrayContaining(['step', 'print', 'rifle', 'back']));
  const rows = async (): Promise<number> => (await sceneField<unknown[]>(page, 'rows')).length;
  const step = (): Promise<number> => sceneField<number>(page, 'step');

  const counts = [await rows()];
  const steps = [await step()];
  for (let i = 0; i < 2; i++) {
    await tapItem(page, 'CardScene', 'step');
    await expect.poll(step).not.toBe(steps[i]);
    steps.push(await step());
    counts.push(await rows());
  }
  // A finer step is more rows over the same ranges.
  expect(steps[1]).toBeLessThan(steps[0] as number);
  expect(steps[2]).toBeLessThan(steps[1] as number);
  expect(counts[1]).toBeGreaterThan(counts[0] as number);
  expect(counts[2]).toBeGreaterThan(counts[1] as number);
  // And round again to the first.
  await tapItem(page, 'CardScene', 'step');
  await expect.poll(step).toBe(steps[0]);
  expect(await rows()).toBe(counts[0]);

  expect(await printed()).toBe(0);
  await tapItem(page, 'CardScene', 'print');
  await expect.poll(printed).toBe(1);
  await tapItem(page, 'CardScene', 'back');
  await waitForScene(page, 'TitleScene');
  expect(errors).toEqual([]);
});
