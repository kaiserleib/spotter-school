import type { Renderer } from '../gfx/renderer';

/** Full deflection distance and deadzone, CSS px. */
export const STICK_RADIUS_CSS = 40;
export const STICK_DEADZONE_CSS = 6;
/**
 * The stick base never spawns closer than this to the left/right screen edge, so a
 * touch there still has room to steer outward and keeps clear of Android's back gesture.
 */
export const STICK_EDGE_INSET_CSS = 16;
/** A touch is a tap (the `action` edge) if it lifts this soon and never strays this far. */
export const TAP_MAX_MS = 200;
export const TAP_SLOP_CSS = 6;

/** Floating stick, in playfield coords (logical buffer minus `playfieldOffsetY`). */
export interface StickState {
  active: boolean;
  pointerId: number;
  baseX: number;
  baseY: number;
  knobX: number;
  knobY: number;
  /** Deflection vector, length 0..1 after the deadzone. */
  x: number;
  y: number;
  /** Where and when the finger landed, and how far it has strayed since (tap detection). */
  downX: number;
  downY: number;
  downTime: number;
  travel: number;
}

export function createStick(): StickState {
  return {
    active: false,
    pointerId: -1,
    baseX: 0,
    baseY: 0,
    knobX: 0,
    knobY: 0,
    x: 0,
    y: 0,
    downX: 0,
    downY: 0,
    downTime: 0,
    travel: 0,
  };
}

export function stickDown(s: StickState, pointerId: number, x: number, y: number, time = 0): void {
  s.active = true;
  s.pointerId = pointerId;
  s.baseX = s.knobX = s.downX = x;
  s.baseY = s.knobY = s.downY = y;
  s.x = s.y = 0;
  s.downTime = time;
  s.travel = 0;
}

/**
 * Finger moved to (x, y). Past the rim the base is towed so the knob stays on
 * it, which is what makes reversing direction instant. The deadzone is rescaled
 * out so deflection ramps smoothly from 0 at its edge.
 */
export function stickMove(
  s: StickState,
  x: number,
  y: number,
  radius: number,
  deadzone: number,
): void {
  const tx = x - s.downX;
  const ty = y - s.downY;
  s.travel = Math.max(s.travel, Math.sqrt(tx * tx + ty * ty));
  let dx = x - s.baseX;
  let dy = y - s.baseY;
  let len = Math.sqrt(dx * dx + dy * dy);
  if (len > radius) {
    const k = radius / len;
    dx *= k;
    dy *= k;
    s.baseX = x - dx;
    s.baseY = y - dy;
    len = radius;
  }
  s.knobX = x;
  s.knobY = y;
  if (len <= deadzone || radius <= deadzone) {
    s.x = s.y = 0;
    return;
  }
  const mag = (len - deadzone) / (radius - deadzone) / len;
  s.x = dx * mag;
  s.y = dy * mag;
}

/** Lifts the finger. Returns true when the whole touch was a tap. */
export function stickRelease(s: StickState, time = Infinity, slop = 0): boolean {
  const tap = s.active && time - s.downTime <= TAP_MAX_MS && s.travel <= slop;
  stickCancel(s);
  return tap;
}

export function stickCancel(s: StickState): void {
  s.active = false;
  s.pointerId = -1;
  s.x = s.y = 0;
}

// docs/art-direction.md palette.
const RING_DARK = '#181038';
const RING_LIGHT = '#90f0f8';
const KNOB_DARK = '#281060';
const KNOB_LIGHT = '#f0f0f8';
const KNOB_R = 5;

/** Pixel rings via `r.circle` (midpoint, no anti-aliasing): a dark outline under a light ring. */
export function drawStick(r: Renderer, s: StickState, radius: number, opacity: number): void {
  if (!s.active || opacity <= 0) return;
  const ctx = r.ctx;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * opacity;
  const R = Math.max(KNOB_R + 2, Math.round(radius));
  r.circle(s.baseX, s.baseY, R + 1, RING_DARK, false);
  r.circle(s.baseX, s.baseY, R, RING_LIGHT, false);
  r.circle(s.knobX, s.knobY, KNOB_R + 1, KNOB_DARK, true);
  r.circle(s.knobX, s.knobY, KNOB_R, KNOB_LIGHT, true);
  ctx.globalAlpha = prev;
}
