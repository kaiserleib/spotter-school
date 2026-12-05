// PLACEHOLDER GAME tunables. The first build wave deletes this file and adds the real
// content tables beside it. It shows the pattern: every number a system uses lives
// here as a typed const, so a balance pass only ever touches `src/content/`.
import type { FallerKind } from '../sim/types';

export interface FallerDef {
  sprite: string;
  radius: number;
  /** Points for catching it (good) — 0 for the ones that hurt. */
  score: number;
  /** Fall speed range at the start of a run, px/s. */
  speedMin: number;
  speedMax: number;
}

export const FALLERS: Readonly<Record<FallerKind, FallerDef>> = {
  good: { sprite: 'ph_star', radius: 6, score: 10, speedMin: 50, speedMax: 80 },
  bad: { sprite: 'ph_rock', radius: 6, score: 0, speedMin: 60, speedMax: 100 },
};

export const PLACEHOLDER = {
  startLives: 3,
  maxFallers: 64,
  player: {
    sprite: 'ph_player',
    radius: 6,
    /** px/s on keys and stick; the mouse target is chased at the same speed. */
    speed: 150,
    /** Slows over this many px when closing on a mouse target. */
    arrive: 8,
    /** Kept clear of the playfield edges, px. */
    margin: 8,
    startFromBottom: 60,
    /** Seconds of invulnerability after a hit. */
    invuln: 1,
  },
  spawn: {
    /** Seconds between fallers at the start of a run, and the floor it ramps down to. */
    intervalStart: 0.9,
    intervalMin: 0.25,
    /** Seconds of run time over which the interval and speeds ramp. */
    rampSeconds: 120,
    /** Speed multiplier reached at the end of the ramp. */
    speedMulMax: 2.2,
    /** Chance a faller is a bad one, at the start and at the end of the ramp. */
    badChanceStart: 0.3,
    badChanceEnd: 0.6,
    margin: 10,
  },
} as const;

/** 0..1 through the difficulty ramp at `runTime` seconds. */
export function rampAt(runTime: number): number {
  const k = runTime / PLACEHOLDER.spawn.rampSeconds;
  return k < 0 ? 0 : k > 1 ? 1 : k;
}
