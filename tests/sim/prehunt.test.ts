import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isHuntLesson, LESSON_IDS, MATCH_ID, REVIEW_ID, STAGE } from '../../src/content/course';
import { COURSE_ITEM_COUNT } from '../../src/content/items';
import { LOADS, rifleFromLoad } from '../../src/content/loads';
import { cashOut } from '../../src/game/lesson';
import { coldBoreSpec } from '../../src/game/srs';
import { convertRifle } from '../../src/meta';
import type { Rifle } from '../../src/sim/types';
import { debugSave } from '../../src/ui/debugSaves';
import { dopeBot, learnerBot, SKILLS, wrongBot, type Bot } from './bots';
import { MATCH_STAGES, simulateCourse } from './course';
import { runSim, type SimOptions } from './harness';

// A player who never opens the Hunt gets the game they had before it. The fixture was
// written by the code on `main` before the Hunt (ticket T30): the hash of every event and
// of the final state for every string of the course, played by three bots with three
// rifles, a Cold Bore from a part-way save, two strings on the turrets, and eight days of
// a simulated student with everything the save recorded. This test plays them again and
// expects every one of them to come out the same. If it fails, a change has reached the
// ten units, and the fixture is not to be regenerated to make it pass.
const BEFORE = JSON.parse(readFileSync('tests/fixtures/pre-hunt-runs.json', 'utf8')) as Record<
  string,
  string
>;

function rifles(): Record<string, Rifle> {
  const a = rifleFromLoad(LOADS[0]!);
  const b = rifleFromLoad(LOADS[1]!);
  b.scope = { unit: 'moa', plane: 'sfp', pattern: 'moatree' };
  const c = rifleFromLoad(LOADS[3]!);
  c.zero = 200;
  return { a, b: convertRifle(b, 'metric'), c };
}

function play(seed: string, lessonId: string, bot: Bot, opts: SimOptions = {}): string {
  return runSim(seed, bot, 3000, {
    lessonId,
    ...opts,
    onTick:
      lessonId === MATCH_ID
        ? (w) => {
            if (w.lesson.shots >= MATCH_STAGES * STAGE.shots && w.shot.phase === 'idle') cashOut(w);
          }
        : undefined,
  }).hash;
}

describe('the game before the Hunt', () => {
  const course = LESSON_IDS.filter((id) => !isHuntLesson(id));

  it('the fixture covers every string of the course', () => {
    expect(COURSE_ITEM_COUNT).toBe(84);
    expect(course).toHaveLength(29);
    for (const id of course) expect(BEFORE[`dope|a|${id}`], id).toMatch(/\S/);
    expect(Object.keys(BEFORE)).toHaveLength(3 * 3 * course.length + 7);
  });

  for (const [name, rifle] of Object.entries(rifles())) {
    it(`rifle ${name}: every string hashes as it did, for the perfect, the wrong and the learning bot`, () => {
      for (const id of course) {
        const seed = `pre:${id}`;
        expect(play(seed, id, dopeBot(), { rifle }), `dope ${id}`).toBe(
          BEFORE[`dope|${name}|${id}`],
        );
        expect(play(seed, id, wrongBot(), { rifle }), `wrong ${id}`).toBe(
          BEFORE[`wrong|${name}|${id}`],
        );
        expect(play(seed, id, learnerBot(SKILLS.typical), { rifle }), `learner ${id}`).toBe(
          BEFORE[`learner|${name}|${id}`],
        );
      }
    });
  }

  it('Cold Bore from a part-way save plans and plays as it did; so do the turrets', () => {
    const save = debugSave('mid', 500);
    const spec = coldBoreSpec(save.memory, save.progress.patches, 500);
    expect(JSON.stringify(spec.items)).toBe(BEFORE['cold|mid|spec']);
    expect(play('pre', REVIEW_ID, dopeBot(), { spec, memory: save.memory, today: 500 })).toBe(
      BEFORE['cold|mid'],
    );
    expect(play('pre', 'u1-test', dopeBot(), { turrets: true })).toBe(BEFORE['turrets|u1-test']);
    expect(play('pre', 'u8-open', dopeBot(), { both: true })).toBe(BEFORE['both|u8-open']);
  });

  it('eight days of a student: the same strings, progress, streak, stats and memory', () => {
    const c = simulateCourse(SKILLS.typical, { seed: 'pre', lessonsPerDay: 3, days: 8 });
    const s = c.save;
    expect(JSON.stringify(c.lessons)).toBe(BEFORE['course|lessons']);
    expect(JSON.stringify([s.progress, s.streak, s.coldBore, s.match, s.stats])).toBe(
      BEFORE['course|progress'],
    );
    const m = s.memory;
    const n = COURSE_ITEM_COUNT;
    expect(
      JSON.stringify([
        m.strength.slice(0, n),
        m.due.slice(0, n),
        m.seen.slice(0, n),
        m.wrong.slice(0, n),
      ]),
    ).toBe(BEFORE['course|memory84']);
    // And the Hunt's items were never touched.
    expect(m.seen.slice(n).every((v) => v === 0)).toBe(true);
  });
});
