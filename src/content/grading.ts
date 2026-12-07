// Tolerances and the scope's geometry (docs/design.md → "Grading", "The screen").
import type { AngleUnit } from '../sim/types';

export const GRADING = {
  /** dope, windDope: within this many turret clicks of the card's value, inclusive. */
  dopeClicks: 1,
  /** call: within the larger of this many mils and `callFrac` of the true hold. */
  callMils: 0.2,
  callFrac: 0.15,
  /** read: tolerance in mils, below and from `readSplit` mils. */
  readSmall: 0.05,
  readLarge: 0.1,
  readSplit: 1,
  /** mill: the said range within this fraction of the true one. */
  rangeFrac: 0.05,
  /** Comparisons allow this much float error. */
  eps: 1e-6,
  /**
   * whole: a plate and range are only drawn if a `fairRangeFrac` range error still lands
   * on the plate vertically, for the player's rifle.
   */
  fairRangeFrac: 0.04,
  /**
   * whole: a milling item is only put in a whole-shot pool when at least this share of
   * its ranges are fair for the rifle (8 draws at 0.5 fall back one time in 256).
   */
  fairShareMin: 0.5,
  /**
   * whole: the widest wind hold asked for, mils; a stronger wind is called lighter. Inside
   * `SCOPE_VIEW.aimLimit`, with room to see the plate's edge.
   */
  holdMax: 4.5,
  /** Gauge bars: the dimension that is not the tolerance, mils. */
  barLong: 1.2,
} as const;

/**
 * The TARGET setting (docs/design.md → "Target size"): how big a gauge bar is across its
 * graded dimension, in the scope's own unit, by level. Level 0 is the standard bar, which
 * is exactly the tolerances above; a bigger target never makes a bar smaller than that.
 * Every size is a whole number of clicks to each side, and under `barLong`.
 */
export const TARGET_SIZES: Readonly<Record<AngleUnit, readonly number[]>> = {
  mil: [0, 0.4, 0.6, 1],
  moa: [0, 1, 2, 3],
};
export const TARGET_LEVELS = TARGET_SIZES.mil.length;

/** A level as the Settings row says it, for a scope in `unit`: "STANDARD", "0.6 MIL", "2 MOA". */
export function targetLabel(level: number, unit: AngleUnit): string {
  const size = TARGET_SIZES[unit][level] ?? 0;
  if (size <= 0) return 'STANDARD';
  return unit === 'mil' ? `${size.toFixed(1)} MIL` : `${size} MOA`;
}

/** The scope's circle on the playfield, logical px, and its angular scale. */
export const SCOPE_VIEW = {
  cx: 120,
  cy: 116,
  r: 96,
  /** Logical px per mil of the target image at low power; high power is double. */
  pxPerMil: 14,
  /** The aim can't be dragged further than this from the plate, mils at low power (halved at high). */
  aimLimit: 5,
  /** Where the aim starts, off the plate by up to this, mils (so the player has to lay the reticle). */
  startOff: 0.8,
  /** Arrow keys nudge the view this many logical px per press. */
  nudge: 2,
} as const;

/** Reference wind for the card and for "your wind": mph (imperial), m/s (metric). */
export const REF_WIND = { imperial: 10, metric: 4 } as const;

/** What a clock direction is worth: index 0 none, 1 half, 2 most, 3 full. */
export const CLOCK_VALUES: readonly number[] = [0, 0.5, 0.87, 1];
export const CLOCK_VALUE_NAMES: readonly string[] = ['NONE', 'HALF', 'MOST', 'FULL'];
