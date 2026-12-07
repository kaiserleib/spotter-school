import { describe, expect, it } from 'vitest';
import {
  HUNT,
  HUNT_LESSON_IDS,
  HUNT_UNIT,
  LESSON_TARGETS,
  LESSONS,
  MATCH_ID,
  REVIEW_ID,
  STAGE,
  STRIKES,
  UNITS,
} from '../../src/content/course';
import { ITEMS, itemsOf } from '../../src/content/items';
import { LOADS, rifleFromLoad } from '../../src/content/loads';
import { SRS } from '../../src/content/srs';
import { XP } from '../../src/content/xp';
import { cashOut, silentHelpLeft, summarize } from '../../src/game/lesson';
import { vitalMils } from '../../src/game/shot';
import { coldBoreSpec } from '../../src/game/srs';
import {
  applyLesson,
  coldBoreExtrasOf,
  convertRifle,
  createDefaultSave,
  lessonFinished,
  lessonUnlocked,
} from '../../src/meta';
import type { AngleUnit, FocalPlane, LessonSpec, Rifle, UnitSystem } from '../../src/sim/types';
import { createMemory } from '../../src/sim/world';
import { debugSave } from '../../src/ui/debugSaves';
import { dopeBot, learnerBot, SKILLS, wrongBot, type Bot } from './bots';
import { runSim, type SimOptions, type SimRun } from './harness';

// The Hunt, played headless: its three strings by a bot that ranges and holds right, for
// every example load set up every way a profile can be; the bot that is always wrong; and
// the rules the director keeps for it (credit, strikes, silent help, where its items go).

const HUNT_ITEMS = itemsOf('hunt');
const UNITS_OF_ANGLE: readonly AngleUnit[] = ['mil', 'moa'];
const PLANES: readonly FocalPlane[] = ['ffp', 'sfp'];
const SYSTEMS: readonly UnitSystem[] = ['imperial', 'metric'];
const ZEROS = [100, 200] as const;
const DAY = 700;

function rifleOf(
  load: number,
  unit: AngleUnit,
  plane: FocalPlane,
  system: UnitSystem,
  zero: number,
): Rifle {
  const r = rifleFromLoad(LOADS[load]!);
  r.zero = zero;
  r.scope = { unit, plane, pattern: unit === 'mil' ? 'miltree' : 'moatree' };
  return convertRifle(r, system);
}

const play = (
  seed: string,
  lessonId: string,
  opts: SimOptions = {},
  bot: Bot = dopeBot(),
): SimRun => runSim(seed, bot, 3000, { lessonId, ...opts });

interface Asked {
  kind: string;
  items: number[];
}
const askedOf = (run: SimRun): Asked[] =>
  run.events.filter((e) => e.type === 'questionAsked').map((e) => JSON.parse(e.data) as Asked);

describe('the Hunt, played by someone who ranges and holds right', () => {
  for (let load = 0; load < LOADS.length; load++) {
    for (const unit of UNITS_OF_ANGLE) {
      for (const plane of PLANES) {
        const name = `${LOADS[load]!.name}, ${unit}, ${plane}`;
        it(`${name}: all three strings, yards and metres, zeroed at 100 and at 200, no misses`, () => {
          for (const system of SYSTEMS) {
            for (const zero of ZEROS) {
              const rifle = rifleOf(load, unit, plane, system, zero);
              for (const id of HUNT_LESSON_IDS) {
                const label = `${name} ${system} zero ${zero} ${id}`;
                const spec = LESSONS[id] as LessonSpec;
                const run = play(`hunt:${id}`, id, { rifle });
                expect(run.result.outcome, label).toBe('victory');
                expect(run.stats.shots, label).toBe(spec.target);
                expect(run.stats.hits, label).toBe(spec.target);
                expect(run.stats.livesLost, label).toBe(0);
                const asked = askedOf(run);
                expect(asked, label).toHaveLength(spec.target);
                // Nothing but hunt shots, each for one hunt item.
                for (const a of asked) {
                  expect(a.kind, label).toBe('hunt');
                  expect(a.items, label).toHaveLength(1);
                  expect(HUNT_ITEMS, label).toContain(a.items[0]);
                }
                for (const e of run.events.filter((x) => x.type === 'shotLanded')) {
                  const hit = JSON.parse(e.data) as { hit: boolean; x: number; y: number };
                  expect(hit.hit, label).toBe(true);
                  // The bot lays the hold to within its own tolerance of the vital centre.
                  expect(Math.hypot(hit.x, hit.y), label).toBeLessThan(0.05);
                }
              }
            }
          }
        });
      }
    }
  }

  it('every hunt item is asked over the three strings', () => {
    const seen = new Set<number>();
    for (const id of HUNT_LESSON_IDS)
      for (const a of askedOf(play('cover', id))) seen.add(a.items[0]!);
    expect([...seen].sort((a, b) => a - b)).toEqual(HUNT_ITEMS);
  });

  it('is deterministic: the same seed gives the same run, another seed another', () => {
    for (const id of HUNT_LESSON_IDS) {
      const a = play('same', id);
      expect(play('same', id).hash, id).toBe(a.hash);
      expect(play('other', id).hash, id).not.toBe(a.hash);
      const l = play('same', id, {}, learnerBot(SKILLS.typical));
      expect(play('same', id, {}, learnerBot(SKILLS.typical)).hash, id).toBe(l.hash);
    }
  });

  it('on the turrets, and with the keys beside them, a hunt string plays the same', () => {
    const pad = play('input', 'hunt-test');
    // Nothing in a hunt shot is an angle to dial: the run is the pad's, event for event.
    expect(play('input', 'hunt-test', { turrets: true }).hash).toBe(pad.hash);
    expect(play('input', 'hunt-test', { both: true }).hash).toBe(pad.hash);
  });

  it('the scope starts at high power for a small chest, and the bot comes down when the hold needs it', () => {
    let high = 0;
    for (const id of HUNT_LESSON_IDS) {
      let last = -1;
      const run = play('zoom', id, {
        onTick: (w) => {
          const s = w.shot;
          if (s.phase !== 'ask' || s.count === last) return;
          last = s.count;
          if (s.q?.zoom === 2) high++;
        },
      });
      expect(run.stats.hits).toBe(run.stats.shots);
    }
    expect(high).toBeGreaterThan(0);
  });
});

describe('the Hunt, played wrong', () => {
  it('the wrong bot ends hunt-test in a cease-fire on its third miss, and finishes the others with none right', () => {
    for (const load of [0, 3]) {
      const rifle = rifleOf(load, load === 0 ? 'mil' : 'moa', 'ffp', 'imperial', 100);
      const test = play('wrong', 'hunt-test', { rifle }, wrongBot());
      expect(test.result.outcome).toBe('death');
      expect(test.world.lesson.ceasedFire).toBe(true);
      expect(test.stats.shots).toBe(STRIKES);
      expect(test.stats.hits).toBe(0);
      expect(test.stats.livesLost).toBe(STRIKES);
      expect(test.events.some((e) => e.type === 'ceaseFire')).toBe(true);
      for (const id of ['hunt-open', 'hunt-peek']) {
        const run = play('wrong', id, { rifle }, wrongBot());
        expect(run.result.outcome, id).toBe('victory');
        expect(run.stats.hits, id).toBe(0);
        expect(run.stats.shots, id).toBe(LESSONS[id]!.target);
      }
    }
  });

  it('a wrong shot is a miss by more than the vital zone, with a cause Mirage can name', () => {
    const causes = new Set<string>();
    let last = -1;
    let graded = 0;
    const run = play(
      'causes',
      'hunt-open',
      {
        onTick: (w) => {
          const s = w.shot;
          if (s.phase !== 'feedback' || s.count === last || !s.grade || !s.q) return;
          last = s.count;
          graded++;
          expect(s.grade.right).toBe(false);
          expect(Math.hypot(s.grade.impactX, s.grade.impactY)).toBeGreaterThan(vitalMils(s.q));
          causes.add(String(s.grade.cause));
        },
      },
      wrongBot(),
    );
    expect(run.stats.hits).toBe(0);
    expect(graded).toBe(run.stats.shots);
    // It says the range 30% long, holds nothing over and holds off as far to the wrong side
    // as the view goes: the range is blamed, or the side when the height alone would have done.
    expect(causes.has('range')).toBe(true);
    for (const c of causes) expect(['range', 'windSide']).toContain(c);
    expect(run.world.lesson.misses.length).toBeGreaterThan(0);
    for (const m of run.world.lesson.misses) {
      expect(ITEMS[m.item]!.kind).toBe('hunt');
      // The range it said against the true one, or the hold it laid against the one wanted.
      expect(m.said).toMatch(/^(\d+ YD|[LR]? ?\d+\.\d MIL)$/);
      expect(m.truth).toMatch(/^(\d+ YD|[LR]? ?\d+\.\d MIL)$/);
      expect(m.said).not.toBe(m.truth);
    }
  });

  it('silent help: after two misses in hunt-test the draw leans on what is known, and says nothing', () => {
    // A player who knows half the items well; the test is failed twice, then shot straight.
    const memory = createMemory();
    for (const i of HUNT_ITEMS.slice(0, 5)) {
      memory.strength[i] = SRS.maxStrength;
      memory.seen[i] = 9;
      memory.due[i] = DAY + 30;
    }
    let helped = 0;
    let most = 0;
    const wrong = wrongBot();
    const right = dopeBot();
    const bot: Bot = {
      name: 'two-wrong',
      god: false,
      start(w) {
        wrong.start(w);
        right.start(w);
        w.god = false;
      },
      decide(w) {
        (w.lesson.maxStrikes - w.run.lives < SRS.helpAfterStrikes ? wrong : right).decide(w);
      },
    };
    const run = play(
      'help',
      'hunt-test',
      {
        memory,
        today: DAY,
        onTick: (w) => {
          most = Math.max(most, silentHelpLeft(w));
          if (w.shot.phase === 'ask' && silentHelpLeft(w) > 0) helped++;
        },
      },
      bot,
    );
    expect(run.stats.livesLost).toBe(SRS.helpAfterStrikes);
    expect(run.result.outcome).toBe('victory');
    expect(most).toBe(SRS.helpHands);
    expect(helped).toBeGreaterThan(0);
    // Nothing on screen says so: no toast, and Mirage only counts the miss.
    expect(run.events.some((e) => e.type === 'toast')).toBe(false);
  });
});

describe('the rules of a hunt string', () => {
  it("card open: can't be failed, and a right answer earns no credit", () => {
    const run = play('open', 'hunt-open');
    expect(run.world.lesson.cardOpen).toBe(true);
    expect(run.world.lesson.maxStrikes).toBe(0);
    for (const e of run.events.filter((x) => x.type === 'itemGraded')) {
      const g = JSON.parse(e.data) as { right: boolean; credit: boolean; to: number };
      expect(g.right).toBe(true);
      expect(g.credit).toBe(false);
      expect(g.to).toBe(1);
    }
    expect(Math.max(...HUNT_ITEMS.map((i) => run.memory.strength[i]!))).toBe(1);
  });

  it('card shut: right answers earn credit; a peek costs the shot its credit', () => {
    const shut = play('peek', 'hunt-peek');
    expect(shut.world.lesson.cardOpen).toBe(false);
    const graded = shut.events
      .filter((x) => x.type === 'itemGraded')
      .map((e) => JSON.parse(e.data) as { credit: boolean });
    expect(graded.every((g) => g.credit)).toBe(true);

    // The same string with the card opened on every question.
    const right = dopeBot(0);
    let peeks = 0;
    const peeker: Bot = {
      name: 'peeker',
      god: false,
      start: (w) => right.start(w),
      decide(w) {
        const s = w.shot;
        if (s.phase === 'ask' && s.step === 0 && !w.lesson.peeked && s.entry === '') {
          right.decide(w);
          w.input.cmd = 'card';
          peeks++;
          return;
        }
        right.decide(w);
      },
    };
    const peeked = play('peek', 'hunt-peek', {}, peeker);
    expect(peeks).toBeGreaterThan(0);
    expect(peeked.stats.hits).toBe(peeked.stats.shots);
    const after = peeked.events
      .filter((x) => x.type === 'itemGraded')
      .map((e) => JSON.parse(e.data) as { credit: boolean });
    expect(after.every((g) => !g.credit)).toBe(true);
    expect(peeked.stats.score).toBeLessThan(shut.stats.score);
  });

  it('the Qualification: fifteen shots, three strikes, card locked', () => {
    const run = play('test', 'hunt-test', {
      onTick: (w) => {
        expect(w.lesson.cardOpen).toBe(false);
      },
    });
    expect(run.world.lesson.maxStrikes).toBe(STRIKES);
    expect(run.stats.shots).toBe(LESSON_TARGETS.test);
    const sum = summarize(run.world, true);
    expect(sum.bonuses).toMatchObject({ done: XP.lessonDone, passed: XP.testPassed });
  });

  it("XP is on the same scale as a unit's string", () => {
    for (const kind of ['open', 'peek', 'test'] as const) {
      const hunt = play('xp', `hunt-${kind}`);
      const unit = play('xp', `u1-${kind}`);
      expect(hunt.stats.shots).toBe(unit.stats.shots);
      expect(hunt.stats.hits).toBe(hunt.stats.shots);
      expect(unit.stats.hits).toBe(unit.stats.shots);
      expect(hunt.stats.score, kind).toBe(unit.stats.score);
    }
  });

  it("hunt items are never drawn into the ten units' strings or the Match, whatever is due", () => {
    // A player who has met every hunt item and has all of them due.
    const memory = createMemory();
    for (let i = 0; i < ITEMS.length; i++) {
      memory.seen[i] = 3;
      memory.strength[i] = 1;
      memory.due[i] = DAY - 5;
    }
    for (const u of UNITS) {
      for (const id of u.lessons) {
        const run = runSim(`mix:${id}`, dopeBot(), 3000, {
          lessonId: id,
          memory,
          today: DAY,
          onTick:
            id === MATCH_ID
              ? (w) => {
                  if (w.lesson.shots >= 2 * STAGE.shots && w.shot.phase === 'idle') cashOut(w);
                }
              : undefined,
        });
        for (const a of askedOf(run)) {
          expect(a.kind, id).not.toBe('hunt');
          for (const i of a.items) expect(ITEMS[i]!.kind, id).not.toBe('hunt');
        }
      }
    }
  });

  it('a hunt string mixes in nothing from the ten units', () => {
    const save = debugSave('all', DAY);
    const memory = save.memory;
    for (let i = 0; i < ITEMS.length; i++) memory.due[i] = DAY - 1;
    for (const id of HUNT_LESSON_IDS) {
      const run = play('pure', id, { memory, today: DAY });
      for (const a of askedOf(run)) expect(a.kind, id).toBe('hunt');
    }
  });
});

describe('the Hunt and the save', () => {
  const finish = (save = createDefaultSave(), id: string, day = DAY) => {
    const run = play(`save:${id}`, id, { memory: save.memory, today: day });
    return applyLesson(save, summarize(run.world, true), run.memory, day);
  };

  it('hunt-open is open from the first launch; the three unlock in order; the test awards the patch', () => {
    let save = createDefaultSave();
    expect(lessonUnlocked(save, 'hunt-open')).toBe(true);
    expect(lessonUnlocked(save, 'hunt-peek')).toBe(false);
    expect(lessonUnlocked(save, 'hunt-test')).toBe(false);

    let r = finish(save, 'hunt-open');
    expect(r.result.unlocked).toEqual(['hunt-peek']);
    expect(r.result.patch).toBeNull();
    expect(r.result.firstTimeDone).toBe(true);
    save = r.save;
    expect(lessonFinished(save, 'hunt-open')).toBe(true);
    expect(lessonUnlocked(save, 'hunt-test')).toBe(false);

    r = finish(save, 'hunt-peek');
    expect(r.result.unlocked).toEqual(['hunt-test']);
    save = r.save;

    r = finish(save, 'hunt-test');
    expect(r.result.patch).toBe(`u${HUNT_UNIT}`);
    expect(r.result.unlocked).toEqual([]);
    save = r.save;
    expect(save.progress.patches).toEqual([HUNT_UNIT]);
    expect(save.progress.lessons).toEqual([...HUNT.lessons]);
    expect(save.progress.best['hunt-test']).toBe(LESSON_TARGETS.test);

    // The ten units are where they were: nothing of the course opened, Cold Bore still shut.
    expect(lessonUnlocked(save, 'u1-open')).toBe(true);
    expect(lessonUnlocked(save, 'u1-peek')).toBe(false);
    expect(lessonUnlocked(save, 'u2-open')).toBe(false);
    expect(lessonUnlocked(save, REVIEW_ID)).toBe(false);
    expect(lessonUnlocked(save, MATCH_ID)).toBe(false);
    expect(save.match).toEqual({ stages: 0, bestStage: 0, bestStreak: 0 });
    // Passed again: no second patch.
    expect(finish(save, 'hunt-test').result.patch).toBeNull();
  });

  it('a finished hunt string extends the streak, counts in the stats and adds its XP', () => {
    const save = createDefaultSave();
    const a = finish(save, 'hunt-open', DAY);
    expect(a.result.streak).toBe(1);
    expect(a.result.streakExtended).toBe(true);
    expect(a.result.bonus).toBe(XP.firstOfDay);
    expect(a.save.stats).toEqual({
      shots: LESSON_TARGETS.open,
      hits: LESSON_TARGETS.open,
      strings: 1,
    });
    expect(a.save.progress.xp).toBe(a.result.xp);
    expect(a.result.xp).toBeGreaterThan(XP.firstOfDay + XP.lessonDone);
    const b = finish(a.save, 'hunt-peek', DAY + 1);
    expect(b.result.streak).toBe(2);
    expect(b.save.streak).toEqual({ current: 2, best: 2, lastDay: DAY + 1 });
    // The same XP a unit's first string earns on the first day.
    const u = play('save:hunt-open', 'u1-open', { today: DAY });
    const unit = applyLesson(save, summarize(u.world, true), u.memory, DAY);
    expect(a.result.xp).toBe(unit.result.xp);
  });

  it('a cease-fire in hunt-test keeps the memory and gives no patch', () => {
    let save = createDefaultSave();
    save = finish(save, 'hunt-open').save;
    save = finish(save, 'hunt-peek').save;
    const run = play('fail', 'hunt-test', { memory: save.memory, today: DAY }, wrongBot());
    const r = applyLesson(save, summarize(run.world, false), run.memory, DAY);
    expect(r.result.patch).toBeNull();
    expect(r.save.progress.patches).toEqual([]);
    expect(lessonFinished(r.save, 'hunt-test')).toBe(false);
    expect(r.save.stats.shots).toBe(save.stats.shots + STRIKES);
  });

  it('hunt items join Cold Bore only after a hunt string is finished, and then only the ones seen', () => {
    // Through unit 1, so there is a Cold Bore; no hunt string yet.
    const base = debugSave('mid', DAY);
    expect(coldBoreExtrasOf(base)).toEqual([]);
    const passed = base.progress.patches;
    const before = coldBoreSpec(base.memory, passed, DAY, coldBoreExtrasOf(base));
    expect(before).toEqual(coldBoreSpec(base.memory, passed, DAY));
    expect(before.items.some((i) => ITEMS[i]!.kind === 'hunt')).toBe(false);

    // Hunt items met (a string left half-way) but no hunt string finished: still not there.
    const left = play('half', 'hunt-open', { memory: base.memory, today: DAY });
    const quit = applyLesson(base, summarize(left.world, false), left.memory, DAY).save;
    expect(HUNT_ITEMS.some((i) => quit.memory.seen[i]! > 0)).toBe(true);
    expect(coldBoreExtrasOf(quit)).toEqual([]);

    // A finished hunt string: the hunt items it showed are now Cold Bore's to bring back.
    const done = applyLesson(base, summarize(left.world, true), left.memory, DAY).save;
    expect(coldBoreExtrasOf(done)).toEqual(HUNT_ITEMS);
    const seen = HUNT_ITEMS.filter((i) => done.memory.seen[i]! > 0);
    const unseen = HUNT_ITEMS.filter((i) => done.memory.seen[i] === 0);
    // Tomorrow they are due (a card-open string leaves them at "seen").
    const plan = coldBoreSpec(done.memory, passed, DAY + 1, coldBoreExtrasOf(done));
    const inPlan = plan.items.filter((i) => ITEMS[i]!.kind === 'hunt');
    expect(inPlan.length).toBeGreaterThan(0);
    for (const i of inPlan) expect(seen).toContain(i);
    for (const i of unseen) expect(plan.items).not.toContain(i);

    // And Cold Bore plays them: ranged and held like any hunt shot.
    const run = runSim('cold-hunt', dopeBot(), 3000, {
      lessonId: REVIEW_ID,
      spec: plan,
      memory: done.memory,
      today: DAY + 1,
    });
    expect(run.result.outcome).toBe('victory');
    expect(run.stats.hits).toBe(run.stats.shots);
    expect(askedOf(run).some((a) => a.kind === 'hunt')).toBe(true);
  });
});
