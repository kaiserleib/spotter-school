// Headless runs: the sim modules only, a bot on the controls, no DOM. Used by the
// smoke, playthrough and balance tests here.
import type { GameEvents } from '../../src/engine/events';
import { createHeadlessGame, type Game } from '../../src/game/game';
import { startRun } from '../../src/game/lesson';
import type { LessonSpec, Memory, Rifle } from '../../src/sim/types';
import type { World, WorldOptions } from '../../src/sim/world';
import type { Bot } from './bots';

export const DT = 1 / 60;

/** Every event type, so a run's log and hash cover all of them. Append with GameEvents. */
export const EVENT_TYPES: readonly (keyof GameEvents)[] = [
  'runStarted',
  'scoreChanged',
  'lifeLost',
  'runOver',
  'questionAsked',
  'stepAsked',
  'entryChanged',
  'stepAnswered',
  'zoomChanged',
  'shotFired',
  'shotLanded',
  'questionGraded',
  'questionOver',
  'itemGraded',
  'cardToggled',
  'lessonProgress',
  'mirageSays',
  'ceaseFire',
  'stageOver',
  'songRequested',
  'sfx',
  'shake',
  'hitstop',
  'haptic',
  'toast',
  'pauseRequested',
];

/** Too frequent to be worth reading in a log (still hashed). */
const NOISY = new Set<keyof GameEvents>(['sfx', 'shake', 'hitstop', 'haptic', 'entryChanged']);

export interface LoggedEvent {
  tick: number;
  type: keyof GameEvents;
  /** Payload snapshot, serialized at emit time. */
  data: string;
}

/** victory: the lesson was finished. death: cease-fire. timeout: still going when time ran out. */
export type Outcome = 'victory' | 'death' | 'timeout';

export interface SimResult {
  outcome: Outcome;
  /** Lesson time at the end, seconds. */
  endT: number;
  ticks: number;
}

export interface RunStats {
  seed: string;
  bot: string;
  /** XP earned. */
  score: number;
  /** Strikes taken. */
  livesLost: number;
  /** Questions graded, and how many were right. */
  shots: number;
  hits: number;
}

export interface SimRun {
  /** Readable log (noisy events left out). */
  events: LoggedEvent[];
  /** FNV-1a over every event plus the final world state: equal for equal seed and bot. */
  hash: string;
  /** The player's memory at the end of the lesson. */
  memory: Memory;
  /** The world as the run left it (for `summarize`, and probes). */
  world: World;
  result: SimResult;
  stats: RunStats;
}

export interface SimOptions {
  /** Start with this many shots already counted (the `?t=` hook). */
  startT?: number;
  /** Lesson id; default the first lesson. */
  lessonId?: string;
  /** Overrides the table's spec (Cold Bore's plan, as GameScene passes it). */
  spec?: LessonSpec;
  /** The player's memory going in; default a new player's. */
  memory?: Memory;
  today?: number;
  /** The rifle; default `DEFAULT_RIFLE`. */
  rifle?: Rifle;
  /** Angle steps are dialed on the turrets (the INPUT setting); default the pad. */
  turrets?: boolean;
  /** Angle steps have a turret and the number keys together (INPUT set to BOTH). */
  both?: boolean;
  /** The TARGET SIZE setting, mils; default the standard gauge bar. */
  targetSize?: number;
  /** Called after every tick (for test probes). */
  onTick?: (w: World) => void;
}

/** Builds a game exactly as GameScene.enter does, minus input, fx, HUD and audio. */
export function createSimGame(seed: string, opts: SimOptions = {}): Game {
  const game = createHeadlessGame(worldOptions(seed, opts));
  startRun(game.world, opts.startT ?? 0);
  return game;
}

/** The world of a fresh sim game, for tests that only inspect the starting state. */
export function createSimWorld(seed: string, opts: SimOptions = {}): World {
  return createSimGame(seed, opts).world;
}

function worldOptions(seed: string, o: SimOptions): WorldOptions {
  return {
    seed,
    lessonId: o.lessonId,
    spec: o.spec,
    memory: o.memory,
    today: o.today,
    rifle: o.rifle,
    turrets: o.turrets,
    both: o.both,
    targetSize: o.targetSize,
  };
}

const FNV_OFFSET = 0x811c9dc5;
function fnv(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Plays one lesson until `runOver`, or for `seconds` of sim time, whichever is first.
 * `game.world.memory` afterwards is the player's memory coming out (returned as `memory`).
 */
export function runSim(seed: string, bot: Bot, seconds: number, opts: SimOptions = {}): SimRun {
  // Listeners go on before the run starts, so the log opens with `runStarted`.
  const game = createHeadlessGame(worldOptions(seed, opts));
  const w = game.world;
  const events: LoggedEvent[] = [];
  const stats: RunStats = {
    seed,
    bot: bot.name,
    score: 0,
    livesLost: 0,
    shots: 0,
    hits: 0,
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
    opts.onTick?.(w);
  }
  stats.score = w.run.score;
  stats.shots = w.lesson.shots;
  stats.hits = w.lesson.hits;
  hash = fnv(
    hash,
    `${w.tick}|${w.run.score}|${w.run.lives}|${w.lesson.shots}|${w.lesson.hits}|${w.shot.count}`,
  );
  return {
    events,
    hash: hash.toString(16).padStart(8, '0'),
    memory: w.memory,
    world: w,
    result: {
      outcome: over === null ? 'timeout' : over ? 'victory' : 'death',
      endT: w.run.time,
      ticks,
    },
    stats,
  };
}
