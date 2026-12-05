// What the title screen says: Mirage's line and the streak. Pure: a save in, words out.
import { fillLine, MIRAGE_LINES, TITLE_LINES } from '../content/mirage';
import { RANKS, rankIndex } from '../content/xp';
import { daysSince, type SaveData } from '../meta';
import { formatScore } from '../ui/results';

/** Days away from which Mirage has something to say about it. */
export const GUILT_DAYS = 2;

export type TitleLineKind = 'fresh' | 'back' | 'guilt';

/** Which group Mirage's title line comes from for this save on day `today`. */
export function titleLineKind(save: Readonly<SaveData>, today: number): TitleLineKind {
  if (daysSince(save, today) >= GUILT_DAYS) return 'guilt';
  return save.streak.lastDay === 0 ? 'fresh' : 'back';
}

/** Mirage's line on the title. `pick(n)` returns an index 0..n-1. */
export function titleLine(
  save: Readonly<SaveData>,
  today: number,
  pick: (n: number) => number = () => 0,
): string {
  const kind = titleLineKind(save, today);
  const lines = kind === 'guilt' ? MIRAGE_LINES.guilt : TITLE_LINES[kind];
  const i = Math.min(lines.length - 1, Math.max(0, Math.floor(pick(lines.length))));
  return fillLine(lines[i] as string, { n: daysSince(save, today) });
}

/** "MARKSMAN 2,600 XP" */
export function rankLine(xp: number): string {
  return `${RANKS[rankIndex(xp)]?.name ?? ''} ${formatScore(xp)} XP`;
}

/** "5 DAY STREAK" */
export function streakLine(days: number): string {
  return `${days} DAY STREAK`;
}
