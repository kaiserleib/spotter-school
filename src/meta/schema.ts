// Persistent save format. Pure data + validation; no I/O.
import {
  HUNT,
  HUNT_LESSON_IDS,
  LESSONS,
  MATCH_UNIT,
  REVIEW_ID,
  STAGE,
  UNITS,
} from '../content/course';
import {
  STANDARD_TARGET_SIZE,
  TARGET_SIZE_MAX,
  TARGET_SIZE_MIN,
  TARGET_SIZES,
} from '../content/grading';
import { ITEM_COUNT, ITEMS } from '../content/items';
import { DEFAULT_RIFLE, MAX_PROFILES } from '../content/loads';
import { SRS } from '../content/srs';
import type { Memory, Rifle } from '../sim/types';
import { normalizeRifle } from './rifle';

export const SAVE_VERSION = 1;

export interface Settings {
  /** Volume 0..1. */
  musicVolume: number;
  /** Volume 0..1. */
  sfxVolume: number;
  haptics: boolean;
  /** How angles are answered in a string: typed on the pad, or dialed on a turret. */
  input: InputStyle;
  /** How big the gauge bars are across, mils (shown in the scope's unit: `targetSizeIn`). */
  targetSize: number;
}

export type InputStyle = 'pad' | 'turrets' | 'both';
export const INPUT_STYLES: readonly InputStyle[] = ['pad', 'turrets', 'both'];

/** The style after `style` in the INPUT row (`dir` −1: before it), coming round at the ends. */
export function nextInputStyle(style: InputStyle, dir = 1): InputStyle {
  const n = INPUT_STYLES.length;
  const i = Math.max(0, INPUT_STYLES.indexOf(style));
  return INPUT_STYLES[(i + (dir < 0 ? n - 1 : 1)) % n] as InputStyle;
}

export interface Progress {
  /** Ids of finished strings, in course order, the Hunt's after the course's (Cold Bore is never listed). */
  lessons: string[];
  /** Best hits per string id; only strings with a best above 0 are listed. */
  best: Record<string, number>;
  /** Units whose patch is earned (1..10, and 11 for the Hunt), ascending: a passed Qualification, or a clean Match stage for 10. */
  patches: number[];
  xp: number;
}

export interface Streak {
  current: number;
  best: number;
  /** Day number of the last finished string; 0 for a new player. */
  lastDay: number;
}

export interface ColdBoreRecord {
  /** Day number of the last cold-bore shot; 0 if never. */
  lastDay: number;
  /** Whether that shot hit. */
  hit: boolean;
  /** Days in a row the cold-bore shot hit, ending on `lastDay`; 0 after a miss. */
  run: number;
  best: number;
}

export interface MatchRecord {
  /** Stages shot, over every Match. */
  stages: number;
  /** Most hits in one stage. */
  bestStage: number;
  /** Longest run of hits. */
  bestStreak: number;
}

export interface SaveStats {
  shots: number;
  hits: number;
  /** Strings finished (replays count). */
  strings: number;
}

export interface SaveData {
  version: number;
  settings: Settings;
  /** Length MAX_PROFILES; null is an empty slot. At least one is filled. */
  profiles: (Rifle | null)[];
  /** Index of the active profile; always a filled slot. */
  active: number;
  /** One entry per item (length ITEM_COUNT): the active profile's view. Copy it before changing it. */
  memory: Memory;
  /**
   * Length MAX_PROFILES. For an inactive profile: its per-rifle items (elevation, wind,
   * calls, hunt holds), every other entry 0. All zeros for the active profile and for empty slots.
   */
  shelves: Memory[];
  progress: Progress;
  streak: Streak;
  coldBore: ColdBoreRecord;
  match: MatchRecord;
  stats: SaveStats;
  onboarded: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  musicVolume: 0.7,
  sfxVolume: 0.8,
  haptics: true,
  input: 'pad',
  targetSize: STANDARD_TARGET_SIZE,
});

/** Strings that can be finished, in course order (the Match last). */
export const COURSE_LESSON_IDS: readonly string[] = UNITS.flatMap((u) => u.lessons);
/** Every string a save can list as finished: the course's, then the Hunt's. */
export const FINISHED_LESSON_IDS: readonly string[] = [...COURSE_LESSON_IDS, ...HUNT_LESSON_IDS];
/** Strings that keep a best: the course's, then Cold Bore, then the Hunt's. */
export const BEST_LESSON_IDS: readonly string[] = [
  ...COURSE_LESSON_IDS,
  REVIEW_ID,
  ...HUNT_LESSON_IDS,
];
/** Units with a Qualification, ascending: the course's, then the Hunt. */
export const TEST_UNITS: readonly number[] = [...UNITS, HUNT]
  .filter((u) => u.lessons.some((id) => LESSONS[id]?.kind === 'test'))
  .map((u) => u.n);
/** A unit's Qualification, by unit number. */
const TEST_IDS: ReadonlyMap<number, string> = new Map(
  [...UNITS, HUNT].flatMap((u) =>
    u.lessons.filter((id) => LESSONS[id]?.kind === 'test').map((id) => [u.n, id] as const),
  ),
);
/** Every unit that has a patch, ascending: the ten, then the Hunt. */
export const PATCH_UNITS: readonly number[] = [...UNITS.map((u) => u.n), HUNT.n];
/** Ids of the items that belong to the rifle profile. */
export const PER_RIFLE_ITEMS: readonly number[] = ITEMS.filter((i) => i.perRifle).map((i) => i.id);

export function createDefaultSave(): SaveData {
  return normalize({});
}

export class SaveFormatError extends Error {}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function count(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function clamped(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function targetSize(s: Obj, fallback: number): number {
  const v = s.targetSize;
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Math.min(TARGET_SIZE_MAX, Math.max(TARGET_SIZE_MIN, v));
  }
  // For a day the setting was kept as `target`, a place in the list of sizes.
  const old = Number.isInteger(s.target) ? TARGET_SIZES.mil[s.target as number] : undefined;
  // Saves from before the setting have neither: they keep the standard bar.
  return old ?? fallback;
}

export function normalizeSettings(v: unknown): Settings {
  const s = isObj(v) ? v : {};
  const d = DEFAULT_SETTINGS;
  return {
    musicVolume: clamped(s.musicVolume, d.musicVolume, 0, 1),
    sfxVolume: clamped(s.sfxVolume, d.sfxVolume, 0, 1),
    haptics: typeof s.haptics === 'boolean' ? s.haptics : d.haptics,
    // Saves from before the turrets have no `input`: they stay on the pad.
    input: INPUT_STYLES.includes(s.input as InputStyle) ? (s.input as InputStyle) : d.input,
    targetSize: targetSize(s, d.targetSize),
  };
}

// Day numbers and counts far past anything real; also keeps the JSON free of 1e+308.
const COUNT_MAX = 1e9;

function counts(v: unknown, max: number): number[] {
  const src: unknown[] = Array.isArray(v) ? v : [];
  const out = new Array<number>(ITEM_COUNT);
  for (let i = 0; i < ITEM_COUNT; i++) out[i] = Math.min(max, count(src[i], 0));
  return out;
}

/** A valid, independent Memory from anything: arrays padded or cut to ITEM_COUNT. */
export function normalizeMemory(v: unknown): Memory {
  const m = isObj(v) ? v : {};
  return {
    strength: counts(m.strength, SRS.maxStrength),
    due: counts(m.due, COUNT_MAX),
    seen: counts(m.seen, COUNT_MAX),
    wrong: counts(m.wrong, COUNT_MAX),
  };
}

/** A shelf from anything: only the per-rifle items survive. */
export function normalizeShelf(v: unknown): Memory {
  const src = normalizeMemory(v);
  const out = normalizeMemory(null);
  for (const i of PER_RIFLE_ITEMS) {
    out.strength[i] = src.strength[i] as number;
    out.due[i] = src.due[i] as number;
    out.seen[i] = src.seen[i] as number;
    out.wrong[i] = src.wrong[i] as number;
  }
  return out;
}

export function normalizeProgress(v: unknown): Progress {
  const p = isObj(v) ? v : {};
  const lessonsIn: unknown[] = Array.isArray(p.lessons) ? p.lessons : [];
  const patchesIn: unknown[] = Array.isArray(p.patches) ? p.patches : [];
  const lessons = new Set(FINISHED_LESSON_IDS.filter((id) => lessonsIn.includes(id)));
  const patches = new Set(PATCH_UNITS.filter((n) => patchesIn.includes(n)));
  // A finished Qualification is a passed one and the other way round, so unlocks can't disagree.
  for (const n of TEST_UNITS) {
    const testId = TEST_IDS.get(n) as string;
    if (lessons.has(testId)) patches.add(n);
    else if (patches.has(n)) lessons.add(testId);
  }
  const bestIn = isObj(p.best) ? p.best : {};
  const best: Record<string, number> = {};
  for (const id of BEST_LESSON_IDS) {
    const target = LESSONS[id]?.target ?? 0;
    // Cold Bore's length varies and the Match is endless: no cap from the table.
    const cap = id === REVIEW_ID || target === 0 ? COUNT_MAX : target;
    const n = Math.min(cap, count(bestIn[id], 0));
    if (n > 0) best[id] = n;
  }
  return {
    lessons: FINISHED_LESSON_IDS.filter((id) => lessons.has(id)),
    best,
    patches: PATCH_UNITS.filter((n) => patches.has(n)),
    xp: count(p.xp, 0),
  };
}

function normalizeProfiles(v: unknown): (Rifle | null)[] {
  const src: unknown[] = Array.isArray(v) ? v : [];
  const out: (Rifle | null)[] = [];
  for (let i = 0; i < MAX_PROFILES; i++) out.push(normalizeRifle(src[i], `RIFLE ${i + 1}`));
  return out;
}

/** Coerces any object into a valid SaveData: bad fields defaulted, unknown fields dropped. */
export function normalize(raw: unknown): SaveData {
  const r = isObj(raw) ? raw : {};
  const streak = isObj(r.streak) ? r.streak : {};
  const cold = isObj(r.coldBore) ? r.coldBore : {};
  const match = isObj(r.match) ? r.match : {};
  const stats = isObj(r.stats) ? r.stats : {};

  const profiles = normalizeProfiles(r.profiles);
  const hadProfile = profiles.some((p) => p !== null);
  if (!hadProfile) profiles[0] = { ...DEFAULT_RIFLE, scope: { ...DEFAULT_RIFLE.scope } };
  const wanted = count(r.active, 0);
  const active = profiles[wanted] ? wanted : profiles.findIndex((p) => p !== null);

  const shelvesIn: unknown[] = Array.isArray(r.shelves) ? r.shelves : [];
  const shelves = profiles.map((p, i) => normalizeShelf(p && i !== active ? shelvesIn[i] : null));

  const progress = normalizeProgress(r.progress);
  // The clean stage and unit 10's patch are one fact kept in two places.
  let bestStage = Math.min(STAGE.shots, count(match.bestStage, 0));
  if (progress.patches.includes(MATCH_UNIT)) bestStage = STAGE.shots;
  else if (bestStage >= STAGE.shots) progress.patches.push(MATCH_UNIT);

  const current = count(streak.current, 0);
  const coldDay = count(cold.lastDay, 0);
  const coldHit = coldDay > 0 && cold.hit === true;
  const coldRun = coldHit ? Math.max(1, count(cold.run, 0)) : 0;
  const shots = count(stats.shots, 0);

  return {
    version: SAVE_VERSION,
    settings: normalizeSettings(r.settings),
    profiles,
    active,
    memory: normalizeMemory(r.memory),
    shelves,
    progress,
    streak: {
      current,
      best: Math.max(current, count(streak.best, 0)),
      lastDay: count(streak.lastDay, 0),
    },
    coldBore: {
      lastDay: coldDay,
      hit: coldHit,
      run: coldRun,
      best: Math.max(coldRun, count(cold.best, 0)),
    },
    match: {
      stages: count(match.stages, 0),
      bestStage,
      bestStreak: count(match.bestStreak, 0),
    },
    stats: {
      shots,
      hits: Math.min(shots, count(stats.hits, 0)),
      strings: count(stats.strings, 0),
    },
    // Onboarding is where the rifle is entered: without one it has not happened.
    onboarded: hadProfile && r.onboarded === true,
  };
}

/**
 * Parses a stored blob. Throws SaveFormatError on invalid JSON or a non-object;
 * the caller treats that as corruption. Anything else is repaired field by field.
 */
export function parseSave(json: string): SaveData {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw new SaveFormatError(`Invalid JSON: ${(e as Error).message}`);
  }
  if (!isObj(raw)) throw new SaveFormatError('Not a save object');
  if (typeof raw.version === 'number' && raw.version > SAVE_VERSION) {
    // A newer build wrote this; keep what we understand rather than wiping progress.
    console.warn(`Save version ${raw.version} read by a v${SAVE_VERSION} build`);
  }
  return normalize(raw);
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save);
}
