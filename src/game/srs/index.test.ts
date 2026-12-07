import { describe, expect, it } from 'vitest';
import { LESSON_TARGETS, LESSONS, MATCH_ID, REVIEW_ID, UNITS } from '../../content/course';
import { COURSE_ITEM_COUNT, ITEM_COUNT, itemsOf } from '../../content/items';
import { SRS } from '../../content/srs';
import { createRng } from '../../engine/rng';
import type { Memory } from '../../sim/types';
import { createMemory } from '../../sim/world';
import {
  applyGrade,
  clearQueue,
  coldBorePlan,
  coldBoreSpec,
  countDue,
  createAsked,
  createQueue,
  drawItem,
  dueCount,
  dueRequeue,
  isDue,
  isNew,
  lessonPool,
  masteredCount,
  requeue,
  reviewPool,
  strengthHistogram,
} from './index';

const TODAY = 100;
const ITEM = 42;
const DRAWS = 10000;

/** Marks `item` as answered before, at `strength`, due on `due`. */
function learn(m: Memory, item: number, strength: number, due: number, wrong = 0): void {
  m.strength[item] = strength;
  m.due[item] = due;
  m.seen[item] = 1 + wrong;
  m.wrong[item] = wrong;
}

function memoryWith(strength: number, due: number): Memory {
  const m = createMemory();
  if (strength > 0) learn(m, ITEM, strength, due);
  return m;
}

const unitItems = (n: number): readonly number[] => UNITS[n - 1]!.items;

describe('applyGrade: right with credit', () => {
  it('goes up one step at every strength, due by the strength reached', () => {
    for (let s = 0; s < SRS.maxStrength; s++) {
      const m = memoryWith(s, TODAY);
      expect(applyGrade(m, ITEM, true, true, TODAY)).toEqual({ from: s, to: s + 1 });
      expect(m.strength[ITEM]).toBe(s + 1);
      expect(m.due[ITEM]).toBe(TODAY + SRS.intervalDays[s + 1]!);
    }
  });

  it('the intervals are the design’s: 0, 0, 1, 3, 7, 21 days', () => {
    expect(SRS.intervalDays).toEqual([0, 0, 1, 3, 7, 21]);
    const m = createMemory();
    const dues: number[] = [];
    let day = TODAY;
    for (let s = 0; s < SRS.maxStrength; s++) {
      applyGrade(m, ITEM, true, true, day);
      dues.push(m.due[ITEM]! - day);
      // Answered next on the day it comes due.
      day = m.due[ITEM]!;
    }
    expect(dues).toEqual([0, 1, 3, 7, 21]);
    expect(m.strength[ITEM]).toBe(SRS.maxStrength);
  });

  it('goes up only when the item was due: right again too soon proves nothing', () => {
    const m = memoryWith(2, TODAY + 1);
    expect(applyGrade(m, ITEM, true, true, TODAY)).toEqual({ from: 2, to: 2 });
    expect(m.due[ITEM]).toBe(TODAY + 1);
    expect(applyGrade(m, ITEM, true, true, TODAY + 1)).toEqual({ from: 2, to: 3 });
    expect(m.due[ITEM]).toBe(TODAY + 1 + SRS.intervalDays[3]!);
  });

  it('a new item climbs to 2 in one day, and no further', () => {
    const m = createMemory();
    for (let i = 0; i < 5; i++) applyGrade(m, ITEM, true, true, TODAY);
    expect(m.strength[ITEM]).toBe(2);
    expect(m.due[ITEM]).toBe(TODAY + SRS.intervalDays[2]!);
  });

  it('mastered stays mastered and the long interval starts again', () => {
    const m = memoryWith(SRS.maxStrength, TODAY);
    expect(applyGrade(m, ITEM, true, true, TODAY)).toEqual({
      from: SRS.maxStrength,
      to: SRS.maxStrength,
    });
    expect(m.due[ITEM]).toBe(TODAY + SRS.intervalDays[SRS.maxStrength]!);
  });
});

describe('applyGrade: right without credit', () => {
  it('new → 1, due today', () => {
    const m = memoryWith(0, 0);
    expect(applyGrade(m, ITEM, true, false, TODAY)).toEqual({ from: 0, to: 1 });
    expect(m.due[ITEM]).toBe(TODAY);
  });

  it('at 1 or more: strength unchanged, due today', () => {
    for (let s = 1; s <= SRS.maxStrength; s++) {
      for (const due of [TODAY - 3, TODAY + 9]) {
        const m = memoryWith(s, due);
        expect(applyGrade(m, ITEM, true, false, TODAY)).toEqual({ from: s, to: s });
        expect(m.strength[ITEM]).toBe(s);
        expect(m.due[ITEM]).toBe(TODAY);
      }
    }
  });
});

describe('applyGrade: wrong', () => {
  it('at any strength → 1, due today, with or without credit', () => {
    for (let s = 0; s <= SRS.maxStrength; s++) {
      for (const credit of [true, false]) {
        const m = memoryWith(s, TODAY + 9);
        expect(applyGrade(m, ITEM, false, credit, TODAY)).toEqual({ from: s, to: 1 });
        expect(m.strength[ITEM]).toBe(1);
        expect(m.due[ITEM]).toBe(TODAY);
        expect(m.wrong[ITEM]).toBe(1);
      }
    }
  });
});

describe('applyGrade: counters', () => {
  it('counts seen on every answer and wrong on wrong ones, and touches no other item', () => {
    const m = createMemory();
    applyGrade(m, ITEM, true, true, TODAY);
    applyGrade(m, ITEM, false, true, TODAY);
    applyGrade(m, ITEM, true, false, TODAY);
    expect(m.seen[ITEM]).toBe(3);
    expect(m.wrong[ITEM]).toBe(1);
    expect(m.seen.reduce((a, b) => a + b, 0)).toBe(3);
    expect(m.wrong.reduce((a, b) => a + b, 0)).toBe(1);
    expect(m.strength.reduce((a, b) => a + b, 0)).toBe(1);
  });
});

describe('isNew, isDue and countDue', () => {
  it('a new item is new and never due', () => {
    const m = createMemory();
    expect(isNew(m, ITEM)).toBe(true);
    expect(isDue(m, ITEM, TODAY)).toBe(false);
  });

  it('an answered item is not new, and is due on its day and after, not before', () => {
    expect(isNew(memoryWith(3, TODAY), ITEM)).toBe(false);
    expect(isDue(memoryWith(3, TODAY), ITEM, TODAY)).toBe(true);
    expect(isDue(memoryWith(3, TODAY - 5), ITEM, TODAY)).toBe(true);
    expect(isDue(memoryWith(3, TODAY + 1), ITEM, TODAY)).toBe(false);
  });

  it('one graded answer makes an item seen and due', () => {
    const m = createMemory();
    applyGrade(m, ITEM, false, false, TODAY);
    expect(isNew(m, ITEM)).toBe(false);
    expect(isDue(m, ITEM, TODAY)).toBe(true);
  });

  it('countDue counts only the items given', () => {
    const m = createMemory();
    for (const i of [1, 2, 3, 4]) learn(m, i, 2, TODAY);
    m.due[4] = TODAY + 1;
    expect(countDue(m, [1, 2, 4, 5], TODAY)).toBe(2);
    expect(countDue(m, [], TODAY)).toBe(0);
  });
});

describe('pools', () => {
  it('a lesson pool is a copy of the spec’s items', () => {
    for (const spec of Object.values(LESSONS)) {
      const pool = lessonPool(spec);
      expect(pool).toEqual(spec.items);
      expect(pool).not.toBe(spec.items);
    }
  });

  it('the review pool is empty for a new player, in every string', () => {
    const m = createMemory();
    for (const spec of Object.values(LESSONS)) expect(reviewPool(m, spec, TODAY)).toEqual([]);
  });

  it('the review pool is empty for unit 1 whatever is due', () => {
    const m = createMemory();
    for (let i = 0; i < ITEM_COUNT; i++) learn(m, i, 2, TODAY);
    for (const id of UNITS[0]!.lessons) expect(reviewPool(m, LESSONS[id]!, TODAY)).toEqual([]);
  });

  it('is the due items of earlier units only', () => {
    const m = createMemory();
    const [a, notDue, fresh] = unitItems(1); // unit 1
    const b = unitItems(2)[0]!;
    const c = unitItems(3)[0]!;
    for (const i of [a!, b, c]) learn(m, i, 2, TODAY);
    learn(m, notDue!, 2, TODAY + 1);
    expect(isNew(m, fresh!)).toBe(true);
    expect(reviewPool(m, LESSONS['u2-open']!, TODAY)).toEqual([a]);
    expect(reviewPool(m, LESSONS['u3-peek']!, TODAY)).toEqual([a, b]);
    expect(reviewPool(m, LESSONS['u4-test']!, TODAY)).toEqual([a!, b, c].sort((x, y) => x - y));
  });

  it('lists an item once and never one of the string’s own', () => {
    const m = createMemory();
    for (let i = 0; i < ITEM_COUNT; i++) learn(m, i, 1, TODAY);
    for (let n = 2; n <= 8; n++) {
      const spec = LESSONS[`u${n}-test`]!;
      const pool = reviewPool(m, spec, TODAY);
      const want = new Set(UNITS.slice(0, n - 1).flatMap((u) => u.items));
      expect(new Set(pool).size).toBe(pool.length);
      expect(new Set(pool)).toEqual(want);
      expect(pool.some((i) => spec.items.includes(i))).toBe(false);
    }
  });

  it('units 9 and 10 and Cold Bore have no review pool', () => {
    const m = createMemory();
    for (let i = 0; i < ITEM_COUNT; i++) learn(m, i, 1, TODAY);
    for (const id of ['u9-open', 'u9-peek', 'u9-test', MATCH_ID, REVIEW_ID]) {
      expect(reviewPool(m, LESSONS[id]!, TODAY)).toEqual([]);
    }
  });
});

describe('drawItem', () => {
  function tally(
    pool: number[],
    m: Memory,
    asked: Uint8Array,
    help: boolean,
    seed: string,
  ): Map<number, number> {
    const rng = createRng(seed);
    const counts = new Map<number, number>();
    for (let i = 0; i < DRAWS; i++) {
      const item = drawItem(m, pool, asked, TODAY, rng, help);
      counts.set(item, (counts.get(item) ?? 0) + 1);
    }
    return counts;
  }

  function expectShares(counts: Map<number, number>, weights: Record<number, number>): void {
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    for (const [item, w] of Object.entries(weights)) {
      const want = (w / total) * DRAWS;
      const got = counts.get(Number(item)) ?? 0;
      expect(Math.abs(got - want) / want, `item ${item}: ${got} vs ${want}`).toBeLessThan(0.15);
    }
  }

  it('returns −1 for an empty pool', () => {
    expect(drawItem(createMemory(), [], createAsked(), TODAY, createRng(1), false)).toBe(-1);
  });

  it('a new item comes up about 8 times as often as one that is not due', () => {
    const m = createMemory();
    learn(m, 11, 3, TODAY + 1);
    const counts = tally([10, 11], m, createAsked(), false, 'new-vs-not-due');
    const ratio = counts.get(10)! / counts.get(11)!;
    expect(SRS.weightNew / SRS.weightNotDue).toBe(8);
    expect(ratio).toBeGreaterThan(6.5);
    expect(ratio).toBeLessThan(9.5);
  });

  it('weights by state: new, due, due and missed, not due', () => {
    const m = createMemory();
    // 10 new · 11 due · 12 due, missed before · 13 not due · 14 not due, missed before
    learn(m, 11, 3, TODAY);
    learn(m, 12, 1, TODAY - 2, 2);
    learn(m, 13, 3, TODAY + 1);
    learn(m, 14, 2, TODAY + 1, 1);
    const counts = tally([10, 11, 12, 13, 14], m, createAsked(), false, 'weights');
    expectShares(counts, {
      10: SRS.weightNew,
      11: SRS.weightDue,
      12: SRS.weightSeen,
      13: SRS.weightNotDue,
      14: SRS.weightNotDue,
    });
  });

  it('an item already asked in this string is × repeatFactor', () => {
    const m = createMemory();
    const asked = createAsked();
    // 10 new · 11 new, asked · 12 due · 13 due, asked twice
    learn(m, 12, 2, TODAY);
    learn(m, 13, 2, TODAY);
    asked[11] = 1;
    asked[13] = 2;
    const counts = tally([10, 11, 12, 13], m, asked, false, 'repeat');
    expectShares(counts, {
      10: SRS.weightNew,
      11: SRS.weightNew * SRS.repeatFactor,
      12: SRS.weightDue,
      13: SRS.weightDue * SRS.repeatFactor,
    });
  });

  it('silent help multiplies items at helpMinStrength and up, and no others', () => {
    const m = createMemory();
    const asked = createAsked();
    const hi = SRS.helpMinStrength;
    // 20 new · 21 below, due · 22 at, due · 23 above, not due · 24 mastered, due, asked
    learn(m, 21, hi - 1, TODAY);
    learn(m, 22, hi, TODAY);
    learn(m, 23, hi + 1, TODAY + 5);
    learn(m, 24, SRS.maxStrength, TODAY);
    asked[24] = 1;
    const pool = [20, 21, 22, 23, 24];
    expectShares(tally(pool, m, asked, true, 'help'), {
      20: SRS.weightNew,
      21: SRS.weightDue,
      22: SRS.weightDue * SRS.helpFactor,
      23: SRS.weightNotDue * SRS.helpFactor,
      24: SRS.weightDue * SRS.repeatFactor * SRS.helpFactor,
    });
    expectShares(tally(pool, m, asked, false, 'help'), {
      20: SRS.weightNew,
      21: SRS.weightDue,
      22: SRS.weightDue,
      23: SRS.weightNotDue,
      24: SRS.weightDue * SRS.repeatFactor,
    });
  });

  it('is deterministic for a seed and spends one rng value per draw', () => {
    const m = createMemory();
    const asked = createAsked();
    const pool = lessonPool(LESSONS['u4-open']!);
    const a = createRng('same');
    const b = createRng('same');
    for (let i = 0; i < 200; i++) {
      expect(drawItem(m, pool, asked, TODAY, a, false)).toBe(
        drawItem(m, pool, asked, TODAY, b, false),
      );
      expect(a.next()).toBe(b.next());
    }
  });

  it('only ever returns items from the pool, and reaches all of them', () => {
    const m = createMemory();
    const asked = createAsked();
    const pool = lessonPool(LESSONS['u4-open']!);
    const rng = createRng('pool');
    const got = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const item = drawItem(m, pool, asked, TODAY, rng, false);
      expect(pool.includes(item)).toBe(true);
      got.add(item);
      asked[item] = 1;
    }
    expect(got.size).toBe(pool.length);
  });
});

describe('requeue', () => {
  it('brings an item back requeueMin to requeueMax shots later and not before', () => {
    const rng = createRng('requeue');
    const gaps = new Set<number>();
    for (let trial = 0; trial < 200; trial++) {
      const q = createQueue();
      const start = trial * 3;
      requeue(q, ITEM, start, rng);
      let shot = start;
      while (dueRequeue(q, shot) === null) {
        shot++;
        expect(shot - start).toBeLessThanOrEqual(SRS.requeueMax);
      }
      expect(shot - start).toBeGreaterThanOrEqual(SRS.requeueMin);
      gaps.add(shot - start);
      expect(dueRequeue(q, shot + 10)).toBeNull();
      expect(q.items).toHaveLength(0);
    }
    expect([...gaps].sort()).toEqual([3, 4, 5, 6]);
  });

  it('does not queue an item twice, and spends no rng on the second try', () => {
    const q = createQueue();
    const rng = createRng(7);
    const twin = createRng(7);
    requeue(q, ITEM, 0, rng);
    twin.next();
    requeue(q, ITEM, 2, rng);
    expect(rng.next()).toBe(twin.next());
    expect(q.items).toEqual([ITEM]);
    expect(dueRequeue(q, 100)).toBe(ITEM);
    expect(dueRequeue(q, 100)).toBeNull();
    requeue(q, ITEM, 100, rng);
    expect(q.items).toEqual([ITEM]);
  });

  it('hands back the oldest first when several are ready, one per call', () => {
    const q = createQueue();
    const rng = createRng(9);
    requeue(q, 5, 0, rng);
    requeue(q, 6, 1, rng);
    requeue(q, 7, 2, rng);
    expect(dueRequeue(q, 50)).toBe(5);
    expect(dueRequeue(q, 50)).toBe(6);
    expect(dueRequeue(q, 50)).toBe(7);
    expect(dueRequeue(q, 50)).toBeNull();
  });

  it('item 0 comes back as 0, not as nothing', () => {
    const q = createQueue();
    requeue(q, 0, 0, createRng(1));
    expect(dueRequeue(q, 99)).toBe(0);
  });

  it('is deterministic for a seed, and clearQueue empties it', () => {
    const a = createQueue();
    const b = createQueue();
    const ra = createRng('q');
    const rb = createRng('q');
    for (let i = 0; i < 20; i++) {
      requeue(a, i, i, ra);
      requeue(b, i, i, rb);
    }
    expect(a).toEqual(b);
    clearQueue(a);
    expect(a.items).toHaveLength(0);
    expect(dueRequeue(a, 999)).toBeNull();
  });
});

describe('coldBorePlan', () => {
  const MIN = LESSON_TARGETS.reviewMin;
  const MAX = LESSON_TARGETS.reviewMax;

  it('is every due item of the passed units, and of no other unit', () => {
    const m = createMemory();
    for (let i = 0; i < ITEM_COUNT; i++) learn(m, i, 2, TODAY);
    const plan = coldBorePlan(m, [1, 2], TODAY);
    expect(plan.items).toEqual([...unitItems(1), ...unitItems(2)].sort((a, b) => a - b));
    expect(plan.target).toBe(plan.items.length);
    expect(plan.target).toBeGreaterThanOrEqual(MIN);
    expect(plan.target).toBeLessThanOrEqual(MAX);
  });

  it('pads up to reviewMin with the weakest, then the longest unseen', () => {
    const m = createMemory();
    const items = [...unitItems(1), ...unitItems(2)];
    expect(items.length).toBeGreaterThanOrEqual(MIN + 3);
    // Two due; the rest not due, at mixed strengths and due days.
    learn(m, items[0]!, 2, TODAY);
    learn(m, items[1]!, 4, TODAY - 1);
    learn(m, items[2]!, 5, TODAY + 20);
    learn(m, items[3]!, 3, TODAY + 3);
    learn(m, items[4]!, 2, TODAY + 1);
    learn(m, items[5]!, 3, TODAY + 2);
    for (let i = 6; i < items.length; i++) learn(m, items[i]!, 4, TODAY + 5 + i);
    const plan = coldBorePlan(m, [1, 2], TODAY);
    expect(plan.items).toHaveLength(MIN);
    expect(plan.items.slice(0, 2)).toEqual([items[0], items[1]]);
    // 2 before 3 before 4; of the two at 3, the one due sooner was answered longer ago.
    expect(plan.items.slice(2, 6)).toEqual([items[4], items[5], items[3], items[6]]);
    expect(plan.target).toBe(MIN);
  });

  it('pads with never-answered items first', () => {
    const m = createMemory();
    const items = unitItems(1);
    for (let i = 1; i < items.length; i++) learn(m, items[i]!, 3, TODAY + 2);
    const plan = coldBorePlan(m, [1], TODAY);
    expect(plan.items[0]).toBe(items[0]);
    expect(new Set(plan.items).size).toBe(plan.items.length);
  });

  it('with more due than a string holds, plans reviewMax of them: the longest overdue', () => {
    const m = createMemory();
    for (let i = 0; i < ITEM_COUNT; i++) learn(m, i, 2, TODAY);
    const passed = [1, 2, 3, 4];
    expect(dueCount(m, passed, TODAY)).toBeGreaterThan(MAX);
    const late = coldBorePlan(m, passed, TODAY).items.at(-1) as number;
    m.due[late] = TODAY - 9;
    const plan = coldBorePlan(m, passed, TODAY);
    expect(plan.items).toHaveLength(MAX);
    expect(plan.items[0]).toBe(late);
    expect(plan.target).toBe(MAX);
  });

  it('nothing passed: no items, and still a target of reviewMin', () => {
    expect(coldBorePlan(createMemory(), [], TODAY)).toEqual({ items: [], target: MIN });
  });

  it('is deterministic and leaves the memory alone', () => {
    const m = createMemory();
    const rng = createRng('plan');
    for (let i = 0; i < ITEM_COUNT; i++) {
      if (rng.chance(0.7)) learn(m, i, rng.int(1, 5), TODAY + rng.int(-5, 5));
    }
    const before = JSON.stringify(m);
    const a = coldBorePlan(m, [1, 2, 3, 6], TODAY);
    expect(coldBorePlan(m, [1, 2, 3, 6], TODAY)).toEqual(a);
    expect(coldBorePlan(m, [6, 3, 2, 1], TODAY)).toEqual(a);
    expect(JSON.stringify(m)).toBe(before);
  });

  it('coldBoreSpec is the shipped spec with the plan in it, and leaves the shipped one alone', () => {
    const m = createMemory();
    for (const i of unitItems(1)) learn(m, i, 2, TODAY);
    const shipped = LESSONS[REVIEW_ID]!;
    const spec = coldBoreSpec(m, [1], TODAY);
    expect(spec).toMatchObject({ id: REVIEW_ID, unit: 0, kind: 'review', ask: 'byItem' });
    expect(spec.items).toEqual(unitItems(1));
    expect(spec.target).toBe(Math.max(MIN, unitItems(1).length));
    // The ten units' items: the Hunt's join a plan only as `extra`.
    expect(shipped.items).toHaveLength(COURSE_ITEM_COUNT);
    expect(shipped.target).toBe(MIN);
  });
});

describe('menu counts', () => {
  it('dueCount counts due items of the passed units, each once', () => {
    const m = createMemory();
    expect(dueCount(m, [1, 2, 3], TODAY)).toBe(0);
    for (let i = 0; i < ITEM_COUNT; i++) learn(m, i, 2, TODAY);
    expect(dueCount(m, [], TODAY)).toBe(0);
    expect(dueCount(m, [1], TODAY)).toBe(unitItems(1).length);
    // Units 9 and 10 share their items.
    expect(dueCount(m, [9, 10], TODAY)).toBe(unitItems(9).length);
    m.due[unitItems(1)[0]!] = TODAY + 1;
    expect(dueCount(m, [1], TODAY)).toBe(unitItems(1).length - 1);
  });

  it('masteredCount and strengthHistogram cover every item', () => {
    const m = createMemory();
    m.strength[0] = 5;
    m.strength[1] = 5;
    m.strength[2] = 3;
    m.strength[3] = 1;
    expect(masteredCount(m)).toBe(2);
    const h = strengthHistogram(m);
    expect(h).toEqual([ITEM_COUNT - 4, 1, 0, 1, 0, 2]);
  });
});

describe('Cold Bore and the Hunt', () => {
  const TODAY = 500;
  const HUNT_ITEMS = itemsOf('hunt');

  function met(m: Memory, items: readonly number[], due: number): void {
    for (const i of items) {
      m.seen[i] = 2;
      m.strength[i] = 1;
      m.due[i] = due;
    }
  }

  it('without the extra items a plan never holds a hunt item, however due they are', () => {
    const m = createMemory();
    met(m, HUNT_ITEMS, TODAY - 9);
    met(m, UNITS[0]!.items, TODAY - 1);
    const plan = coldBorePlan(m, [1], TODAY);
    expect(plan.items.length).toBeGreaterThan(0);
    for (const i of plan.items) expect(HUNT_ITEMS).not.toContain(i);
    expect(dueCount(m, [1], TODAY)).toBe(UNITS[0]!.items.length);
    // An empty list is the same as none.
    expect(coldBorePlan(m, [1], TODAY, [])).toEqual(plan);
  });

  it('with them, the hunt items that have been met and are due join; the unmet never do', () => {
    const m = createMemory();
    const seen = HUNT_ITEMS.slice(0, 4);
    met(m, seen, TODAY - 2);
    met(m, UNITS[0]!.items, TODAY - 1);
    const plan = coldBorePlan(m, [1], TODAY, HUNT_ITEMS);
    for (const i of seen) expect(plan.items).toContain(i);
    for (const i of HUNT_ITEMS.slice(4)) expect(plan.items).not.toContain(i);
    expect(dueCount(m, [1], TODAY, HUNT_ITEMS)).toBe(UNITS[0]!.items.length + seen.length);
    const spec = coldBoreSpec(m, [1], TODAY, HUNT_ITEMS);
    expect(spec.id).toBe(REVIEW_ID);
    expect(spec.items).toEqual(plan.items);
    // Not due yet: not there.
    met(m, seen, TODAY + 3);
    const later = coldBorePlan(m, [1], TODAY, HUNT_ITEMS);
    for (const i of seen) expect(later.items).not.toContain(i);
  });

  it('the plan needs no unit passed to hold hunt items (Cold Bore itself still opens with unit 1)', () => {
    const m = createMemory();
    met(m, HUNT_ITEMS, TODAY - 1);
    expect(coldBorePlan(m, [], TODAY).items).toEqual([]);
    expect(coldBorePlan(m, [], TODAY, HUNT_ITEMS).items.sort((a, b) => a - b)).toEqual(HUNT_ITEMS);
  });
});
