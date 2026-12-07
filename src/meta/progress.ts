// Reading and advancing a save. Pure: a save in, a value or a new save out.
import {
  HUNT,
  HUNT_LESSON_IDS,
  HUNT_UNIT,
  LESSON_IDS,
  LESSONS,
  MATCH_UNIT,
  REVIEW_ID,
  STAGE,
  UNITS,
} from '../content/course';
import { MAX_PROFILES } from '../content/loads';
import { rankIndex, XP } from '../content/xp';
import type { LessonSummary } from '../game/lesson';
import type { Memory, Rifle } from '../sim/types';
import { ballisticsChanged, normalizeRifle } from './rifle';
import {
  normalize,
  normalizeMemory,
  normalizeProgress,
  normalizeShelf,
  PER_RIFLE_ITEMS,
  type ColdBoreRecord,
  type SaveData,
  type Streak,
} from './schema';

// --- The course ---

/** A string can be started. Unknown ids are locked. */
export function lessonUnlocked(save: Readonly<SaveData>, lessonId: string): boolean {
  const p = save.progress;
  if (lessonId === REVIEW_ID) return p.patches.includes(1);
  const spec = LESSONS[lessonId];
  // The Hunt stands beside the course: its first string is open from the first launch.
  const hunt = spec?.unit === HUNT_UNIT;
  const unit = hunt ? HUNT : spec ? UNITS[spec.unit - 1] : undefined;
  if (!unit) return false;
  if (!hunt && unit.n > 1 && !p.patches.includes(unit.n - 1)) return false;
  const i = unit.lessons.indexOf(lessonId);
  return i === 0 || p.lessons.includes(unit.lessons[i - 1] as string);
}

const NO_ITEMS: readonly number[] = [];

/**
 * The items Cold Bore may draw besides the passed units': the Hunt's, once a hunt string
 * has been finished (the scheduler then takes only the ones already seen).
 */
export function coldBoreExtrasOf(save: Readonly<SaveData>): readonly number[] {
  const done = save.progress.lessons;
  return HUNT_LESSON_IDS.some((id) => done.includes(id)) ? HUNT.items : NO_ITEMS;
}

/** A string has been finished at least once. Cold Bore never is. */
export function lessonFinished(save: Readonly<SaveData>, lessonId: string): boolean {
  return save.progress.lessons.includes(lessonId);
}

/** The streak as it stands today: 0 once a whole day has gone by without a finished string. */
export function currentStreak(save: Readonly<SaveData>, today: number): number {
  return save.streak.lastDay < today - 1 ? 0 : save.streak.current;
}

/** Whole days since the last finished string; 0 for a player who has never finished one. */
export function daysSince(save: Readonly<SaveData>, today: number): number {
  if (save.streak.lastDay === 0) return 0;
  // A clock set back must not read as a negative absence.
  return Math.max(0, today - save.streak.lastDay);
}

/** The cold-bore run as it stands today: 0 once a day has gone by without a cold-bore hit. */
export function currentColdBoreRun(save: Readonly<SaveData>, today: number): number {
  return save.coldBore.lastDay < today - 1 ? 0 : save.coldBore.run;
}

// --- Recording a string ---

/** What the results screen shows about a recorded string. */
export interface LessonResult {
  /** XP this string added to the save: what it earned (`summary.xp`) plus `bonus`. */
  xp: number;
  /** The part of `xp` the save added: first string of the day. */
  bonus: number;
  totalXp: number;
  /** Indexes into `RANKS`. */
  rankBefore: number;
  rankAfter: number;
  /** The unit (`u3`; `u11` is the Hunt) whose patch this string earned, or null. */
  patch: string | null;
  /** The streak as it stands today, after this string. */
  streak: number;
  streakExtended: boolean;
  /** The first finished string of the day. */
  firstOfDay: boolean;
  /** Ids of strings this one opened, in course order (`coldbore` and `match` among them). */
  unlocked: string[];
  /** The string was finished, and never had been. */
  firstTimeDone: boolean;
  /** This string's hits beat (or set) the string's best. */
  newBest: boolean;
}

const whole = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

function advanceStreak(s: Readonly<Streak>, today: number): Streak {
  if (s.lastDay === today) return { ...s };
  const current = s.lastDay === today - 1 ? s.current + 1 : 1;
  return { current, best: Math.max(s.best, current), lastDay: today };
}

function advanceColdBore(c: Readonly<ColdBoreRecord>, hit: boolean, today: number): ColdBoreRecord {
  // Only the day's first shot is the cold-bore shot.
  if (c.lastDay === today) return { ...c };
  const run = hit ? (c.lastDay === today - 1 ? c.run : 0) + 1 : 0;
  return { lastDay: today, hit, run, best: Math.max(c.best, run) };
}

/**
 * The save after a string, and what the results screen says about it. A string that was
 * not completed (cease-fire, quit) keeps its memory changes, XP, shot counts, cold-bore
 * shot and Match records, but earns no completion, no best and no streak.
 */
export function applyLesson(
  save: Readonly<SaveData>,
  summary: Readonly<LessonSummary>,
  memory: Readonly<Memory>,
  today: number,
): { save: SaveData; result: LessonResult } {
  const id = summary.lessonId;
  const spec = LESSONS[id];
  const kind = spec?.kind;
  const done = summary.completed && spec !== undefined;
  const prev = save.progress;
  const shots = whole(summary.shots);
  const hits = Math.min(shots, whole(summary.hits));

  const firstOfDay = done && save.streak.lastDay !== today;
  const bonus = firstOfDay ? XP.firstOfDay : 0;
  const xp = whole(summary.xp) + bonus;

  const passed = done && kind === 'test';
  const bestStage = kind === 'match' ? Math.min(STAGE.shots, whole(summary.bestStage)) : 0;
  let patchUnit = 0;
  if (passed && spec && !prev.patches.includes(spec.unit)) patchUnit = spec.unit;
  else if (bestStage >= STAGE.shots && !prev.patches.includes(MATCH_UNIT)) patchUnit = MATCH_UNIT;

  const prevBest = prev.best[id] ?? 0;
  const newBest = done && hits > prevBest;
  // Normalizing drops Cold Bore from `lessons`, unknown ids and repeats, and keeps course order.
  const progress = normalizeProgress({
    lessons: done ? [...prev.lessons, id] : prev.lessons,
    best: newBest ? { ...prev.best, [id]: hits } : prev.best,
    patches: patchUnit ? [...prev.patches, patchUnit] : prev.patches,
    xp: prev.xp + xp,
  });

  const cold =
    kind === 'review' && summary.coldBore !== null
      ? advanceColdBore(save.coldBore, summary.coldBore, today)
      : save.coldBore;
  const match =
    kind === 'match'
      ? {
          stages: save.match.stages + whole(summary.stages),
          bestStage: Math.max(save.match.bestStage, bestStage),
          bestStreak: Math.max(save.match.bestStreak, whole(summary.bestStreak)),
        }
      : save.match;

  const next: SaveData = {
    ...save,
    memory: normalizeMemory(memory),
    progress,
    streak: done ? advanceStreak(save.streak, today) : save.streak,
    coldBore: cold,
    match,
    stats: {
      shots: save.stats.shots + shots,
      hits: save.stats.hits + hits,
      strings: save.stats.strings + (done ? 1 : 0),
    },
  };
  return {
    save: next,
    result: {
      xp,
      bonus,
      totalXp: progress.xp,
      rankBefore: rankIndex(prev.xp),
      rankAfter: rankIndex(progress.xp),
      patch: patchUnit ? `u${patchUnit}` : null,
      streak: currentStreak(next, today),
      streakExtended: firstOfDay,
      firstOfDay,
      unlocked: LESSON_IDS.filter((l) => !lessonUnlocked(save, l) && lessonUnlocked(next, l)),
      firstTimeDone: progress.lessons.length > prev.lessons.length,
      newBest,
    },
  };
}

// --- Profiles ---

/** `m` with every per-rifle item back to new. */
function withoutPerRifle(m: Readonly<Memory>): Memory {
  const out = normalizeMemory(m);
  for (const i of PER_RIFLE_ITEMS) {
    out.strength[i] = 0;
    out.due[i] = 0;
    out.seen[i] = 0;
    out.wrong[i] = 0;
  }
  return out;
}

/** `m`'s shared items with `shelf`'s per-rifle items. */
function withPerRifle(m: Readonly<Memory>, shelf: Readonly<Memory>): Memory {
  const out = normalizeMemory(m);
  for (const i of PER_RIFLE_ITEMS) {
    out.strength[i] = shelf.strength[i] ?? 0;
    out.due[i] = shelf.due[i] ?? 0;
    out.seen[i] = shelf.seen[i] ?? 0;
    out.wrong[i] = shelf.wrong[i] ?? 0;
  }
  return out;
}

const validSlot = (i: number): boolean => Number.isInteger(i) && i >= 0 && i < MAX_PROFILES;

/** Any per-rifle item of the profile in slot `i` has been seen (so a reset would lose something). */
export function hasRifleMemory(save: Readonly<SaveData>, i: number): boolean {
  const m = i === save.active ? save.memory : save.shelves[i];
  return m !== undefined && PER_RIFLE_ITEMS.some((id) => (m.seen[id] ?? 0) > 0);
}

/**
 * Writes `rifle` (repaired) into slot `i`, filling an empty slot. When it replaces a
 * profile and the ballistics differ, that profile's per-rifle items start again: in the
 * live memory for the active profile, on its shelf for another. `reset` says it happened.
 */
export function withProfile(
  save: Readonly<SaveData>,
  i: number,
  rifle: Readonly<Rifle>,
): { save: SaveData; reset: boolean } {
  const next = validSlot(i) ? normalizeRifle(rifle, `RIFLE ${i + 1}`) : null;
  if (!next) return { save: { ...save }, reset: false };
  const old = save.profiles[i] ?? null;
  const reset = old !== null && ballisticsChanged(old, next);
  const profiles = save.profiles.map((p, k) => (k === i ? next : p));
  const out: SaveData = { ...save, profiles };
  if (reset && i === save.active) out.memory = withoutPerRifle(save.memory);
  else if (reset) out.shelves = save.shelves.map((s, k) => (k === i ? normalizeShelf(null) : s));
  return { save: out, reset };
}

/** Makes slot `i` the active profile: the old one's per-rifle items are shelved, the new one's loaded. */
export function withActive(save: Readonly<SaveData>, i: number): SaveData {
  if (!validSlot(i) || i === save.active || !save.profiles[i]) return { ...save };
  const incoming = save.shelves[i] ?? normalizeShelf(null);
  const shelves = save.shelves.map((s, k) =>
    k === save.active ? normalizeShelf(save.memory) : k === i ? normalizeShelf(null) : s,
  );
  return { ...save, active: i, memory: withPerRifle(save.memory, incoming), shelves };
}

/**
 * Empties slot `i`, never the last filled one. Deleting the active profile makes the first
 * other one active. `deleted` is false when nothing was removed.
 */
export function withoutProfile(
  save: Readonly<SaveData>,
  i: number,
): { save: SaveData; deleted: boolean } {
  const filled = save.profiles.filter((p) => p !== null).length;
  if (!validSlot(i) || !save.profiles[i] || filled <= 1) {
    return { save: { ...save }, deleted: false };
  }
  let s: SaveData = { ...save };
  if (i === s.active) {
    s = withActive(
      s,
      s.profiles.findIndex((p, k) => p !== null && k !== i),
    );
  }
  return {
    save: {
      ...s,
      profiles: s.profiles.map((p, k) => (k === i ? null : p)),
      shelves: s.shelves.map((m, k) => (k === i ? normalizeShelf(null) : m)),
    },
    deleted: true,
  };
}

/**
 * RESET PROGRESS: a new player's save that keeps the settings, the rifle profiles, which
 * is active, and that onboarding is done (the rifle it asked for is still there).
 */
export function withProgressReset(save: Readonly<SaveData>): SaveData {
  return normalize({
    settings: save.settings,
    profiles: save.profiles,
    active: save.active,
    onboarded: save.onboarded,
  });
}
