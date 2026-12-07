// The turrets' arithmetic: clicks, what the dial reads, and which clicks are heard. Pure.
import { CLICK } from '../../content/reticles';
import { TURRET } from '../../content/turret';
import type { AngleUnit, StepKind } from '../../sim/types';

/** The steps a turret answers. */
export function isDialStep(step: StepKind): boolean {
  return step === 'elev' || step === 'windTyped';
}

/** Clicks between two whole-number marks: 10 (0.1 mil) or 4 (0.25 MOA). */
export function clicksPerWhole(unit: AngleUnit): number {
  return Math.round(1 / CLICK[unit]);
}

/** The highest click of a turret: elevation runs a little below zero..max, windage −max..max. */
export function dialMax(step: StepKind, unit: AngleUnit): number {
  const travel = step === 'elev' ? TURRET.elevMax[unit] : TURRET.windMax[unit];
  return Math.round(travel / CLICK[unit]);
}

export function dialMin(step: StepKind, unit: AngleUnit): number {
  if (step === 'elev') return -Math.round(TURRET.elevDown[unit] / CLICK[unit]);
  return -dialMax(step, unit);
}

/**
 * What the dial reads `clicks` from zero, unsigned, as the pad would have it typed:
 * "5.3" (mil), "13.25" (MOA). `Number()` of it is exactly what typing the same gives.
 */
export function dialText(clicks: number, unit: AngleUnit): string {
  return (Math.abs(clicks) * CLICK[unit]).toFixed(unit === 'mil' ? 1 : 2);
}

/** Turning from `from` to `to` lands on or passes a whole-number mark (leaving one doesn't count). */
export function crossesMark(from: number, to: number, per: number): boolean {
  if (to > from) return Math.floor(to / per) > Math.floor(from / per);
  if (to < from) return Math.ceil(to / per) < Math.ceil(from / per);
  return false;
}

/** A click's pitch: a hair off 1 by where the dial stands, so a spin is not one note. */
export function clickPitch(clicks: number): number {
  const k = (((clicks * 3) % 5) + 5) % 5;
  return 1 + ((k - 2) / 2) * TURRET.pitchSpread;
}
