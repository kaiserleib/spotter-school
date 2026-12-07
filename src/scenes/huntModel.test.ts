import { describe, expect, it } from 'vitest';
import { ANIMALS } from '../content/animals';
import { HUNT, HUNT_UNIT } from '../content/course';
import { createDefaultSave } from '../meta';
import { debugSave } from '../ui/debugSaves';
import { HUNT_NOTE, huntAnimals, huntFocus, huntPatch, huntStrings } from './huntModel';

describe('the Hunt screen model', () => {
  it('a new player: the first string open, the others locked, focus on the first', () => {
    const save = createDefaultSave();
    const strings = huntStrings(save);
    expect(strings.map((s) => s.id)).toEqual([...HUNT.lessons]);
    expect(strings.map((s) => s.label)).toEqual(['OPEN', 'PEEK', 'QUAL']);
    expect(strings[0]!.state).not.toBe('locked');
    expect(strings.slice(1).map((s) => s.state)).toEqual(['locked', 'locked']);
    expect(huntFocus(save)).toBe('hunt-open');
    expect(huntPatch(save)).toBe(false);
  });

  it('the strings open one after another, and focus follows the next one to shoot', () => {
    const save = createDefaultSave();
    save.progress.lessons.push('hunt-open');
    expect(huntStrings(save).map((s) => s.state === 'locked')).toEqual([false, false, true]);
    expect(huntFocus(save)).toBe('hunt-peek');
    save.progress.lessons.push('hunt-peek');
    expect(huntFocus(save)).toBe('hunt-test');
    save.progress.lessons.push('hunt-test');
    save.progress.patches.push(HUNT_UNIT);
    expect(huntStrings(save).every((s) => s.state !== 'locked')).toBe(true);
    expect(huntFocus(save)).toBe('hunt-open');
    expect(huntPatch(save)).toBe(true);
  });

  it('the Hunt is as open to a player in the middle of the course, and done for one who has done it all', () => {
    expect(huntFocus(debugSave('mid', 100))).toBe('hunt-open');
    expect(huntPatch(debugSave('mid', 100))).toBe(false);
    expect(huntPatch(debugSave('all', 100))).toBe(true);
  });

  it("lists the four animals with their chests in the rifle's units", () => {
    const save = createDefaultSave();
    const imperial = huntAnimals(save);
    expect(imperial.map((a) => a.id)).toEqual(ANIMALS.map((a) => a.id));
    for (const a of imperial) expect(a.chest).toMatch(/^CHEST \d+ IN$/);
    save.profiles[save.active]!.system = 'metric';
    for (const a of huntAnimals(save)) expect(a.chest).toMatch(/^CHEST \d+ CM$/);
    // Drawn to scale with each other: the biggest chest is the biggest drawing.
    const sizes = imperial.map((a) => a.size);
    expect(Math.max(...sizes)).toBe(ANIMALS.find((a) => a.id === 'elk')!.chest.imperial);
    expect(HUNT_NOTE.length).toBeLessThanOrEqual(40);
  });
});
