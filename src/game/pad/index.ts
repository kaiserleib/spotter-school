// The pad in a string: draws the keys and the entry line for the step being asked, and
// says which `Cmd` a tap or a key means. Presentation only: GameScene writes the command
// into `world.input`.
import { SCOPE_VIEW } from '../../content/grading';
import { measure } from '../../gfx/font';
import { OKAY } from '../../gfx/palette';
import type { Renderer, TextOpts } from '../../gfx/renderer';
import { WORLD_W, type Cmd, type Grade, type Question, type ShotPhase } from '../../sim/types';
import type { World } from '../../sim/world';
import {
  drawEntryLine,
  drawPad,
  ENTRY_LINE_H,
  ENTRY_LINE_Y,
  ENTRY_VALUE_X,
  PAD_SIDE_CMD,
  padKeyAt,
  type EntryLineOpts,
  type PadKey,
  type PadState,
} from '../../ui/pad';
import {
  drawTurret,
  drawTurretStrip,
  turretDrumAt,
  type TurretKind,
  type TurretView,
} from '../../ui/turret';
import type { GameModule } from '../module';
import { dialMax, dialMin } from '../shot';
import {
  buildMode,
  cardLive,
  emptyEntryText,
  entryCaret,
  entryPrefix,
  entryText,
  nextLive,
  OPT_CMDS,
  padKindOf,
  turretKindOf,
  type EntryText,
  type PadMode,
} from './mode';

export {
  CLOCK_HOLD_OPTIONS,
  STEP_LABELS,
  type EntryText,
  type PadKind,
  type PadMode,
} from './mode';

/** How long a key stays down after the press that was taken. */
const PRESS_TIME = 0.1;
const FONT_H = 8;
const ENTRY_EDGE = 6;
const TRUTH_GAP = 6;
const TRUTH: TextOpts = { color: OKAY.light };
const DIGIT_CMDS: readonly Cmd[] = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'];

/** One world's pad. Rebuilt when the step or the phase changes, never per frame. */
interface PadRun {
  mode: PadMode;
  /** The mode on screen: it trails `mode` while a key is still down. */
  shown: PadMode;
  entry: EntryText;
  truthX: number;
  // What `mode` and `entry` were built from.
  phase: ShotPhase | null;
  q: Question | null;
  step: number;
  grade: Grade | null;
  next: boolean;
  card: boolean;
  dial: TurretKind | null;
  both: boolean;
  /** Where the drum is drawn, clicks: it eases to `shot.clicks`, and when that was last done. */
  pos: number;
  posT: number;
  pressed: Cmd | null;
  pressedUntil: number;
  // The entry as last heard, to tell which key changed it.
  text: string;
  side: -1 | 1;
}

const runs = new WeakMap<World, PadRun>();

// Kept between frames, so drawing allocates nothing.
const padState: PadState = { pressed: null, disabled: new Set(), side: 0, enterLabel: 'ENTER' };
const lineOpts: EntryLineOpts = { caret: false, t: 0, prefix: '', suffix: '' };

function press(w: World, s: PadRun, cmd: Cmd): void {
  s.pressed = cmd;
  s.pressedUntil = w.time + PRESS_TIME;
}

function create(w: World): PadRun {
  const mode = buildMode('wait', false);
  const s: PadRun = {
    mode,
    shown: mode,
    entry: emptyEntryText(),
    truthX: 0,
    phase: null,
    q: null,
    step: -1,
    grade: null,
    next: false,
    card: false,
    dial: null,
    both: false,
    pos: 0,
    posT: 0,
    pressed: null,
    pressedUntil: 0,
    text: '',
    side: w.shot.side,
  };
  runs.set(w, s);
  const ev = w.events;
  ev.on('stepAsked', () => {
    s.text = '';
    s.side = w.shot.side;
  });
  ev.on('entryChanged', (e) => {
    const was = s.text;
    const side = s.side;
    s.text = e.text;
    s.side = e.side;
    if (w.shot.both) {
      // A key is down if a key did it; a swipe presses nothing.
      const c = w.input.cmd;
      if (c === 'left' || c === 'right') {
        if (e.side !== side) press(w, s, PAD_SIDE_CMD);
      } else if (c !== null && c !== 'enter') press(w, s, c);
    } else if (w.shot.dial) {
      // The dial moved: a key is only down if a key moved it (not a swipe).
      const c = w.input.cmd;
      if (c === 'left' || c === 'right' || c === 'back') press(w, s, c);
    } else if (e.side !== side) press(w, s, PAD_SIDE_CMD);
    else if (e.text.length < was.length) press(w, s, 'back');
    else if (e.text !== was) {
      const c = e.text.charCodeAt(e.text.length - 1);
      if (c === 46) press(w, s, 'dot');
      else if (c >= 48 && c <= 57) press(w, s, DIGIT_CMDS[c - 48] as Cmd);
    }
  });
  ev.on('stepAnswered', (e) => {
    // The entry is cleared for the next step; that is not a BACK.
    s.text = '';
    if (e.step === 'clockValue') press(w, s, OPT_CMDS[e.value] ?? 'opt0');
    // The side, whether it comes as the option's index or as the hold's sign.
    else if (e.step === 'clockHold') press(w, s, e.value > 0 ? 'opt1' : 'opt0');
    else press(w, s, 'enter');
  });
  // A new question sets the power too: only the player's own press moves the key.
  ev.on('zoomChanged', () => {
    if (w.input.cmd === 'zoom') press(w, s, 'zoom');
  });
  ev.on('cardToggled', (e) => {
    if (e.peek || w.input.cmd === 'card') press(w, s, 'card');
  });
  return s;
}

function sync(w: World): PadRun {
  const s = runs.get(w) ?? create(w);
  const shot = w.shot;
  const next = nextLive(shot);
  const card = cardLive(w);
  const dial = turretKindOf(shot);
  if (
    s.phase === shot.phase &&
    s.q === shot.q &&
    s.step === shot.step &&
    s.grade === shot.grade &&
    s.next === next &&
    s.card === card &&
    s.dial === dial &&
    s.both === shot.both
  ) {
    return s;
  }
  s.phase = shot.phase;
  s.q = shot.q;
  s.step = shot.step;
  s.grade = shot.grade;
  s.next = next;
  s.card = card;
  s.dial = dial;
  s.both = shot.both;
  s.mode = buildMode(padKindOf(shot), card, dial, shot.both);
  const e = entryText(w, s.entry);
  if (e.truth !== '') {
    s.truthX =
      ENTRY_VALUE_X +
      (e.prefix ? measure(e.prefix) + 4 : 0) +
      (e.value ? measure(e.value) + TRUTH_GAP : 0);
    // The unit gives way when both numbers and it don't fit.
    const room = WORLD_W - ENTRY_EDGE - (e.suffix ? measure(e.suffix) + 4 : 0);
    if (s.truthX + measure(e.truth) > room) e.suffix = '';
  }
  return s;
}

/** The pad as it is now, for tools and tests: its keys and which of them are live. */
export function padMode(w: World): PadMode {
  return sync(w).mode;
}

/** What the entry line says now. The object is reused: read it, don't keep it. */
export function padEntry(w: World): EntryText {
  const s = sync(w);
  const e = s.entry;
  if (e.typing) {
    e.value = w.shot.entry;
    e.caret = entryCaret(w.shot);
    const step = w.shot.q?.steps[w.shot.step];
    if (step) e.prefix = entryPrefix(w.shot, step);
  }
  return e;
}

/** The key drawn pressed now, or null. */
export function padPressed(w: World): Cmd | null {
  const s = sync(w);
  return w.time < s.pressedUntil ? s.pressed : null;
}

const belowScope = (y: number): boolean => y > SCOPE_VIEW.cy + SCOPE_VIEW.r;

/** The command a press at playfield (x, y) means right now, or null. */
export function cmdAt(w: World, x: number, y: number): Cmd | null {
  const m = sync(w).mode;
  const shot = w.shot;
  const k: PadKey | null = padKeyAt(m.keys, x, y);
  if (k && m.live.has(k.cmd)) {
    if (k.cmd === PAD_SIDE_CMD && k.kind !== 'nudge') return shot.side < 0 ? 'right' : 'left';
    if (k.cmd === 'enter' && m.kind === 'next') return 'next';
    return k.cmd;
  }
  if (!belowScope(y)) return null;
  // A miss is read, then waved on from anywhere; the shot module holds it to its minimum.
  if (shot.phase === 'feedback' && shot.grade !== null && !shot.grade.right) return 'next';
  // Between questions there is nothing to answer: a press skips the line Mirage is saying.
  if (shot.q === null || shot.phase === 'idle') return 'next';
  return null;
}

/** A turret step is being asked: the drum turns, and the arrow keys are its. */
export function turretLive(w: World): boolean {
  return w.shot.dial && w.shot.phase === 'ask' && sync(w).mode.turret !== null;
}

/** True when playfield (x, y) is on the drum of a turret being asked: a swipe from here turns it. */
export function turretAt(w: World, x: number, y: number): boolean {
  if (!turretLive(w)) return false;
  const t = sync(w).mode.turret;
  return t !== null && turretDrumAt(t.drum, x, y);
}

/** True when playfield (x, y) is inside the scope: a drag that starts here moves the view. */
export function inScope(x: number, y: number): boolean {
  const dx = x - SCOPE_VIEW.cx;
  const dy = y - SCOPE_VIEW.cy;
  return dx * dx + dy * dy <= SCOPE_VIEW.r * SCOPE_VIEW.r;
}

const KEYS: Readonly<Record<string, Cmd>> = {
  Period: 'dot',
  NumpadDecimal: 'dot',
  Backspace: 'back',
  KeyL: 'left',
  KeyR: 'right',
  // An elevation's direction: down is the side key's `left`, up its `right`.
  KeyD: 'left',
  KeyU: 'right',
  Enter: 'enter',
  NumpadEnter: 'enter',
  Space: 'next',
  KeyB: 'card',
  KeyZ: 'zoom',
};

/** The command a `KeyboardEvent.code` means, or null. Digits and numpad digits are `d0`..`d9`. */
export function cmdForKey(code: string): Cmd | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (digit) return `d${digit[1]}` as Cmd;
  return KEYS[code] ?? null;
}

/**
 * `cmdForKey` for the step on screen: on a choice step `1`–`4` pick an option, and a key
 * whose pad key is dimmed or not there gives null. Space (`next`) has no pad key and
 * always passes.
 */
export function cmdForKeyIn(w: World, code: string): Cmd | null {
  const c = cmdForKey(code);
  if (c === null || c === 'next') return c;
  const m = sync(w).mode;
  if (m.options > 0 && c.length === 2 && c.charCodeAt(0) === 100) {
    const i = c.charCodeAt(1) - 49;
    const opt = i >= 0 && i < m.options ? (OPT_CMDS[i] as Cmd) : null;
    return opt && m.live.has(opt) ? opt : null;
  }
  // `U` / `D` are an elevation's; `L` / `R` a hold's, and the nudges of either turret.
  if ((code === 'KeyU' || code === 'KeyD') && m.kind !== 'elev') return null;
  if ((code === 'KeyL' || code === 'KeyR') && m.kind === 'elev' && m.sideLive) return null;
  if (!m.live.has(c === 'right' ? PAD_SIDE_CMD : c)) return null;
  if (c === 'enter' && m.kind === 'next') return 'next';
  return c;
}

// The drum eases to where the dial stands, so a click is seen to turn.
const DRUM_EASE = 40;
const DRUM_SNAP = 0.02;
const view: TurretView = { kind: 'elev', unit: 'mil', pos: 0, min: 0, max: 0, dimmed: false };

function easeDrum(w: World, s: PadRun, alpha: number): void {
  const now = w.time + alpha / 60;
  const dt = Math.min(Math.max(now - s.posT, 0), 0.1);
  s.posT = now;
  const to = w.shot.dial ? w.shot.clicks : 0;
  s.pos += (to - s.pos) * (1 - Math.exp(-dt * DRUM_EASE));
  if (Math.abs(to - s.pos) < DRUM_SNAP) s.pos = to;
}

function draw(w: World, r: Renderer, alpha: number): void {
  const s = sync(w);
  const down = w.time < s.pressedUntil;
  // The keys change a beat after the press that changed them, so the press is seen.
  if (!down) s.shown = s.mode;
  const m = s.shown;

  const e = padEntry(w);
  lineOpts.caret = e.caret;
  lineOpts.t = w.time;
  lineOpts.prefix = e.prefix;
  lineOpts.suffix = e.suffix;
  drawEntryLine(r, ENTRY_LINE_Y, e.label, e.value, lineOpts);
  if (e.truth !== '') {
    r.text(e.truth, s.truthX, ENTRY_LINE_Y + Math.floor((ENTRY_LINE_H - FONT_H) / 2), TRUTH);
  }

  padState.pressed = down ? s.pressed : null;
  padState.disabled = m.disabled;
  padState.side = m.sideLive ? w.shot.side : 0;
  padState.vertical = m.vertical;
  padState.enterLabel = m.enterLabel;
  drawPad(r, m.keys, padState);
  if (m.turret) {
    easeDrum(w, s, alpha);
    const step = m.turret.kind === 'elev' ? 'elev' : 'windTyped';
    view.kind = m.turret.kind;
    view.unit = w.rifle.scope.unit;
    view.pos = s.pos;
    view.min = dialMin(step, view.unit);
    view.max = dialMax(step, view.unit);
    view.dimmed = m.kind === 'wait' || m.kind === 'next';
    if (m.turret.strip) drawTurretStrip(r, m.turret.drum, view);
    else drawTurret(r, m.turret.drum, view);
  } else {
    s.pos = 0;
  }
}

/** Presentation only: reads the world, never writes it. */
export const padModule: GameModule = {
  name: 'pad',
  init: (w) => void sync(w),
  layers: [{ name: 'pad', z: 65, draw }],
};
