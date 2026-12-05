// The title logo: all but the last word of the game's name in big banded gold, a small
// crosshair between two gold rules, and the last word in paper under it. Keep
// `logoCanvas()` returning one canvas, because the ad tools compose with it.
import { GAME_TITLE } from '../config';
import { getFont } from '../gfx/font';
import { DUSK, GOLD, PAPER, RUST } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { BANDS_GOLD, BANDS_PAPER, bigTextCanvas, bigTextWidth } from './draw';

/** Scale of the top line. */
export const LOGO_SCALE = 4;
const SUB_SCALE = 2;
const GAP = 3;
/** The top line stands this far off the sky. */
const DEPTH = 2;
const RULE_W = 44;

// 11×11, the centre pixel left open: it is drawn on top so it can blink.
const CROSSHAIR: readonly string[] = [
  '....###....',
  '..##.#.##..',
  '.#...#...#.',
  '.#...#...#.',
  '#.........#',
  '####...####',
  '#.........#',
  '.#...#...#.',
  '.#...#...#.',
  '..##.#.##..',
  '....###....',
];
const CROSS = CROSSHAIR.length;
/** With its 1 px outline. */
const CROSS_BOX = CROSS + 2;
const MID_W = RULE_W * 2 + CROSS_BOX + 6;

/** One line per word: the name's first word big, the rest under it. */
export function logoLines(title: string = GAME_TITLE): string[] {
  return title.split(/\s+/).filter((w) => w.length > 0);
}

/** Top line, and everything after it joined as the line under the crosshair. */
function split(title: string): [string, string] {
  const [top = '', ...rest] = logoLines(title);
  return [top, rest.join(' ')];
}

export interface LogoLayout {
  w: number;
  h: number;
  /** Top-left of the crosshair's 13×13 box (outline included); -1 when there is no second line. */
  crossX: number;
  crossY: number;
  /** Top of the second line. */
  subY: number;
}

/** Where the logo's parts sit, in logical px from its top-left. Needs no DOM. */
export function logoLayout(title: string = GAME_TITLE): LogoLayout {
  const [top, sub] = split(title);
  const cell = getFont('ui').cellH;
  const bigH = cell * LOGO_SCALE + 2 + DEPTH;
  const bigW = bigTextWidth(top, LOGO_SCALE);
  if (!sub) return { w: bigW, h: bigH, crossX: -1, crossY: -1, subY: -1 };
  const w = Math.max(bigW, bigTextWidth(sub, SUB_SCALE), MID_W);
  const crossY = bigH + GAP;
  const subY = crossY + CROSS_BOX + GAP;
  return {
    w,
    h: subY + cell * SUB_SCALE + 2,
    crossX: Math.floor((w - CROSS_BOX) / 2),
    crossY,
    subY,
  };
}

/** Logo width in logical px for `title`, without needing a DOM. */
export function logoWidth(title: string = GAME_TITLE): number {
  return logoLayout(title).w;
}

function drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const pass = (dx: number, dy: number, color: string): void => {
    ctx.fillStyle = color;
    CROSSHAIR.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === '#') ctx.fillRect(x + 1 + i + dx, y + 1 + j + dy, 1, 1);
      }
    });
  };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) pass(dx, dy, DUSK.outline);
  pass(0, 0, PAPER.light);
  // The aiming dot at rest; drawLogo() blinks it.
  ctx.fillStyle = DUSK.outline;
  ctx.fillRect(x + CROSS_BOX / 2 - 1.5, y + CROSS_BOX / 2 - 1.5, 3, 3);
  ctx.fillStyle = RUST.light;
  ctx.fillRect(x + (CROSS_BOX - 1) / 2, y + (CROSS_BOX - 1) / 2, 1, 1);
}

let cached: HTMLCanvasElement | null = null;
let dotLayout: LogoLayout | null = null;

/** The whole logo on a transparent canvas (needs a DOM). */
export function logoCanvas(): HTMLCanvasElement {
  if (cached) return cached;
  const [top, sub] = split(GAME_TITLE);
  const l = logoLayout();
  const big = bigTextCanvas(top, LOGO_SCALE, BANDS_GOLD, GOLD.outline);
  // The same letters in one dark colour, drawn lower: the side of the raised lettering.
  const side = bigTextCanvas(top, LOGO_SCALE, [DUSK.outline], DUSK.outline);
  const c = document.createElement('canvas');
  c.width = Math.max(1, l.w);
  c.height = Math.max(1, l.h);
  const ctx = c.getContext('2d');
  cached = c;
  if (!ctx) return c;
  const bx = Math.round((c.width - big.width) / 2);
  for (let d = DEPTH; d >= 1; d--) ctx.drawImage(side, bx, d);
  ctx.drawImage(big, bx, 0);
  if (!sub) return c;
  drawCrosshair(ctx, l.crossX, l.crossY);
  const ry = l.crossY + Math.floor(CROSS_BOX / 2);
  for (const x of [l.crossX - 3 - RULE_W, l.crossX + CROSS_BOX + 3]) {
    ctx.fillStyle = GOLD.base;
    ctx.fillRect(x, ry, RULE_W, 1);
    ctx.fillStyle = GOLD.outline;
    ctx.fillRect(x, ry + 1, RULE_W, 1);
  }
  const small = bigTextCanvas(sub, SUB_SCALE, BANDS_PAPER, PAPER.outline);
  ctx.drawImage(small, Math.round((c.width - small.width) / 2), l.subY);
  return c;
}

/** True while the crosshair's dot is lit: a short flash every 1.6 s. */
export function logoDotLit(t: number): boolean {
  return t > 0 && t % 1.6 >= 1.3;
}

/**
 * Draws the logo with its top at buffer `y`, centred on `cx`. `t` (seconds) blinks the
 * crosshair's dot; leave it out for a still logo.
 */
export function drawLogo(r: Renderer, cx: number, y: number, t = 0): void {
  const c = logoCanvas();
  const x = Math.round(cx - c.width / 2);
  y = Math.round(y);
  r.ctx.drawImage(c, x, y);
  if (!logoDotLit(t)) return;
  const l = (dotLayout ??= logoLayout());
  if (l.crossX < 0) return;
  r.ctx.fillStyle = GOLD.hot;
  r.ctx.fillRect(x + l.crossX + (CROSS_BOX - 1) / 2, y + l.crossY + (CROSS_BOX - 1) / 2, 1, 1);
}
