import { expect, test, type Page } from '@playwright/test';
import {
  aimAt,
  answerQuestion,
  collectErrors,
  huntProbe,
  itemIds,
  mirage,
  padKeys,
  pausePoint,
  probe,
  sceneField,
  scopeProbe,
  shot,
  stringLayout,
  tapEntry,
  tapItem,
  tapKey,
  waitForAsk,
  waitForGrade,
  waitForScene,
  waitForStep,
  world,
  type Circle,
  type HuntProbe,
  type Part,
  type WorldProbe,
} from './helpers';

// The Hunt by touch: HUNT on the title of a new install, an animal ranged by its chest and
// held over for (a hit in the vitals), one held on the middle of the chest with nothing held
// over at long range (a miss, and Mirage's correction), the Hunt screen afterwards, and the
// screens on three small viewports. `__game.hunt()` says where the animal stands on the page.

interface HuntString {
  id: string;
  state: string;
}

const strings = (page: Page): Promise<HuntString[]> => sceneField<HuntString[]>(page, 'strings');

async function hunt(page: Page): Promise<HuntProbe> {
  const h = await huntProbe(page);
  if (!h) throw new Error('no animal on show');
  return h;
}

/** The middle of the chest line, mils from the middle of the vital zone (+y up). */
async function chestCentre(page: Page): Promise<{ x: number; y: number }> {
  const h = await hunt(page);
  const s = await scopeProbe(page);
  return {
    x: (h.chest.cssX - h.vital.cssX) / s.cssPerMil,
    y: -(h.chest.cssY - h.vital.cssY) / s.cssPerMil,
  };
}

test('a new install: HUNT from the title, a hit in the vitals, a miss off the chest, the Hunt screen', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e-hunt');
  await waitForScene(page, 'OnboardingScene');
  await tapItem(page, 'OnboardingScene', 'next');
  await tapItem(page, 'OnboardingScene', 'load-65-140');
  await tapItem(page, 'OnboardingScene', 'done');
  await waitForScene(page, 'TitleScene');

  // HUNT is on the title from the first launch, beside PLAY.
  expect(await itemIds(page)).toEqual(expect.arrayContaining(['play', 'hunt']));
  await tapItem(page, 'TitleScene', 'hunt');
  await waitForScene(page, 'HuntScene');
  let list = await strings(page);
  expect(list.map((s) => s.id)).toEqual(['hunt-open', 'hunt-peek', 'hunt-test']);
  expect(list[0]?.state).not.toBe('locked');
  expect(list.slice(1).map((s) => s.state)).toEqual(['locked', 'locked']);
  // A locked string does not start.
  await tapItem(page, 'HuntScene', 'hunt-peek');
  await page.waitForTimeout(300);
  await waitForScene(page, 'HuntScene');

  await tapItem(page, 'HuntScene', 'hunt-open');
  await waitForScene(page, 'GameScene');
  expect(((await probe(page)) as WorldProbe).lesson).toBe('hunt-open');

  // The first animal: it is drawn as big as its chest subtends, and Mirage names it.
  await waitForAsk(page);
  let s = await waitForStep(page, 0);
  expect(s.kind).toBe('hunt');
  expect(s.steps).toEqual(['range', 'hold']);
  expect(s.dial).toBe(false);
  const first = await hunt(page);
  const scope = await scopeProbe(page);
  expect(first.chest.cssLen).toBeCloseTo(first.chestMils * scope.cssPerMil, 1);
  expect(first.range).toBe(s.truth.range);
  // Card open: the ring is faint, to be learned.
  expect(first.vitals).toBe('faint');
  await expect
    .poll(async () => (await mirage(page))?.text ?? '')
    .toMatch(/^[A-Z ]+\. CHEST \d+ IN\. HOW FAR\?$/);

  // Ranged and held right, by touch: in the vitals.
  const hit = await answerQuestion(page);
  expect(hit.right).toBe(true);
  expect(hit.hit).toBe(true);
  expect(hit.body).toBe(false);
  expect(Math.hypot(hit.impactX, hit.impactY)).toBeLessThan(0.1);
  expect((await shot(page)).dialed).toBe(0);
  expect((await hunt(page)).vitals).toBe('shown');
  expect((await world(page)).hits).toBe(1);

  // The next one far enough that the middle of the chest, with nothing held over, is a
  // miss: ranged right, the reticle laid on the chest, sent.
  let missed = false;
  for (let i = 0; i < 10 && !missed; i++) {
    s = await waitForStep(page, 0);
    const h = await hunt(page);
    const sc = await scopeProbe(page);
    const c = await chestCentre(page);
    const r = h.vital.cssR / sc.cssPerMil;
    const far = s.truth.range >= 300;
    const wouldMiss = Math.hypot(c.x - s.truth.holdX, c.y - s.truth.holdY) > r + 0.15;
    if (!far || !wouldMiss) {
      expect((await answerQuestion(page)).right).toBe(true);
      continue;
    }
    const counted = (await world(page)).counted;
    await tapEntry(page, String(s.truth.range));
    await waitForStep(page, 1);
    await expect.poll(async () => (await mirage(page))?.text ?? '').toMatch(/HOLD OVER/);
    await aimAt(page, c.x, c.y);
    await tapKey(page, 'enter');
    const g = await waitForGrade(page, counted);
    expect(g.right).toBe(false);
    expect(g.hit).toBe(false);
    expect(g.flown).toBe(true);
    // Low: it fell the whole of the hold-over that was not held.
    expect(g.impactY).toBeCloseTo(c.y - s.truth.holdY, 1);
    expect(g.impactY).toBeLessThan(0);
    // The range was said right, so it is the hold (or the wind it was not held off for).
    expect(['hold', 'wind']).toContain(g.cause);
    // Mirage's correction is on screen, with numbers in it.
    await expect.poll(async () => (await mirage(page))?.showing).toBe('correction');
    const said = (await mirage(page))?.text ?? '';
    expect(said.length).toBeGreaterThan(8);
    expect(said).toMatch(/\d/);
    expect(said).not.toMatch(/[{}]/);
    // The animal still stands there, and the ring is shown.
    expect((await hunt(page)).vitals).toBe('shown');
    expect((await world(page)).misses).toBe(1);
    missed = true;
  }
  expect(missed, 'a long shot to miss in ten questions').toBe(true);

  // Out through the pause menu: back on the Hunt screen, the string not yet finished.
  const pause = await pausePoint(page);
  await page.touchscreen.tap(pause.x, pause.y);
  await waitForScene(page, 'PauseOverlay');
  await tapItem(page, 'PauseOverlay', 'quit');
  await waitForScene(page, 'HuntScene');
  list = await strings(page);
  expect(list.slice(1).map((x) => x.state)).toEqual(['locked', 'locked']);
  await tapItem(page, 'HuntScene', 'back');
  await waitForScene(page, 'TitleScene');
  expect(errors).toEqual([]);
});

test('a hunt string finished: results, then the Hunt screen with the next string open', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e-hunt&lesson=hunt-open&t=11');
  await waitForScene(page, 'GameScene');
  await waitForAsk(page);
  expect((await answerQuestion(page)).right).toBe(true);
  await waitForScene(page, 'ResultsOverlay');
  await tapItem(page, 'ResultsOverlay', 'continue');
  // CONTINUE goes back to where the string was started from: the Hunt, not the course.
  await waitForScene(page, 'HuntScene');
  const list = await strings(page);
  expect(list[0]?.state).not.toBe('locked');
  expect(list[1]?.state).not.toBe('locked');
  expect(list[2]?.state).toBe('locked');
  await tapItem(page, 'HuntScene', 'hunt-peek');
  await waitForScene(page, 'GameScene');
  expect(((await probe(page)) as WorldProbe).lesson).toBe('hunt-peek');
  // Card shut: no ring before the shot.
  await waitForAsk(page);
  expect((await hunt(page)).vitals).toBe('none');
  expect(errors).toEqual([]);
});

// --- Layout ---

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
] as const;

function overlap(c: Circle, p: Part): number {
  const nx = Math.min(Math.max(c.cssX, p.left), p.left + p.width);
  const ny = Math.min(Math.max(c.cssY, p.top), p.top + p.height);
  return c.cssR - Math.hypot(c.cssX - nx, c.cssY - ny);
}

interface Item {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const items = (page: Page): Promise<Item[]> =>
  page.evaluate(() => (window as unknown as { __scene: { items(): Item[] } }).__scene.items());

function expectApart(list: Item[], bufW: number, bufH: number, where: string): void {
  for (const it of list) {
    expect(it.x, `${where} ${it.id}`).toBeGreaterThanOrEqual(0);
    expect(it.y, `${where} ${it.id}`).toBeGreaterThanOrEqual(0);
    expect(it.x + it.w, `${where} ${it.id}`).toBeLessThanOrEqual(bufW);
    expect(it.y + it.h, `${where} ${it.id}`).toBeLessThanOrEqual(bufH);
  }
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i] as Item;
      const b = list[j] as Item;
      const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      expect(apart, `${where}: ${a.id} and ${b.id} overlap`).toBe(true);
    }
}

for (const view of VIEWPORTS) {
  const name = `${view.width}x${view.height}`;
  test.describe(name, () => {
    test.use({ viewport: view });

    test(`hunt ${name}: the title, the Hunt screen and a hunt shot fit`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto('/?mute&save=mid');
      await waitForScene(page, 'TitleScene');
      const buf = await page.evaluate(() => {
        const c = document.querySelector('#game') as HTMLCanvasElement;
        return { w: c.width, h: c.height };
      });
      const title = await items(page);
      const play = title.find((i) => i.id === 'play');
      const huntBtn = title.find((i) => i.id === 'hunt');
      if (!play || !huntBtn) throw new Error('no PLAY or HUNT');
      // Side by side, the same size.
      expect(huntBtn.y).toBe(play.y);
      expect(huntBtn.w).toBe(play.w);
      expect(huntBtn.h).toBe(play.h);
      expectApart(title, buf.w, buf.h, 'title');

      await tapItem(page, 'TitleScene', 'hunt');
      await waitForScene(page, 'HuntScene');
      const screen = await items(page);
      expect(screen.map((i) => i.id)).toEqual(['hunt-open', 'hunt-peek', 'hunt-test', 'back']);
      expectApart(screen, buf.w, buf.h, 'hunt screen');

      for (const lesson of ['hunt-open', 'hunt-test']) {
        await page.goto(`/?mute&save=mid&seed=e2e&lesson=${lesson}`);
        await waitForScene(page, 'GameScene');
        await waitForAsk(page);
        const check = async (step: string): Promise<void> => {
          const l = await stringLayout(page);
          expect(l.hole.cssX - l.bezelR, step).toBeGreaterThanOrEqual(0);
          expect(l.hole.cssX + l.bezelR, step).toBeLessThanOrEqual(view.width);
          for (const p of l.parts) {
            const where = `${lesson} ${step} ${p.id}`;
            expect(p.left, where).toBeGreaterThanOrEqual(-0.01);
            expect(p.left + p.width, where).toBeLessThanOrEqual(view.width + 0.01);
            expect(p.top, where).toBeGreaterThanOrEqual(-0.01);
            expect(p.top + p.height, where).toBeLessThanOrEqual(view.height + 0.01);
            if (p.id.startsWith('key-') || p.id === 'entry' || p.id === 'card') {
              expect(overlap(l.hole, p), `${where} reaches into the scope`).toBeLessThanOrEqual(
                0.01,
              );
            }
          }
          // The chest line is as long as the chest subtends, and its middle is in the glass.
          const h = await hunt(page);
          const sc = await scopeProbe(page);
          expect(h.chest.cssLen, step).toBeCloseTo(h.chestMils * sc.cssPerMil, 1);
          expect(
            Math.hypot(h.chest.cssX - l.hole.cssX, h.chest.cssY - l.hole.cssY),
            `${lesson} ${step}: the chest is in the glass`,
          ).toBeLessThan(l.hole.cssR);
        };
        const s = await waitForStep(page, 0);
        await check('range');
        await tapEntry(page, String(s.truth.range));
        await waitForStep(page, 1);
        await check('hold');
        // On the hold only zoom, the card (when it may be opened) and SEND are live.
        const live = (await padKeys(page)).filter((k) => k.live).map((k) => k.cmd);
        expect(live).toContain('enter');
        expect(live).toContain('zoom');
        expect(live.filter((c) => /^d\d$/.test(c))).toEqual([]);
      }
      expect(errors).toEqual([]);
    });
  });
}
