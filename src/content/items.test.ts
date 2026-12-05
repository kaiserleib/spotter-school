import { describe, expect, it } from 'vitest';
import { LESSONS, UNITS } from './course';
import { ITEM_COUNT, ITEMS, itemsOf, millSpan } from './items';

describe('items', () => {
  it('there are 84, with ids equal to their index and unique keys', () => {
    expect(ITEM_COUNT).toBe(84);
    ITEMS.forEach((it, i) => expect(it.id).toBe(i));
    expect(new Set(ITEMS.map((i) => i.key)).size).toBe(ITEM_COUNT);
  });

  it('counts by kind', () => {
    const n = (k: Parameters<typeof itemsOf>[0]): number => itemsOf(k).length;
    expect([n('elev'), n('wind'), n('clock'), n('read'), n('mill'), n('call')]).toEqual([
      10, 10, 12, 8, 20, 24,
    ]);
  });

  it('a milling item exists only where the plate can be milled inside the course', () => {
    expect(millSpan(30, 3)).toBeNull();
    expect(millSpan(6, 0)).toBeNull();
    const span = millSpan(30, 1);
    expect(span?.[0]).toBeCloseTo(416.7, 0);
    expect(span?.[1]).toBeCloseTo(641, 0);
  });

  it('dope, wind and calls belong to the rifle; the rest do not', () => {
    for (const it of ITEMS)
      expect(it.perRifle).toBe(it.kind === 'elev' || it.kind === 'wind' || it.kind === 'call');
  });
});

describe('course', () => {
  it('ten units; nine have three strings and the tenth is the Match', () => {
    expect(UNITS).toHaveLength(10);
    expect(Object.keys(LESSONS)).toHaveLength(9 * 3 + 2);
    expect(LESSONS['match']?.target).toBe(0);
    expect(LESSONS['u1-test']?.target).toBe(15);
  });

  it('every teaching unit has items, and units 1 to 8 cover every item once', () => {
    const seen = UNITS.slice(0, 8).flatMap((u) => [...u.items]);
    expect(seen.sort((a, b) => a - b)).toEqual(ITEMS.map((i) => i.id));
  });
});
