import { expect, type CDPSession, type Page } from '@playwright/test';

// Everything here goes through the dev-only hooks `window.__scene`, `window.__game` and
// `window.__perf` (src/main.ts, docs/tech-stack.md → "Dev hooks"), so taps land on real
// item rects instead of hard-coded coordinates.

export interface Point {
  x: number;
  y: number;
}

/** PLACEHOLDER: the handful of world fields the smoke test reads. Extend it per game. */
export interface WorldProbe {
  tick: number;
  phase: string;
  time: number;
  playerX: number;
  score: number;
  lives: number;
  fallers: number;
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
      player: { x: number };
      fallers: { count: number };
      run: { score: number; lives: number; time: number };
    }
    const w = (window as unknown as { __game?: { world: W | null } }).__game?.world;
    if (!w) return null;
    return {
      tick: w.tick,
      phase: w.phase,
      time: w.run.time,
      playerX: w.player.x,
      score: w.run.score,
      lives: w.run.lives,
      fallers: w.fallers.count,
    };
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

/** A spot in the lower playfield, clear of the HUD: where a thumb rests. */
export async function thumbPoint(page: Page): Promise<Point> {
  const v = page.viewportSize();
  if (!v) throw new Error('no viewport');
  return { x: v.width / 2, y: v.height * 0.7 };
}

/** One finger held on the screen: the floating stick. */
export class Finger {
  private downAt: Point | null = null;

  private constructor(private readonly cdp: CDPSession) {}

  static async on(page: Page): Promise<Finger> {
    return new Finger(await page.context().newCDPSession(page));
  }

  get isDown(): boolean {
    return this.downAt !== null;
  }

  private send(type: 'touchStart' | 'touchMove' | 'touchEnd', p: Point | null): Promise<unknown> {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: p ? [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] : [],
    });
  }

  async down(p: Point): Promise<void> {
    if (this.downAt) await this.up();
    this.downAt = p;
    await this.send('touchStart', p);
  }

  /** Moves to an offset (CSS px) from where the finger landed. */
  async offset(dx: number, dy: number): Promise<void> {
    if (!this.downAt) throw new Error('finger is up');
    await this.send('touchMove', { x: this.downAt.x + dx, y: this.downAt.y + dy });
  }

  async up(): Promise<void> {
    if (!this.downAt) return;
    this.downAt = null;
    await this.send('touchEnd', null);
  }
}

export function perfStats(page: Page): Promise<PerfStats> {
  return page.evaluate(() => (window as unknown as { __perf(): PerfStats }).__perf());
}

export function perfReset(page: Page): Promise<void> {
  return page.evaluate(() => (window as unknown as { __perf: { reset(): void } }).__perf.reset());
}
