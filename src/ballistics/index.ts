// The trajectory solver. Pure: no world, no events, no DOM.
//
// A point-mass integration with the standard G1 and G7 drag curves (drag.ts), an air
// model from temperature, pressure and humidity (air.ts) and RK4 in SI units (solve.ts).
// No spin drift, Coriolis, aerodynamic jump or range wind. The exported names and shapes
// here are a contract.
import { REF_WIND } from '../content/grading';
import type { Rifle } from '../sim/types';
import { energyJ, solveTable, TABLE_STEP } from './solve';
import { unitScale } from './units';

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

/** Integrates the rifle's trajectory once, every 5 range units to 1200; `at` interpolates. */
export function createSolver(rifle: Rifle): Solver {
  const u = unitScale(rifle.system);
  const raw = solveTable(rifle, SOLVER_MAX_RANGE);
  const n = raw.n;
  const drop = new Float64Array(n);
  const elev = new Float64Array(n);
  const windRef = new Float64Array(n);
  const windLinear = new Float64Array(n);
  const vel = new Float64Array(n);
  const energy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    // Past where a spent bullet stopped, every column holds its last real value.
    const x = Math.min(i, raw.reach) * TABLE_STEP * u.range;
    const y = raw.y[i] as number;
    const drift = raw.drift[i] as number;
    const v = raw.vel[i] as number;
    drop[i] = y / u.small;
    // At the muzzle the angle to the line of sight has no meaning: the contract says 0.
    elev[i] = i > 0 ? (-y / x) * 1000 : 0;
    windRef[i] = i > 0 ? (drift / x) * 1000 : 0;
    windLinear[i] = drift / u.small;
    vel[i] = v / u.vel;
    energy[i] = energyJ(rifle.weight, v) * u.energyFromJ;
  }
  const tof = raw.tof;

  const at = (range: number): TrajectoryPoint => {
    const r = Math.max(0, Math.min(SOLVER_MAX_RANGE, range));
    const pos = r / TABLE_STEP;
    const i = Math.min(n - 2, Math.floor(pos));
    const t = pos - i;
    const mix = (a: Float64Array): number =>
      (a[i] as number) + ((a[i + 1] as number) - (a[i] as number)) * t;
    return {
      range,
      drop: mix(drop),
      elev: mix(elev),
      windRef: mix(windRef),
      windRefLinear: mix(windLinear),
      vel: mix(vel),
      energy: mix(energy),
      tof: mix(tof),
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
