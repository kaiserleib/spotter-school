// The dope card: its rows worked out from a solver, the full table for the calculator
// screen, and the compact strip shown during a string.
import type { Solver } from '../ballistics';
import { CLOCK_VALUE_NAMES } from '../content/grading';
import { CARD_RANGES } from '../content/items';
import { PLATES } from '../content/plates';
import { formatAngle, formatElev, millConstant, roundToClick } from '../optics';
import type { AngleUnit, UnitSystem } from '../sim/types';
import { measure } from './font';
import { INK, PAPER, RUST, STRENGTH_TINTS } from './palette';
import type { Renderer, TextOpts } from './renderer';

/** One range on the card. Strings are ready to show; the two angles are also kept in mils. */
export interface CardRow {
  /** Yards or metres. */
  range: number;
  /** Come-up, in the scope's unit, to its click; inside the zero range it is down: `D 0.5`. */
  elev: string;
  /** The same for the strip's narrow columns: `D0.5`, closed up. */
  elevStrip: string;
  /** Hold for the reference wind at full value, in the scope's unit, to its click. */
  wind: string;
  /** Inches to 0.1, or whole cm; negative is below the line of sight. */
  drop: string;
  vel: string;
  energy: string;
  /** Seconds to 0.01. */
  tof: string;
  /** The come-up as shown (rounded to the click), mils. */
  elevMils: number;
  /** The reference-wind hold as shown (rounded to the click), mils. */
  windMils: number;
}

/** "-0.0" and "-0" say nothing a shooter wants to read. */
function noNegativeZero(s: string): string {
  return s.charCodeAt(0) === 45 && Number(s) === 0 ? s.slice(1) : s;
}

/** The card for `solver`'s rifle from `from` to `to` inclusive, every `step`. Pure. */
export function cardRows(solver: Solver, from: number, to: number, step: number): CardRow[] {
  const unit = solver.rifle.scope.unit;
  const imperial = solver.rifle.system === 'imperial';
  const out: CardRow[] = [];
  if (!(step > 0)) return out;
  const n = Math.floor((to - from) / step + 1e-9);
  for (let i = 0; i <= n; i++) {
    const range = from + i * step;
    const p = solver.at(range);
    const elevMils = roundToClick(p.elev, unit);
    const windMils = roundToClick(p.windRef, unit);
    const elev = formatElev(elevMils, unit);
    out.push({
      range,
      elev,
      elevStrip: elev.replace(' ', ''),
      wind: noNegativeZero(formatAngle(windMils, unit)),
      drop: noNegativeZero(imperial ? p.drop.toFixed(1) : p.drop.toFixed(0)),
      vel: String(Math.round(p.vel)),
      energy: String(Math.round(p.energy)),
      tof: p.tof.toFixed(2),
      elevMils,
      windMils,
    });
  }
  return out;
}

// Reused by every draw here: the card is drawn each frame and must not allocate.
const textOpts: TextOpts = { font: 'small', color: INK, align: 'center', shadow: false };

function ring(r: Renderer, x: number, y: number, w: number, h: number, color: string): void {
  r.rect(x, y, w, 1, color);
  r.rect(x, y + h - 1, w, 1, color);
  r.rect(x, y + 1, 1, h - 2, color);
  r.rect(x + w - 1, y + 1, 1, h - 2, color);
}

// ---------------------------------------------------------------------------
// The full table.

export const CARD_TABLE_W = 236;
export const CARD_HEADER_H = 10;
export const CARD_ROW_H = 9;

const TABLE_HEADS: readonly string[] = ['RNG', 'UP', 'WIND', 'DROP', 'VEL', 'ENGY', 'TIME'];
/** Sums to `CARD_TABLE_W`. */
const TABLE_COL_W: readonly number[] = [28, 32, 32, 40, 32, 38, 34];
const TABLE_COL_CX: readonly number[] = (() => {
  const cx: number[] = [];
  let x = 0;
  for (const w of TABLE_COL_W) {
    cx.push(x + (w >> 1));
    x += w;
  }
  return cx;
})();

export interface CardTableOpts {
  /** The item strength (0..5) that tints the row for `range`, or null for plain paper. */
  tints?: (range: number) => number | null;
  /** Index of the first row shown. Default 0. */
  scroll?: number;
  /** How many rows are shown at most. Default: all from `scroll`. */
  rows?: number;
  /** Rings the row for this range, if it is in the window. */
  highlightRange?: number | null;
}

/** Height of a table showing `rowCount` rows, header included. */
export function cardTableHeight(rowCount: number): number {
  return CARD_HEADER_H + Math.max(0, rowCount) * CARD_ROW_H;
}

// Ranges repeat every frame: cache their text rather than build it per draw.
const rangeText = new Map<number, string>();
function rangeLabel(range: number): string {
  let s = rangeText.get(range);
  if (s === undefined) rangeText.set(range, (s = String(range)));
  return s;
}

/** The full table, top-left at (x, y), `CARD_TABLE_W` wide. */
export function drawCardTable(
  r: Renderer,
  x: number,
  y: number,
  rows: readonly CardRow[],
  opts?: CardTableOpts,
): void {
  x = Math.round(x);
  y = Math.round(y);
  const first = Math.max(0, Math.min(rows.length, Math.floor(opts?.scroll ?? 0)));
  const shown = Math.max(0, Math.min(rows.length - first, Math.floor(opts?.rows ?? rows.length)));
  const tints = opts?.tints;
  const highlight = opts?.highlightRange ?? null;

  r.rect(x, y, CARD_TABLE_W, cardTableHeight(shown), PAPER.base);
  r.rect(x, y, CARD_TABLE_W, CARD_HEADER_H - 1, PAPER.light);
  r.rect(x, y + CARD_HEADER_H - 1, CARD_TABLE_W, 1, PAPER.dark);
  textOpts.color = INK;
  textOpts.align = 'center';
  for (let c = 0; c < TABLE_HEADS.length; c++) {
    r.text(TABLE_HEADS[c] as string, x + (TABLE_COL_CX[c] as number), y + 2, textOpts);
  }

  let ringY = -1;
  for (let i = 0; i < shown; i++) {
    const row = rows[first + i] as CardRow;
    const ry = y + CARD_HEADER_H + i * CARD_ROW_H;
    const s = tints ? tints(row.range) : null;
    if (s !== null && s > 0) {
      r.rect(x, ry, CARD_TABLE_W, CARD_ROW_H - 1, STRENGTH_TINTS[s > 5 ? 5 : s | 0] as string);
    }
    const ty = ry + 2;
    r.text(rangeLabel(row.range), x + (TABLE_COL_CX[0] as number), ty, textOpts);
    r.text(row.elev, x + (TABLE_COL_CX[1] as number), ty, textOpts);
    r.text(row.wind, x + (TABLE_COL_CX[2] as number), ty, textOpts);
    r.text(row.drop, x + (TABLE_COL_CX[3] as number), ty, textOpts);
    r.text(row.vel, x + (TABLE_COL_CX[4] as number), ty, textOpts);
    r.text(row.energy, x + (TABLE_COL_CX[5] as number), ty, textOpts);
    r.text(row.tof, x + (TABLE_COL_CX[6] as number), ty, textOpts);
    if (row.range === highlight) ringY = ry;
  }
  if (ringY >= 0) ring(r, x, ringY - 1, CARD_TABLE_W, CARD_ROW_H + 1, RUST.base);
}

// ---------------------------------------------------------------------------
// The strip.

export type CardStripPage = 'dope' | 'formula' | 'clock';

/** Where the strip sits on the playfield (docs/design.md → "The screen"). */
export const CARD_STRIP = { x: 2, y: 214, w: 236, h: 36 } as const;

export interface CardStripData {
  /** The card's rows; the dope page shows the ones at `CARD_RANGES`. */
  rows: readonly CardRow[];
  system: UnitSystem;
  unit: AngleUnit;
  /** dope page: the column for this range is ringed. */
  highlightRange?: number | null;
  /** Top-left, for drawing the strip somewhere else (the gallery). Default `CARD_STRIP`. */
  x?: number;
  y?: number;
}

const STRIP_LABEL_W = 26;
const STRIP_COL_W = (CARD_STRIP.w - STRIP_LABEL_W) / CARD_RANGES.length;
const STRIP_HEADS: readonly string[] = CARD_RANGES.map((range) => String(range / 100));
const STRIP_RULE_Y = 22;

function rowAt(rows: readonly CardRow[], range: number): CardRow | null {
  for (let i = 0; i < rows.length; i++) if ((rows[i] as CardRow).range === range) return rows[i]!;
  return null;
}

function drawDopePage(r: Renderer, x: number, y: number, d: CardStripData): void {
  r.rect(x, y, CARD_STRIP.w, 9, PAPER.light);
  r.rect(x, y + STRIP_RULE_Y, CARD_STRIP.w, 1, PAPER.dark);
  textOpts.align = 'left';
  r.text('UP', x + 3, y + 13, textOpts);
  r.text('WIND', x + 3, y + 27, textOpts);
  textOpts.align = 'center';
  const highlight = d.highlightRange ?? null;
  let ringX = -1;
  for (let c = 0; c < CARD_RANGES.length; c++) {
    const range = CARD_RANGES[c] as number;
    const cx0 = x + STRIP_LABEL_W + c * STRIP_COL_W;
    const cx = cx0 + (STRIP_COL_W >> 1);
    r.text(STRIP_HEADS[c] as string, cx, y + 2, textOpts);
    const row = rowAt(d.rows, range);
    if (row) {
      r.text(row.elevStrip, cx, y + 13, textOpts);
      r.text(row.wind, cx, y + 27, textOpts);
    }
    if (range === highlight) ringX = cx0;
  }
  if (ringX >= 0) ring(r, ringX, y, STRIP_COL_W, CARD_STRIP.h, RUST.base);
}

interface Formula {
  /** "YD = IN × 27.8" */
  left: string;
  /** "MIL" */
  right: string;
  leftW: number;
  w: number;
}

// The small font has no ÷, so it is drawn here as three rects between two runs of text.
const DIVIDE_W = 3;
const DIVIDE_GAP = 3;

function formula(system: UnitSystem, unit: AngleUnit): Formula {
  const k = millConstant(system, unit).toFixed(1).replace(/\.0$/, '');
  const left = `${system === 'imperial' ? 'YD = IN' : 'M = CM'} × ${k}`;
  const right = unit === 'mil' ? 'MIL' : 'MOA';
  const leftW = measure(left, 'small');
  return { left, right, leftW, w: leftW + DIVIDE_GAP * 2 + DIVIDE_W + measure(right, 'small') };
}

const FORMULAS: Record<UnitSystem, Record<AngleUnit, Formula>> = {
  imperial: { mil: formula('imperial', 'mil'), moa: formula('imperial', 'moa') },
  metric: { mil: formula('metric', 'mil'), moa: formula('metric', 'moa') },
};

/** The formula for a rifle's units as plain text: "YD = IN × 27.8 ÷ MIL". */
export function formulaText(system: UnitSystem, unit: AngleUnit): string {
  const f = FORMULAS[system][unit];
  return `${f.left} ÷ ${f.right}`;
}

const PLATE_SPRITES: readonly string[] = PLATES.map((p) => `plate_${p.id}`);
const PLATE_HEIGHTS: Record<UnitSystem, readonly string[]> = {
  imperial: PLATES.map((p) => String(p.h.imperial)),
  metric: PLATES.map((p) => String(p.h.metric)),
};
const PLATE_COL_W = CARD_STRIP.w / PLATES.length;
const PLATE_ICON = 16;

function drawFormulaPage(r: Renderer, x: number, y: number, d: CardStripData): void {
  const f = FORMULAS[d.system][d.unit];
  const fx = x + ((CARD_STRIP.w - f.w) >> 1);
  textOpts.align = 'left';
  r.text(f.left, fx, y + 4, textOpts);
  const dx = fx + f.leftW + DIVIDE_GAP;
  r.rect(dx + 1, y + 4, 1, 1, INK);
  r.rect(dx, y + 6, DIVIDE_W, 1, INK);
  r.rect(dx + 1, y + 8, 1, 1, INK);
  r.text(f.right, dx + DIVIDE_W + DIVIDE_GAP, y + 4, textOpts);
  r.rect(x, y + 13, CARD_STRIP.w, 1, PAPER.dark);

  // Each plate's icon with the height that is milled beside it, in the formula's small unit.
  const heights = PLATE_HEIGHTS[d.system];
  for (let i = 0; i < PLATE_SPRITES.length; i++) {
    const cx0 = x + Math.round(i * PLATE_COL_W) + 5;
    r.sprite(PLATE_SPRITES[i] as string, cx0 + PLATE_ICON / 2, y + 25);
    r.text(heights[i] as string, cx0 + PLATE_ICON + 3, y + 23, textOpts);
  }
}

/** Which hours are worth each of `CLOCK_VALUES`, index for index. */
export const CLOCK_HOUR_GROUPS: readonly (readonly number[])[] = [
  [12, 6],
  [1, 5, 7, 11],
  [2, 4, 8, 10],
  [3, 9],
];
const CLOCK_HOURS_TEXT: readonly string[] = CLOCK_HOUR_GROUPS.map((g) => g.join(' '));
const CLOCK_COL_W = CARD_STRIP.w / CLOCK_HOUR_GROUPS.length;
const CLOCK_HOLD = 'HOLD INTO THE WIND';
const CLOCK_SIDES = '1-5 RIGHT   7-11 LEFT';
const CLOCK_GAP = 12;
const CLOCK_HOLD_W = measure(CLOCK_HOLD, 'small');
const CLOCK_LINE_W = CLOCK_HOLD_W + CLOCK_GAP + measure(CLOCK_SIDES, 'small');

function drawClockPage(r: Renderer, x: number, y: number): void {
  textOpts.align = 'center';
  for (let i = 0; i < CLOCK_HOUR_GROUPS.length; i++) {
    const cx = x + Math.round((i + 0.5) * CLOCK_COL_W);
    r.text(CLOCK_HOURS_TEXT[i] as string, cx, y + 4, textOpts);
    r.text(CLOCK_VALUE_NAMES[i] as string, cx, y + 13, textOpts);
    if (i > 0) r.rect(x + Math.round(i * CLOCK_COL_W), y + 3, 1, 16, PAPER.dark);
  }
  r.rect(x, y + STRIP_RULE_Y, CARD_STRIP.w, 1, PAPER.dark);
  textOpts.align = 'left';
  const lx = x + ((CARD_STRIP.w - CLOCK_LINE_W) >> 1);
  r.text(CLOCK_HOLD, lx, y + 27, textOpts);
  r.text(CLOCK_SIDES, lx + CLOCK_HOLD_W + CLOCK_GAP, y + 27, textOpts);
}

/** The 236×36 card strip that covers Mirage's row while the card is open. */
export function drawCardStrip(r: Renderer, page: CardStripPage, data: CardStripData): void {
  const x = Math.round(data.x ?? CARD_STRIP.x);
  const y = Math.round(data.y ?? CARD_STRIP.y);
  r.rect(x, y, CARD_STRIP.w, CARD_STRIP.h, PAPER.base);
  textOpts.color = INK;
  if (page === 'dope') drawDopePage(r, x, y, data);
  else if (page === 'formula') drawFormulaPage(r, x, y, data);
  else drawClockPage(r, x, y);
}
