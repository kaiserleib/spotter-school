// Bots for the headless harness. Each writes `world.input.cmd` once per tick, the
// same Intent GameScene fills. This file also loads in the browser (tools/ads/capture.mjs
// and tools/autopilot.mjs import it to play the game), so it must stay free of Node and
// Vitest imports. Keep the exported shape: `Bot`, `idleBot`, `dopeBot`, `godBot`, `SKILLS`.
//
// STUB logic: the integration ticket (T24) writes the real `dopeBot` and `learnerBot`
// against the finished app. For now a bot can only press `next`.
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

/** Never presses anything: proves nothing crashes with no input. */
export function idleBot(): Bot {
  return {
    name: 'idle',
    god: false,
    start() {},
    decide(w) {
      w.input.cmd = null;
    },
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

function presser(name: string, god: boolean, every: number): Bot {
  let wait = every;
  return {
    name,
    god,
    start(w) {
      wait = every;
      w.god = god;
    },
    decide(w) {
      w.input.cmd = null;
      if (--wait > 0) return;
      wait = every;
      w.input.cmd = 'next';
    },
  };
}

/** Knows its dope. STUB: presses `next` every half second. */
export function dopeBot(): Bot {
  return presser('dope', false, 30);
}

/** The same player with misses off: for filming, screenshots and "does the run hold up" tests. */
export function godBot(): Bot {
  return presser('god-dope', true, 30);
}
