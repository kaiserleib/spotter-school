// Headless runs: the sim modules only, a bot on the controls, no DOM. Used by the
// smoke test here and by balance and playthrough tests the integration ticket adds.
import type { GameEvents } from '../../src/engine/events';
import { createHeadlessGame, type Game } from '../../src/game/game';
import { startRun } from '../../src/game/placeholder';
import type { World } from '../../src/sim/world';
import type { Bot } from './bots';

export const DT = 1 / 60;

/** Every event type, so a run's log and hash cover all of them. Append with GameEvents. */
export const EVENT_TYPES: readonly (keyof GameEvents)[] = [
  'fallerCaught',
  'playerHit',
  'runStarted',
  'scoreChanged',
  'lifeLost',
  'runOver',
  'songRequested',
  'sfx',
  'shake',
  'hitstop',
  'haptic',
  'toast',
  'pauseRequested',
];

/** Too frequent to be worth reading in a log (still hashed). */
const NOISY = new Set<keyof GameEvents>(['sfx', 'shake', 'hitstop', 'haptic']);

export interface LoggedEvent {
  tick: number;
  type: keyof GameEvents;
  /** Payload snapshot, serialized at emit time. */
  data: string;
}

export type Outcome = 'victory' | 'death' | 'timeout';

export interface SimResult {
  outcome: Outcome;
  /** Run time at the end, seconds. */
  endT: number;
  ticks: number;
}

export interface RunStats {
  seed: string;
  bot: string;
  score: number;
  livesLost: number;
  caught: number;
  peakFallers: number;
  /** Spawns refused by a full pool: should stay 0. */
  droppedSpawns: number;
}

export interface SimRun {
  /** Readable log (noisy events left out). */
  events: LoggedEvent[];
  /** FNV-1a over every event plus the final world state: equal for equal seed and bot. */
  hash: string;
  result: SimResult;
  stats: RunStats;
}

export interface SimOptions {
  /** Start this many seconds into the run (the `?t=` hook). */
  startT?: number;
  /** Called after every tick (for test probes). */
  onTick?: (w: World) => void;
}

/** Builds a game exactly as GameScene.enter does, minus input, fx, HUD and audio. */
export function createSimGame(seed: string, opts: SimOptions = {}): Game {
  const game = createHeadlessGame({ seed });
  startRun(game.world, opts.startT ?? 0);
  return game;
}

/** The world of a fresh sim game, for tests that only inspect the starting state. */
export function createSimWorld(seed: string, opts: SimOptions = {}): World {
  return createSimGame(seed, opts).world;
}

const FNV_OFFSET = 0x811c9dc5;
function fnv(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Plays one run until `runOver`, or for `seconds` of sim time, whichever is first. */
export function runSim(seed: string, bot: Bot, seconds: number, opts: SimOptions = {}): SimRun {
  // Listeners go on before the run starts, so the log opens with `runStarted`.
  const game = createHeadlessGame({ seed });
  const w = game.world;
  const events: LoggedEvent[] = [];
  const stats: RunStats = {
    seed,
    bot: bot.name,
    score: 0,
    livesLost: 0,
    caught: 0,
    peakFallers: 0,
    droppedSpawns: 0,
  };
  let hash = FNV_OFFSET;
  let over: boolean | null = null;
  for (const type of EVENT_TYPES) {
    w.events.on(type, (payload: unknown) => {
      const data = JSON.stringify(payload);
      hash = fnv(hash, `${w.tick}|${type}|${data}`);
      if (!NOISY.has(type)) events.push({ tick: w.tick, type, data });
    });
  }
  w.events.on('lifeLost', () => stats.livesLost++);
  w.events.on('fallerCaught', () => stats.caught++);
  w.events.on('runOver', (e) => {
    over = e.victory;
  });

  startRun(w, opts.startT ?? 0);
  w.god = bot.god;
  bot.start(w);
  const limit = Math.round(seconds / DT);
  let ticks = 0;
  while (ticks < limit && over === null) {
    bot.decide(w);
    game.step(DT);
    ticks++;
    if (w.fallers.count > stats.peakFallers) stats.peakFallers = w.fallers.count;
    opts.onTick?.(w);
  }
  stats.score = w.run.score;
  stats.droppedSpawns = w.fallers.droppedSpawns;
  hash = fnv(hash, `${w.tick}|${w.run.score}|${w.run.lives}|${w.player.x}|${w.player.y}`);
  return {
    events,
    hash: hash.toString(16).padStart(8, '0'),
    result: {
      outcome: over === null ? 'timeout' : over ? 'victory' : 'death',
      endT: w.run.time,
      ticks,
    },
    stats,
  };
}
