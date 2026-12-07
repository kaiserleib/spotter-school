import { describe, expect, it } from 'vitest';
import { REF_WIND } from '../content/grading';
import { DEFAULT_RIFLE, LOADS, rifleFromLoad } from '../content/loads';
import type { Rifle } from '../sim/types';
import {
  clockFactor,
  clockSide,
  createSolver,
  SOLVER_MAX_RANGE,
  windHold,
  type TrajectoryPoint,
} from './index';
import { solveTable, SUBSTEPS } from './solve';
import { FT_TO_M, G, IN_TO_M, YD_TO_M } from './units';

function load(id: string): Rifle {
  const preset = LOADS.find((l) => l.id === id);
  if (!preset) throw new Error(`no load ${id}`);
  return rifleFromLoad(preset);
}

/** The same rifle and air as an imperial profile, entered in metric. */
function inMetric(r: Rifle): Rifle {
  return {
    ...r,
    system: 'metric',
    mv: r.mv * FT_TO_M,
    sightHeight: r.sightHeight * 2.54,
    zero: r.zero * YD_TO_M,
    temp: ((r.temp - 32) * 5) / 9,
    pressure: r.pressure * 33.86389,
    altitude: r.altitude * FT_TO_M,
  };
}

describe('physics', () => {
  it('with no drag the drop is the vacuum parabola', () => {
    const rifle: Rifle = { ...DEFAULT_RIFLE, bc: 1e9 };
    const s = createSolver(rifle);
    const v = rifle.mv * FT_TO_M;
    const sight = rifle.sightHeight * IN_TO_M;
    const zero = rifle.zero * YD_TO_M;
    for (const range of [300, 600, 1000, 1200]) {
      const x = range * YD_TO_M;
      // A parabola through (0, -sight) and (zero, 0), flat-fire (cos² of the bore angle is 1).
      const y = -sight + (sight * x) / zero + (G / (2 * v * v)) * x * (zero - x);
      const p = s.at(range);
      expect(p.drop / (y / IN_TO_M)).toBeCloseTo(1, 3);
      expect(Math.abs(p.drop / (y / IN_TO_M) - 1)).toBeLessThan(0.001);
      expect(p.vel / rifle.mv).toBeCloseTo(1, 3);
      expect(p.tof / (x / v)).toBeCloseTo(1, 3);
      // No drag, no lag, no drift.
      expect(p.windRef).toBeLessThan(0.001);
    }
  });

  it('is zeroed at the zero range, whatever it is', () => {
    expect(Math.abs(createSolver(DEFAULT_RIFLE).at(100).elev)).toBeLessThan(0.02);
    expect(Math.abs(createSolver({ ...DEFAULT_RIFLE, zero: 200 }).at(200).elev)).toBeLessThan(0.02);
    expect(Math.abs(createSolver({ ...DEFAULT_RIFLE, zero: 25 }).at(25).elev)).toBeLessThan(0.02);
    // A zero between table entries is still exact in the integration; the table's linear
    // interpolation is what is left.
    expect(Math.abs(createSolver({ ...DEFAULT_RIFLE, zero: 273 }).at(273).elev)).toBeLessThan(0.02);
  });

  it('starts at the bore, below the line of sight, with elev 0', () => {
    const p = createSolver(DEFAULT_RIFLE).at(0);
    expect(p.elev).toBe(0);
    expect(p.windRef).toBe(0);
    expect(p.drop).toBeCloseTo(-DEFAULT_RIFLE.sightHeight, 9);
    expect(p.vel).toBeCloseTo(DEFAULT_RIFLE.mv, 6);
    expect(p.tof).toBe(0);
    // 140 gr at 2710 fps is 2283 ft·lb by the usual w·v²/450437.
    expect(p.energy / ((140 * 2710 * 2710) / 450437)).toBeCloseTo(1, 3);
  });

  it('denser air means more drop, thinner air less', () => {
    const at1000 = (over: Partial<Rifle>): number =>
      createSolver({ ...DEFAULT_RIFLE, ...over }).at(1000).elev;
    const standard = at1000({});
    expect(at1000({ temp: 0 })).toBeGreaterThan(standard + 0.2);
    expect(at1000({ temp: 100 })).toBeLessThan(standard - 0.2);
    expect(at1000({ pressure: 31 })).toBeGreaterThan(standard + 0.05);
    expect(at1000({ pressure: 25 })).toBeLessThan(standard - 0.3);
    expect(at1000({ airBy: 'altitude', altitude: 5000 })).toBeLessThan(standard - 0.3);
    expect(at1000({ airBy: 'altitude', altitude: 10000 })).toBeLessThan(
      at1000({ airBy: 'altitude', altitude: 5000 }),
    );
    // The field that is not chosen by `airBy` is ignored.
    expect(at1000({ altitude: 9000 })).toBe(standard);
    expect(at1000({ airBy: 'altitude', altitude: 0, pressure: 20 })).toBeCloseTo(standard, 2);
  });

  it('humidity barely matters', () => {
    const dry = createSolver({ ...DEFAULT_RIFLE, humidity: 0 }).at(1000).elev;
    const wet = createSolver({ ...DEFAULT_RIFLE, humidity: 100 }).at(1000).elev;
    expect(wet).toBeLessThan(dry);
    expect(dry - wet).toBeLessThan(0.1);
    const hotDry = createSolver({ ...DEFAULT_RIFLE, temp: 100, humidity: 0 }).at(1000).elev;
    const hotWet = createSolver({ ...DEFAULT_RIFLE, temp: 100, humidity: 100 }).at(1000).elev;
    // Hot air holds several times the water: at 100 °F the whole swing is just over a click.
    expect(hotDry - hotWet).toBeLessThan(0.15);
  });

  it.each(LOADS.map((l) => l.id))('%s agrees entered in imperial and in metric', (id) => {
    const imperial = createSolver(load(id));
    const metric = createSolver(inMetric(load(id)));
    for (const yards of [100, 300, 500, 800, 1000, 1200]) {
      const a = imperial.at(yards);
      const b = metric.at(yards * YD_TO_M);
      expect(Math.abs(a.elev - b.elev)).toBeLessThan(0.02);
      expect(b.drop / 2.54).toBeCloseTo(a.drop, 0);
      expect(b.vel / FT_TO_M / a.vel).toBeCloseTo(1, 3);
      expect(b.energy * 0.7375621).toBeCloseTo(a.energy, 0);
      expect(b.tof).toBeCloseTo(a.tof, 3);
      // 4 m/s against 10 mph: drift is proportional to the crosswind.
      const scale = 4 / (REF_WIND.imperial * 0.44704);
      expect(Math.abs(b.windRef - a.windRef * scale)).toBeLessThan(0.02);
      // 1 mil at 1 m is 0.1 cm. Loose, because these ranges fall between table entries.
      expect(b.windRefLinear / (b.windRef * yards * YD_TO_M * 0.1)).toBeCloseTo(1, 2);
    }
  });

  it.each(LOADS.map((l) => l.id))('%s: monotone columns and consistent units', (id) => {
    const points = createSolver(load(id)).table(0, SOLVER_MAX_RANGE, 5);
    expect(points).toHaveLength(241);
    for (let i = 1; i < points.length; i++) {
      const p = points[i] as TrajectoryPoint;
      const q = points[i - 1] as TrajectoryPoint;
      expect(p.vel).toBeLessThan(q.vel);
      expect(p.energy).toBeLessThan(q.energy);
      expect(p.tof).toBeGreaterThan(q.tof);
      expect(p.windRef).toBeGreaterThan(q.windRef);
      expect(p.windRefLinear).toBeGreaterThan(q.windRefLinear);
      if (p.range > 100) expect(p.elev).toBeGreaterThan(q.elev);
      // 1 mil at 1 yard is 0.036 in.
      expect(p.drop).toBeCloseTo(-p.elev * p.range * 0.036, 6);
      expect(p.windRefLinear).toBeCloseTo(p.windRef * p.range * 0.036, 6);
    }
  });

  it('the drift is the lag rule: crosswind × (time of flight − range / muzzle velocity)', () => {
    for (const l of LOADS) {
      const rifle = rifleFromLoad(l);
      const p = createSolver(rifle).at(1000);
      const lag = p.tof - (1000 * 3) / rifle.mv;
      const inches = REF_WIND.imperial * 17.6 * lag;
      expect(p.windRefLinear / inches).toBeCloseTo(1, 3);
    }
  });

  it('halving the step changes nothing material', () => {
    for (const rifle of [...LOADS.map(rifleFromLoad), { ...DEFAULT_RIFLE, drag: 'G1' as const }]) {
      const a = solveTable(rifle, SOLVER_MAX_RANGE, SUBSTEPS);
      const b = solveTable(rifle, SOLVER_MAX_RANGE, SUBSTEPS * 2);
      for (const i of [100, 200, 240]) {
        const x = i * 5 * YD_TO_M;
        expect(Math.abs((a.y[i] as number) - (b.y[i] as number)) / x).toBeLessThan(0.005e-3);
        expect(Math.abs((a.drift[i] as number) - (b.drift[i] as number)) / x).toBeLessThan(
          0.005e-3,
        );
      }
    }
  });

  it('a G1 profile flies on the G1 curve', () => {
    // The same number means a much draggier bullet on G1 than on G7.
    const g7 = createSolver({ ...DEFAULT_RIFLE, bc: 0.315, drag: 'G7' }).at(1000);
    const g1 = createSolver({ ...DEFAULT_RIFLE, bc: 0.315, drag: 'G1' }).at(1000);
    expect(g1.elev).toBeGreaterThan(g7.elev + 3);
    expect(g1.vel).toBeLessThan(g7.vel);
  });
});

describe('the table', () => {
  it('interpolates linearly between 5-unit entries and clamps to 0..1200', () => {
    const s = createSolver(DEFAULT_RIFLE);
    const a = s.at(500);
    const b = s.at(505);
    const mid = s.at(502.5);
    expect(mid.elev).toBeCloseTo((a.elev + b.elev) / 2, 12);
    expect(mid.vel).toBeCloseTo((a.vel + b.vel) / 2, 9);
    expect(mid.range).toBe(502.5);
    expect(s.at(5000).elev).toBe(s.at(1200).elev);
    expect(s.at(-5).drop).toBe(s.at(0).drop);
    expect(s.maxRange).toBe(1200);
    expect(s.rifle).toBe(DEFAULT_RIFLE);
  });

  it('table() is inclusive at both ends', () => {
    const rows = createSolver(DEFAULT_RIFLE).table(100, 1000, 100);
    expect(rows.map((p) => p.range)).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  });

  it('builds in well under 20 ms', () => {
    createSolver(DEFAULT_RIFLE);
    let worst = 0;
    for (const l of LOADS) {
      const t0 = performance.now();
      createSolver(rifleFromLoad(l));
      worst = Math.max(worst, performance.now() - t0);
    }
    // About 0.3 ms on a laptop; the bound is loose for slow CI runners.
    expect(worst).toBeLessThan(20);
  });

  it('stays finite for the worst profile the setup screen allows', () => {
    // A 500 fps pellet never gets to 1200 yards: the table holds its last real entry.
    const s = createSolver({ ...DEFAULT_RIFLE, mv: 500, bc: 0.05, drag: 'G1', weight: 15 });
    let last = -Infinity;
    for (const p of s.table(0, 1200, 5)) {
      for (const v of Object.values(p)) expect(Number.isFinite(v)).toBe(true);
      if (p.range >= 100) {
        expect(p.elev).toBeGreaterThanOrEqual(last);
        last = p.elev;
      }
    }
    expect(Math.abs(s.at(100).elev)).toBeLessThan(0.02);
    const fast = createSolver({ ...DEFAULT_RIFLE, mv: 4500, bc: 1.2, zero: 300 }).at(1200);
    expect(Number.isFinite(fast.elev)).toBe(true);
  });
});

describe('wind', () => {
  it('clockFactor and clockSide', () => {
    expect(clockFactor(3)).toBeCloseTo(1, 12);
    expect(clockFactor(9)).toBeCloseTo(1, 12);
    expect(clockFactor(12)).toBeCloseTo(0, 12);
    expect(clockFactor(1)).toBeCloseTo(0.5, 12);
    expect(clockFactor(2)).toBeCloseTo(0.866, 3);
    expect(clockSide(3)).toBe(1);
    expect(clockSide(9)).toBe(-1);
    expect(clockSide(12)).toBe(0);
    expect(clockSide(6)).toBe(0);
  });

  it('windHold is proportional to speed and signed by side', () => {
    const s = createSolver(DEFAULT_RIFLE);
    const ref = s.at(700).windRef;
    expect(windHold(s, 700, 10, 3)).toBeCloseTo(ref, 12);
    expect(windHold(s, 700, 5, 9)).toBeCloseTo(-ref / 2, 12);
    expect(windHold(s, 700, 10, 1)).toBeCloseTo(ref / 2, 12);
    expect(windHold(s, 700, 10, 12)).toBeCloseTo(0, 12);
  });
});

// --- Reference trajectories -------------------------------------------------------------
//
// Source: the Berger Bullets online ballistics calculator
// (https://bergerbullets.com/ballistics-calculator/, results from
// https://www.bergerbullets.com/ballistics/php/bb.php), run on 2026-12-05 for each of the
// four example loads with: G7, zero 100 yd, sight height 2.00 in, 59 °F, altitude 0 ft,
// wind 10 mph from 9 o'clock, inclination 0, output in mils. That calculator takes no
// pressure or humidity: altitude 0 is standard sea-level air. Its numbers are printed to
// 0.01 mil, 1 fps and 0.01 s.
//
// Rows: range yd, velocity fps, come-up mil, 10 mph wind mil, time of flight s.
type Row = readonly [number, number, number, number, number];
const BERGER: Record<string, readonly Row[]> = {
  '65-140': [
    [300, 2289, 1.16, 0.49, 0.36],
    [500, 2030, 2.87, 0.86, 0.64],
    [600, 1907, 3.86, 1.06, 0.79],
    [800, 1672, 6.14, 1.5, 1.12],
    [1000, 1451, 8.9, 2.0, 1.51],
    [1200, 1246, 12.28, 2.59, 1.95],
  ],
  '308-175': [
    [300, 2074, 1.38, 0.7, 0.39],
    [500, 1759, 3.47, 1.24, 0.7],
    [600, 1611, 4.73, 1.55, 0.88],
    [800, 1332, 7.8, 2.26, 1.29],
    [1000, 1091, 11.86, 3.13, 1.78],
    [1200, 992, 17.21, 4.03, 2.36],
  ],
  '6-105': [
    [300, 2357, 1.04, 0.53, 0.35],
    [500, 2057, 2.64, 0.93, 0.62],
    [600, 1915, 3.59, 1.15, 0.77],
    [800, 1647, 5.82, 1.65, 1.11],
    [1000, 1396, 8.6, 2.23, 1.5],
    [1200, 1168, 12.12, 2.92, 1.97],
  ],
  '223-77': [
    [300, 2066, 1.28, 0.85, 0.38],
    [500, 1668, 3.38, 1.54, 0.7],
    [600, 1484, 4.72, 1.96, 0.89],
    [800, 1149, 8.21, 2.95, 1.35],
    [1000, 991, 13.21, 4.09, 1.92],
    [1200, 908, 19.81, 5.11, 2.55],
  ],
};

describe('reference trajectories (Berger Bullets calculator)', () => {
  it.each(LOADS.map((l) => l.id))('%s', (id) => {
    const s = createSolver(load(id));
    const rows = BERGER[id];
    if (!rows) throw new Error(`no reference for ${id}`);
    for (const [range, vel, elev, wind, tof] of rows) {
      const p = s.at(range);
      // The ticket's bar is 0.1 mil to 600 and 0.3 at 1000. The solver is well inside it
      // (worst: 0.02 to 600, 0.05 at 1000, 0.07 at 1200), so the test holds it tighter.
      expect(Math.abs(p.elev - elev)).toBeLessThan(
        range <= 600 ? 0.03 : range <= 1000 ? 0.07 : 0.1,
      );
      // Berger's drift runs a steady 0.01 to 0.04 mil over the lag rule at every range.
      expect(Math.abs(p.windRef - wind)).toBeLessThan(0.05);
      expect(Math.abs(p.vel - vel)).toBeLessThan(5);
      expect(Math.abs(p.tof - tof)).toBeLessThan(0.011);
    }
  });

  it('the brackets from the ticket hold', () => {
    const between = (v: number, lo: number, hi: number): void => {
      expect(v).toBeGreaterThanOrEqual(lo);
      expect(v).toBeLessThanOrEqual(hi);
    };
    const m308 = createSolver(load('308-175'));
    between(m308.at(500).elev, 3.1, 3.6);
    between(m308.at(1000).elev, 11.0, 12.2);
    between(m308.at(1000).windRef, 2.4, 3.1);
    const c65 = createSolver(load('65-140'));
    between(c65.at(500).elev, 2.5, 2.95);
    between(c65.at(1000).elev, 8.2, 9.2);
    between(c65.at(1000).windRef, 1.7, 2.3);
    between(c65.at(1000).tof, 1.45, 1.75);
    between(c65.at(1000).vel, 1300, 1520);
  });

  it('inside the zero range the come-up is negative: the turret comes down', () => {
    // A tester's rifle: .223 77 gr zeroed at 200 yd "is -1.75 MOA at 100".
    const r = load('223-77');
    r.zero = 200;
    const s = createSolver(r);
    const MOA = 0.29089;
    expect(s.at(200).elev).toBeCloseTo(0, 6);
    expect(s.at(100).elev).toBeLessThan(-0.45);
    expect(s.at(100).elev).toBeGreaterThan(-0.55);
    expect(Math.round(s.at(100).elev / MOA / 0.25) * 0.25).toBe(-1.75);
    expect(s.at(300).elev).toBeGreaterThan(0);
    // Zeroed at 300, everything nearer is down, most of all about a third of the way out.
    r.zero = 300;
    const far = createSolver(r);
    expect(far.at(100).elev).toBeLessThan(far.at(200).elev);
    expect(far.at(200).elev).toBeLessThan(0);
    expect(far.at(100).elev).toBeGreaterThan(-1.5);
    // A 100 yd zero has nothing below it on the card.
    for (let x = 100; x <= 1000; x += 100) {
      expect(createSolver(load('223-77')).at(x).elev).toBeGreaterThanOrEqual(-1e-9);
    }
  });
});
