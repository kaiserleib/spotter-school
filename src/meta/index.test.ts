import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultSave,
  getSave,
  getSettings,
  onSaveChange,
  recordRun,
  resetSave,
  resetSaveForTests,
  updateSettings,
  useMemorySave,
} from './index';

afterEach(() => resetSaveForTests());

describe('save API', () => {
  it('starts on defaults and never throws before boot', () => {
    expect(getSave()).toEqual(createDefaultSave());
  });

  it('updateSettings merges and repairs', () => {
    updateSettings({ musicVolume: 5, haptics: false });
    expect(getSettings().musicVolume).toBe(1);
    expect(getSettings().haptics).toBe(false);
  });

  it('recordRun counts runs and keeps the best score', () => {
    expect(recordRun(120)).toEqual({ score: 120, best: 120, prevBest: 0, newBest: true });
    expect(recordRun(80)).toEqual({ score: 80, best: 120, prevBest: 120, newBest: false });
    expect(recordRun(NaN).score).toBe(0);
    expect(getSave().progress.highScore).toBe(120);
    expect(getSave().stats.runs).toBe(3);
  });

  it('notifies listeners across a memory-save swap', () => {
    const seen: number[] = [];
    onSaveChange((s) => seen.push(s.progress.highScore));
    const crafted = createDefaultSave();
    crafted.progress.highScore = 999;
    useMemorySave(crafted);
    recordRun(1500);
    expect(seen).toEqual([999, 1500]);
  });

  it('resetSave wipes progress and settings', async () => {
    recordRun(50);
    updateSettings({ sfxVolume: 0 });
    await resetSave();
    expect(getSave()).toEqual(createDefaultSave());
  });
});
