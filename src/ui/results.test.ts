import { describe, expect, it } from 'vitest';
import { REVIEW_ID, MATCH_ID, UNITS } from '../content/course';
import { ITEMS } from '../content/items';
import { HUNT_LINES, MIRAGE_LINES } from '../content/mirage';
import { RANKS, XP } from '../content/xp';
import type { LessonSummary } from '../game/lesson';
import { applyLesson, createDefaultSave, type SaveData } from '../meta';
import type { Miss } from '../sim/types';
import { debugSave } from './debugSaves';
import {
  bonusLines,
  closingLines,
  missesThatFit,
  missRow,
  outcomeOf,
  resultsModel,
  unlockName,
  type ResultsInput,
} from './results';

const TODAY = 20000;

function summary(over: Partial<LessonSummary> = {}): LessonSummary {
  return {
    lessonId: 'u1-open',
    completed: true,
    ceasedFire: false,
    shots: 12,
    hits: 10,
    xp: 10 * XP.hit.open + XP.lessonDone,
    promoted: 0,
    bestStreak: 6,
    coldBore: null,
    stages: 0,
    bestStage: 0,
    ...over,
  };
}

/** The input the scene builds: the summary as the save recorded it. */
function input(save: SaveData, s: LessonSummary, misses: Miss[] = []): ResultsInput {
  return {
    summary: s,
    result: applyLesson(save, s, save.memory, TODAY).result,
    misses,
    system: 'imperial',
  };
}

const itemOf = (kind: string, n = 0): number => ITEMS.filter((i) => i.kind === kind)[n]?.id ?? -1;

describe('outcome', () => {
  it('names how the string ended', () => {
    expect(outcomeOf(summary(), 'open')).toBe('done');
    expect(outcomeOf(summary(), 'peek')).toBe('done');
    expect(outcomeOf(summary(), 'test')).toBe('passed');
    expect(outcomeOf(summary(), 'match')).toBe('match');
    expect(outcomeOf(summary(), 'review')).toBe('cold');
    expect(outcomeOf(summary({ completed: false, ceasedFire: true }), 'test')).toBe('ceased');
    expect(outcomeOf(summary({ completed: false }), 'open')).toBe('left');
  });
});

describe('results model', () => {
  it("a new player's first string: hits, XP with its bonuses, the streak, the next string", () => {
    const m = resultsModel(input(createDefaultSave(), summary()));
    expect(m.title).toBe('STRING DONE');
    expect(m.hits).toBe('10/12');
    expect(m.xp).toBe(10 * XP.hit.open + XP.lessonDone + XP.firstOfDay);
    expect(m.bonuses).toEqual([`+${XP.lessonDone} DONE`, `+${XP.firstOfDay} FIRST TODAY`]);
    expect(m.promoted).toBeNull();
    expect(m.rank).toBe('TOURIST');
    expect(m.rankUp).toBe(false);
    expect(m.rankInto).toBe(m.xp);
    expect(m.rankSpan).toBe(RANKS[1]?.xp);
    expect(m.rankXp).toBe(`${m.xp} / 500`);
    expect(m.streak).toBe(1);
    expect(m.streakGrew).toBe(true);
    expect(m.patch).toBe(0);
    expect(m.unlocked).toEqual(['PEEK STRING']);
    expect(m.misses).toEqual([]);
    expect(MIRAGE_LINES.praise).toContain(m.mirage);
  });

  it('a passed Qualification: the patch, the next unit and Cold Bore, a pass line', () => {
    let save: SaveData = { ...createDefaultSave(), onboarded: true };
    for (const id of ['u1-open', 'u1-peek']) {
      save = applyLesson(save, summary({ lessonId: id }), save.memory, TODAY - 1).save;
    }
    const s = summary({
      lessonId: 'u1-test',
      shots: 15,
      hits: 15,
      xp: 15 * XP.hit.test + XP.lessonDone + XP.testPassed + XP.flawless,
      promoted: 3,
    });
    const m = resultsModel(input(save, s), () => 1);
    expect(m.outcome).toBe('passed');
    expect(m.title).toBe('QUALIFIED');
    expect(m.patch).toBe(1);
    expect(m.unlocked).toEqual(['UNIT 2: YOUR DOPE II', 'COLD BORE']);
    expect(m.bonuses).toEqual([
      `+${XP.lessonDone} DONE`,
      `+${XP.testPassed} QUALIFIED`,
      `+${XP.flawless} NO MISSES`,
      `+${XP.firstOfDay} FIRST TODAY`,
    ]);
    expect(m.promoted).toBe('3 ITEMS PROMOTED');
    expect(m.streak).toBe(2);
    expect(m.mirage).toBe(MIRAGE_LINES.pass[1]);
  });

  it('a second pass of the same Qualification earns no second patch', () => {
    const save = debugSave('mid', TODAY);
    const s = summary({ lessonId: 'u2-test', shots: 15, hits: 13, xp: 200 });
    expect(resultsModel(input(save, s)).patch).toBe(0);
  });

  it('a cease-fire: no completion, no streak, the misses, a cease line', () => {
    const save = debugSave('mid', TODAY);
    const misses: Miss[] = [
      { item: itemOf('clock', 2), cause: 'clockValue', said: 'FULL', truth: 'HALF' },
      { item: itemOf('mill'), cause: 'range', said: '520 YD', truth: '585 YD' },
      { item: itemOf('clock', 5), cause: 'time', said: '', truth: '' },
    ];
    const s = summary({
      lessonId: 'u5-test',
      completed: false,
      ceasedFire: true,
      shots: 7,
      hits: 4,
      xp: 4 * XP.hit.test,
    });
    const m = resultsModel(input(save, s, misses));
    expect(m.outcome).toBe('ceased');
    expect(m.title).toBe('CEASE FIRE');
    expect(m.hits).toBe('4/7');
    expect(m.xp).toBe(4 * XP.hit.test);
    expect(m.bonuses).toEqual([]);
    expect(m.streakGrew).toBe(false);
    expect(m.patch).toBe(0);
    expect(m.unlocked).toEqual([]);
    expect(m.misses).toHaveLength(3);
    expect(m.misses[1]).toMatchObject({ said: '520 YD', truth: '585 YD' });
    expect(MIRAGE_LINES.cease).toContain(m.mirage);
  });

  it('says when a string crossed into a new rank', () => {
    const save = createDefaultSave();
    save.progress.xp = (RANKS[1]?.xp ?? 0) - 5;
    const m = resultsModel(input(save, summary()));
    expect(m.rankUp).toBe(true);
    expect(m.rank).toBe(RANKS[1]?.name);
    expect(m.rankInto).toBeLessThan(m.rankSpan);
  });

  it('at the top rank there is no next: a full bar and the total', () => {
    const m = resultsModel(input(debugSave('all', TODAY), summary({ lessonId: 'u3-open' })));
    expect(m.rank).toBe(RANKS[RANKS.length - 1]?.name);
    expect(m.rankSpan).toBe(0);
    expect(m.rankXp).not.toContain('/');
    // Second string of the day: no bonus from the save, and the streak does not grow again.
    expect(m.bonuses).toEqual([`+${XP.lessonDone} DONE`]);
    expect(m.streakGrew).toBe(false);
  });

  it('Cold Bore closes on how the first shot went', () => {
    const save = debugSave('mid', TODAY);
    const hit = resultsModel(
      input(save, summary({ lessonId: REVIEW_ID, coldBore: true, xp: 200 })),
    );
    expect(hit.title).toBe('COLD BORE');
    expect(MIRAGE_LINES.coldHit).toContain(hit.mirage);
    expect(hit.bonuses).toContain(`+${XP.coldBore} COLD BORE HIT`);
    const miss = resultsModel(
      input(save, summary({ lessonId: REVIEW_ID, coldBore: false, xp: 200 })),
    );
    expect(MIRAGE_LINES.coldMiss).toContain(miss.mirage);
  });

  it('the Match that earns its patch on a clean stage', () => {
    const save = debugSave('mid', TODAY);
    const s = summary({
      lessonId: MATCH_ID,
      shots: 16,
      hits: 15,
      xp: 400,
      stages: 2,
      bestStage: 8,
    });
    const m = resultsModel(input(save, s));
    expect(m.title).toBe('MATCH OVER');
    expect(m.patch).toBe(10);
  });
});

describe('bonus lines', () => {
  it('are the parts the director reports, clean stages included', () => {
    const s = summary({
      lessonId: 'match',
      xp: 400,
      bonuses: { done: XP.lessonDone, passed: 0, flawless: 0, coldBore: 0, cleanStages: 2 },
    });
    const d = input(createDefaultSave(), s);
    d.result = { ...d.result, bonus: 0 };
    expect(bonusLines(d, 'match')).toEqual([
      `+${XP.lessonDone} DONE`,
      `+${2 * XP.cleanStage} 2 CLEAN STAGES`,
    ]);
    // A string left early: the director awarded nothing, so nothing is claimed.
    const left = summary({
      completed: false,
      xp: 400,
      bonuses: { done: 0, passed: 0, flawless: 0, coldBore: 0, cleanStages: 1 },
    });
    expect(bonusLines({ ...d, summary: left }, 'match')).toEqual([`+${XP.cleanStage} CLEAN STAGE`]);
  });

  it("never show bonuses the string's XP cannot hold", () => {
    // The wave-0 stub director earns nothing: only what the save added is listed.
    const d = input(createDefaultSave(), summary({ xp: 0 }));
    expect(bonusLines(d, 'open')).toEqual([`+${XP.firstOfDay} FIRST TODAY`]);
  });

  it('a string left early has none', () => {
    const d = input(createDefaultSave(), summary({ completed: false, xp: 30 }));
    expect(bonusLines(d, 'open')).toEqual([]);
  });

  it('no misses only counts in a string of twelve or more', () => {
    const save = debugSave('mid', TODAY);
    const short = input(save, summary({ lessonId: REVIEW_ID, shots: 6, hits: 6, xp: 500 }));
    expect(bonusLines(short, 'review').some((l) => l.includes('NO MISSES'))).toBe(false);
    const long = input(save, summary({ lessonId: REVIEW_ID, shots: 12, hits: 12, xp: 500 }));
    expect(bonusLines(long, 'review')).toContain(`+${XP.flawless} NO MISSES`);
  });
});

describe('miss rows', () => {
  it('a milling item shows its plate; the others say what was asked', () => {
    const mill = ITEMS.find((i) => i.kind === 'mill' && i.plate === 'ipsc66');
    const row = missRow(
      { item: mill?.id ?? -1, cause: 'range', said: 'A', truth: 'B' },
      'imperial',
    );
    expect(row).toEqual({ icon: 'plate_ipsc66', label: '66% IPSC', said: 'A', truth: 'B' });
    const label = (kind: string): string =>
      missRow({ item: itemOf(kind), cause: 'time', said: '', truth: '' }, 'imperial').label;
    expect(label('elev')).toBe(`DOPE ${ITEMS[itemOf('elev')]?.range}`);
    expect(label('wind')).toBe(`WIND ${ITEMS[itemOf('wind')]?.range}`);
    expect(label('clock')).toBe(`CLOCK ${ITEMS[itemOf('clock')]?.hour}`);
    expect(label('read')).toMatch(/^READ (HEIGHT|WIDTH)$/);
    expect(label('call')).toBe('WIND CALL');
  });

  it("names plates in the rifle's units", () => {
    const mill = ITEMS.find((i) => i.kind === 'mill' && i.plate === 'round12');
    const m: Miss = { item: mill?.id ?? -1, cause: 'range', said: '', truth: '' };
    expect(missRow(m, 'imperial').label).toBe('12 ROUND');
    expect(missRow(m, 'metric').label).toBe('30 ROUND');
  });

  it('an unknown item still gets a row', () => {
    const row = missRow({ item: 999, cause: 'elev', said: 'X', truth: 'Y' }, 'imperial');
    expect(row).toEqual({ icon: null, label: 'SHOT', said: 'X', truth: 'Y' });
  });

  it('the list gives way before anything else does', () => {
    expect(missesThatFit(12, 300, 17, 396)).toBe(5);
    expect(missesThatFit(2, 300, 17, 396)).toBe(2);
    expect(missesThatFit(3, 390, 17, 396)).toBe(0);
    expect(missesThatFit(3, 420, 17, 396)).toBe(0);
  });
});

describe('names and closing lines', () => {
  it('names what a string opened', () => {
    expect(unlockName('u3-peek')).toBe('PEEK STRING');
    expect(unlockName('u3-test')).toBe('QUALIFICATION');
    expect(unlockName('u4-open')).toBe(`UNIT 4: ${UNITS[3]?.title}`);
    expect(unlockName(REVIEW_ID)).toBe('COLD BORE');
    expect(unlockName(MATCH_ID)).toBe('THE MATCH');
  });

  it('a plain finished string is not told it qualified', () => {
    for (const l of closingLines('done', null)) expect(l).not.toMatch(/QUALIFIED|PASS|IMPACT/);
    expect(closingLines('done', null).length).toBeGreaterThan(3);
    expect(closingLines('left', null)).toEqual([]);
  });
});

describe('a hunt string on the results screen', () => {
  const huntItem = ITEMS.findIndex((i) => i.kind === 'hunt' && i.animal === 'muledeer');

  it("a miss is listed under the animal's name, with no plate icon", () => {
    const row = missRow(
      { item: huntItem, cause: 'range', said: '350 YD', truth: '420 YD' },
      'imperial',
    );
    expect(row).toEqual({ icon: null, label: 'MULE DEER', said: '350 YD', truth: '420 YD' });
    expect(missRow({ item: huntItem, cause: 'hold', said: '', truth: '' }, 'metric').label).toBe(
      'MULE DEER',
    );
  });

  it('the Hunt unlocks under its own name, not as a numbered unit', () => {
    expect(unlockName('hunt-open')).toBe('THE HUNT');
    expect(unlockName('hunt-peek')).toBe('PEEK STRING');
    expect(unlockName('hunt-test')).toBe('QUALIFICATION');
  });

  it("a hunt Qualification ends in the Hunt's words, passed or ceased; the course's are untouched", () => {
    expect(closingLines('passed', null, true)).toBe(HUNT_LINES.pass);
    expect(closingLines('ceased', null, true)).toBe(HUNT_LINES.cease);
    expect(closingLines('passed', null)).toBe(MIRAGE_LINES.pass);
    expect(closingLines('ceased', null)).toBe(MIRAGE_LINES.cease);
    expect(closingLines('done', null, true)).toEqual(closingLines('done', null));
    const passed = resultsModel(
      input(debugSave('mid', TODAY), summary({ lessonId: 'hunt-test', shots: 15, hits: 15 })),
    );
    expect(HUNT_LINES.pass).toContain(passed.mirage);
    const course = resultsModel(
      input(debugSave('mid', TODAY), summary({ lessonId: 'u2-test', shots: 15, hits: 15 })),
    );
    expect(MIRAGE_LINES.pass).toContain(course.mirage);
  });
});
