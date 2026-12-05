import { drawText, getFont, measure } from '../gfx/font';
import {
  CYAN,
  DUSK,
  GOLD as GOLD_RAMP,
  INK,
  PAPER,
  PINK,
  RUST,
  UI,
  VIOLET,
  type ColorRamp,
} from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import { getCompiled } from '../gfx/spriteCache';
import { drawCursor, drawWindow } from '../gfx/ui';
import type { MenuItem } from './menu';

export { drawBackdrop } from './backdrop';

export const TEXT = UI.text;
export const DIM = UI.textDim;
export const GOLD = UI.textGold;
export const ITEM = PAPER.light;

// The scaffold's scenes still pass neon ramps and colours. Until the menus ticket (T21)
// rewrites them, read those as this theme's defaults. T21: delete both once nothing passes them.
const SCAFFOLD_ACCENTS: readonly ColorRamp[] = [CYAN, PINK, VIOLET];
const SCAFFOLD_TEXT: Readonly<Record<string, string>> = { [PINK.light]: RUST.hot };

/** Darkens everything drawn so far (overlays over a frozen scene). */
export function dim(r: Renderer, alpha = 0.6): void {
  const ctx = r.ctx;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = DUSK.outline;
  ctx.fillRect(0, 0, r.width, r.height);
  ctx.globalAlpha = 1;
}

/**
 * Menu window: a dusk panel with a dark-gold border and pixel-cut corners.
 * (x, y, w, h) is the outer box. `accent` borders it in another ramp's base instead.
 */
export function drawPanel(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  accent?: ColorRamp,
): void {
  const plain = !accent || accent === GOLD_RAMP || SCAFFOLD_ACCENTS.includes(accent);
  drawWindow(r, x, y, w, h, plain ? UI.border : accent.base);
}

/** The focus frame for an item with no plate of its own: a gold border on dusk. */
export function drawSelectBar(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
): void {
  // A slow breath between two golds, stepped so it stays on the palette.
  const edge = Math.floor(t * 2.5) % 2 === 0 ? UI.select : GOLD_RAMP.hot;
  r.rect(x + 1, y, w - 2, h, edge);
  r.rect(x, y + 1, w, h - 2, edge);
  r.rect(x + 1, y + 1, w - 2, h - 2, DUSK.base);
  r.rect(x + 1, y + 1, w - 2, 1, DUSK.light);
  r.rect(x + 1, y + h - 2, w - 2, 1, DUSK.dark);
}

/** `rust` is a button, `dusk` a quiet row on a panel, `gold` the one call to action. */
export type ButtonTone = 'rust' | 'dusk' | 'gold';

// Each face as four steps, dark to light: [under, shade, face, highlight]. Pressed, the
// whole face moves down one step.
const TONE_STEPS: Readonly<Record<ButtonTone, readonly [string, string, string, string]>> = {
  rust: [DUSK.outline, RUST.outline, RUST.dark, RUST.base],
  dusk: [DUSK.outline, DUSK.dark, DUSK.base, DUSK.light],
  gold: [GOLD_RAMP.outline, GOLD_RAMP.dark, GOLD_RAMP.base, GOLD_RAMP.light],
};

export interface ButtonOpts {
  focused: boolean;
  pressed?: boolean;
  /** Seconds, for the cursor's blink. */
  t: number;
  color?: string;
  /** 50% dimmed, and no cursor even when focused. */
  disabled?: boolean;
  /** Disabled, with `icon_lock` at the right edge. */
  locked?: boolean;
  /** The face. Default `rust`; `dusk` for the row helpers and anything with a `value`. */
  tone?: ButtonTone;
  /** Where the label sits when there is no value. Default `center`. */
  align?: 'left' | 'center';
  /** Drawn right-aligned inside the button (settings rows). */
  value?: string;
  valueColor?: string;
  /** No plate behind an unfocused item (lists drawn straight on a backdrop). */
  bare?: boolean;
}

/** Vertical position of ui-font text centred in a box `h` tall. */
export function textY(y: number, h: number): number {
  return y + Math.floor((h - 8) / 2);
}

/** Inner margin between a row's edge and its label, value, pips or switch. */
export const ROW_PAD = 8;

function drawPlate(
  r: Renderer,
  it: MenuItem,
  tone: ButtonTone,
  focused: boolean,
  down: 0 | 1,
): void {
  const s = TONE_STEPS[tone];
  const edge = focused ? UI.select : DUSK.outline;
  r.rect(it.x + 1, it.y, it.w - 2, it.h, edge);
  r.rect(it.x, it.y + 1, it.w, it.h - 2, edge);
  // A dark ring inside the gold one, so the focus border reads on the gold face too.
  const inset = focused ? 2 : 1;
  const x = it.x + inset;
  const y = it.y + inset;
  const w = it.w - inset * 2;
  const h = it.h - inset * 2;
  if (focused) r.rect(x - 1, y - 1, w + 2, h + 2, DUSK.outline);
  r.rect(x, y, w, h, s[2 - down] as string);
  r.rect(x, y, w, 1, s[3 - down] as string);
  r.rect(x, y + h - 2, w, 2, s[1 - down] as string);
}

// Reused for every label so drawing a menu doesn't allocate option objects.
const labelOpts: TextOpts = {};

function label(
  r: Renderer,
  str: string,
  x: number,
  y: number,
  align: TextOpts['align'],
  color: string,
  shadow: boolean,
): void {
  labelOpts.align = align;
  labelOpts.color = color;
  labelOpts.shadow = shadow;
  r.text(str, x, y, labelOpts);
}

/** Top-left of `icon_lock` (7×9) inside a locked item: its right edge, vertically centred. */
export function lockPos(it: MenuItem): { x: number; y: number } {
  return { x: it.x + it.w - ROW_PAD - 7, y: it.y + Math.floor((it.h - 9) / 2) };
}

/** Draws sprite `id` with its top-left at (x, y) whatever its anchor; nothing if it isn't defined. */
function spriteAt(r: Renderer, id: string, x: number, y: number): void {
  const c = getCompiled(id);
  if (c) r.sprite(id, x + c.ox, y + c.oy);
}

/**
 * A menu item: a rust plate (or a `tone`) with its label and optional value. Focused: a
 * gold border and the cursor at its left edge. Pressed: the face darkens a step and the
 * label drops 1 px. Disabled or locked: dimmed 50%.
 */
export function drawButton(r: Renderer, it: MenuItem, text: string, o: ButtonOpts): void {
  // An item that shows a value is a settings row, not a button.
  const tone = o.tone ?? (o.value !== undefined ? 'dusk' : 'rust');
  const off = !!(o.disabled || o.locked);
  const down = o.pressed && !off ? 1 : 0;
  if (off) r.ctx.globalAlpha = 0.5;
  if (!o.bare) drawPlate(r, it, tone, o.focused && !off, down);
  else if (o.focused && !off) drawSelectBar(r, it.x, it.y, it.w, it.h, o.t);
  // The gold face is too light for paper text: ink, with no shadow under it.
  const ink = !o.bare && tone === 'gold' && down === 0;
  const given = o.color === undefined ? undefined : (SCAFFOLD_TEXT[o.color] ?? o.color);
  const color = given ?? (ink ? INK : o.focused && !off ? PAPER.hot : ITEM);
  const ty = textY(it.y, it.h) + down;
  if (o.value !== undefined) {
    label(r, text, it.x + ROW_PAD, ty, 'left', color, !ink);
    const vc = o.valueColor ?? (ink || given !== undefined ? color : GOLD);
    label(r, o.value, it.x + it.w - ROW_PAD, ty, 'right', vc, !ink);
  } else if (o.align === 'left') {
    label(r, text, it.x + ROW_PAD, ty, 'left', color, !ink);
  } else {
    label(r, text, it.x + it.w / 2, ty, 'center', color, !ink);
  }
  if (o.locked) {
    const p = lockPos(it);
    spriteAt(r, 'icon_lock', p.x, p.y);
  }
  if (off) r.ctx.globalAlpha = 1;
  else if (o.focused) drawCursor(r, it.x, it.y + Math.floor(it.h / 2), o.t);
}

// One scratch for the row helpers, which only change a field or two of the caller's options.
const rowOpts: ButtonOpts = { focused: false, t: 0 };

function asRow(o: ButtonOpts, value: string | undefined): ButtonOpts {
  rowOpts.focused = o.focused;
  rowOpts.pressed = o.pressed;
  rowOpts.t = o.t;
  rowOpts.color = o.color;
  rowOpts.disabled = o.disabled;
  rowOpts.locked = o.locked;
  rowOpts.tone = o.tone ?? 'dusk';
  rowOpts.align = o.align ?? 'left';
  rowOpts.value = value;
  rowOpts.valueColor = o.valueColor;
  rowOpts.bare = o.bare;
  return rowOpts;
}

/** A row in a list: a dusk plate with its label at the left (and `o.value`, if any, at the right). */
export function drawListRow(r: Renderer, it: MenuItem, text: string, o: ButtonOpts): void {
  drawButton(r, it, text, asRow(o, o.value));
}

/** A setting and what it is set to: label left, value right in gold. */
export function drawValueRow(
  r: Renderer,
  it: MenuItem,
  text: string,
  value: string,
  o: ButtonOpts,
): void {
  drawButton(r, it, text, asRow(o, value));
}

export const TOGGLE_W = 18;
export const TOGGLE_H = 9;

/** Where a toggle row's switch sits: the right end of the item, vertically centred. */
export function toggleRect(it: MenuItem): { x: number; y: number; w: number; h: number } {
  return {
    x: it.x + it.w - ROW_PAD - TOGGLE_W,
    y: it.y + Math.floor((it.h - TOGGLE_H) / 2),
    w: TOGGLE_W,
    h: TOGGLE_H,
  };
}

/** An on/off setting: label left, a switch right (gold and to the right when on). */
export function drawToggleRow(
  r: Renderer,
  it: MenuItem,
  text: string,
  on: boolean,
  o: ButtonOpts,
): void {
  drawButton(r, it, text, asRow(o, ''));
  const off = !!(o.disabled || o.locked);
  const s = toggleRect(it);
  const y = s.y + (o.pressed && !off ? 1 : 0);
  if (off) r.ctx.globalAlpha = 0.5;
  r.rect(s.x + 1, y, s.w - 2, s.h, DUSK.outline);
  r.rect(s.x, y + 1, s.w, s.h - 2, DUSK.outline);
  r.rect(s.x + 1, y + 1, s.w - 2, s.h - 2, on ? GOLD_RAMP.dark : DUSK.dark);
  const kx = on ? s.x + s.w - 9 : s.x + 1;
  const knob = on ? GOLD_RAMP : PAPER;
  r.rect(kx, y + 1, 8, s.h - 2, on ? knob.base : knob.dark);
  r.rect(kx, y + 1, 8, 1, on ? knob.hot : knob.base);
  r.rect(kx, y + s.h - 2, 8, 1, on ? knob.dark : knob.outline);
  if (off) r.ctx.globalAlpha = 1;
}

/** Where a slider row's pips sit: the right part of the item. */
export function pipRect(it: MenuItem, total: number): { x: number; w: number; pw: number } {
  const pw = 9;
  const w = total * pw + (total - 1) * 2;
  return { x: it.x + it.w - ROW_PAD - w, w, pw };
}

/** A settings row whose value is `lit` of `total` pips: gold studs in dark sockets. */
export function drawPipRow(
  r: Renderer,
  it: MenuItem,
  text: string,
  lit: number,
  total: number,
  o: ButtonOpts,
): void {
  drawButton(r, it, text, asRow(o, ''));
  const off = !!(o.disabled || o.locked);
  const s = pipRect(it, total);
  const y = it.y + (o.pressed && !off ? 1 : 0) + Math.floor(it.h / 2) - 4;
  if (off) r.ctx.globalAlpha = 0.5;
  for (let i = 0; i < total; i++) {
    const x = s.x + i * (s.pw + 2);
    r.rect(x, y, s.pw, 8, DUSK.outline);
    if (i >= lit) continue;
    r.rect(x + 1, y + 1, s.pw - 2, 6, o.focused ? GOLD_RAMP.light : GOLD_RAMP.base);
    r.rect(x + 1, y + 1, s.pw - 2, 1, GOLD_RAMP.hot);
    r.rect(x + 1, y + 6, s.pw - 2, 1, GOLD_RAMP.dark);
  }
  if (off) r.ctx.globalAlpha = 1;
}

/** Draws a sprite frame scaled by an integer, centred on its anchor. */
export function drawSpriteScaled(
  r: Renderer,
  id: string,
  x: number,
  y: number,
  scale: number,
  frame = 0,
): void {
  const c = getCompiled(id);
  if (!c) return;
  const f = ((Math.floor(frame) % c.frames) + c.frames) % c.frames;
  const dx = Math.round(x + r.shakeX) - c.ox * scale;
  const dy = Math.round(y + r.offsetY + r.shakeY) - c.oy * scale;
  r.ctx.drawImage(c.sheet, f * c.w, 0, c.w, c.h, dx, dy, c.w * scale, c.h * scale);
}

const bigCache = new Map<string, HTMLCanvasElement>();

/** A ramp as four top-to-bottom bands, lit from above. */
export function rampBands(a: ColorRamp): readonly string[] {
  return [a.hot, a.light, a.base, a.dark];
}

/** Top-to-bottom color bands for headings. */
export const BANDS_GOLD: readonly string[] = rampBands(GOLD_RAMP);
export const BANDS_PAPER: readonly string[] = rampBands(PAPER);
export const BANDS_RUST: readonly string[] = rampBands(RUST);
/** The scaffold's names, kept for its scenes: paper and rust. */
export const BANDS_CYAN = BANDS_PAPER;
export const BANDS_PINK = BANDS_RUST;

/** `str` scaled up with banded colors and a 1 px outline, cached. 1 px larger than the text all round. */
export function bigTextCanvas(
  str: string,
  scale: number,
  bands: readonly string[],
  outline: string = DUSK.outline,
): HTMLCanvasElement {
  const key = `${str}|${scale}|${outline}|${bands.join()}`;
  let c = bigCache.get(key);
  if (c) return c;
  const f = getFont('ui');
  const w = Math.max(1, measure(str) * scale);
  const h = f.cellH * scale;
  const face = document.createElement('canvas');
  face.width = w;
  face.height = h;
  const fctx = face.getContext('2d');
  c = document.createElement('canvas');
  c.width = w + 2;
  c.height = h + 2;
  const ctx = c.getContext('2d');
  if (!fctx || !ctx) return c;
  fctx.imageSmoothingEnabled = false;
  ctx.imageSmoothingEnabled = false;
  for (let oy = 0; oy <= 2; oy++) {
    for (let ox = 0; ox <= 2; ox++) {
      if (ox === 1 && oy === 1) continue;
      drawText(ctx, str, ox, oy, { scale, shadow: false, color: outline });
    }
  }
  drawText(fctx, str, 0, 0, { scale, shadow: false, color: '#ffffff' });
  // source-atop, not source-in: the latter erases everything outside each band's rect.
  fctx.globalCompositeOperation = 'source-atop';
  // Caps sit in rows 1..6 of the 8 px cell; band across those.
  const top = scale;
  const capH = 6 * scale;
  for (let i = 0; i < bands.length; i++) {
    const y0 = i === 0 ? 0 : top + Math.floor((i * capH) / bands.length);
    const y1 = i === bands.length - 1 ? h : top + Math.floor(((i + 1) * capH) / bands.length);
    fctx.fillStyle = bands[i] as string;
    fctx.fillRect(0, y0, w, y1 - y0);
  }
  ctx.drawImage(face, 1, 1);
  if (bigCache.size > 64) bigCache.clear();
  bigCache.set(key, c);
  return c;
}

/** Scaled-up heading with a banded vertical gradient and a 1 px outline, centred on `cx`. */
export function drawBigText(
  r: Renderer,
  str: string,
  cx: number,
  y: number,
  scale: number,
  bands: readonly string[],
  outline: string = DUSK.outline,
): void {
  const c = bigTextCanvas(str, scale, bands, outline);
  r.ctx.drawImage(c, Math.round(cx - c.width / 2), Math.round(y + r.offsetY) - 1);
}

export function bigTextWidth(str: string, scale: number): number {
  return measure(str) * scale + 2;
}
