import { describe, expect, it } from 'vitest';
import { LESSON_TARGETS, lessonById, MISSES_KEPT, STAGE, UNITS } from '../../content/course';
import { SCOPE_VIEW } from '../../content/grading';
import { itemByKey, ITEMS } from '../../content/items';
import { DEFAULT_RIFLE, LOADS } from '../../content/loads';
import { SRS } from '../../content/srs';
import { TIMING } from '../../content/timing';
import { XP } from '../../content/xp';
import type { GameEvents } from '../../engine/events';
import type { Cmd, LessonSpec, Rifle } from '../../sim/types';
import { createMemory, type World, type WorldOptions } from '../../sim/world';
import { FAIR_FALLBACK } from '../drill';
import { createHeadlessGame, type Game } from '../game';
import { DT, layAim, record, tick, type, typeAngle, wait, type Logged } from '../shot/testkit';
import {
  cashOut,
  PRAISE_CHANCE,
  READ_PAUSE,
  silentHelpLeft,
  STAGE_PAUSE,
  startRun,
  summarize,
  XP_X,
  XP_Y,
} from './index';

const LOGGED: readonly (keyof GameEvents)[] = [
  'runStarted',
  'scoreChanged',
  'lifeLost',
  'runOver',
  'questionAsked',
  'questionGraded',
  'questionOver',
  'itemGraded',
  'cardToggled',
  'lessonProgress',
  'mirageSays',
  'ceaseFire',
  'stageOver',
  'songRequested',
  'sfx',
  'toast',
];

interface Run {
  g: Game;
  w: World;
  log: Logged[];
}

/** A headless game with the log on before the string starts. `startT` null: not started. */
function setup(opts: WorldOptions = {}, startT: number | null = 0): Run {
  const g = createHeadlessGame({ seed: 'lesson', ...opts });
  const w = g.world;
  const log = record(w, LOGGED);
  if (startT !== null) startRun(w, startT);
  return { g, w, log };
}

function of<K extends keyof GameEvents>(run: Run, type: K): GameEvents[K][] {
  return run.log.filter((e) => e.type === type).map((e) => e.data as GameEvents[K]);
}

function moods(run: Run): string[] {
  return of(run, 'mirageSays').map((e) => e.mood);
}

function sfx(run: Run): string[] {
  return of(run, 'sfx').map((e) => e.id);
}

/** The log from index `from`, as type names, without the shot's and the pad's own noise. */
function types(run: Run, from = 0): string[] {
  return run.log
    .slice(from)
    .filter((e) => e.type !== 'sfx' && e.type !== 'toast')
    .map((e) => e.type);
}

/** Ticks until a question is waiting for an answer. */
function untilAsk(run: Run, maxTicks = 1200): void {
  let n = 0;
  while (run.w.shot.phase !== 'ask') {
    if (run.w.phase !== 'play' || n++ >= maxTicks) throw new Error('no question was asked');
    tick(run.g);
  }
}

const OPTS: readonly Cmd[] = ['opt0', 'opt1', 'opt2', 'opt3'];

/**
 * Answers the question on show (waiting for it first), every step right or every step
 * wrong, and runs it to its grade. `parts` answers a whole shot's range and wind apart.
 */
function answer(run: Run, right = true, parts?: { range: boolean; wind: boolean }): void {
  const { g, w } = run;
  const s = w.shot;
  untilAsk(run);
  const q = s.q;
  if (!q) throw new Error('no question');
  while (s.phase === 'ask' && w.phase === 'play') {
    const step = q.steps[s.step];
    const t = s.truth;
    const rangeOk = parts ? parts.range : right;
    const windOk = parts ? parts.wind : right;
    if (step === 'clockValue') {
      tick(g, OPTS[right ? t.clockValue : (t.clockValue + 1) % 4] as Cmd);
      continue;
    }
    if (step === 'clockHold') {
      tick(g, t.clockHold < 0 === right ? 'opt0' : 'opt1');
      continue;
    }
    if (step === 'range') type(g, String(Math.round(rangeOk ? t.range : t.range * 1.3)));
    else if (step === 'elev') typeAngle(g, right ? t.elev : t.elev + 1);
    else if (step === 'reading') typeAngle(g, right ? t.reading : t.reading + 1);
    else if (step === 'windTyped') {
      typeAngle(g, Math.abs(t.wind) + (right ? 0 : 1));
      tick(g, t.wind < 0 === right ? 'left' : 'right');
    } else {
      if (s.zoom === 2) tick(g, 'zoom');
      const limit = SCOPE_VIEW.aimLimit;
      layAim(g, windOk ? t.wind : t.wind < 0 ? limit : -limit, 0);
    }
    tick(g, 'enter');
  }
  let n = 0;
  while (s.phase === 'flight' && n++ < 600) tick(g);
}

/** Runs the feedback out (skipping a wrong one as soon as it can be). */
function over(run: Run): void {
  let n = 0;
  while (run.w.shot.phase === 'feedback' && run.w.phase === 'play' && n++ < 600) {
    tick(run.g, 'next');
  }
}

/** One whole question: asked, answered, graded, over. */
function shoot(run: Run, right = true): void {
  answer(run, right);
  over(run);
}

function shootN(run: Run, n: number, right = true): void {
  for (let i = 0; i < n; i++) shoot(run, right);
}

function spec(base: string, patch: Partial<LessonSpec>): LessonSpec {
  return { ...lessonById(base), ...patch };
}

function rifleOf(loadId: string): Rifle {
  const l = LOADS.find((x) => x.id === loadId);
  if (!l) throw new Error(`no load ${loadId}`);
  return { ...DEFAULT_RIFLE, mv: l.mv, bc: l.bc, weight: l.weight, drag: l.drag };
}

const id = (key: string): number => {
  const item = itemByKey(key);
  if (!item) throw new Error(`no item ${key}`);
  return item.id;
};

describe('the director: starting', () => {
  it('does nothing until startRun is called', () => {
    const run = setup({}, null);
    wait(run.g, 3);
    expect(run.w.shot.phase).toBe('idle');
    expect(run.log).toHaveLength(0);
    // The stub's rule is gone: a press is not a shot.
    for (let i = 0; i < 5; i++) tick(run.g, 'next');
    expect(run.w.lesson.shots).toBe(0);
    expect(summarize(run.w, false)).toMatchObject({ shots: 0, stages: 0, bestStage: 0 });
  });

  it('opens with runStarted, the wind bed, progress and Mirage, then waits for him', () => {
    const run = setup({ lessonId: 'u1-open' });
    expect(types(run)).toEqual(['runStarted', 'songRequested', 'lessonProgress', 'mirageSays']);
    expect(of(run, 'runStarted')[0]).toEqual({ time: 0 });
    expect(of(run, 'songRequested')[0]).toEqual({ id: 'range' });
    expect(of(run, 'lessonProgress')[0]).toEqual({ counted: 0, target: 12 });
    expect(of(run, 'mirageSays')[0]).toEqual({ mood: 'open' });
    wait(run.g, READ_PAUSE - 2 * DT);
    expect(run.w.shot.phase).toBe('idle');
    wait(run.g, 3 * DT);
    expect(run.w.shot.phase).toBe('ask');
    expect(of(run, 'questionAsked')).toHaveLength(1);
    expect(run.w.run.time).toBeGreaterThan(READ_PAUSE);
  });

  it('counts the shots ?t= gives it, and always leaves one to fire', () => {
    const run = setup({ lessonId: 'u1-test' }, 6);
    expect(run.w.lesson.shots).toBe(6);
    expect(run.w.lesson.hits).toBe(6);
    expect(of(run, 'runStarted')[0]).toEqual({ time: 6 });
    expect(of(run, 'lessonProgress')[0]).toEqual({ counted: 6, target: 15 });
    expect(setup({ lessonId: 'u1-open' }, 99).w.lesson.shots).toBe(11);
    expect(setup({ lessonId: 'match' }, 20).w.lesson.shots).toBe(20);
  });

  it('asks what the unit asks, on items from its pool', () => {
    for (const u of UNITS.slice(0, 9)) {
      const run = setup({ lessonId: `u${u.n}-open` });
      untilAsk(run);
      const q = run.w.shot.q;
      expect(q?.kind).toBe(u.ask);
      for (const item of q?.items ?? []) expect(u.items).toContain(item);
    }
  });
});

describe('the director: grading', () => {
  it('card open: 2 XP, no credit, the item is only seen', () => {
    const run = setup({ lessonId: 'u1-open' });
    shoot(run);
    const g = of(run, 'itemGraded')[0];
    expect(g).toMatchObject({ right: true, credit: false, from: 0, to: 1 });
    expect(run.w.memory.strength[g?.item ?? -1]).toBe(1);
    expect(run.w.memory.due[g?.item ?? -1]).toBe(0);
    expect(of(run, 'scoreChanged')[0]).toEqual({ score: 2, delta: 2, x: XP_X, y: XP_Y });
    expect(run.w.lesson).toMatchObject({ shots: 1, hits: 1, streak: 1, promoted: 1 });
    expect(of(run, 'lessonProgress').at(-1)).toEqual({ counted: 1, target: 12 });
  });

  it('peek, card left shut: 5 XP and credit', () => {
    const run = setup({ lessonId: 'u1-peek', today: 10 });
    shoot(run);
    const g = of(run, 'itemGraded')[0];
    expect(g).toMatchObject({ right: true, credit: true, from: 0, to: 1 });
    expect(run.w.run.score).toBe(XP.hit.peek);
    expect(of(run, 'cardToggled')).toHaveLength(0);
    // A second credit answer on the same item would move it on; here it is due at once.
    expect(run.w.memory.due[g?.item ?? -1]).toBe(10 + (SRS.intervalDays[1] as number));
  });

  it('peek, card opened: 1 XP, no credit, and the card shuts when the question is over', () => {
    const run = setup({ lessonId: 'u1-peek' });
    // CARD does nothing before a question is waiting.
    tick(run.g, 'card');
    expect(run.w.lesson.cardOpen).toBe(false);
    untilAsk(run);
    tick(run.g, 'card');
    expect(run.w.lesson).toMatchObject({ cardOpen: true, peeked: true });
    expect(of(run, 'cardToggled')).toEqual([{ open: true, peek: true }]);
    expect(sfx(run)).toContain('card_open');
    expect(moods(run)).toEqual(['open', 'peek']);
    // A second press does not shut it or count twice.
    tick(run.g, 'card');
    expect(of(run, 'cardToggled')).toHaveLength(1);

    answer(run);
    expect(of(run, 'itemGraded')[0]).toMatchObject({ right: true, credit: false, to: 1 });
    expect(run.w.run.score).toBe(XP.peeked);
    expect(run.w.lesson.cardOpen).toBe(true);
    over(run);
    expect(run.w.lesson).toMatchObject({ cardOpen: false, peeked: false });
    expect(of(run, 'cardToggled')).toEqual([
      { open: true, peek: true },
      { open: false, peek: false },
    ]);
    expect(sfx(run)).toContain('card_shut');

    // The next question, not peeked, earns in full; a second peek gets no second remark.
    shoot(run);
    expect(run.w.run.score).toBe(XP.peeked + XP.hit.peek);
    untilAsk(run);
    tick(run.g, 'card');
    expect(moods(run).filter((m) => m === 'peek')).toHaveLength(1);
  });

  it('CARD is ignored outside a peek string', () => {
    for (const lessonId of ['u1-open', 'u1-test', 'match']) {
      const run = setup({ lessonId });
      const open = run.w.lesson.cardOpen;
      untilAsk(run);
      tick(run.g, 'card');
      expect(run.w.lesson.cardOpen).toBe(open);
      expect(run.w.lesson.peeked).toBe(false);
      expect(of(run, 'cardToggled')).toHaveLength(0);
    }
  });

  it('Qualification: 10 XP and credit', () => {
    const run = setup({ lessonId: 'u1-test' });
    shoot(run);
    expect(of(run, 'itemGraded')[0]).toMatchObject({ right: true, credit: true });
    expect(run.w.run.score).toBe(XP.hit.test);
  });

  it('a miss: memory, the streak, the miss list and a correction', () => {
    const run = setup({ lessonId: 'u1-open' });
    shootN(run, 2);
    const mark = run.log.length;
    answer(run, false);
    const g = of(run, 'itemGraded').at(-1);
    expect(g).toMatchObject({ right: false, credit: false, to: 1 });
    expect(run.w.memory.wrong[g?.item ?? -1]).toBe(1);
    expect(run.w.lesson).toMatchObject({ shots: 3, hits: 2, streak: 0, bestStreak: 2 });
    expect(run.w.run.score).toBe(2 * XP.hit.open);
    expect(run.w.lesson.misses).toHaveLength(1);
    const miss = run.w.lesson.misses[0];
    expect(miss).toMatchObject({ item: g?.item, cause: 'elev' });
    expect(miss?.said).not.toBe('');
    expect(miss?.truth).not.toBe(miss?.said);
    // The director's part comes before anyone else hears the grade; no miss pips here.
    expect(types(run, mark).slice(1)).toEqual(['itemGraded', 'mirageSays', 'questionGraded']);
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'correct' });
    expect(of(run, 'lifeLost')).toHaveLength(0);
  });

  it('keeps each missed item once, and no more than the list holds', () => {
    const run = setup({ spec: spec('u1-open', { target: 40 }) });
    shootN(run, 30, false);
    const items = run.w.lesson.misses.map((m) => m.item);
    expect(new Set(items).size).toBe(items.length);
    // Unit 1 has six items.
    expect(items.length).toBe(6);
    expect(items.length).toBeLessThanOrEqual(MISSES_KEPT);
  });

  it('a missed item comes back 3 to 6 shots later', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const run = setup({ seed, lessonId: 'u2-test', god: true });
      answer(run, false);
      const missed = run.w.shot.q?.items[0];
      over(run);
      shootN(run, SRS.requeueMax);
      const asked = of(run, 'questionAsked').map((e) => e.items[0]);
      const back = asked.slice(SRS.requeueMin, SRS.requeueMax + 1);
      expect(back, seed).toContain(missed);
    }
  });

  it('praises about one right answer in four, from the world rng', () => {
    const run = setup({ spec: spec('u1-open', { target: 200 }) });
    shootN(run, 199);
    const praise = moods(run).filter((m) => m === 'praise').length;
    expect(praise).toBeGreaterThan(199 * PRAISE_CHANCE * 0.6);
    expect(praise).toBeLessThan(199 * PRAISE_CHANCE * 1.5);
  });

  it('from unit 2 on, mixes in earlier units when they are due', () => {
    const unit1 = UNITS[0]?.items ?? [];
    const memory = createMemory();
    for (const item of unit1) {
      memory.seen[item] = 1;
      memory.strength[item] = 2;
      memory.due[item] = 3;
    }
    let mixed = 0;
    for (const seed of ['a', 'b', 'c']) {
      const run = setup({ seed, lessonId: 'u2-open', memory, today: 5 });
      shootN(run, 11);
      mixed += of(run, 'questionAsked').filter((e) => unit1.includes(e.items[0] as number)).length;
      // A review shot is graded to memory like any other.
      for (const g of of(run, 'itemGraded')) expect(run.w.memory.seen[g.item]).toBeGreaterThan(0);
    }
    expect(mixed).toBeGreaterThan(0);
    expect(mixed).toBeLessThan(33 * SRS.reviewChance * 2.5);

    // Nothing due (a new player, or not due yet): unit 2 only.
    for (const m of [createMemory(), memory]) {
      const run = setup({ lessonId: 'u2-open', memory: m, today: m === memory ? 2 : 5 });
      shootN(run, 11);
      for (const e of of(run, 'questionAsked')) expect(unit1).not.toContain(e.items[0]);
    }
  });
});

describe('the director: the Qualification', () => {
  it('three misses: a correction, a count, then the cease-fire', () => {
    const run = setup({ lessonId: 'u1-test' });
    expect(run.w.run.lives).toBe(3);

    let mark = run.log.length;
    answer(run, false);
    expect(run.w.run.lives).toBe(2);
    expect(types(run, mark).slice(1)).toEqual([
      'itemGraded',
      'lifeLost',
      'mirageSays',
      'questionGraded',
    ]);
    expect(of(run, 'lifeLost').at(-1)).toEqual({ livesLeft: 2 });
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'correct' });
    expect(sfx(run).filter((s) => s === 'strike')).toHaveLength(1);
    expect(silentHelpLeft(run.w)).toBe(0);
    mark = run.log.length;
    over(run);
    expect(types(run, mark)).toEqual(['lessonProgress', 'questionOver']);

    answer(run, false);
    expect(run.w.run.lives).toBe(1);
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'correct' });
    expect(silentHelpLeft(run.w)).toBe(SRS.helpHands);
    mark = run.log.length;
    over(run);
    // The count waits for the correction to be read.
    expect(types(run, mark)).toEqual(['lessonProgress', 'mirageSays', 'questionOver']);
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'strike', n: 2 });
    // And is itself given time before the next question covers it.
    wait(run.g, TIMING.askGap + READ_PAUSE - 3 * DT);
    expect(run.w.shot.phase).toBe('idle');

    mark = run.log.length;
    answer(run, false);
    expect(run.w.run.lives).toBe(0);
    expect(run.w.phase).toBe('over');
    expect(run.w.lesson.ceasedFire).toBe(true);
    expect(types(run, mark).slice(1)).toEqual([
      'itemGraded',
      'lifeLost',
      'ceaseFire',
      'mirageSays',
      'runOver',
      'questionGraded',
    ]);
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'cease' });
    expect(of(run, 'runOver')).toEqual([{ victory: false }]);
    expect(summarize(run.w, false)).toMatchObject({
      completed: false,
      ceasedFire: true,
      shots: 3,
      hits: 0,
      xp: 0,
    });

    // Over is over: the world stands still.
    const n = run.log.length;
    for (let i = 0; i < 200; i++) tick(run.g, 'next');
    expect(run.log.length).toBe(n);
    cashOut(run.w);
    expect(of(run, 'runOver')).toHaveLength(1);
  });

  it('silent help lasts the next four shots', () => {
    const run = setup({ lessonId: 'u1-test' });
    shootN(run, 2, false);
    expect(silentHelpLeft(run.w)).toBe(SRS.helpHands);
    for (let left = SRS.helpHands - 1; left >= 0; left--) {
      untilAsk(run);
      expect(silentHelpLeft(run.w)).toBe(left);
      shoot(run);
    }
    shoot(run);
    expect(silentHelpLeft(run.w)).toBe(0);
    expect(run.w.phase).toBe('play');
  });

  it('god: misses are graded and corrected but never counted', () => {
    const run = setup({ lessonId: 'u1-test', god: true });
    shootN(run, 5, false);
    expect(run.w.run.lives).toBe(3);
    expect(run.w.phase).toBe('play');
    expect(of(run, 'lifeLost')).toHaveLength(0);
    expect(run.w.lesson).toMatchObject({ shots: 5, hits: 0 });
    expect(moods(run).filter((m) => m === 'correct')).toHaveLength(5);
    expect(silentHelpLeft(run.w)).toBe(0);
  });

  it('passing: every bonus, the pass sound and Mirage, then runOver', () => {
    const run = setup({ lessonId: 'u1-test' });
    shootN(run, 14);
    answer(run);
    const before = run.w.run.score;
    expect(before).toBe(15 * XP.hit.test);
    const mark = run.log.length;
    over(run);
    const bonus = XP.lessonDone + XP.testPassed + XP.flawless;
    expect(types(run, mark)).toEqual([
      'lessonProgress',
      'scoreChanged',
      'mirageSays',
      'runOver',
      'questionOver',
    ]);
    expect(of(run, 'scoreChanged').at(-1)).toMatchObject({ delta: bonus, score: before + bonus });
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'pass' });
    expect(sfx(run)).toContain('pass');
    expect(of(run, 'runOver')).toEqual([{ victory: true }]);
    expect(run.w.phase).toBe('over');
    expect(summarize(run.w, true)).toEqual({
      lessonId: 'u1-test',
      completed: true,
      ceasedFire: false,
      shots: 15,
      hits: 15,
      xp: before + bonus,
      promoted: run.w.lesson.promoted,
      bestStreak: 15,
      coldBore: null,
      stages: 0,
      bestStage: 0,
      bonuses: {
        done: XP.lessonDone,
        passed: XP.testPassed,
        flawless: XP.flawless,
        coldBore: 0,
        cleanStages: 0,
      },
    });
    // Six items, each up to 2 on its first day.
    expect(run.w.lesson.promoted).toBe(12);
  });

  it('passing with misses: no flawless bonus', () => {
    const run = setup({ lessonId: 'u1-test' });
    shoot(run, false);
    shootN(run, 14);
    expect(run.w.phase).toBe('over');
    expect(run.w.run.score).toBe(14 * XP.hit.test + XP.lessonDone + XP.testPassed);
    expect(of(run, 'runOver')).toEqual([{ victory: true }]);
  });
});

describe('the director: finishing', () => {
  it('a card-open string: done and flawless, no pass', () => {
    const run = setup({ lessonId: 'u3-open' });
    shootN(run, 12);
    expect(run.w.phase).toBe('over');
    expect(run.w.run.score).toBe(12 * XP.hit.open + XP.lessonDone + XP.flawless);
    expect(moods(run)).not.toContain('pass');
    expect(sfx(run)).not.toContain('pass');
    expect(of(run, 'lessonProgress').at(-1)).toEqual({ counted: 12, target: 12 });
  });

  it('a string shorter than twelve shots is never flawless', () => {
    const run = setup({ spec: spec('u1-open', { target: 5 }) });
    shootN(run, 5);
    expect(run.w.run.score).toBe(5 * XP.hit.open + XP.lessonDone);
  });
});

describe('the director: the whole shot', () => {
  it('pairs a milling item with a call item', () => {
    const run = setup({ lessonId: 'u9-open' });
    for (let i = 0; i < 6; i++) {
      untilAsk(run);
      const q = run.w.shot.q;
      expect(q?.kind).toBe('whole');
      expect(ITEMS[q?.items[0] ?? -1]?.kind).toBe('mill');
      expect(ITEMS[q?.items[1] ?? -1]?.kind).toBe('call');
      shoot(run);
    }
  });

  it('grades its two items apart', () => {
    const run = setup({ lessonId: 'u9-test', god: true });
    // Never the fallback plate for this test: draw until a real pairing comes up.
    untilAsk(run);
    while (run.w.shot.q?.range === FAIR_FALLBACK.range) shoot(run);
    const q = run.w.shot.q;
    const from = of(run, 'itemGraded').length;
    answer(run, true, { range: true, wind: false });
    const grades = of(run, 'itemGraded').slice(from);
    expect(grades).toHaveLength(2);
    expect(grades[0]).toMatchObject({ item: q?.items[0], right: true, credit: true });
    expect(grades[1]).toMatchObject({ item: q?.items[1], right: false, credit: false });
    expect(run.w.shot.grade?.right).toBe(false);
    // The miss is filed under the half that was wrong.
    expect(run.w.lesson.misses.at(-1)).toMatchObject({ item: q?.items[1] });
    expect(run.w.memory.wrong[q?.items[1] ?? -1]).toBe(1);
    expect(run.w.memory.wrong[q?.items[0] ?? -1]).toBe(0);
    over(run);

    untilAsk(run);
    while (run.w.shot.q?.range === FAIR_FALLBACK.range) shoot(run);
    const q2 = run.w.shot.q;
    answer(run, true, { range: false, wind: true });
    const last = of(run, 'itemGraded').slice(-2);
    expect(last[0]).toMatchObject({ item: q2?.items[0], right: false });
    expect(last[1]).toMatchObject({ item: q2?.items[1], right: true });
    expect(run.w.lesson.misses.at(-1)).toMatchObject({ item: q2?.items[0], cause: 'range' });
  });

  it('a shot that fell back to the fair plate grades only its call item', () => {
    // The small IPSC in its farthest band is never a fair whole shot for this load.
    const mill = id('mill:ipsc66:3');
    const call = id('call:0:0:full');
    const run = setup({
      spec: spec('u9-test', { items: [mill, call] }),
      rifle: rifleOf('308-175'),
      god: true,
    });
    untilAsk(run);
    expect(run.w.shot.q).toMatchObject({ plate: FAIR_FALLBACK.plate, range: FAIR_FALLBACK.range });
    expect(run.w.shot.q?.items).toEqual([mill, call]);
    shoot(run);
    shoot(run, false);
    const grades = of(run, 'itemGraded');
    expect(grades.map((g) => g.item)).toEqual([call, call]);
    expect(run.w.memory.seen[mill]).toBe(0);
    expect(run.w.memory.strength[mill]).toBe(0);
    // Still two shots, one hit.
    expect(run.w.lesson).toMatchObject({ shots: 2, hits: 1 });
  });
});

describe('the director: skipping a line', () => {
  it('next ends the wait for a line Mirage is saying, and the question comes', () => {
    const run = setup({ lessonId: 'u1-test' });
    run.g.step(DT);
    expect(run.w.shot.phase).toBe('idle');
    run.w.input.cmd = 'next';
    run.g.step(DT);
    run.g.step(DT);
    expect(run.w.shot.phase).toBe('ask');
    expect(run.w.run.time).toBeLessThan(READ_PAUSE);
  });
});

describe('the director: Cold Bore', () => {
  const plan = [id('elev:300'), id('clock:4'), id('mill:ipsc:1')];

  it('asks each planned item as its own kind and ends when each has been right once', () => {
    const run = setup({ spec: spec('coldbore', { items: plan, target: 6 }) });
    expect(run.w.lesson.coldBore).toBeNull();
    answer(run);
    expect(run.w.lesson.coldBore).toBe(true);
    const mark = run.log.length;
    over(run);
    // The cold shot gets its own line, not a passing "adequate".
    expect(types(run, mark)).toEqual(['lessonProgress', 'mirageSays', 'questionOver']);
    expect(moods(run)).toEqual(['open', 'coldHit']);
    shootN(run, 2);
    expect(run.w.phase).toBe('over');
    expect(run.w.lesson.shots).toBe(3);
    expect(
      of(run, 'questionAsked')
        .map((e) => e.items[0])
        .sort(),
    ).toEqual([...plan].sort());
    expect(
      of(run, 'questionAsked')
        .map((e) => e.kind)
        .sort(),
    ).toEqual(['clock', 'dope', 'mill']);
    expect(run.w.run.score).toBe(3 * XP.hit.review + XP.lessonDone + XP.coldBore);
    expect(summarize(run.w, true)).toMatchObject({ completed: true, coldBore: true, shots: 3 });
    expect(of(run, 'runOver')).toEqual([{ victory: true }]);
  });

  it('a cold miss is on record, and the missed item has to be got right', () => {
    const run = setup({ spec: spec('coldbore', { items: plan, target: 6 }) });
    answer(run, false);
    const missed = run.w.shot.q?.items[0];
    expect(run.w.lesson.coldBore).toBe(false);
    over(run);
    expect(moods(run)).toEqual(['open', 'correct', 'coldMiss']);
    shootN(run, 3);
    expect(run.w.phase).toBe('over');
    expect(run.w.lesson).toMatchObject({ shots: 4, hits: 3, coldBore: false });
    expect(of(run, 'questionAsked').filter((e) => e.items[0] === missed)).toHaveLength(2);
    // No cold-bore bonus, and nothing later changes the record.
    expect(run.w.run.score).toBe(3 * XP.hit.review + XP.lessonDone);
  });

  it('stops at the cap of 20 shots however it is going', () => {
    const run = setup({ spec: spec('coldbore', { items: plan, target: 3 }) });
    shootN(run, 6, false);
    // Past the item count: every missed item keeps coming round.
    expect(run.w.phase).toBe('play');
    expect(run.w.lesson.cleared).toBe(0);
    shootN(run, LESSON_TARGETS.reviewMax - 6, false);
    expect(run.w.phase).toBe('over');
    expect(run.w.lesson).toMatchObject({
      shots: LESSON_TARGETS.reviewMax,
      hits: 0,
      coldBore: false,
      cleared: 0,
    });
    expect(of(run, 'runOver')).toEqual([{ victory: true }]);
  });

  it('counts the items cleared for the HUD', () => {
    const run = setup({ spec: spec('coldbore', { items: plan, target: 3 }) });
    shootN(run, 1, false);
    expect(run.w.lesson.cleared).toBe(0);
    shootN(run, 2);
    expect(run.w.lesson.cleared).toBe(2);
  });

  it("the table's own spec is cut to a plan's length", () => {
    const run = setup({ lessonId: 'coldbore' });
    shootN(run, LESSON_TARGETS.reviewMax);
    expect(run.w.phase).toBe('over');
    expect(new Set(of(run, 'questionAsked').map((e) => e.items[0])).size).toBe(
      LESSON_TARGETS.reviewMax,
    );
  });
});

describe('the director: the Match', () => {
  it('opens, then calls stage 1, then asks', () => {
    const run = setup({ lessonId: 'match' });
    expect(run.w.lesson.stage).toEqual({ n: 1, shots: 0, hits: 0, timeLeft: STAGE.par });
    expect(of(run, 'songRequested')[0]).toEqual({ id: 'match' });
    expect(of(run, 'lessonProgress')[0]).toEqual({ counted: 0, target: 0 });
    untilAsk(run);
    expect(types(run)).toEqual([
      'runStarted',
      'songRequested',
      'lessonProgress',
      'mirageSays',
      'mirageSays',
      'questionAsked',
    ]);
    expect(of(run, 'mirageSays')).toEqual([{ mood: 'open' }, { mood: 'stage', n: 1 }]);
    expect(run.w.shot.q?.kind).toBe('whole');
    // Each line had its time.
    expect(run.w.run.time).toBeGreaterThan(2 * READ_PAUSE);
  });

  it('the par clock runs only while a question waits for an answer', () => {
    const run = setup({ lessonId: 'match' });
    untilAsk(run);
    expect(run.w.lesson.stage.timeLeft).toBe(STAGE.par);
    wait(run.g, 2);
    expect(run.w.lesson.stage.timeLeft).toBeCloseTo(STAGE.par - 2, 5);
    answer(run);
    const left = run.w.lesson.stage.timeLeft;
    expect(run.w.shot.phase).toBe('feedback');
    over(run);
    wait(run.g, TIMING.askGap - 2 * DT);
    expect(run.w.shot.phase).toBe('idle');
    // The tick the answer was sent on had already run the clock.
    expect(run.w.lesson.stage.timeLeft).toBeCloseTo(left, 5);
    expect(run.w.lesson.stage).toMatchObject({ n: 1, shots: 1, hits: 1 });
  });

  it('a clean stage: stageOver, the bonus, the score read out, then the next stage', () => {
    const run = setup({ lessonId: 'match' });
    shootN(run, STAGE.shots - 1);
    answer(run);
    const mark = run.log.length;
    over(run);
    expect(types(run, mark)).toEqual([
      'lessonProgress',
      'stageOver',
      'scoreChanged',
      'questionOver',
    ]);
    expect(of(run, 'stageOver')).toEqual([{ n: 1, hits: 8, shots: 8, clean: true }]);
    expect(run.w.run.score).toBe(STAGE.shots * XP.hit.match + XP.cleanStage);
    expect(of(run, 'toast').at(-1)).toEqual({ text: 'STAGE 1: 8 OF 8' });
    expect(summarize(run.w, false)).toMatchObject({ stages: 1, bestStage: 8 });
    // The finished stage stays on show through the pause.
    wait(run.g, STAGE_PAUSE - 3 * DT);
    expect(run.w.lesson.stage).toMatchObject({ n: 1, shots: 8 });
    expect(run.w.shot.phase).toBe('idle');
    wait(run.g, 4 * DT);
    expect(run.w.lesson.stage).toEqual({ n: 2, shots: 0, hits: 0, timeLeft: STAGE.par });
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'stage', n: 2 });
    expect(run.w.shot.phase).toBe('idle');
    untilAsk(run);
    expect(run.w.phase).toBe('play');
    expect(run.w.lesson.shots).toBe(8);
  });

  it('the clock runs out: the question is dropped and the rest of the stage are misses', () => {
    const run = setup({ lessonId: 'match' });
    shootN(run, 3);
    untilAsk(run);
    const left = run.w.lesson.stage.timeLeft;
    wait(run.g, left - 0.5);
    expect(run.w.shot.phase).toBe('ask');
    wait(run.g, 0.6);
    expect(run.w.shot.phase).toBe('feedback');
    expect(run.w.shot.grade).toMatchObject({ right: false, cause: 'time', flown: false });
    expect(run.w.lesson.stage).toMatchObject({ n: 1, shots: 8, hits: 3, timeLeft: 0 });
    expect(run.w.lesson).toMatchObject({ shots: 8, hits: 3, streak: 0, bestStreak: 3 });
    expect(run.w.lesson.misses.at(-1)).toMatchObject({ cause: 'time', said: '', truth: '' });
    expect(of(run, 'mirageSays').at(-1)).toEqual({ mood: 'correct' });
    // Both items of the dropped shot are wrong in memory; nothing is requeued in the Match.
    expect(
      of(run, 'itemGraded')
        .slice(-2)
        .map((g) => g.right),
    ).toEqual([false, false]);
    over(run);
    expect(of(run, 'stageOver')).toEqual([{ n: 1, hits: 3, shots: 8, clean: false }]);
    expect(run.w.run.score).toBe(3 * XP.hit.match);
    expect(summarize(run.w, false)).toMatchObject({ stages: 1, bestStage: 3, shots: 8, hits: 3 });
    untilAsk(run);
    expect(run.w.lesson.stage).toMatchObject({ n: 2, shots: 0, hits: 0 });
    expect(run.w.lesson.stage.timeLeft).toBe(STAGE.par);
  });

  it('never ends by itself; END MATCH finishes it', () => {
    const run = setup({ lessonId: 'match' });
    shootN(run, 13);
    expect(run.w.phase).toBe('play');
    const before = run.w.run.score;
    cashOut(run.w);
    expect(run.w.phase).toBe('over');
    expect(of(run, 'runOver')).toEqual([{ victory: true }]);
    expect(run.w.run.score).toBe(before + XP.lessonDone + XP.flawless);
    expect(summarize(run.w, true)).toMatchObject({
      lessonId: 'match',
      completed: true,
      shots: 13,
      hits: 13,
      stages: 1,
      bestStage: 8,
      bestStreak: 13,
      coldBore: null,
    });
    cashOut(run.w);
    expect(of(run, 'runOver')).toHaveLength(1);
  });

  it('END MATCH before a shot earns nothing', () => {
    const run = setup({ lessonId: 'match' });
    cashOut(run.w);
    expect(run.w.phase).toBe('over');
    expect(run.w.run.score).toBe(0);
    expect(of(run, 'runOver')).toEqual([{ victory: true }]);
  });

  it('cashOut does nothing before the string has started', () => {
    const run = setup({ lessonId: 'match' }, null);
    cashOut(run.w);
    expect(run.w.phase).toBe('play');
    expect(run.log).toHaveLength(0);
  });
});

describe('the director: determinism', () => {
  function play(seed: string): string {
    const run = setup({ seed, lessonId: 'u8-test' });
    for (let i = 0; i < 15 && run.w.phase === 'play'; i++) shoot(run, i % 5 !== 2);
    return JSON.stringify(run.log) + JSON.stringify(run.w.memory) + run.w.tick;
  }

  it('the same seed gives the same string, another seed another', () => {
    expect(play('x')).toBe(play('x'));
    expect(play('x')).not.toBe(play('y'));
  });

  it('two worlds do not share a director', () => {
    const a = setup({ lessonId: 'u1-test' });
    const b = setup({ lessonId: 'u1-test' });
    shootN(a, 2, false);
    expect(silentHelpLeft(a.w)).toBe(SRS.helpHands);
    expect(silentHelpLeft(b.w)).toBe(0);
    expect(b.w.lesson.shots).toBe(0);
  });
});
