import { PLACEHOLDER } from '../content/placeholder';
import { EventBus, type GameEvents } from '../engine/events';
import { Pool } from '../engine/pool';
import { createRng, type Rng } from '../engine/rng';
import type { Renderer } from '../gfx/renderer';
import { WORLD_H, WORLD_W, type EntityId, type Faller, type Intent, type Player } from './types';

/** play: the run is live. over: it has ended and the scene is about to show results. */
export type Phase = 'play' | 'over';

export interface RunState {
  seed: string;
  score: number;
  lives: number;
  /**
   * Seconds of play in this run: the clock difficulty and scripts read. The dev
   * "jump to moment" hook (`?t=`) sets it, so derive pacing from it, not from `world.time`.
   */
  time: number;
}

export interface World {
  tick: number;
  /** Seconds since the world was created. */
  time: number;
  /** The ONLY randomness source in the sim. */
  rng: Rng;
  events: EventBus<GameEvents>;
  /** Written before systems run. */
  input: Intent;
  phase: Phase;
  /** Cheat: the player can't be hurt (`?god`, god bots, ad capture). */
  god: boolean;
  run: RunState;
  nextId(): EntityId;
  // --- PLACEHOLDER GAME: the first build wave replaces these with the real entities. ---
  player: Player;
  fallers: Pool<Faller>;
}

export interface System {
  name: string;
  update(w: World, dt: number): void;
}

export interface DrawLayer {
  name: string;
  /** background 0, entities 40, player 60, fx 70, stick 90, fx overlay 95, hud 100 */
  z: number;
  draw(w: World, r: Renderer, alpha: number): void;
}

export interface WorldOptions {
  seed?: string;
  god?: boolean;
}

export const DEFAULT_SEED = 'seed';

export function createWorld(opts: WorldOptions = {}): World {
  const seed = opts.seed ?? DEFAULT_SEED;
  let id = 0;
  const body = { active: false, id: 0, x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0 };
  const px = WORLD_W / 2;
  const py = WORLD_H - PLACEHOLDER.player.startFromBottom;
  return {
    tick: 0,
    time: 0,
    rng: createRng(seed),
    events: new EventBus<GameEvents>(),
    input: { x: 0, y: 0, targetX: null, targetY: null, action: false },
    phase: 'play',
    god: opts.god ?? false,
    run: { seed, score: 0, lives: PLACEHOLDER.startLives, time: 0 },
    nextId: () => ++id,
    player: {
      ...body,
      active: true,
      x: px,
      y: py,
      prevX: px,
      prevY: py,
      r: PLACEHOLDER.player.radius,
      invulnT: 0,
    },
    fallers: new Pool<Faller>('fallers', PLACEHOLDER.maxFallers, () => ({
      ...body,
      r: 0,
      kind: 'good',
      t: 0,
    })),
  };
}
