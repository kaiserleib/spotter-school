// The player's reticle over a plate, as the scope shows it: for the rifle screen and
// onboarding. Drawn on the hi-res layer like the real view, so a hash is as fine here as
// it will be in a string.
import { SCOPE_VIEW } from '../content/grading';
import { plateById } from '../content/plates';
import { hiBegin, hiEnd, hiScale, punchRect } from '../gfx/hires';
import { DUSK, GOLD, INK, PAPER, PLATE, RUST, SAGE, SAND, SKY } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import {
  drawReticle,
  platePath,
  reticleScale,
  reticleUnitScale,
  subtend,
  type ReticleView,
} from '../optics';
import type { Scope } from '../sim/types';
import type { MenuItem } from './menu';

export const PREVIEW_W = 236;
export const PREVIEW_H = 72;

/** The plate behind the reticle: a full IPSC at 500 yards. */
const PLATE_DEF = plateById('ipsc');
const RANGE = 500;
const PLATE_W = subtend(PLATE_DEF.w.imperial, RANGE, 'imperial');
const PLATE_H = subtend(PLATE_DEF.h.imperial, RANGE, 'imperial');
/** The horizon, and how far the stand's post runs below the plate, mils from the centre. */
const HORIZON = 0.35;
const POST = 0.6;

// One view for every call: drawing allocates nothing.
const view: ReticleView = { cx: 0, cy: 0, pxPerUnit: 1, radius: 1, color: INK, line: 1, minPx: 0 };

/** Target-image px per mil at this power, the same as the scope in a string. */
export function previewPxPerMil(zoom: 1 | 2): number {
  return SCOPE_VIEW.pxPerMil * zoom;
}

function drawFallback(r: Renderer, x: number, y: number, w: number, h: number, zoom: 1 | 2): void {
  const ppm = previewPxPerMil(zoom);
  const cx = Math.round(x + w / 2);
  const cy = Math.round(y + h / 2);
  const horizon = Math.min(y + h, Math.round(cy + HORIZON * ppm));
  r.rect(x, y, w, horizon - y, SKY.light);
  r.rect(x, horizon, w, y + h - horizon, SAND.base);
  const pw = Math.round(PLATE_W * ppm);
  const ph = Math.min(h - 4, Math.round(PLATE_H * ppm));
  r.rect(cx - Math.round(pw / 2), cy - Math.round(ph / 2), pw, ph, PLATE.light);
  // A plain crosshair with an open centre: enough to say "a scope" where nothing finer can be drawn.
  r.rect(x, cy, w / 2 - 3, 1, INK);
  r.rect(cx + 3, cy, w / 2 - 3, 1, INK);
  r.rect(cx, y, 1, h / 2 - 3, INK);
  r.rect(cx, cy + 3, 1, h / 2 - 3, INK);
}

/**
 * The reticle of `scope` at power `zoom` over a full IPSC at 500 yards, filling the
 * rectangle (buffer or playfield coordinates, as the renderer's offset says). Hi-res where
 * there is a hi-res layer, a pixel crosshair where there is not. Punches its own hole:
 * draw any pixel art that belongs on top afterwards.
 */
export function drawReticlePreview(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  scope: Scope,
  zoom: 1 | 2,
): void {
  const ctx = hiBegin(r);
  if (!ctx) {
    drawFallback(r, x, y, w, h, zoom);
    return;
  }
  const ppm = previewPxPerMil(zoom);
  const px = 1 / hiScale(r);
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const horizon = cy + HORIZON * ppm;
  ctx.fillStyle = SKY.base;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = SKY.light;
  ctx.fillRect(x, horizon - 2.2 * ppm, w, 2.2 * ppm);
  ctx.fillStyle = SKY.hot;
  ctx.fillRect(x, horizon - 0.9 * ppm, w, 0.9 * ppm);
  ctx.fillStyle = SAGE.base;
  ctx.fillRect(x, horizon - 0.25 * ppm, w, 0.25 * ppm);
  ctx.fillStyle = SAND.base;
  ctx.fillRect(x, horizon, w, y + h - horizon);
  ctx.fillStyle = SAND.dark;
  ctx.fillRect(x, horizon, w, 0.08 * ppm);

  const pw = PLATE_W * ppm;
  const ph = PLATE_H * ppm;
  const post = pw / 10;
  ctx.fillStyle = RUST.dark;
  ctx.fillRect(cx - post / 2, cy, post, ph / 2 + POST * ppm);
  platePath(ctx, PLATE_DEF.shape, cx, cy, pw, ph);
  ctx.fillStyle = PLATE.light;
  ctx.fill();
  ctx.strokeStyle = PLATE.outline;
  ctx.lineWidth = px;
  ctx.stroke();

  view.cx = cx;
  view.cy = cy;
  view.pxPerUnit = reticleUnitScale(scope, zoom, ppm);
  // drawReticle clips to a circle: one that holds the whole rectangle leaves only ours.
  view.radius = Math.hypot(w, h);
  view.line = Math.max(0.03 * ppm * reticleScale(scope, zoom), px);
  view.minPx = 0.75 * px;
  drawReticle(ctx, scope.pattern, view);
  hiEnd(r);
  punchRect(r, x, y, w, h);
}

export const ZOOM_W = 36;
export const ZOOM_H = 14;

/** Where the ZOOM button sits on a preview at (x, y): its bottom-right corner. */
export function zoomButtonRect(x: number, y: number, w: number, h: number): MenuItem {
  return { id: 'zoom', x: x + w - ZOOM_W - 3, y: y + h - ZOOM_H - 3, w: ZOOM_W, h: ZOOM_H };
}

const ZOOM_TEXT: TextOpts = { align: 'center', shadow: false };
const CAPTION: TextOpts = { font: 'small', color: INK, shadow: false };
const CAPTION_RIGHT: TextOpts = { ...CAPTION, align: 'right' };

/** The frame, the caption and the ZOOM button over a preview that has just been drawn. */
export function drawPreviewChrome(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  scope: Scope,
  zoom: 1 | 2,
  button: MenuItem,
  focused: boolean,
  pressed: boolean,
): void {
  r.rect(x - 1, y - 1, w + 2, 1, DUSK.outline);
  r.rect(x - 1, y + h, w + 2, 1, DUSK.outline);
  r.rect(x - 1, y, 1, h, DUSK.outline);
  r.rect(x + w, y, 1, h, DUSK.outline);
  r.text(`IPSC AT ${RANGE}`, x + 3, y + 3, CAPTION);
  // Top corners: the tree and its numbers fill the bottom.
  r.text(
    `${scope.plane === 'ffp' ? 'FIRST' : 'SECOND'} PLANE, ${zoom === 1 ? 'LOW' : 'HIGH'} POWER`,
    x + w - 3,
    y + 3,
    CAPTION_RIGHT,
  );
  const b = button;
  r.rect(b.x, b.y, b.w, b.h, focused ? GOLD.light : DUSK.outline);
  r.rect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, pressed ? PAPER.dark : PAPER.base);
  ZOOM_TEXT.color = INK;
  r.text('ZOOM', b.x + b.w / 2, b.y + 3 + (pressed ? 1 : 0), ZOOM_TEXT);
}
