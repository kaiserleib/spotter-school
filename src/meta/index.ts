// App-wide save API. Boot calls `loadSave()` once; everything else is synchronous.
// Until then (and in tests) the save lives in memory, so reads and writes never throw.
import { rankIndex } from '../content/xp';
import type { LessonSummary } from '../game/lesson';
import { platform } from '../platform';
import { MemoryStorage } from '../platform/web/storage';
import type { Memory, Rifle } from '../sim/types';
import { copyMemory, copyRifle } from '../sim/world';
import { dayNumber } from './day';
import {
  applyLesson,
  currentColdBoreRun,
  currentStreak,
  daysSince,
  hasRifleMemory,
  lessonFinished,
  lessonUnlocked,
  withActive,
  withoutProfile,
  withProfile,
  withProgressReset,
  type LessonResult,
} from './progress';
import { SaveStore } from './save';
import {
  createDefaultSave,
  normalize,
  normalizeSettings,
  type SaveData,
  type SaveStats,
  type Settings,
} from './schema';

export * from './schema';
export * from './progress';
export * from './rifle';
export { dayNumber } from './day';
export { CORRUPT_BACKUP_KEY, SAVE_DEBOUNCE_MS, SAVE_KEY, SaveStore } from './save';
export type { SaveStoreOptions } from './save';

/** Scaffold leftover: what `recordRun` returns. Goes with it (T21). */
export interface RunResult {
  score: number;
  /** Best score after this run. */
  best: number;
  /** Best score before it. */
  prevBest: number;
  newBest: boolean;
}

const listeners = new Set<(save: SaveData) => void>();
let store = attach(new SaveStore(new MemoryStorage()));
/** Set by `useMemorySave`: `loadSave` then leaves platform storage alone. */
let memoryMode = false;

function attach(next: SaveStore): SaveStore {
  next.onChange((save) => {
    for (const cb of listeners) cb(save);
  });
  return next;
}

function swap(next: SaveStore): void {
  store.dispose();
  store = attach(next);
}

/**
 * Reads the save from `platform.storage` and flushes pending writes on
 * `platform.lifecycle.onPause`. Call once at boot, after the platform is selected.
 * Changes made before this resolves are replaced by what was stored.
 */
export async function loadSave(): Promise<void> {
  if (memoryMode) {
    // Still "fires on load", so boot code behaves the same in both modes.
    for (const cb of listeners) cb(store.data);
    return;
  }
  const next = new SaveStore(platform.storage);
  swap(next);
  next.bindLifecycle(platform.lifecycle);
  await next.load();
}

/**
 * Switches to a throwaway in-memory save (tests, `?save=fresh`-style flags), starting from
 * `save` or defaults. Nothing touches platform storage afterwards, even if `loadSave` is called.
 * Listeners stay subscribed and are notified.
 */
export function useMemorySave(save?: SaveData): void {
  memoryMode = true;
  const initial = save ? normalize(save) : createDefaultSave();
  swap(new SaveStore(new MemoryStorage(), {}, initial));
  for (const cb of listeners) cb(initial);
}

/** Current save; defaults before `loadSave` resolves. Treat as immutable: every change makes a new object. */
export function getSave(): Readonly<SaveData> {
  return store.data;
}

export function getSettings(): Readonly<Settings> {
  return store.data.settings;
}

/** Merges `patch` into settings; out-of-range or malformed values are repaired. */
export function updateSettings(patch: Partial<Settings>): Readonly<Settings> {
  const s = store.data;
  store.set({ ...s, settings: normalizeSettings({ ...s.settings, ...patch }) });
  return store.data.settings;
}

// --- Profiles ---

/** The three profile slots; null is an empty one. Treat as immutable. */
export function profiles(): readonly (Readonly<Rifle> | null)[] {
  return store.data.profiles;
}

export function activeIndex(): number {
  return store.data.active;
}

/** The active profile, as a copy. */
export function activeRifle(): Rifle {
  return copyRifle(store.data.profiles[store.data.active] as Rifle);
}

/** Switches profile: the old one's elevation, wind and call memory is shelved, the new one's loaded. No effect on an empty slot. */
export function setActive(i: number): void {
  if (i !== store.data.active && store.data.profiles[i]) store.set(withActive(store.data, i));
}

/**
 * Writes `rifle` into slot `i` (0..2), repaired to the field limits. If it replaces a
 * profile and `ballisticsChanged`, that profile's per-rifle items go back to new.
 * Returns whether that reset happened. Filling an empty slot does not make it active.
 */
export function saveProfile(i: number, rifle: Rifle): boolean {
  const { save, reset } = withProfile(store.data, i, rifle);
  store.set(save);
  return reset;
}

/** Empties slot `i`; the last profile can't be deleted. Returns whether it was removed. */
export function deleteProfile(i: number): boolean {
  const { save, deleted } = withoutProfile(store.data, i);
  if (deleted) store.set(save);
  return deleted;
}

/** The profile in slot `i` (default: the active one) has per-rifle memory a ballistics change would erase. */
export function profileHasMemory(i: number = store.data.active): boolean {
  return hasRifleMemory(store.data, i);
}

// --- Memory and strings ---

/** The memory as the active profile sees it, as a copy to hand to a world. */
export function getMemory(): Memory {
  return copyMemory(store.data.memory);
}

/**
 * Records a string that has ended, finished or not, and stores it right away. `memory` is
 * the string's working copy (`world.memory`) and is copied; `today` is the string's day
 * number. Returns what the results screen shows.
 */
export function recordLesson(summary: LessonSummary, memory: Memory, today: number): LessonResult {
  const { save, result } = applyLesson(store.data, summary, memory, today);
  store.set(save);
  return result;
}

/** Scaffold leftover, still called by GameScene until T21 switches it to `recordLesson`. */
export function recordRun(score: number): RunResult {
  const s = store.data;
  const n = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const prevBest = s.progress.highScore;
  const best = Math.max(prevBest, n);
  store.set({ ...s, progress: { ...s.progress, highScore: best } });
  return { score: n, best, prevBest, newBest: n > prevBest };
}

// --- Queries ---

/** The string can be started (`coldbore` and `match` included). */
export function isUnlocked(lessonId: string): boolean {
  return lessonUnlocked(store.data, lessonId);
}

/** The string has been finished at least once. Always false for Cold Bore. */
export function isFinished(lessonId: string): boolean {
  return lessonFinished(store.data, lessonId);
}

/** Most hits in a finished run of the string; 0 if never finished. */
export function bestHits(lessonId: string): number {
  return store.data.progress.best[lessonId] ?? 0;
}

/** Unit 1..10. */
export function hasPatch(unit: number): boolean {
  return store.data.progress.patches.includes(unit);
}

/** Units whose patch is earned, ascending: passed Qualifications, and 10 after a clean Match stage. */
export function passedUnits(): number[] {
  return [...store.data.progress.patches];
}

export function coldBoreUnlocked(): boolean {
  return hasPatch(1);
}

/** Days in a row with a finished string; 0 if a day was missed. `today` defaults to the device's day. */
export function streak(today: number = dayNumber()): number {
  return currentStreak(store.data, today);
}

/** Days in a row the cold-bore shot hit; 0 if a day was missed. */
export function coldBoreRun(today: number = dayNumber()): number {
  return currentColdBoreRun(store.data, today);
}

/** Whole days since the last finished string; 0 for a new player. */
export function daysAway(today: number): number {
  return daysSince(store.data, today);
}

export function totalXp(): number {
  return store.data.progress.xp;
}

/** Index into `RANKS`. */
export function rank(): number {
  return rankIndex(store.data.progress.xp);
}

export function totals(): Readonly<SaveStats> {
  return store.data.stats;
}

export function isOnboarded(): boolean {
  return store.data.onboarded;
}

export function completeOnboarding(): void {
  if (!store.data.onboarded) store.set({ ...store.data, onboarded: true });
}

/** RESET PROGRESS: erases everything except settings and the rifle profiles. */
export function resetProgress(): void {
  store.set(withProgressReset(store.data));
}

/** Fires on load and on every change, and survives `loadSave` / `useMemorySave`. Returns an unsubscribe function. */
export function onSaveChange(fn: (save: Readonly<SaveData>) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** `resetProgress`, stored right away. (The settings screen's RESET PROGRESS calls this.) */
export function resetSave(): Promise<void> {
  resetProgress();
  return store.saveNow();
}

/** Writes any pending change now. Resolves once stored. */
export function flushSave(): Promise<void> {
  return store.flush();
}

/** Test helper: back to the pre-boot state, with no listeners. */
export function resetSaveForTests(): void {
  listeners.clear();
  memoryMode = false;
  swap(new SaveStore(new MemoryStorage()));
}
