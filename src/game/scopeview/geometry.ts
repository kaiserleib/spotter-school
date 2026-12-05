// Where everything inside the scope sits. Pure: no canvas, no world writes.
//
// The scene is laid out in mils about the plate's centre (+x right, +y up), then put on
// the playfield (logical px, +y down) by `layoutScene`: the reticle is the centre of the
// scope and never moves, so the aim moves the world the other way.
import { SCOPE_VIEW } from '../../content/grading';
import { formatAngle, toUnit } from '../../optics';
import type { AngleUnit, Question, Shot, UnitSystem } from '../../sim/types';

/** The look of the range through the glass. Angles in mils, times in seconds. */
export const SCENE = {
  /** The post under the plate: this share of the plate's height, kept inside these. */
  standFrac: 0.6,
  standMin: 0.25,
  standMax: 1,
  /** The berm's top and the horizon, above the plate's top edge. */
  bermAbove: 0.3,
  horizonAbove: 0.9,
  /** The berm's half widths beyond the plate's edge, at its top and at its foot. */
  bermTop: 0.8,
  bermFoot: 1.5,
  /** With no question on show the range is laid out as if for a plate this tall. */
  emptyPlateH: 0.6,
  /** Sky bands: the pale one reaches this far above the horizon, the middle one this far. */
  skyHot: 1,
  skyLight: 2.6,
  /** Hill profiles are sampled every `hillStep` out to ±`hillSpan`. */
  hillSpan: 14,
  hillStep: 0.25,
  /** Streaks on the sand. */
  streaks: 12,
  /** The flag: its pole stands this far from the plate's centre (or clear of a wide plate). */
  flagSide: 1.2,
  flagClear: 0.5,
  flagPole: 1.2,
  flagLen: 0.55,
  flagHoist: 0.26,
  /** A flag flies about 4° from its pole for every mph of wind. */
  flagDegPerMph: 4,
  flagMaxDeg: 85,
  flagLimpDeg: 6,
  /** The kick on `shotFired`. */
  kick: 0.3,
  kickTime: 0.25,
  /** The plate's swing on a hit. */
  swingDeg: 7.4,
  swingTime: 0.8,
  swingHz: 2.5,
  /** The white flash on a hit: two 60 Hz frames. */
  flashTime: 2 / 60,
  /** The dust of a miss. */
  dustTime: 0.6,
  /** The trace: how high its arc stands over the impact, and how fast it fades once landed. */
  traceApex: 1.5,
  traceFade: 0.25,
  /** Shimmer: the most a band of the image is pushed sideways, and how many bands. */
  shimmer: 0.02,
  shimmerBands: 4,
  shimmerBandH: 0.15,
} as const;

const MPH_PER_MS = 2.23694;

/** Logical px per mil of the target image at this power. */
export function imageScale(zoom: 1 | 2): number {
  return SCOPE_VIEW.pxPerMil * zoom;
}

/** How far the view is thrown up `t` seconds after the trigger, mils. */
export function kickAt(t: number): number {
  if (!(t >= 0) || t >= SCENE.kickTime) return 0;
  const k = 1 - t / SCENE.kickTime;
  return SCENE.kick * k * k;
}

/** The plate's swing `t` seconds after a hit, radians: never more than 6°, still by 0.8 s. */
export function swingAt(t: number): number {
  if (!(t >= 0) || t >= SCENE.swingTime) return 0;
  const k = 1 - t / SCENE.swingTime;
  return ((SCENE.swingDeg * Math.PI) / 180) * k * k * Math.sin(Math.PI * 2 * SCENE.swingHz * t);
}

/** How far a flag stands off its pole in this wind, radians (0 = hanging straight down). */
export function flagAngle(speed: number, system: UnitSystem): number {
  const mph = system === 'imperial' ? speed : speed * MPH_PER_MS;
  const deg = Math.min(SCENE.flagMaxDeg, Math.max(SCENE.flagLimpDeg, mph * SCENE.flagDegPerMph));
  return (deg * Math.PI) / 180;
}

/**
 * Which way a flag blows across the view for a wind from `clock`, -1 (left) to 1 (right):
 * downwind, so a wind from 3 o'clock gives -1. 0 at 12 and 6, where it blows along the range.
 */
export function flagLean(clock: number): number {
  const s = -Math.sin((clock * Math.PI) / 6);
  return Math.abs(s) < 1e-9 ? 0 : s;
}

/** "L 0.4", "LOW 0.3": a miss by its larger axis, in the scope's unit. */
export function missLabel(x: number, y: number, unit: AngleUnit): string {
  if (Math.abs(x) >= Math.abs(y)) return `${x < 0 ? 'L' : 'R'} ${formatAngle(Math.abs(x), unit)}`;
  return `${y < 0 ? 'LOW' : 'HIGH'} ${formatAngle(Math.abs(y), unit)}`;
}

/**
 * A measured angle for the bracket: finer than a click, because a reading is graded to
 * 0.05 mil ("0.67", or "2.3" in MOA).
 */
export function readingLabel(mils: number, unit: AngleUnit): string {
  return unit === 'mil' ? mils.toFixed(2) : toUnit(mils, unit).toFixed(1);
}

/** The dimension a no-shot question measured, or null when it has no bracket. */
export function bracketDim(q: Question): 'h' | 'w' | null {
  if (q.kind === 'mill') return 'h';
  if (q.kind === 'read') return q.dim;
  return null;
}

/** The scene on the playfield, logical px (+y down). Filled in by `layoutScene`. */
export interface SceneLayout {
  /** Logical px per mil. */
  px: number;
  /** The plate's centre and size; `hasPlate` false when no question is on show. */
  hasPlate: boolean;
  plateX: number;
  plateY: number;
  plateW: number;
  plateH: number;
  /** Where the stand meets the sand, the berm's top, and the horizon. */
  groundY: number;
  bermTopY: number;
  horizonY: number;
  /** The berm's half widths at its top and foot. */
  bermTopHalf: number;
  bermFootHalf: number;
  /** The flag pole's x. */
  flagX: number;
}

export function createLayout(): SceneLayout {
  return {
    px: 0,
    hasPlate: false,
    plateX: 0,
    plateY: 0,
    plateW: 0,
    plateH: 0,
    groundY: 0,
    bermTopY: 0,
    horizonY: 0,
    bermTopHalf: 0,
    bermFootHalf: 0,
    flagX: 0,
  };
}

/**
 * Lays the scene out for the shot's question, aim and power. `kick` (mils) lifts the whole
 * image; the reticle is not part of it.
 */
export function layoutScene(shot: Shot, kick: number, out: SceneLayout): SceneLayout {
  const q = shot.q;
  const px = imageScale(shot.zoom);
  const w = q ? q.plateW : 0;
  const h = q ? q.plateH : SCENE.emptyPlateH;
  const stand = Math.min(SCENE.standMax, Math.max(SCENE.standMin, h * SCENE.standFrac));
  out.px = px;
  out.hasPlate = q !== null;
  out.plateX = SCOPE_VIEW.cx - shot.aimX * px;
  out.plateY = SCOPE_VIEW.cy + (shot.aimY - kick) * px;
  out.plateW = w * px;
  out.plateH = (q ? h : 0) * px;
  out.groundY = out.plateY + (h / 2 + stand) * px;
  out.bermTopY = out.plateY - (h / 2 + SCENE.bermAbove) * px;
  out.horizonY = out.plateY - (h / 2 + SCENE.horizonAbove) * px;
  out.bermTopHalf = (w / 2 + SCENE.bermTop) * px;
  out.bermFootHalf = (w / 2 + SCENE.bermFoot) * px;
  out.flagX = out.plateX + Math.max(SCENE.flagSide, w / 2 + SCENE.flagClear) * px;
  return out;
}

/**
 * The top of whatever stops a bullet at playfield `x`: the berm, its slope, or the far
 * sand at the horizon. A miss throws its dust no higher than this.
 */
export function surfaceY(l: SceneLayout, x: number): number {
  const d = Math.abs(x - l.plateX);
  if (d <= l.bermTopHalf) return l.bermTopY;
  if (d >= l.bermFootHalf) return l.horizonY;
  const t = (d - l.bermTopHalf) / (l.bermFootHalf - l.bermTopHalf);
  return l.bermTopY + (l.horizonY - l.bermTopY) * t;
}

// --- The hills ---

/** Samples in one hill profile. */
export const HILL_SAMPLES = Math.round((SCENE.hillSpan * 2) / SCENE.hillStep) + 1;

/** An integer hash to 0..1: the lattice of the value noise. */
export function hash01(seed: number, i: number): number {
  let h = (seed ^ Math.imul(i, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 1-D value noise, 0..1. */
export function valueNoise(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash01(seed, i);
  const b = hash01(seed, i + 1);
  return a + (b - a) * f * f * (3 - 2 * f);
}

/**
 * Fills `out` (HILL_SAMPLES long) with a ridge line in mils above the horizon: `base` to
 * `base + rise`, with features about `scale` mils across.
 */
export function hillProfile(
  out: Float32Array,
  seed: number,
  base: number,
  rise: number,
  scale: number,
): void {
  for (let i = 0; i < out.length; i++) {
    const x = (i * SCENE.hillStep) / scale;
    const n = valueNoise(seed, x) * 0.7 + valueNoise(seed + 77, x * 2.7) * 0.3;
    out[i] = base + rise * n;
  }
}

/**
 * Fills `out` with `SCENE.streaks` streaks on the sand, three numbers each: x in mils from
 * the plate, depth below the horizon in mils, and length in mils.
 */
export function sandStreaks(out: Float32Array, seed: number): void {
  for (let i = 0; i < SCENE.streaks; i++) {
    const depth = 0.25 + hash01(seed, i * 3 + 1) * 6;
    out[i * 3] = (hash01(seed, i * 3) * 2 - 1) * (SCENE.hillSpan - 2);
    out[i * 3 + 1] = depth;
    // Nearer sand is lower in the picture and its marks are longer.
    out[i * 3 + 2] = 0.4 + depth * 0.35 * (0.5 + hash01(seed, i * 3 + 2));
  }
}

// --- The trace ---

/** Where `traceAt` leaves its answer. */
export const tracePt = { x: 0, y: 0 };

/**
 * A point on the bullet's trace at `t` (0 at the muzzle, 1 at the impact): from `(sx, sy)`
 * under the scope's edge, over an apex above the impact, down into `(ex, ey)`. Writes
 * `tracePt`.
 */
export function traceAt(
  t: number,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  apex: number,
): void {
  // A quadratic curve whose control point hangs over the impact: it ends coming down.
  const cx = ex + (sx - ex) * 0.2;
  const cy = ey - apex * 2;
  const u = 1 - t;
  tracePt.x = u * u * sx + 2 * u * t * cx + t * t * ex;
  tracePt.y = u * u * sy + 2 * u * t * cy + t * t * ey;
}
