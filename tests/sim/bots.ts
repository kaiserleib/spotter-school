// Bots for the headless harness. Each writes `world.input` once per tick, the same Intent
// GameScene fills. This file also loads in the browser (tools/ads/capture.mjs and
// tools/autopilot.mjs import it to play the game), so it must stay free of Node and Vitest
// imports. Keep the exported shape: `Bot`, `idleBot`, `dopeBot`, `godBot`, `SKILLS`.
//
// `learnerBot` is a simulated student: it knows an item only some of the time, learns from
// every shot and forgets by the day (docs/design.md → "Bots and balance").
import { CLOCK_VALUE_NAMES, SCOPE_VIEW } from '../../src/content/grading';
import { CLICK } from '../../src/content/reticles';
import { ITEM_COUNT, ITEMS, type ItemKind } from '../../src/content/items';
import { TIMING } from '../../src/content/timing';
import { createRng, type Rng } from '../../src/engine/rng';
import { dialMax, dialMin } from '../../src/game/shot';
import { formatAngle, roundToClick } from '../../src/optics';
import type { AngleUnit, Cmd, Question, Shot, StepKind } from '../../src/sim/types';
import type { World } from '../../src/sim/world';

export interface Bot {
  readonly name: string;
  /** Misses don't count (`world.god`) for the whole run. */
  readonly god: boolean;
  /** Called once per run, after the world is built. Bots seed their own rng from the run seed. */
  start(w: World): void;
  /** Called every tick before the systems run. */
  decide(w: World): void;
}

function clearInput(w: World): void {
  w.input.cmd = null;
  w.input.dragX = 0;
  w.input.dragY = 0;
  w.input.clicks = 0;
}

/** Never presses anything: proves nothing crashes with no input. */
export function idleBot(): Bot {
  return {
    name: 'idle',
    god: false,
    start() {},
    decide: clearInput,
  };
}

/** How a simulated student behaves (docs/design.md → "Bots and balance"). */
export interface BotSkill {
  name: string;
  /** Ticks between a prompt appearing and the answer. */
  reactTicks: number;
  /** Chance of knowing an item never seen before. */
  prior: number;
  /** How much one exposure closes the gap to certainty, 0..1. */
  learn: number;
  /** Fraction of that knowledge lost per day away. */
  forget: number;
  /** Chance of fumbling an answer it knows: a misread hash, a slip of arithmetic, a fat thumb. */
  slip: number;
  /** How finely it reads the reticle, mils either way: milling and laying a hold are never exact. */
  readNoise: number;
}

export const SKILLS = {
  novice: {
    name: 'novice',
    reactTicks: 120,
    prior: 0.3,
    learn: 0.2,
    forget: 0.12,
    slip: 0.1,
    readNoise: 0.06,
  },
  typical: {
    name: 'typical',
    reactTicks: 90,
    prior: 0.5,
    learn: 0.26,
    forget: 0.06,
    slip: 0.08,
    readNoise: 0.04,
  },
  expert: {
    name: 'expert',
    reactTicks: 45,
    prior: 0.85,
    learn: 0.6,
    forget: 0.02,
    slip: 0.02,
    readNoise: 0.02,
  },
} as const satisfies Record<string, BotSkill>;

export type SkillId = keyof typeof SKILLS;

/** Ticks a bot waits before answering a step, unless told otherwise. */
export const DEFAULT_REACT_TICKS = 20;
/** A hold is laid when the aim is this close to where the bot wants it, mils. */
export const AIM_CLOSE = 0.02;
/** The fastest a bot drags the view, logical px per tick. */
const DRAG_PX = 6;
/** The fastest a bot spins a turret, clicks per tick: a brisk swipe. */
export const SPIN_CLICKS = 3;

/** What a bot means to answer the step on show with. */
interface Answer {
  /** A typed step: the entry to make, and the side to pick (0: the step has none). An elevation's is down / up. */
  text: string;
  side: -1 | 0 | 1;
  /** A choice step: the option. */
  opt: Cmd;
  /** A hold step: where to lay the aim, mils. */
  aimX: number;
  aimY: number;
}

type Plan = (w: World, step: StepKind, out: Answer) => void;

/** An elevation as it is entered: the amount, and down (-1) or up (1) on the side key. */
function wantElev(out: Answer, mils: number, unit: AngleUnit): void {
  out.text = formatAngle(Math.abs(mils), unit);
  out.side = mils < 0 && Number(out.text) !== 0 ? -1 : 1;
}

const OPTS: readonly Cmd[] = ['opt0', 'opt1', 'opt2', 'opt3'];
const DIGITS: readonly Cmd[] = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'];

function keyFor(ch: string): Cmd {
  return ch === '.' ? 'dot' : (DIGITS[Number(ch)] ?? 'd0');
}

function aimLimit(s: Shot): number {
  return SCOPE_VIEW.aimLimit / s.zoom;
}

/** The truth, as the pad takes it. */
const truePlan: Plan = (w, step, out) => {
  const t = w.shot.truth;
  const unit = w.rifle.scope.unit;
  out.side = 0;
  if (step === 'range') out.text = String(Math.round(t.range));
  else if (step === 'elev') wantElev(out, t.elev, unit);
  else if (step === 'reading') out.text = formatAngle(t.reading, unit);
  else if (step === 'windTyped') {
    out.text = formatAngle(Math.abs(t.wind), unit);
    out.side = t.wind < 0 ? -1 : 1;
  } else if (step === 'clockValue') out.opt = OPTS[t.clockValue] ?? 'opt0';
  else if (step === 'clockHold') out.opt = t.clockHold < 0 ? 'opt0' : 'opt1';
  else if (step === 'hold') {
    // The Hunt: on the vital zone, held over for the true range and off for the wind.
    out.aimX = t.holdX;
    out.aimY = t.holdY;
  } else {
    out.aimX = t.wind;
    out.aimY = 0;
  }
};

/** Wrong every time: the range 30% long, angles a mil off, the other side, the wrong option. */
const wrongPlan: Plan = (w, step, out) => {
  const s = w.shot;
  const t = s.truth;
  const unit = w.rifle.scope.unit;
  out.side = 0;
  if (step === 'range') out.text = String(Math.round(t.range * 1.3));
  else if (step === 'elev') wantElev(out, t.elev + 1, unit);
  else if (step === 'reading') out.text = formatAngle(t.reading + 1, unit);
  else if (step === 'windTyped') {
    out.text = formatAngle(Math.abs(t.wind) + 1, unit);
    out.side = t.wind < 0 ? 1 : -1;
  } else if (step === 'clockValue') out.opt = OPTS[(t.clockValue + 1) % OPTS.length] ?? 'opt0';
  else if (step === 'clockHold') out.opt = t.clockHold < 0 ? 'opt1' : 'opt0';
  else {
    // As far to the wrong side as the view goes: off any plate the course shows, and out
    // of any animal's vital zone (with no hold-over at all).
    const hold = step === 'hold' ? t.holdX : t.wind;
    out.aimX = hold < 0 ? aimLimit(s) : -aimLimit(s);
    out.aimY = 0;
  }
};

function isTyped(step: StepKind): boolean {
  return step === 'elev' || step === 'windTyped' || step === 'reading' || step === 'range';
}

/** The next press that turns the entry on show into `want`. */
function typeToward(s: Shot, want: Answer): Cmd {
  const text = want.text;
  if (s.entry !== text) {
    if (!text.startsWith(s.entry)) return 'back';
    return keyFor(text.charAt(s.entry.length));
  }
  if (want.side !== 0 && s.side !== want.side) return want.side < 0 ? 'left' : 'right';
  return 'enter';
}

/**
 * The same answer on a turret (`shot.dial`): spins it towards the clicks that read `want`,
 * then `enter`. An answer past the turret's travel is entered at the stop.
 */
function dialToward(w: World, step: StepKind, want: Answer): void {
  const s = w.shot;
  const unit = w.rifle.scope.unit;
  const clicks = Math.round(Number(want.text) / CLICK[unit]);
  const to = Math.max(
    dialMin(step, unit),
    Math.min(dialMax(step, unit), want.side < 0 ? -clicks : clicks),
  );
  const turn = Math.max(-SPIN_CLICKS, Math.min(SPIN_CLICKS, to - s.clicks));
  if (turn === 0) w.input.cmd = 'enter';
  else w.input.clicks = turn;
}

/**
 * Whether the step on show is dialed. With the number keys beside the turret (`shot.both`)
 * a bot takes turns: it types the even questions and dials the odd ones.
 */
export function dialsNow(s: Shot): boolean {
  return s.dial && (!s.both || s.count % 2 === 1);
}

/** Drags the view towards the hold; `enter` once it is laid. */
function layToward(w: World, want: Answer): void {
  const s = w.shot;
  // A hold wider than high power can reach needs the low power's field.
  if (s.zoom === 2 && Math.max(Math.abs(want.aimX), Math.abs(want.aimY)) > aimLimit(s)) {
    w.input.cmd = 'zoom';
    return;
  }
  const dx = want.aimX - s.aimX;
  const dy = want.aimY - s.aimY;
  if (Math.abs(dx) <= AIM_CLOSE && Math.abs(dy) <= AIM_CLOSE) {
    w.input.cmd = 'enter';
    return;
  }
  const px = SCOPE_VIEW.pxPerMil * s.zoom;
  // The view follows the finger, so the aim goes the other way; screen y is down.
  const mx = Math.max(-DRAG_PX, Math.min(DRAG_PX, -dx * px));
  const my = Math.max(-DRAG_PX, Math.min(DRAG_PX, dy * px));
  w.input.dragX = mx;
  w.input.dragY = my;
}

function answerer(name: string, god: boolean, reactTicks: number, plan: Plan): Bot {
  const want: Answer = { text: '', side: 0, opt: 'opt0', aimX: 0, aimY: 0 };
  // The step being answered, as `count * 8 + step`; −1 before the first.
  let seen = -1;
  let wait = 0;
  return {
    name,
    god,
    start(w) {
      seen = -1;
      wait = 0;
      w.god = god;
    },
    decide(w) {
      clearInput(w);
      const s = w.shot;
      if (s.phase === 'feedback') {
        // A wrong answer's feedback can be skipped once it has been up long enough.
        if (s.grade && !s.grade.right && s.phaseT >= TIMING.feedbackWrongMin) w.input.cmd = 'next';
        return;
      }
      const q = s.q;
      if (s.phase !== 'ask' || !q) return;
      const step = q.steps[s.step];
      if (!step) return;
      const key = s.count * 8 + s.step;
      if (key !== seen) {
        seen = key;
        wait = reactTicks;
      }
      if (wait > 0) {
        wait--;
        return;
      }
      plan(w, step, want);
      if (dialsNow(s)) dialToward(w, step, want);
      else if (isTyped(step)) w.input.cmd = typeToward(s, want);
      else if (step === 'windHold' || step === 'hold') layToward(w, want);
      else w.input.cmd = want.opt;
    },
  };
}

function ticksOf(react: number | Pick<BotSkill, 'reactTicks'> | undefined): number {
  if (react === undefined) return DEFAULT_REACT_TICKS;
  return Math.max(0, Math.floor(typeof react === 'number' ? react : react.reactTicks));
}

/**
 * Knows its dope: waits `react` ticks (a number, or a skill's `reactTicks`), then answers
 * every step with the truth. Clears every string with no misses.
 */
export function dopeBot(react?: number | Pick<BotSkill, 'reactTicks'>): Bot {
  return answerer('dope', false, ticksOf(react), truePlan);
}

/** The same player with misses off: for filming, screenshots and "does the run hold up" tests. */
export function godBot(react?: number | Pick<BotSkill, 'reactTicks'>): Bot {
  return answerer('god-dope', true, ticksOf(react), truePlan);
}

/** Answers every step wrongly. */
export function wrongBot(react?: number | Pick<BotSkill, 'reactTicks'>): Bot {
  return answerer('wrong', false, ticksOf(react), wrongPlan);
}

// --- The learner: a simulated student (docs/design.md → "Bots and balance") ---

/** How the student model answers and learns. Bot-side numbers, not game tunables. */
export const LEARNER = {
  /** What it gets wrong by when it does not know (the design's spreads). */
  rangeErr: 0.12,
  angleErr: 0.4,
  wrongSide: 0.2,
  /**
   * With the card open the answer is partly on it: the chance of a right answer is at
   * least this, by the item's kind. A dope or wind row is read straight off; milling and
   * calls still need the arithmetic done; the card does not read the reticle for anyone.
   */
  cardHelp: {
    elev: 0.98,
    wind: 0.98,
    clock: 0.98,
    mill: 0.9,
    call: 0.85,
    read: 0,
    // The formula and the come-ups are on the card; the hold still has to be laid.
    hunt: 0.85,
  } as Readonly<Record<ItemKind, number>>,
  /**
   * What it walks in knowing, as a share of `skill.prior`: reading a reticle, milling and
   * the clock are skills a shooter may bring; a new rifle's numbers are not.
   */
  priorShare: {
    elev: 0.3,
    wind: 0.2,
    call: 0.5,
    clock: 1,
    read: 1,
    mill: 1,
    // Ranging is a skill brought along; the rifle's hold-overs are not.
    hunt: 0.5,
  } as Readonly<Record<ItemKind, number>>,
  /** In a peek string it opens the card when it is less sure than this. */
  peekBelow: 0.6,
  /** An exposure teaches `skill.learn` times this: read off the card, recalled, or corrected. */
  gainRead: 0.6,
  gainRecalled: 1,
  gainCorrected: 1.5,
  /**
   * People learn rules as well as rows: an exposure also teaches every other item of the
   * same kind this share of what it taught its own. Reading and milling are one skill
   * each; the clock is four values mirrored round the dial; drift grows almost evenly with
   * range, so one wind row hints at the next; a come-up is mostly its own number.
   */
  share: {
    elev: 0.1,
    wind: 0.25,
    clock: 0.3,
    read: 0.3,
    mill: 0.3,
    call: 0.15,
    hunt: 0.25,
  } as Readonly<Record<ItemKind, number>>,
  /** Each exposure of an item makes it this much harder to forget (spacing). */
  spacing: 1,
  /**
   * Seconds of thought before the first key, as a multiple of the skill's reaction time:
   * a come-up is recalled, a plate is measured and worked out, a hold is laid.
   */
  think: {
    elev: 1,
    windTyped: 1,
    reading: 3,
    range: 6,
    clockValue: 1.5,
    clockHold: 0.7,
    windHold: 3,
    hold: 3,
  } as Readonly<Record<StepKind, number>>,
  /** A called wind takes this many reaction times to work out (the reference wind is recalled). */
  thinkCall: 4,
  /** Ticks between key presses. */
  keyTicks: 9,
  /** A correction is read for this many reaction times before it is waved on. */
  readCorrection: 1.5,
} as const;

/** What a student carries from one string to the next. Plain data: JSON-safe. */
export interface LearnerState {
  /** Chance of knowing each item, 0..1 (length ITEM_COUNT). */
  know: number[];
  /** Times each item was met. */
  reps: number[];
  /** The day of the last string; -1 before the first. */
  lastDay: number;
}

export interface LearnerOptions {
  /** Seed for the bot's own rng; default the run's seed. */
  seed?: string;
  /** Answer at once and skip every wait that can be skipped (multi-day simulations: the clock is not being measured). */
  hurry?: boolean;
}

export interface LearnerBot extends Bot {
  readonly skill: BotSkill;
  exportState(): LearnerState;
  importState(state: LearnerState): void;
  /** The bot's present chance of answering `item` right with the card shut. */
  knows(item: number): number;
}

/** The item a step of `q` is about: a whole shot's range is its milling item, its hold its call item. */
function stepItem(q: Question, step: StepKind): number {
  return (q.kind === 'whole' && step === 'windHold' ? q.items[1] : q.items[0]) ?? 0;
}

/**
 * A simulated student. For each item it holds a chance of knowing it, starting at
 * `skill.prior`, moved toward 1 by `skill.learn` on each exposure (less when the answer was
 * read off the card, more when it was corrected) and back toward the prior by
 * `skill.forget` per day away. It answers from that chance with its own rng; when it does
 * not know, it is off by the design's spreads. It reads the card in card-open strings and
 * peeks in peek strings when unsure.
 */
export function learnerBot(skill: BotSkill, opts: LearnerOptions = {}): LearnerBot {
  const priorOf = (item: number): number =>
    skill.prior * LEARNER.priorShare[ITEMS[item]?.kind ?? 'read'];
  let st: LearnerState = {
    know: Array.from({ length: ITEM_COUNT }, (_, i) => priorOf(i)),
    reps: new Array<number>(ITEM_COUNT).fill(0),
    lastDay: -1,
  };
  let rng: Rng = createRng(`learner#${skill.name}`);
  const want: Answer = { text: '', side: 0, opt: 'opt0', aimX: 0, aimY: 0 };
  let seen = -1;
  let planned = false;
  let peekFirst = false;
  let wait = 0;
  let read = 0;

  const bump = (item: number, gain: number): void => {
    const k = st.know[item] ?? priorOf(item);
    st.know[item] = k + (1 - k) * Math.min(1, gain);
  };

  const learn = (item: number, factor: number): void => {
    const kind = ITEMS[item]?.kind;
    if (!kind) return;
    const gain = skill.learn * factor;
    bump(item, gain);
    st.reps[item] = (st.reps[item] ?? 0) + 1;
    const share = LEARNER.share[kind];
    for (let i = 0; i < ITEM_COUNT; i++) {
      if (i !== item && ITEMS[i]?.kind === kind) bump(i, gain * share);
    }
  };

  const forget = (days: number): void => {
    if (days <= 0) return;
    for (let i = 0; i < ITEM_COUNT; i++) {
      const keep = Math.pow(1 - skill.forget / (1 + LEARNER.spacing * (st.reps[i] ?? 0)), days);
      const k = st.know[i] ?? priorOf(i);
      const p0 = priorOf(i);
      // Only what was learned fades; what it walked in with stays.
      if (k > p0) st.know[i] = p0 + (k - p0) * keep;
    }
  };

  const spread = (by: number): number => rng.range(-by, by);

  /** The hold-over for the range the student said (the true one if it said none). */
  const holdFor = (w: World): number => {
    const said = w.shot.said.range;
    return w.solver.at(Number.isFinite(said) && said > 0 ? said : w.shot.truth.range).elev;
  };

  /** Decides what to answer for the step on show, right or wrong, into `want`. */
  const plan = (w: World, q: Question, step: StepKind): void => {
    const s = w.shot;
    const t = s.truth;
    const unit = w.rifle.scope.unit;
    const item = stepItem(q, step);
    const kind = ITEMS[item]?.kind ?? 'elev';
    const sure = st.know[item] ?? priorOf(item);
    const help = LEARNER.cardHelp[kind];
    const l = w.lesson;
    peekFirst = l.spec.kind === 'peek' && !l.cardOpen && help > 0 && sure < LEARNER.peekBelow;
    const p = l.cardOpen || peekFirst ? Math.max(sure, help) : sure;
    const knows = rng.chance(p * (1 - skill.slip));
    const flip = !knows && rng.chance(LEARNER.wrongSide);
    truePlan(w, step, want);
    if (knows) {
      // Knowing how is not reading it exactly: the reticle is read to within `readNoise`.
      const noise = spread(skill.readNoise);
      const seen = Math.max(0.05, t.reading + noise);
      if (step === 'range') want.text = String(Math.round((t.range * t.reading) / seen));
      else if (step === 'reading') want.text = formatAngle(seen, unit);
      else if (step === 'windHold') want.aimX = t.wind + noise;
      else if (step === 'hold') {
        // It holds for the range it said, which was read to within its noise.
        want.aimX = t.holdX + noise;
        want.aimY = holdFor(w) + spread(skill.readNoise);
      }
      return;
    }
    if (step === 'hold') {
      // Unsure of the hold: over by a guess, and off for the wind by another.
      const mag = Math.max(0, Math.abs(t.holdX) + spread(LEARNER.angleErr));
      const side = (t.holdX < 0 ? -1 : 1) * (flip ? -1 : 1);
      const lim = aimLimit(s);
      want.aimX = Math.max(-lim, Math.min(lim, side * mag));
      want.aimY = Math.max(-lim, Math.min(lim, holdFor(w) + spread(LEARNER.angleErr)));
      return;
    }
    if (step === 'range') {
      want.text = String(Math.max(1, Math.round(t.range * (1 + spread(LEARNER.rangeErr)))));
    } else if (step === 'elev') {
      // A come-up is never guessed below zero; a range inside the zero may be guessed either way.
      const guess = t.elev + spread(LEARNER.angleErr);
      wantElev(want, roundToClick(t.elev < 0 ? guess : Math.max(0, guess), unit), unit);
    } else if (step === 'reading') {
      // A reading is off in proportion: nobody misreads half a mil by 0.4.
      const by = LEARNER.angleErr * Math.min(1, t.reading / 1.5);
      want.text = formatAngle(Math.max(0, t.reading + spread(by)), unit);
    } else if (step === 'windTyped' || step === 'windHold') {
      const mag = Math.max(0, Math.abs(t.wind) + spread(LEARNER.angleErr));
      const side = (t.wind < 0 ? -1 : 1) * (flip ? -1 : 1);
      if (step === 'windTyped') {
        want.text = formatAngle(roundToClick(mag, unit), unit);
        want.side = side < 0 ? -1 : 1;
      } else {
        want.aimX = Math.max(-aimLimit(s), Math.min(aimLimit(s), side * mag));
        want.aimY = 0;
      }
    } else if (step === 'clockValue') {
      want.opt = OPTS[rng.int(0, CLOCK_VALUE_NAMES.length - 1)] ?? 'opt0';
    } else if (flip) {
      want.opt = t.clockHold < 0 ? 'opt1' : 'opt0';
    }
  };

  const thinkTicks = (q: Question, step: StepKind): number => {
    if (opts.hurry) return 1;
    const k = q.kind === 'call' ? LEARNER.thinkCall : LEARNER.think[step];
    return Math.max(1, Math.round(skill.reactTicks * k));
  };

  return {
    name: `learner-${skill.name}`,
    god: false,
    skill,
    start(w) {
      rng = createRng(`${opts.seed ?? w.run.seed}#learner#${skill.name}`);
      seen = -1;
      planned = false;
      wait = 0;
      read = 0;
      w.god = false;
      if (st.lastDay >= 0) forget(w.today - st.lastDay);
      st.lastDay = Math.max(st.lastDay, w.today);
      w.events.on('itemGraded', (e) => {
        const l = w.lesson;
        const factor = !e.right
          ? LEARNER.gainCorrected
          : l.cardOpen || l.peeked
            ? LEARNER.gainRead
            : LEARNER.gainRecalled;
        learn(e.item, factor);
      });
    },
    decide(w) {
      clearInput(w);
      if (w.phase !== 'play') return;
      const s = w.shot;
      if (s.phase === 'feedback') {
        if (!s.grade || s.grade.right) return;
        const need = opts.hurry ? 0 : (skill.reactTicks * LEARNER.readCorrection) / 60;
        if (s.phaseT >= Math.max(TIMING.feedbackWrongMin, need)) w.input.cmd = 'next';
        return;
      }
      if (s.phase === 'idle') {
        // In a hurry, Mirage's lines are skipped.
        if (opts.hurry) w.input.cmd = 'next';
        return;
      }
      const q = s.q;
      if (s.phase !== 'ask' || !q) return;
      const step = q.steps[s.step];
      if (!step) return;
      const key = s.count * 8 + s.step;
      if (key !== seen) {
        seen = key;
        planned = false;
        wait = thinkTicks(q, step);
      }
      if (wait > 0) {
        wait--;
        return;
      }
      if (!planned) {
        planned = true;
        plan(w, q, step);
        if (peekFirst) {
          // Looks it up, then takes a moment to find the row.
          w.input.cmd = 'card';
          wait = opts.hurry ? 1 : skill.reactTicks;
          return;
        }
      }
      if (dialsNow(s)) dialToward(w, step, want);
      else if (isTyped(step)) {
        if (!opts.hurry && read > 0) {
          read--;
          return;
        }
        w.input.cmd = typeToward(s, want);
        read = LEARNER.keyTicks;
      } else if (step === 'windHold' || step === 'hold') layToward(w, want);
      else w.input.cmd = want.opt;
    },
    exportState() {
      return { ...st, know: st.know.slice(), reps: st.reps.slice() };
    },
    importState(state) {
      st = { ...state, know: state.know.slice(), reps: state.reps.slice() };
      for (let i = 0; i < ITEM_COUNT; i++) {
        st.know[i] ??= priorOf(i);
        st.reps[i] ??= 0;
      }
    },
    knows(item) {
      return st.know[item] ?? priorOf(item);
    },
  };
}
