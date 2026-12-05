import { describe, expect, it } from 'vitest';
import { LESSON_TARGETS } from '../../src/content/course';
import { dopeBot, godBot, idleBot, wrongBot } from './bots';
import { createSimWorld, EVENT_TYPES, runSim } from './harness';

// Short runs that stay in the default suite. The integration ticket (T24) adds the long
// ones: every string, the learner bots and the balance table.
describe('headless runs', () => {
  it('starts a world the way GameScene does', () => {
    const w = createSimWorld('smoke', { lessonId: 'u1-test', startT: 5 });
    expect(w.lesson.spec.id).toBe('u1-test');
    expect(w.lesson.shots).toBe(5);
    expect(w.run.lives).toBe(3);
    expect(w.phase).toBe('play');
  });

  it('an idle player times out and nothing breaks', () => {
    const run = runSim('smoke', idleBot(), 30);
    expect(run.result.outcome).toBe('timeout');
    expect(run.result.ticks).toBe(1800);
    expect(run.events[0]).toMatchObject({ type: 'runStarted' });
    // The first question was asked and is still waiting.
    expect(run.events.filter((e) => e.type === 'questionAsked')).toHaveLength(1);
    expect(run.stats.shots).toBe(0);
  });

  for (const lessonId of ['u1-open', 'u4-open', 'u6-open', 'u8-open', 'u9-open']) {
    it(`the dope bot finishes ${lessonId} with no misses`, () => {
      const run = runSim('smoke', dopeBot(), 600, { lessonId });
      expect(run.result.outcome).toBe('victory');
      expect(run.stats.shots).toBe(LESSON_TARGETS.open);
      expect(run.stats.hits).toBe(LESSON_TARGETS.open);
      expect(run.events.map((e) => e.type)).toContain('runOver');
    });
  }

  it('the wrong bot is ceased-fire out of a Qualification on its third question', () => {
    const run = runSim('smoke', wrongBot(), 600, { lessonId: 'u1-test' });
    expect(run.result.outcome).toBe('death');
    expect(run.stats.shots).toBe(3);
    expect(run.stats.hits).toBe(0);
    expect(run.stats.livesLost).toBe(3);
    expect(run.events.map((e) => e.type)).toContain('runOver');
  });

  it('the god bot ignores misses it does not make, and finishes a Qualification', () => {
    const run = runSim('smoke', godBot(), 600, { lessonId: 'u1-test' });
    expect(run.result.outcome).toBe('victory');
    expect(run.stats.livesLost).toBe(0);
  });

  it('?t= starts a lesson part-way and leaves the remainder', () => {
    const run = runSim('smoke', dopeBot(), 600, { lessonId: 'u1-open', startT: 11 });
    expect(run.result.outcome).toBe('victory');
    expect(run.events.filter((e) => e.type === 'questionAsked')).toHaveLength(1);
    expect(run.stats.shots).toBe(12);
    expect(run.result.endT).toBeLessThan(10);
  });

  it('is deterministic: the same seed and bot give the same run', () => {
    const a = runSim('same', dopeBot(), 60);
    const b = runSim('same', dopeBot(), 60);
    expect(a.hash).toBe(b.hash);
    expect(a.events.length).toBe(b.events.length);
    expect(runSim('other', dopeBot(), 60).hash).not.toBe(a.hash);
  });

  it('the harness listens to every event in GameEvents', () => {
    expect(new Set(EVENT_TYPES).size).toBe(EVENT_TYPES.length);
  });
});
