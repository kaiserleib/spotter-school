import { afterEach, describe, expect, it } from 'vitest';
import { itemByKey } from '../content/items';
import { DEFAULT_RIFLE, LOADS, rifleFromLoad, type LoadPreset } from '../content/loads';
import { XP } from '../content/xp';
import { parseFlags } from '../debug/flags';
import type { LessonSummary } from '../game/lesson';
import { debugSave } from '../ui/debugSaves';
import {
  activeIndex,
  activeRifle,
  bestHits,
  coldBoreRun,
  coldBoreUnlocked,
  completeOnboarding,
  createDefaultSave,
  daysAway,
  deleteProfile,
  getMemory,
  getSave,
  getSettings,
  hasPatch,
  isFinished,
  isOnboarded,
  isUnlocked,
  onSaveChange,
  passedUnits,
  profileHasMemory,
  profiles,
  rank,
  recordLesson,
  recordRun,
  resetProgress,
  resetSave,
  resetSaveForTests,
  saveProfile,
  setActive,
  streak,
  totals,
  totalXp,
  updateSettings,
  useMemorySave,
} from './index';

const DAY = 20500;
const ELEV = (itemByKey('elev:300') as { id: number }).id;
const READ = (itemByKey('read:w:2') as { id: number }).id;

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

afterEach(() => resetSaveForTests());

describe('save API', () => {
  it('starts on defaults and never throws before boot', () => {
    expect(getSave()).toEqual(createDefaultSave());
    expect(isOnboarded()).toBe(false);
    expect(activeRifle()).toEqual(DEFAULT_RIFLE);
    expect(profiles()).toEqual([DEFAULT_RIFLE, null, null]);
    expect(activeIndex()).toBe(0);
    expect(passedUnits()).toEqual([]);
    expect(coldBoreUnlocked()).toBe(false);
    expect(streak(DAY)).toBe(0);
    expect(streak()).toBe(0);
    expect(daysAway(DAY)).toBe(0);
    expect(rank()).toBe(0);
    expect(totals()).toEqual({ shots: 0, hits: 0, strings: 0 });
  });

  it('updateSettings merges and repairs', () => {
    updateSettings({ musicVolume: 5, haptics: false });
    expect(getSettings().musicVolume).toBe(1);
    expect(getSettings().haptics).toBe(false);
  });

  it('hands out copies of the rifle and the memory', () => {
    const r = activeRifle();
    r.mv = 1;
    r.scope.unit = 'moa';
    const m = getMemory();
    m.strength[0] = 5;
    expect(activeRifle()).toEqual(DEFAULT_RIFLE);
    expect(getMemory().strength[0]).toBe(0);
  });

  it('recordLesson stores the string and answers the queries', () => {
    const m = getMemory();
    m.strength[ELEV] = 2;
    const r = recordLesson(summary(), m, DAY);
    expect(r.xp).toBe(40 + XP.firstOfDay);
    expect(r.unlocked).toEqual(['u1-peek']);
    expect(getMemory().strength[ELEV]).toBe(2);
    expect(isFinished('u1-open')).toBe(true);
    expect(isUnlocked('u1-peek')).toBe(true);
    expect(isUnlocked('u1-test')).toBe(false);
    expect(bestHits('u1-open')).toBe(10);
    expect(bestHits('u1-peek')).toBe(0);
    expect(totalXp()).toBe(40 + XP.firstOfDay);
    expect(streak(DAY)).toBe(1);
    expect(streak(DAY + 2)).toBe(0);
    expect(daysAway(DAY + 2)).toBe(2);
    expect(totals()).toEqual({ shots: 12, hits: 10, strings: 1 });

    recordLesson(summary({ lessonId: 'u1-peek' }), getMemory(), DAY);
    const pass = recordLesson(
      summary({ lessonId: 'u1-test', shots: 15, hits: 15 }),
      getMemory(),
      DAY,
    );
    expect(pass.patch).toBe('u1');
    expect(hasPatch(1)).toBe(true);
    expect(hasPatch(2)).toBe(false);
    expect(passedUnits()).toEqual([1]);
    expect(coldBoreUnlocked()).toBe(true);
    expect(isUnlocked('coldbore')).toBe(true);

    recordLesson(summary({ lessonId: 'coldbore', coldBore: true }), getMemory(), DAY + 1);
    expect(coldBoreRun(DAY + 1)).toBe(1);
    expect(coldBoreRun(DAY + 3)).toBe(0);
    expect(isFinished('coldbore')).toBe(false);
  });

  it('profiles: save, switch, reset on a ballistics change, delete', () => {
    const second = rifleFromLoad(LOADS[1] as LoadPreset);
    const m = getMemory();
    m.strength[ELEV] = 4;
    m.seen[ELEV] = 6;
    m.strength[READ] = 3;
    recordLesson(summary(), m, DAY);
    expect(profileHasMemory()).toBe(true);

    expect(saveProfile(1, second)).toBe(false);
    expect(profiles()[1]).toEqual(second);
    expect(activeIndex()).toBe(0);
    expect(profileHasMemory(1)).toBe(false);

    setActive(1);
    expect(activeIndex()).toBe(1);
    expect(activeRifle()).toEqual(second);
    expect(getMemory().strength[ELEV]).toBe(0);
    expect(getMemory().strength[READ]).toBe(3);
    setActive(2);
    expect(activeIndex()).toBe(1);

    setActive(0);
    expect(getMemory().strength[ELEV]).toBe(4);
    expect(saveProfile(0, { ...activeRifle(), name: 'RENAMED' })).toBe(false);
    expect(getMemory().strength[ELEV]).toBe(4);
    expect(saveProfile(0, { ...activeRifle(), bc: 0.3 })).toBe(true);
    expect(getMemory().strength[ELEV]).toBe(0);
    expect(getMemory().seen[ELEV]).toBe(0);
    expect(getMemory().strength[READ]).toBe(3);
    expect(profileHasMemory()).toBe(false);

    expect(deleteProfile(0)).toBe(true);
    expect(activeIndex()).toBe(1);
    expect(profiles()[0]).toBeNull();
    expect(deleteProfile(1)).toBe(false);
    expect(activeRifle()).toEqual(second);
  });

  it('onboarding is completed once', () => {
    const seen: boolean[] = [];
    onSaveChange((s) => seen.push(s.onboarded));
    completeOnboarding();
    completeOnboarding();
    expect(isOnboarded()).toBe(true);
    expect(seen).toEqual([true]);
  });

  it('resetProgress keeps settings and profiles', async () => {
    useMemorySave(debugSave('mid', DAY));
    updateSettings({ sfxVolume: 0 });
    const kept = profiles();
    resetProgress();
    expect(getSettings().sfxVolume).toBe(0);
    expect(profiles()).toEqual(kept);
    expect(isOnboarded()).toBe(true);
    expect(totalXp()).toBe(0);
    expect(passedUnits()).toEqual([]);
    expect(streak(DAY)).toBe(0);
    expect(getMemory().strength.every((v) => v === 0)).toBe(true);
    expect(isUnlocked('u1-open')).toBe(true);
    expect(isUnlocked('coldbore')).toBe(false);

    useMemorySave(debugSave('all', DAY));
    await resetSave();
    expect(totalXp()).toBe(0);
    expect(profiles().every((p) => p !== null)).toBe(true);
  });

  it('recordRun (scaffold leftover) keeps the best score and nothing else changes', () => {
    expect(recordRun(120)).toEqual({ score: 120, best: 120, prevBest: 0, newBest: true });
    expect(recordRun(80)).toEqual({ score: 80, best: 120, prevBest: 120, newBest: false });
    expect(recordRun(NaN).score).toBe(0);
    expect(getSave().progress.highScore).toBe(120);
    expect(totals().strings).toBe(0);
  });

  it('notifies listeners across a memory-save swap', () => {
    const seen: number[] = [];
    onSaveChange((s) => seen.push(s.progress.xp));
    const crafted = createDefaultSave();
    crafted.progress.xp = 999;
    useMemorySave(crafted);
    recordLesson(summary({ xp: 1, completed: false }), getMemory(), DAY);
    expect(seen).toEqual([999, 1000]);
  });

  it('each debug save loads through the API and is reachable by flag', () => {
    for (const which of ['fresh', 'mid', 'all'] as const) {
      expect(parseFlags(`?save=${which}`, true).save).toBe(which);
      const crafted = debugSave(which, DAY);
      useMemorySave(crafted);
      expect(getSave(), which).toEqual(crafted);
    }
    expect(parseFlags('?save=mid', false).save).toBeNull();
    useMemorySave(debugSave('mid', DAY));
    expect(isOnboarded()).toBe(true);
    expect(passedUnits()).toEqual([1, 2, 3, 4]);
    expect(streak(DAY)).toBe(5);
    expect(rank()).toBe(2);
    useMemorySave(debugSave('all', DAY));
    expect(rank()).toBe(5);
    expect(isUnlocked('match')).toBe(true);
    expect(hasPatch(10)).toBe(true);
  });
});
