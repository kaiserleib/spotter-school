// The course screen's model: the cards, their strings and states for a save, where focus
// starts, and how the keyboard moves through it. Pure: no drawing, no store.
import { LESSONS, MATCH_ID, REVIEW_ID, UNITS } from '../content/course';
import { dueCount } from '../game/srs';
import {
  coldBoreExtrasOf,
  COURSE_LESSON_IDS,
  lessonFinished,
  lessonUnlocked,
  type SaveData,
} from '../meta';

export type StringState = 'locked' | 'open' | 'done';

export interface CourseButton {
  /** The lesson id: also the menu item's id. */
  id: string;
  label: string;
  state: StringState;
  /** Relative to the card's top-left. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One card of the course list, in list coordinates (y 0 is the top of the list). */
export interface CourseCard {
  /** 1..10; 0 for Cold Bore. */
  unit: number;
  title: string;
  y: number;
  h: number;
  /** The unit's patch is earned. */
  patch: boolean;
  /** Cold Bore: items due today. */
  due: number;
  buttons: CourseButton[];
}

export const CARD_X = 6;
export const CARD_W = 228;
export const CARD_H = 52;
export const REVIEW_H = 36;
export const CARD_GAP = 4;
const BTN_H = 20;
const KIND_LABELS: Readonly<Record<string, string>> = {
  open: 'OPEN',
  peek: 'PEEK',
  test: 'QUAL',
  match: 'THE MATCH',
};

export function stringState(save: Readonly<SaveData>, lessonId: string): StringState {
  if (lessonFinished(save, lessonId)) return 'done';
  return lessonUnlocked(save, lessonId) ? 'open' : 'locked';
}

/** The course as the list shows it for this save: Cold Bore once it is unlocked, then the units. */
export function courseCards(save: Readonly<SaveData>, today: number): CourseCard[] {
  const cards: CourseCard[] = [];
  let y = CARD_GAP;
  if (lessonUnlocked(save, REVIEW_ID)) {
    cards.push({
      unit: 0,
      title: 'COLD BORE',
      y,
      h: REVIEW_H,
      patch: false,
      due: dueCount(save.memory, save.progress.patches, today, coldBoreExtrasOf(save)),
      buttons: [
        { id: REVIEW_ID, label: 'COLD BORE', state: 'open', x: 30, y: 8, w: CARD_W - 41, h: BTN_H },
      ],
    });
    y += REVIEW_H + CARD_GAP;
  }
  for (const u of UNITS) {
    const n = u.lessons.length;
    // One wide button, or three with room for the cursor between them.
    const w = n === 1 ? CARD_W - 22 : 62;
    cards.push({
      unit: u.n,
      title: u.title,
      y,
      h: CARD_H,
      patch: save.progress.patches.includes(u.n),
      due: 0,
      buttons: u.lessons.map((id, i) => ({
        id,
        label: KIND_LABELS[LESSONS[id]?.kind ?? ''] ?? id,
        state: stringState(save, id),
        x: 11 + i * (w + 10),
        y: 27,
        w,
        h: BTN_H,
      })),
    });
    y += CARD_H + CARD_GAP;
  }
  return cards;
}

/** Every string button of the course, top to bottom, with its state. */
export function courseItems(
  save: Readonly<SaveData>,
  today: number,
): { id: string; state: StringState }[] {
  return courseCards(save, today).flatMap((c) =>
    c.buttons.map((b) => ({ id: b.id, state: b.state })),
  );
}

/**
 * The string focused when the course opens: the first one, in course order, that can be
 * started and never has been finished. With the whole course finished that is Cold Bore.
 */
export function courseFocus(save: Readonly<SaveData>): string {
  const next = COURSE_LESSON_IDS.find(
    (id) => lessonUnlocked(save, id) && !lessonFinished(save, id),
  );
  if (next) return next;
  return lessonUnlocked(save, REVIEW_ID) ? REVIEW_ID : MATCH_ID;
}

/** The row above the first card (the rifle's name) in `courseNav`. */
export const HEADER_ROW = -1;

/**
 * Where keyboard focus goes from button `col` of card `row`. `HEADER_ROW` is the rifle's
 * name above the list and `cards.length` is BACK below it. Up and down change card and
 * keep the column where they can; left and right stay inside the card. Returns the same
 * place when there is nowhere to go.
 */
export function courseNav(
  cards: readonly CourseCard[],
  row: number,
  col: number,
  dx: number,
  dy: number,
): { row: number; col: number } {
  if (dy !== 0) {
    const next = Math.min(cards.length, Math.max(HEADER_ROW, row + Math.sign(dy)));
    const n = cards[next]?.buttons.length ?? 1;
    return { row: next, col: Math.min(col, n - 1) };
  }
  const n = cards[row]?.buttons.length ?? 1;
  return { row, col: Math.min(n - 1, Math.max(0, col + Math.sign(dx))) };
}

/** The scroll that brings a card fully into a `viewH`-tall view, moving as little as possible. */
export function scrollToShow(scroll: number, card: CourseCard, viewH: number): number {
  if (card.y - CARD_GAP < scroll) return card.y - CARD_GAP;
  if (card.y + card.h + CARD_GAP > scroll + viewH) return card.y + card.h + CARD_GAP - viewH;
  return scroll;
}
