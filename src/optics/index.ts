// Angles, subtension and reticles. Pure, except `drawReticle`, which only draws.
//
// Marks are generated from the pattern tables in `src/content/reticles.ts`, never listed.
import { CLICK, patternById } from '../content/reticles';
import type { PatternDef } from '../content/reticles';
import type { AngleUnit, PatternId, Scope, UnitSystem } from '../sim/types';

export { plateContains, platePath } from './plate';
export { animalContains, vitalCentreX, vitalCentreY, vitalContains, vitalRadius } from './animal';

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
 * An elevation as it is written: a come-up bare ("8.4"), one below the zero with its
 * direction ("D 0.5"), never a minus. Inside the zero range the bullet is above the line of
 * sight and the turret comes down. `up` marks a come-up too ("U 0.5"), for where the two
 * are being told apart. What rounds to zero has no direction.
 */
export function formatElev(mils: number, unit: AngleUnit, up = false): string {
  const text = formatAngle(Math.abs(mils), unit);
  if (Number(text) === 0) return text;
  return mils < 0 ? `D ${text}` : up ? `U ${text}` : text;
}

/**
 * How much bigger the reticle is drawn than its true angles at this power. First focal
 * plane: 1, always. Second: true at high power (2), so at low power (1) every mark
 * covers twice the angle it says.
 */
export function reticleScale(scope: Scope, zoom: 1 | 2): number {
  return scope.plane === 'sfp' && zoom === 1 ? 2 : 1;
}

/**
 * Context px per unit of the scope's pattern at this power, given the image's px per mil
 * at the same power. This is `ReticleView.pxPerUnit`.
 */
export function reticleUnitScale(scope: Scope, zoom: 1 | 2, pxPerMil: number): number {
  return pxPerMil * toMils(1, scope.unit) * reticleScale(scope, zoom);
}

/**
 * A piece of a reticle. Coordinates in the pattern's own unit, +x right, +y UP. A label's
 * point is the middle of its text. `tree` marks a wind dot, which `view.minPx` may drop.
 */
export type Mark =
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; heavy: boolean }
  | { type: 'dot'; x: number; y: number; d: number; tree?: boolean }
  | { type: 'label'; x: number; y: number; text: string };

/** Fixed parts of every pattern, in each unit's own round numbers. */
const FINE = {
  mil: { gap: 0.1, centre: 0.05, treeDot: 0.06, label: 0.28 },
  moa: { gap: 0.35, centre: 0.15, treeDot: 0.2, label: 1 },
} as const;

/** Posts run from `reach` to this many times `reach`. */
const POST_REACH = 3;

/** Height of a reticle number, in the pattern's unit (0.28 mil, 1 MOA). */
export function reticleLabelHeight(unit: AngleUnit): number {
  return FINE[unit].label;
}

// Steps are counted, not accumulated, so 0.2 × 15 is exactly 3.
const snap = (v: number): number => Math.round(v * 1e6) / 1e6;
const isMultiple = (v: number, of: number): boolean =>
  of > 0 && Math.abs(v / of - Math.round(v / of)) < 1e-6;

/** The four arms as unit directions: right, left, up, down. */
const ARMS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function generate(p: PatternDef): Mark[] {
  const f = FINE[p.unit];
  const marks: Mark[] = [];
  const steps = Math.round(p.reach / p.minor);
  const labelOff = p.hash[2] / 2 + f.label * 0.9;

  for (const [ax, ay] of ARMS) {
    marks.push({
      type: 'line',
      x1: ax * f.gap,
      y1: ay * f.gap,
      x2: ax * p.reach,
      y2: ay * p.reach,
      heavy: false,
    });
    const top = ay === 1;
    if (!top) {
      marks.push({
        type: 'line',
        x1: ax * p.reach,
        y1: ay * p.reach,
        x2: ax * p.reach * POST_REACH,
        y2: ay * p.reach * POST_REACH,
        heavy: true,
      });
    }
    for (let i = 1; i <= steps; i++) {
      const d = snap(i * p.minor);
      if (p.dot > 0) {
        marks.push({ type: 'dot', x: ax * d, y: ay * d, d: p.dot });
      } else {
        const len = isMultiple(d, p.major)
          ? p.hash[2]
          : isMultiple(d, p.mid)
            ? p.hash[1]
            : p.hash[0];
        // Perpendicular to the arm: (ay, ax) swaps the axes.
        const hx = (Math.abs(ay) * len) / 2;
        const hy = (Math.abs(ax) * len) / 2;
        marks.push({
          type: 'line',
          x1: ax * d - hx,
          y1: ay * d - hy,
          x2: ax * d + hx,
          y2: ay * d + hy,
          heavy: false,
        });
      }
      if (top || !isMultiple(d, p.numberEvery)) continue;
      // A tree row carries its own number at each end, where the arm's would sit on its dots.
      if (ay === -1 && p.treeRows.includes(d)) continue;
      // Horizontal arms: above the arm, clear of any tree. Bottom arm: to its right.
      marks.push({
        type: 'label',
        x: ax * d + Math.abs(ay) * labelOff,
        y: ay * d + Math.abs(ax) * labelOff,
        text: String(d),
      });
    }
  }

  marks.push({ type: 'dot', x: 0, y: 0, d: f.centre });

  for (const drop of p.treeRows) {
    const n = Math.floor(Math.min(p.reach, p.treeSpread * drop) / p.treeStep + 1e-6);
    for (let i = -n; i <= n; i++) {
      if (i === 0) continue;
      marks.push({ type: 'dot', x: snap(i * p.treeStep), y: -drop, d: f.treeDot, tree: true });
    }
    if (n === 0) continue;
    const end = snap(n * p.treeStep) + f.label * 1.2;
    marks.push({ type: 'label', x: -end, y: -drop, text: String(drop) });
    marks.push({ type: 'label', x: end, y: -drop, text: String(drop) });
  }
  return marks;
}

const cache = new Map<PatternId, Mark[]>();

/** The pattern's marks. The same array every time: don't change it. */
export function buildReticle(id: PatternId): Mark[] {
  let marks = cache.get(id);
  if (!marks) {
    marks = generate(patternById(id));
    cache.set(id, marks);
  }
  return marks;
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
  /**
   * Context units under which fine marks are left out (pass 0.75 device px): a wind dot
   * narrower than this, and a number shorter than `LABEL_MIN` times it.
   */
  minPx?: number;
}

/** Digits in a system sans-serif stand about this much of the font size tall. */
const CAP_HEIGHT = 0.72;

/** A number needs a few times a dot's size before it is anything but a smudge. */
const LABEL_MIN = 4;

/** Whether the segment (pattern units, about the centre) comes within `r` of the centre. */
function segmentNear(x1: number, y1: number, x2: number, y2: number, r: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? -(x1 * dx + y1 * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return px * px + py * py <= r * r;
}

function strokeLines(
  ctx: CanvasRenderingContext2D,
  marks: Mark[],
  v: ReticleView,
  heavy: boolean,
): void {
  const s = v.pxPerUnit;
  const width = heavy ? v.line * 4 : v.line;
  const r = (v.radius + width) / s;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const m of marks) {
    if (m.type !== 'line' || m.heavy !== heavy) continue;
    if (!segmentNear(m.x1, m.y1, m.x2, m.y2, r)) continue;
    ctx.moveTo(v.cx + m.x1 * s, v.cy - m.y1 * s);
    ctx.lineTo(v.cx + m.x2 * s, v.cy - m.y2 * s);
  }
  ctx.stroke();
}

/**
 * Draws a pattern centred on `(cx, cy)`, clipped to the scope's circle. Lines and dots are
 * each one path; marks wholly outside the circle are not sent to the canvas at all.
 */
export function drawReticle(ctx: CanvasRenderingContext2D, id: PatternId, v: ReticleView): void {
  const marks = buildReticle(id);
  const s = v.pxPerUnit;
  const minPx = v.minPx ?? 0;
  ctx.save();
  ctx.beginPath();
  ctx.arc(v.cx, v.cy, v.radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = v.color;
  ctx.fillStyle = v.color;
  ctx.lineCap = 'butt';

  strokeLines(ctx, marks, v, false);
  strokeLines(ctx, marks, v, true);

  ctx.beginPath();
  for (const m of marks) {
    if (m.type !== 'dot') continue;
    const rad = (m.d * s) / 2;
    if (m.tree && rad * 2 < minPx) continue;
    if (Math.hypot(m.x, m.y) * s - rad > v.radius) continue;
    const x = v.cx + m.x * s;
    const y = v.cy - m.y * s;
    ctx.moveTo(x + rad, y);
    ctx.arc(x, y, rad, 0, Math.PI * 2);
  }
  ctx.fill();

  const h = FINE[patternById(id).unit].label * s;
  if (h >= minPx * LABEL_MIN) {
    ctx.font = `${h / CAP_HEIGHT}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const m of marks) {
      if (m.type !== 'label') continue;
      if (Math.hypot(m.x, m.y) * s - h > v.radius) continue;
      ctx.fillText(m.text, v.cx + m.x * s, v.cy - m.y * s);
    }
  }
  ctx.restore();
}
