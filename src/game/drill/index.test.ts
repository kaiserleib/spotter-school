import { describe, expect, it } from 'vitest';
import { createSolver, windHold } from '../../ballistics';
import type { Solver } from '../../ballistics';
import {
  GRADING,
  REF_WIND,
  STANDARD_TARGET_SIZE,
  TARGET_SIZES,
  stepTargetSize,
  targetSizeIn,
  targetSizeLabel,
} from '../../content/grading';
import {
  ANGLE_BANDS,
  CALL_BANDS,
  FULL_HOURS,
  ITEMS,
  ITEM_COUNT,
  MAX_RANGE,
  MIN_RANGE,
  PART_HOURS,
  QUESTION_OF_ITEM,
  WIND_STRENGTHS,
  itemByKey,
  itemsOf,
  millSpan,
} from '../../content/items';
import type { ItemDef } from '../../content/items';
import { LOADS, METRIC_DEFAULTS, rifleFromLoad } from '../../content/loads';
import { plateById } from '../../content/plates';
import { CLICK } from '../../content/reticles';
import { createRng } from '../../engine/rng';
import { millRange, plateContains, roundToClick, subtend, toMils } from '../../optics';
import type { Question, Rifle } from '../../sim/types';
import {
  BAR_ZOOM_BELOW,
  CLOCK_LOOKS,
  FAIR_FALLBACK,
  RANGE_STEP,
  ZOOM_BELOW,
  callTolerance,
  fairMillItems,
  fairShare,
  isFairWhole,
  matchQuestion,
  questionForItem,
  targetTolerance,
  wholeQuestion,
} from './index';

const DRAWS = 200;
const FT_PER_M = 3.28084;

const imperial: Rifle[] = LOADS.map(rifleFromLoad);
const metric: Rifle[] = LOADS.map((load) => ({
  ...rifleFromLoad(load),
  system: 'metric',
  mv: Math.round(load.mv / FT_PER_M),
  ...METRIC_DEFAULTS,
}));
const moa: Rifle = { ...imperial[0]!, scope: { unit: 'moa', plane: 'ffp', pattern: 'moahash' } };

const solvers: Solver[] = [...imperial, ...metric, moa].map(createSolver);
const imperialSolvers = solvers.slice(0, 4);
const metricSolvers = solvers.slice(4, 8);
const label = (s: Solver): string => `${s.rifle.name} ${s.rifle.system} ${s.rifle.scope.unit}`;

const clickMils = (s: Solver): number => toMils(CLICK[s.rifle.scope.unit], s.rifle.scope.unit);
const isMultiple = (v: number, of: number): boolean => Math.abs(v / of - Math.round(v / of)) < 1e-9;

/** The span a plate dimension's band covers for a system, like `millSpan` but in any unit. */
function span(size: number, band: number, s: Solver): [number, number] {
  const b = ANGLE_BANDS[band]!;
  const sys = s.rifle.system;
  return [
    Math.max(MIN_RANGE, millRange(size, b[1], sys)),
    Math.min(MAX_RANGE, millRange(size, b[0], sys)),
  ];
}

/** Checks everything about a plate question that follows from its plate and range. */
function expectPlate(q: Question, s: Solver): void {
  const sys = s.rifle.system;
  const plate = plateById(q.plate!);
  expect(q.shape).toBe(plate.shape);
  expect(q.sizeW).toBe(plate.w[sys]);
  expect(q.sizeH).toBe(plate.h[sys]);
  expect(q.plateW).toBeCloseTo(subtend(q.sizeW, q.range, sys), 12);
  expect(q.plateH).toBeCloseTo(subtend(q.sizeH, q.range, sys), 12);
  expect(q.rangeShown).toBe(false);
  expect(isMultiple(q.range, RANGE_STEP)).toBe(true);
  expect(q.range).toBeGreaterThanOrEqual(MIN_RANGE);
  expect(q.range).toBeLessThanOrEqual(MAX_RANGE);
  const measured = q.dim === 'w' ? q.plateW : q.plateH;
  expect(q.zoom).toBe(measured < ZOOM_BELOW ? 2 : 1);
}

function expectBar(q: Question): void {
  expect(q.plate).toBeNull();
  expect(q.shape).toBe('bar');
  expect(q.sizeW).toBe(0);
  expect(q.sizeH).toBe(0);
  expect(q.rangeShown).toBe(true);
  expect(q.dim).toBe('h');
  expect(q.zoom).toBe(Math.min(q.plateW, q.plateH) < BAR_ZOOM_BELOW ? 2 : 1);
}

function expectCalledWind(q: Question, item: ItemDef, s: Solver): void {
  const [from, to] = WIND_STRENGTHS[s.rifle.system][item.strength]!;
  const wind = q.wind!;
  expect(Number.isInteger(wind.speed)).toBe(true);
  expect(wind.speed).toBeGreaterThanOrEqual(from);
  expect(wind.speed).toBeLessThanOrEqual(to);
  expect(item.full ? FULL_HOURS : PART_HOURS).toContain(wind.clock);
}

function expectValid(q: Question, item: ItemDef, s: Solver): void {
  const sys = s.rifle.system;
  expect(q.kind).toBe(QUESTION_OF_ITEM[item.kind]);
  expect(q.items).toEqual([item.id]);
  switch (item.kind) {
    case 'elev':
      expectBar(q);
      expect(q.steps).toEqual(['elev']);
      expect(q.range).toBe(item.range);
      expect(q.wind).toBeNull();
      expect(q.plateW).toBeCloseTo(GRADING.barLong, 5);
      expect(q.plateH).toBeCloseTo(2 * GRADING.dopeClicks * clickMils(s), 5);
      expect(q.zoom).toBe(2);
      break;
    case 'wind':
      expectBar(q);
      expect(q.steps).toEqual(['windTyped']);
      expect(q.range).toBe(item.range);
      expect(q.wind!.speed).toBe(REF_WIND[sys]);
      expect(FULL_HOURS).toContain(q.wind!.clock);
      expect(q.plateH).toBeCloseTo(GRADING.barLong, 5);
      expect(q.plateW).toBeCloseTo(2 * GRADING.dopeClicks * clickMils(s), 5);
      break;
    case 'call': {
      expectBar(q);
      expect(q.steps).toEqual(['windTyped']);
      const [from, to] = CALL_BANDS[item.band]!;
      expect(q.range).toBeGreaterThanOrEqual(from);
      expect(q.range).toBeLessThanOrEqual(to);
      expect(isMultiple(q.range, 25)).toBe(true);
      expectCalledWind(q, item, s);
      expect(q.plateH).toBeCloseTo(GRADING.barLong, 5);
      expect(q.plateW).toBeGreaterThanOrEqual(2 * GRADING.callMils);
      break;
    }
    case 'clock':
      expectPlate(q, s);
      expect(q.steps).toEqual(['clockValue', 'clockHold']);
      expect(q.dim).toBe('h');
      expect(q.wind!.clock).toBe(item.hour);
      expect(q.wind!.speed).toBeGreaterThanOrEqual(WIND_STRENGTHS[sys][1][0]);
      expect(q.wind!.speed).toBeLessThanOrEqual(WIND_STRENGTHS[sys][1][1]);
      expect(q.plateH).toBeGreaterThanOrEqual(CLOCK_LOOKS[0] - 1e-9);
      expect(q.plateH).toBeLessThan(CLOCK_LOOKS[1]);
      break;
    case 'read': {
      expectPlate(q, s);
      expect(q.steps).toEqual(['reading']);
      expect(q.dim).toBe(item.dim);
      expect(q.wind).toBeNull();
      const [from, to] = ANGLE_BANDS[item.band]!;
      const looks = item.dim === 'w' ? q.plateW : q.plateH;
      expect(looks).toBeGreaterThanOrEqual(from - 1e-9);
      expect(looks).toBeLessThan(to);
      break;
    }
    case 'mill': {
      expectPlate(q, s);
      expect(q.steps).toEqual(['range']);
      expect(q.plate).toBe(item.plate);
      expect(q.dim).toBe('h');
      expect(q.wind).toBeNull();
      const [from, to] = span(q.sizeH, item.band, s);
      expect(q.range).toBeGreaterThanOrEqual(from - 1e-9);
      expect(q.range).toBeLessThanOrEqual(to + 1e-9);
      expect(q.range % 100).not.toBe(0);
      break;
    }
  }
}

describe('questionForItem', () => {
  it('there are 84 items, and the loads under test are the four examples', () => {
    expect(ITEM_COUNT).toBe(84);
    expect(LOADS.length).toBe(4);
  });

  for (const s of solvers) {
    it(`asks every item validly: ${label(s)}`, () => {
      const rng = createRng(`drill ${label(s)}`);
      for (const item of ITEMS)
        for (let i = 0; i < DRAWS; i++) expectValid(questionForItem(item.id, s, rng), item, s);
    });
  }

  it('an imperial milling range is inside the item list’s own span', () => {
    const rng = createRng('spans');
    for (const s of imperialSolvers)
      for (const id of itemsOf('mill')) {
        const item = ITEMS[id]!;
        const [from, to] = millSpan(plateById(item.plate!).h.imperial, item.band)!;
        for (let i = 0; i < DRAWS; i++) {
          const q = questionForItem(id, s, rng);
          expect(q.range).toBeGreaterThanOrEqual(from);
          expect(q.range).toBeLessThanOrEqual(to);
        }
      }
  });

  it('draws ranges across the span, and every plate for a reading', () => {
    const s = solvers[0]!;
    const rng = createRng('spread');
    const item = itemByKey('mill:ipsc:1')!;
    const [from, to] = millSpan(30, 1)!;
    const ranges = new Set<number>();
    for (let i = 0; i < 2000; i++) ranges.add(questionForItem(item.id, s, rng).range);
    expect(Math.min(...ranges)).toBeLessThan(from + 10);
    expect(Math.max(...ranges)).toBeGreaterThan(to - 10);
    expect(ranges.size).toBeGreaterThan((to - from) / RANGE_STEP - 6);

    const plates = new Set<string>();
    const read = itemByKey('read:h:2')!;
    for (let i = 0; i < 500; i++) plates.add(questionForItem(read.id, s, rng).plate!);
    expect(plates.size).toBe(6);
  });

  it('both sides and every hour get called', () => {
    const s = solvers[0]!;
    const rng = createRng('hours');
    const sides = new Set<number>();
    const hours = new Set<number>();
    for (let i = 0; i < 400; i++) {
      sides.add(questionForItem(itemByKey('wind:500')!.id, s, rng).wind!.clock);
      hours.add(questionForItem(itemByKey('call:1:1:part')!.id, s, rng).wind!.clock);
    }
    expect([...sides].sort((a, b) => a - b)).toEqual([3, 9]);
    expect(hours.size).toBe(PART_HOURS.length);
  });

  it('metric rifles get centimetres and metres', () => {
    const rng = createRng('metric');
    for (const s of metricSolvers) {
      const mill = questionForItem(itemByKey('mill:ipsc:1')!.id, s, rng);
      expect(mill.sizeW).toBe(45);
      expect(mill.sizeH).toBe(75);
      // 75 cm looks 1.3 to 2.0 mils between 375 and 577 m.
      expect(mill.range).toBeGreaterThan(375);
      expect(mill.range).toBeLessThanOrEqual(575);
      expect(mill.plateH).toBeCloseTo((75 / 100 / mill.range) * 1000, 12);
      const wind = questionForItem(itemByKey('wind:300')!.id, s, rng);
      expect(wind.wind!.speed).toBe(4);
      const call = questionForItem(itemByKey('call:0:2:full')!.id, s, rng);
      expect(call.wind!.speed).toBeGreaterThanOrEqual(6);
      expect(call.wind!.speed).toBeLessThanOrEqual(9);
    }
  });

  it('throws for an item that does not exist', () => {
    expect(() => questionForItem(ITEM_COUNT, solvers[0]!, createRng(1))).toThrow();
    expect(() => questionForItem(-1, solvers[0]!, createRng(1))).toThrow();
  });
});

describe('gauge bars', () => {
  const hit = (q: Question, x: number, y: number): boolean =>
    plateContains(q.shape, q.plateW, q.plateH, x, y);

  for (const s of solvers) {
    it(`one click off hits and two miss: ${label(s)}`, () => {
      const rng = createRng('bars');
      const unit = s.rifle.scope.unit;
      const click = clickMils(s);
      for (const id of itemsOf('elev')) {
        const q = questionForItem(id, s, rng);
        // What the shot module flies: the typed come-up against the card's, both on the click.
        const truth = roundToClick(s.at(q.range).elev, unit);
        for (const sign of [-1, 1]) {
          expect(hit(q, 0, 0)).toBe(true);
          expect(hit(q, 0, truth + sign * click - truth)).toBe(true);
          expect(hit(q, 0, truth + sign * 2 * click - truth)).toBe(false);
        }
      }
      for (const id of itemsOf('wind')) {
        const q = questionForItem(id, s, rng);
        const truth = roundToClick(windHold(s, q.range, q.wind!.speed, q.wind!.clock), unit);
        for (const sign of [-1, 1]) {
          expect(hit(q, truth + sign * click - truth, 0)).toBe(true);
          expect(hit(q, truth + sign * 2 * click - truth, 0)).toBe(false);
        }
      }
    });

    it(`a call is good to the tolerance and no further: ${label(s)}`, () => {
      const rng = createRng('calls');
      const unit = s.rifle.scope.unit;
      const click = clickMils(s);
      for (const id of itemsOf('call'))
        for (let i = 0; i < 50; i++) {
          const q = questionForItem(id, s, rng);
          const truth = roundToClick(windHold(s, q.range, q.wind!.speed, q.wind!.clock), unit);
          const tol = callTolerance(truth);
          expect(tol).toBe(Math.max(GRADING.callMils, GRADING.callFrac * Math.abs(truth)));
          expect(q.plateW).toBeCloseTo(2 * tol, 5);
          for (const sign of [-1, 1]) {
            expect(hit(q, truth + sign * tol - truth, 0)).toBe(true);
            expect(hit(q, truth + sign * (tol + click) - truth, 0)).toBe(false);
            // One click is inside every call's window.
            expect(hit(q, truth + sign * click - truth, 0)).toBe(true);
          }
        }
    });
  }
});

describe('wholeQuestion', () => {
  const mills = itemsOf('mill');
  const calls = itemsOf('call');
  const isFallback = (q: Question): boolean =>
    q.plate === FAIR_FALLBACK.plate && q.range === FAIR_FALLBACK.range;

  for (const s of solvers) {
    it(`is valid and fair: ${label(s)}`, () => {
      const rng = createRng(`whole ${label(s)}`);
      const unit = s.rifle.scope.unit;
      let fallbacks = 0;
      let total = 0;
      for (const m of mills)
        for (const c of calls)
          for (let i = 0; i < 12; i++) {
            const q = wholeQuestion(m, c, s, rng);
            const mill = ITEMS[m]!;
            total++;
            expect(q.kind).toBe('whole');
            expect(q.items).toEqual([m, c]);
            expect(q.steps).toEqual(['range', 'windHold']);
            expect(q.dim).toBe('h');
            expectPlate(q, s);
            expectCalledWind(q, ITEMS[c]!, s);
            if (isFallback(q)) {
              fallbacks++;
            } else {
              expect(q.plate).toBe(mill.plate);
              const [from, to] = span(q.sizeH, mill.band, s);
              expect(q.range).toBeGreaterThanOrEqual(from - 1e-9);
              expect(q.range).toBeLessThanOrEqual(to + 1e-9);
              expect(q.range % 100).not.toBe(0);
            }
            // A range said 4% long or short, dialed off the card, still lands on the plate.
            const truth = roundToClick(s.at(q.range).elev, unit);
            for (const sign of [-1, 1]) {
              const said = q.range * (1 + sign * GRADING.fairRangeFrac);
              const y = roundToClick(s.at(said).elev, unit) - truth;
              expect(plateContains(q.shape, q.plateW, q.plateH, 0, y)).toBe(true);
            }
          }
      // The fallback is a last resort, not the usual shot.
      expect(fallbacks).toBeLessThan(total * 0.5);
    });
  }

  it('the fallback is fair for every rifle under test', () => {
    for (const s of solvers)
      expect(isFairWhole(plateById(FAIR_FALLBACK.plate), FAIR_FALLBACK.range, s)).toBe(true);
  });

  it('falls back to the full IPSC at 300 when the item can never be fair', () => {
    // A slow, draggy load: a small plate far out can't take a 4% range error.
    const lob = createSolver({ ...imperial[1]!, mv: 1100, bc: 0.12, drag: 'G1' });
    const far = itemByKey('mill:ipsc66:3')!;
    const plate = plateById('ipsc66');
    const [from, to] = millSpan(plate.h.imperial, far.band)!;
    for (let r = Math.ceil(from / 5) * 5; r <= to; r += 5)
      expect(isFairWhole(plate, r, lob)).toBe(false);
    const q = wholeQuestion(far.id, calls[0]!, lob, createRng(3));
    expect(q.plate).toBe('ipsc');
    expect(q.range).toBe(300);
    expect(q.sizeH).toBe(30);
    expect(q.plateH).toBeCloseTo(subtend(30, 300, 'imperial'), 12);
    expect(q.items).toEqual([far.id, calls[0]]);
  });

  it('takes only a milling item and a call item', () => {
    const s = solvers[0]!;
    expect(() => wholeQuestion(calls[0]!, calls[0]!, s, createRng(1))).toThrow();
    expect(() => wholeQuestion(mills[0]!, mills[0]!, s, createRng(1))).toThrow();
  });
});

describe('matchQuestion', () => {
  it('pairs any milling item with any call item', () => {
    const s = solvers[0]!;
    const rng = createRng('match');
    const mills = new Set<number>();
    const calls = new Set<number>();
    for (let i = 0; i < 3000; i++) {
      const q = matchQuestion(s, rng);
      expect(q.kind).toBe('whole');
      expect(ITEMS[q.items[0]!]!.kind).toBe('mill');
      expect(ITEMS[q.items[1]!]!.kind).toBe('call');
      mills.add(q.items[0]!);
      calls.add(q.items[1]!);
    }
    expect(mills.size).toBe(itemsOf('mill').length);
    expect(calls.size).toBe(itemsOf('call').length);
  });
});

describe('determinism', () => {
  it('the same seed asks the same questions, and another seed different ones', () => {
    const run = (seed: string): Question[] => {
      const rng = createRng(seed);
      const out: Question[] = [];
      for (const s of solvers) {
        for (const item of ITEMS) out.push(questionForItem(item.id, s, rng));
        for (let i = 0; i < 40; i++) out.push(matchQuestion(s, rng));
      }
      return out;
    };
    const a = run('same');
    expect(run('same')).toEqual(a);
    expect(run('other')).not.toEqual(a);
  });

  it('a question owns its arrays', () => {
    const s = solvers[0]!;
    const a = questionForItem(itemByKey('clock:4')!.id, s, createRng(5));
    a.steps.pop();
    a.items.push(99);
    const b = questionForItem(itemByKey('clock:4')!.id, s, createRng(5));
    expect(b.steps).toEqual(['clockValue', 'clockHold']);
    expect(b.items).toEqual([itemByKey('clock:4')!.id]);
  });
});

describe('fair pools for whole shots', () => {
  const MILLS = itemsOf('mill');

  it('keeps most milling items for every example load, and only ones that are mostly fair', () => {
    for (const load of LOADS) {
      const solver = createSolver(rifleFromLoad(load));
      const kept = fairMillItems(solver);
      expect(kept.length, load.name).toBeGreaterThanOrEqual(MILLS.length - 4);
      for (const id of MILLS) {
        const share = fairShare(id, solver);
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(1);
        expect(kept.includes(id), `${load.name} item ${id}`).toBe(share >= GRADING.fairShareMin);
      }
    }
  });

  it('a Match drawn from the fair pool almost never falls back to the easy plate', () => {
    for (const load of LOADS) {
      const solver = createSolver(rifleFromLoad(load));
      const kept = fairMillItems(solver);
      const rng = createRng(`fair:${load.id}`);
      let fell = 0;
      for (let i = 0; i < 2000; i++) {
        const q = matchQuestion(solver, rng, kept);
        if (q.plate === FAIR_FALLBACK.plate && q.range === FAIR_FALLBACK.range) fell++;
      }
      expect(fell / 2000, load.name).toBeLessThan(0.01);
    }
  });

  it('no whole shot asks for a hold wider than the view', () => {
    for (const load of LOADS) {
      const solver = createSolver(rifleFromLoad(load));
      const rng = createRng(`hold:${load.id}`);
      for (let i = 0; i < 2000; i++) {
        const q = matchQuestion(solver, rng);
        const wind = q.wind ?? { speed: 0, clock: 12 };
        const hold = Math.abs(windHold(solver, q.range, wind.speed, wind.clock));
        expect(hold, `${load.name} ${q.range} ${wind.speed}@${wind.clock}`).toBeLessThanOrEqual(
          GRADING.holdMax + 0.05,
        );
      }
    }
  });
});

describe('the TARGET SIZE setting', () => {
  const hit = (q: Question, x: number, y: number): boolean =>
    plateContains(q.shape, q.plateW, q.plateH, x, y);
  const UNITS = ['mil', 'moa'] as const;
  /** Each of a unit's sizes as the setting holds it: in mils. */
  const settings = (unit: 'mil' | 'moa'): number[] =>
    TARGET_SIZES[unit].map((size) => toMils(size, unit));

  it('has the same number of sizes in both units, growing, a whole number of clicks a side', () => {
    expect(TARGET_SIZES.moa.length).toBe(TARGET_SIZES.mil.length);
    for (const unit of UNITS) {
      const sizes = TARGET_SIZES[unit];
      // The smallest is the standard dope bar: one click to each side.
      expect(sizes[0]).toBe(2 * GRADING.dopeClicks * CLICK[unit]);
      for (let i = 0; i < sizes.length; i++) {
        if (i > 0) expect(sizes[i]!).toBeGreaterThan(sizes[i - 1]!);
        expect(isMultiple(sizes[i]! / 2, CLICK[unit]), `${unit} ${sizes[i]}`).toBe(true);
        // Still the bar's short side.
        expect(toMils(sizes[i]!, unit)).toBeLessThan(GRADING.barLong);
      }
    }
    expect(STANDARD_TARGET_SIZE).toBe(TARGET_SIZES.mil[0]);
  });

  it("is kept in mils and read in the scope's unit, size for size", () => {
    for (const unit of UNITS) {
      const other = unit === 'mil' ? 'moa' : 'mil';
      settings(unit).forEach((mils, i) => {
        expect(targetSizeIn(mils, unit)).toBe(TARGET_SIZES[unit][i]);
        // Picked on one scope, it is the size in the same place on the other.
        expect(targetSizeIn(mils, other), `${unit} ${i}`).toBe(TARGET_SIZES[other][i]);
      });
    }
    expect(targetSizeIn(STANDARD_TARGET_SIZE, 'moa')).toBe(0.5);
    expect(targetSizeIn(0.01, 'mil')).toBe(0.2);
    expect(targetSizeIn(50, 'moa')).toBe(3);
  });

  it('is named as a size', () => {
    expect(targetSizeLabel(STANDARD_TARGET_SIZE, 'mil')).toBe('0.2 MIL');
    expect(targetSizeLabel(STANDARD_TARGET_SIZE, 'moa')).toBe('0.5 MOA');
    expect(targetSizeLabel(0.4, 'mil')).toBe('0.4 MIL');
    expect(targetSizeLabel(1, 'mil')).toBe('1.0 MIL');
    expect(targetSizeLabel(toMils(2, 'moa'), 'moa')).toBe('2 MOA');
    expect(targetSizeLabel(0.6, 'moa')).toBe('2 MOA');
  });

  it('steps through the sizes of the scope, stopping at the ends or coming round', () => {
    for (const unit of UNITS) {
      const all = settings(unit);
      const last = all.length - 1;
      for (let i = 0; i < all.length; i++) {
        expect(stepTargetSize(all[i]!, unit, 1)).toBe(all[Math.min(last, i + 1)]);
        expect(stepTargetSize(all[i]!, unit, -1)).toBe(all[Math.max(0, i - 1)]);
        expect(stepTargetSize(all[i]!, unit, 1, true)).toBe(all[(i + 1) % all.length]);
      }
    }
    // A size picked on the other scope steps from its place in this one's list.
    expect(stepTargetSize(toMils(2, 'moa'), 'mil', 1)).toBe(1);
  });

  it('never tightens a tolerance', () => {
    expect(targetTolerance(0.1, STANDARD_TARGET_SIZE, 'mil')).toBe(0.1);
    expect(targetTolerance(0.1, 0.6, 'mil')).toBeCloseTo(0.3, 9);
    expect(targetTolerance(0.5, 0.6, 'mil')).toBe(0.5);
    expect(targetTolerance(0.1, 0.6, 'moa')).toBeCloseTo(toMils(1, 'moa'), 9);
    expect(targetTolerance(0.1, 0, 'mil')).toBe(0.1);
  });

  for (const s of solvers) {
    const unit = s.rifle.scope.unit;
    const click = clickMils(s);
    const sizes = settings(unit);

    it(`the standard size is the bar it always was: ${label(s)}`, () => {
      for (const id of [...itemsOf('elev'), ...itemsOf('wind')]) {
        const q = questionForItem(id, s, createRng('std'), STANDARD_TARGET_SIZE);
        expect(q).toEqual(questionForItem(id, s, createRng('std')));
        // Exactly one click to each side, with nothing added by the setting.
        expect(Math.min(q.plateW, q.plateH)).toBe(2 * GRADING.dopeClicks * click + GRADING.eps);
      }
      for (const id of itemsOf('call')) {
        const q = questionForItem(id, s, createRng('std'), STANDARD_TARGET_SIZE);
        const truth = roundToClick(windHold(s, q.range, q.wind!.speed, q.wind!.clock), unit);
        expect(q.plateW).toBe(2 * callTolerance(truth) + GRADING.eps);
      }
    });

    it(`sizes the dope and wind bars, to the click: ${label(s)}`, () => {
      for (const size of sizes.slice(1)) {
        const clicks = Math.round(size / 2 / click);
        for (const id of [...itemsOf('elev'), ...itemsOf('wind')]) {
          const q = questionForItem(id, s, createRng('size'), size);
          const tall = q.kind === 'dope';
          expect(tall ? q.plateH : q.plateW).toBeCloseTo(size, 5);
          expect(tall ? q.plateW : q.plateH).toBeCloseTo(GRADING.barLong, 5);
          // The standard bar's power: the bigger bar is seen bigger.
          expect(q.zoom).toBe(2);
          for (const sign of [-1, 1]) {
            const on = sign * clicks * click;
            const off = sign * (clicks + 1) * click;
            expect(hit(q, tall ? 0 : on, tall ? on : 0), `${size} on`).toBe(true);
            expect(hit(q, tall ? 0 : off, tall ? off : 0), `${size} off`).toBe(false);
          }
        }
      }
    });

    it(`a call's bar is the target or its own tolerance, whichever is wider: ${label(s)}`, () => {
      for (const size of sizes) {
        const rng = createRng('calls');
        for (const id of itemsOf('call'))
          for (let i = 0; i < 20; i++) {
            const q = questionForItem(id, s, rng, size);
            const truth = roundToClick(windHold(s, q.range, q.wind!.speed, q.wind!.clock), unit);
            expect(q.plateW).toBeCloseTo(Math.max(size, 2 * callTolerance(truth)), 5);
            expect(q.plateH).toBeCloseTo(GRADING.barLong, 5);
          }
      }
    });

    it(`changes nothing else: the same draws, and plates as they were: ${label(s)}`, () => {
      for (const item of ITEMS) {
        const a = questionForItem(item.id, s, createRng(`same:${item.key}`));
        for (const size of sizes.slice(1)) {
          const b = questionForItem(item.id, s, createRng(`same:${item.key}`), size);
          if (a.shape !== 'bar') expect(b, item.key).toEqual(a);
          else {
            expect({ ...b, plateW: 0, plateH: 0 }, item.key).toEqual({
              ...a,
              plateW: 0,
              plateH: 0,
            });
            expect(b.plateW).toBeGreaterThanOrEqual(a.plateW);
            expect(b.plateH).toBeGreaterThanOrEqual(a.plateH);
          }
        }
      }
    });
  }
});
