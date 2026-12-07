import { describe, expect, it } from 'vitest';
import {
  LESSON_IDS,
  LESSON_TARGETS,
  LESSONS,
  MATCH_ID,
  REVIEW_ID,
  STAGE,
} from '../../src/content/course';
import { TARGET_SIZES } from '../../src/content/grading';
import { LOADS, rifleFromLoad } from '../../src/content/loads';
import { CLICK } from '../../src/content/reticles';
import { FAIR_FALLBACK } from '../../src/game/drill';
import { cashOut } from '../../src/game/lesson';
import { coldBoreSpec } from '../../src/game/srs';
import { convertRifle } from '../../src/meta';
import { roundToClick, toMils } from '../../src/optics';
import type { AngleUnit, FocalPlane, LessonSpec, Rifle, UnitSystem } from '../../src/sim/types';
import type { World } from '../../src/sim/world';
import { debugSave } from '../../src/ui/debugSaves';
import { type Bot, dopeBot, idleBot, learnerBot, SKILLS, wrongBot } from './bots';
import { MATCH_STAGES } from './course';
import { runSim, type SimOptions, type SimRun } from './harness';

const UNITS: readonly AngleUnit[] = ['mil', 'moa'];
const PLANES: readonly FocalPlane[] = ['ffp', 'sfp'];
const SYSTEMS: readonly UnitSystem[] = ['imperial', 'metric'];

/** One of the example loads, set up one of the eight ways a profile can be. */
function rifleOf(load: number, unit: AngleUnit, plane: FocalPlane, system: UnitSystem): Rifle {
  const r = rifleFromLoad(LOADS[load]!);
  r.scope = { unit, plane, pattern: unit === 'mil' ? 'miltree' : 'moatree' };
  return convertRifle(r, system);
}

/** One string played to its end by a bot; the Match is ended after three stages. */
function play(seed: string, lessonId: string, opts: SimOptions = {}, bot = dopeBot()): SimRun {
  return runSim(seed, bot, 3000, {
    lessonId,
    ...opts,
    onTick:
      lessonId === MATCH_ID
        ? (w) => {
            if (w.lesson.shots >= MATCH_STAGES * STAGE.shots && w.shot.phase === 'idle') cashOut(w);
          }
        : opts.onTick,
  });
}

function asked(run: SimRun): number {
  return run.events.filter((e) => e.type === 'questionAsked').length;
}

function expectClean(run: SimRun, spec: LessonSpec, label: string): void {
  expect(run.result.outcome, label).toBe('victory');
  expect(run.stats.hits, `${label} hits`).toBe(run.stats.shots);
  expect(run.stats.livesLost, `${label} misses`).toBe(0);
  if (spec.kind === 'match') expect(run.stats.shots, label).toBe(MATCH_STAGES * STAGE.shots);
  else if (spec.kind === 'review') {
    expect(run.stats.shots, label).toBe(Math.min(spec.items.length, LESSON_TARGETS.reviewMax));
  } else expect(run.stats.shots, label).toBe(spec.target);
  expect(asked(run), `${label} asked`).toBe(run.stats.shots);
  // Every item graded right is in memory.
  const graded = run.events.filter((e) => e.type === 'itemGraded');
  expect(graded.length, label).toBeGreaterThanOrEqual(run.stats.shots);
  for (const e of graded) {
    const g = JSON.parse(e.data) as { item: number; right: boolean };
    expect(g.right, `${label} item ${g.item}`).toBe(true);
    expect(run.memory.strength[g.item], `${label} item ${g.item}`).toBeGreaterThanOrEqual(1);
  }
}

describe('every string, played by someone who knows their dope', () => {
  // The whole matrix: four loads × mil and MOA × first and second focal plane × yards and
  // metres, every string of the course in each. The sim plays a string in about a millisecond.
  for (let load = 0; load < LOADS.length; load++) {
    for (const unit of UNITS) {
      for (const plane of PLANES) {
        for (const system of SYSTEMS) {
          const name = `${LOADS[load]!.name}, ${unit}, ${plane}, ${system}`;
          it(`${name}: every string ends at its target with no misses`, () => {
            const rifle = rifleOf(load, unit, plane, system);
            for (const id of LESSON_IDS) {
              const run = play(`through:${id}`, id, { rifle });
              expectClean(run, LESSONS[id] as LessonSpec, `${name} ${id}`);
            }
          });
        }
      }
    }
  }

  it('Cold Bore as the course launches it: the plan and memory of a player part-way in', () => {
    const save = debugSave('mid', 500);
    const spec = coldBoreSpec(save.memory, save.progress.patches, 500);
    expect(spec.items.length).toBeGreaterThanOrEqual(LESSON_TARGETS.reviewMin);
    const run = play('through', REVIEW_ID, { spec, memory: save.memory, today: 500 });
    expectClean(run, spec, 'coldbore');
    // It never teaches: every item asked is one the player has met, in a passed unit.
    const items = run.events
      .filter((e) => e.type === 'questionAsked')
      .map((e) => (JSON.parse(e.data) as { items: number[] }).items[0] as number);
    expect([...items].sort()).toEqual([...spec.items].sort());
    for (const item of items) expect(save.memory.seen[item]).toBeGreaterThan(0);
    expect(run.world.lesson.coldBore).toBe(true);
    expect(run.world.lesson.cleared).toBe(spec.items.length);
  });

  it('no whole shot of the course falls back to the easy plate for the example loads', () => {
    for (let load = 0; load < LOADS.length; load++) {
      const rifle = rifleOf(load, 'mil', 'ffp', 'imperial');
      let fell = 0;
      const run = runSim('fair', dopeBot(), 3000, {
        lessonId: 'u9-test',
        rifle,
        onTick: (w) => {
          const q = w.shot.q;
          if (w.shot.phase === 'ask' && w.shot.phaseT === 0 && q) {
            if (q.plate === FAIR_FALLBACK.plate && q.range === FAIR_FALLBACK.range) fell++;
          }
        },
      });
      expect(run.result.outcome).toBe('victory');
      expect(fell, LOADS[load]!.name).toBe(0);
    }
  });
});

describe('the same strings, dialed on the turrets', () => {
  // The INPUT setting changes how an angle gets in, never what is asked or how it is graded.
  const STRINGS = ['u1-test', 'u2-open', 'u7-peek', 'u8-test', 'u9-open'];

  for (const unit of UNITS) {
    it(`${unit}: dope, the wind column and wind calls are cleared with no misses`, () => {
      const rifle = rifleOf(
        unit === 'mil' ? 0 : 1,
        unit,
        'ffp',
        unit === 'mil' ? 'imperial' : 'metric',
      );
      for (const id of STRINGS) {
        const dialedSteps: string[] = [];
        const run = play(`dial:${id}`, id, {
          rifle,
          turrets: true,
          onTick: (w) => {
            const q = w.shot.q;
            if (q && w.shot.phase === 'ask' && w.shot.dial) dialedSteps.push(q.kind);
          },
        });
        expectClean(run, LESSONS[id] as LessonSpec, `${unit} ${id}`);
        // Angles went in on a turret; a whole shot's range and hold did not.
        const kinds = new Set(dialedSteps);
        if (id === 'u9-open') expect([...kinds]).toEqual([]);
        else expect(kinds.size, id).toBe(1);
        // The same string typed asks the same questions and ends with the same score.
        const typed = play(`dial:${id}`, id, { rifle });
        const asks = (r: SimRun): string[] =>
          r.events.filter((e) => e.type === 'questionAsked').map((e) => e.data);
        expect(asks(run), id).toEqual(asks(typed));
        expect(run.stats, id).toEqual(typed.stats);
        expect(run.memory, id).toEqual(typed.memory);
      }
    });
  }

  it('is as repeatable as typing', () => {
    const a = play('dial-det', 'u8-test', { turrets: true });
    expect(play('dial-det', 'u8-test', { turrets: true }).hash).toBe(a.hash);
    expect(play('dial-det', 'u8-test').hash).not.toBe(a.hash);
  });

  it('a learner and a player who is always wrong can work the turrets too', () => {
    const wrong = play('dial-wrong', 'u7-test', { turrets: true }, wrongBot());
    expect(wrong.result.outcome).toBe('death');
    expect(wrong.stats.hits).toBe(0);
    const learner = play('dial-learn', 'u1-peek', { turrets: true }, learnerBot(SKILLS.expert));
    expect(learner.result.outcome).toBe('victory');
    expect(learner.stats.hits).toBeGreaterThan(6);
  });
});

describe('the same strings, with a turret and the number keys together', () => {
  // INPUT set to BOTH. The bots take turns: even questions typed, odd ones dialed.
  const STRINGS = ['u1-test', 'u2-open', 'u7-peek', 'u8-test', 'u9-open'];

  for (const unit of UNITS) {
    it(`${unit}: typed and dialed by turns, cleared with no misses`, () => {
      const rifle = rifleOf(
        unit === 'mil' ? 0 : 1,
        unit,
        'ffp',
        unit === 'mil' ? 'imperial' : 'metric',
      );
      for (const id of STRINGS) {
        // How each question's angle got in: by key, by click, or both.
        const keyed = new Set<number>();
        const clicked = new Set<number>();
        const run = play(`both:${id}`, id, {
          rifle,
          both: true,
          onTick: (w) => {
            const s = w.shot;
            if (!s.both || s.phase !== 'ask') return;
            if (s.typed) keyed.add(s.count);
            else if (s.entry !== '') clicked.add(s.count);
          },
        });
        expectClean(run, LESSONS[id] as LessonSpec, `${unit} ${id}`);
        if (id === 'u9-open') {
          // A whole shot has no angle step: nothing is on a turret.
          expect(keyed.size + clicked.size).toBe(0);
        } else {
          expect(keyed.size, `${id} typed`).toBeGreaterThan(0);
          expect(clicked.size, `${id} dialed`).toBeGreaterThan(0);
          for (const n of keyed) expect(n % 2, `${id} question ${n} typed`).toBe(0);
          for (const n of clicked) expect(n % 2, `${id} question ${n} dialed`).toBe(1);
        }
        // The same string on the pad asks the same questions and ends with the same score.
        const typed = play(`both:${id}`, id, { rifle });
        const asks = (r: SimRun): string[] =>
          r.events.filter((e) => e.type === 'questionAsked').map((e) => e.data);
        expect(asks(run), id).toEqual(asks(typed));
        expect(run.stats, id).toEqual(typed.stats);
        expect(run.memory, id).toEqual(typed.memory);
      }
    });
  }

  it('is as repeatable as typing', () => {
    const a = play('both-det', 'u8-test', { both: true });
    expect(play('both-det', 'u8-test', { both: true }).hash).toBe(a.hash);
    expect(play('both-det', 'u8-test').hash).not.toBe(a.hash);
    expect(play('both-det', 'u8-test', { turrets: true }).hash).not.toBe(a.hash);
  });

  it('a learner and a player who is always wrong can work it too', () => {
    const wrong = play('both-wrong', 'u7-test', { both: true }, wrongBot());
    expect(wrong.result.outcome).toBe('death');
    expect(wrong.stats.hits).toBe(0);
    const learner = play('both-learn', 'u1-peek', { both: true }, learnerBot(SKILLS.expert));
    expect(learner.result.outcome).toBe('victory');
    expect(learner.stats.hits).toBeGreaterThan(6);
  });
});

describe('a zero that is not 100: ranges inside it are dialed down', () => {
  // A tester's report: .223 77 gr zeroed at 200 "is -1.75 MOA at 100", and there was no way
  // to enter it. Every way of entering an angle has to take it.
  const MODES: readonly [string, SimOptions][] = [
    ['pad', {}],
    ['turrets', { turrets: true }],
    ['both', { both: true }],
  ];
  const zeroed = (unit: AngleUnit, zero: number, system: UnitSystem = 'imperial'): Rifle => {
    const r = rifleOf(3, unit, 'ffp', system);
    r.zero = zero;
    return r;
  };
  /** The elevations a run was asked for (mils, signed) and what was said for each. */
  function elevations(seed: string, id: string, opts: SimOptions, bot?: Bot) {
    const truths: number[] = [];
    const saids: number[] = [];
    const rights: boolean[] = [];
    let last: unknown = null;
    const run = play(
      seed,
      id,
      {
        ...opts,
        onTick: (w) => {
          const g = w.shot.grade;
          if (g && g !== last && w.shot.phase === 'feedback' && w.shot.q?.kind === 'dope') {
            last = g;
            truths.push(g.truth.elev);
            saids.push(g.said.elev);
            rights.push(g.right);
          }
        },
      },
      bot,
    );
    return { run, truths, saids, rights };
  }

  for (const zero of [200, 300]) {
    for (const unit of UNITS) {
      for (const [mode, opts] of MODES) {
        it(`zero ${zero}, ${unit}, ${mode}: the dope strings are cleared with no misses`, () => {
          const rifle = zeroed(unit, zero);
          for (const id of ['u1-open', 'u1-peek', 'u1-test', 'u2-open']) {
            const { run, truths, saids } = elevations(`zero:${id}`, id, { rifle, ...opts });
            expectClean(run, LESSONS[id] as LessonSpec, `${zero} ${unit} ${mode} ${id}`);
            expect(saids).toHaveLength(truths.length);
            saids.forEach((v, i) =>
              expect(v, `${id} answer ${i}`).toBeCloseTo(truths[i] as number, 9),
            );
            if (id === 'u1-open') {
              // The near ranges were asked, and their answers were below zero.
              const below = truths.filter((t) => t < 0);
              expect(below.length, 'questions inside the zero').toBeGreaterThan(0);
              const want = roundToClick(run.world.solver.at(100).elev, unit);
              expect(want).toBeLessThan(0);
              expect(truths).toContain(want);
            }
            // The same string on the pad asks the same and scores the same.
            if (mode !== 'pad') {
              const typed = play(`zero:${id}`, id, { rifle });
              expect(run.stats, id).toEqual(typed.stats);
              expect(run.memory, id).toEqual(typed.memory);
            }
          }
        });
      }
    }
  }

  it('the whole course, every string, for a 200 and a 300 zero, yards and metres', () => {
    for (const zero of [200, 300]) {
      for (const unit of UNITS) {
        for (const system of SYSTEMS) {
          const rifle = zeroed(unit, zero, system);
          for (const id of LESSON_IDS) {
            const run = play(`zero-course:${id}`, id, { rifle });
            expectClean(run, LESSONS[id] as LessonSpec, `${zero} ${unit} ${system} ${id}`);
          }
        }
      }
    }
  });

  it('the direction wrong is a miss, in every mode: down answered as up', () => {
    // `dopeBot`, except that it never goes below zero: the amount right, the direction up.
    const upOnly = (): Bot => {
      const inner = dopeBot();
      return {
        ...inner,
        name: 'up-only',
        decide(w) {
          inner.decide(w);
          const s = w.shot;
          if (s.phase !== 'ask' || s.truth.elev >= 0) return;
          if (s.dial && !(s.both && s.count % 2 === 0)) {
            // On a turret: turned up to the amount instead of down.
            const to = Math.round(
              Math.abs(s.truth.elev) / toMils(CLICK[w.rifle.scope.unit], w.rifle.scope.unit),
            );
            w.input.cmd = null;
            w.input.clicks = Math.max(-3, Math.min(3, to - s.clicks));
            if (s.clicks === to) {
              w.input.clicks = 0;
              w.input.cmd = 'enter';
            }
          } else if (w.input.cmd === 'left') {
            // On the keys: the U/D key is left alone.
            w.input.cmd = 'enter';
          }
        },
      };
    };
    for (const unit of UNITS) {
      for (const [mode, opts] of MODES) {
        const rifle = zeroed(unit, 300);
        const { run, truths, saids, rights } = elevations(
          'zero-wrong',
          'u1-open',
          { rifle, ...opts },
          upOnly(),
        );
        const label = `${unit} ${mode}`;
        const down = truths.map((t, i) => i).filter((i) => (truths[i] as number) < 0);
        expect(down.length, label).toBeGreaterThan(0);
        // Every answer below zero was given as up, and was wrong; the rest were right.
        truths.forEach((t, i) => {
          if (t < 0) expect(saids[i], label).toBeCloseTo(-t, 9);
          expect(rights[i], `${label} answer ${i}`).toBe(t >= 0);
        });
        // The miss says which way each was.
        expect(run.world.lesson.misses.length, label).toBeGreaterThan(0);
        for (const m of run.world.lesson.misses) {
          expect(m.cause, label).toBe('elev');
          expect(m.said, label).toMatch(/^U /);
          expect(m.truth, label).toMatch(/^D /);
        }
      }
    }
  });

  it('a learner and a player who is always wrong can shoot it too', () => {
    const rifle = zeroed('moa', 300);
    for (const [, opts] of MODES) {
      const wrong = play('zero-bots', 'u1-test', { rifle, ...opts }, wrongBot());
      expect(wrong.result.outcome).toBe('death');
      expect(wrong.stats.hits).toBe(0);
      const learner = play('zero-bots', 'u1-peek', { rifle, ...opts }, learnerBot(SKILLS.expert));
      expect(learner.result.outcome).toBe('victory');
      expect(learner.stats.hits).toBeGreaterThan(6);
    }
  });

  it('a 100 zero is untouched: nothing on its card is below zero', () => {
    const { truths } = elevations('zero:u1-open', 'u1-open', { rifle: zeroed('mil', 100) });
    expect(truths.length).toBeGreaterThan(0);
    for (const t of truths) expect(t).toBeGreaterThanOrEqual(0);
  });
});

describe('the TARGET SIZE setting', () => {
  // A bigger target makes the gauge bars bigger and changes nothing else about a string.
  const STRINGS = ['u1-peek', 'u7-peek', 'u8-open', 'u4-open', 'u9-open'];
  const asks = (r: SimRun): string[] =>
    r.events.filter((e) => e.type === 'questionAsked').map((e) => e.data);
  /** The sizes a scope in `unit` offers above the standard one, as the setting holds them. */
  const bigger = (unit: AngleUnit): number[] =>
    TARGET_SIZES[unit].slice(1).map((size) => toMils(size, unit));
  const smallest = (w: World, seen: { min: number }): void => {
    const q = w.shot.q;
    if (q && q.shape === 'bar') seen.min = Math.min(seen.min, q.plateW, q.plateH);
  };

  for (const unit of UNITS) {
    it(`${unit}: the same questions on bigger bars, cleared at every size`, () => {
      const rifle = rifleOf(unit === 'mil' ? 0 : 1, unit, 'ffp', 'imperial');
      for (const id of STRINGS) {
        const standard = play(`target:${id}`, id, { rifle });
        for (const targetSize of bigger(unit)) {
          const seen = { min: Infinity };
          const run = play(`target:${id}`, id, {
            rifle,
            targetSize,
            onTick: (w) => smallest(w, seen),
          });
          expectClean(run, LESSONS[id] as LessonSpec, `${unit} ${id} target ${targetSize}`);
          // Strings on plates have no bar to size.
          if (id === 'u4-open' || id === 'u9-open') expect(seen.min, id).toBe(Infinity);
          else expect(seen.min, id).toBeGreaterThanOrEqual(targetSize);
          expect(asks(run), id).toEqual(asks(standard));
          expect(run.stats, id).toEqual(standard.stats);
          expect(run.memory, id).toEqual(standard.memory);
        }
      }
    });

    it(`${unit}: a Qualification is shot at the standard bar whatever is set`, () => {
      const rifle = rifleOf(unit === 'mil' ? 0 : 1, unit, 'ffp', 'imperial');
      const click = toMils(unit === 'mil' ? 0.1 : 0.25, unit);
      for (const id of ['u1-test', 'u7-test']) {
        const standard = play(`qual:${id}`, id, { rifle });
        for (const targetSize of bigger(unit)) {
          const seen = { min: Infinity };
          const run = play(`qual:${id}`, id, {
            rifle,
            targetSize,
            onTick: (w) => smallest(w, seen),
          });
          expect(seen.min, id).toBeCloseTo(2 * click, 5);
          expect(run.hash, id).toBe(standard.hash);
        }
      }
    });
  }

  it('a turret sent two clicks high misses on the standard bar and hits on every bigger one', () => {
    const run = (id: string, targetSize?: number): SimRun =>
      play('two-clicks', id, { turrets: true, targetSize }, twoClicksHigh());
    const standard = run('u1-peek');
    expect(standard.stats.hits).toBe(0);
    // 0.4 mil is two clicks to each side: on the edge, and the edge is a hit.
    for (const targetSize of bigger('mil')) {
      const big = run('u1-peek', targetSize);
      expect(big.result.outcome, `target ${targetSize}`).toBe('victory');
      expect(big.stats.hits, `target ${targetSize}`).toBe(big.stats.shots);
      // The Qualification is not moved by it: three misses and a cease-fire.
      const qual = run('u1-test', targetSize);
      expect(qual.result.outcome, `target ${targetSize}`).toBe('death');
      expect(qual.stats.hits, `target ${targetSize}`).toBe(0);
    }
  });
});

/** `dopeBot` on the turrets, except that it turns two more clicks up before it sends. */
function twoClicksHigh(): Bot {
  const inner = dopeBot();
  let send = false;
  return {
    name: 'two-clicks-high',
    god: false,
    start: (w) => {
      send = false;
      inner.start(w);
    },
    decide: (w) => {
      if (send) {
        send = false;
        w.input.cmd = 'enter';
        w.input.clicks = 0;
        return;
      }
      inner.decide(w);
      if (w.input.cmd === 'enter' && w.shot.phase === 'ask' && w.shot.dial) {
        w.input.cmd = null;
        w.input.clicks = 2;
        send = true;
      }
    },
  };
}

describe('determinism', () => {
  it('a whole string hashes the same for the same seed, and differently for another', () => {
    for (const id of ['u3-peek', 'u6-test', 'u9-test', MATCH_ID]) {
      const a = play('det', id);
      const b = play('det', id);
      expect(a.result.outcome).toBe('victory');
      expect(b.hash, id).toBe(a.hash);
      expect(b.result.ticks).toBe(a.result.ticks);
      expect(play('det2', id).hash, id).not.toBe(a.hash);
    }
  });

  it('a learner is as repeatable as the dope bot', () => {
    const go = (seed: string): SimRun => play(seed, 'u4-peek', {}, learnerBot(SKILLS.typical));
    const a = go('learn');
    expect(go('learn').hash).toBe(a.hash);
    expect(go('learn2').hash).not.toBe(a.hash);
  });

  it('how long a bot thinks does not change the questions', () => {
    const kinds = (run: SimRun): string[] =>
      run.events.filter((e) => e.type === 'questionAsked').map((e) => e.data);
    const fast = play('pace', 'u5-open', {}, dopeBot(1));
    const slow = play('pace', 'u5-open', {}, dopeBot(SKILLS.novice));
    expect(kinds(slow)).toEqual(kinds(fast));
    expect(slow.result.endT).toBeGreaterThan(fast.result.endT + 10);
  });
});

describe('players who do not know their dope', () => {
  it('an idle player never finishes a string of any kind', () => {
    for (const id of ['u1-open', 'u4-peek', 'u8-test', 'u9-open', REVIEW_ID]) {
      const run = runSim('idle', idleBot(), 60, { lessonId: id });
      expect(run.result.outcome, id).toBe('timeout');
      expect(run.stats.shots, id).toBe(0);
    }
  });

  it('an idle player in the Match is timed out of every stage', () => {
    const run = runSim('idle', idleBot(), 2 * STAGE.par + 60, { lessonId: MATCH_ID });
    expect(run.result.outcome).toBe('timeout');
    expect(run.stats.hits).toBe(0);
    expect(run.stats.shots).toBe(2 * STAGE.shots);
    expect(run.events.filter((e) => e.type === 'stageOver')).toHaveLength(2);
  });

  it('the wrong bot is ceased-fire out of every Qualification and finishes every other string', () => {
    for (const id of LESSON_IDS) {
      if (id === MATCH_ID) continue;
      const run = play('wrong', id, {}, wrongBot());
      const kind = LESSONS[id]?.kind;
      expect(run.result.outcome, id).toBe(kind === 'test' ? 'death' : 'victory');
      expect(run.stats.livesLost, id).toBe(kind === 'test' ? 3 : 0);
      expect(run.stats.hits, id).toBe(0);
      if (kind === 'review') expect(run.stats.shots, id).toBe(LESSON_TARGETS.reviewMax);
    }
  });

  it('a learner learns: a unit goes better the second time round', () => {
    const bot = learnerBot(SKILLS.typical, { hurry: true });
    const first = play('again1', 'u1-peek', {}, bot);
    for (let i = 0; i < 3; i++) play(`again-mid${i}`, 'u1-peek', {}, bot);
    const later = play('again2', 'u1-peek', {}, bot);
    expect(later.stats.hits).toBeGreaterThanOrEqual(first.stats.hits);
    const u1 = LESSONS['u1-open']!.items;
    for (const item of u1) expect(bot.knows(item)).toBeGreaterThan(0.6);
    // And forgets by the day.
    const state = bot.exportState();
    const away = learnerBot(SKILLS.typical, { hurry: true });
    away.importState(state);
    runSim('away', away, 1, { lessonId: 'u3-open', today: 60 });
    for (const item of u1) expect(away.knows(item)).toBeLessThan(bot.knows(item));
  });
});
