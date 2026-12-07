import { describe, expect, it } from 'vitest';
import { HUNT_LESSON_IDS, LESSON_IDS, STAGE, UNITS } from '../content/course';
import { ITEMS, itemByKey } from '../content/items';
import { LOADS, rifleFromLoad, type LoadPreset } from '../content/loads';
import { RANKS, XP } from '../content/xp';
import type { LessonSummary } from '../game/lesson';
import type { Memory, Rifle } from '../sim/types';
import { copyMemory } from '../sim/world';
import { debugSave } from '../ui/debugSaves';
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
} from './progress';
import { convertRifle } from './rifle';
import { COURSE_LESSON_IDS, createDefaultSave, normalize, type SaveData } from './schema';

const DAY = 20500;
const id = (key: string): number => (itemByKey(key) as { id: number }).id;
const ELEV = id('elev:600');
const CALL = id('call:1:1:part');
const WIND = id('wind:400');
const READ = id('read:h:1');
const CLOCK = id('clock:4');
const MILL = ITEMS.find((i) => i.kind === 'mill')?.id as number;
const SHARED = [READ, CLOCK, MILL];
const OWN = [ELEV, CALL, WIND];

function summary(patch: Partial<LessonSummary> = {}): LessonSummary {
  return {
    lessonId: 'u1-open',
    completed: true,
    ceasedFire: false,
    shots: 12,
    hits: 10,
    xp: 40,
    promoted: 4,
    bestStreak: 6,
    coldBore: null,
    stages: 0,
    bestStage: 0,
    ...patch,
  };
}

/** Records strings one after another on the given days. */
function play(save: SaveData, ...steps: [Partial<LessonSummary>, number][]): SaveData {
  let s = save;
  for (const [patch, day] of steps) s = applyLesson(s, summary(patch), s.memory, day).save;
  return s;
}

const open = (s: SaveData): string[] => LESSON_IDS.filter((l) => lessonUnlocked(s, l));

/** A memory where item i holds a recognizable value. */
function marked(base: Memory, items: number[], strength: number): Memory {
  const m = copyMemory(base);
  for (const i of items) {
    m.strength[i] = strength;
    m.due[i] = DAY + strength;
    m.seen[i] = 10 + strength;
    m.wrong[i] = strength - 1;
  }
  return m;
}

const rifle = (n: number): Rifle => rifleFromLoad(LOADS[n] as LoadPreset);

describe('unlocks', () => {
  it('fresh: only the first string is open', () => {
    // And the Hunt's first string, which is open from the first launch.
    expect(open(debugSave('fresh', DAY))).toEqual(['u1-open', 'hunt-open']);
  });

  it('mid: units 1 to 4 and u5-open finished; u5-peek and Cold Bore open; the rest locked', () => {
    const s = debugSave('mid', DAY);
    for (const u of UNITS.slice(0, 4))
      for (const l of u.lessons) expect(lessonFinished(s, l), l).toBe(true);
    expect(lessonFinished(s, 'u5-open')).toBe(true);
    expect(lessonUnlocked(s, 'u5-peek')).toBe(true);
    expect(lessonUnlocked(s, 'u5-test')).toBe(false);
    for (const u of UNITS.slice(5))
      for (const l of u.lessons) expect(lessonUnlocked(s, l), l).toBe(false);
    expect(lessonUnlocked(s, 'coldbore')).toBe(true);
  });

  it('all: everything open and finished, Cold Bore never finished', () => {
    const s = debugSave('all', DAY);
    expect(open(s)).toEqual(LESSON_IDS);
    for (const l of COURSE_LESSON_IDS) expect(lessonFinished(s, l), l).toBe(true);
    for (const l of HUNT_LESSON_IDS) expect(lessonFinished(s, l), l).toBe(true);
    expect(lessonFinished(s, 'coldbore')).toBe(false);
  });

  it('opens strings in order inside a unit, and the next unit on a passed Qualification', () => {
    let s = createDefaultSave();
    let r = applyLesson(s, summary({ lessonId: 'u1-open' }), s.memory, DAY);
    expect(r.result.unlocked).toEqual(['u1-peek']);
    expect(r.result.firstTimeDone).toBe(true);
    s = r.save;
    expect(open(s)).toEqual(['u1-open', 'u1-peek', 'hunt-open']);

    r = applyLesson(s, summary({ lessonId: 'u1-open' }), s.memory, DAY);
    expect(r.result.unlocked).toEqual([]);
    expect(r.result.firstTimeDone).toBe(false);

    r = applyLesson(s, summary({ lessonId: 'u1-peek' }), s.memory, DAY);
    expect(r.result.unlocked).toEqual(['u1-test']);
    s = r.save;

    // A cease-fire: nothing opens, no patch.
    r = applyLesson(
      s,
      summary({ lessonId: 'u1-test', completed: false, ceasedFire: true }),
      s.memory,
      DAY,
    );
    expect(r.result.unlocked).toEqual([]);
    expect(r.result.patch).toBeNull();
    expect(lessonFinished(r.save, 'u1-test')).toBe(false);
    expect(lessonUnlocked(r.save, 'u2-open')).toBe(false);
    expect(lessonUnlocked(r.save, 'coldbore')).toBe(false);

    r = applyLesson(s, summary({ lessonId: 'u1-test', shots: 15, hits: 14 }), s.memory, DAY);
    expect(r.result.patch).toBe('u1');
    expect(r.result.unlocked).toEqual(['u2-open', 'coldbore']);
    s = r.save;
    expect(s.progress.patches).toEqual([1]);
    expect(open(s)).toEqual(['u1-open', 'u1-peek', 'u1-test', 'u2-open', 'coldbore', 'hunt-open']);

    // Passing it again awards nothing new.
    r = applyLesson(s, summary({ lessonId: 'u1-test', shots: 15, hits: 15 }), s.memory, DAY);
    expect(r.result.patch).toBeNull();
    expect(r.result.unlocked).toEqual([]);
  });

  it("the Match opens on unit 9's Qualification", () => {
    let s = createDefaultSave();
    for (const u of UNITS.slice(0, 9)) {
      expect(lessonUnlocked(s, 'match')).toBe(false);
      for (const l of u.lessons) {
        expect(lessonUnlocked(s, l), l).toBe(true);
        s = play(s, [{ lessonId: l }, DAY]);
      }
    }
    expect(lessonUnlocked(s, 'match')).toBe(true);
    expect(s.progress.patches).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('a patch comes only from a passed Qualification', () => {
    let s = createDefaultSave();
    s = play(s, [{ lessonId: 'u1-open' }, DAY], [{ lessonId: 'u1-peek' }, DAY]);
    expect(s.progress.patches).toEqual([]);
    s = play(s, [{ lessonId: 'coldbore', coldBore: true }, DAY]);
    expect(s.progress.patches).toEqual([]);
  });

  it('unknown ids are locked and recording one finishes nothing', () => {
    const s = createDefaultSave();
    expect(lessonUnlocked(s, 'nope')).toBe(false);
    const r = applyLesson(s, summary({ lessonId: 'nope' }), s.memory, DAY);
    expect(r.save.progress.lessons).toEqual([]);
    expect(r.save.stats).toEqual({ shots: 12, hits: 10, strings: 0 });
    expect(r.save.streak.current).toBe(0);
    expect(r.save.progress.xp).toBe(40);
  });
});

describe('applyLesson', () => {
  it('stores the memory as a copy', () => {
    const s = createDefaultSave();
    const m = marked(s.memory, [ELEV, READ], 3);
    const next = applyLesson(s, summary(), m, DAY).save;
    expect(next.memory).toEqual(m);
    expect(next.memory).not.toBe(m);
    expect(next.memory.strength).not.toBe(m.strength);
    expect(s.memory.strength[ELEV]).toBe(0);
  });

  it('adds XP, with the first-of-day bonus once a day', () => {
    const s = createDefaultSave();
    const a = applyLesson(s, summary({ xp: 44 }), s.memory, DAY);
    expect(a.result).toMatchObject({
      xp: 44 + XP.firstOfDay,
      bonus: XP.firstOfDay,
      totalXp: 44 + XP.firstOfDay,
      firstOfDay: true,
      streakExtended: true,
      streak: 1,
    });
    const b = applyLesson(a.save, summary({ xp: 30 }), a.save.memory, DAY);
    expect(b.result).toMatchObject({
      xp: 30,
      bonus: 0,
      totalXp: 74 + XP.firstOfDay,
      firstOfDay: false,
      streakExtended: false,
      streak: 1,
    });
  });

  it('reports a rank change', () => {
    const s = createDefaultSave();
    s.progress.xp = (RANKS[1]?.xp as number) - 20;
    const r = applyLesson(s, summary({ xp: 30 }), s.memory, DAY).result;
    expect([r.rankBefore, r.rankAfter]).toEqual([0, 1]);
  });

  it('keeps the best hits of a finished string', () => {
    let s = createDefaultSave();
    let r = applyLesson(s, summary({ hits: 8 }), s.memory, DAY);
    expect(r.result.newBest).toBe(true);
    s = r.save;
    r = applyLesson(s, summary({ hits: 6 }), s.memory, DAY);
    expect(r.result.newBest).toBe(false);
    expect(r.save.progress.best['u1-open']).toBe(8);
    r = applyLesson(s, summary({ hits: 11 }), s.memory, DAY);
    expect(r.save.progress.best['u1-open']).toBe(11);
    // Not finished: not a best.
    r = applyLesson(s, summary({ hits: 12, completed: false }), s.memory, DAY);
    expect(r.save.progress.best['u1-open']).toBe(8);
  });

  it('an unfinished string keeps memory, XP and counts but no completion, bonus or streak', () => {
    const s = createDefaultSave();
    const m = marked(s.memory, [ELEV], 2);
    const { save, result } = applyLesson(
      s,
      summary({ completed: false, shots: 5, hits: 3, xp: 6 }),
      m,
      DAY,
    );
    expect(save.memory.strength[ELEV]).toBe(2);
    expect(save.progress.xp).toBe(6);
    expect(save.progress.lessons).toEqual([]);
    expect(save.stats).toEqual({ shots: 5, hits: 3, strings: 0 });
    expect(save.streak).toEqual(s.streak);
    expect(result).toMatchObject({ xp: 6, bonus: 0, firstOfDay: false, streak: 0, unlocked: [] });
  });

  it('adds totals, and never more hits than shots', () => {
    let s = createDefaultSave();
    s = play(s, [{ shots: 12, hits: 10 }, DAY], [{ shots: 12, hits: 40 }, DAY]);
    expect(s.stats).toEqual({ shots: 24, hits: 22, strings: 2 });
    s = play(s, [{ shots: NaN, hits: -3, xp: NaN }, DAY]);
    expect(s.stats).toEqual({ shots: 24, hits: 22, strings: 3 });
  });
});

describe('streak', () => {
  it('same day holds, next day grows, a gap starts again', () => {
    let s = createDefaultSave();
    s = play(s, [{}, DAY], [{}, DAY]);
    expect(s.streak).toEqual({ current: 1, best: 1, lastDay: DAY });
    s = play(s, [{}, DAY + 1], [{}, DAY + 2]);
    expect(s.streak).toEqual({ current: 3, best: 3, lastDay: DAY + 2 });
    const r = applyLesson(s, summary(), s.memory, DAY + 5);
    expect(r.save.streak).toEqual({ current: 1, best: 3, lastDay: DAY + 5 });
    expect(r.result.streak).toBe(1);
    expect(r.result.streakExtended).toBe(true);
  });

  it('reads 0 once a day has been missed, and counts the days away', () => {
    const s = play(createDefaultSave(), [{}, DAY], [{}, DAY + 1]);
    expect(currentStreak(s, DAY + 1)).toBe(2);
    expect(currentStreak(s, DAY + 2)).toBe(2);
    expect(currentStreak(s, DAY + 3)).toBe(0);
    expect(daysSince(s, DAY + 1)).toBe(0);
    expect(daysSince(s, DAY + 4)).toBe(3);
    expect(daysSince(s, DAY - 2)).toBe(0);
    expect(daysSince(createDefaultSave(), DAY)).toBe(0);
  });

  it('mid has a 5-day streak today and tomorrow, and loses it after', () => {
    const s = debugSave('mid', DAY);
    expect(currentStreak(s, DAY)).toBe(5);
    expect(currentStreak(s, DAY + 1)).toBe(0);
    const r = applyLesson(s, summary({ lessonId: 'u5-peek' }), s.memory, DAY).result;
    expect(r.streak).toBe(6);
    expect(r.unlocked).toEqual(['u5-test']);
  });
});

describe('Cold Bore', () => {
  const cold = (
    hit: boolean | null,
    patch: Partial<LessonSummary> = {},
  ): Partial<LessonSummary> => ({
    lessonId: 'coldbore',
    coldBore: hit,
    ...patch,
  });

  it("records the day's first shot and a run of days hit", () => {
    let s = play(createDefaultSave(), [cold(true), DAY]);
    expect(s.coldBore).toEqual({ lastDay: DAY, hit: true, run: 1, best: 1 });
    // A second Cold Bore the same day is not a cold-bore shot.
    s = play(s, [cold(false), DAY]);
    expect(s.coldBore).toEqual({ lastDay: DAY, hit: true, run: 1, best: 1 });
    s = play(s, [cold(true), DAY + 1], [cold(true), DAY + 2]);
    expect(s.coldBore).toEqual({ lastDay: DAY + 2, hit: true, run: 3, best: 3 });
    expect(currentColdBoreRun(s, DAY + 3)).toBe(3);
    expect(currentColdBoreRun(s, DAY + 4)).toBe(0);
    s = play(s, [cold(false), DAY + 3]);
    expect(s.coldBore).toEqual({ lastDay: DAY + 3, hit: false, run: 0, best: 3 });
    s = play(s, [cold(true), DAY + 4]);
    expect(s.coldBore).toEqual({ lastDay: DAY + 4, hit: true, run: 1, best: 3 });
    // A missed day breaks the run.
    s = play(s, [cold(true), DAY + 6]);
    expect(s.coldBore).toEqual({ lastDay: DAY + 6, hit: true, run: 1, best: 3 });
  });

  it('counts the shot even when the string is quit, and ignores a string with none', () => {
    let s = play(createDefaultSave(), [cold(null, { completed: false }), DAY]);
    expect(s.coldBore.lastDay).toBe(0);
    s = play(s, [cold(true, { completed: false }), DAY]);
    expect(s.coldBore).toEqual({ lastDay: DAY, hit: true, run: 1, best: 1 });
  });

  it('is never listed as finished but keeps a best and extends the streak', () => {
    const s = play(createDefaultSave(), [cold(true, { shots: 9, hits: 8 }), DAY]);
    expect(s.progress.lessons).toEqual([]);
    expect(s.progress.best.coldbore).toBe(8);
    expect(s.streak.current).toBe(1);
    expect(s.stats.strings).toBe(1);
  });

  it('other strings leave the record alone', () => {
    const s = play(createDefaultSave(), [{ lessonId: 'u1-open', coldBore: true }, DAY]);
    expect(s.coldBore.lastDay).toBe(0);
  });
});

describe('the Match', () => {
  const match = (patch: Partial<LessonSummary>): Partial<LessonSummary> => ({
    lessonId: 'match',
    ...patch,
  });

  it('keeps stages shot, the best stage and the longest run', () => {
    let s = play(createDefaultSave(), [match({ stages: 3, bestStage: 6, bestStreak: 9 }), DAY]);
    expect(s.match).toEqual({ stages: 3, bestStage: 6, bestStreak: 9 });
    s = play(s, [match({ stages: 2, bestStage: 5, bestStreak: 11 }), DAY]);
    expect(s.match).toEqual({ stages: 5, bestStage: 6, bestStreak: 11 });
    expect(s.progress.patches).toEqual([]);
    expect(lessonFinished(s, 'match')).toBe(true);
  });

  it("a clean stage earns unit 10's patch, once, even if the Match is quit", () => {
    const s = createDefaultSave();
    const a = applyLesson(
      s,
      summary(match({ stages: 1, bestStage: STAGE.shots, completed: false })),
      s.memory,
      DAY,
    );
    expect(a.result.patch).toBe('u10');
    expect(a.save.progress.patches).toEqual([10]);
    expect(a.save.match.bestStage).toBe(STAGE.shots);
    const b = applyLesson(a.save, summary(match({ stages: 1, bestStage: 99 })), s.memory, DAY);
    expect(b.result.patch).toBeNull();
    expect(b.save.match.bestStage).toBe(STAGE.shots);
  });

  it('other strings leave the records alone', () => {
    const s = play(createDefaultSave(), [{ stages: 4, bestStage: 8, bestStreak: 12 }, DAY]);
    expect(s.match).toEqual({ stages: 0, bestStage: 0, bestStreak: 0 });
    expect(s.progress.patches).toEqual([]);
  });
});

describe('profiles', () => {
  function twoRifles(): SaveData {
    let s = createDefaultSave();
    s = { ...s, memory: marked(marked(s.memory, OWN, 4), SHARED, 3) };
    return withProfile(s, 1, rifle(1)).save;
  }

  const strengths = (m: Memory, items: number[]): number[] =>
    items.map((i) => m.strength[i] as number);

  it('saving into an empty slot fills it and changes nothing else', () => {
    const before = createDefaultSave();
    const { save, reset } = withProfile(before, 2, rifle(2));
    expect(reset).toBe(false);
    expect(save.profiles).toEqual([before.profiles[0], null, rifle(2)]);
    expect(save.active).toBe(0);
    expect(save.memory).toEqual(before.memory);
    expect(save).toEqual(normalize(save));
  });

  it('repairs what it is given and ignores a bad slot', () => {
    const s = createDefaultSave();
    const { save } = withProfile(s, 1, { ...rifle(1), mv: 99999, name: '' });
    expect(save.profiles[1]?.mv).toBe(4500);
    expect(save.profiles[1]?.name).toBe('RIFLE 2');
    expect(withProfile(s, 3, rifle(1)).save.profiles).toEqual(s.profiles);
    expect(withProfile(s, -1, rifle(1)).save.profiles).toEqual(s.profiles);
    expect(withProfile(s, 0.5, rifle(1)).save.profiles).toEqual(s.profiles);
  });

  it('a name, weight or scope change on the active profile keeps its memory', () => {
    const s = twoRifles();
    const edited: Rifle = {
      ...rifle(0),
      name: 'MATCH GUN',
      weight: 147,
      scope: { unit: 'moa', plane: 'sfp', pattern: 'moatree' },
    };
    const { save, reset } = withProfile(s, 0, edited);
    expect(reset).toBe(false);
    expect(save.profiles[0]).toEqual(edited);
    expect(save.memory).toEqual(s.memory);
  });

  it('a ballistics change on the active profile resets its per-rifle items only', () => {
    const s = twoRifles();
    expect(hasRifleMemory(s, 0)).toBe(true);
    const { save, reset } = withProfile(s, 0, { ...rifle(0), mv: 2750 });
    expect(reset).toBe(true);
    for (const i of OWN) {
      expect(
        [save.memory.strength[i], save.memory.due[i], save.memory.seen[i], save.memory.wrong[i]],
        ITEMS[i]?.key,
      ).toEqual([0, 0, 0, 0]);
    }
    // Reading, milling and clock memory is the player's, not the rifle's.
    for (const i of SHARED) {
      expect(save.memory.strength[i]).toBe(3);
      expect(save.memory.seen[i]).toBe(13);
      expect(save.memory.due[i]).toBe(DAY + 3);
    }
    expect(hasRifleMemory(save, 0)).toBe(false);
    for (const item of ITEMS) {
      if (item.perRifle) expect(save.memory.strength[item.id], item.key).toBe(0);
    }
    expect(s.memory.strength[ELEV]).toBe(4);
  });

  it('converting the active profile to metric is a ballistics change', () => {
    const s = twoRifles();
    const { save, reset } = withProfile(s, 0, convertRifle(rifle(0), 'metric'));
    expect(reset).toBe(true);
    expect(save.profiles[0]?.system).toBe('metric');
    expect(strengths(save.memory, OWN)).toEqual([0, 0, 0]);
    expect(strengths(save.memory, SHARED)).toEqual([3, 3, 3]);
  });

  it('switching shelves the old profile and loads the new one; shared memory stays', () => {
    const s = twoRifles();
    const b = withActive(s, 1);
    expect(b.active).toBe(1);
    expect(strengths(b.memory, OWN)).toEqual([0, 0, 0]);
    expect(strengths(b.memory, SHARED)).toEqual([3, 3, 3]);
    expect(strengths(b.shelves[0] as Memory, OWN)).toEqual([4, 4, 4]);
    expect(strengths(b.shelves[0] as Memory, SHARED)).toEqual([0, 0, 0]);
    expect(hasRifleMemory(b, 0)).toBe(true);
    expect(hasRifleMemory(b, 1)).toBe(false);
    expect(b).toEqual(normalize(b));

    // Learn on the second rifle, and more of the shared items, then go back.
    const learned = { ...b, memory: marked(marked(b.memory, [ELEV], 2), [CLOCK], 5) };
    const back = withActive(learned, 0);
    expect(back.active).toBe(0);
    expect(strengths(back.memory, OWN)).toEqual([4, 4, 4]);
    expect(back.memory.seen[ELEV]).toBe(14);
    expect(back.memory.due[CALL]).toBe(DAY + 4);
    expect(back.memory.strength[CLOCK]).toBe(5);
    expect(back.shelves[1]?.strength[ELEV]).toBe(2);
    expect(back.shelves[0]?.strength[ELEV]).toBe(0);
    expect(back).toEqual(normalize(back));

    // And the second rifle's is there again.
    expect(withActive(back, 1).memory.strength[ELEV]).toBe(2);
  });

  it('switching to the same, an empty or a bad slot changes nothing', () => {
    const s = twoRifles();
    for (const i of [0, 2, 3, -1, NaN]) expect(withActive(s, i), String(i)).toEqual(s);
  });

  it('a ballistics change on a shelved profile clears its shelf, not the live memory', () => {
    const s = withActive(twoRifles(), 1);
    const { save, reset } = withProfile(s, 0, { ...rifle(0), zero: 200 });
    expect(reset).toBe(true);
    expect(hasRifleMemory(save, 0)).toBe(false);
    expect(save.memory).toEqual(s.memory);
  });

  it('deletes a profile, but never the last one', () => {
    const s = twoRifles();
    const a = withoutProfile(s, 1);
    expect(a.deleted).toBe(true);
    expect(a.save.profiles).toEqual([s.profiles[0], null, null]);
    expect(a.save.memory).toEqual(s.memory);
    const last = withoutProfile(a.save, 0);
    expect(last.deleted).toBe(false);
    expect(last.save.profiles).toEqual(a.save.profiles);
    expect(withoutProfile(s, 2).deleted).toBe(false);
    expect(withoutProfile(s, 7).deleted).toBe(false);
  });

  it('deleting the active profile switches to another and loads its memory', () => {
    const s = withActive(twoRifles(), 1);
    const learned = { ...s, memory: marked(s.memory, [WIND], 2) };
    const { save, deleted } = withoutProfile(learned, 1);
    expect(deleted).toBe(true);
    expect(save.active).toBe(0);
    expect(save.profiles[1]).toBeNull();
    expect(strengths(save.memory, OWN)).toEqual([4, 4, 4]);
    expect(strengths(save.memory, SHARED)).toEqual([3, 3, 3]);
    expect(hasRifleMemory(save, 1)).toBe(false);
    expect(save).toEqual(normalize(save));
  });
});

describe('withProgressReset', () => {
  it('keeps settings, profiles, the active one and onboarding; erases the rest', () => {
    const s = debugSave('all', DAY);
    s.settings.musicVolume = 0.2;
    const active = withActive(s, 1);
    const r = withProgressReset(active);
    expect(r.settings).toEqual(active.settings);
    expect(r.profiles).toEqual(active.profiles);
    expect(r.active).toBe(1);
    expect(r.onboarded).toBe(true);
    const blank = createDefaultSave();
    expect(r.memory).toEqual(blank.memory);
    expect(r.shelves).toEqual(blank.shelves);
    expect(r.progress).toEqual(blank.progress);
    expect(r.streak).toEqual(blank.streak);
    expect(r.coldBore).toEqual(blank.coldBore);
    expect(r.match).toEqual(blank.match);
    expect(r.stats).toEqual(blank.stats);
  });
});
