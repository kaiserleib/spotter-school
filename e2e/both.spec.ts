import { expect, test, type Page } from '@playwright/test';
import {
  angleText,
  clicksFor,
  collectErrors,
  dialTo,
  eventLog,
  logEvents,
  padKeys,
  shot,
  stringLayout,
  swipeTurret,
  tapItem,
  tapKey,
  turretProbe,
  typeEntry,
  waitForAsk,
  waitForGrade,
  waitForScene,
  waitForStep,
  world,
  type Circle,
  type Part,
} from './helpers';

// INPUT set to BOTH: a turret and the number keys on the same step. Every key is a real
// tap and every swipe a real touch drag; the answers come from `world.shot.truth`.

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

const turretSounds = async (page: Page): Promise<number> =>
  (await eventLog<{ id: string }>(page, 'sfx')).filter((e) => e.id.startsWith('turret')).length;

test('BOTH in settings: an elevation typed, one swiped, one by both, and a hold with its side from the key', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e');
  await waitForScene(page, 'TitleScene');
  await tapItem(page, 'TitleScene', 'settings');
  await waitForScene(page, 'SettingsOverlay');
  // PAD, TURRETS, BOTH.
  await tapItem(page, 'SettingsOverlay', 'input');
  await tapItem(page, 'SettingsOverlay', 'input');
  await tapItem(page, 'SettingsOverlay', 'done');
  await waitForScene(page, 'TitleScene');

  await launch(page, 'u1-open');
  await waitForScene(page, 'GameScene');

  // 1. Typed: the drum follows the keys without a click.
  let s = await waitForStep(page, 0);
  expect(s.kind).toBe('dope');
  expect([s.dial, s.both, s.entry, s.clicks]).toEqual([true, true, '', 0]);
  expect(await turretProbe(page)).toMatchObject({ kind: 'elev', live: true, clicks: 0 });
  const cmds = (await padKeys(page)).map((k) => k.cmd);
  expect(cmds).toEqual(
    expect.arrayContaining(['d0', 'd7', 'dot', 'back', 'card', 'zoom', 'enter']),
  );
  expect(cmds).not.toContain('right');
  await logEvents(page, 'sfx');
  await logEvents(page, 'haptic');
  let want = clicksFor(s.truth.elev, s.unit);
  let counted = (await world(page)).counted;
  await typeEntry(page, angleText(s.truth.elev, s.unit));
  let now = await shot(page);
  expect([now.clicks, now.typed]).toEqual([want, true]);
  expect(now.dialed).toBeCloseTo(s.truth.elev, 6);
  expect(await turretSounds(page)).toBe(0);
  expect(await eventLog(page, 'haptic')).toEqual([]);
  await tapKey(page, 'enter');
  let g = await waitForGrade(page, counted);
  expect([g.right, g.hit]).toEqual([true, true]);

  // 2. Swiped: the entry line shows what is dialed, and the clicks are heard and felt.
  s = await waitForStep(page, 0);
  expect(s.both).toBe(true);
  want = clicksFor(s.truth.elev, s.unit);
  counted = (await world(page)).counted;
  await dialTo(page, want);
  now = await shot(page);
  expect([now.entry, now.typed]).toEqual([angleText(s.truth.elev, s.unit), false]);
  expect(await turretSounds(page)).toBeGreaterThan(0);
  expect((await eventLog(page, 'haptic')).length).toBeGreaterThan(0);
  await tapKey(page, 'enter');
  g = await waitForGrade(page, counted);
  expect([g.right, g.hit]).toEqual([true, true]);

  // 3. Both: a swipe, then a digit starts a fresh entry; the whole number typed, the
  // tenths dialed on from it.
  s = await waitForStep(page, 0);
  want = clicksFor(s.truth.elev, s.unit);
  counted = (await world(page)).counted;
  await swipeTurret(page, 7);
  expect((await shot(page)).entry).toBe('0.7');
  const whole = Math.floor(want / 10);
  await typeEntry(page, String(whole));
  now = await shot(page);
  expect([now.entry, now.clicks, now.typed]).toEqual([String(whole), whole * 10, true]);
  await dialTo(page, want);
  now = await shot(page);
  expect([now.entry, now.typed]).toEqual([angleText(s.truth.elev, s.unit), false]);
  // The arrow keys are the drum's here too, and Backspace types.
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await shot(page)).clicks).toBe(want + 1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await shot(page)).clicks).toBe(want);
  await tapKey(page, 'enter');
  g = await waitForGrade(page, counted);
  expect([g.right, g.hit]).toEqual([true, true]);

  // 4. A hold: the amount from the drum, dialed to the wrong side, and the side from the key.
  await launch(page, 'u7-open');
  await expect.poll(async () => (await world(page)).lesson).toBe('u7-open');
  s = await waitForStep(page, 0);
  expect(s.kind).toBe('windDope');
  expect(s.both).toBe(true);
  expect(await turretProbe(page)).toMatchObject({ kind: 'wind', live: true });
  const side = Math.sign(s.truth.wind) || 1;
  const amount = clicksFor(s.truth.wind, s.unit);
  counted = (await world(page)).counted;
  await dialTo(page, -side * amount);
  expect((await shot(page)).side).toBe(-side);
  // The L/R key is the pad's `left`: it flips the side, and the drum goes across zero.
  await tapKey(page, 'left');
  await expect.poll(async () => (await shot(page)).clicks).toBe(side * amount);
  now = await shot(page);
  expect([now.side, now.entry]).toEqual([side, angleText(Math.abs(s.truth.wind), s.unit)]);
  await tapKey(page, 'enter');
  g = await waitForGrade(page, counted);
  expect([g.right, g.hit]).toEqual([true, true]);
  expect(errors).toEqual([]);
});

// --- Layout ---

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
] as const;

/** A fair tap target, CSS px (Apple HIG). */
const TAP_MIN = 44;

function overlap(c: Circle, p: Part): number {
  const nx = Math.min(Math.max(c.cssX, p.left), p.left + p.width);
  const ny = Math.min(Math.max(c.cssY, p.top), p.top + p.height);
  return c.cssR - Math.hypot(c.cssX - nx, c.cssY - ny);
}

async function open(page: Page, lesson: string, both: boolean): Promise<void> {
  await page.goto(`/?mute${both ? '&both' : ''}&save=mid&seed=e2e&lesson=${lesson}`);
  await waitForScene(page, 'GameScene');
  await waitForAsk(page);
}

for (const view of VIEWPORTS) {
  const name = `${view.width}x${view.height}`;
  test.describe(name, () => {
    test.use({ viewport: view });

    test(`both ${name}: the strip and the keys fit, apart, and no smaller than the pad's`, async ({
      page,
    }) => {
      const errors = collectErrors(page);
      // What the pad's own keys measure on this screen.
      await open(page, 'u1-test', false);
      const padKey = (await padKeys(page)).find((k) => k.cmd === 'd7');
      const padEntry = (await stringLayout(page)).parts.find((p) => p.id === 'entry');
      if (!padKey || !padEntry) throw new Error('no pad');

      for (const lesson of ['u1-test', 'u7-test']) {
        await open(page, lesson, true);
        expect((await shot(page)).both, lesson).toBe(true);
        const l = await stringLayout(page);
        const keys = l.parts.filter((p) => p.id.startsWith('key-'));
        const drum = l.parts.find((p) => p.id === 'turret');
        const entry = l.parts.find((p) => p.id === 'entry');
        if (!drum || !entry) throw new Error('no drum');
        expect(keys).toHaveLength(16);
        // The entry line has not moved, and everything is under it and on the screen.
        expect(entry).toEqual(padEntry);
        const parts = [drum, ...keys];
        for (const p of parts) {
          expect(p.top, `${p.id} under the entry line`).toBeGreaterThanOrEqual(
            entry.top + entry.height - 0.01,
          );
          expect(p.left, p.id).toBeGreaterThanOrEqual(-0.01);
          expect(p.left + p.width, p.id).toBeLessThanOrEqual(view.width + 0.01);
          expect(p.top + p.height, p.id).toBeLessThanOrEqual(view.height + 0.01);
          expect(overlap(l.hole, p), `${p.id} reaches into the scope`).toBeLessThanOrEqual(0.01);
        }
        for (let i = 0; i < parts.length; i++) {
          for (let j = i + 1; j < parts.length; j++) {
            const a = parts[i] as Part;
            const b = parts[j] as Part;
            const apart =
              a.left + a.width <= b.left + 0.01 ||
              b.left + b.width <= a.left + 0.01 ||
              a.top + a.height <= b.top + 0.01 ||
              b.top + b.height <= a.top + 0.01;
            expect(apart, `${a.id} and ${b.id} overlap`).toBe(true);
          }
        }
        // The drum is swiped across the whole pad: as wide as the keys under it together.
        const left = Math.min(...keys.map((k) => k.left));
        const right = Math.max(...keys.map((k) => k.left + k.width));
        expect(drum.width).toBeGreaterThanOrEqual(right - left - 0.01);
        // Every key is as tall as a pad key on this screen, and wider than it is tall.
        // KNOWN: where the pad's own keys are under 44 CSS px tall (the small-phone case
        // marked fixme in layout.spec.ts) these are too, and no shorter; and at 320 wide
        // on the Pixel's pixel ratio (1.14 CSS px per logical px) a 38 px key is 43.4 CSS
        // px wide. Everywhere the pad meets 44, these meet it both ways.
        for (const k of await padKeys(page)) {
          expect(k.cssH, `${lesson} ${k.cmd} height`).toBeGreaterThanOrEqual(padKey.cssH - 0.01);
          expect(k.cssW, `${lesson} ${k.cmd} width`).toBeGreaterThan(k.cssH);
          if (padKey.cssH >= TAP_MIN) {
            expect(k.cssH, `${lesson} ${k.cmd} height`).toBeGreaterThanOrEqual(TAP_MIN);
            expect(k.cssW, `${lesson} ${k.cmd} width`).toBeGreaterThanOrEqual(TAP_MIN);
          }
        }
        expect(drum.height).toBeGreaterThanOrEqual(padKey.cssH - 0.01);
      }
      expect(errors).toEqual([]);
    });
  });
}
