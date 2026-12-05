// XP and ranks (docs/design.md → "Strings", "Meta progression").
import type { LessonKind } from '../sim/types';

export const XP = {
  /** Per right answer, by string kind. */
  hit: { open: 2, peek: 5, test: 10, review: 10, match: 10 } satisfies Record<LessonKind, number>,
  /** A right answer after peeking. */
  peeked: 1,
  lessonDone: 20,
  testPassed: 50,
  flawless: 30,
  firstOfDay: 10,
  /** Cold Bore's first shot, hit. */
  coldBore: 15,
  /** The Match: a stage with every shot a hit. */
  cleanStage: 40,
} as const;

export interface Rank {
  name: string;
  xp: number;
}

export const RANKS: readonly Rank[] = [
  { name: 'TOURIST', xp: 0 },
  { name: 'PLINKER', xp: 500 },
  { name: 'MARKSMAN', xp: 2000 },
  { name: 'SHARPSHOOTER', xp: 5000 },
  { name: 'SPOTTER', xp: 10000 },
  { name: 'WIND WIZARD', xp: 20000 },
];

/** Index into RANKS for an XP total. */
export function rankIndex(xp: number): number {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= (RANKS[i + 1] as Rank).xp) i++;
  return i;
}
