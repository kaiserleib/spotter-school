// What the pad is, for the step on screen: which keys, which of them are live, and what
// the entry line says. Pure: reads the world, never writes it.
import { CLOCK_VALUE_NAMES } from '../../content/grading';
import { TIMING } from '../../content/timing';
import { formatAngle, formatElev, toUnit } from '../../optics';
import type { AngleUnit, Cmd, MissCause, Said, Shot, StepKind, Truth } from '../../sim/types';
import type { World } from '../../sim/world';
import { PAD_SIDE_CMD, padLayout, type PadKey, type PadState } from '../../ui/pad';
import { bothLayout, turretLayout, type TurretKind, type TurretRect } from '../../ui/turret';

/** A step being asked, or one of the two waits: nothing live, or only NEXT. */
export type PadKind = StepKind | 'wait' | 'next';

/** Option order is the contract with the shot module: `opt0` is LEFT (-1), `opt1` RIGHT (1). */
export const CLOCK_HOLD_OPTIONS: readonly string[] = ['HOLD LEFT', 'HOLD RIGHT'];

export interface PadMode {
  kind: PadKind;
  keys: PadKey[];
  /** Keys in the layout that do nothing now: drawn dimmed. */
  disabled: Set<Cmd>;
  /** Keys in the layout that are not disabled. */
  live: Set<Cmd>;
  enterLabel: PadState['enterLabel'];
  /** The L/R key shows the side picked (a `windTyped` step), or an elevation's direction. */
  sideLive: boolean;
  /** The side key is U / D: an `elev` step. */
  vertical: boolean;
  /** How many option keys there are; 0 on the number layout. */
  options: number;
  /**
   * A turret stands in the pad's place: which one, and where its drum is. null on the pad.
   * `strip`: the drum is the strip over the number keys (INPUT set to BOTH).
   */
  turret: { kind: TurretKind; drum: TurretRect; strip: boolean } | null;
}

const DIGITS: readonly Cmd[] = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'];
export const OPT_CMDS: readonly Cmd[] = ['opt0', 'opt1', 'opt2', 'opt3'];

/** A wrong answer's feedback can be skipped: ENTER reads NEXT. */
export function nextLive(shot: Shot): boolean {
  return (
    shot.phase === 'feedback' &&
    shot.grade !== null &&
    !shot.grade.right &&
    shot.phaseT >= TIMING.feedbackWrongMin
  );
}

export function padKindOf(shot: Shot): PadKind {
  if (shot.phase === 'ask' && shot.q) return shot.q.steps[shot.step] ?? 'wait';
  return nextLive(shot) ? 'next' : 'wait';
}

/** CARD does something only in a peek string, while a step is being asked. */
export function cardLive(w: World): boolean {
  return w.lesson.spec.kind === 'peek' && w.shot.phase === 'ask';
}

/**
 * The turret on show, if any: the one the step being asked is dialed on, and after it is
 * answered the same one (dimmed) until the next step is asked.
 */
export function turretKindOf(shot: Shot): TurretKind | null {
  if (!shot.dial || !shot.q) return null;
  const step = shot.q.steps[shot.step];
  return step === 'elev' ? 'elev' : step === 'windTyped' ? 'wind' : null;
}

export function buildMode(
  kind: PadKind,
  card: boolean,
  dial: TurretKind | null = null,
  both = false,
): PadMode {
  const choice = kind === 'clockValue' || kind === 'clockHold';
  const turret = dial ? (both ? bothLayout() : turretLayout()) : null;
  const keys = turret
    ? turret.keys
    : padLayout(
        choice
          ? {
              type: 'options',
              labels: kind === 'clockValue' ? CLOCK_VALUE_NAMES : CLOCK_HOLD_OPTIONS,
            }
          : { type: 'number' },
      );
  const disabled = new Set<Cmd>();
  if (kind === 'wait' || kind === 'next') {
    for (const k of keys) if (kind === 'wait' || k.cmd !== 'enter') disabled.add(k.cmd);
  } else if (turret) {
    // Every key of a turret does something; CARD as on the pad.
    if (!card) disabled.add('card');
    // Beside the number keys, L/R is the side key: a hold's side, an elevation's direction.
    if (both && kind !== 'windTyped' && kind !== 'elev') disabled.add(PAD_SIDE_CMD);
  } else {
    if (!card) disabled.add('card');
    if (kind === 'windHold' || kind === 'hold') {
      for (const d of DIGITS) disabled.add(d);
      disabled.add('dot');
      disabled.add('back');
    }
    if (kind === 'range') disabled.add('dot');
    if (!choice && kind !== 'windTyped' && kind !== 'elev') disabled.add(PAD_SIDE_CMD);
  }
  const live = new Set<Cmd>();
  let options = 0;
  for (const k of keys) {
    if (!disabled.has(k.cmd)) live.add(k.cmd);
    if (k.kind === 'option') options++;
  }
  return {
    kind,
    keys,
    disabled,
    live,
    enterLabel:
      kind === 'next' ? 'NEXT' : kind === 'windHold' || kind === 'hold' ? 'SEND' : 'ENTER',
    sideLive: (kind === 'windTyped' || kind === 'elev') && (!turret || both),
    vertical: kind === 'elev',
    options,
    turret: turret && dial ? { kind: dial, drum: turret.drum, strip: both } : null,
  };
}

// --- The entry line ---

export interface EntryText {
  label: string;
  /** What is typed, or what was said. */
  value: string;
  /** `L` or `R` before the value; '' for none. */
  prefix: string;
  /** The unit at the right edge; '' for none. */
  suffix: string;
  /** After a wrong answer: the right value; '' otherwise. */
  truth: string;
  caret: boolean;
  /** `value` is `shot.entry` and `prefix` is `shot.side`, as they are this frame. */
  typing: boolean;
}

export const STEP_LABELS: Readonly<Record<StepKind, string>> = {
  elev: 'ELEVATION',
  windTyped: 'HOLD',
  reading: 'READING',
  range: 'RANGE',
  clockValue: 'WIND VALUE',
  clockHold: 'HOLD WHICH WAY',
  windHold: 'HOLD AND SEND',
  hold: 'HOLD AND SEND',
};

/** The Hunt's hold, after the shot: which of its two halves the line is showing. */
export const HOLD_LABELS = { over: 'HOLD OVER', off: 'HOLD OFF' } as const;

const ANGLE_SUFFIX: Readonly<Record<AngleUnit, string>> = { mil: 'MIL', moa: 'MOA' };
const SIDE_NAMES = ['LEFT', 'NONE', 'RIGHT'] as const;

export const sideLetter = (side: number): string => (side < 0 ? 'L' : side > 0 ? 'R' : '');

/**
 * The side before a hold being entered. A windage turret standing at zero has none, unless
 * the L/R key is beside it, which always shows one.
 */
export const entrySide = (shot: Shot): string =>
  shot.dial && !shot.both && shot.clicks === 0 ? '' : sideLetter(shot.side);

/**
 * The direction before an elevation being entered: `D` when it is down. A come-up is
 * written bare, as it always was; the key beside it says `U`.
 */
export const entryDir = (shot: Shot): string => (shot.side < 0 ? 'D' : '');

/** `entrySide` or `entryDir`, by the step; '' for a step with neither. */
export function entryPrefix(shot: Shot, step: StepKind): string {
  return step === 'windTyped' ? entrySide(shot) : step === 'elev' ? entryDir(shot) : '';
}

/** The caret: where typing would go on. A number that was dialed has none (a key replaces it). */
export const entryCaret = (shot: Shot): boolean =>
  !shot.dial || (shot.both && (shot.typed || shot.entry === ''));

function suffixFor(w: World, step: StepKind): string {
  if (step === 'range') return w.rifle.system === 'imperial' ? 'YD' : 'M';
  if (step === 'clockValue' || step === 'clockHold' || step === 'windHold') return '';
  // A hold being laid has no number yet; after the shot it has the one that was held.
  if (step === 'hold' && w.shot.phase === 'ask') return '';
  return ANGLE_SUFFIX[w.rifle.scope.unit];
}

/** A reading is graded to a twentieth of a mil, finer than the click: two places in both units. */
const formatReading = (mils: number, unit: AngleUnit): string => toUnit(mils, unit).toFixed(2);

/** One answer as the entry line shows it, without its side; '' while unanswered (NaN). */
function valueText(step: StepKind, a: Said | Truth, unit: AngleUnit): string {
  switch (step) {
    case 'elev':
      return Number.isFinite(a.elev) ? formatAngle(Math.abs(a.elev), unit) : '';
    case 'windTyped':
    case 'windHold':
      return Number.isFinite(a.wind) ? formatAngle(Math.abs(a.wind), unit) : '';
    case 'reading':
      return Number.isFinite(a.reading) ? formatReading(a.reading, unit) : '';
    case 'range':
      return Number.isFinite(a.range) ? String(Math.round(a.range)) : '';
    case 'clockValue':
      return CLOCK_VALUE_NAMES[a.clockValue] ?? '';
    case 'clockHold':
      return Number.isFinite(a.clockHold) ? (SIDE_NAMES[Math.sign(a.clockHold) + 1] as string) : '';
    case 'hold': {
      // The hold-over: what was held (`Said.aimY`) or what was needed (`Truth.holdY`).
      const v = 'aimY' in a ? a.aimY : a.holdY;
      return Number.isFinite(v) ? formatAngle(Math.abs(v), unit) : '';
    }
  }
}

/** The Hunt's hold-off for the wind, as `valueText` gives the hold-over. */
function holdOffText(a: Said | Truth, unit: AngleUnit): string {
  const v = 'aimX' in a ? a.aimX : a.holdX;
  return Number.isFinite(v) ? formatAngle(Math.abs(v), unit) : '';
}

const isWind = (step: StepKind): boolean => step === 'windTyped' || step === 'windHold';

/** The step a miss was about, when the question has it. */
function stepForCause(steps: readonly StepKind[], cause: MissCause): StepKind | null {
  const has = (s: StepKind): StepKind | null => (steps.includes(s) ? s : null);
  switch (cause) {
    case 'range':
      return has('range');
    case 'hold':
      return has('hold');
    case 'elev':
      // A whole shot that lands high or low was ranged wrong.
      return has('elev') ?? has('range');
    case 'wind':
    case 'windSide':
      return has('windTyped') ?? has('windHold') ?? has('hold');
    case 'reading':
      return has('reading');
    case 'clockValue':
      return has('clockValue');
    case 'clockHold':
      return has('clockHold');
    case 'time':
      return null;
  }
}

/**
 * The step the entry line is about: the one being asked; in flight and feedback the last
 * one answered, or after a miss the one that was off.
 */
export function shownStep(shot: Shot): StepKind | null {
  const q = shot.q;
  if (!q || shot.phase === 'idle' || q.steps.length === 0) return null;
  const at = q.steps[Math.min(Math.max(shot.step, 0), q.steps.length - 1)] as StepKind;
  if (shot.phase !== 'feedback') return at;
  const g = shot.grade;
  if (!g || g.right || !g.cause) return at;
  return stepForCause(q.steps, g.cause) ?? at;
}

/** Fills `out` with what the entry line says now. Call when the step or the phase changes. */
export function entryText(w: World, out: EntryText): EntryText {
  const shot = w.shot;
  const step = shownStep(shot);
  out.label = out.value = out.prefix = out.suffix = out.truth = '';
  out.caret = out.typing = false;
  if (!step) return out;
  const unit = w.rifle.scope.unit;
  out.label = STEP_LABELS[step];
  out.suffix = suffixFor(w, step);
  if (shot.phase === 'ask') {
    out.typing = step === 'elev' || step === 'windTyped' || step === 'reading' || step === 'range';
    out.caret = out.typing && entryCaret(shot);
    if (out.typing) {
      out.value = shot.entry;
      out.prefix = entryPrefix(shot, step);
    }
    return out;
  }
  const g = shot.phase === 'feedback' ? shot.grade : null;
  const said = g ? g.said : shot.said;
  if (step === 'hold') {
    // Held over, and off for the wind: the line shows the half a miss was about.
    const off = g !== null && !g.right && (g.cause === 'wind' || g.cause === 'windSide');
    out.label = off ? HOLD_LABELS.off : HOLD_LABELS.over;
    out.value = off ? holdOffText(said, unit) : valueText(step, said, unit);
    if (out.value === '') return out;
    out.prefix = off ? sideLetter(said.aimX) : said.aimY < 0 ? 'D' : '';
    if (g && !g.right) {
      const t = off ? holdOffText(g.truth, unit) : valueText(step, g.truth, unit);
      const mark = off ? sideLetter(g.truth.holdX) : g.truth.holdY < 0 ? 'D' : '';
      out.truth = mark ? `${mark} ${t}` : t;
    }
    return out;
  }
  out.value = valueText(step, said, unit);
  if (isWind(step) && out.value !== '') {
    // A typed zero still has the side that was picked; a turret sent at zero has none.
    out.prefix = sideLetter(said.wind) || (step === 'windTyped' ? entrySide(shot) : '');
  }
  // An elevation the wrong way up: both say which way, so the difference is seen.
  const crossed = step === 'elev' && g !== null && said.elev * g.truth.elev < 0;
  if (step === 'elev' && out.value !== '') {
    out.prefix = said.elev < 0 ? 'D' : crossed ? 'U' : '';
  }
  if (g && !g.right) {
    if (step === 'elev') out.truth = formatElev(g.truth.elev, unit, crossed);
    else {
      const t = valueText(step, g.truth, unit);
      const side = isWind(step) ? sideLetter(g.truth.wind) : '';
      out.truth = side ? `${side} ${t}` : t;
    }
  }
  return out;
}

export const emptyEntryText = (): EntryText => ({
  label: '',
  value: '',
  prefix: '',
  suffix: '',
  truth: '',
  caret: false,
  typing: false,
});
