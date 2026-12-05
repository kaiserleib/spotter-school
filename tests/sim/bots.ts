// Bots for the headless harness. Each writes `world.input` once per tick, the same
// Intent the real game's input system fills. This file also loads in the browser
// (tools/ads/capture.mjs imports it to fly the game), so it must stay free of
// Node and Vitest imports. Keep the exported shape: `Bot`, `idleBot`, `godBot`, `SKILLS`.
//
// PLACEHOLDER GAME logic inside `dodger`: the integration ticket rewrites the
// decisions for the real game and keeps the interface.
import { PLACEHOLDER } from '../../src/content/placeholder';
import { createRng, type Rng } from '../../src/engine/rng';
import { WORLD_H, WORLD_W, type Faller } from '../../src/sim/types';
import type { World } from '../../src/sim/world';

export interface Bot {
  readonly name: string;
  /** The player can't be hurt (`world.god`) for the whole run. */
  readonly god: boolean;
  /** Called once per run, after the world is built. Bots seed their own rng from the run seed. */
  start(w: World): void;
  /** Called every tick before the systems run. */
  decide(w: World): void;
}

/** Never moves: proves nothing crashes with no input. */
export function idleBot(): Bot {
  return {
    name: 'idle',
    god: false,
    start() {},
    decide(w) {
      w.input.x = 0;
      w.input.y = 0;
      w.input.targetX = null;
      w.input.targetY = null;
    },
  };
}

/** Human-ish skill knobs, so balance runs get hit like a person would. */
export interface BotSkill {
  name: string;
  /** Ticks between decisions (human reaction granularity). */
  reactTicks: number;
  /** Seconds of look-ahead when projecting threats. */
  lookahead: number;
  /** Extra clearance kept from threats, px. */
  margin: number;
  /** Aim error, px, applied to where it thinks a target is. */
  aimNoise: number;
}

export const SKILLS = {
  novice: { name: 'novice', reactTicks: 14, lookahead: 0.3, margin: 0, aimNoise: 24 },
  typical: { name: 'typical', reactTicks: 10, lookahead: 0.45, margin: 3, aimNoise: 10 },
  expert: { name: 'expert', reactTicks: 4, lookahead: 0.7, margin: 6, aimNoise: 2 },
} as const satisfies Record<string, BotSkill>;

export type SkillId = keyof typeof SKILLS;

/** Plays for real: chases the good fallers, sidesteps the bad ones. */
export function dodgerBot(skill: BotSkill = SKILLS.typical): Bot {
  return dodger(skill.name, false, skill);
}

/** The same player but unhurtable: for filming, screenshots and "does the run hold up" tests. */
export function godBot(skill: BotSkill = SKILLS.expert): Bot {
  return dodger(`god-${skill.name}`, true, skill);
}

function dodger(name: string, god: boolean, skill: BotSkill): Bot {
  let rng: Rng = createRng('bot');
  let wait = 0;
  let goalX = WORLD_W / 2;
  const homeY = WORLD_H - PLACEHOLDER.player.startFromBottom;
  return {
    name,
    god,
    start(w) {
      // Its own stream: a bot must never draw from world.rng.
      rng = createRng(`${w.run.seed}#bot-${name}`);
      wait = 0;
      goalX = w.player.x;
      w.god = god;
    },
    decide(w) {
      const p = w.player;
      if (--wait <= 0) {
        wait = skill.reactTicks;
        goalX = pickGoal(w, skill, rng);
      }
      const dx = goalX - p.x;
      const dy = homeY - p.y;
      w.input.targetX = null;
      w.input.targetY = null;
      w.input.x = Math.abs(dx) < 2 ? 0 : Math.sign(dx);
      w.input.y = Math.abs(dy) < 2 ? 0 : Math.sign(dy);
    },
  };
}

/** The x to stand at: under the lowest reachable good faller, shifted off any bad one about to land. */
function pickGoal(w: World, skill: BotSkill, rng: Rng): number {
  const p = w.player;
  let goal = p.x;
  let best = -Infinity;
  for (let i = 0; i < w.fallers.count; i++) {
    const f = w.fallers.items[i] as Faller;
    if (!f.active || f.kind !== 'good' || f.y > p.y) continue;
    // Reachable if the player can cover the sideways gap before it arrives.
    const eta = (p.y - f.y) / Math.max(1, f.vy);
    if (Math.abs(f.x - p.x) > eta * PLACEHOLDER.player.speed + p.r) continue;
    if (f.y > best) {
      best = f.y;
      goal = f.x + rng.range(-skill.aimNoise, skill.aimNoise);
    }
  }
  for (let i = 0; i < w.fallers.count; i++) {
    const f = w.fallers.items[i] as Faller;
    if (!f.active || f.kind !== 'bad' || f.y > p.y + p.r) continue;
    const eta = (p.y - f.y) / Math.max(1, f.vy);
    const clear = f.r + p.r + skill.margin;
    if (eta > skill.lookahead || Math.abs(f.x - goal) > clear) continue;
    // Step to whichever side has more room.
    goal = f.x + (f.x < WORLD_W / 2 ? clear + 2 : -clear - 2);
  }
  const m = PLACEHOLDER.player.margin;
  return goal < m ? m : goal > WORLD_W - m ? WORLD_W - m : goal;
}
