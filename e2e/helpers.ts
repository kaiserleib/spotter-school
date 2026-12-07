import { expect, type Page } from '@playwright/test';

// Everything here goes through the dev-only hooks `window.__scene`, `window.__game` and
// `window.__perf` (src/main.ts, docs/tech-stack.md → "Dev hooks"), so taps land on real
// item rects instead of hard-coded coordinates.

export interface Point {
  x: number;
  y: number;
}

/** The handful of world fields the smoke test reads. Extend it per test. */
export interface WorldProbe {
  tick: number;
  phase: string;
  lesson: string;
  counted: number;
  target: number;
  xp: number;
  lives: number;
  shotPhase: string;
  hits: number;
  /** The kind of the question on show ('' before the first). */
  kind: string;
  /** What is typed on the entry line. */
  entry: string;
  /** The dope card is on screen, and whether the player asked for it during this question. */
  cardOpen: boolean;
  peeked: boolean;
  ceasedFire: boolean;
  misses: number;
}

/** `world.shot`, as far as the tests read it. Angles in mils. */
export interface ShotProbe {
  phase: string;
  step: number;
  /** The steps of the question on show; `steps[step]` is the one being asked. */
  steps: string[];
  kind: string;
  entry: string;
  /** The wind side picked or dialed: -1 left, 1 right; on an elevation -1 down, 1 up. */
  side: number;
  /** The step is answered on a turret, standing `clicks` from zero (signed). */
  dial: boolean;
  clicks: number;
  /** The number keys are beside the turret (INPUT set to BOTH), and the entry on show was typed. */
  both: boolean;
  typed: boolean;
  zoom: number;
  aimX: number;
  aimY: number;
  dialed: number;
  truth: {
    range: number;
    elev: number;
    wind: number;
    clockValue: number;
    clockHold: number;
    /** A hunt shot: where the reticle has to point, from the middle of the vital zone. */
    holdX: number;
    holdY: number;
  };
  grade: {
    right: boolean;
    hit: boolean;
    /** A hunt shot that struck the animal outside the vital zone. */
    body: boolean;
    flown: boolean;
    cause: string | null;
    impactX: number;
    impactY: number;
  } | null;
  /** The scope's unit, `mil` or `moa`. */
  unit: string;
}

export interface PadKeyProbe {
  cmd: string;
  live: boolean;
  cssX: number;
  cssY: number;
  cssW: number;
  cssH: number;
}

export interface Circle {
  cssX: number;
  cssY: number;
  cssR: number;
}

export interface Part {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** `__game.layout()`: the scope's circle and everything else on a string's screen, CSS px. */
export interface StringLayout {
  hole: Circle;
  bezelR: number;
  hi: Circle | null;
  parts: Part[];
}

export interface RifleProbe {
  name: string;
  system: string;
  mv: number;
  bc: number;
  weight: number;
  scope: { unit: string; plane: string; pattern: string };
}

export interface PerfRun {
  frames: number;
  ticks: number;
  sim: number;
  render: number;
  frame: number;
  frameMax: number;
  slowFrames: number;
  intervalMax: number;
}

export interface PerfStats {
  fps: number;
  tps: number;
  run: PerfRun;
  entities: number;
  particles: number;
}

/** Console errors and uncaught exceptions; assert it is empty at the end of a test. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

export function sceneName(page: Page): Promise<string | undefined> {
  return page.evaluate(() =>
    (window as unknown as { __scene?: { name(): string } }).__scene?.name(),
  );
}

export async function waitForScene(page: Page, name: string, timeout = 15_000): Promise<void> {
  await expect.poll(() => sceneName(page), { timeout, message: name }).toBe(name);
}

/** Waits for `scene` to be on top with item `id` laid out, then taps the item's centre. */
export async function tapItem(page: Page, scene: string, id: string): Promise<void> {
  let at: Point | null = null;
  await expect
    .poll(
      async () => {
        at = await page.evaluate(
          ([scene, id]) => {
            const s = (
              window as unknown as {
                __scene?: {
                  name(): string;
                  items(): { id: string; cssX: number; cssY: number }[];
                };
              }
            ).__scene;
            if (!s || s.name() !== scene) return null;
            const it = s.items().find((i) => i.id === id);
            return it ? { x: it.cssX, y: it.cssY } : null;
          },
          [scene, id] as const,
        );
        return at !== null;
      },
      { timeout: 15_000, message: `${scene} item "${id}"` },
    )
    .toBe(true);
  // Menus ignore input for a moment after they open; scene changes run from update().
  await page.waitForTimeout(250);
  const p = at as unknown as Point;
  await page.touchscreen.tap(p.x, p.y);
}

export function probe(page: Page): Promise<WorldProbe | null> {
  return page.evaluate(() => {
    interface W {
      tick: number;
      phase: string;
      run: { score: number; lives: number };
      lesson: {
        shots: number;
        hits: number;
        cardOpen: boolean;
        peeked: boolean;
        ceasedFire: boolean;
        misses: unknown[];
        spec: { id: string; target: number };
      };
      shot: { phase: string; step: number; entry: string; q: { kind: string } | null };
    }
    const w = (window as unknown as { __game?: { world: W | null } }).__game?.world;
    if (!w) return null;
    return {
      tick: w.tick,
      phase: w.phase,
      lesson: w.lesson.spec.id,
      counted: w.lesson.shots,
      hits: w.lesson.hits,
      target: w.lesson.spec.target,
      xp: w.run.score,
      lives: w.run.lives,
      shotPhase: w.shot.phase,
      kind: w.shot.q?.kind ?? '',
      entry: w.shot.entry,
      cardOpen: w.lesson.cardOpen,
      peeked: w.lesson.peeked,
      ceasedFire: w.lesson.ceasedFire,
      misses: w.lesson.misses.length,
    };
  });
}

/** `probe`, for a test that knows a string is running. */
export async function world(page: Page): Promise<WorldProbe> {
  const w = await probe(page);
  if (!w) throw new Error('no world: not in a string');
  return w;
}

/** `world.shot`: the question on show, its truth, the aim and the last grade. */
export function shot(page: Page): Promise<ShotProbe> {
  return page.evaluate(() => {
    interface S {
      phase: string;
      step: number;
      entry: string;
      side: number;
      dial: boolean;
      clicks: number;
      both: boolean;
      typed: boolean;
      zoom: number;
      aimX: number;
      aimY: number;
      dialed: number;
      q: { kind: string; steps: string[] } | null;
      truth: ShotProbe['truth'];
      grade: ShotProbe['grade'];
    }
    const w = (
      window as unknown as {
        __game: { world: { shot: S; rifle: { scope: { unit: string } } } | null };
      }
    ).__game.world;
    if (!w) throw new Error('no world: not in a string');
    const s = w.shot;
    const g = s.grade;
    return {
      phase: s.phase,
      step: s.step,
      steps: s.q ? [...s.q.steps] : [],
      kind: s.q?.kind ?? '',
      entry: s.entry,
      side: s.side,
      dial: s.dial,
      clicks: s.clicks,
      both: s.both,
      typed: s.typed,
      zoom: s.zoom,
      aimX: s.aimX,
      aimY: s.aimY,
      dialed: s.dialed,
      truth: {
        range: s.truth.range,
        elev: s.truth.elev,
        wind: s.truth.wind,
        clockValue: s.truth.clockValue,
        clockHold: s.truth.clockHold,
        holdX: s.truth.holdX,
        holdY: s.truth.holdY,
      },
      grade: g
        ? {
            right: g.right,
            hit: g.hit,
            body: g.body,
            flown: g.flown,
            cause: g.cause,
            impactX: g.impactX,
            impactY: g.impactY,
          }
        : null,
      unit: w.rifle.scope.unit,
    };
  });
}

/** Waits until a question is on screen waiting for an answer. */
export async function waitForAsk(page: Page, timeout = 15_000): Promise<void> {
  await expect
    .poll(async () => (await probe(page))?.shotPhase, { timeout, message: 'a question' })
    .toBe('ask');
}

/** The pad's keys as they stand, with their size on the page. */
export function padKeys(page: Page): Promise<PadKeyProbe[]> {
  return page.evaluate(() =>
    (window as unknown as { __game: { keys(): PadKeyProbe[] } }).__game.keys(),
  );
}

/**
 * Taps the pad key that gives `cmd` (`d0`..`d9`, `dot`, `back`, `enter`, `card`, `zoom`,
 * `left`, `opt0`..), once the pad has it and it is live.
 */
export async function tapKey(page: Page, cmd: string): Promise<void> {
  let at: PadKeyProbe | undefined;
  await expect
    .poll(
      async () => {
        at = (await padKeys(page)).find((k) => k.cmd === cmd);
        return at?.live ?? false;
      },
      { message: `pad key "${cmd}" live` },
    )
    .toBe(true);
  const k = at as unknown as PadKeyProbe;
  await page.touchscreen.tap(k.cssX, k.cssY);
}

/** Types a number on the pad by touch, a digit at a time, and waits for the entry line to say it. */
export async function typeEntry(page: Page, text: string): Promise<void> {
  for (const ch of text) await tapKey(page, ch === '.' ? 'dot' : `d${ch}`);
  await expect.poll(async () => (await world(page)).entry, { message: 'the entry' }).toBe(text);
}

/** Types a number on the pad by touch, then ENTER. */
export async function tapEntry(page: Page, text: string): Promise<void> {
  await typeEntry(page, text);
  await tapKey(page, 'enter');
}

// --- The scope ---

export interface ScopeProbe {
  cssX: number;
  cssY: number;
  cssPerMil: number;
}

export function scopeProbe(page: Page): Promise<ScopeProbe> {
  return page.evaluate(() =>
    (window as unknown as { __game: { scope(): ScopeProbe } }).__game.scope(),
  );
}

/**
 * Drags a finger from the scope's centre by (`right`, `down`) mils of the image at the
 * present power. The scene follows the finger, so the reticle's aim moves the other way:
 * `aimX` falls by `right` and `aimY` rises by `down`.
 */
export async function dragScope(page: Page, right: number, down: number): Promise<void> {
  const s = await scopeProbe(page);
  const dx = right * s.cssPerMil;
  const dy = down * s.cssPerMil;
  const steps = Math.max(4, Math.ceil(Math.hypot(dx, dy) / 12));
  // Playwright's touchscreen only taps; a drag goes through the same Chromium touch input.
  const cdp = await page.context().newCDPSession(page);
  const at = (k: number): { x: number; y: number }[] => [
    { x: s.cssX + (dx * k) / steps, y: s.cssY + (dy * k) / steps },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let k = 1; k <= steps; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/**
 * Drags the reticle until its aim is (`x`, `y`) mils from the plate's centre (+x right,
 * +y up), to within `tol`. Drops to low power when the aim wanted is outside high power's
 * reach.
 */
export async function aimAt(page: Page, x: number, y: number, tol = 0.02): Promise<void> {
  for (let i = 0; i < 6; i++) {
    const s = await shot(page);
    const ex = s.aimX - x;
    const ey = y - s.aimY;
    if (Math.abs(ex) <= tol && Math.abs(ey) <= tol) return;
    // A drag that changes nothing has run into the view's limit at this power.
    if (i > 0 && s.zoom === 2) {
      await tapKey(page, 'zoom');
      await expect.poll(async () => (await shot(page)).zoom).toBe(1);
    }
    await dragScope(page, ex, ey);
    // The drag reaches the sim on the next tick.
    await page.waitForTimeout(80);
  }
  const s = await shot(page);
  throw new Error(`aim (${s.aimX.toFixed(3)}, ${s.aimY.toFixed(3)}) never reached (${x}, ${y})`);
}

// --- The Hunt ---

/** `__game.hunt()`: the animal on show and where it stands, CSS px; null when there is none. */
export interface HuntProbe {
  animal: string;
  facing: number;
  range: number;
  /** The chest depth in the rifle's small unit, and what it subtends, mils. */
  sizeH: number;
  chestMils: number;
  /** The chest line: its middle, and its length. */
  chest: { cssX: number; cssY: number; cssLen: number };
  /** The vital zone. */
  vital: { cssX: number; cssY: number; cssR: number };
  /** The ring is drawn: 'none', 'faint' or 'shown'. */
  vitals: string;
}

export function huntProbe(page: Page): Promise<HuntProbe | null> {
  return page.evaluate(() =>
    (window as unknown as { __game: { hunt(): HuntProbe | null } }).__game.hunt(),
  );
}

// --- The turrets ---

/** `__game.turret()`: the turret in the pad's place, CSS px. */
export interface TurretProbe {
  kind: 'elev' | 'wind';
  live: boolean;
  clicks: number;
  cssX: number;
  cssY: number;
  cssW: number;
  cssH: number;
  cssPerClick: number;
}

export function turretProbe(page: Page): Promise<TurretProbe | null> {
  return page.evaluate(() =>
    (window as unknown as { __game: { turret(): TurretProbe | null } }).__game.turret(),
  );
}

/** Waits until the sim has run `n` more ticks. */
export async function waitTicks(page: Page, n: number): Promise<void> {
  const from = (await world(page)).tick;
  await expect
    .poll(async () => (await world(page)).tick, { message: 'ticks' })
    .toBeGreaterThan(from + n);
}

/**
 * One swipe of a finger across the drum, worth `clicks` (+ = up, or right on the windage
 * turret: the finger goes LEFT, and the scale follows it). The finger rests before it
 * lifts, so the drum is not left spinning; `flick` lifts it in mid-swipe instead.
 */
export async function swipeTurret(page: Page, clicks: number, flick = false): Promise<void> {
  const t = await turretProbe(page);
  if (!t?.live) throw new Error('no turret to swipe');
  // Half a click over: the swipe ends in the middle of a click, not on its edge.
  const dx = -Math.sign(clicks) * (Math.abs(clicks) + 0.5) * t.cssPerClick;
  if (Math.abs(dx) > t.cssW * 0.9) throw new Error(`a swipe of ${clicks} clicks leaves the drum`);
  const x0 = t.cssX - dx / 2;
  const steps = Math.max(4, Math.ceil(Math.abs(dx) / 10));
  const cdp = await page.context().newCDPSession(page);
  const at = (k: number): { x: number; y: number }[] => [{ x: x0 + (dx * k) / steps, y: t.cssY }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let k = 1; k <= steps; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k) });
  }
  if (!flick) await waitTicks(page, 12);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await waitTicks(page, 3);
}

/**
 * Turns the turret on show to `clicks` by touch: swipes across the drum for the distance,
 * then the nudge keys for the last click or two. Beside the number keys there are no
 * nudges (`right` is not a key there): the last clicks are short swipes.
 */
export async function dialTo(page: Page, clicks: number): Promise<void> {
  const nudges = (await padKeys(page)).some((k) => k.cmd === 'right');
  for (let i = 0; i < 40; i++) {
    const t = await turretProbe(page);
    if (!t?.live) throw new Error('no turret to dial');
    const left = clicks - t.clicks;
    if (left === 0) return;
    if (nudges && Math.abs(left) <= 2) {
      await tapKey(page, left > 0 ? 'right' : 'left');
      await expect
        .poll(async () => (await turretProbe(page))?.clicks, { message: 'a nudge' })
        .toBe(t.clicks + Math.sign(left));
    } else {
      // At most most of the drum's width in one swipe.
      const most = Math.floor((t.cssW * 0.8) / t.cssPerClick) - 1;
      await swipeTurret(page, Math.sign(left) * Math.min(Math.abs(left), most));
    }
  }
  throw new Error(`the turret never reached ${clicks} clicks`);
}

/** The clicks that read an angle in mils on the scope's turret (0.1 mil or 0.25 MOA), unsigned. */
export function clicksFor(mils: number, unit: string): number {
  return Math.round(Number(angleText(Math.abs(mils), unit)) / (unit === 'mil' ? 0.1 : 0.25));
}

// --- Answering ---

const MIL_PER_MOA = 0.29089;

/** An angle in mils as the pad takes it in the scope's unit, to the click. */
export function angleText(mils: number, unit: string): string {
  if (unit === 'mil') return mils.toFixed(1);
  return (Math.round(mils / MIL_PER_MOA / 0.25) * 0.25).toFixed(2);
}

/** Waits until step `index` of a question is waiting for an answer, and returns the shot. */
export async function waitForStep(page: Page, index: number): Promise<ShotProbe> {
  let s: ShotProbe | null = null;
  await expect
    .poll(
      async () => {
        s = await shot(page);
        return s.phase === 'ask' && s.step === index;
      },
      { timeout: 15_000, message: `step ${index} of a question` },
    )
    .toBe(true);
  return s as unknown as ShotProbe;
}

/**
 * Answers the step being asked with what is right (`world.shot.truth`), by touch: typed a
 * digit at a time, an option tapped, or the reticle dragged to the hold and SEND.
 */
export async function answerStep(page: Page, s: ShotProbe): Promise<void> {
  const step = s.steps[s.step];
  const t = s.truth;
  switch (step) {
    case 'elev':
      // With the keys beside the turret (`both`) this types, as on the pad. An elevation
      // inside the zero range is down: below zero on the turret, the U/D key on the pad.
      if (s.dial && !s.both) {
        await dialTo(page, Math.sign(t.elev) * clicksFor(t.elev, s.unit));
      } else {
        await typeEntry(page, angleText(Math.abs(t.elev), s.unit));
        if (t.elev < 0 && clicksFor(t.elev, s.unit) > 0) await tapKey(page, 'left');
      }
      await tapKey(page, 'enter');
      break;
    case 'windTyped':
      if (s.dial && !s.both) {
        await dialTo(page, Math.sign(t.wind) * clicksFor(t.wind, s.unit));
      } else {
        await typeEntry(page, angleText(Math.abs(t.wind), s.unit));
        // The L/R key flips the side; the pad starts on the right.
        if (t.wind < 0) await tapKey(page, 'left');
      }
      await tapKey(page, 'enter');
      break;
    case 'range':
      await tapEntry(page, String(Math.round(t.range)));
      break;
    case 'clockValue':
      await tapKey(page, `opt${t.clockValue}`);
      break;
    case 'clockHold':
      // `opt0` is HOLD LEFT, `opt1` HOLD RIGHT.
      await tapKey(page, t.clockHold < 0 ? 'opt0' : 'opt1');
      break;
    case 'windHold': {
      // The turret is dialed for the range that was said: hold off what is left of the
      // come-up too, so the shot goes through the plate's middle.
      const dialed = (await shot(page)).dialed;
      await aimAt(page, t.wind, t.elev - dialed);
      await tapKey(page, 'enter');
      break;
    }
    case 'hold':
      // The Hunt: nothing is dialed, so the whole hold is laid with the reticle.
      await aimAt(page, t.holdX, t.holdY);
      await tapKey(page, 'enter');
      break;
    default:
      throw new Error(`answerStep: no way to answer a "${step}" step yet`);
  }
}

/**
 * Plays the question on show, every step answered right, and waits for its grade.
 * `before` runs once the first step is being asked (a peek, a look at the pad).
 */
export async function answerQuestion(
  page: Page,
  before?: (s: ShotProbe) => Promise<void>,
): Promise<NonNullable<ShotProbe['grade']>> {
  let s = await waitForStep(page, 0);
  const counted = (await world(page)).counted;
  if (before) await before(s);
  for (let i = 0; i < s.steps.length; i++) {
    if (i > 0) s = await waitForStep(page, i);
    await answerStep(page, s);
    // NONE on the clock ends the question at its first step.
    if (s.steps[i] === 'clockValue' && s.truth.clockValue === 0) break;
  }
  return waitForGrade(page, counted);
}

/** Waits for the question after `counted` graded ones to be graded, and returns its grade. */
export async function waitForGrade(
  page: Page,
  counted: number,
): Promise<NonNullable<ShotProbe['grade']>> {
  await expect
    .poll(async () => (await world(page)).counted, { timeout: 15_000, message: 'a grade' })
    .toBe(counted + 1);
  const g = (await shot(page)).grade;
  if (!g) throw new Error('graded, but no grade');
  return g;
}

/** Answers an elevation step wrongly: two mils over, far outside a click. */
export async function answerElevWrong(page: Page): Promise<NonNullable<ShotProbe['grade']>> {
  const s = await waitForStep(page, 0);
  const counted = (await world(page)).counted;
  await tapEntry(page, angleText(s.truth.elev + 2, s.unit));
  return waitForGrade(page, counted);
}

/** After a wrong answer: waits for ENTER to read NEXT, and taps it. */
export async function tapNext(page: Page): Promise<void> {
  await expect.poll(async () => (await shot(page)).phase, { message: 'feedback' }).toBe('feedback');
  await tapKey(page, 'enter');
}

// --- Screens ---

/** Ids of the top menu's items. */
export function itemIds(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window as unknown as { __scene: { items(): { id: string }[] } }).__scene
      .items()
      .map((i) => i.id),
  );
}

/**
 * One field of the top scene (`__scene.top()`), for what a screen shows and no hook says:
 * the rifle screen's readout, the dope card's rows. A scene's fields are not a contract,
 * so read as little as will do.
 */
export function sceneField<T>(page: Page, field: string): Promise<T> {
  return page.evaluate(
    (field) =>
      (window as unknown as { __scene: { top(): Record<string, unknown> } }).__scene.top()[
        field
      ] as T,
    field,
  );
}

export function activeRifle(page: Page): Promise<RifleProbe> {
  return page.evaluate(() =>
    (window as unknown as { __game: { rifle(): RifleProbe } }).__game.rifle(),
  );
}

export function mirage(page: Page): Promise<{ showing: string; text: string } | null> {
  return page.evaluate(() =>
    (
      window as unknown as { __game: { mirage(): { showing: string; text: string } | null } }
    ).__game.mirage(),
  );
}

export function stringLayout(page: Page): Promise<StringLayout> {
  return page.evaluate(() =>
    (window as unknown as { __game: { layout(): StringLayout } }).__game.layout(),
  );
}

/** Collects every `name` event of the running world into a list the test reads with `eventLog`. */
export function logEvents(page: Page, name: string): Promise<void> {
  return page.evaluate((name) => {
    const win = window as unknown as {
      __game: { world: { events: { on(n: string, fn: (e: unknown) => void): void } } };
      __log?: Record<string, unknown[]>;
    };
    const log = (win.__log ??= {});
    const list = (log[name] = [] as unknown[]);
    win.__game.world.events.on(name, (e) => list.push({ ...(e as object) }));
  }, name);
}

export function eventLog<T>(page: Page, name: string): Promise<T[]> {
  return page.evaluate(
    (name) => ((window as unknown as { __log?: Record<string, T[]> }).__log?.[name] ?? []) as T[],
    name,
  );
}

/** The come-up the question on screen wants, as the pad takes it in the scope's unit. */
export function elevText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const w = (
      window as unknown as {
        __game: {
          world: { shot: { truth: { elev: number } }; rifle: { scope: { unit: string } } };
        };
      }
    ).__game.world;
    const mils = w.shot.truth.elev;
    if (w.rifle.scope.unit === 'mil') return mils.toFixed(1);
    return (Math.round(mils / 0.29089 / 0.25) * 0.25).toFixed(2); // MIL_PER_MOA, in the page
  });
}

/** CSS-px centre of the HUD pause button. */
export function pausePoint(page: Page): Promise<Point> {
  return page.evaluate(() => {
    const p = (
      window as unknown as { __game: { pause(): { cssX: number; cssY: number } } }
    ).__game.pause();
    return { x: p.cssX, y: p.cssY };
  });
}

export function perfStats(page: Page): Promise<PerfStats> {
  return page.evaluate(() => (window as unknown as { __perf(): PerfStats }).__perf());
}

export function perfReset(page: Page): Promise<void> {
  return page.evaluate(() => (window as unknown as { __perf: { reset(): void } }).__perf.reset());
}
