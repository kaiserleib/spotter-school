// The menu backdrop: the range at first light. Sky bands, two lines of hills, the berm
// and a little set dressing, with dust drifting across. Presentation only: its rng is
// its own and is drawn from once, at load.
import { createRng } from '../engine/rng';
import { DUSK, GOLD, mix, RUST, SAGE, SAND, SKY } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { getCompiled } from '../gfx/spriteCache';

/** Height of the scenery strip that sits on the bottom edge of the buffer. */
export const RANGE_H = 88;
const BERM_H = 24;
const HILLS_H = 40;
/** The far hills stand on this line; below it is ground. */
const HORIZON = 48;

/**
 * Where each layer's top edge goes in a buffer `h` tall. The scenery hangs off the bottom
 * edge, so a taller buffer only gets more sky.
 */
export function backdropLayout(h: number): {
  far: number;
  near: number;
  berm: number;
  horizon: number;
} {
  return {
    far: h - RANGE_H,
    near: h - BERM_H - HILLS_H,
    berm: h - BERM_H,
    horizon: h - HORIZON,
  };
}

// Sky bands as [height above the horizon where the band starts, colour], top band first.
// Most of the sky stays under the 35% value limit for menu backgrounds; the light bands
// are a strip along the horizon, mostly behind the hills.
const SKY_BANDS: readonly (readonly [number, string])[] = [
  [Infinity, SKY.outline],
  [160, mix(SKY.outline, SKY.dark, 0.35)],
  [104, mix(SKY.outline, SKY.dark, 0.7)],
  [64, SKY.dark],
  [38, mix(SKY.dark, RUST.light, 0.45)],
  [14, mix(RUST.light, GOLD.light, 0.5)],
];
const GROUND = SAGE.dark;

const STARS = 18;
const starX = new Uint8Array(STARS);
const starY = new Uint8Array(STARS);

const MOTES = 16;
/** Dust lives in the air over the range: this far up from the bottom edge. */
const MOTE_BAND = 130;
const moteX = new Float32Array(MOTES);
const moteY = new Float32Array(MOTES);
const moteSpeed = new Float32Array(MOTES);
const motePhase = new Float32Array(MOTES);
const MOTE_COLORS: readonly string[] = [SAND.dark, SAND.base, SAND.light];
const W = 240;

{
  const rng = createRng('menu-dust');
  for (let i = 0; i < STARS; i++) {
    starX[i] = rng.int(2, W - 3);
    starY[i] = rng.int(3, 150);
  }
  for (let i = 0; i < MOTES; i++) {
    moteX[i] = rng.range(0, W);
    moteY[i] = rng.range(4, MOTE_BAND);
    moteSpeed[i] = rng.range(3, 9);
    motePhase[i] = rng.range(0, Math.PI * 2);
  }
}

/** Where mote `i` is at time `t` (seconds), in whole buffer px. Wraps across the width. */
export function moteAt(i: number, t: number, h: number, out: { x: number; y: number }): void {
  const n = ((i % MOTES) + MOTES) % MOTES;
  const speed = moteSpeed[n] as number;
  const x = ((moteX[n] as number) + t * speed) % W;
  out.x = Math.floor(x < 0 ? x + W : x);
  // A slow bob, slower for the slow (far) motes.
  const bob = Math.sin(t * speed * 0.12 + (motePhase[n] as number)) * 3;
  out.y = Math.round(h - (moteY[n] as number) + bob);
}

export const MOTE_COUNT = MOTES;

/** Draws sprite `id` with its top-left at (x, y) whatever its anchor; nothing if it isn't defined. */
function layer(r: Renderer, id: string, x: number, y: number): void {
  const c = getCompiled(id);
  if (c) r.sprite(id, x + c.ox, y + c.oy);
}

/** The same, standing on `bottom` with its left edge at `x`. */
function stand(r: Renderer, id: string, x: number, bottom: number): void {
  const c = getCompiled(id);
  if (c) r.sprite(id, x + c.ox, bottom - c.h + c.oy);
}

const mote = { x: 0, y: 0 };

/**
 * Menu backdrop: the dawn range. `t` in seconds. `dim` darkens it 40%, for screens that
 * lay panels over it. Draws in buffer coordinates over the whole buffer.
 */
export function drawBackdrop(r: Renderer, t: number, dim = false): void {
  const w = r.width;
  const h = r.height;
  const l = backdropLayout(h);

  let top = 0;
  for (let i = 0; i < SKY_BANDS.length && top < l.horizon; i++) {
    const next = SKY_BANDS[i + 1];
    const end = next ? Math.max(top, l.horizon - next[0]) : l.horizon;
    if (end > top) r.rect(0, top, w, end - top, (SKY_BANDS[i] as (typeof SKY_BANDS)[number])[1]);
    top = end;
  }
  // The last stars, only in the dark at the top.
  const starLimit = l.horizon - 160;
  for (let i = 0; i < STARS; i++) {
    const y = starY[i] as number;
    if (y < starLimit) r.rect(starX[i] as number, y, 1, 1, i % 3 === 0 ? SKY.base : SKY.dark);
  }
  // Ground behind the layers, so a sprite's gaps (or a missing sprite) show earth, not sky.
  r.rect(0, l.horizon, w, h - l.horizon, GROUND);

  layer(r, 'range_hills_far', 0, l.far);
  layer(r, 'range_hills_near', 0, l.near);
  stand(r, 'range_stand', 150, l.berm + 3);
  stand(r, 'range_stand', 198, l.berm - 3);
  layer(r, 'range_berm', 0, l.berm);
  stand(r, 'range_cactus', 16, h - 12);
  stand(r, 'range_cactus', 212, h - 5);
  stand(r, 'range_rock', 62, h - 3);
  stand(r, 'range_rock', 118, h - 9);

  for (let i = 0; i < MOTES; i++) {
    moteAt(i, t, h, mote);
    r.rect(mote.x, mote.y, 1, 1, MOTE_COLORS[i % MOTE_COLORS.length] as string);
  }

  if (dim) {
    const ctx = r.ctx;
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = DUSK.outline;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
}
