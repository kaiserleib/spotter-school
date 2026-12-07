import { describe, expect, it } from 'vitest';
import { isHuntLesson, LESSON_IDS, MATCH_ID, REVIEW_ID, UNITS } from '../content/course';
import { dueCount } from '../game/srs';
import { applyLesson, createDefaultSave, type SaveData } from '../meta';
import { debugSave } from '../ui/debugSaves';
import {
  CARD_GAP,
  CARD_W,
  courseCards,
  courseFocus,
  courseItems,
  courseNav,
  HEADER_ROW,
  scrollToShow,
  stringState,
} from './courseModel';

const TODAY = 20000;
const fresh = (): SaveData => debugSave('fresh', TODAY);
const mid = (): SaveData => debugSave('mid', TODAY);
const all = (): SaveData => debugSave('all', TODAY);

/** `save` after finishing `lessonId` with every shot a hit. */
function finish(save: SaveData, lessonId: string): SaveData {
  const summary = {
    lessonId,
    completed: true,
    ceasedFire: false,
    shots: 12,
    hits: 12,
    xp: 0,
    promoted: 0,
    bestStreak: 12,
    coldBore: null,
    stages: 0,
    bestStage: 0,
  };
  return applyLesson(save, summary, save.memory, TODAY).save;
}

describe('course cards', () => {
  it('a new player sees ten units, no Cold Bore, and only the first string open', () => {
    const cards = courseCards(fresh(), TODAY);
    expect(cards.map((c) => c.unit)).toEqual(UNITS.map((u) => u.n));
    expect(cards.every((c) => !c.patch)).toBe(true);
    const items = courseItems(fresh(), TODAY);
    expect(items.filter((i) => i.state !== 'locked')).toEqual([{ id: 'u1-open', state: 'open' }]);
  });

  it('lists every string of the course once, by its lesson id', () => {
    const ids = courseItems(all(), TODAY).map((i) => i.id);
    // The Hunt's strings are on its own screen, not here.
    expect([...ids].sort()).toEqual(LESSON_IDS.filter((id) => !isHuntLesson(id)).sort());
    expect(ids[0]).toBe(REVIEW_ID);
    expect(ids[ids.length - 1]).toBe(MATCH_ID);
  });

  it('units have three strings and the Match one wide button', () => {
    const cards = courseCards(fresh(), TODAY);
    for (const c of cards.slice(0, 9)) {
      expect(c.buttons.map((b) => b.label)).toEqual(['OPEN', 'PEEK', 'QUAL']);
      for (const b of c.buttons) expect(b.x + b.w).toBeLessThanOrEqual(CARD_W - 8);
    }
    const match = cards[9];
    expect(match?.buttons.map((b) => b.id)).toEqual([MATCH_ID]);
    expect(match?.buttons[0]?.label).toBe('THE MATCH');
  });

  it('cards stack without overlapping', () => {
    const cards = courseCards(mid(), TODAY);
    for (let i = 1; i < cards.length; i++) {
      const prev = cards[i - 1];
      const cur = cards[i];
      if (prev && cur) expect(cur.y).toBe(prev.y + prev.h + CARD_GAP);
    }
  });

  it('mid: four units passed with their patches, the fifth under way, the rest locked', () => {
    const save = mid();
    const cards = courseCards(save, TODAY);
    expect(cards[0]?.unit).toBe(0);
    expect(cards.filter((c) => c.patch).map((c) => c.unit)).toEqual([1, 2, 3, 4]);
    expect(stringState(save, 'u4-test')).toBe('done');
    expect(stringState(save, 'u5-open')).toBe('done');
    expect(stringState(save, 'u5-peek')).toBe('open');
    expect(stringState(save, 'u5-test')).toBe('locked');
    expect(stringState(save, 'u6-open')).toBe('locked');
    expect(stringState(save, MATCH_ID)).toBe('locked');
  });

  it("Cold Bore shows how many of the passed units' items are due", () => {
    const save = mid();
    const card = courseCards(save, TODAY)[0];
    expect(card?.buttons[0]?.id).toBe(REVIEW_ID);
    expect(card?.due).toBe(dueCount(save.memory, save.progress.patches, TODAY));
    expect(card?.due).toBeGreaterThan(0);
    // Nothing is due for a player who has everything mastered and scheduled ahead.
    expect(courseCards(all(), TODAY)[0]?.due).toBe(0);
  });

  it('a finished string shows as finished and opens the next', () => {
    let save = { ...createDefaultSave(), onboarded: true };
    save = finish(save, 'u1-open');
    expect(stringState(save, 'u1-open')).toBe('done');
    expect(stringState(save, 'u1-peek')).toBe('open');
    expect(stringState(save, 'u1-test')).toBe('locked');
  });

  it('a passed Qualification unlocks the next unit and Cold Bore', () => {
    let save = { ...createDefaultSave(), onboarded: true };
    for (const id of ['u1-open', 'u1-peek']) save = finish(save, id);
    expect(stringState(save, 'u2-open')).toBe('locked');
    expect(courseCards(save, TODAY)[0]?.unit).toBe(1);
    save = finish(save, 'u1-test');
    expect(stringState(save, 'u2-open')).toBe('open');
    const cards = courseCards(save, TODAY);
    expect(cards[0]?.unit).toBe(0);
    expect(cards[1]?.patch).toBe(true);
  });
});

describe('focus on entry', () => {
  it('is the first string that can be started and never was finished', () => {
    expect(courseFocus(fresh())).toBe('u1-open');
    expect(courseFocus(mid())).toBe('u5-peek');
    expect(courseFocus(finish(mid(), 'u5-peek'))).toBe('u5-test');
  });

  it('is Cold Bore once the whole course is finished', () => {
    expect(courseFocus(all())).toBe(REVIEW_ID);
  });
});

describe('keyboard navigation', () => {
  const cards = courseCards(mid(), TODAY);

  it('moves by card and keeps the column where it can', () => {
    expect(courseNav(cards, 2, 2, 0, 1)).toEqual({ row: 3, col: 2 });
    expect(courseNav(cards, 2, 2, 0, -1)).toEqual({ row: 1, col: 2 });
    // Cold Bore and the Match have one button.
    expect(courseNav(cards, 1, 2, 0, -1)).toEqual({ row: 0, col: 0 });
    expect(courseNav(cards, cards.length - 2, 2, 0, 1)).toEqual({ row: cards.length - 1, col: 0 });
  });

  it('stays inside a card sideways', () => {
    expect(courseNav(cards, 2, 0, -1, 0)).toEqual({ row: 2, col: 0 });
    expect(courseNav(cards, 2, 0, 1, 0)).toEqual({ row: 2, col: 1 });
    expect(courseNav(cards, 2, 2, 1, 0)).toEqual({ row: 2, col: 2 });
  });

  it("reaches the rifle's name above the list and BACK below it, and stops there", () => {
    expect(courseNav(cards, 0, 0, 0, -1)).toEqual({ row: HEADER_ROW, col: 0 });
    expect(courseNav(cards, HEADER_ROW, 0, 0, -1)).toEqual({ row: HEADER_ROW, col: 0 });
    expect(courseNav(cards, HEADER_ROW, 0, 0, 1)).toEqual({ row: 0, col: 0 });
    expect(courseNav(cards, cards.length - 1, 0, 0, 1)).toEqual({ row: cards.length, col: 0 });
    expect(courseNav(cards, cards.length, 0, 0, 1)).toEqual({ row: cards.length, col: 0 });
  });
});

describe('scrolling a card into view', () => {
  const cards = courseCards(mid(), TODAY);
  const viewH = 330;

  it('does not move for a card already in view', () => {
    const first = cards[0];
    if (first) expect(scrollToShow(0, first, viewH)).toBe(0);
  });

  it('scrolls just far enough, down and back up', () => {
    const last = cards[cards.length - 1];
    const first = cards[0];
    if (!last || !first) throw new Error('no cards');
    const down = scrollToShow(0, last, viewH);
    expect(down).toBe(last.y + last.h + CARD_GAP - viewH);
    expect(scrollToShow(down, last, viewH)).toBe(down);
    expect(scrollToShow(down, first, viewH)).toBe(0);
  });
});
