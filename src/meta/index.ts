// App-wide save API. Boot calls `loadSave()` once; everything else is synchronous.
// Until then (and in tests) the save lives in memory, so reads and writes never throw.
import { platform } from '../platform';
import { MemoryStorage } from '../platform/web/storage';
import { SaveStore } from './save';
import {
  createDefaultSave,
  normalize,
  normalizeSettings,
  type SaveData,
  type Settings,
} from './schema';

export * from './schema';
export { dayNumber } from './day';
export { CORRUPT_BACKUP_KEY, SAVE_DEBOUNCE_MS, SAVE_KEY, SaveStore } from './save';
export type { SaveStoreOptions } from './save';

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

/** Records a finished run: counts it and keeps the best score. PLACEHOLDER rule set. */
export function recordRun(score: number): RunResult {
  const s = store.data;
  const n = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const prevBest = s.progress.highScore;
  const best = Math.max(prevBest, n);
  store.set({ ...s, progress: { highScore: best }, stats: { runs: s.stats.runs + 1 } });
  return { score: n, best, prevBest, newBest: n > prevBest };
}

/** Fires on load and on every change, and survives `loadSave` / `useMemorySave`. Returns an unsubscribe function. */
export function onSaveChange(fn: (save: Readonly<SaveData>) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Wipes progress, stats and settings back to defaults and stores that right away. */
export function resetSave(): Promise<void> {
  store.set(createDefaultSave());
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
