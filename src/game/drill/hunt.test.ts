import { describe, expect, it } from 'vitest';
import { createSolver, windHold } from '../../ballistics';
import type { Solver } from '../../ballistics';
import { animalById, ANIMALS, HUNT_MIN_RANGE } from '../../content/animals';
import { GRADING, SCOPE_VIEW } from '../../content/grading';
import { HUNT_RULES } from '../../content/hunt';
import { HUNT_BANDS, ITEMS, itemsOf, WIND_STRENGTHS } from '../../content/items';
import { LOADS, rifleFromLoad } from '../../content/loads';
import { clockFactor } from '../../ballistics';
import { createRng } from '../../engine/rng';
import { convertRifle } from '../../meta';
import { millRange, subtend, vitalRadius } from '../../optics';
import type { Question, Rifle } from '../../sim/types';
import {
  fairHuntItems,
  HUNT_RANGE_STEP,
  HUNT_ZOOM_BELOW,
  huntHoldLimit,
  huntQuestion,
  huntRanges,
  huntZoom,
  isFairHunt,
  questionForItem,
} from './index';

const HUNT_ITEMS = itemsOf('hunt');
const DRAWS = 60;

/** The four example loads, in yards and in metres, mil and MOA, zeroed at 100 and at 200. */
function rifles(): Rifle[] {
  const out: Rifle[] = [];
  for (const load of LOADS)
    for (const system of ['imperial', 'metric'] as const)
      for (const unit of ['mil', 'moa'] as const)
        for (const zero of [100, 200]) {
          let r = rifleFromLoad(load);
          r.zero = zero;
          if (unit === 'moa') r.scope = { unit: 'moa', plane: 'sfp', pattern: 'moatree' };
          if (system === 'metric') r = convertRifle(r, 'metric');
          out.push(r);
        }
  return out;
}
const SOLVERS: Solver[] = rifles().map(createSolver);
const label = (s: Solver): string =>
  `${s.rifle.name} ${s.rifle.system} ${s.rifle.scope.unit} zero ${s.rifle.zero}`;

/** A rifle that drops like a stone: most of the Hunt is out of its reach. */
function weak(): Solver {
  const r = rifleFromLoad(LOADS[0]!);
  r.mv = Math.round(r.mv * 0.35);
  r.bc = r.bc * 0.4;
  return createSolver(r);
}

function expectFair(q: Question, itemId: number, s: Solver): void {
  const item = ITEMS[itemId]!;
  const a = animalById(item.animal!);
  const sys = s.rifle.system;
  const where = `${label(s)} ${item.key} at ${q.range}`;
  expect(q.kind).toBe('hunt');
  expect(q.steps).toEqual(['range', 'hold']);
  expect(q.items).toEqual([itemId]);
  expect(q.animal).toBe(a.id);
  expect(q.plate).toBeNull();
  expect(q.rangeShown).toBe(false);
  expect([-1, 1]).toContain(q.facing);
  // In the band, a multiple of five, and never past the animal's furthest range.
  const band = HUNT_BANDS[item.band]!;
  expect(q.range % HUNT_RANGE_STEP, where).toBe(0);
  expect(q.range, where).toBeGreaterThanOrEqual(Math.max(HUNT_MIN_RANGE, band[0]));
  expect(q.range, where).toBeLessThanOrEqual(Math.min(a.maxRange, band[1]));
  if (item.band < HUNT_BANDS.length - 1) expect(q.range, where).toBeLessThan(band[1]);
  // The chest is stated in the rifle's units and subtends what it should.
  expect(q.sizeH).toBe(a.chest[sys]);
  expect(q.sizeW).toBe(a.vital[sys]);
  expect(q.plateH, where).toBeCloseTo(subtend(a.chest[sys], q.range, sys), 12);
  expect(q.plateW, where).toBeCloseTo(2 * vitalRadius(a.id) * q.plateH, 12);
  // Milling the chest gives the range back.
  expect(millRange(q.sizeH, q.plateH, sys), where).toBeCloseTo(q.range, 6);
  // It can be read against the reticle.
  expect(q.plateH, where).toBeGreaterThanOrEqual(HUNT_RULES.minChestMils - 1e-9);
  expect(q.plateH, where).toBeLessThanOrEqual(HUNT_RULES.maxChestMils + 1e-9);
  // The hold-over can be laid at the power it starts at, with room.
  const hold = s.at(q.range).elev;
  expect(Math.abs(hold), where).toBeLessThanOrEqual(huntHoldLimit(q.zoom) + 1e-9);
  expect(Math.abs(hold), where).toBeLessThan(SCOPE_VIEW.aimLimit / q.zoom);
  expect(q.zoom, where).toBe(huntZoom(q.plateH, hold));
  if (q.zoom === 2) expect(q.plateH, where).toBeLessThan(HUNT_ZOOM_BELOW);
  // Ranged wrong by the fair margin and held perfectly for that range, it is still in the vitals.
  expect(isFairHunt(a, q.range, s), where).toBe(true);
  for (const sign of [-1, 1]) {
    const said = q.range * (1 + sign * GRADING.fairRangeFrac);
    const miss = Math.abs(s.at(said).elev - hold);
    expect(miss, where).toBeLessThanOrEqual(q.plateW / 2 + 1e-9);
  }
  // A light wind or none, from an hour that is worth something, and never a wide hold-off.
  if (q.wind) {
    const light = HUNT_RULES.windStrengths.map((i) => WIND_STRENGTHS[sys][i]!);
    expect(q.wind.speed, where).toBeGreaterThanOrEqual(1);
    expect(q.wind.speed, where).toBeLessThanOrEqual(Math.max(...light.map((b) => b[1])));
    expect(clockFactor(q.wind.clock), where).toBeGreaterThan(0);
    const off = Math.abs(windHold(s, q.range, q.wind.speed, q.wind.clock));
    expect(off, where).toBeLessThanOrEqual(
      (SCOPE_VIEW.aimLimit / q.zoom) * HUNT_RULES.windShare + 1e-9,
    );
  }
}

describe('huntQuestion', () => {
  it('there is a hunt item for the question maker to ask, and it asks through questionForItem', () => {
    expect(HUNT_ITEMS).toHaveLength(11);
    const s = SOLVERS[0]!;
    const a = questionForItem(HUNT_ITEMS[0]!, s, createRng('same'));
    const b = huntQuestion(HUNT_ITEMS[0]!, s, createRng('same'));
    expect(a).toEqual(b);
    expect(() => huntQuestion(0, s, createRng('x'))).toThrow();
  });

  for (const s of SOLVERS) {
    it(`every hunt item is asked fairly: ${label(s)}`, () => {
      const rng = createRng(`hunt ${label(s)}`);
      // Every example load can be asked every hunt item, in every unit and at both zeros.
      expect(fairHuntItems(s)).toEqual(HUNT_ITEMS);
      for (const id of HUNT_ITEMS) {
        expect(huntRanges(id, s).length, ITEMS[id]!.key).toBeGreaterThan(0);
        for (let i = 0; i < DRAWS; i++) expectFair(huntQuestion(id, s, rng), id, s);
      }
    });
  }

  it('is deterministic from the seed, and different for another', () => {
    const s = SOLVERS[0]!;
    const run = (seed: string): Question[] => {
      const rng = createRng(seed);
      return HUNT_ITEMS.flatMap((id) => [huntQuestion(id, s, rng), huntQuestion(id, s, rng)]);
    };
    expect(run('a')).toEqual(run('a'));
    expect(run('a')).not.toEqual(run('b'));
  });

  it('faces both ways, has no wind about one time in four, and draws across the band', () => {
    const s = SOLVERS[0]!;
    const rng = createRng('spread');
    const id = HUNT_ITEMS[1]!;
    let left = 0;
    let calm = 0;
    const ranges = new Set<number>();
    const hours = new Set<number>();
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const q = huntQuestion(id, s, rng);
      if (q.facing === -1) left++;
      if (!q.wind) calm++;
      else hours.add(q.wind.clock);
      ranges.add(q.range);
    }
    expect(left / n).toBeGreaterThan(0.44);
    expect(left / n).toBeLessThan(0.56);
    expect(calm / n).toBeGreaterThan(HUNT_RULES.calmChance - 0.04);
    expect(calm / n).toBeLessThan(HUNT_RULES.calmChance + 0.04);
    expect(ranges.size).toBe(huntRanges(id, s).length);
    // Every hour with value, and neither of the two with none.
    expect([...hours].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 7, 8, 9, 10, 11]);
  });

  it('an animal that fills the glass is not asked: the chest has to fit the reticle', () => {
    const s = SOLVERS[0]!;
    const elkNear = HUNT_ITEMS.find((i) => ITEMS[i]!.key === 'hunt:elk:0')!;
    const ranges = huntRanges(elkNear, s);
    // 25 in reads 4.5 mils at about 154 yards.
    expect(ranges[0]).toBe(155);
    expect(ranges.at(-1)).toBe(245);
    const pronghorn = HUNT_ITEMS.find((i) => ITEMS[i]!.key === 'hunt:pronghorn:0')!;
    expect(huntRanges(pronghorn, s)[0]).toBe(100);
  });

  it('starts at high power only for a small chest whose hold still fits there', () => {
    expect(huntZoom(1.0, 1.2)).toBe(2);
    expect(huntZoom(1.0, -1.2)).toBe(2);
    expect(huntZoom(1.0, huntHoldLimit(2) + 0.1)).toBe(1);
    expect(huntZoom(HUNT_ZOOM_BELOW + 0.01, 0.5)).toBe(1);
    expect(huntZoom(1.0, huntHoldLimit(1) + 0.1)).toBe(0);
    expect(huntHoldLimit(1)).toBe(SCOPE_VIEW.aimLimit - HUNT_RULES.holdRoom);
    expect(huntHoldLimit(2)).toBe(SCOPE_VIEW.aimLimit / 2 - HUNT_RULES.holdRoom);
  });

  it('a rifle that cannot hold over that far is asked nearer, and its far items are left out', () => {
    const s = weak();
    const fair = fairHuntItems(s);
    expect(fair.length).toBeGreaterThan(0);
    expect(fair.length).toBeLessThan(HUNT_ITEMS.length);
    const rng = createRng('weak');
    for (const id of HUNT_ITEMS) {
      const item = ITEMS[id]!;
      const a = animalById(item.animal!);
      for (let i = 0; i < 20; i++) {
        const q = huntQuestion(id, s, rng);
        const hold = Math.abs(s.at(q.range).elev);
        // Whatever it falls back to can still be laid and read.
        expect(hold, item.key).toBeLessThanOrEqual(huntHoldLimit(1) + 1e-9);
        expect(q.range).toBeGreaterThanOrEqual(HUNT_MIN_RANGE);
        expect(q.range).toBeLessThanOrEqual(a.maxRange);
        if (!fair.includes(id)) expect(q.range, item.key).toBeLessThan(HUNT_BANDS[item.band]![0]);
      }
    }
  });

  it('eases a wind whose hold-off would be too wide', () => {
    // At high power the limit is half as wide: no wind drawn there may pass half of it.
    const rng = createRng('ease');
    for (const s of SOLVERS.slice(0, 8)) {
      for (const id of HUNT_ITEMS) {
        for (let i = 0; i < 40; i++) {
          const q = huntQuestion(id, s, rng);
          if (!q.wind) continue;
          const off = Math.abs(windHold(s, q.range, q.wind.speed, q.wind.clock));
          expect(off).toBeLessThanOrEqual((SCOPE_VIEW.aimLimit / q.zoom) * 0.5 + 1e-9);
        }
      }
    }
  });

  it('every animal is asked, each in its own sizes', () => {
    const s = SOLVERS.find((x) => x.rifle.system === 'metric')!;
    const rng = createRng('metric');
    const seen = new Set<string>();
    for (const id of HUNT_ITEMS) {
      const q = huntQuestion(id, s, rng);
      seen.add(q.animal!);
      expect(q.sizeH).toBe(animalById(q.animal!).chest.metric);
    }
    expect([...seen].sort()).toEqual(ANIMALS.map((a) => a.id).sort());
  });
});
