// PLACEHOLDER title logo: the game's name in the ui font, one word per line, scaled up
// with banded colors. The menus ticket replaces it with real lettering; keep
// `logoCanvas()` returning one canvas, because the ad tools compose with it.
import { GAME_TITLE } from '../config';
import type { Renderer } from '../gfx/renderer';
import { BANDS_CYAN, BANDS_GOLD, bigTextCanvas } from './draw';

export const LOGO_SCALE = 3;
const LINE_GAP = 2;

/** One line per word, so a two-word name stacks instead of overflowing 240 px. */
export function logoLines(title: string = GAME_TITLE): string[] {
  return title.split(/\s+/).filter((w) => w.length > 0);
}

let cached: HTMLCanvasElement | null = null;

/** The whole logo on a transparent canvas (needs a DOM). */
export function logoCanvas(): HTMLCanvasElement {
  if (cached) return cached;
  const lines = logoLines().map((text, i) =>
    bigTextCanvas(text, LOGO_SCALE, i % 2 === 0 ? BANDS_GOLD : BANDS_CYAN),
  );
  const c = document.createElement('canvas');
  c.width = Math.max(1, ...lines.map((l) => l.width));
  c.height = Math.max(
    1,
    lines.reduce((h, l) => h + l.height + LINE_GAP, -LINE_GAP),
  );
  const ctx = c.getContext('2d');
  let y = 0;
  for (const l of lines) {
    ctx?.drawImage(l, Math.round((c.width - l.width) / 2), y);
    y += l.height + LINE_GAP;
  }
  cached = c;
  return c;
}

/** Draws the logo with its top at buffer `y`, centred on `cx`. */
export function drawLogo(r: Renderer, cx: number, y: number): void {
  const c = logoCanvas();
  r.ctx.drawImage(c, Math.round(cx - c.width / 2), Math.round(y));
}
