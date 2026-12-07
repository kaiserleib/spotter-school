import { STAGE, UNITS } from '../content/course';
import { ITEM_COUNT } from '../content/items';
import { LOADS, rifleFromLoad, type LoadPreset } from '../content/loads';
import { SRS } from '../content/srs';
import type { DebugSaveId } from '../debug/flags';
import {
  convertRifle,
  FINISHED_LESSON_IDS,
  createDefaultSave,
  dayNumber,
  normalize,
  PATCH_UNITS,
  PER_RIFLE_ITEMS,
  type SaveData,
} from '../meta';
import type { Memory } from '../sim/types';

/** Units a `mid` player has passed; the next one's card-open string is done too. */
const MID_UNITS = 4;

const load = (i: number): LoadPreset => LOADS[i] as LoadPreset;

function setItem(m: Memory, i: number, strength: number, due: number, seen: number, wrong: number) {
  m.strength[i] = strength;
  m.due[i] = due;
  m.seen[i] = seen;
  m.wrong[i] = wrong;
}

function all(s: SaveData, today: number): void {
  for (let i = 0; i < ITEM_COUNT; i++) {
    setItem(s.memory, i, SRS.maxStrength, today + 60, 8 + (i % 5), i % 9 === 0 ? 1 + (i % 2) : 0);
  }
  const moa = rifleFromLoad(load(1));
  moa.scope = { unit: 'moa', plane: 'sfp', pattern: 'moatree' };
  s.profiles = [rifleFromLoad(load(0)), moa, convertRifle(rifleFromLoad(load(2)), 'metric')];
  s.active = 0;
  // The other rifles are known too, a little less well.
  for (const shelf of [s.shelves[1], s.shelves[2]]) {
    if (!shelf) continue;
    for (const i of PER_RIFLE_ITEMS) setItem(shelf, i, 3 + (i % 3), today + 3 + (i % 5), 6, i % 4);
  }
  // The course and the Hunt, both finished.
  s.progress.lessons = [...FINISHED_LESSON_IDS];
  s.progress.best = Object.fromEntries(FINISHED_LESSON_IDS.map((id) => [id, 99]));
  s.progress.best.coldbore = 14;
  s.progress.patches = [...PATCH_UNITS];
  s.progress.xp = 23000;
  s.streak = { current: 12, best: 12, lastDay: today };
  s.coldBore = { lastDay: today, hit: true, run: 7, best: 9 };
  s.match = { stages: 31, bestStage: STAGE.shots, bestStreak: 19 };
  s.stats = { shots: 2140, hits: 1962, strings: 71 };
  s.onboarded = true;
}

function mid(s: SaveData, today: number): void {
  let n = 0;
  for (const u of UNITS.slice(0, MID_UNITS + 1)) {
    // The card-open string alone can't lift an item past "seen".
    const passed = u.n <= MID_UNITS;
    for (const i of u.items) {
      // A fixed scramble, so the card and the stats look played rather than striped.
      const h = (n++ * 7 + u.n * 3) % 20;
      let strength: number;
      if (passed) strength = h < 2 ? 1 : h < 7 ? 2 : h < 12 ? 3 : h < 17 ? 4 : 5;
      else strength = h < 9 ? 1 : 0;
      if (strength === 0) continue;
      // Strength 1 is always due; of the rest, a few have come round today (Cold Bore's pool).
      const due = strength === 1 || h % 5 === 4 ? today - (h % 2) : today + 1 + (h % strength);
      const wrong = strength === 1 ? 1 + (h % 2) : h % 4 === 0 ? 1 : 0;
      setItem(s.memory, i, strength, due, strength + 1 + (h % 3), wrong);
    }
  }
  s.profiles = [rifleFromLoad(load(0)), rifleFromLoad(load(1)), null];
  s.active = 0;
  // The second rifle has been through unit 1 only.
  const shelf = s.shelves[1];
  const u1 = UNITS[0];
  if (shelf && u1) for (const i of u1.items) setItem(shelf, i, 2 + (i % 2), today + 1, 4, i % 2);
  s.progress.lessons = UNITS.slice(0, MID_UNITS).flatMap((u) => [...u.lessons]);
  s.progress.lessons.push(`u${MID_UNITS + 1}-open`);
  s.progress.best = Object.fromEntries(
    s.progress.lessons.map((id, k) => [id, id.endsWith('-test') ? 13 + (k % 3) : 9 + (k % 4)]),
  );
  s.progress.best.coldbore = 8;
  s.progress.patches = UNITS.slice(0, MID_UNITS).map((u) => u.n);
  s.progress.xp = 2600;
  s.streak = { current: 5, best: 9, lastDay: today - 1 };
  s.coldBore = { lastDay: today - 1, hit: true, run: 3, best: 4 };
  s.stats = { shots: 412, hits: 331, strings: 19 };
  s.onboarded = true;
}

/**
 * Crafted saves for `?save=`, so store screenshots and ad capture can reach any screen:
 * `fresh` is a new player who has not been through onboarding, `mid` has passed units 1
 * to 4 with a 5-day streak and a Cold Bore waiting, `all` has passed and mastered
 * everything. `today` is the day the save is "played on".
 */
export function debugSave(id: DebugSaveId, today: number = dayNumber()): SaveData {
  const s = createDefaultSave();
  if (id === 'all') all(s, today);
  else if (id === 'mid') mid(s, today);
  return normalize(s);
}
