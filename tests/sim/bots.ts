// Bots for the headless harness. Each writes `world.input` once per tick, the same Intent
// GameScene fills. This file also loads in the browser (tools/ads/capture.mjs and
// tools/autopilot.mjs import it to play the game), so it must stay free of Node and Vitest
// imports. Keep the exported shape: `Bot`, `idleBot`, `dopeBot`, `godBot`, `SKILLS`.
//
// The learner bots (a player who knows an item only some of the time) are the integration
// ticket's (T24); `SKILLS` is here for them and for the reaction times.
import { SCOPE_VIEW } from '../../src/content/grading';
import { TIMING } from '../../src/content/timing';
import { formatAngle } from '../../src/optics';
import type { Cmd, Shot, StepKind } from '../../src/sim/types';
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
}

export const SKILLS = {
  novice: { name: 'novice', reactTicks: 120, prior: 0.35, learn: 0.25, forget: 0.12 },
  typical: { name: 'typical', reactTicks: 90, prior: 0.55, learn: 0.4, forget: 0.06 },
  expert: { name: 'expert', reactTicks: 45, prior: 0.85, learn: 0.6, forget: 0.02 },
} as const satisfies Record<string, BotSkill>;

export type SkillId = keyof typeof SKILLS;

/** Ticks a bot waits before answering a step, unless told otherwise. */
export const DEFAULT_REACT_TICKS = 20;
/** A hold is laid when the aim is this close to where the bot wants it, mils. */
export const AIM_CLOSE = 0.02;
/** The fastest a bot drags the view, logical px per tick. */
const DRAG_PX = 6;

/** What a bot means to answer the step on show with. */
interface Answer {
  /** A typed step: the entry to make, and the side to pick (0: the step has none). */
  text: string;
  side: -1 | 0 | 1;
  /** A choice step: the option. */
  opt: Cmd;
  /** A hold step: where to lay the aim, mils. */
  aimX: number;
  aimY: number;
}

type Plan = (w: World, step: StepKind, out: Answer) => void;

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
  else if (step === 'elev') out.text = formatAngle(t.elev, unit);
  else if (step === 'reading') out.text = formatAngle(t.reading, unit);
  else if (step === 'windTyped') {
    out.text = formatAngle(Math.abs(t.wind), unit);
    out.side = t.wind < 0 ? -1 : 1;
  } else if (step === 'clockValue') out.opt = OPTS[t.clockValue] ?? 'opt0';
  else if (step === 'clockHold') out.opt = t.clockHold < 0 ? 'opt0' : 'opt1';
  else {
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
  else if (step === 'elev') out.text = formatAngle(t.elev + 1, unit);
  else if (step === 'reading') out.text = formatAngle(t.reading + 1, unit);
  else if (step === 'windTyped') {
    out.text = formatAngle(Math.abs(t.wind) + 1, unit);
    out.side = t.wind < 0 ? 1 : -1;
  } else if (step === 'clockValue') out.opt = OPTS[(t.clockValue + 1) % OPTS.length] ?? 'opt0';
  else if (step === 'clockHold') out.opt = t.clockHold < 0 ? 'opt1' : 'opt0';
  else {
    // As far to the wrong side as the view goes: off any plate the course shows.
    out.aimX = t.wind < 0 ? aimLimit(s) : -aimLimit(s);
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

/** Drags the view towards the hold; `enter` once it is laid. */
function layToward(w: World, want: Answer): void {
  const s = w.shot;
  // A hold wider than high power can reach needs the low power's field.
  if (s.zoom === 2 && Math.abs(want.aimX) > aimLimit(s)) {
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
      if (isTyped(step)) w.input.cmd = typeToward(s, want);
      else if (step === 'windHold') layToward(w, want);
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
