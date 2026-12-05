// Mirage's speech bubble: how much of a line is typed at a given moment, and the drawing.
// Pure, so a menu can run the same bubble on its own clock.
import { DUSK, GOLD, PAPER } from '../../gfx/palette';
import type { Renderer, TextOpts } from '../../gfx/renderer';

/** Characters typed per second. */
export const TYPE_RATE = 40;
/** How long a passing remark covers the question after it has typed out: base + per character, capped. */
export const HOLD_BASE = 1.2;
export const HOLD_PER_CHAR = 0.04;
export const HOLD_MAX = 3;

/** Text inset from the bubble's left edge, and the `ui` font's row pitch and glyph height. */
export const BUBBLE_PAD_X = 6;
export const BUBBLE_ROW_H = 10;
const GLYPH_H = 8;
/** Where the tail leaves the left edge, below the bubble's top: level with his head. */
export const BUBBLE_TAIL_Y = 14;
const TAIL_LEN = 3;

/** Characters in a wrapped line (the spaces that became row breaks don't count). */
export function lineLength(rows: readonly string[]): number {
  let n = 0;
  for (let i = 0; i < rows.length; i++) n += (rows[i] as string).length;
  return n;
}

/** Seconds the bubble takes to type `chars` characters. */
export function typeTime(chars: number): number {
  return chars / TYPE_RATE;
}

/** Seconds a remark stays once it has finished typing, before the question comes back. */
export function holdTime(chars: number): number {
  return Math.min(HOLD_MAX, HOLD_BASE + HOLD_PER_CHAR * chars);
}

/** Characters showing `elapsed` seconds after the line started. */
export function typedChars(chars: number, elapsed: number): number {
  if (elapsed <= 0) return 0;
  // The epsilon keeps a tick-summed clock (0.1 + 0.2 style) from landing one short.
  return Math.min(chars, Math.floor(elapsed * TYPE_RATE + 1e-6));
}

const TEXT: TextOpts = { color: PAPER.hot };

// The row being typed is cut once per character, not once per frame.
let cutFrom = '';
let cutAt = -1;
let cut = '';

function partial(row: string, n: number): string {
  if (row !== cutFrom || n !== cutAt) {
    cutFrom = row;
    cutAt = n;
    cut = row.slice(0, n);
  }
  return cut;
}

/**
 * The bubble at (x, y), `w` × `h`, its tail pointing left from `tailY` px below its top.
 * `rows` is the wrapped line; the first `chars` characters of it are shown.
 */
export function drawBubble(
  r: Renderer,
  rows: readonly string[],
  x: number,
  y: number,
  w: number,
  h: number,
  chars = Infinity,
  tailY = BUBBLE_TAIL_Y,
): void {
  r.rect(x, y, w, h, GOLD.dark);
  r.rect(x + 1, y + 1, w - 2, h - 2, DUSK.dark);
  // Tail: a border-coloured wedge with a fill one a pixel smaller over it, opening the border.
  const ty = y + tailY;
  for (let i = 0; i < TAIL_LEN; i++) {
    const half = TAIL_LEN - 1 - i;
    r.rect(x - 1 - i, ty - half, 1, half * 2 + 1, GOLD.dark);
  }
  for (let i = 0; i < TAIL_LEN; i++) {
    const half = TAIL_LEN - 1 - Math.max(1, i);
    r.rect(x - i, ty - half, 1, half * 2 + 1, DUSK.dark);
  }

  const block = (rows.length - 1) * BUBBLE_ROW_H + GLYPH_H;
  const top = y + ((h - block) >> 1);
  let left = chars;
  for (let i = 0; i < rows.length && left > 0; i++) {
    const row = rows[i] as string;
    const shown = left >= row.length ? row : partial(row, left);
    r.text(shown, x + BUBBLE_PAD_X, top + i * BUBBLE_ROW_H, TEXT);
    left -= row.length;
  }
}
