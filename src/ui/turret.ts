import { CLICK } from '../content/reticles';
import { TURRET } from '../content/turret';
import { DUSK, INK, PAPER, PLATE, RUST } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import type { AngleUnit } from '../sim/types';
import { PAD_GAP, PAD_KEY_H, PAD_KEY_W, PAD_SIDE_CMD, PAD_TOP, PAD_X, type PadKey } from './pad';

// A turret as a widget (docs/design.md → "The screen"): a drum in the pad's place that is
// swiped to turn, with its keys beside and below it. Layout, hit-testing, the swipe's
// arithmetic and the drawing; what a click does is the shot module's.

export type TurretKind = 'elev' | 'wind';

export interface TurretRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TurretLayout {
  /** The drum: a swipe that starts here turns it. */
  drum: TurretRect;
  /** ZERO (`back`), CARD, ZOOM, the two nudges (`left` = one click down, `right` = one up), ENTER. */
  keys: PadKey[];
}

const PITCH_X = PAD_KEY_W + PAD_GAP;
const PITCH_Y = PAD_KEY_H + PAD_GAP;
/** The drum takes the pad's first three columns and rows. */
export const TURRET_DRUM_W = PAD_KEY_W * 3 + PAD_GAP * 2;
export const TURRET_DRUM_H = PAD_KEY_H * 3 + PAD_GAP * 2;
export const TURRET_NUDGE_W = (TURRET_DRUM_W - PAD_GAP) / 2;

/** The turret's parts in playfield coordinates. CARD, ZOOM and ENTER sit where the pad has them. */
export function turretLayout(top = PAD_TOP): TurretLayout {
  const right = PAD_X + 3 * PITCH_X;
  const foot = top + 3 * PITCH_Y;
  const k = (
    cmd: PadKey['cmd'],
    x: number,
    y: number,
    w: number,
    label: string,
    kind: PadKey['kind'],
    sprite?: string,
  ): PadKey => {
    const key: PadKey = { cmd, x, y, w, h: PAD_KEY_H, label, kind };
    if (sprite) key.sprite = sprite;
    return key;
  };
  return {
    drum: { x: PAD_X, y: top, w: TURRET_DRUM_W, h: TURRET_DRUM_H },
    keys: [
      k('back', right, top, PAD_KEY_W, 'ZERO', 'named'),
      k('card', right, top + PITCH_Y, PAD_KEY_W, 'CARD', 'named', 'key_card'),
      k('zoom', right, top + 2 * PITCH_Y, PAD_KEY_W, 'ZOOM', 'named', 'key_zoom'),
      k('left', PAD_X, foot, TURRET_NUDGE_W, '-1 CLICK', 'nudge'),
      k('right', PAD_X + TURRET_NUDGE_W + PAD_GAP, foot, TURRET_NUDGE_W, '+1 CLICK', 'nudge'),
      k('enter', right, foot, PAD_KEY_W, 'ENTER', 'enter', 'key_enter'),
    ],
  };
}

// --- A turret and the number keys together (INPUT set to BOTH) ---

/** Six columns under the drum: narrower keys, each as tall as a pad key. */
export const BOTH_COLS = 6;
export const BOTH_KEY_W = 38;
/** The drum is a strip one key tall across the whole pad, swiped anywhere along it. */
export const BOTH_DRUM_W = BOTH_KEY_W * BOTH_COLS + PAD_GAP * (BOTH_COLS - 1);
export const BOTH_DRUM_H = PAD_KEY_H;

/**
 * The drum as a strip over a compact number pad, in the pad's 122 px:
 *
 *   [            drum            ]
 *    7    8    9   BACK CARD ZOOM
 *    4    5    6    0    .   L/R
 *    1    2    3   [    ENTER    ]
 *
 * There are no nudge keys: typing is the fine control here, and the arrow keys still click.
 */
export function bothLayout(top = PAD_TOP): TurretLayout {
  const px = BOTH_KEY_W + PAD_GAP;
  const k = (
    col: number,
    row: number,
    cmd: PadKey['cmd'],
    label: string,
    kind: PadKey['kind'],
    sprite?: string,
  ): PadKey => {
    const key: PadKey = {
      cmd,
      x: PAD_X + col * px,
      y: top + (row + 1) * PITCH_Y,
      w: BOTH_KEY_W,
      h: PAD_KEY_H,
      label,
      kind,
    };
    if (sprite) key.sprite = sprite;
    return key;
  };
  const d = (col: number, row: number, n: number): PadKey =>
    k(col, row, `d${n}` as PadKey['cmd'], String(n), 'digit');
  const enter = k(3, 2, 'enter', 'ENTER', 'enter', 'key_enter');
  enter.w = BOTH_KEY_W * 3 + PAD_GAP * 2;
  return {
    drum: { x: PAD_X, y: top, w: BOTH_DRUM_W, h: BOTH_DRUM_H },
    keys: [
      d(0, 0, 7),
      d(1, 0, 8),
      d(2, 0, 9),
      k(3, 0, 'back', 'BACK', 'named', 'key_back'),
      k(4, 0, 'card', 'CARD', 'named', 'key_card'),
      k(5, 0, 'zoom', 'ZOOM', 'named', 'key_zoom'),
      d(0, 1, 4),
      d(1, 1, 5),
      d(2, 1, 6),
      d(3, 1, 0),
      k(4, 1, 'dot', '.', 'digit'),
      k(5, 1, PAD_SIDE_CMD, 'L/R', 'named'),
      d(0, 2, 1),
      d(1, 2, 2),
      d(2, 2, 3),
      enter,
    ],
  };
}

/** True when (x, y) is on the drum. Like a key, it owns half of the gap around it. */
export function turretDrumAt(drum: TurretRect, x: number, y: number): boolean {
  const g = PAD_GAP / 2;
  return x >= drum.x - g && x < drum.x + drum.w + g && y >= drum.y - g && y < drum.y + drum.h + g;
}

// --- The swipe ---

/**
 * A finger on the drum, turned into whole clicks a tick at a time. The scale follows the
 * finger, so a swipe to the LEFT brings higher numbers under the index: clicks up (and,
 * on the windage turret, to the right). Plain arithmetic on what the pointer did: the
 * same moves always give the same clicks.
 */
export interface TurretSpin {
  held: boolean;
  /** The finger was lifted since the last tick. */
  freed: boolean;
  lastX: number;
  /** Logical px the finger has moved since the last tick (+ = right). */
  moved: number;
  /** The drum's speed, px per tick, in the direction of rising clicks. */
  v: number;
  /** Px turned that have not yet made a click. */
  acc: number;
}

export function createSpin(): TurretSpin {
  return { held: false, freed: false, lastX: 0, moved: 0, v: 0, acc: 0 };
}

/** Stops the drum dead: the step is over, or the finger went elsewhere. */
export function spinReset(s: TurretSpin): void {
  s.held = s.freed = false;
  s.moved = s.v = s.acc = 0;
}

/** A finger lands on the drum at x. A drum spinning free is caught. */
export function spinDown(s: TurretSpin, x: number): void {
  spinReset(s);
  s.held = true;
  s.lastX = x;
}

export function spinMove(s: TurretSpin, x: number): void {
  if (!s.held) return;
  s.moved += x - s.lastX;
  s.lastX = x;
}

export function spinUp(s: TurretSpin): void {
  if (!s.held) return;
  s.held = false;
  s.freed = true;
}

/**
 * One tick: the clicks the drum turned (signed). A finger lifted in mid-swipe leaves it
 * spinning; it slows by `TURRET.friction` a tick and stops on a click.
 */
export function spinTick(s: TurretSpin): number {
  const moved = s.moved;
  s.moved = 0;
  if (s.held || s.freed) {
    s.acc -= moved;
    // Averaged over two ticks: pointer moves do not arrive one per tick. A lift with no
    // move since the last tick keeps the speed it had.
    if (s.held || moved !== 0) s.v = (s.v - moved) / 2;
    if (s.freed) {
      s.freed = false;
      const speed = Math.abs(s.v);
      if (speed < TURRET.flickMin) s.v = 0;
      else s.v = Math.sign(s.v) * Math.min(speed, TURRET.flickMax);
    }
  } else if (s.v !== 0) {
    s.acc += s.v;
    s.v *= TURRET.friction;
    if (Math.abs(s.v) < TURRET.spinStop) s.v = 0;
  }
  const n = Math.trunc(s.acc / TURRET.pxPerClick);
  s.acc -= n * TURRET.pxPerClick;
  // At rest the drum sits on a click: what was left over is let go.
  if (!s.held && s.v === 0) s.acc = 0;
  return n;
}

// --- Drawing ---

export interface TurretView {
  kind: TurretKind;
  unit: AngleUnit;
  /** Where the drum stands, clicks from zero; fractions while it eases between clicks. */
  pos: number;
  /** The lowest and highest click engraved. */
  min: number;
  max: number;
  /** Nothing to dial now: drawn at 40%, like a key that does nothing. */
  dimmed: boolean;
}

/** The drum's radius as drawn, and the column (from the drum's left) of its middle: the index. */
const R = 84;
const CX = 89;
/** How far round the drum one click is. A click at the index is `pxPerClick` px wide. */
const STEP = TURRET.pxPerClick / R;
/** Clicks drawn to each side of the index: a little short of the drum's edge. */
const REACH = Math.floor(1.5 / STEP);
const DIM_ALPHA = 0.4;

// Rows, from the drum's top.
const CAP_Y = 3;
const CAP_H = 20;
const BAND_Y = 25;
const BAND_H = 42;
const SKIRT_Y = 69;
const SKIRT_H = 19;
const NUM_Y = BAND_Y + 10;
const TICK = { minor: 6, half: 10, major: 14 } as const;

// Lit from the top-left: the face is brightest left of centre and falls dark at both edges.
// Column bounds from the drum's left: edge, face, lit, face, edge.
const ZONE_X = [4, 17, 31, 67, 149, 174] as const;
type Zone = 0 | 1 | 2;
const ZONES: readonly Zone[] = [0, 1, 2, 1, 0];
const CAP_LAND = [PLATE.outline, PLATE.dark, PLATE.base] as const;
const CAP_GROOVE = [DUSK.outline, PLATE.outline, PLATE.dark] as const;
const CAP_RIM = [PLATE.dark, PLATE.base, PLATE.light] as const;
const BAND = [PAPER.dark, PAPER.base, PAPER.light] as const;

const NUM: TextOpts = { color: INK, align: 'center', shadow: false };
const NUM_ZERO: TextOpts = { color: RUST.dark, align: 'center', shadow: false };
const SKIRT_L: TextOpts = { color: PAPER.dark, font: 'small', shadow: false };
const SKIRT_R: TextOpts = { color: PAPER.dark, font: 'small', shadow: false, align: 'right' };

// Engraved once, so a frame makes no strings.
const WHOLE_MAX = 100;
const N_UP: string[] = [];
const N_DOWN: string[] = [];
const N_LEFT: string[] = [];
const N_RIGHT: string[] = [];
for (let i = 0; i <= WHOLE_MAX; i++) {
  N_UP.push(`U${i}`);
  N_DOWN.push(`D${i}`);
  N_LEFT.push(`L${i}`);
  N_RIGHT.push(`R${i}`);
}
const KIND_NAME: Readonly<Record<TurretKind, string>> = { elev: 'ELEVATION', wind: 'WINDAGE' };
const CLICK_NAME: Readonly<Record<AngleUnit, string>> = {
  mil: `${CLICK.mil} MIL CLICKS`,
  moa: `${CLICK.moa} MOA CLICKS`,
};

/**
 * What is engraved at whole number `n`: `D2 D1 0 U1 U2` on the elevation drum, which goes
 * a little below zero, `L2 L1 0 R1 R2` on the windage drum.
 */
export function turretNumber(kind: TurretKind, n: number): string {
  if (n === 0) return '0';
  const a = Math.min(Math.abs(n), WHOLE_MAX);
  if (kind === 'elev') return (n < 0 ? N_DOWN : N_UP)[a] as string;
  return (n < 0 ? N_LEFT : N_RIGHT)[a] as string;
}

/** The column, from the drum's left, where click `k` shows with the drum at `pos`; −1 when it is round the back. */
export function turretColumn(k: number, pos: number): number {
  const a = (k - pos) * STEP;
  if (a <= -1.5 || a >= 1.5) return -1;
  return Math.round(CX + R * Math.sin(a));
}

// The strip (INPUT set to BOTH) is the same drum seen through a slot: wider, one key tall.
const STRIP_R = 116;
const STRIP_CX = 119;
const STRIP_STEP = TURRET.pxPerClick / STRIP_R;
const STRIP_REACH = Math.floor(1.5 / STRIP_STEP);
const STRIP_CAP_Y = 2;
const STRIP_CAP_H = 5;
const STRIP_BAND_Y = 8;
const STRIP_BAND_H = 19;
const STRIP_NUM_Y = STRIP_BAND_Y + 1;
const STRIP_TICK = { minor: 3, half: 5, major: 8 } as const;
const STRIP_ZONE_X = [3, 22, 42, 90, 199, 235] as const;

/** `turretColumn` for the strip. */
export function stripColumn(k: number, pos: number): number {
  const a = (k - pos) * STRIP_STEP;
  if (a <= -1.5 || a >= 1.5) return -1;
  return Math.round(STRIP_CX + STRIP_R * Math.sin(a));
}

function stripZone(col: number): Zone {
  for (let i = 0; i < ZONES.length; i++) {
    if (col < (STRIP_ZONE_X[i + 1] as number)) return ZONES[i] as Zone;
  }
  return 0;
}

function zoneOf(col: number): Zone {
  for (let i = 0; i < ZONES.length; i++) {
    if (col < (ZONE_X[i + 1] as number)) return ZONES[i] as Zone;
  }
  return 0;
}

const INDEX_ROWS = 5;

function triangle(r: Renderer, cx: number, y: number, dir: 1 | -1): void {
  // Five rows, 9 px at the base, pointing along `dir` (1: down), with a dark edge under it.
  for (let i = 0; i < INDEX_ROWS; i++) {
    const half = dir === 1 ? INDEX_ROWS - 1 - i : i;
    r.rect(cx - half - 1, y + i, half * 2 + 3, 1, RUST.outline);
    r.rect(cx - half, y + i, half * 2 + 1, 1, half === INDEX_ROWS - 1 ? RUST.light : RUST.base);
  }
}

/** The drum: a knurled cap over an engraved scale that scrolls past a fixed rust index. */
export function drawTurret(r: Renderer, drum: TurretRect, v: TurretView): void {
  const ctx = r.ctx;
  const x = drum.x;
  const y = drum.y;
  if (v.dimmed) ctx.globalAlpha = DIM_ALPHA;

  // The housing.
  r.rect(x, y, drum.w, drum.h, DUSK.outline);
  r.rect(x + 1, y + 1, drum.w - 2, drum.h - 2, DUSK.dark);
  r.rect(x + 3, y + CAP_Y - 1, drum.w - 6, SKIRT_Y + SKIRT_H - CAP_Y + 2, DUSK.outline);

  // The cap and the scale band, shaded round the drum.
  for (let i = 0; i < ZONES.length; i++) {
    const z = ZONES[i] as Zone;
    const zx = x + (ZONE_X[i] as number);
    const zw = (ZONE_X[i + 1] as number) - (ZONE_X[i] as number);
    r.rect(zx, y + CAP_Y, zw, CAP_H, CAP_LAND[z]);
    r.rect(zx, y + BAND_Y, zw, BAND_H, BAND[z]);
  }

  const per = Math.round(1 / CLICK[v.unit]);
  const half = v.unit === 'mil' ? 5 : 2;
  const numEvery = v.unit === 'mil' ? 1 : 2;
  const first = Math.ceil(v.pos - REACH);
  const last = Math.floor(v.pos + REACH);

  // Knurling: a groove over the first half of every click, turning with the drum.
  for (let k = first; k <= last; k++) {
    const c0 = turretColumn(k, v.pos);
    const c1 = turretColumn(k + 0.5, v.pos);
    if (c0 < 0 || c1 <= c0) continue;
    r.rect(x + c0, y + CAP_Y, c1 - c0, CAP_H, CAP_GROOVE[zoneOf(c0)]);
  }
  for (let i = 0; i < ZONES.length; i++) {
    const zx = x + (ZONE_X[i] as number);
    r.rect(
      zx,
      y + CAP_Y,
      (ZONE_X[i + 1] as number) - (ZONE_X[i] as number),
      1,
      CAP_RIM[ZONES[i] as Zone],
    );
  }

  // The index: a rust hairline under the ticks, clear of the numbers.
  const foot = y + BAND_Y + BAND_H;
  const cx = x + CX;
  r.rect(cx, y + BAND_Y, 1, NUM_Y - BAND_Y - 3, RUST.base);
  r.rect(cx, foot - TICK.major - 3, 1, TICK.major + 3, RUST.base);

  // The scale: a tick a click, longer at the halves and the whole numbers.
  const lo = Math.max(first, v.min);
  const hi = Math.min(last, v.max);
  for (let k = lo; k <= hi; k++) {
    const col = turretColumn(k, v.pos);
    if (col < 0) continue;
    const facing = Math.cos((k - v.pos) * STEP);
    const whole = k % per === 0;
    // Both drums turn through zero: it is the mark in rust.
    const zero = k === 0;
    if (whole) {
      r.rect(x + col, foot - TICK.major, 1, TICK.major, zero ? RUST.base : INK);
      const n = k / per;
      if (facing > 0.55 && n % numEvery === 0) {
        if (zero) r.rect(x + col - 1, foot - TICK.major, 3, TICK.major, RUST.base);
        r.text(turretNumber(v.kind, n), x + col, y + NUM_Y, zero ? NUM_ZERO : NUM);
      }
    } else if (k % half === 0) {
      if (facing > 0.3) r.rect(x + col, foot - TICK.half, 1, TICK.half, INK);
    } else if (facing > 0.45) {
      // Near the edges the clicks close up: only the longer marks are kept.
      r.rect(x + col, foot - TICK.minor, 1, TICK.minor, INK);
    }
  }

  // The skirt does not turn: it carries the index and says which turret this is.
  r.rect(x + 4, y + SKIRT_Y, drum.w - 8, SKIRT_H, DUSK.base);
  r.rect(x + 4, y + SKIRT_Y, drum.w - 8, 1, DUSK.light);
  r.rect(x + 4, y + SKIRT_Y + SKIRT_H - 1, drum.w - 8, 1, DUSK.dark);
  r.text(KIND_NAME[v.kind], x + 9, y + SKIRT_Y + 7, SKIRT_L);
  r.text(CLICK_NAME[v.unit], x + drum.w - 9, y + SKIRT_Y + 7, SKIRT_R);
  triangle(r, cx, y + BAND_Y - 4, 1);
  triangle(r, cx, y + SKIRT_Y - 2, -1);

  if (v.dimmed) ctx.globalAlpha = 1;
}

/**
 * The drum as a strip (`bothLayout`): a knurled edge over the engraved scale, the rust
 * index in the middle. The same scale at the same 4 px a click as the full turret.
 */
export function drawTurretStrip(r: Renderer, drum: TurretRect, v: TurretView): void {
  const ctx = r.ctx;
  const x = drum.x;
  const y = drum.y;
  if (v.dimmed) ctx.globalAlpha = DIM_ALPHA;

  r.rect(x, y, drum.w, drum.h, DUSK.outline);
  r.rect(x + 1, y + 1, drum.w - 2, drum.h - 2, DUSK.dark);
  r.rect(
    x + 2,
    y + STRIP_CAP_Y - 1,
    drum.w - 4,
    STRIP_BAND_Y + STRIP_BAND_H - STRIP_CAP_Y + 2,
    DUSK.outline,
  );
  for (let i = 0; i < ZONES.length; i++) {
    const z = ZONES[i] as Zone;
    const zx = x + (STRIP_ZONE_X[i] as number);
    const zw = (STRIP_ZONE_X[i + 1] as number) - (STRIP_ZONE_X[i] as number);
    r.rect(zx, y + STRIP_CAP_Y, zw, STRIP_CAP_H, CAP_LAND[z]);
    r.rect(zx, y + STRIP_BAND_Y, zw, STRIP_BAND_H, BAND[z]);
  }

  const per = Math.round(1 / CLICK[v.unit]);
  const half = v.unit === 'mil' ? 5 : 2;
  const numEvery = v.unit === 'mil' ? 1 : 2;
  const first = Math.ceil(v.pos - STRIP_REACH);
  const last = Math.floor(v.pos + STRIP_REACH);
  const edgeL = STRIP_ZONE_X[0];
  const edgeR = STRIP_ZONE_X[ZONES.length] as number;

  for (let k = first; k <= last; k++) {
    const c0 = stripColumn(k, v.pos);
    const c1 = stripColumn(k + 0.5, v.pos);
    if (c0 < edgeL || c1 <= c0 || c1 > edgeR) continue;
    r.rect(x + c0, y + STRIP_CAP_Y, c1 - c0, STRIP_CAP_H, CAP_GROOVE[stripZone(c0)]);
  }

  const foot = y + STRIP_BAND_Y + STRIP_BAND_H;
  const cx = x + STRIP_CX;
  r.rect(cx, foot - STRIP_TICK.major - 2, 1, STRIP_TICK.major + 2, RUST.base);

  const lo = Math.max(first, v.min);
  const hi = Math.min(last, v.max);
  for (let k = lo; k <= hi; k++) {
    const col = stripColumn(k, v.pos);
    if (col < edgeL || col >= edgeR) continue;
    const facing = Math.cos((k - v.pos) * STRIP_STEP);
    const whole = k % per === 0;
    // Both drums turn through zero: it is the mark in rust.
    const zero = k === 0;
    if (whole) {
      r.rect(x + col, foot - STRIP_TICK.major, 1, STRIP_TICK.major, zero ? RUST.base : INK);
      const n = k / per;
      if (facing > 0.6 && n % numEvery === 0) {
        if (zero) r.rect(x + col - 1, foot - STRIP_TICK.major, 3, STRIP_TICK.major, RUST.base);
        r.text(turretNumber(v.kind, n), x + col, y + STRIP_NUM_Y, zero ? NUM_ZERO : NUM);
      }
    } else if (k % half === 0) {
      if (facing > 0.3) r.rect(x + col, foot - STRIP_TICK.half, 1, STRIP_TICK.half, INK);
    } else if (facing > 0.45) {
      r.rect(x + col, foot - STRIP_TICK.minor, 1, STRIP_TICK.minor, INK);
    }
  }

  // The index: a rust point let into the knurled edge, over the hairline.
  for (let i = 0; i < STRIP_CAP_H; i++) {
    const halfW = STRIP_CAP_H - 1 - i;
    r.rect(cx - halfW - 1, y + STRIP_CAP_Y + i, halfW * 2 + 3, 1, RUST.outline);
    r.rect(cx - halfW, y + STRIP_CAP_Y + i, halfW * 2 + 1, 1, i === 0 ? RUST.light : RUST.base);
  }

  if (v.dimmed) ctx.globalAlpha = 1;
}
