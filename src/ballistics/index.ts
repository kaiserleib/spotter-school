// The trajectory solver. Pure: no world, no events, no DOM.
//
// STUB (T01 replaces the physics): `createSolver` below is a flat-fire approximation with
// an exponential velocity decay, good enough for the other tickets to build against and
// wrong by several tenths of a mil at long range. The exported names and shapes are the
// contract: T01 keeps them and puts a real point-mass solver with the G1 and G7 drag
// curves and an air-density model behind them.
import { REF_WIND } from '../content/grading';
import type { Rifle } from '../sim/types';

/** The bullet at one range. Linear numbers are in the rifle's unit system. */
export interface TrajectoryPoint {
  /** Yards or metres. */
  range: number;
  /** Height relative to the line of sight, inches or cm (negative = below). */
  drop: number;
  /** The come-up that puts the bullet on the line of sight here, mils (positive = dial up). */
  elev: number;
  /** Drift in the reference wind (`REF_WIND`) at full value, mils, always ≥ 0. */
  windRef: number;
  /** The same drift, inches or cm. */
  windRefLinear: number;
  /** Remaining velocity, fps or m/s. */
  vel: number;
  /** Remaining energy, ft·lb or joules. */
  energy: number;
  /** Time of flight, seconds. */
  tof: number;
}

export interface Solver {
  readonly rifle: Rifle;
  /** The bullet at any range from 0 to `maxRange`, interpolated from a fine table. */
  at(range: number): TrajectoryPoint;
  /** Points from `from` to `to` inclusive, every `step`. */
  table(from: number, to: number, step: number): TrajectoryPoint[];
  /** The furthest range `at` answers for: 1200 yards or metres. */
  readonly maxRange: number;
}

export const SOLVER_MAX_RANGE = 1200;

const YD_TO_M = 0.9144;
const IN_TO_M = 0.0254;
const FPS_TO_MS = 0.3048;
const G = 9.80665;
const GRAIN_TO_KG = 0.00006479891;
const J_TO_FTLB = 0.7375621;
const MPH_TO_MS = 0.44704;

/** STUB physics: see the note at the top of the file. */
export function createSolver(rifle: Rifle): Solver {
  const imp = rifle.system === 'imperial';
  const mv = rifle.mv * (imp ? FPS_TO_MS : 1);
  const sight = rifle.sightHeight * (imp ? IN_TO_M : 0.01);
  const toM = imp ? YD_TO_M : 1;
  const smallPerM = imp ? 1 / IN_TO_M : 100;
  const bc7 = rifle.drag === 'G7' ? rifle.bc : rifle.bc * 0.5;
  const k = 0.000228 / bc7;
  const wind = REF_WIND[rifle.system] * (imp ? MPH_TO_MS : 1);
  const tofAt = (x: number): number => (Math.exp(k * x) - 1) / (k * mv);
  const fallAt = (x: number): number => 0.5 * G * tofAt(x) ** 2;
  const zero = rifle.zero * toM;
  // Bore angle that puts the bullet on the line of sight at the zero range.
  const launch = (fallAt(zero) + sight) / zero;

  const at = (range: number): TrajectoryPoint => {
    const x = Math.max(0, Math.min(SOLVER_MAX_RANGE, range)) * toM;
    const tof = tofAt(x);
    const y = -sight + launch * x - fallAt(x);
    const drift = wind * (tof - x / mv);
    const v = mv * Math.exp(-k * x);
    const joules = 0.5 * rifle.weight * GRAIN_TO_KG * v * v;
    return {
      range,
      drop: y * smallPerM,
      elev: x > 0 ? (-y / x) * 1000 : 0,
      windRef: x > 0 ? (drift / x) * 1000 : 0,
      windRefLinear: drift * smallPerM,
      vel: v / (imp ? FPS_TO_MS : 1),
      energy: imp ? joules * J_TO_FTLB : joules,
      tof,
    };
  };
  return {
    rifle,
    at,
    table(from, to, step) {
      const out: TrajectoryPoint[] = [];
      for (let r = from; r <= to + 1e-9; r += step) out.push(at(r));
      return out;
    },
    maxRange: SOLVER_MAX_RANGE,
  };
}

/** The crosswind share of a wind from `clock` o'clock: 0 at 12 and 6, 1 at 3 and 9. Always ≥ 0. */
export function clockFactor(clock: number): number {
  return Math.abs(Math.sin((clock * Math.PI) / 6));
}

/** Which way to hold for a wind from `clock`: 1 right (wind from the right), -1 left, 0 none. */
export function clockSide(clock: number): -1 | 0 | 1 {
  const h = ((clock % 12) + 12) % 12;
  return h === 0 || h === 6 ? 0 : h < 6 ? 1 : -1;
}

/**
 * The hold for a called wind, mils, signed (+ = hold right). Drift is taken as
 * proportional to the crosswind: `windRef × speed / REF_WIND × clockFactor`. This is THE
 * right answer everywhere in the app, so the card and the grading can't disagree.
 */
export function windHold(solver: Solver, range: number, speed: number, clock: number): number {
  const ref = REF_WIND[solver.rifle.system];
  return solver.at(range).windRef * (speed / ref) * clockFactor(clock) * clockSide(clock);
}
