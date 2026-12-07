import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ANIMALS } from './animals';
import { HUNT, HUNT_UNIT, isHuntLesson, LESSON_TARGETS, LESSONS, UNITS, unitOf } from './course';
import {
  COURSE_ITEM_COUNT,
  HUNT_BANDS,
  HUNT_MIN_SPAN,
  ITEM_COUNT,
  ITEMS,
  itemsOf,
  millSpan,
  QUESTION_OF_ITEM,
} from './items';

describe('items', () => {
  it('there are 84 of the course and 11 of the Hunt, with ids equal to their index and unique keys', () => {
    expect(COURSE_ITEM_COUNT).toBe(84);
    expect(ITEM_COUNT).toBe(95);
    ITEMS.forEach((it, i) => expect(it.id).toBe(i));
    expect(new Set(ITEMS.map((i) => i.key)).size).toBe(ITEM_COUNT);
  });

  it('counts by kind', () => {
    const n = (k: Parameters<typeof itemsOf>[0]): number => itemsOf(k).length;
    expect([n('elev'), n('wind'), n('clock'), n('read'), n('mill'), n('call')]).toEqual([
      10, 10, 12, 8, 20, 24,
    ]);
    expect(n('hunt')).toBe(11);
  });

  it('a milling item exists only where the plate can be milled inside the course', () => {
    expect(millSpan(30, 3)).toBeNull();
    expect(millSpan(6, 0)).toBeNull();
    const span = millSpan(30, 1);
    expect(span?.[0]).toBeCloseTo(416.7, 0);
    expect(span?.[1]).toBeCloseTo(641, 0);
  });

  it('dope, wind, calls and hunt holds belong to the rifle; the rest do not', () => {
    for (const it of ITEMS)
      expect(it.perRifle).toBe(
        it.kind === 'elev' || it.kind === 'wind' || it.kind === 'call' || it.kind === 'hunt',
      );
  });

  it('the Hunt is appended: the 84 before it keep their ids and keys', () => {
    // The keys as `main` had them before the Hunt, in id order.
    const before = JSON.parse(
      readFileSync('tests/fixtures/item-keys-pre-hunt.json', 'utf8'),
    ) as string[];
    expect(before).toHaveLength(84);
    expect(ITEMS.slice(0, 84).map((i) => i.key)).toEqual(before);
    ITEMS.slice(0, 84).forEach((it) => {
      expect(it.kind).not.toBe('hunt');
      expect(it.animal).toBeNull();
    });
    ITEMS.slice(84).forEach((it) => expect(it.kind).toBe('hunt'));
  });

  it('a hunt item for each animal and band its furthest range leaves 50 of', () => {
    expect(HUNT_BANDS).toEqual([
      [100, 250],
      [250, 400],
      [400, 600],
    ]);
    const keys = itemsOf('hunt').map((i) => ITEMS[i]!.key);
    expect(keys).toEqual([
      'hunt:elk:0',
      'hunt:elk:1',
      'hunt:elk:2',
      'hunt:muledeer:0',
      'hunt:muledeer:1',
      'hunt:muledeer:2',
      // A whitetail is never asked past 400: nothing is left of the far band.
      'hunt:whitetail:0',
      'hunt:whitetail:1',
      'hunt:pronghorn:0',
      'hunt:pronghorn:1',
      'hunt:pronghorn:2',
    ]);
    for (const a of ANIMALS)
      HUNT_BANDS.forEach(([from, to], b) => {
        const has = keys.includes(`hunt:${a.id}:${b}`);
        expect(has, `${a.id} ${b}`).toBe(Math.min(a.maxRange, to) - from >= HUNT_MIN_SPAN);
      });
    expect(QUESTION_OF_ITEM.hunt).toBe('hunt');
  });
});

describe('course', () => {
  it('ten units; nine have three strings and the tenth is the Match', () => {
    expect(UNITS).toHaveLength(10);
    // And the Hunt's three, which are in no unit of the ten.
    expect(Object.keys(LESSONS)).toHaveLength(9 * 3 + 2 + 3);
    expect(LESSONS['match']?.target).toBe(0);
    expect(LESSONS['u1-test']?.target).toBe(15);
  });

  it('every teaching unit has items, and units 1 to 8 cover every item once', () => {
    const seen = UNITS.slice(0, 8).flatMap((u) => [...u.items]);
    expect(seen.sort((a, b) => a - b)).toEqual(
      ITEMS.filter((i) => i.kind !== 'hunt').map((i) => i.id),
    );
  });

  it('the Hunt is a unit of its own, outside the ten: three strings over the hunt items', () => {
    expect(UNITS.some((u) => u.n === HUNT_UNIT || u.ask === 'hunt')).toBe(false);
    for (const u of UNITS) for (const i of u.items) expect(ITEMS[i]!.kind).not.toBe('hunt');
    expect(HUNT.lessons).toEqual(['hunt-open', 'hunt-peek', 'hunt-test']);
    expect(HUNT.items).toEqual(itemsOf('hunt'));
    expect(unitOf(HUNT_UNIT)).toBe(HUNT);
    expect(unitOf(3)).toBe(UNITS[2]);
    const t = LESSON_TARGETS;
    expect(HUNT.lessons.map((id) => LESSONS[id]!.target)).toEqual([t.open, t.peek, t.test]);
    for (const id of HUNT.lessons) {
      expect(LESSONS[id]).toMatchObject({ unit: HUNT_UNIT, ask: 'hunt', items: HUNT.items });
      expect(isHuntLesson(id)).toBe(true);
    }
    expect(isHuntLesson('u1-open')).toBe(false);
    expect(isHuntLesson(null)).toBe(false);
    // Cold Bore's table spec is the ten units' items, as it was.
    expect(LESSONS['coldbore']!.items).toHaveLength(COURSE_ITEM_COUNT);
  });
});
