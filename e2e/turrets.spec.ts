import { expect, test, type Page } from '@playwright/test';
import { LESSON_TARGETS } from '../src/content/course';
import {
  angleText,
  answerQuestion,
  clicksFor,
  collectErrors,
  dialTo,
  eventLog,
  itemIds,
  logEvents,
  padKeys,
  pausePoint,
  shot,
  stringLayout,
  swipeTurret,
  tapItem,
  tapKey,
  turretProbe,
  waitForGrade,
  waitForScene,
  waitForStep,
  world,
} from './helpers';

// The INPUT setting: angles dialed on a turret instead of typed. Every swipe here is a
// real touch drag across the drum, and every answer comes from `world.shot.truth`.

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

test('TURRETS in settings, then u1-open dialed by touch to the results', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e');
  await waitForScene(page, 'TitleScene');
  await tapItem(page, 'TitleScene', 'settings');
  await waitForScene(page, 'SettingsOverlay');
  expect(await itemIds(page)).toContain('input');
  await tapItem(page, 'SettingsOverlay', 'input');
  await tapItem(page, 'SettingsOverlay', 'done');
  await waitForScene(page, 'TitleScene');

  await launch(page, 'u1-open');
  await waitForScene(page, 'GameScene');
  const start = await world(page);
  expect(start.target).toBe(LESSON_TARGETS.open);
  await waitForStep(page, 0);
  await logEvents(page, 'sfx');
  await logEvents(page, 'haptic');

  for (let n = 1; n <= start.target; n++) {
    const s = await waitForStep(page, 0);
    expect(s.kind).toBe('dope');
    expect(s.dial, `shot ${n} is dialed`).toBe(true);
    const t = await turretProbe(page);
    expect(t).toMatchObject({ kind: 'elev', live: true, clicks: 0 });
    if (n === 1) {
      // The turret stands where the digits were: a drum, two nudges, and the pad's right column.
      const keys = await padKeys(page);
      expect(keys.map((k) => k.cmd)).toEqual(['back', 'card', 'zoom', 'left', 'right', 'enter']);
      for (const k of keys) expect(k.cssH, k.cmd).toBeGreaterThanOrEqual(44);
      const l = await stringLayout(page);
      const drum = l.parts.find((p) => p.id === 'turret');
      expect(drum).toBeDefined();
      expect(l.parts.map((p) => p.id)).not.toContain('key-d7');
      // It dials down through zero (a range inside the zero range): the side is its
      // direction, and ZERO brings it back.
      await swipeTurret(page, -8);
      expect((await turretProbe(page))?.clicks).toBe(-8);
      const below = await shot(page);
      expect([below.entry, below.side]).toEqual([angleText(0.8, s.unit), -1]);
      expect(below.dialed).toBeCloseTo(-0.8, 6);
      await tapKey(page, 'back');
      await expect.poll(async () => (await turretProbe(page))?.clicks).toBe(0);
      // On a turret step the arrow keys are the turret's, not the view's: one click, or ten.
      const clicks = async (): Promise<number | undefined> => (await turretProbe(page))?.clicks;
      await page.keyboard.press('ArrowRight');
      await expect.poll(clicks).toBe(1);
      await page.keyboard.press('Shift+ArrowUp');
      await expect.poll(clicks).toBe(11);
      await page.keyboard.press('ArrowDown');
      await expect.poll(clicks).toBe(10);
      await page.keyboard.press('Shift+ArrowLeft');
      await expect.poll(clicks).toBe(0);
      const after = await shot(page);
      expect([after.aimX, after.aimY]).toEqual([s.aimX, s.aimY]);
    }
    const want = clicksFor(s.truth.elev, s.unit);
    await dialTo(page, want);
    const dialed = await shot(page);
    // The entry line and the scope's readout follow the dial.
    expect(dialed.entry).toBe(angleText(s.truth.elev, s.unit));
    expect(dialed.dialed).toBeCloseTo(s.truth.elev, 6);
    const counted = (await world(page)).counted;
    await tapKey(page, 'enter');
    const g = await waitForGrade(page, counted);
    expect(g.right, `shot ${n}`).toBe(true);
    expect(g.hit, `shot ${n}`).toBe(true);
  }

  await waitForScene(page, 'ResultsOverlay');
  const end = await world(page);
  expect(end.counted).toBe(start.target);
  expect(end.hits).toBe(start.target);
  expect(end.misses).toBe(0);
  // The clicks were said: both sounds, and a haptic with each.
  const ids = (await eventLog<{ id: string }>(page, 'sfx')).map((e) => e.id);
  const clicks = ids.filter((id) => id === 'turret' || id === 'turret_mark');
  expect(ids).toContain('turret');
  expect(ids).toContain('turret_mark');
  const haptics = await eventLog<{ kind: string }>(page, 'haptic');
  expect(haptics.filter((h) => h.kind === 'light').length).toBeGreaterThanOrEqual(clicks.length);
  expect(errors).toEqual([]);
});

test('TURRETS picked in onboarding: a MOA wind dialed left, a flick, and back to the pad', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e');
  await waitForScene(page, 'OnboardingScene');
  await tapItem(page, 'OnboardingScene', 'next');
  await tapItem(page, 'OnboardingScene', 'load-308-175');
  // The scope step: a MOA scope, and its turrets to dial with.
  await tapItem(page, 'OnboardingScene', 'unit');
  await tapItem(page, 'OnboardingScene', 'input');
  await tapItem(page, 'OnboardingScene', 'done');
  await waitForScene(page, 'TitleScene');
  await launch(page, 'u7-open');
  await waitForScene(page, 'GameScene');

  // The reference wind comes from 3 or from 9: play until one is held left.
  let left = false;
  for (let n = 0; n < LESSON_TARGETS.open && !left; n++) {
    const s = await waitForStep(page, 0);
    expect(s.unit).toBe('moa');
    expect(s.kind).toBe('windDope');
    expect(s.dial).toBe(true);
    expect((await turretProbe(page))?.kind).toBe('wind');
    if (s.truth.wind >= 0) {
      expect((await answerQuestion(page)).right).toBe(true);
      continue;
    }
    left = true;
    // A flick spins on after the finger lifts, and stops on a click.
    await swipeTurret(page, 20, true);
    expect((await turretProbe(page))?.clicks).toBeGreaterThanOrEqual(20);
    await expect
      .poll(async () => {
        const a = (await turretProbe(page))?.clicks;
        await page.waitForTimeout(150);
        return (await turretProbe(page))?.clicks === a;
      })
      .toBe(true);
    expect((await shot(page)).side).toBe(1);
    // ZERO brings it back.
    await tapKey(page, 'back');
    await expect.poll(async () => (await turretProbe(page))?.clicks).toBe(0);

    // Through zero to the left: the finger goes right, and the scale with it.
    const want = -clicksFor(s.truth.wind, s.unit);
    expect(want).toBeLessThan(0);
    const counted = (await world(page)).counted;
    await dialTo(page, want);
    const d = await shot(page);
    expect(d.clicks).toBe(want);
    expect(d.side).toBe(-1);
    expect(d.entry).toBe(angleText(Math.abs(s.truth.wind), s.unit));
    await tapKey(page, 'enter');
    const g = await waitForGrade(page, counted);
    expect(g.right).toBe(true);
    expect(g.hit).toBe(true);
  }
  expect(left, 'a wind from 9 came up').toBe(true);

  // INPUT back to PAD under the pause menu: the question on screen keeps its turret, the
  // next one is typed.
  await waitForStep(page, 0);
  const at = await pausePoint(page);
  await page.touchscreen.tap(at.x, at.y);
  await waitForScene(page, 'PauseOverlay');
  await tapItem(page, 'PauseOverlay', 'settings');
  await waitForScene(page, 'SettingsOverlay');
  // TURRETS, BOTH, PAD: two taps round.
  await tapItem(page, 'SettingsOverlay', 'input');
  await tapItem(page, 'SettingsOverlay', 'input');
  await tapItem(page, 'SettingsOverlay', 'done');
  await waitForScene(page, 'PauseOverlay');
  await tapItem(page, 'PauseOverlay', 'resume');
  await waitForScene(page, 'GameScene');
  expect((await waitForStep(page, 0)).dial).toBe(true);
  expect((await answerQuestion(page)).right).toBe(true);
  await expect
    .poll(
      async () => {
        const s = await shot(page);
        return s.phase === 'ask' && !s.dial;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  expect(await turretProbe(page)).toBeNull();
  expect((await padKeys(page)).map((k) => k.cmd)).toContain('d7');
  expect((await answerQuestion(page)).right).toBe(true);
  expect(errors).toEqual([]);
});
