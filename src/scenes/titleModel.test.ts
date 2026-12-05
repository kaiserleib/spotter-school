import { describe, expect, it } from 'vitest';
import {
  MIRAGE_LINE_WIDTH,
  MIRAGE_LINES,
  MIRAGE_MAX_ROWS,
  TITLE_LINES,
  wrapLine,
} from '../content/mirage';
import { createDefaultSave, type SaveData } from '../meta';
import { debugSave } from '../ui/debugSaves';
import { GUILT_DAYS, rankLine, streakLine, titleLine, titleLineKind } from './titleModel';

const TODAY = 20000;
/** A player whose last finished string was `days` ago. */
const away = (days: number): SaveData => {
  const s = createDefaultSave();
  return { ...s, streak: { current: 3, best: 3, lastDay: TODAY - days } };
};

describe("the title's line", () => {
  it('greets a player who has never finished a string, however long ago they installed', () => {
    expect(titleLineKind(createDefaultSave(), TODAY)).toBe('fresh');
    expect(TITLE_LINES.fresh).toContain(titleLine(createDefaultSave(), TODAY));
  });

  it('is a plain greeting today and the day after', () => {
    expect(titleLineKind(away(0), TODAY)).toBe('back');
    expect(titleLineKind(away(1), TODAY)).toBe('back');
    expect(TITLE_LINES.back).toContain(titleLine(away(1), TODAY, () => 2));
  });

  it('is a guilt line with the days away from two days on', () => {
    expect(GUILT_DAYS).toBe(2);
    expect(titleLineKind(away(2), TODAY)).toBe('guilt');
    for (let i = 0; i < MIRAGE_LINES.guilt.length; i++) {
      const line = titleLine(away(5), TODAY, () => i);
      expect(line).toContain('5');
      expect(line).not.toContain('{');
    }
  });

  it('follows the debug saves: mid was here yesterday, and four days later is scolded', () => {
    expect(titleLineKind(debugSave('mid', TODAY), TODAY)).toBe('back');
    expect(titleLineKind(debugSave('mid', TODAY), TODAY + 4)).toBe('guilt');
    expect(titleLineKind(debugSave('fresh', TODAY), TODAY)).toBe('fresh');
  });

  it('keeps a pick inside the group', () => {
    expect(TITLE_LINES.back).toContain(titleLine(away(0), TODAY, () => 99));
    expect(TITLE_LINES.back).toContain(titleLine(away(0), TODAY, () => -1));
  });

  it('greetings fit the bubble, in upper case', () => {
    for (const line of [...TITLE_LINES.fresh, ...TITLE_LINES.back]) {
      expect(wrapLine(line, MIRAGE_LINE_WIDTH).length).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
      expect(line).toBe(line.toUpperCase());
      expect(line).toMatch(/^[A-Z0-9 .,'?!-]+$/);
    }
  });
});

describe('the status row', () => {
  it('names the rank and the XP', () => {
    expect(rankLine(0)).toBe('TOURIST 0 XP');
    expect(rankLine(2600)).toBe('MARKSMAN 2,600 XP');
  });

  it('counts the streak in days', () => {
    expect(streakLine(0)).toBe('0 DAY STREAK');
    expect(streakLine(5)).toBe('5 DAY STREAK');
  });
});
