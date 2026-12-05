// The point-mass trajectory: three degrees of freedom, integrated in SI with RK4.
//
// Axes: x downrange along the level line of sight, y up, z to the shooter's right. The
// bullet leaves the bore `sightHeight` below the line of sight. Range is the independent
// variable, so every table entry falls exactly on a step and nothing is interpolated here.
import { REF_WIND } from '../content/grading';
import type { Rifle } from '../sim/types';
import { airFor } from './air';
import { dragCoefficient } from './drag';
import { G, GRAIN_TO_KG, LB_IN2_TO_KG_M2, unitScale } from './units';

/** Range units between table entries. */
export const TABLE_STEP = 5;
/**
 * RK4 steps per table entry. At 2 (about 2.3 m a step) halving the step moves the
 * 1000-yard come-up by far less than 0.005 mil (solve.test.ts measures it).
 */
export const SUBSTEPS = 2;

/**
 * Below this forward speed, or falling steeper than 45°, the bullet is taken as spent:
 * stepping in range would divide by a vanishing vx. Only absurd profiles get here inside
 * 1200 (a 500 fps pellet), and the rest of their table repeats the last real entry.
 */
const MIN_FORWARD_SPEED = 5;

/** One column per quantity, SI, one entry every `TABLE_STEP` range units from 0. */
export interface RawTable {
  /** Entries: maxRange / TABLE_STEP + 1. */
  n: number;
  /** Height relative to the line of sight, m. */
  y: Float64Array;
  /** Sideways displacement in the reference crosswind, m, ≥ 0. */
  drift: Float64Array;
  /** Speed, m/s. */
  vel: Float64Array;
  /** Time of flight, s. */
  tof: Float64Array;
  /** Bore angle above the line of sight, radians. */
  bore: number;
  /** The last entry the bullet really reached; later ones repeat it. `n - 1` for any real rifle. */
  reach: number;
}

// State: y, z, vx, vy, vz, t. Scratch arrays, reused across calls: the solver is
// synchronous and single-threaded.
const S = new Float64Array(6);
const TMP = new Float64Array(6);
const K1 = new Float64Array(6);
const K2 = new Float64Array(6);
const K3 = new Float64Array(6);
const K4 = new Float64Array(6);
const KEEP = new Float64Array(6);

interface Flight {
  model: Rifle['drag'];
  /** ρ·π / (8·BC), with BC in kg/m²: multiply by Cd·v² for the deceleration. */
  k: number;
  sound: number;
  /** Air velocity along z, m/s. */
  wind: number;
}

/** d(state)/dx: the time derivatives divided by vx. */
function deriv(f: Flight, s: Float64Array, out: Float64Array): void {
  const vx = s[2] as number;
  const vy = s[3] as number;
  const rz = (s[4] as number) - f.wind;
  const speed = Math.sqrt(vx * vx + vy * vy + rz * rz);
  const drag = (f.k * dragCoefficient(f.model, speed / f.sound) * speed) / vx;
  out[0] = vy / vx;
  out[1] = (s[4] as number) / vx;
  out[2] = -drag * vx;
  out[3] = -drag * vy - G / vx;
  out[4] = -drag * rz;
  out[5] = 1 / vx;
}

function step(f: Flight, h: number): void {
  deriv(f, S, K1);
  for (let i = 0; i < 6; i++) TMP[i] = (S[i] as number) + 0.5 * h * (K1[i] as number);
  deriv(f, TMP, K2);
  for (let i = 0; i < 6; i++) TMP[i] = (S[i] as number) + 0.5 * h * (K2[i] as number);
  deriv(f, TMP, K3);
  for (let i = 0; i < 6; i++) TMP[i] = (S[i] as number) + h * (K3[i] as number);
  deriv(f, TMP, K4);
  for (let i = 0; i < 6; i++) {
    S[i] =
      (S[i] as number) +
      (h / 6) *
        ((K1[i] as number) + 2 * (K2[i] as number) + 2 * (K3[i] as number) + (K4[i] as number));
  }
}

function launch(mv: number, sight: number, bore: number): void {
  S[0] = -sight;
  S[1] = 0;
  S[2] = mv * Math.cos(bore);
  S[3] = mv * Math.sin(bore);
  S[4] = 0;
  S[5] = 0;
}

function spent(): boolean {
  const vx = S[2] as number;
  return !(vx > MIN_FORWARD_SPEED) || Math.abs(S[3] as number) > vx;
}

/** Height at `range` metres for a bore angle, or NaN if the bullet never gets there. */
function heightAt(f: Flight, mv: number, sight: number, bore: number, range: number): number {
  const steps = Math.max(8, Math.ceil(range / 2));
  const h = range / steps;
  launch(mv, sight, bore);
  for (let i = 0; i < steps; i++) {
    step(f, h);
    if (spent()) return NaN;
  }
  return S[0] as number;
}

/**
 * The whole trajectory for a rifle, to `maxRange` range units. `substeps` is exposed so a
 * test can halve the step.
 */
export function solveTable(rifle: Rifle, maxRange: number, substeps = SUBSTEPS): RawTable {
  const u = unitScale(rifle.system);
  const air = airFor(rifle);
  const mv = rifle.mv * u.vel;
  const sight = rifle.sightHeight * u.small;
  const zero = rifle.zero * u.range;
  const still: Flight = {
    model: rifle.drag,
    k: (air.density * Math.PI) / (8 * rifle.bc * LB_IN2_TO_KG_M2),
    sound: air.sound,
    wind: 0,
  };

  // The bore angle that puts the bullet on the line of sight at the zero range. The miss
  // at the zero is very nearly linear in the angle, so this converges in a few passes.
  let bore = 0;
  for (let i = 0; i < 20; i++) {
    const miss = heightAt(still, mv, sight, bore, zero);
    if (Number.isNaN(miss)) break;
    bore -= miss / zero;
    if (Math.abs(miss) < 1e-9) break;
  }

  const n = Math.round(maxRange / TABLE_STEP) + 1;
  const table: RawTable = {
    n,
    y: new Float64Array(n),
    drift: new Float64Array(n),
    vel: new Float64Array(n),
    tof: new Float64Array(n),
    bore,
    reach: n - 1,
  };
  const h = (TABLE_STEP * u.range) / substeps;

  // Elevation in still air.
  table.reach = fly(still, mv, sight, bore, h, substeps, n, (i) => {
    table.y[i] = S[0] as number;
    table.vel[i] = Math.hypot(S[2] as number, S[3] as number);
    table.tof[i] = S[5] as number;
  });
  // The same shot with the reference wind blowing across it.
  const windy: Flight = { ...still, wind: REF_WIND[rifle.system] * u.wind };
  fly(windy, mv, sight, bore, h, substeps, n, (i) => {
    table.drift[i] = Math.abs(S[1] as number);
  });
  return table;
}

function fly(
  f: Flight,
  mv: number,
  sight: number,
  bore: number,
  h: number,
  substeps: number,
  n: number,
  record: (i: number) => void,
): number {
  launch(mv, sight, bore);
  record(0);
  let reach = n - 1;
  for (let i = 1; i < n; i++) {
    if (reach === n - 1) {
      KEEP.set(S);
      for (let j = 0; j < substeps; j++) {
        step(f, h);
        if (spent()) {
          // Back to the last entry: that state is what the rest of the table records.
          S.set(KEEP);
          reach = i - 1;
          break;
        }
      }
    }
    record(i);
  }
  return reach;
}

/** Kinetic energy, joules. */
export function energyJ(weightGr: number, vel: number): number {
  return 0.5 * weightGr * GRAIN_TO_KG * vel * vel;
}
