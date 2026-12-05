// The big words: IMPACT, MISS, CEASE FIRE. Block capitals drawn 1 px to the stroke and
// then stretched, with the ramp's outline all round and a 1 px drop to the bottom-right.
import { ALERT, OKAY } from '../gfx/palette';
import type { ColorRamp } from '../gfx/palette';
import { defineSprite, gridRows } from '../gfx/sprite';
import { paint, rampPal } from './grid';
import { at, mask, scale } from './kit';
import type { Mask } from './kit';

const GLYPH_H = 7;

// Only the letters the three marks use.
const GLYPHS: Readonly<Record<string, string>> = {
  A: `
  .xx.
  x..x
  x..x
  xxxx
  x..x
  x..x
  x..x`,
  C: `
  .xxx
  x...
  x...
  x...
  x...
  x...
  .xxx`,
  E: `
  xxxx
  x...
  x...
  xxx.
  x...
  x...
  xxxx`,
  F: `
  xxxx
  x...
  x...
  xxx.
  x...
  x...
  x...`,
  I: `
  xxx
  .x.
  .x.
  .x.
  .x.
  .x.
  xxx`,
  M: `
  x...x
  xx.xx
  x.x.x
  x.x.x
  x...x
  x...x
  x...x`,
  P: `
  xxx.
  x..x
  x..x
  xxx.
  x...
  x...
  x...`,
  R: `
  xxx.
  x..x
  x..x
  xxx.
  x.x.
  x..x
  x..x`,
  S: `
  .xxx
  x...
  x...
  .xx.
  ...x
  ...x
  xxx.`,
  T: `
  xxxxx
  ..x..
  ..x..
  ..x..
  ..x..
  ..x..
  ..x..`,
};

interface MarkOpts {
  w: number;
  h: number;
  /** Stretch of the 1 px glyphs. */
  sx: number;
  sy: number;
  /** Pixels between letters, and for a space. */
  gap: number;
  space: number;
}

function letters(text: string, o: MarkOpts): Mask {
  const stamps: { x: number; rows: string[] }[] = [];
  let x = 0;
  for (const ch of text) {
    if (ch === ' ') {
      x += o.space - o.gap;
      continue;
    }
    const rows = gridRows(scale(GLYPHS[ch] as string, o.sx, o.sy));
    stamps.push({ x, rows });
    x += (rows[0] as string).length + o.gap;
  }
  // Centred, leaving room for the outline and the drop.
  const ox = Math.floor((o.w - (x - o.gap) - 1) / 2);
  const oy = Math.floor((o.h - GLYPH_H * o.sy - 1) / 2);
  return mask(o.w, o.h, (px, py) => stamps.some((s) => s.rows[py - oy]?.[px - ox - s.x] === 'x'));
}

function near(m: Mask, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if (at(m, x + dx, y + dy)) return true;
  return false;
}

function mark(id: string, text: string, ramp: ColorRamp, o: MarkOpts): void {
  const m = letters(text, o);
  defineSprite(id, {
    palette: rampPal(ramp),
    frames: [
      paint(o.w, o.h, (x, y) => {
        if (at(m, x, y)) {
          if (!at(m, x, y - 1)) return 'l';
          // Only strokes three deep get a dark foot; on thinner ones it would leave no base.
          return !at(m, x, y + 1) && at(m, x, y - 2) ? 'd' : 'b';
        }
        return near(m, x, y) || near(m, x - 1, y - 1) ? 'o' : '.';
      }),
    ],
  });
}

mark('mark_hit', 'IMPACT', OKAY, { w: 64, h: 20, sx: 2, sy: 2, gap: 2, space: 0 });
mark('mark_miss', 'MISS', ALERT, { w: 64, h: 20, sx: 3, sy: 2, gap: 2, space: 0 });
// Nine letters in 84 px: tall and condensed, like stencilling on a range sign.
mark('mark_cease', 'CEASE FIRE', ALERT, { w: 84, h: 26, sx: 2, sy: 3, gap: 1, space: 5 });
