// Drawing the view: the mat, the range through the glass at full device resolution, the
// hole, and the pixel-art bezel and readouts over it (docs/art-direction.md → "Inside the
// scope"). Nothing here allocates per frame.
import { SCOPE_VIEW } from '../../content/grading';
import { TAU } from '../../engine/math';
import { drawAnimal, type AnimalLook } from '../../gfx/animals';
import { hiBegin, hiEnd, hiScale, punchCircle } from '../../gfx/hires';
import { ALERT, DUSK, INK, OKAY, PAPER, PLATE, RUST, SAGE, SAND, SKY } from '../../gfx/palette';
import type { Renderer, TextOpts } from '../../gfx/renderer';
import { drawReticle, platePath, reticleScale, reticleUnitScale } from '../../optics';
import type { ReticleView } from '../../optics';
import type { Question, WindCall } from '../../sim/types';
import type { World } from '../../sim/world';
import {
  createLayout,
  flagAngle,
  flagLean,
  kickAt,
  layoutScene,
  SCENE,
  surfaceY,
  swingAt,
  traceAt,
  tracePt,
  type SceneLayout,
} from './geometry';
import { syncState, viewState, type ViewState } from './state';

const { cx: CX, cy: CY, r: R } = SCOPE_VIEW;
/** The hi-res picture is clipped a pixel wider than the hole, so no gap shows at any scale. */
const CLIP_R = R + 1;
/** Everything inside the glass is painted across this span, with room for a shimmer's push. */
const LEFT = CX - R - 4;
const TOP = CY - R - 4;
const SPAN = (R + 4) * 2;
const BEZEL = 3;
const TRACE_STEPS = 28;
/** How much of a shimmer band's push each of its rows takes. */
const SHIMMER_STEPS = [0.5, 1, 0.5] as const;

// Scratch: the layer draws one world at a time.
const layout = createLayout();
const reticle: ReticleView = {
  cx: CX,
  cy: CY,
  pxPerUnit: 1,
  radius: CLIP_R,
  color: INK,
  line: 1,
  minPx: 0.75,
};

// --- The mat ---

const mats = new WeakMap<object, CanvasPattern | null>();

/** `DUSK.base` dots every 4 px, each row offset from the last: the weave of a shooting mat. */
function matPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  let p = mats.get(ctx);
  if (p !== undefined) return p;
  p = null;
  if (typeof document !== 'undefined') {
    const tile = document.createElement('canvas');
    tile.width = 4;
    tile.height = 8;
    const t = tile.getContext('2d');
    if (t) {
      t.fillStyle = DUSK.dark;
      t.fillRect(0, 0, 4, 8);
      t.fillStyle = DUSK.base;
      t.fillRect(0, 0, 1, 1);
      t.fillRect(2, 4, 1, 1);
      p = ctx.createPattern(tile, 'repeat') ?? null;
    }
  }
  mats.set(ctx, p);
  return p;
}

/** The whole buffer, bands included: GameScene leaves the clearing to this layer. */
function drawMat(r: Renderer): void {
  const ctx = r.ctx;
  ctx.fillStyle = matPattern(ctx) ?? DUSK.dark;
  ctx.fillRect(0, 0, r.width, r.height);
}

// --- The range, on the hi-res context ---

function drawHills(
  ctx: CanvasRenderingContext2D,
  l: SceneLayout,
  prof: Float32Array,
  color: string,
): void {
  const step = SCENE.hillStep * l.px;
  const x0 = l.plateX - SCENE.hillSpan * l.px;
  const i0 = Math.max(0, Math.floor((LEFT - x0) / step));
  const i1 = Math.min(prof.length - 1, Math.ceil((LEFT + SPAN - x0) / step));
  if (i1 <= i0) return;
  // A pixel below the horizon, so the sand's edge covers the seam.
  const foot = l.horizonY + 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0 + i0 * step, foot);
  for (let i = i0; i <= i1; i++) ctx.lineTo(x0 + i * step, l.horizonY - (prof[i] as number) * l.px);
  ctx.lineTo(x0 + i1 * step, foot);
  ctx.closePath();
  ctx.fill();
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  w: World,
  wind: WindCall,
  l: SceneLayout,
  u: number,
): void {
  const px = l.px;
  const pole = Math.max(0.04 * px, u);
  const top = l.groundY - SCENE.flagPole * px;
  ctx.fillStyle = RUST.dark;
  ctx.fillRect(l.flagX - pole / 2, top, pole, l.groundY - top);

  let a = flagAngle(wind.speed, w.rifle.system);
  let lean = flagLean(wind.clock);
  // Seen end-on (a wind along the range) it still shows a sliver.
  if (Math.abs(lean) < 0.15) lean = lean < 0 ? -0.15 : 0.15;
  a += Math.sin(w.time * 7) * 0.05 * (a / (Math.PI / 2));
  const hoist = SCENE.flagHoist * px;
  const len = SCENE.flagLen * px;
  ctx.fillStyle = RUST.base;
  ctx.beginPath();
  ctx.moveTo(l.flagX, top);
  ctx.lineTo(l.flagX, top + hoist);
  ctx.lineTo(l.flagX + Math.sin(a) * len * lean, top + hoist / 2 + Math.cos(a) * len);
  ctx.closePath();
  ctx.fill();
}

function drawPlate(
  ctx: CanvasRenderingContext2D,
  q: Question,
  s: ViewState,
  l: SceneLayout,
  u: number,
  sinceHit: number,
): void {
  const { plateX: x, plateY: y, plateW: pw, plateH: ph, px } = l;

  // The stand: a post from behind the plate to the sand.
  const post = Math.max(pw / 10, u);
  ctx.fillStyle = RUST.dark;
  ctx.fillRect(x - post / 2, y, post, l.groundY - y);

  const swing = swingAt(sinceHit);
  const top = y - ph / 2;
  if (swing !== 0) {
    ctx.save();
    ctx.translate(x, top);
    ctx.rotate(swing);
    ctx.translate(-x, -top);
  }
  const flash = sinceHit >= 0 && sinceHit < SCENE.flashTime;
  if (q.shape === 'bar') {
    // A gauge bar: the tolerance itself, with the true value down its middle.
    platePath(ctx, q.shape, x, y, pw, ph);
    ctx.fillStyle = flash ? PLATE.hot : PLATE.light;
    ctx.fill();
    const mid = Math.max(0.02 * px, u);
    ctx.fillStyle = RUST.base;
    if (pw >= ph) ctx.fillRect(x - pw / 2, y - mid / 2, pw, mid);
    else ctx.fillRect(x - mid / 2, y - ph / 2, mid, ph);
  } else if (flash) {
    platePath(ctx, q.shape, x, y, pw, ph);
    ctx.fillStyle = PLATE.hot;
    ctx.fill();
  } else {
    // The shade strip: the plate in shade, then the same outline in light, up and to the left.
    const strip = Math.max(Math.min(pw, ph) * 0.06, u);
    platePath(ctx, q.shape, x, y, pw, ph);
    ctx.fillStyle = PLATE.base;
    ctx.fill();
    ctx.save();
    ctx.clip();
    platePath(ctx, q.shape, x - strip, y - strip, pw, ph);
    ctx.fillStyle = PLATE.light;
    ctx.fill();
    ctx.restore();
  }
  if (s.landed && s.hit) {
    const dot = Math.max(0.045 * px, 1.25 * u);
    ctx.fillStyle = PLATE.dark;
    ctx.beginPath();
    ctx.arc(x + s.impactX * px, y - s.impactY * px, dot, 0, TAU);
    ctx.fill();
  }
  platePath(ctx, q.shape, x, y, pw, ph);
  ctx.strokeStyle = PLATE.outline;
  ctx.lineWidth = u;
  ctx.stroke();
  if (swing !== 0) ctx.restore();
}

const animalLook: AnimalLook = { chestPx: 1, facing: 1, u: 1, vitals: 'none' };

/**
 * The vital ring: faint before the shot in a card-open string, drawn plainly once the shot
 * has landed, and not at all otherwise (it is the thing a hunt string teaches).
 */
export function vitalsLook(w: World, s: ViewState): AnimalLook['vitals'] {
  if (s.landed && w.shot.phase === 'feedback') return 'shown';
  return w.lesson.spec.kind === 'open' ? 'faint' : 'none';
}

/** The chest line is bracketed while a card-open string asks for the range. */
export function chestBracketShown(w: World): boolean {
  const sh = w.shot;
  const q = sh.q;
  return (
    q !== null &&
    q.kind === 'hunt' &&
    w.lesson.spec.kind === 'open' &&
    sh.phase === 'ask' &&
    q.steps[sh.step] === 'range'
  );
}

/**
 * The animal, standing as it stood whatever happened: after the shot it gets the vital
 * ring and, where it was struck, the same small dark mark a plate gets. Nothing else.
 */
function drawQuarry(
  ctx: CanvasRenderingContext2D,
  w: World,
  q: Question,
  s: ViewState,
  l: SceneLayout,
  u: number,
): void {
  if (!q.animal) return;
  animalLook.chestPx = l.chestPx;
  animalLook.facing = q.facing;
  animalLook.u = u;
  animalLook.vitals = vitalsLook(w, s);
  drawAnimal(ctx, q.animal, l.chestX, l.chestY, animalLook);
  if (chestBracketShown(w)) {
    // Withers to brisket, on the line itself: this is what is read against the reticle.
    const tick = Math.max(0.07 * l.px, 2 * u);
    const top = l.chestY - l.chestPx / 2;
    ctx.strokeStyle = PAPER.hot;
    ctx.lineWidth = Math.max(0.02 * l.px, u);
    ctx.beginPath();
    ctx.moveTo(l.chestX, top);
    ctx.lineTo(l.chestX, top + l.chestPx);
    ctx.moveTo(l.chestX - tick, top);
    ctx.lineTo(l.chestX + tick, top);
    ctx.moveTo(l.chestX - tick, top + l.chestPx);
    ctx.lineTo(l.chestX + tick, top + l.chestPx);
    ctx.stroke();
  }
  if (s.landed && (s.hit || s.body)) {
    const dot = Math.max(0.045 * l.px, 1.25 * u);
    const x = l.plateX + s.impactX * l.px;
    const y = l.plateY - s.impactY * l.px;
    ctx.fillStyle = PAPER.light;
    ctx.beginPath();
    ctx.arc(x, y, dot + u, 0, TAU);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, y, dot, 0, TAU);
    ctx.fill();
  }
}

/** Sky to plate: everything that pans with the aim. Drawn again in each shimmer band. */
function drawRange(
  ctx: CanvasRenderingContext2D,
  w: World,
  s: ViewState,
  l: SceneLayout,
  u: number,
  sinceHit: number,
): void {
  const px = l.px;
  ctx.fillStyle = SKY.base;
  ctx.fillRect(LEFT, TOP, SPAN, SPAN);
  ctx.fillStyle = SKY.light;
  ctx.fillRect(LEFT, l.horizonY - SCENE.skyLight * px, SPAN, SCENE.skyLight * px + 1);
  ctx.fillStyle = SKY.hot;
  ctx.fillRect(LEFT, l.horizonY - SCENE.skyHot * px, SPAN, SCENE.skyHot * px + 1);

  drawHills(ctx, l, s.far, SAGE.base);
  drawHills(ctx, l, s.near, SAGE.dark);

  ctx.fillStyle = SAND.base;
  ctx.fillRect(LEFT, l.horizonY, SPAN, TOP + SPAN - l.horizonY);
  ctx.fillStyle = SAND.dark;
  const thick = Math.max(0.04 * px, u);
  for (let i = 0; i < SCENE.streaks; i++) {
    const len = (s.streaks[i * 3 + 2] as number) * px;
    const x = l.plateX + (s.streaks[i * 3] as number) * px - len / 2;
    const y = l.horizonY + (s.streaks[i * 3 + 1] as number) * px;
    if (x > LEFT + SPAN || x + len < LEFT) continue;
    // Not where it would run into the berm, which is the same colour.
    const clear = l.bermFootHalf + 0.3 * px;
    if (y < l.groundY + 0.3 * px && x < l.plateX + clear && x + len > l.plateX - clear) continue;
    ctx.fillRect(x, y, len, thick);
  }

  const q = w.shot.q;
  if (l.animal) {
    // Open ground: no berm and no post. The animal stands on the sand.
    if (!q) return;
    if (q.wind) drawFlag(ctx, w, q.wind, l, u);
    drawQuarry(ctx, w, q, s, l, u);
    return;
  }

  // The berm, behind the plate.
  ctx.beginPath();
  ctx.moveTo(l.plateX - l.bermFootHalf, l.groundY - 0.1 * px);
  ctx.lineTo(l.plateX - l.bermTopHalf, l.bermTopY);
  ctx.lineTo(l.plateX + l.bermTopHalf, l.bermTopY);
  ctx.lineTo(l.plateX + l.bermFootHalf, l.groundY - 0.1 * px);
  ctx.closePath();
  ctx.fill();

  if (!q) return;
  if (q.wind) drawFlag(ctx, w, q.wind, l, u);
  drawPlate(ctx, q, s, l, u, sinceHit);
}

/** Thin bands of the picture pushed sideways, rising with the heat and leaning downwind. */
function drawShimmer(
  ctx: CanvasRenderingContext2D,
  r: Renderer,
  w: World,
  s: ViewState,
  l: SceneLayout,
  u: number,
  sinceHit: number,
): void {
  const px = l.px;
  const wind = w.shot.q?.wind ?? null;
  const lean = wind ? flagLean(wind.clock) : 0;
  const amp = SCENE.shimmer * px;
  const bottom = l.groundY + 0.6 * px;
  const span = bottom - (l.horizonY - 0.6 * px);
  const t = w.time;
  // Rows start and end on whole device pixels: a soft clip edge would let the sky that
  // is painted under the sand show through as a hairline.
  const hi = r.hi;
  const scale = hi ? hi.scale : 1;
  const oy = (hi ? hi.y : 0) + (0.5 + Math.round(r.offsetY + r.shakeY)) * scale;
  const rows = Math.max(1, Math.round((SCENE.shimmerBandH * px * scale) / SHIMMER_STEPS.length));
  for (let i = 0; i < SCENE.shimmerBands; i++) {
    const rise = (i / SCENE.shimmerBands + t * 0.11) % 1;
    const top = Math.round(oy + (bottom - rise * span) * scale);
    const off = amp * (lean * 0.5 + 0.5 * Math.sin(t * (3 + i * 0.7) + i * 1.9));
    // Each band swells and dies away across its height, so it reads as a ripple, not a tear.
    for (let j = 0; j < SHIMMER_STEPS.length; j++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(LEFT, (top + j * rows - oy) / scale, SPAN, rows / scale);
      ctx.clip();
      ctx.translate(off * (SHIMMER_STEPS[j] as number), 0);
      drawRange(ctx, w, s, l, u, sinceHit);
      ctx.restore();
    }
  }
}

function drawTrace(
  ctx: CanvasRenderingContext2D,
  w: World,
  s: ViewState,
  l: SceneLayout,
  u: number,
): void {
  const px = l.px;
  const sh = w.shot;
  let head = 1;
  let alpha = 0.55;
  if (s.landed) {
    const k = 1 - (w.time - s.landedAt) / SCENE.traceFade;
    if (k <= 0) return;
    alpha *= k;
  } else {
    head = sh.tof > 0 ? Math.min(1, Math.max(0, (w.time - s.firedAt) / sh.tof)) : 1;
  }
  const ex = l.plateX + s.impactX * px;
  const ey = l.plateY - s.impactY * px;
  const sy = CY + R + 4;
  // It comes in from the upwind side, and never straight up the vertical hair, which would hide it.
  const wind = sh.q?.wind ?? null;
  const lean = wind ? flagLean(wind.clock) : 0;
  const sx = CX + (lean > 0 ? -1 : 1) * (10 + 8 * Math.abs(lean));
  const apex = SCENE.traceApex * px;
  // Only the last stretch behind the bullet still hangs in the air.
  const tail = Math.max(0, head - 0.45);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = PAPER.hot;
  ctx.lineWidth = Math.max(0.03 * px, u);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= TRACE_STEPS; i++) {
    traceAt(tail + ((head - tail) * i) / TRACE_STEPS, sx, sy, ex, ey, apex);
    if (i === 0) ctx.moveTo(tracePt.x, tracePt.y);
    else ctx.lineTo(tracePt.x, tracePt.y);
  }
  ctx.stroke();
  if (!s.landed) {
    ctx.fillStyle = PAPER.hot;
    ctx.beginPath();
    ctx.arc(tracePt.x, tracePt.y, Math.max(0.035 * px, u), 0, TAU);
    ctx.fill();
  }
  ctx.lineCap = 'butt';
  ctx.globalAlpha = 1;
}

/** The dust of a miss, and in the feedback the line from the plate's centre to the impact. */
function drawMiss(
  ctx: CanvasRenderingContext2D,
  w: World,
  s: ViewState,
  l: SceneLayout,
  u: number,
): void {
  const px = l.px;
  const ix = l.plateX + s.impactX * px;
  const iy = l.plateY - s.impactY * px;
  const t = (w.time - s.landedAt) / SCENE.dustTime;
  // A shot that struck the animal throws no dust: its mark is on the animal.
  if (t >= 0 && t < 1 && !s.body) {
    // It can only be thrown up from something: the berm, or the sand out to the horizon.
    const dy = Math.max(iy, surfaceY(l, ix));
    const rad = (0.1 + 0.16 * t) * px;
    ctx.globalAlpha = t < 0.5 ? 0.9 : 0.9 * (1 - (t - 0.5) * 2);
    ctx.fillStyle = SAND.light;
    ctx.beginPath();
    ctx.arc(ix, dy - rad * 0.6 - t * 0.12 * px, rad, 0, TAU);
    ctx.moveTo(ix - rad * 0.2, dy - rad * 0.3);
    ctx.arc(ix - rad * 0.9, dy - rad * 0.3, rad * 0.7, 0, TAU);
    ctx.moveTo(ix + rad * 1.65, dy - rad * 0.35);
    ctx.arc(ix + rad * 0.9, dy - rad * 0.35, rad * 0.75, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (w.shot.phase !== 'feedback') return;
  // On and around an animal the miss is marked in the paper's white: nothing red is drawn there.
  ctx.strokeStyle = l.animal ? PAPER.hot : ALERT.base;
  ctx.lineWidth = Math.max(0.025 * px, u);
  ctx.beginPath();
  ctx.moveTo(l.plateX, l.plateY);
  ctx.lineTo(ix, iy);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ix, iy, Math.max(0.06 * px, 2 * u), 0, TAU);
  ctx.stroke();
}

/** How far the bracket stands off the plate, and half the length of its end ticks. */
function bracketGap(l: SceneLayout): number {
  return Math.max(0.14 * l.px, 3);
}

function drawBracket(ctx: CanvasRenderingContext2D, s: ViewState, l: SceneLayout, u: number): void {
  const gap = bracketGap(l);
  const tick = gap * 0.5;
  const hw = l.plateW / 2;
  const hh = l.plateH / 2;
  ctx.strokeStyle = s.bracketRight ? OKAY.base : ALERT.base;
  ctx.lineWidth = Math.max(0.025 * l.px, u);
  ctx.beginPath();
  if (s.bracket === 'h') {
    const x = l.plateX - hw - gap;
    ctx.moveTo(x, l.plateY - hh);
    ctx.lineTo(x, l.plateY + hh);
    ctx.moveTo(x - tick, l.plateY - hh);
    ctx.lineTo(x + tick, l.plateY - hh);
    ctx.moveTo(x - tick, l.plateY + hh);
    ctx.lineTo(x + tick, l.plateY + hh);
  } else {
    const y = l.plateY - hh - gap;
    ctx.moveTo(l.plateX - hw, y);
    ctx.lineTo(l.plateX + hw, y);
    ctx.moveTo(l.plateX - hw, y - tick);
    ctx.lineTo(l.plateX - hw, y + tick);
    ctx.moveTo(l.plateX + hw, y - tick);
    ctx.lineTo(l.plateX + hw, y + tick);
  }
  ctx.stroke();
}

/** A soft dark ring just inside the edge, in flat steps: outer edge, width, alpha. */
const VIGNETTE = [R + 1, 2, 0.34, R - 1, 3, 0.2, R - 4, 4, 0.09] as const;

function drawVignette(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = INK;
  for (let i = 0; i < VIGNETTE.length; i += 3) {
    const width = VIGNETTE[i + 1] as number;
    ctx.globalAlpha = VIGNETTE[i + 2] as number;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(CX, CY, (VIGNETTE[i] as number) - width / 2, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// --- Pixel art over the hole ---

/** Pulls a label's anchor inside the glass, `margin` px from the edge. */
const anchor = { x: 0, y: 0 };
function keepInside(x: number, y: number, margin: number): void {
  const dx = x - CX;
  const dy = y - CY;
  const d = Math.hypot(dx, dy);
  const max = R - margin;
  const k = d > max ? max / d : 1;
  anchor.x = CX + dx * k;
  anchor.y = CY + dy * k;
}

const SMALL_H = 6;
// Reused: `r.text` reads its options and keeps nothing.
const label: TextOpts = { font: 'small', color: ALERT.base, align: 'center' };
const READOUT_TEXT: TextOpts = {
  font: 'small',
  color: PAPER.light,
  align: 'center',
  shadow: false,
};

function drawLabels(w: World, r: Renderer, s: ViewState, l: SceneLayout): void {
  if (w.shot.phase !== 'feedback') return;
  if (s.landed && !s.hit) {
    keepInside(l.plateX + s.impactX * l.px, l.plateY - s.impactY * l.px, 16);
    const steep = Math.abs(anchor.y - l.plateY) > Math.abs(anchor.x - l.plateX);
    label.color = l.animal ? PAPER.hot : ALERT.base;
    if (steep) {
      // High or low: beside the impact, clear of the vertical hair.
      keepInside(anchor.x + 7, anchor.y - SMALL_H / 2, 34);
      label.align = 'left';
    } else {
      // Left or right: over the middle of as much of the line as is in view.
      keepInside((l.plateX + anchor.x) / 2, (l.plateY + anchor.y) / 2 - SMALL_H - 7, 18);
      label.align = 'center';
    }
    r.text(s.missText, anchor.x, anchor.y, label);
  } else if (s.bracket && l.hasPlate) {
    const gap = bracketGap(l) * 1.5 + 2;
    label.color = s.bracketRight ? OKAY.base : ALERT.base;
    if (s.bracket === 'h') {
      keepInside(l.plateX - l.plateW / 2 - gap - 2, l.plateY - SMALL_H / 2, 22);
      label.align = 'right';
      r.text(s.bracketText, anchor.x, anchor.y, label);
    } else {
      keepInside(l.plateX, l.plateY - l.plateH / 2 - gap - SMALL_H - 1, 14);
      label.align = 'center';
      r.text(s.bracketText, anchor.x, anchor.y, label);
    }
  }
}

/** With no hi-res layer (tests, a plain canvas): the same picture in a few flat pixels. */
function drawFallback(w: World, r: Renderer, s: ViewState, l: SceneLayout): void {
  r.circle(CX, CY, R, SKY.light);
  const horizon = Math.round(l.horizonY);
  for (let dy = Math.max(-R, horizon - CY); dy <= R; dy++) {
    const dx = Math.floor(Math.sqrt(R * R - dy * dy));
    r.rect(CX - dx, CY + dy, dx * 2 + 1, 1, SAND.base);
  }
  const q = w.shot.q;
  if (q) {
    const pw = Math.max(1, Math.round(l.plateW));
    const ph = Math.max(1, Math.round(l.plateH));
    const x = Math.round(l.plateX - pw / 2);
    const y = Math.round(l.plateY - ph / 2);
    // Kept to the glass: a plate dragged past the edge must not be drawn on the mat.
    if (Math.hypot(l.plateX - CX, l.plateY - CY) + Math.hypot(pw, ph) / 2 < R) {
      r.rect(x, y, pw, ph, s.landed && s.hit ? PLATE.hot : PLATE.light);
    }
  }
  r.rect(CX - R, CY, R * 2 + 1, 1, INK);
  r.rect(CX, CY - R, 1, R * 2 + 1, INK);
}

/** The `scope` layer, z 0: the mat, the view, the hole. */
export function drawScope(w: World, r: Renderer): void {
  const s = viewState(w);
  syncState(w, s);
  const sh = w.shot;
  const live = sh.phase === 'flight' || sh.phase === 'feedback';
  const l = layoutScene(sh, s.fired && live ? kickAt(w.time - s.firedAt) : 0, layout);

  drawMat(r);
  const ctx = hiBegin(r);
  if (!ctx) {
    drawFallback(w, r, s, l);
    drawLabels(w, r, s, l);
    return;
  }
  const u = 1 / hiScale(r);
  const sinceHit = live && s.landed && s.hit ? w.time - s.landedAt : -1;
  // The hole is made of whole pixels, so its middle is the middle of pixel (cx, cy): half
  // a pixel right of and below the point. The picture is centred on the hole, and moves
  // in whole pixels with it when the screen shakes.
  const oy = r.offsetY + r.shakeY;
  ctx.translate(0.5 + Math.round(r.shakeX) - r.shakeX, 0.5 + Math.round(oy) - oy);
  ctx.beginPath();
  ctx.arc(CX, CY, CLIP_R, 0, TAU);
  ctx.clip();
  drawRange(ctx, w, s, l, u, sinceHit);
  if (sh.zoom === 2) drawShimmer(ctx, r, w, s, l, u, sinceHit);
  if (live && s.fired) {
    drawTrace(ctx, w, s, l, u);
    if (s.landed && !s.hit) drawMiss(ctx, w, s, l, u);
  }
  if (sh.phase === 'feedback' && s.bracket && l.hasPlate) drawBracket(ctx, s, l, u);

  const scope = w.rifle.scope;
  reticle.pxPerUnit = reticleUnitScale(scope, sh.zoom, l.px);
  reticle.line = Math.max(0.03 * l.px * reticleScale(scope, sh.zoom), u);
  reticle.minPx = 0.75 * u;
  drawReticle(ctx, scope.pattern, reticle);
  drawVignette(ctx);
  hiEnd(r);

  punchCircle(r, CX, CY, R);
  drawLabels(w, r, s, l);
}

/** A ring of whole pixels from `inner` (not included) out to `outer`, matching `punchCircle`. */
function ring(r: Renderer, outer: number, inner: number, color: string): void {
  const ctx = r.ctx;
  const x = Math.round(CX + r.shakeX);
  const y = Math.round(CY + r.offsetY + r.shakeY);
  ctx.fillStyle = color;
  for (let dy = -outer; dy <= outer; dy++) {
    const dxo = Math.floor(Math.sqrt(outer * outer - dy * dy));
    if (dy < -inner || dy > inner) {
      ctx.fillRect(x - dxo, y + dy, dxo * 2 + 1, 1);
      continue;
    }
    const dxi = Math.floor(Math.sqrt(inner * inner - dy * dy));
    if (dxo === dxi) continue;
    ctx.fillRect(x - dxo, y + dy, dxo - dxi, 1);
    ctx.fillRect(x + dxi + 1, y + dy, dxo - dxi, 1);
  }
}

/** Where the readouts sit: on the bezel, low on each side. */
export const READOUT = { y: CY + 74, h: 9, lowX: CX - 61, elevX: CX + 61, pad: 3 } as const;

function plaque(r: Renderer, cx: number, w: number, text: string): void {
  const x = Math.round(cx - w / 2);
  r.rect(x - 1, READOUT.y - 1, w + 2, READOUT.h + 2, DUSK.outline);
  r.rect(x, READOUT.y, w, READOUT.h, DUSK.base);
  r.rect(x, READOUT.y + READOUT.h - 1, w, 1, DUSK.dark);
  r.text(text, Math.round(cx), READOUT.y + 2, READOUT_TEXT);
}

/** The `bezel` layer, z 10: the 3 px ring, the power and the turret's elevation. */
export function drawBezel(w: World, r: Renderer): void {
  const s = viewState(w);
  ring(r, R + BEZEL, R, DUSK.outline);
  ring(r, R + BEZEL - 1, R + 1, DUSK.base);
  plaque(r, READOUT.lowX, 23, w.shot.zoom === 2 ? 'HIGH' : 'LOW');
  // `D 1.75` is wider than a come-up: the plaque grows to hold it.
  plaque(r, READOUT.elevX, Math.max(23, s.dialedW), s.dialedText);
}
