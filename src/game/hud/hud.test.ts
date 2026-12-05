import { describe, expect, it } from 'vitest';
import { STAGE } from '../../content/course';
import { PLAYFIELD_H } from '../../engine/display';
import { ALERT, DUSK, GOLD, UI } from '../../gfx/palette';
import type { Renderer, SpriteOpts, TextOpts } from '../../gfx/renderer';
import { createWorld, type World } from '../../sim/world';
import {
  BAR_H,
  BAR_RIGHT,
  BAR_X,
  barFraction,
  CLOCK_LOW,
  CLOCK_RIGHT,
  clockSeconds,
  FILL_EASE,
  FILL_FLASH,
  formatClock,
  formatStage,
  hudLayout,
  hudModule,
  hudTextBuilds,
  MATCH_BAR_RIGHT,
  MATCH_BAR_X,
  NumberText,
  PIP_FLASH_TICKS,
  PIP_X,
  SPARK_COUNT,
  SPARK_LIFE,
} from './index';
import { BAND_MIN, computeHudLayout, defaultViewport, inRect, PAUSE_HIT_CSS } from './layout';

describe('HUD layout', () => {
  it('overlays the playfield when there is no room for bands', () => {
    const l = computeHudLayout(defaultViewport(240, PLAYFIELD_H, 0));
    expect(l.topBand).toBe(false);
    expect(l.bottomBand).toBe(false);
    expect(l.topRowY).toBeGreaterThanOrEqual(0);
    // The scope leaves y 0–15 clear for the row.
    expect(l.topRowY + 9).toBeLessThanOrEqual(16);
    expect(l.bottomRowY).toBeLessThan(PLAYFIELD_H);
  });

  it('uses bands once they are tall enough', () => {
    const l = computeHudLayout(defaultViewport(240, PLAYFIELD_H + BAND_MIN * 2, BAND_MIN));
    expect(l.topBand).toBe(true);
    expect(l.bottomBand).toBe(true);
    expect(l.topRowY).toBeLessThan(l.pfTop);
    expect(l.bottomRowY).toBeGreaterThanOrEqual(l.pfBottom);
  });

  it('keeps the pause target at 44 CSS px and inside the buffer', () => {
    const v = defaultViewport(240, 480, 40);
    const l = computeHudLayout(v);
    expect(l.pauseHit.w).toBeGreaterThanOrEqual(Math.floor(PAUSE_HIT_CSS * v.logicalPerCss));
    expect(l.pauseHit.x + l.pauseHit.w).toBeLessThanOrEqual(240);
    expect(l.pauseHit.y).toBeGreaterThanOrEqual(0);
    expect(inRect(l.pauseHit, l.pauseIcon.x + 2, l.pauseIcon.y + 2)).toBe(true);
  });

  it('moves the rows inside the safe area', () => {
    const v = defaultViewport(240, 400, 0);
    v.safe.top = 12;
    v.safe.right = 10;
    const l = computeHudLayout(v);
    expect(l.topRowY).toBeGreaterThanOrEqual(12);
    expect(l.right).toBeLessThanOrEqual(230);
  });
});

describe('NumberText', () => {
  it('rebuilds the string only when the number changes', () => {
    const t = new NumberText(formatStage);
    expect(t.get(2)).toBe('STAGE 2');
    t.get(2);
    t.get(2);
    expect(t.builds).toBe(1);
    expect(t.get(3)).toBe('STAGE 3');
    expect(t.builds).toBe(2);
  });
});

interface RectCall {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}
interface SpriteCall {
  id: string;
  x: number;
  y: number;
  frame: number;
  flash: boolean;
}
interface TextCall {
  str: string;
  x: number;
  y: number;
  color: string | undefined;
  align: string;
}

/** Records what the HUD draws. */
class FakeRenderer implements Renderer {
  hi = null;
  readonly ctx = null as unknown as CanvasRenderingContext2D;
  readonly width = 240;
  offsetY: number;
  shakeX = 0;
  shakeY = 0;
  rects: RectCall[] = [];
  sprites: SpriteCall[] = [];
  texts: TextCall[] = [];
  constructor(readonly height = PLAYFIELD_H) {
    this.offsetY = Math.floor((height - PLAYFIELD_H) / 2);
  }
  sprite(id: string, x: number, y: number, opts?: SpriteOpts): void {
    this.sprites.push({ id, x, y, frame: opts?.frame ?? 0, flash: opts?.flash ?? false });
  }
  rect(x: number, y: number, w: number, h: number, color: string): void {
    this.rects.push({ x, y, w, h, color });
  }
  text(str: string, x: number, y: number, opts?: TextOpts): void {
    this.texts.push({ str, x, y, color: opts?.color, align: opts?.align ?? 'left' });
  }
  circle(): void {}
}

const DT = 1 / 60;
const INNER_W = BAR_RIGHT - BAR_X - 2;

function setup(lessonId: string): World {
  const w = createWorld({ lessonId });
  hudModule.init?.(w);
  return w;
}

/** As `game.step` does, for the HUD's system alone. */
function tick(w: World): void {
  w.tick++;
  hudModule.systems?.[0]?.update(w, DT);
}

function step(w: World, seconds: number): void {
  // One tick over, so a timer of exactly `seconds` has run out whatever the rounding.
  const n = Math.round(seconds / DT) + 1;
  for (let i = 0; i < n; i++) tick(w);
}

function render(w: World, height = PLAYFIELD_H): FakeRenderer {
  const r = new FakeRenderer(height);
  hudModule.layers?.[0]?.draw(w, r, 0);
  return r;
}

const fillOf = (r: FakeRenderer): RectCall | undefined =>
  r.rects.find((c) => c.color === GOLD.base && c.h === BAR_H - 2);
const sparksOf = (r: FakeRenderer): RectCall[] =>
  r.rects.filter((c) => c.w === c.h && c.w <= 2 && c.color !== DUSK.outline);

describe('HUD progress bar', () => {
  it('draws the frame and track from x 6 to x 170 and no fill at zero', () => {
    const r = render(setup('u1-open'));
    const y = hudLayout().topRowY + 1;
    expect(r.rects).toContainEqual({
      x: BAR_X,
      y,
      w: BAR_RIGHT - BAR_X,
      h: BAR_H,
      color: GOLD.dark,
    });
    expect(r.rects).toContainEqual({
      x: BAR_X + 1,
      y: y + 1,
      w: INNER_W,
      h: BAR_H - 2,
      color: DUSK.outline,
    });
    expect(fillOf(r)).toBeUndefined();
    expect(r.texts).toEqual([]);
  });

  it('fills as shots over the target', () => {
    const w = setup('u1-open');
    const target = w.lesson.spec.target;
    w.lesson.shots = target / 2;
    expect(barFraction(w)).toBe(0.5);
    step(w, FILL_EASE);
    let r = render(w);
    expect(fillOf(r)?.w).toBe(INNER_W / 2);
    expect(fillOf(r)?.x).toBe(BAR_X + 1);
    expect(r.rects.some((c) => c.color === GOLD.light && c.h === 1)).toBe(true);

    w.lesson.shots = target;
    step(w, FILL_EASE);
    r = render(w);
    expect(fillOf(r)?.w).toBe(INNER_W);

    w.lesson.shots = target + 3;
    expect(barFraction(w)).toBe(1);
  });

  it('eases toward its value and flashes the newly filled part', () => {
    const w = setup('u1-open');
    w.lesson.shots = w.lesson.spec.target / 2;
    step(w, FILL_EASE / 3);
    const r = render(w);
    const fill = fillOf(r)?.w ?? 0;
    expect(fill).toBeGreaterThan(0);
    expect(fill).toBeLessThan(INNER_W / 2);
    const hot = r.rects.find((c) => c.color === GOLD.hot);
    expect(hot).toMatchObject({ x: BAR_X + 1, w: fill });

    step(w, FILL_FLASH);
    expect(render(w).rects.some((c) => c.color === GOLD.hot)).toBe(false);
  });

  it('shows a string started part-way at once', () => {
    const w = setup('u1-open');
    w.lesson.shots = w.lesson.spec.target / 2;
    w.events.emit('runStarted', { time: w.lesson.shots });
    expect(fillOf(render(w))?.w).toBe(INNER_W / 2);
  });

  it('is empty, not broken, for a string with no target yet', () => {
    const base = createWorld({ lessonId: 'coldbore' }).lesson.spec;
    const w = createWorld({ spec: { ...base, target: 0 } });
    w.lesson.shots = 2;
    expect(barFraction(w)).toBe(0);
  });

  it('never writes the world', () => {
    const w = setup('u1-test');
    w.lesson.shots = 3;
    w.events.emit('runOver', { victory: true });
    const before = JSON.stringify([w.lesson, w.run, w.shot, w.phase, w.rng.next()]);
    const w2 = setup('u1-test');
    w2.lesson.shots = 3;
    w2.events.emit('runOver', { victory: true });
    step(w2, 0.5);
    render(w2);
    // The sim's stream is where the other world's was: the sparks used their own.
    expect(JSON.stringify([w2.lesson, w2.run, w2.shot, w2.phase, w2.rng.next()])).toBe(before);
  });
});

describe('HUD misses', () => {
  const pips = (r: FakeRenderer): SpriteCall[] => r.sprites.filter((s) => s.id === 'icon_strike');

  it('has no pips outside a Qualification', () => {
    for (const id of ['u1-open', 'u1-peek', 'coldbore', 'match']) {
      expect(pips(render(setup(id)))).toEqual([]);
    }
  });

  it('shows three pips in a Qualification, filled from the left as lives drop', () => {
    const w = setup('u1-test');
    let p = pips(render(w));
    expect(p.map((s) => s.x)).toEqual(PIP_X.map((x) => x + 4));
    expect(p.map((s) => s.frame)).toEqual([0, 0, 0]);

    w.run.lives = 2;
    expect(pips(render(w)).map((s) => s.frame)).toEqual([1, 0, 0]);
    w.run.lives = 1;
    p = pips(render(w));
    expect(p.map((s) => s.frame)).toEqual([1, 1, 0]);
    expect(p.some((s) => s.flash)).toBe(false);
    w.run.lives = 0;
    expect(pips(render(w)).map((s) => s.frame)).toEqual([1, 1, 1]);
  });

  it('flashes the newly filled pip white for two frames', () => {
    const w = setup('u1-test');
    step(w, 0.1);
    w.run.lives = 1;
    w.events.emit('lifeLost', { livesLeft: 1 });
    for (let i = 0; i < PIP_FLASH_TICKS; i++) {
      expect(pips(render(w)).map((s) => s.flash)).toEqual([false, true, false]);
      tick(w);
    }
    expect(pips(render(w)).map((s) => s.flash)).toEqual([false, false, false]);
  });
});

describe('HUD in Cold Bore', () => {
  const snow = (r: FakeRenderer): SpriteCall[] => r.sprites.filter((s) => s.id === 'icon_snow');

  it('shows the snowflake until the first shot is graded', () => {
    const w = setup('coldbore');
    expect(snow(render(w))).toHaveLength(1);
    expect(snow(render(w))[0]).toMatchObject({ x: (PIP_X[0] as number) + 4 });
    w.lesson.coldBore = false;
    expect(snow(render(w))).toEqual([]);
    w.lesson.coldBore = true;
    expect(snow(render(w))).toEqual([]);
  });

  it('shows it nowhere else', () => {
    for (const id of ['u1-open', 'u1-test', 'match']) {
      expect(snow(render(setup(id)))).toEqual([]);
    }
  });
});

describe('HUD in the Match', () => {
  function match(n: number, shots: number, timeLeft: number): World {
    const w = setup('match');
    w.lesson.stage.n = n;
    w.lesson.stage.shots = shots;
    w.lesson.stage.timeLeft = timeLeft;
    w.events.emit('runStarted', { time: 0 });
    return w;
  }

  it('formats the clock as m:ss, rounding up', () => {
    expect(formatClock(150)).toBe('2:30');
    expect(formatClock(60)).toBe('1:00');
    expect(formatClock(9)).toBe('0:09');
    expect(formatClock(-3)).toBe('0:00');
    expect(clockSeconds(STAGE.par)).toBe(STAGE.par);
    expect(clockSeconds(19.2)).toBe(20);
    expect(clockSeconds(0.01)).toBe(1);
    expect(clockSeconds(0)).toBe(0);
    expect(clockSeconds(-1)).toBe(0);
  });

  it('shows the stage, the stage bar and the clock', () => {
    const w = match(3, STAGE.shots / 2, 95.5);
    const r = render(w);
    const y = hudLayout().topRowY;
    expect(r.texts).toContainEqual({ str: 'STAGE 3', x: BAR_X, y, color: UI.text, align: 'left' });
    expect(r.texts).toContainEqual({
      str: '1:36',
      x: CLOCK_RIGHT,
      y,
      color: UI.text,
      align: 'right',
    });
    expect(r.rects).toContainEqual({
      x: MATCH_BAR_X,
      y: y + 1,
      w: MATCH_BAR_RIGHT - MATCH_BAR_X,
      h: BAR_H,
      color: GOLD.dark,
    });
    expect(fillOf(r)?.w).toBe((MATCH_BAR_RIGHT - MATCH_BAR_X - 2) / 2);
    expect(MATCH_BAR_RIGHT - MATCH_BAR_X).toBeGreaterThan(60);
    expect(CLOCK_RIGHT).toBeLessThan(hudLayout().pauseIcon.x);
  });

  it('turns the clock orange under 20 seconds', () => {
    const colorAt = (t: number): string | undefined =>
      render(match(1, 0, t)).texts.find((c) => c.align === 'right')?.color;
    expect(colorAt(CLOCK_LOW)).toBe(UI.text);
    expect(colorAt(CLOCK_LOW - 0.1)).toBe(ALERT.light);
    expect(colorAt(0)).toBe(ALERT.light);
  });

  it('empties the bar at once when the next stage starts', () => {
    const w = match(1, STAGE.shots, 30);
    w.lesson.stage.n = 2;
    w.lesson.stage.shots = 0;
    tick(w);
    expect(fillOf(render(w))).toBeUndefined();
  });

  it('builds no strings in steady frames', () => {
    const w = match(2, 3, 100);
    render(w);
    const builds = hudTextBuilds(w);
    for (let i = 0; i < 10; i++) {
      // Inside one whole second.
      w.lesson.stage.timeLeft -= 0.05;
      tick(w);
      render(w);
    }
    expect(hudTextBuilds(w)).toBe(builds);
    w.lesson.stage.timeLeft = 98.9;
    render(w);
    expect(hudTextBuilds(w)).toBe(builds + 1);
  });
});

describe('HUD sparks', () => {
  it('throws 12 gold sparks along the bar when a string is finished', () => {
    const w = setup('u1-open');
    expect(sparksOf(render(w))).toEqual([]);
    w.events.emit('runOver', { victory: true });
    const sparks = sparksOf(render(w));
    expect(sparks).toHaveLength(SPARK_COUNT);
    for (const s of sparks) {
      expect(s.x).toBeGreaterThanOrEqual(BAR_X);
      expect(s.x).toBeLessThanOrEqual(BAR_RIGHT);
      expect([GOLD.hot, GOLD.light, GOLD.base]).toContain(s.color);
    }
    // Spread along the whole bar, not bunched.
    const xs = sparks.map((s) => s.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(INNER_W * 0.75);

    step(w, SPARK_LIFE);
    expect(sparksOf(render(w))).toEqual([]);
  });

  it('throws none on a cease-fire', () => {
    const w = setup('u1-test');
    w.events.emit('runOver', { victory: false });
    expect(sparksOf(render(w))).toEqual([]);
  });
});

describe('HUD pause and bands', () => {
  it('draws the pause sprite at pauseIcon', () => {
    const r = render(setup('u1-open'));
    const icon = hudLayout().pauseIcon;
    expect(r.sprites).toContainEqual({
      id: 'icon_pause',
      x: icon.x + 4,
      y: icon.y + 4,
      frame: 0,
      flash: false,
    });
  });

  it('draws no bands on a short screen and keeps the row above y 16', () => {
    const r = render(setup('u1-test'));
    expect(r.rects.some((c) => c.color === DUSK.dark)).toBe(false);
    for (const c of r.rects) expect(c.y + c.h).toBeLessThanOrEqual(16);
  });

  it('fills the bands on a tall screen and puts the row in the top one', () => {
    const r = render(setup('u1-open'), 520);
    const l = hudLayout();
    expect(r.rects).toContainEqual({ x: 0, y: 0, w: 240, h: l.pfTop, color: DUSK.dark });
    expect(r.rects).toContainEqual({ x: 0, y: l.pfTop - 1, w: 240, h: 1, color: GOLD.dark });
    expect(r.rects).toContainEqual({
      x: 0,
      y: l.pfBottom,
      w: 240,
      h: 520 - l.pfBottom,
      color: DUSK.dark,
    });
    const frame = r.rects.find((c) => c.color === GOLD.dark && c.h === BAR_H);
    expect((frame?.y ?? 0) + BAR_H).toBeLessThan(l.pfTop);
    // The renderer is left as it was found.
    expect(r.offsetY).toBe(l.pfTop);
  });
});
