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
      lesson: { shots: number; hits: number; spec: { id: string; target: number } };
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
    };
  });
}

/** Waits until a question is on screen waiting for an answer. */
export async function waitForAsk(page: Page, timeout = 15_000): Promise<void> {
  await expect
    .poll(async () => (await probe(page))?.shotPhase, { timeout, message: 'a question' })
    .toBe('ask');
}

/** Taps the pad key that gives `cmd` (`d0`..`d9`, `dot`, `back`, `enter`, `card`, `zoom`, `left`, `opt0`..). */
export async function tapKey(page: Page, cmd: string): Promise<void> {
  const at = await page.evaluate((cmd) => {
    const keys = (
      window as unknown as {
        __game: { keys(): { cmd: string; live: boolean; cssX: number; cssY: number }[] };
      }
    ).__game.keys();
    const k = keys.find((k) => k.cmd === cmd);
    return k ? { x: k.cssX, y: k.cssY, live: k.live } : null;
  }, cmd);
  if (!at) throw new Error(`no pad key "${cmd}"`);
  await page.touchscreen.tap(at.x, at.y);
}

/** Types a number on the pad by touch, then ENTER. */
export async function tapEntry(page: Page, text: string): Promise<void> {
  for (const ch of text) {
    await tapKey(page, ch === '.' ? 'dot' : `d${ch}`);
    await page.waitForTimeout(60);
  }
  await expect.poll(async () => (await probe(page))?.entry, { message: 'the entry' }).toBe(text);
  await tapKey(page, 'enter');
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
    return (Math.round(mils / 0.29089 / 0.25) * 0.25).toFixed(2);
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
