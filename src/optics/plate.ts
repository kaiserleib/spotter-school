// Plate outlines as geometry: one description for hit-testing and for drawing. Pure.
import { IPSC_HEAD } from '../content/plates';
import type { PlateShape } from '../sim/types';

/**
 * Whether `(x, y)` is on a plate `w` wide and `h` tall centred on the origin, +y up. Any
 * unit, as long as all four numbers share it. The edge counts as on the plate.
 */
export function plateContains(
  shape: PlateShape,
  w: number,
  h: number,
  x: number,
  y: number,
): boolean {
  const hw = w / 2;
  const hh = h / 2;
  if (hw <= 0 || hh <= 0) return false;
  const ax = Math.abs(x);
  if (ax > hw || Math.abs(y) > hh) return false;
  switch (shape) {
    case 'round': {
      const nx = x / hw;
      const ny = y / hh;
      return nx * nx + ny * ny <= 1;
    }
    case 'diamond':
      return ax / hw + Math.abs(y) / hh <= 1;
    case 'ipsc':
      // Above the shoulders only the head is steel.
      return y <= hh - h * IPSC_HEAD.heightFrac || ax <= (w * IPSC_HEAD.widthFrac) / 2;
    default:
      return true;
  }
}

/**
 * Traces the plate's outline as one closed path, centred on `(cx, cy)` in context
 * coordinates, where +y is DOWN (so an IPSC's head is at the smaller y). Fill or stroke it.
 */
export function platePath(
  ctx: CanvasRenderingContext2D,
  shape: PlateShape,
  cx: number,
  cy: number,
  w: number,
  h: number,
): void {
  const hw = w / 2;
  const hh = h / 2;
  ctx.beginPath();
  switch (shape) {
    case 'round':
      ctx.ellipse(cx, cy, hw, hh, 0, 0, Math.PI * 2);
      break;
    case 'diamond':
      ctx.moveTo(cx, cy - hh);
      ctx.lineTo(cx + hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx - hw, cy);
      break;
    case 'ipsc': {
      const head = (w * IPSC_HEAD.widthFrac) / 2;
      const shoulder = cy - hh + h * IPSC_HEAD.heightFrac;
      ctx.moveTo(cx - head, cy - hh);
      ctx.lineTo(cx + head, cy - hh);
      ctx.lineTo(cx + head, shoulder);
      ctx.lineTo(cx + hw, shoulder);
      ctx.lineTo(cx + hw, cy + hh);
      ctx.lineTo(cx - hw, cy + hh);
      ctx.lineTo(cx - hw, shoulder);
      ctx.lineTo(cx - head, shoulder);
      break;
    }
    default:
      ctx.rect(cx - hw, cy - hh, w, h);
      break;
  }
  ctx.closePath();
}
