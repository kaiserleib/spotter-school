import { createSolver, type Solver } from '../ballistics';
import { lessonById, STRIKES } from '../content/course';
import { STANDARD_TARGET_SIZE } from '../content/grading';
import { ITEM_COUNT } from '../content/items';
import { DEFAULT_RIFLE } from '../content/loads';
import { EventBus, type GameEvents } from '../engine/events';
import { createRng, type Rng } from '../engine/rng';
import type { Renderer } from '../gfx/renderer';
import type {
  EntityId,
  Intent,
  Lesson,
  LessonSpec,
  Memory,
  Rifle,
  Said,
  Shot,
  Truth,
} from './types';

/** play: the string is live. over: it has ended and the scene is about to show results. */
export type Phase = 'play' | 'over';

export interface RunState {
  seed: string;
  /** XP earned so far in this string. */
  score: number;
  /** Misses left: 3 at the start of a Qualification, 0 in strings that have none. */
  lives: number;
  /** Seconds of play in this string. Written by the director. */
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
  /** Cheat: misses don't count (`?god`, god bots, ad capture). */
  god: boolean;
  run: RunState;
  nextId(): EntityId;
  /** Today's day number (local days since the epoch). Injected, so the sim never reads a clock. */
  today: number;
  /**
   * The player answers angle steps (`elev`, `windTyped`) on a turret instead of the pad.
   * Written like `input` (GameScene from the settings, a bot's harness, a test); the shot
   * module reads it when a step is asked.
   */
  turrets: boolean;
  /**
   * INPUT is BOTH: an angle step has a turret and the number keys together, and either
   * answers it. Stronger than `turrets`. Written and read like `turrets`.
   */
  both: boolean;
  /**
   * The TARGET SIZE setting: how big a gauge bar is across, mils. Written like `turrets`;
   * the lesson module reads it when it makes a question.
   */
  targetSize: number;
  /** The rifle this string is shot with. Read-only for the whole run. */
  rifle: Rifle;
  /** The rifle's trajectory. Read-only. */
  solver: Solver;
  /** The question in progress. Written only by the shot module. */
  shot: Shot;
  /** The string in progress. Written only by the lesson module. */
  lesson: Lesson;
  /** Working copy of the player's memory; the lesson module applies grades to it. */
  memory: Memory;
}

export interface System {
  name: string;
  update(w: World, dt: number): void;
}

export interface DrawLayer {
  name: string;
  /** scope 0, bezel 10, mirage 50, card 60, pad 65, fx 70, juice 75, cease-fire 90, fx overlay 95, hud 100 */
  z: number;
  draw(w: World, r: Renderer, alpha: number): void;
}

export interface WorldOptions {
  seed?: string;
  god?: boolean;
  /** Lesson id from `content/course.ts`; default the first lesson. */
  lessonId?: string;
  /** Overrides the lesson table's spec (Cold Bore's pool and length come from the save). */
  spec?: LessonSpec;
  /** The saved memory; copied. Default: a new player's. */
  memory?: Memory;
  /** Default 0. */
  today?: number;
  /** The active rifle profile; copied. Default: `DEFAULT_RIFLE`. */
  rifle?: Rifle;
  /** Angle steps are dialed on a turret. Default false: the pad. */
  turrets?: boolean;
  /** Angle steps have a turret and the number keys together. Default false. */
  both?: boolean;
  /** How big a gauge bar is across, mils. Default `STANDARD_TARGET_SIZE`. */
  targetSize?: number;
}

export const DEFAULT_SEED = 'seed';

/** A new player's memory: every item at strength 0. */
export function createMemory(): Memory {
  const zeros = (): number[] => new Array<number>(ITEM_COUNT).fill(0);
  return { strength: zeros(), due: zeros(), seen: zeros(), wrong: zeros() };
}

/** A deep copy, padded or cut to ITEM_COUNT. */
export function copyMemory(m: Memory): Memory {
  const out = createMemory();
  for (let i = 0; i < ITEM_COUNT; i++) {
    out.strength[i] = m.strength[i] ?? 0;
    out.due[i] = m.due[i] ?? 0;
    out.seen[i] = m.seen[i] ?? 0;
    out.wrong[i] = m.wrong[i] ?? 0;
  }
  return out;
}

export function copyRifle(r: Rifle): Rifle {
  return { ...r, scope: { ...r.scope } };
}

export const emptyTruth = (): Truth => ({
  range: 0,
  elev: 0,
  wind: 0,
  reading: 0,
  clockValue: 0,
  clockHold: 0,
  holdX: 0,
  holdY: 0,
});

export const emptySaid = (): Said => ({
  range: NaN,
  elev: NaN,
  wind: NaN,
  reading: NaN,
  clockValue: NaN,
  clockHold: NaN,
  aimX: NaN,
  aimY: NaN,
});

function createShot(): Shot {
  return {
    phase: 'idle',
    phaseT: 0,
    q: null,
    truth: emptyTruth(),
    step: 0,
    entry: '',
    side: 1,
    dial: false,
    clicks: 0,
    both: false,
    typed: false,
    aimX: 0,
    aimY: 0,
    zoom: 1,
    said: emptySaid(),
    dialed: 0,
    tof: 0,
    grade: null,
    count: 0,
  };
}

function createLesson(spec: LessonSpec): Lesson {
  return {
    spec,
    shots: 0,
    hits: 0,
    maxStrikes: spec.kind === 'test' ? STRIKES : 0,
    cardOpen: spec.kind === 'open',
    peeked: false,
    streak: 0,
    bestStreak: 0,
    promoted: 0,
    misses: [],
    ceasedFire: false,
    stage: { n: 0, shots: 0, hits: 0, timeLeft: 0 },
    coldBore: null,
    cleared: 0,
  };
}

export function createWorld(opts: WorldOptions = {}): World {
  const seed = opts.seed ?? DEFAULT_SEED;
  const spec = opts.spec ?? lessonById(opts.lessonId);
  const lesson = createLesson(spec);
  const rifle = copyRifle(opts.rifle ?? DEFAULT_RIFLE);
  let id = 0;
  return {
    tick: 0,
    time: 0,
    rng: createRng(seed),
    events: new EventBus<GameEvents>(),
    input: {
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      action: false,
      cmd: null,
      dragX: 0,
      dragY: 0,
      clicks: 0,
    },
    phase: 'play',
    god: opts.god ?? false,
    run: { seed, score: 0, lives: lesson.maxStrikes, time: 0 },
    nextId: () => ++id,
    today: opts.today ?? 0,
    turrets: opts.turrets ?? false,
    both: opts.both ?? false,
    targetSize: opts.targetSize ?? STANDARD_TARGET_SIZE,
    rifle,
    solver: createSolver(rifle),
    shot: createShot(),
    lesson,
    memory: opts.memory ? copyMemory(opts.memory) : createMemory(),
  };
}
