// The full-resolution layer under the pixel buffer (docs/tech-stack.md → "The hi-res layer").
// The reticle and the plate are measured with, so they are drawn at the device's own
// resolution, straight onto the display canvas, and the pixel buffer above them gets a
// hole to show them through. Presentation only: never call these from a system.
import type { Renderer } from './renderer';

/**
 * Starts drawing on the hi-res layer in PLAYFIELD coordinates (logical px, fractions
 * allowed, shake applied). Returns null when there is no hi-res layer (tests, a renderer
 * that only has the buffer): draw a pixel fallback or nothing. Pair with `hiEnd`.
 */
export function hiBegin(r: Renderer): CanvasRenderingContext2D | null {
  const hi = r.hi;
  if (!hi) return null;
  const ctx = hi.ctx;
  ctx.save();
  ctx.setTransform(
    hi.scale,
    0,
    0,
    hi.scale,
    hi.x + r.shakeX * hi.scale,
    hi.y + (r.offsetY + r.shakeY) * hi.scale,
  );
  return ctx;
}

export function hiEnd(r: Renderer): void {
  r.hi?.ctx.restore();
}

/** Device px per logical px on the hi-res layer; 1 when there is none. */
export function hiScale(r: Renderer): number {
  return r.hi?.scale ?? 1;
}

/**
 * Clears a filled circle out of the pixel buffer (playfield coordinates), so the hi-res
 * layer shows through. Whole pixels, like `Renderer.circle`. Draw the hi-res content a
 * pixel wider than the hole, and anything pixel-art that belongs on top of it afterwards.
 */
export function punchCircle(r: Renderer, x: number, y: number, radius: number): void {
  const ctx = r.ctx;
  const cx = Math.round(x + r.shakeX);
  const cy = Math.round(y + r.offsetY + r.shakeY);
  const rad = Math.round(radius);
  for (let dy = -rad; dy <= rad; dy++) {
    const dx = Math.floor(Math.sqrt(rad * rad - dy * dy));
    ctx.clearRect(cx - dx, cy + dy, dx * 2 + 1, 1);
  }
}

/** Clears a rectangle out of the pixel buffer (playfield coordinates). */
export function punchRect(r: Renderer, x: number, y: number, w: number, h: number): void {
  r.ctx.clearRect(
    Math.round(x + r.shakeX),
    Math.round(y + r.offsetY + r.shakeY),
    Math.round(w),
    Math.round(h),
  );
}
