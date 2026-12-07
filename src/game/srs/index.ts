// The spaced-repetition scheduler (docs/design.md → "Spaced repetition"). Pure functions
// over `Memory`: applying a grade, building a string's pool, drawing the next item, and
// planning Cold Bore. Nothing here touches the world; the director (game/lesson) passes in
// what it owns.
import { LESSON_TARGETS, LESSONS, REVIEW_ID, UNITS } from '../../content/course';
import { ITEM_COUNT } from '../../content/items';
import { SRS } from '../../content/srs';
import type { Rng } from '../../engine/rng';
import type { LessonSpec, Memory } from '../../sim/types';

/** The strength an item has once it has been answered at all (STRENGTH_NAMES: 'SEEN'). */
const SEEN = 1;

// --- Grading ---

/**
 * Applies one graded answer to `m`. `credit` (card shut, not peeked) only matters when
 * `right`. Returns the strength before and after, for toasts and stats.
 */
export function applyGrade(
  m: Memory,
  item: number,
  right: boolean,
  credit: boolean,
  today: number,
): { from: number; to: number } {
  const from = m.strength[item] ?? 0;
  let to: number;
  m.seen[item] = (m.seen[item] ?? 0) + 1;
  if (!right) {
    m.wrong[item] = (m.wrong[item] ?? 0) + 1;
    to = SEEN;
    m.due[item] = today;
  } else if (credit && (from <= SEEN || (m.due[item] ?? 0) <= today)) {
    // At the top the strength holds and the long interval starts again.
    to = Math.min(SRS.maxStrength, from + 1);
    m.due[item] = today + (SRS.intervalDays[to] as number);
  } else if (credit) {
    // Right again before it was due proves nothing about memory: it stays where it is.
    to = from;
  } else {
    to = Math.max(from, SEEN);
    m.due[item] = today;
  }
  m.strength[item] = to;
  return { from, to };
}

/** Never answered. */
export function isNew(m: Memory, item: number): boolean {
  return (m.seen[item] ?? 0) === 0;
}

/** Answered at least once and due today or earlier. */
export function isDue(m: Memory, item: number, today: number): boolean {
  return (m.seen[item] ?? 0) > 0 && (m.due[item] ?? 0) <= today;
}

export function countDue(m: Memory, items: readonly number[], today: number): number {
  let n = 0;
  for (let i = 0; i < items.length; i++) if (isDue(m, items[i] as number, today)) n++;
  return n;
}

// --- Pools ---

/** Every item a string draws from. A copy: the caller may keep or change it. */
export function lessonPool(spec: LessonSpec): number[] {
  return spec.items.slice();
}

/** Ascending, de-duplicated items of the units that `include` accepts (unit numbers 1..10). */
function itemsOfUnits(include: (unit: number) => boolean): number[] {
  const has = new Uint8Array(ITEM_COUNT);
  for (const u of UNITS) {
    if (!include(u.n)) continue;
    for (const i of u.items) has[i] = 1;
  }
  const items: number[] = [];
  for (let i = 0; i < ITEM_COUNT; i++) if (has[i]) items.push(i);
  return items;
}

/**
 * The due items of the units before the string's: what a unit string mixes in from unit 2
 * on. Empty for Cold Bore, for the `whole` units, which ask nothing but whole shots, and
 * for the Hunt, which asks nothing but hunt shots.
 */
export function reviewPool(m: Memory, spec: LessonSpec, today: number): number[] {
  if (spec.unit <= 1 || spec.ask === 'whole' || spec.ask === 'hunt') return [];
  const own = spec.items;
  return itemsOfUnits((n) => n < spec.unit).filter((i) => isDue(m, i, today) && !own.includes(i));
}

// --- Drawing ---

function weightOf(m: Memory, item: number, today: number, repeat: boolean, help: boolean): number {
  let w: number;
  if (isNew(m, item)) w = SRS.weightNew;
  else if ((m.due[item] ?? 0) > today) w = SRS.weightNotDue;
  else w = (m.wrong[item] ?? 0) > 0 ? SRS.weightSeen : SRS.weightDue;
  if (repeat) w *= SRS.repeatFactor;
  if (help && (m.strength[item] ?? 0) >= SRS.helpMinStrength) w *= SRS.helpFactor;
  return w;
}

/**
 * One weighted draw from `pool`. `asked[item] > 0`: already asked in this string. `help`:
 * silent help is active. −1 for an empty pool. Uses exactly one rng value.
 */
export function drawItem(
  m: Memory,
  pool: readonly number[],
  asked: ArrayLike<number>,
  today: number,
  rng: Rng,
  help: boolean,
): number {
  const n = pool.length;
  if (n === 0) return -1;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const item = pool[i] as number;
    total += weightOf(m, item, today, (asked[item] as number) > 0, help);
  }
  let r = rng.next() * total;
  // Weights are recomputed on the second pass rather than stored: nothing to allocate.
  for (let i = 0; i < n; i++) {
    const item = pool[i] as number;
    r -= weightOf(m, item, today, (asked[item] as number) > 0, help);
    if (r < 0) return item;
  }
  // Float drift left a sliver past the end.
  return pool[n - 1] as number;
}

/** A fresh `asked` array for `drawItem`: one count per item. */
export function createAsked(): Uint8Array {
  return new Uint8Array(ITEM_COUNT);
}

// --- Missed items coming back ---

/** Missed items waiting to come back later in the same string, oldest first. */
export interface RequeueQueue {
  items: number[];
  /** The shot index each comes back at. */
  at: number[];
}

export function createQueue(): RequeueQueue {
  return { items: [], at: [] };
}

/**
 * Schedules `item` `SRS.requeueMin..requeueMax` shots after `atShot`. An item already
 * queued keeps its first slot (and no rng value is spent).
 */
export function requeue(q: RequeueQueue, item: number, atShot: number, rng: Rng): void {
  if (q.items.includes(item)) return;
  q.items.push(item);
  q.at.push(atShot + rng.int(SRS.requeueMin, SRS.requeueMax));
}

/** Removes and returns the longest-queued item whose turn has come by `shot`, or null. */
export function dueRequeue(q: RequeueQueue, shot: number): number | null {
  for (let i = 0; i < q.items.length; i++) {
    if ((q.at[i] as number) <= shot) {
      const item = q.items[i] as number;
      q.items.splice(i, 1);
      q.at.splice(i, 1);
      return item;
    }
  }
  return null;
}

export function clearQueue(q: RequeueQueue): void {
  q.items.length = 0;
  q.at.length = 0;
}

// --- Cold Bore ---

/**
 * The passed units' items, then those of `extra` that have been seen (the Hunt's, which
 * belong to no unit: `coldBoreExtrasOf` in meta says when they may join). Ascending.
 */
function passedItems(
  m: Memory,
  passedUnits: readonly number[],
  extra: readonly number[] = NONE,
): number[] {
  const items = itemsOfUnits((n) => passedUnits.includes(n));
  if (extra.length === 0) return items;
  for (let i = 0; i < extra.length; i++) {
    const item = extra[i] as number;
    if (!isNew(m, item) && !items.includes(item)) items.push(item);
  }
  return items.sort((a, b) => a - b);
}

const NONE: readonly number[] = [];

/**
 * Cold Bore as it should run now: the due items of the passed units (unit numbers; at most
 * `reviewMax` of them, the longest overdue first), padded up to `reviewMin` with the weakest
 * of the rest. `target` is the item count; the director ends the string when each item has
 * been right once or `reviewMax` shots have been fired. `extra`: items outside the units
 * that join once they have been seen.
 */
export function coldBorePlan(
  m: Memory,
  passedUnits: readonly number[],
  today: number,
  extra: readonly number[] = NONE,
): { items: number[]; target: number } {
  const all = passedItems(m, passedUnits, extra);
  let items = all.filter((i) => isDue(m, i, today));
  if (items.length > LESSON_TARGETS.reviewMax) {
    // More is due than one string holds: the longest overdue first, then the weakest.
    items = items
      .sort(
        (a, b) =>
          (m.due[a] ?? 0) - (m.due[b] ?? 0) || (m.strength[a] ?? 0) - (m.strength[b] ?? 0) || a - b,
      )
      .slice(0, LESSON_TARGETS.reviewMax);
  }
  const short = LESSON_TARGETS.reviewMin - items.length;
  if (short > 0) {
    // Weakest first. There is no last-seen day in Memory; among equal strengths the
    // earlier due day is the one answered longer ago.
    const rest = all
      .filter((i) => !isDue(m, i, today))
      .sort(
        (a, b) =>
          (m.strength[a] ?? 0) - (m.strength[b] ?? 0) || (m.due[a] ?? 0) - (m.due[b] ?? 0) || a - b,
      );
    for (let i = 0; i < short && i < rest.length; i++) items.push(rest[i] as number);
  }
  const target = Math.min(
    LESSON_TARGETS.reviewMax,
    Math.max(LESSON_TARGETS.reviewMin, items.length),
  );
  return { items, target };
}

/** The Cold Bore spec for a plan: the shipped one with its pool narrowed and its length set. */
export function coldBoreSpec(
  m: Memory,
  passedUnits: readonly number[],
  today: number,
  extra: readonly number[] = NONE,
): LessonSpec {
  return { ...(LESSONS[REVIEW_ID] as LessonSpec), ...coldBorePlan(m, passedUnits, today, extra) };
}

// --- Counts for the menus ---

/** How many items of the passed units (unit numbers) are due: the course screen's badge. */
export function dueCount(
  m: Memory,
  passedUnits: readonly number[],
  today: number,
  extra: readonly number[] = NONE,
): number {
  return countDue(m, passedItems(m, passedUnits, extra), today);
}

/** Items at full strength. */
export function masteredCount(m: Memory): number {
  let n = 0;
  for (let i = 0; i < ITEM_COUNT; i++) if ((m.strength[i] ?? 0) >= SRS.maxStrength) n++;
  return n;
}

/** How many items sit at each strength, 0..maxStrength. */
export function strengthHistogram(m: Memory): number[] {
  const out = new Array<number>(SRS.maxStrength + 1).fill(0);
  for (let i = 0; i < ITEM_COUNT; i++) {
    const s = Math.min(SRS.maxStrength, Math.max(0, m.strength[i] ?? 0));
    out[s] = (out[s] as number) + 1;
  }
  return out;
}
