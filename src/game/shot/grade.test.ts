import { describe, expect, it } from 'vitest';
import { clockSide, createSolver, windHold } from '../../ballistics';
import { GRADING } from '../../content/grading';
import { DEFAULT_RIFLE } from '../../content/loads';
import { roundToClick, toMils } from '../../optics';
import type { Question, Said, Truth } from '../../sim/types';
import { emptySaid } from '../../sim/world';
import { abandonedGrade, clockValueOf, gradeQuestion, impactHits, truthOf } from './grade';
import {
  callQ,
  clickMils,
  clockQ,
  dopeQ,
  millQ,
  moaRifle,
  readQ,
  wholeQ,
  windDopeQ,
  type Shooter,
} from './testkit';

const mil: Shooter = { rifle: DEFAULT_RIFLE, solver: createSolver(DEFAULT_RIFLE) };
const moa: Shooter = { rifle: moaRifle(), solver: createSolver(moaRifle()) };

const truth = (s: Shooter, q: Question): Truth => truthOf(q, s.solver, s.rifle);
const said = (part: Partial<Said>): Said => ({ ...emptySaid(), ...part });

describe('truthOf', () => {
  it('rounds the come-up to the click of the scope', () => {
    const q = dopeQ(mil, 635);
    const t = truth(mil, q);
    expect(t.range).toBe(635);
    expect(t.elev).toBe(roundToClick(mil.solver.at(635).elev, 'mil'));
    expect(Math.abs(t.elev * 10 - Math.round(t.elev * 10))).toBeLessThan(1e-9);
    const tm = truth(moa, dopeQ(moa, 635));
    expect(tm.elev).toBe(roundToClick(moa.solver.at(635).elev, 'moa'));
    const clicks = tm.elev / toMils(0.25, 'moa');
    expect(Math.abs(clicks - Math.round(clicks))).toBeLessThan(1e-9);
  });

  it('has no wind hold without a wind, and a signed one with', () => {
    expect(truth(mil, dopeQ(mil, 500)).wind).toBe(0);
    const right = truth(mil, callQ(mil, 600, { speed: 12, clock: 3 }));
    expect(right.wind).toBe(roundToClick(windHold(mil.solver, 600, 12, 3), 'mil'));
    expect(right.wind).toBeGreaterThan(0);
    const left = truth(mil, callQ(mil, 600, { speed: 12, clock: 9 }));
    expect(left.wind).toBeCloseTo(-right.wind, 9);
    const part = truth(mil, callQ(mil, 600, { speed: 12, clock: 1 }));
    expect(part.wind).toBeGreaterThan(0);
    expect(part.wind).toBeLessThan(right.wind);
  });

  it('reads the asked dimension exactly', () => {
    const h = readQ(mil, 'ipsc', 520, 'h');
    const w = readQ(mil, 'ipsc', 520, 'w');
    expect(truth(mil, h).reading).toBe(h.plateH);
    expect(truth(mil, w).reading).toBe(w.plateW);
    expect(h.plateH).not.toBe(w.plateW);
  });

  it('knows the clock', () => {
    const values = [1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0];
    for (let hour = 1; hour <= 12; hour++) {
      const t = truth(mil, clockQ(mil, hour));
      expect(t.clockValue, `value at ${hour}`).toBe(values[hour - 1]);
      expect(t.clockHold, `hold at ${hour}`).toBe(clockSide(hour));
      expect(clockValueOf(hour)).toBe(values[hour - 1]);
    }
    expect(truth(mil, clockQ(mil, 4)).clockHold).toBe(1);
    expect(truth(mil, clockQ(mil, 8)).clockHold).toBe(-1);
    expect(truth(mil, clockQ(mil, 6)).clockHold).toBe(0);
  });
});

describe('impactHits', () => {
  it('counts an impact on the edge of a gauge bar, whatever the float error', () => {
    const q = dopeQ(mil, 500);
    const click = clickMils(mil);
    expect(impactHits(q, 0, 5.9 - 5.8)).toBe(true);
    expect(impactHits(q, 0, -(5.9 - 5.8))).toBe(true);
    expect(impactHits(q, 0, click * 2)).toBe(false);
    expect(impactHits(q, GRADING.barLong / 2 + 0.01, 0)).toBe(false);
  });

  it('uses the real outline of the plate', () => {
    const q = wholeQ(mil, 'ipsc', 400, { speed: 5, clock: 3 });
    // Beside the head, above the shoulders: inside the box, off the steel.
    expect(impactHits(q, q.plateW * 0.4, q.plateH * 0.45)).toBe(false);
    expect(impactHits(q, 0, q.plateH * 0.45)).toBe(true);
    expect(impactHits(q, q.plateW * 0.4, 0)).toBe(true);
  });
});

describe('gradeQuestion', () => {
  it('dope: the impact is the grade', () => {
    const q = dopeQ(mil, 500);
    const t = truth(mil, q);
    const click = clickMils(mil);
    const hit = gradeQuestion(q, t, said({ elev: t.elev + click }), { x: 0, y: click }, mil.rifle);
    expect(hit).toMatchObject({ right: true, hit: true, flown: true, cause: null });
    expect(hit.items).toEqual([{ item: 0, right: true }]);
    const miss = gradeQuestion(
      q,
      t,
      said({ elev: t.elev - 2 * click }),
      { x: 0, y: -2 * click },
      mil.rifle,
    );
    expect(miss).toMatchObject({ right: false, hit: false, flown: true, cause: 'elev' });
    expect(miss.impactY).toBeCloseTo(-2 * click, 9);
    expect(miss.items).toEqual([{ item: 0, right: false }]);
    expect(miss.truth).toBe(t);
  });

  it('windDope and call: a miss is the side or the amount', () => {
    for (const q of [windDopeQ(mil, 700, 3), callQ(mil, 700, { speed: 14, clock: 3 })]) {
      const t = truth(mil, q);
      const far = gradeQuestion(q, t, said({ wind: t.wind + 0.5 }), { x: 0.5, y: 0 }, mil.rifle);
      expect(far).toMatchObject({ right: false, cause: 'wind' });
      const flipped = gradeQuestion(
        q,
        t,
        said({ wind: -t.wind }),
        { x: -2 * t.wind, y: 0 },
        mil.rifle,
      );
      expect(flipped).toMatchObject({ right: false, cause: 'windSide' });
      const on = gradeQuestion(q, t, said({ wind: t.wind }), { x: 0, y: 0 }, mil.rifle);
      expect(on).toMatchObject({ right: true, cause: null });
    }
  });

  it('a hold that rounds to nothing has no wrong side', () => {
    const q = callQ(mil, 200, { speed: 3, clock: 1 });
    const t = { ...truth(mil, q), wind: 0 };
    for (const w of [-0.5, 0.5]) {
      const g = gradeQuestion(q, t, said({ wind: w }), { x: w, y: 0 }, mil.rifle);
      expect(g).toMatchObject({ right: false, cause: 'wind' });
    }
    // And a light hold a hair across the line, inside the tolerance, is simply right.
    const light = { ...t, wind: 0.1 };
    const g = gradeQuestion(q, light, said({ wind: -0.05 }), { x: -0.15, y: 0 }, mil.rifle);
    expect(g).toMatchObject({ right: true, cause: null });
  });

  it('call: the tolerance grows with the hold', () => {
    const q = callQ(mil, 1000, { speed: 20, clock: 3 });
    const t = truth(mil, q);
    const tol = GRADING.callFrac * t.wind;
    expect(tol).toBeGreaterThan(GRADING.callMils);
    const inside = gradeQuestion(q, t, said({ wind: t.wind - tol }), { x: -tol, y: 0 }, mil.rifle);
    expect(inside.right).toBe(true);
    const outside = gradeQuestion(
      q,
      t,
      said({ wind: t.wind - tol - 0.1 }),
      { x: -tol - 0.1, y: 0 },
      mil.rifle,
    );
    expect(outside.right).toBe(false);
  });

  it('read: 0.05 mil under a mil, 0.1 from a mil', () => {
    const small = readQ(mil, 'round8', 400);
    const ts = truth(mil, small);
    expect(ts.reading).toBeLessThan(GRADING.readSplit);
    const g = (q: Question, t: Truth, reading: number) =>
      gradeQuestion(q, t, said({ reading }), null, mil.rifle);
    expect(g(small, ts, ts.reading + 0.05)).toMatchObject({ right: true, flown: false });
    expect(g(small, ts, ts.reading - 0.06)).toMatchObject({ right: false, cause: 'reading' });
    const large = readQ(mil, 'ipsc', 500);
    const tl = truth(mil, large);
    expect(tl.reading).toBeGreaterThan(GRADING.readSplit);
    expect(g(large, tl, tl.reading - 0.1).right).toBe(true);
    expect(g(large, tl, tl.reading + 0.11).right).toBe(false);
    expect(g(large, tl, NaN).right).toBe(false);
  });

  it('mill: within 5% of the range', () => {
    const q = millQ(mil, 'ipsc', 580);
    const t = truth(mil, q);
    const g = (range: number) => gradeQuestion(q, t, said({ range }), null, mil.rifle);
    expect(g(580)).toMatchObject({ right: true, flown: false, hit: false, cause: null });
    expect(g(580 * 1.05).right).toBe(true);
    expect(g(580 * 0.95).right).toBe(true);
    expect(g(580 * 1.06)).toMatchObject({ right: false, cause: 'range' });
    expect(g(580 * 0.94).right).toBe(false);
  });

  it('clock: both the value and the hold', () => {
    const q = clockQ(mil, 4);
    const t = truth(mil, q);
    const g = (clockValue: number, clockHold: number) =>
      gradeQuestion(q, t, said({ clockValue, clockHold }), null, mil.rifle);
    expect(g(2, 1)).toMatchObject({ right: true, cause: null });
    expect(g(3, 1)).toMatchObject({ right: false, cause: 'clockValue' });
    expect(g(2, -1)).toMatchObject({ right: false, cause: 'clockHold' });
    expect(g(0, NaN)).toMatchObject({ right: false, cause: 'clockValue' });
    const none = clockQ(mil, 12);
    const tn = truth(mil, none);
    expect(
      gradeQuestion(none, tn, said({ clockValue: 0, clockHold: 0 }), null, mil.rifle).right,
    ).toBe(true);
  });

  describe('whole', () => {
    const q = wholeQ(mil, 'ipsc', 400, { speed: 15, clock: 3 });
    const t = truth(mil, q);
    const fly = (range: number, wind: number, aimY = 0) => {
      const dialed = roundToClick(mil.solver.at(range).elev, 'mil');
      const impact = { x: wind - t.wind, y: aimY + dialed - t.elev };
      return gradeQuestion(q, t, said({ range, wind }), impact, mil.rifle);
    };

    it('a hit with both parts right', () => {
      const g = fly(400, t.wind);
      expect(g).toMatchObject({ right: true, hit: true, cause: null });
      expect(g.items).toEqual([
        { item: 0, right: true },
        { item: 1, right: true },
      ]);
    });

    it('grades the two items on their own parts, whatever the bullet did', () => {
      // A full IPSC at 400 is tall enough to forgive a bad range: steel, but no credit for the milling.
      const lucky = fly(400 * 1.12, t.wind);
      expect(lucky.items[0]?.right).toBe(false);
      expect(lucky.items[1]?.right).toBe(true);
      expect(lucky.right).toBe(lucky.hit);
      const windOff = fly(400, t.wind + GRADING.callMils + 0.05);
      expect(windOff.items[0]?.right).toBe(true);
      expect(windOff.items[1]?.right).toBe(false);
    });

    it('names the range first, then the side, then the amount', () => {
      expect(fly(300, -t.wind)).toMatchObject({ right: false, cause: 'range' });
      expect(fly(400, -t.wind)).toMatchObject({ right: false, cause: 'windSide' });
      expect(fly(400, t.wind + 1)).toMatchObject({ right: false, cause: 'wind' });
    });

    it('blames the range when a good wind hold goes over a small plate', () => {
      const small = wholeQ(mil, 'round8', 900, { speed: 5, clock: 3 });
      const ts = truth(mil, small);
      const range = 900 * 1.045;
      const dialed = roundToClick(mil.solver.at(range).elev, 'mil');
      const g = gradeQuestion(
        small,
        ts,
        said({ range, wind: ts.wind }),
        { x: 0, y: dialed - ts.elev },
        mil.rifle,
      );
      expect(g.items[0]?.right).toBe(true);
      expect(g).toMatchObject({ right: false, cause: 'range' });
      expect(g.impactY).toBeGreaterThan(small.plateH / 2);
    });
  });

  it('an abandoned question is wrong all round', () => {
    const q = wholeQ(mil, 'ipsc', 400, { speed: 15, clock: 3 });
    const g = abandonedGrade(q, truth(mil, q), emptySaid());
    expect(g).toMatchObject({ right: false, cause: 'time', flown: false, hit: false });
    expect(g.items).toEqual([
      { item: 0, right: false },
      { item: 1, right: false },
    ]);
  });
});
