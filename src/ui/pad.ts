import { measure } from '../gfx/font';
import { DUSK, INK, PAPER, RUST } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import { hasSprite } from '../gfx/sprite';
import type { Cmd } from '../sim/types';

// The number pad as a widget (docs/design.md → "The screen"): layout, typing rules,
// hit-testing and drawing. Which keys are live, and what a tap does, is the caller's.

/** `nudge`: a turret's one-click keys, which carry `left` and `right` and are never the side key. */
export type PadKeyKind = 'digit' | 'named' | 'enter' | 'option' | 'nudge';

export interface PadKey {
  cmd: Cmd;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  /** Glyph drawn instead of the label when the sprite exists. */
  sprite?: string;
  kind: PadKeyKind;
}

export type PadMode = { type: 'number' } | { type: 'options'; labels: readonly string[] };

export const PAD_TOP = 278;
export const PAD_KEY_W = 58;
export const PAD_KEY_H = 29;
export const PAD_GAP = 2;
export const PAD_X = 1;
export const PAD_OPTION_W = PAD_KEY_W * 3 + PAD_GAP * 2;
export const PAD_MAX_OPTIONS = 4;

/**
 * The key that flips the wind side. `Cmd` has `left` and `right` and no toggle, so the key
 * carries `left`; the caller sends whichever side is not the one picked.
 */
export const PAD_SIDE_CMD: Cmd = 'left';

const OPT_CMDS: readonly Cmd[] = ['opt0', 'opt1', 'opt2', 'opt3'];

function key(
  col: number,
  row: number,
  top: number,
  cmd: Cmd,
  label: string,
  kind: PadKeyKind,
  sprite?: string,
): PadKey {
  const k: PadKey = {
    cmd,
    x: PAD_X + col * (PAD_KEY_W + PAD_GAP),
    y: top + row * (PAD_KEY_H + PAD_GAP),
    w: PAD_KEY_W,
    h: PAD_KEY_H,
    label,
    kind,
  };
  if (sprite) k.sprite = sprite;
  return k;
}

const digit = (col: number, row: number, top: number, n: number): PadKey =>
  key(col, row, top, `d${n}` as Cmd, String(n), 'digit');

/** The pad's keys in playfield coordinates. Build it when the mode changes, not per frame. */
export function padLayout(mode: PadMode, top = PAD_TOP): PadKey[] {
  const card = key(3, 1, top, 'card', 'CARD', 'named', 'key_card');
  const zoom = key(3, 2, top, 'zoom', 'ZOOM', 'named', 'key_zoom');
  if (mode.type === 'options') {
    const keys: PadKey[] = [];
    const n = Math.min(mode.labels.length, PAD_MAX_OPTIONS);
    for (let i = 0; i < n; i++) {
      const k = key(0, i, top, OPT_CMDS[i] as Cmd, mode.labels[i] as string, 'option');
      k.w = PAD_OPTION_W;
      keys.push(k);
    }
    keys.push(card, zoom);
    return keys;
  }
  return [
    digit(0, 0, top, 7),
    digit(1, 0, top, 8),
    digit(2, 0, top, 9),
    key(3, 0, top, 'back', 'BACK', 'named', 'key_back'),
    digit(0, 1, top, 4),
    digit(1, 1, top, 5),
    digit(2, 1, top, 6),
    card,
    digit(0, 2, top, 1),
    digit(1, 2, top, 2),
    digit(2, 2, top, 3),
    zoom,
    key(0, 3, top, PAD_SIDE_CMD, 'L/R', 'named'),
    digit(1, 3, top, 0),
    key(2, 3, top, 'dot', '.', 'digit'),
    key(3, 3, top, 'enter', 'ENTER', 'enter', 'key_enter'),
  ];
}

export interface EntryOpts {
  /** Digits allowed after the point; 0 means whole numbers only. */
  decimals: number;
  /** Most characters, the point included. Default 5. */
  maxLen?: number;
}

/** The typing rules: what `text` becomes after `cmd`. Anything that is not allowed changes nothing. */
export function editEntry(text: string, cmd: Cmd, opts: EntryOpts): string {
  const maxLen = opts.maxLen ?? 5;
  if (cmd === 'back') return text.slice(0, -1);
  const point = text.indexOf('.');
  if (cmd === 'dot') {
    if (opts.decimals <= 0 || point >= 0) return text;
    const next = text === '' ? '0.' : `${text}.`;
    return next.length > maxLen ? text : next;
  }
  if (cmd.length !== 2 || cmd.charCodeAt(0) !== 100) return text;
  const d = cmd.charAt(1);
  if (d < '0' || d > '9') return text;
  // A lone zero is replaced rather than led: `0` then `5` is `5`, and `0` then `0` stays `0`.
  if (text === '0') return d;
  if (point >= 0 && text.length - point - 1 >= opts.decimals) return text;
  if (text.length >= maxLen) return text;
  return text + d;
}

/** The key under a point. Each key also owns half of the gap around it, so there are no dead strips. */
export function padKeyAt(keys: readonly PadKey[], x: number, y: number): PadKey | null {
  const g = PAD_GAP / 2;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i] as PadKey;
    if (x >= k.x - g && x < k.x + k.w + g && y >= k.y - g && y < k.y + k.h + g) return k;
  }
  return null;
}

export interface PadState {
  pressed: Cmd | null;
  disabled: ReadonlySet<Cmd>;
  /** What the L/R key shows: `L` (-1), `R` (1), or a dimmed `L/R` (0). */
  side: -1 | 0 | 1;
  /** The side key is an elevation's direction: it shows `D` (-1) or `U` (1). */
  vertical?: boolean;
  /** `NEXT` has no glyph: it is drawn as the word. */
  enterLabel: 'ENTER' | 'SEND' | 'NEXT';
}

const DISABLED_ALPHA = 0.4;
const FONT_H = 8;

// Shared option objects, so drawing allocates nothing.
const INK_UI: TextOpts = { color: INK, align: 'center', shadow: false };
const INK_SMALL: TextOpts = { color: INK, align: 'center', shadow: false, font: 'small' };
const HOT_UI: TextOpts = { color: PAPER.hot, align: 'center', shadow: false };
const ENTRY_LABEL: TextOpts = { color: PAPER.dark };
const ENTRY_VALUE: TextOpts = { color: PAPER.hot };
const ENTRY_SUFFIX: TextOpts = { color: PAPER.dark, align: 'right' };

const isSideKey = (k: PadKey): boolean => k.cmd === PAD_SIDE_CMD && k.kind !== 'nudge';

function keyLabel(k: PadKey, s: PadState): string {
  if (k.kind === 'enter') return s.enterLabel;
  if (isSideKey(k)) {
    if (s.vertical && s.side !== 0) return s.side < 0 ? 'D' : 'U';
    return s.side < 0 ? 'L' : s.side > 0 ? 'R' : 'L/R';
  }
  return k.label;
}

function keySprite(k: PadKey, s: PadState): string | undefined {
  if (k.kind === 'enter') {
    if (s.enterLabel === 'NEXT') return undefined;
    return s.enterLabel === 'SEND' ? 'key_send' : 'key_enter';
  }
  return k.sprite;
}

function drawKey(r: Renderer, k: PadKey, s: PadState): void {
  const enter = k.kind === 'enter';
  const dimmed = s.disabled.has(k.cmd) || (isSideKey(k) && s.side === 0);
  const p = s.pressed === k.cmd && !dimmed ? 1 : 0;
  const ctx = r.ctx;
  if (dimmed) ctx.globalAlpha = DISABLED_ALPHA;
  // Pressed, the face sinks 1 px into its 2 px edge: the key's footprint does not move.
  const faceH = k.h - 2;
  r.rect(k.x, k.y + p, k.w, faceH, enter ? RUST.base : PAPER.base);
  r.rect(k.x, k.y + p + faceH, k.w, 2 - p, enter ? RUST.dark : PAPER.dark);
  const cy = k.y + p + faceH / 2;
  const sprite = keySprite(k, s);
  if (sprite && hasSprite(sprite)) {
    r.sprite(sprite, k.x + k.w / 2, cy);
  } else {
    const label = keyLabel(k, s);
    const ty = Math.floor(cy - FONT_H / 2);
    // A long option drops to the small font rather than spilling off its key.
    const small = k.kind === 'option' && measure(label) > k.w - 6;
    r.text(label, k.x + k.w / 2, small ? ty + 1 : ty, enter ? HOT_UI : small ? INK_SMALL : INK_UI);
  }
  if (dimmed) ctx.globalAlpha = 1;
}

export function drawPad(r: Renderer, keys: readonly PadKey[], state: PadState): void {
  for (let i = 0; i < keys.length; i++) drawKey(r, keys[i] as PadKey, state);
}

export const ENTRY_LINE_Y = 252;
export const ENTRY_LINE_H = 22;
/** Where the typed value starts: just right of centre, so it does not shift as it grows. */
export const ENTRY_VALUE_X = 124;
const ENTRY_PAD_X = 6;
const CARET_HZ = 2;

export interface EntryLineOpts {
  /** Show the caret after the value. */
  caret?: boolean;
  /** Seconds, for the caret's blink. Without it the caret stays lit. */
  t?: number;
  /** The side picked, before the value: `L` or `R`. */
  prefix?: string;
  /** The unit, at the right edge: `YD`, `MIL`. */
  suffix?: string;
}

/** The strip above the pad: what is asked for on the left, what is typed right of centre. */
export function drawEntryLine(
  r: Renderer,
  y: number,
  label: string,
  value: string,
  opts?: EntryLineOpts,
): void {
  r.rect(0, y, r.width, ENTRY_LINE_H, DUSK.outline);
  const ty = y + Math.floor((ENTRY_LINE_H - FONT_H) / 2);
  r.text(label, ENTRY_PAD_X, ty, ENTRY_LABEL);
  let x = ENTRY_VALUE_X;
  const prefix = opts?.prefix;
  if (prefix) {
    r.text(prefix, x, ty, ENTRY_VALUE);
    x += measure(prefix) + 4;
  }
  r.text(value, x, ty, ENTRY_VALUE);
  if (opts?.caret) {
    const t = opts.t ?? 0;
    if (Math.floor(t * CARET_HZ * 2) % 2 === 0) {
      const cx = value === '' ? x : x + measure(value) + 1;
      r.rect(cx, ty - 1, 1, FONT_H + 1, PAPER.hot);
    }
  }
  if (opts?.suffix) r.text(opts.suffix, r.width - ENTRY_PAD_X, ty, ENTRY_SUFFIX);
}
