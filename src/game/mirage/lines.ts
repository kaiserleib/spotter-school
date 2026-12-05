// Which line Mirage says. Pure: the caller brings the rng and the lists of lines used.
import {
  fillLine,
  MIRAGE_LINES,
  MIRAGE_MAX_ROWS,
  OPEN_LINES,
  STRING_INTROS,
  wrapLine,
} from '../../content/mirage';
import type { Rng } from '../../engine/rng';
import type { LessonSpec, MirageMood } from '../../sim/types';

const PLACEHOLDER = /\{(\w+)\}/g;

/** Every placeholder in `line` has a value in `vars`. */
export function fillable(line: string, vars: Readonly<Record<string, string>>): boolean {
  for (const m of line.matchAll(PLACEHOLDER)) {
    if (!Object.hasOwn(vars, m[1] as string)) return false;
  }
  return true;
}

/**
 * One of `pool` that is not in `used`, and records it there. When the whole pool has been
 * used the list starts over, and the line said last does not open the new round.
 */
export function pickFresh(pool: readonly string[], used: string[], rng: Rng): string {
  let fresh = pool.filter((line) => !used.includes(line));
  if (fresh.length === 0) {
    const last = used[used.length - 1];
    used.length = 0;
    fresh = pool.length > 1 ? pool.filter((line) => line !== last) : [...pool];
  }
  const line = rng.pick(fresh);
  used.push(line);
  return line;
}

/** The `used` lists, one per mood (and per correction cause), for one world. */
export type UsedLines = Map<string, string[]>;

export function usedFor(used: UsedLines, key: string): string[] {
  let list = used.get(key);
  if (!list) {
    list = [];
    used.set(key, list);
  }
  return list;
}

function clip(rows: string[]): string[] {
  if (rows.length > MIRAGE_MAX_ROWS) rows.length = MIRAGE_MAX_ROWS;
  return rows;
}

/**
 * The wrapped line for a mood other than `correct`. `open` is what the string is
 * (`STRING_INTROS`, by unit) and then a line for its kind, when both fit the bubble.
 * A line whose `{n}` has no number to fill it is passed over while others remain.
 */
export function moodRows(
  mood: MirageMood,
  n: number | undefined,
  spec: Pick<LessonSpec, 'unit' | 'kind'>,
  rng: Rng,
  used: UsedLines,
): string[] {
  if (mood === 'open') {
    const line = wrapLine(
      pickFresh(OPEN_LINES[spec.kind], usedFor(used, `open:${spec.kind}`), rng),
    );
    const intro = STRING_INTROS[spec.unit];
    if (intro === undefined) return clip(line);
    const first = wrapLine(intro);
    return first.length + line.length <= MIRAGE_MAX_ROWS ? [...first, ...line] : clip(first);
  }
  const vars: Record<string, string> = {};
  if (n !== undefined) vars.n = String(n);
  const group = MIRAGE_LINES[mood];
  const usable = group.filter((line) => fillable(line, vars));
  const template = pickFresh(usable.length > 0 ? usable : group, usedFor(used, mood), rng);
  return clip(wrapLine(fillLine(template, vars)));
}
