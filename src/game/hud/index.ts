import { LESSON_TARGETS, STAGE } from '../../content/course';
import type { Layout } from '../../engine/display';
import { createRng, type Rng } from '../../engine/rng';
import { measure } from '../../gfx/font';
import { ALERT, DUSK, GOLD, UI } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { WORLD_W } from '../../sim/types';
import type { System, World } from '../../sim/world';
import type { GameModule } from '../module';
import {
  computeHudLayout,
  defaultViewport,
  inRect,
  viewportFromLayout,
  type HudLayout,
  type Rect,
} from './layout';

export { computeHudLayout, type HudLayout, type HudViewport } from './layout';

/** The progress bar, buffer px: x 6 to 170, inside the 9 px top row. */
export const BAR_X = 6;
export const BAR_RIGHT = 170;
export const BAR_H = 7;
/** Left edges of the miss pips (9 px each). Cold Bore's snowflake takes the first slot. */
export const PIP_X: readonly number[] = [180, 192, 204];
const PIP_HALF = 4;
const PIPS_RIGHT = (PIP_X[2] as number) + PIP_HALF * 2 + 1;
/** The Match: `STAGE n` at the left, the clock ending where the pips would, the bar between. */
const ROW_GAP = 5;
export const MATCH_BAR_X = BAR_X + measure('STAGE 88') + ROW_GAP;
export const MATCH_BAR_RIGHT = PIPS_RIGHT - measure('8:88') - ROW_GAP;
export const CLOCK_RIGHT = PIPS_RIGHT;
/** The par clock turns orange under this many seconds. */
export const CLOCK_LOW = 20;

export const FILL_EASE = 0.3;
export const FILL_FLASH = 0.15;
/** A newly filled pip is white for this many ticks. */
export const PIP_FLASH_TICKS = 2;

export const SPARK_COUNT = 12;
export const SPARK_LIFE = 0.9;
const SPARK_GRAVITY = 220;

const BAND_COLOR = DUSK.dark;
const BAND_EDGE = GOLD.dark;
const STAGE_TEXT = { color: UI.text } as const;
const CLOCK_TEXT = { color: UI.text, align: 'right' } as const;
const CLOCK_LOW_TEXT = { color: ALERT.light, align: 'right' } as const;
const PIP_EMPTY = { frame: 0 } as const;
const PIP_FULL = { frame: 1 } as const;
const PIP_WHITE = { frame: 1, flash: true } as const;

/** Formats numbers into strings only when they change, so steady frames don't allocate. */
export class NumberText {
  private value = NaN;
  text = '';
  /** How many times the string was rebuilt (for tests). */
  builds = 0;
  constructor(private readonly format: (n: number) => string) {}

  get(n: number): string {
    if (n !== this.value) {
      this.value = n;
      this.text = this.format(n);
      this.builds++;
    }
    return this.text;
  }
}

export const formatStage = (n: number): string => `STAGE ${Math.max(0, Math.floor(n))}`;

/** Whole seconds as `m:ss`. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The seconds the clock shows: rounded up, so it reads 0:00 only when the time is gone. */
export const clockSeconds = (timeLeft: number): number => Math.max(0, Math.ceil(timeLeft));

interface Spark {
  /** Where along the bar it started, 0..1, and how far it has flown from there, px. */
  u: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  /** Seconds left; 0 = not drawn. */
  life: number;
}

/** How the HUD looks right now, per world. Never part of the sim. */
interface HudState {
  /** Fill fractions 0..1: on screen, where the ease began, and where it is going. */
  shown: number;
  from: number;
  target: number;
  /** Seconds into the ease. */
  t: number;
  /** Seconds of flash left, and the fraction the newly filled part starts at. */
  flashT: number;
  flashFrom: number;
  /** The tick each pip filled on. Counted in ticks so the flash is two frames whatever the system order. */
  pipTick: number[];
  sparks: Spark[];
  sparksLive: boolean;
  /** Presentation only: the sparks must not move the sim's stream. */
  rng: Rng;
  stage: NumberText;
  clock: NumberText;
}

const states = new WeakMap<World, HudState>();

/** How full the bar is: shots of the string's target, or of the stage's 8 in the Match. */
export function barFraction(w: World): number {
  const l = w.lesson;
  const match = l.spec.kind === 'match';
  // Cold Bore: items got right of items planned, since a missed one comes round again.
  const review = l.spec.kind === 'review';
  const of = match
    ? STAGE.shots
    : review
      ? Math.min(l.spec.items.length, LESSON_TARGETS.reviewMax)
      : l.spec.target;
  if (of <= 0) return 0;
  const f = (match ? l.stage.shots : review ? l.cleared : l.shots) / of;
  return f < 0 ? 0 : f > 1 ? 1 : f;
}

function snap(s: HudState, w: World): void {
  s.shown = s.from = s.target = barFraction(w);
  s.t = FILL_EASE;
  s.flashT = 0;
  s.flashFrom = s.shown;
  for (let i = 0; i < s.pipTick.length; i++) s.pipTick[i] = -PIP_FLASH_TICKS;
  for (let i = 0; i < s.sparks.length; i++) (s.sparks[i] as Spark).life = 0;
  s.sparksLive = false;
}

function stateOf(w: World): HudState {
  let s = states.get(w);
  if (!s) {
    const sparks: Spark[] = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
      sparks.push({ u: 0, dx: 0, dy: 0, vx: 0, vy: 0, life: 0 });
    }
    s = {
      shown: 0,
      from: 0,
      target: 0,
      t: 0,
      flashT: 0,
      flashFrom: 0,
      pipTick: [0, 0, 0],
      sparks,
      sparksLive: false,
      rng: createRng(`hud:${w.run.seed}`),
      stage: new NumberText(formatStage),
      clock: new NumberText(formatClock),
    };
    snap(s, w);
    states.set(w, s);
  }
  return s;
}

function burst(s: HudState): void {
  for (let i = 0; i < s.sparks.length; i++) {
    const p = s.sparks[i] as Spark;
    // Spread evenly along the bar, jittered inside each twelfth.
    p.u = (i + s.rng.next()) / s.sparks.length;
    p.dx = 0;
    p.dy = 0;
    p.vx = s.rng.range(-30, 30);
    p.vy = s.rng.range(-50, -15);
    p.life = SPARK_LIFE * s.rng.range(0.55, 1);
  }
  s.sparksLive = true;
}

function init(w: World): void {
  const s = stateOf(w);
  // A string can start part-way (`?t=`): show that at once rather than sweeping up to it.
  w.events.on('runStarted', () => snap(s, w));
  w.events.on('lifeLost', (e) => {
    const i = w.lesson.maxStrikes - e.livesLeft - 1;
    if (i >= 0 && i < s.pipTick.length) s.pipTick[i] = w.tick;
  });
  w.events.on('runOver', (e) => {
    if (e.victory) burst(s);
  });
}

const hudSystem: System = {
  name: 'hud',
  update(w, dt) {
    const s = stateOf(w);
    const target = barFraction(w);
    if (target > s.target) {
      s.from = s.flashFrom = s.shown;
      s.target = target;
      s.t = 0;
      s.flashT = FILL_FLASH;
    } else if (target < s.target) {
      // A new stage (or a restart): the bar empties at once.
      s.shown = s.from = s.target = s.flashFrom = target;
      s.t = FILL_EASE;
      s.flashT = 0;
    }
    if (s.t < FILL_EASE) {
      s.t = Math.min(FILL_EASE, s.t + dt);
      const k = 1 - s.t / FILL_EASE;
      s.shown = s.target + (s.from - s.target) * k * k;
    }
    if (s.flashT > 0) s.flashT = Math.max(0, s.flashT - dt);
    if (s.sparksLive) {
      let live = false;
      for (let i = 0; i < s.sparks.length; i++) {
        const p = s.sparks[i] as Spark;
        if (p.life <= 0) continue;
        p.life -= dt;
        p.vy += SPARK_GRAVITY * dt;
        p.dx += p.vx * dt;
        p.dy += p.vy * dt;
        if (p.life > 0) live = true;
      }
      s.sparksLive = live;
    }
  },
};

let layout: HudLayout = computeHudLayout(defaultViewport(WORLD_W, 400, 0));

/** main.ts forwards every display layout here (`display.onResize`). */
export function setHudViewport(l: Layout): void {
  layout = computeHudLayout(viewportFromLayout(l));
}

/** True when a tap at logical buffer (x, y) lands on the pause button's hit area. */
export function hudPauseHit(x: number, y: number): boolean {
  return inRect(layout.pauseHit, x, y);
}

/** The layout the HUD is drawing with (for tools, tests and the dev hooks). */
export function hudLayout(): HudLayout {
  return layout;
}

/** How many strings the HUD has built for this world (for tests: steady frames build none). */
export function hudTextBuilds(w: World): number {
  const s = stateOf(w);
  return s.stage.builds + s.clock.builds;
}

function drawBand(r: Renderer, b: Rect, edgeY: number): void {
  r.rect(b.x, b.y, b.w, b.h, BAND_COLOR);
  r.rect(b.x, edgeY, b.w, 1, BAND_EDGE);
}

function drawBar(r: Renderer, s: HudState, x: number, y: number, w: number): void {
  r.rect(x, y, w, BAR_H, GOLD.dark);
  const ix = x + 1;
  const iy = y + 1;
  const iw = w - 2;
  const ih = BAR_H - 2;
  r.rect(ix, iy, iw, ih, DUSK.outline);
  const fill = Math.round(iw * s.shown);
  if (fill > 0) {
    r.rect(ix, iy, fill, ih, GOLD.base);
    r.rect(ix, iy, fill, 1, GOLD.light);
    if (s.flashT > 0) {
      const start = Math.round(iw * s.flashFrom);
      if (fill > start) r.rect(ix + start, iy, fill - start, ih, GOLD.hot);
    }
  }
  if (!s.sparksLive) return;
  for (let i = 0; i < s.sparks.length; i++) {
    const p = s.sparks[i] as Spark;
    if (p.life <= 0) continue;
    const k = p.life / SPARK_LIFE;
    const color = k > 0.5 ? GOLD.hot : k > 0.25 ? GOLD.light : GOLD.base;
    const size = k > 0.3 ? 2 : 1;
    r.rect(ix + p.u * iw + p.dx, y + 3 + p.dy, size, size, color);
  }
}

function draw(w: World, r: Renderer): void {
  // A renderer the display layout doesn't describe (gallery, tests): overlay defaults.
  if (layout.height !== r.height || layout.pfTop !== r.offsetY || layout.width !== r.width) {
    layout = computeHudLayout(defaultViewport(r.width, r.height, r.offsetY));
  }
  const l = layout;
  const s = stateOf(w);
  const lesson = w.lesson;
  const kind = lesson.spec.kind;

  // The HUD works in buffer coordinates and never shakes.
  const oy = r.offsetY;
  const sx = r.shakeX;
  const sy = r.shakeY;
  r.offsetY = 0;
  r.shakeX = 0;
  r.shakeY = 0;

  if (l.topBand) drawBand(r, l.topBandRect, l.pfTop - 1);
  if (l.bottomBand) drawBand(r, l.bottomBandRect, l.pfBottom);

  // A safe-area inset on either side squeezes the row instead of hiding part of it.
  const shift = Math.min(0, l.pauseIcon.x - 3 - PIPS_RIGHT);
  const barX = Math.max(BAR_X, l.left);
  const y = l.topRowY;

  if (kind === 'match') {
    const stage = lesson.stage;
    const inset = barX - BAR_X;
    r.text(s.stage.get(stage.n), barX, y, STAGE_TEXT);
    drawBar(r, s, MATCH_BAR_X + inset, y + 1, MATCH_BAR_RIGHT + shift - MATCH_BAR_X - inset);
    r.text(
      s.clock.get(clockSeconds(stage.timeLeft)),
      CLOCK_RIGHT + shift,
      y,
      stage.timeLeft < CLOCK_LOW ? CLOCK_LOW_TEXT : CLOCK_TEXT,
    );
  } else {
    drawBar(r, s, barX, y + 1, BAR_RIGHT + shift - barX);
  }

  if (lesson.maxStrikes > 0) {
    const filled = lesson.maxStrikes - w.run.lives;
    for (let i = 0; i < PIP_X.length; i++) {
      const lit = w.tick - (s.pipTick[i] as number) < PIP_FLASH_TICKS;
      const opts = i >= filled ? PIP_EMPTY : lit ? PIP_WHITE : PIP_FULL;
      r.sprite('icon_strike', (PIP_X[i] as number) + PIP_HALF + shift, y + 4, opts);
    }
  } else if (kind === 'review' && lesson.coldBore === null) {
    r.sprite('icon_snow', (PIP_X[0] as number) + PIP_HALF + shift, y + 4);
  }

  r.sprite('icon_pause', l.pauseIcon.x + 4, l.pauseIcon.y + 4);

  r.offsetY = oy;
  r.shakeX = sx;
  r.shakeY = sy;
}

/** Presentation only: reads the world, never writes it. Its system moves only its own timers. */
export const hudModule: GameModule = {
  name: 'hud',
  init,
  systems: [hudSystem],
  layers: [{ name: 'hud', z: 100, draw }],
};
