import type { GameEvents } from '../../engine/events';
import { createRng, type Rng } from '../../engine/rng';
import { RAMP, fxFor } from '../../gfx/fx';
import { DUSK } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { getCompiled } from '../../gfx/spriteCache';
import type { DrawLayer, System, World } from '../../sim/world';

export const MARKS_Z = 75;
export const CEASE_Z = 90;

// Places and timings from docs/art-direction.md → "Motion and juice" and docs/design.md → "The screen".
export const SCOPE_X = 120;
export const SCOPE_Y = 116;
/** IMPACT and MISS sit low in the scope, clear of the plate at its centre. */
export const MARK_X = 120;
export const MARK_Y = 196;
export const HIT_HOLD = 0.6;
export const HIT_POP = 0.08;
export const MISS_POP = 0.12;
const SETTLE = 0.06;
export const HIT_SPARKS = 6;
/** Between the typed value (from x 124) and the unit at the right edge of the entry line. */
export const TICK_X = 204;
export const TICK_Y = 263;
export const TICK_TIME = 0.5;
export const TICK_POP = 0.1;
/** Mirage's row: the one part of the screen the cease-fire leaves lit. */
export const ROW_TOP = 214;
export const ROW_BOTTOM = 250;
export const CEASE_TIME = 0.6;
/** What is dimmed keeps 25% of its light. */
export const CEASE_DIM = 0.75;
export const CEASE_X = SCOPE_X;
export const CEASE_Y = SCOPE_Y;
export const STAGE_SPARKS = 20;
/** The chord across the scope 10 px below its top edge. */
const STAGE_SPARK_Y = 30;
const STAGE_SPARK_HALF = 42;
export const PATCH_X = 120;
export const PATCH_Y = 150;
export const PATCH_TIME = 0.4;
/** The patch sprites are 18 px: doubled, so the award reads in the middle of the screen. */
export const PATCH_SCALE = 2;
/** Units with a patch: the ten, and the Hunt (11). */
export const UNIT_COUNT = 11;

const OFF = -1;

/**
 * Everything on screen, as start times in `w.time` seconds (`OFF`, −1, when not showing).
 * Read it in tests; only this module writes it.
 */
export interface Juice {
  readonly rng: Rng;
  /** `mark_hit`. */
  hitT: number;
  /** `mark_miss`: stays until the next step is asked. */
  missT: number;
  /** `icon_tick` or `icon_cross` on the entry line. */
  tickT: number;
  tickRight: boolean;
  /** The dim; `mark_cease` lands `CEASE_TIME` later. */
  ceaseT: number;
  ceaseLanded: boolean;
  /** A promotion or a mastery has already sounded for this question. */
  promoted: boolean;
  patchT: number;
  /** Sprite id of the dropping patch. */
  patchId: string;
}

const states = new WeakMap<World, Juice>();

/** The juice state of a world `juiceModule.init` ran on, if any. */
export function juiceFor(w: World): Juice | undefined {
  return states.get(w);
}

function createJuice(seed: string): Juice {
  return {
    rng: createRng(`${seed}#juice`),
    hitT: OFF,
    missT: OFF,
    tickT: OFF,
    tickRight: false,
    ceaseT: OFF,
    ceaseLanded: false,
    promoted: false,
    patchT: OFF,
    patchId: '',
  };
}

// Payloads are shared and frozen so reacting to an event allocates nothing.
const SHAKE_FIRED = Object.freeze({ mag: 2, dur: 0.15 });
const SHAKE_MISS = Object.freeze({ mag: 2, dur: 0.2 });
const SHAKE_CEASE = Object.freeze({ mag: 3, dur: 0.3 });
const HAPTIC_LIGHT = Object.freeze({ kind: 'light' as const });
const HAPTIC_MEDIUM = Object.freeze({ kind: 'medium' as const });
const HAPTIC_HEAVY = Object.freeze({ kind: 'heavy' as const });
// The sound waits for the mark, so it lands with it even if the world stops ticking.
const SFX_CEASE = Object.freeze({ id: 'cease', delay: CEASE_TIME });
const SFX_MASTERED = Object.freeze({ id: 'mastered' });
const SFX_PROMOTE = Object.freeze({ id: 'promote' });
const SFX_STAGE = Object.freeze({ id: 'stage' });
const SFX_PATCH = Object.freeze({ id: 'patch', delay: PATCH_TIME });
const TOAST_MASTERED = Object.freeze({ text: 'MASTERED' });
const PATCH_IDS: readonly string[] = Array.from(
  { length: UNIT_COUNT },
  (_, i) => `patch_u${i + 1}`,
);

function clearAll(s: Juice): void {
  s.hitT = OFF;
  s.missT = OFF;
  s.tickT = OFF;
  s.ceaseT = OFF;
  s.ceaseLanded = false;
  s.promoted = false;
  s.patchT = OFF;
}

function onShotFired(w: World): void {
  w.events.emit('shake', SHAKE_FIRED);
  w.events.emit('haptic', HAPTIC_MEDIUM);
}

function onShotLanded(w: World, s: Juice, p: GameEvents['shotLanded']): void {
  if (p.hit) {
    s.hitT = w.time;
    s.missT = OFF;
    // Without the fx module there is no particle pool, and the sparks are skipped.
    // The white ramp starts at PLATE.hot. Steel throws sparks; an animal throws nothing.
    if (w.shot.q?.kind !== 'hunt') {
      fxFor(w)?.sparks(HIT_SPARKS, SCOPE_X, SCOPE_Y, -Math.PI / 2, Math.PI, RAMP.white, 70);
    }
    w.events.emit('haptic', HAPTIC_LIGHT);
    return;
  }
  s.missT = w.time;
  s.hitT = OFF;
  w.events.emit('shake', SHAKE_MISS);
  w.events.emit('haptic', HAPTIC_HEAVY);
}

function onQuestionGraded(w: World, s: Juice, p: GameEvents['questionGraded']): void {
  // A flown shot is marked when it lands.
  if (p.flown) return;
  s.tickT = w.time;
  s.tickRight = p.right;
  if (!p.right) w.events.emit('shake', SHAKE_MISS);
}

function onStepAsked(s: Juice): void {
  s.missT = OFF;
}

function onQuestionAsked(s: Juice): void {
  s.promoted = false;
}

function onCeaseFire(w: World, s: Juice): void {
  s.ceaseT = w.time;
  s.ceaseLanded = false;
  w.events.emit('sfx', SFX_CEASE);
}

function onItemGraded(w: World, s: Juice, p: GameEvents['itemGraded']): void {
  if (p.to === 5 && p.from < 5) {
    w.events.emit('toast', TOAST_MASTERED);
    w.events.emit('sfx', SFX_MASTERED);
    s.promoted = true;
    return;
  }
  if (p.to > p.from && !s.promoted) {
    s.promoted = true;
    w.events.emit('sfx', SFX_PROMOTE);
  }
}

function onStageOver(w: World, s: Juice, p: GameEvents['stageOver']): void {
  w.events.emit('sfx', SFX_STAGE);
  if (!p.clean) return;
  const fx = fxFor(w);
  if (!fx) return;
  const lane = (STAGE_SPARK_HALF * 2) / STAGE_SPARKS;
  for (let i = 0; i < STAGE_SPARKS; i++) {
    // One spark per lane, so they cover the width however the rng lands.
    const x = SCOPE_X - STAGE_SPARK_HALF + (i + s.rng.range(0.2, 0.8)) * lane;
    fx.sparks(1, x, STAGE_SPARK_Y, Math.PI / 2, 0.5, RAMP.gold, 110);
  }
}

/**
 * The unit's patch falls into the middle of the screen and stamps, on the cease layer of
 * the string's own screen. It stays until `clearPatch` or the next `runStarted`. A screen
 * that draws over the string (a results overlay) uses `drawPatchDrop` with its own clock.
 */
export function dropPatch(w: World, unit: number): void {
  const s = states.get(w);
  const id = PATCH_IDS[unit - 1];
  if (!s || !id) return;
  s.patchT = w.time;
  s.patchId = id;
  w.events.emit('sfx', SFX_PATCH);
}

export function clearPatch(w: World): void {
  const s = states.get(w);
  if (s) s.patchT = OFF;
}

export function initJuice(w: World): void {
  const s = createJuice(w.run.seed);
  states.set(w, s);
  const ev = w.events;
  ev.on('runStarted', () => clearAll(s));
  ev.on('questionAsked', () => onQuestionAsked(s));
  ev.on('stepAsked', () => onStepAsked(s));
  ev.on('shotFired', () => onShotFired(w));
  ev.on('shotLanded', (p) => onShotLanded(w, s, p));
  ev.on('questionGraded', (p) => onQuestionGraded(w, s, p));
  ev.on('ceaseFire', () => onCeaseFire(w, s));
  ev.on('itemGraded', (p) => onItemGraded(w, s, p));
  ev.on('stageOver', (p) => onStageOver(w, s, p));
}

/** Retires what has run its course, so the state says what is on screen. */
export const juiceSystem: System = {
  name: 'juice',
  update(w) {
    const s = states.get(w);
    if (!s) return;
    const now = w.time;
    if (s.hitT !== OFF && now - s.hitT >= HIT_HOLD) s.hitT = OFF;
    if (s.tickT !== OFF && now - s.tickT >= TICK_TIME) s.tickT = OFF;
    if (s.ceaseT !== OFF && !s.ceaseLanded && now - s.ceaseT >= CEASE_TIME) {
      s.ceaseLanded = true;
      w.events.emit('shake', SHAKE_CEASE);
    }
  },
};

// --- Drawing ---

/** Scale of something slammed down: `from`× at 0, 1× from `dur` on, speeding up as it lands. */
export function popScale(t: number, dur: number, from = 2): number {
  if (t >= dur) return 1;
  const k = t <= 0 ? 0 : t / dur;
  return from - (from - 1) * k * k;
}

/** How dark the cease-fire has made the screen, `t` seconds in: 0 to `CEASE_DIM`. */
export function ceaseAlpha(t: number): number {
  return CEASE_DIM * Math.min(1, Math.max(0, t / CEASE_TIME));
}

/** How far the patch has fallen, 0 (off the top) to 1 (landed): it gathers speed. */
export function patchFall(t: number): number {
  if (t >= PATCH_TIME) return 1;
  const k = t <= 0 ? 0 : t / PATCH_TIME;
  return k * k;
}

/** A sprite about its anchor at any scale, in whole pixels (the renderer only draws 1×). */
function spriteScaled(r: Renderer, id: string, x: number, y: number, scale: number): void {
  if (scale === 1) {
    r.sprite(id, x, y);
    return;
  }
  const c = getCompiled(id);
  if (!c) return;
  const w = Math.round(c.w * scale);
  const h = Math.round(c.h * scale);
  const dx = Math.round(x + r.shakeX) - Math.round(c.ox * scale);
  const dy = Math.round(y + r.offsetY + r.shakeY) - Math.round(c.oy * scale);
  r.ctx.drawImage(c.sheet, 0, 0, c.w, c.h, dx, dy, w, h);
}

/** A mark slammed down: it scales in, lands a pixel deep, then sits back. */
function drawMark(r: Renderer, id: string, x: number, y: number, t: number, pop: number): void {
  const dip = t >= pop && t < pop + SETTLE ? 1 : 0;
  spriteScaled(r, id, x, y + dip, popScale(t, pop));
}

/**
 * The patch drop at `t` seconds, for a screen with its own clock: the patch falls from
 * above the screen to (x, y), twice its landed size at the top, and stamps at `PATCH_TIME`.
 */
export function drawPatchDrop(
  r: Renderer,
  unit: number,
  t: number,
  x = PATCH_X,
  y = PATCH_Y,
  scale = PATCH_SCALE,
): void {
  const id = PATCH_IDS[unit - 1];
  if (id) drawPatch(r, id, t, x, y, scale);
}

function drawPatch(r: Renderer, id: string, t: number, x: number, y: number, scale: number): void {
  if (t < 0) return;
  const k = patchFall(t);
  // From just above the screen, bands included.
  const y0 = -r.offsetY - 18 * scale;
  const dip = t >= PATCH_TIME && t < PATCH_TIME + SETTLE ? 1 : 0;
  spriteScaled(r, id, x, y0 + (y - y0) * k + dip, scale * (2 - k));
}

function drawMarks(w: World, r: Renderer, alpha: number): void {
  const s = states.get(w);
  if (!s) return;
  // `alpha` is how far this frame is past the last tick.
  const now = w.time + alpha / 60;

  if (s.tickT !== OFF && now - s.tickT < TICK_TIME) {
    const id = s.tickRight ? 'icon_tick' : 'icon_cross';
    spriteScaled(r, id, TICK_X, TICK_Y, popScale(now - s.tickT, TICK_POP));
  }
  if (s.hitT !== OFF && now - s.hitT < HIT_HOLD) {
    // IMPACT pops up to size; MISS is slammed down from twice it.
    spriteScaled(r, 'mark_hit', MARK_X, MARK_Y, popScale(now - s.hitT, HIT_POP, 0.5));
  }
  if (s.missT !== OFF) drawMark(r, 'mark_miss', MARK_X, MARK_Y, now - s.missT, MISS_POP);
}

function drawCease(w: World, r: Renderer, alpha: number): void {
  const s = states.get(w);
  if (!s) return;
  const now = w.time + alpha / 60;

  if (s.ceaseT !== OFF) {
    const t = now - s.ceaseT;
    const ctx = r.ctx;
    // Past the edges, so the shake and the bands on tall phones are covered too.
    const top = -r.offsetY - 4;
    const bottom = r.height - r.offsetY + 4;
    ctx.globalAlpha = ceaseAlpha(t);
    r.rect(-4, top, r.width + 8, ROW_TOP - top, DUSK.outline);
    r.rect(-4, ROW_BOTTOM, r.width + 8, bottom - ROW_BOTTOM, DUSK.outline);
    ctx.globalAlpha = 1;
    if (t >= CEASE_TIME) drawMark(r, 'mark_cease', CEASE_X, CEASE_Y, t - CEASE_TIME, MISS_POP);
  }

  if (s.patchT !== OFF) drawPatch(r, s.patchId, now - s.patchT, PATCH_X, PATCH_Y, PATCH_SCALE);
}

export const juiceLayers: readonly DrawLayer[] = [
  { name: 'marks', z: MARKS_Z, draw: drawMarks },
  { name: 'cease', z: CEASE_Z, draw: drawCease },
];
