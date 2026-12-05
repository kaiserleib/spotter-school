// Plate icons for the card strip, the course and results. All six share one scale
// (about half a pixel to the inch, so the IPSC's 30 in fills the cell), which is what
// lets the player tell them apart by size as well as shape.
import { PLATE } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { rampPal } from './grid';
import { at, erode, mask, render } from './kit';

const S = 16;
const PAL = rampPal(PLATE);

/** Painted steel: outline, a shade strip on the right and bottom, a glint at the top-left. */
function steel(inside: (x: number, y: number) => boolean): string {
  const m = mask(S, S, inside);
  const inner = erode(m);
  return render(m, (x, y) => {
    if (!at(inner, x, y)) return 'o';
    if (!at(inner, x + 1, y) || !at(inner, x, y + 1)) return 'b';
    if (!at(inner, x - 1, y) && !at(inner, x, y - 1)) return 'h';
    return 'l';
  });
}

function plate(id: string, inside: (x: number, y: number) => boolean): void {
  defineSprite(id, { palette: PAL, frames: [steel(inside)] });
}

/** A head on an octagonal body: `w`×`h` with its top-left at (x0, y0). */
function ipsc(
  x0: number,
  y0: number,
  w: number,
  h: number,
  headW: number,
  headH: number,
  cut: number,
) {
  const hx = x0 + (w - headW) / 2;
  return (x: number, y: number): boolean => {
    const bx = x - x0;
    const by = y - y0 - headH + 1;
    if (y < y0 || bx < 0 || bx >= w) return false;
    if (y - y0 < headH - 1) return x >= hx && x < hx + headW;
    const bh = h - headH + 1;
    if (by >= bh) return false;
    const r = w - 1 - bx;
    const b = bh - 1 - by;
    return bx + by >= cut && r + by >= cut && bx + b >= cut && r + b >= cut;
  };
}

const disc = (r2: number) => (x: number, y: number) => (x - 8) ** 2 + (y - 8) ** 2 <= r2;

plate('plate_ipsc', ipsc(3, 0, 10, 16, 4, 4, 2));
plate('plate_ipsc66', ipsc(4, 2, 7, 11, 3, 3, 1));
plate('plate_round12', disc(10.9));
plate('plate_square10', (x, y) => x >= 5 && x <= 10 && y >= 5 && y <= 10);
plate('plate_round8', disc(5));
plate('plate_diamond6', (x, y) => Math.abs(x - 8) + Math.abs(y - 8) <= 2);

// The gauge bars are a tolerance, not a size: one long thin bar each way.
plate('plate_bar_h', (x, y) => x >= 1 && x <= 14 && y >= 6 && y <= 9);
plate('plate_bar_v', (x, y) => y >= 1 && y <= 14 && x >= 6 && x <= 9);
