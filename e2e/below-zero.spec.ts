import { expect, test, type Page } from '@playwright/test';
import { LESSON_TARGETS } from '../src/content/course';
import {
  activeRifle,
  angleText,
  answerQuestion,
  clicksFor,
  collectErrors,
  dialTo,
  itemIds,
  mirage,
  padKeys,
  pausePoint,
  sceneField,
  sceneName,
  shot,
  tapItem,
  tapKey,
  turretProbe,
  typeEntry,
  waitForGrade,
  waitForScene,
  waitForStep,
  world,
  type ShotProbe,
} from './helpers';

// A tester's report: ".223 77 gr, a 200 yd zero: my 100 dope is -1.75 and there is no way
// to put that in." The same rifle, set up by touch, and the 100 yd question answered down
// on the pad and on the turret. The number comes from the solver (`world.shot.truth`).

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

/** Answers questions right until one inside the zero range is on show, and returns it. */
async function playToBelowZero(page: Page): Promise<ShotProbe> {
  for (let n = 0; n < LESSON_TARGETS.open; n++) {
    const s = await waitForStep(page, 0);
    expect(s.kind).toBe('dope');
    if (s.truth.elev < 0) return s;
    expect((await answerQuestion(page)).right, `question ${n + 1}`).toBe(true);
  }
  throw new Error('no question inside the zero range came up');
}

test('a 200 yd zero: the 100 yd come-up is entered down, on the pad and on the turret', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e');
  await waitForScene(page, 'OnboardingScene');
  await tapItem(page, 'OnboardingScene', 'next');
  await tapItem(page, 'OnboardingScene', 'load-223-77');
  await tapItem(page, 'OnboardingScene', 'unit');
  await tapItem(page, 'OnboardingScene', 'done');
  await waitForScene(page, 'TitleScene');

  // The zero, on the rifle screen.
  await tapItem(page, 'TitleScene', 'rifle');
  await waitForScene(page, 'RifleScene');
  await tapItem(page, 'RifleScene', 'f-zero');
  await expect.poll(() => itemIds(page)).toContain('pad-enter');
  // The field opens holding the zero it has: cleared first.
  for (let i = 0; i < 4 && (await sceneField<string>(page, 'entry')) !== ''; i++) {
    await tapItem(page, 'RifleScene', 'pad-back');
  }
  for (const d of '200') await tapItem(page, 'RifleScene', `pad-d${d}`);
  expect(await sceneField<string>(page, 'entry')).toBe('200');
  await tapItem(page, 'RifleScene', 'pad-enter');
  await expect.poll(() => itemIds(page)).toContain('f-zero');
  await tapItem(page, 'RifleScene', 'back');
  // A rifle with nothing learned on it is saved without asking.
  await expect
    .poll(
      async () =>
        (await sceneName(page)) === 'TitleScene' || (await itemIds(page)).includes('save'),
    )
    .toBe(true);
  if ((await sceneName(page)) !== 'TitleScene') await tapItem(page, 'RifleScene', 'save');
  await waitForScene(page, 'TitleScene');
  const rifle = await activeRifle(page);
  expect(rifle).toMatchObject({ name: '.223 77 GR', scope: { unit: 'moa' } });
  expect((rifle as unknown as { zero: number }).zero).toBe(200);

  // 1. On the pad: the amount typed, the U/D key for the direction.
  await launch(page, 'u1-open');
  await waitForScene(page, 'GameScene');
  let s = await playToBelowZero(page);
  expect(s.truth.range).toBe(100);
  expect([s.unit, s.dial]).toEqual(['moa', false]);
  const amount = angleText(Math.abs(s.truth.elev), s.unit);
  const clicks = clicksFor(s.truth.elev, s.unit);
  expect(clicks).toBeGreaterThan(0);
  // The side key is live on an elevation, and starts up.
  expect((await padKeys(page)).find((k) => k.cmd === 'left')?.live).toBe(true);
  expect(s.side).toBe(1);
  let counted = (await world(page)).counted;
  await typeEntry(page, amount);
  await tapKey(page, 'left');
  await expect.poll(async () => (await shot(page)).side).toBe(-1);
  await tapKey(page, 'enter');
  let g = await waitForGrade(page, counted);
  expect([g.right, g.hit]).toEqual([true, true]);
  expect((await shot(page)).dialed).toBeCloseTo(s.truth.elev, 6);

  // Answered as a come-up instead, it misses high, and Mirage says which way it was.
  await launch(page, 'u1-open');
  await expect.poll(async () => (await world(page)).counted).toBe(0);
  s = await playToBelowZero(page);
  expect(s.truth.range).toBe(100);
  counted = (await world(page)).counted;
  await typeEntry(page, amount);
  await tapKey(page, 'enter');
  g = await waitForGrade(page, counted);
  expect([g.right, g.cause]).toEqual([false, 'elev']);
  expect(g.impactY).toBeGreaterThan(0);
  await expect.poll(async () => (await mirage(page))?.showing).toBe('correction');
  const said = (await mirage(page))?.text ?? '';
  expect(said).not.toContain('-');
  expect(said).toMatch(new RegExp(`D ${amount.replace('.', '\\.')} MOA|HIGH`));

  // 2. On the turret: INPUT to TURRETS under a pause, and the same string again.
  const at = await pausePoint(page);
  await page.touchscreen.tap(at.x, at.y);
  await waitForScene(page, 'PauseOverlay');
  await tapItem(page, 'PauseOverlay', 'settings');
  await waitForScene(page, 'SettingsOverlay');
  await tapItem(page, 'SettingsOverlay', 'input');
  await tapItem(page, 'SettingsOverlay', 'done');
  await waitForScene(page, 'PauseOverlay');
  await tapItem(page, 'PauseOverlay', 'resume');
  await waitForScene(page, 'GameScene');
  await launch(page, 'u1-open');
  await expect.poll(async () => (await world(page)).counted).toBe(0);
  s = await playToBelowZero(page);
  expect(s.dial).toBe(true);
  expect(await turretProbe(page)).toMatchObject({ kind: 'elev', live: true, clicks: 0 });
  counted = (await world(page)).counted;
  await dialTo(page, -clicks);
  const d = await shot(page);
  expect([d.entry, d.side, d.clicks]).toEqual([amount, -1, -clicks]);
  expect(d.dialed).toBeCloseTo(s.truth.elev, 6);
  await tapKey(page, 'enter');
  g = await waitForGrade(page, counted);
  expect([g.right, g.hit]).toEqual([true, true]);
  expect(errors).toEqual([]);
});
