// Angles, subtension and reticles. Pure, except `drawReticle`, which only draws.
//
// The arithmetic here is final. STUB (T02 fills the rest): `buildReticle` returns only the
// crosshair, and `drawReticle` draws only that.
import { CLICK, patternById } from '../content/reticles';
import type { AngleUnit, PatternId, Scope, UnitSystem } from '../sim/types';

/** One minute of angle in mils. */
export const MIL_PER_MOA = (Math.PI / 10800) * 1000;

/** Mils → the scope's unit. */
export function toUnit(mils: number, unit: AngleUnit): number {
  return unit === 'mil' ? mils : mils / MIL_PER_MOA;
}

/** The scope's unit → mils. */
export function toMils(value: number, unit: AngleUnit): number {
  return unit === 'mil' ? value : value * MIL_PER_MOA;
}

/** Small units (inches, cm) in one range unit (yard, metre). */
export const SMALL_PER_RANGE = { imperial: 36, metric: 100 } as const;

/** What `size` (inches or cm) subtends at `range` (yards or metres), mils. */
export function subtend(size: number, range: number, system: UnitSystem): number {
  return (size / SMALL_PER_RANGE[system] / range) * 1000;
}

/** The range at which `size` subtends `mils`. The formula the player is learning. */
export function millRange(size: number, mils: number, system: UnitSystem): number {
  return (size / SMALL_PER_RANGE[system] / mils) * 1000;
}

/** The constant in "range = size × K / reading" for a unit system and scope unit: 27.8, 95.5, 10, 34.4. */
export function millConstant(system: UnitSystem, unit: AngleUnit): number {
  return toUnit(1000 / SMALL_PER_RANGE[system], unit);
}

/** Rounds an angle in mils to the scope's click (0.1 mil, 0.25 MOA); returns mils. */
export function roundToClick(mils: number, unit: AngleUnit): number {
  const click = CLICK[unit];
  return toMils(Math.round(toUnit(mils, unit) / click + 1e-9) * click, unit);
}

/** "8.4", "28.75": an angle in mils shown in the scope's unit, to its click's precision. */
export function formatAngle(mils: number, unit: AngleUnit): string {
  const v = toUnit(mils, unit);
  return unit === 'mil' ? v.toFixed(1) : (Math.round(v * 4) / 4).toFixed(2);
}

/**
 * How much bigger the reticle is drawn than its true angles at this power. First focal
 * plane: 1, always. Second: true at high power (2), so at low power (1) every mark
 * covers twice the angle it says.
 */
export function reticleScale(scope: Scope, zoom: 1 | 2): number {
  return scope.plane === 'sfp' && zoom === 1 ? 2 : 1;
}

/** A piece of a reticle. Coordinates in the pattern's own unit, +x right, +y UP. */
export type Mark =
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; heavy: boolean }
  | { type: 'dot'; x: number; y: number; d: number }
  | { type: 'label'; x: number; y: number; text: string };

/** STUB (T02): the crosshair only. */
export function buildReticle(id: PatternId): Mark[] {
  const reach = patternById(id).reach;
  return [
    { type: 'line', x1: -reach, y1: 0, x2: reach, y2: 0, heavy: false },
    { type: 'line', x1: 0, y1: -reach, x2: 0, y2: reach, heavy: false },
  ];
}

export interface ReticleView {
  /** Where the reticle's centre is, in the context's own coordinates. */
  cx: number;
  cy: number;
  /** Context units per unit of the pattern's angle. */
  pxPerUnit: number;
  /** The clip radius (the edge of the scope), context units. */
  radius: number;
  color: string;
  /** Width of a hairline, context units. */
  line: number;
}

/** STUB (T02): draws lines only. */
export function drawReticle(ctx: CanvasRenderingContext2D, id: PatternId, v: ReticleView): void {
  ctx.save();
  ctx.strokeStyle = v.color;
  ctx.lineWidth = v.line;
  ctx.beginPath();
  for (const m of buildReticle(id)) {
    if (m.type !== 'line') continue;
    ctx.moveTo(v.cx + m.x1 * v.pxPerUnit, v.cy - m.y1 * v.pxPerUnit);
    ctx.lineTo(v.cx + m.x2 * v.pxPerUnit, v.cy - m.y2 * v.pxPerUnit);
  }
  ctx.stroke();
  ctx.restore();
}
