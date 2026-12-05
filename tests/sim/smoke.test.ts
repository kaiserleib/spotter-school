import { describe, expect, it } from 'vitest';
import { dopeBot, godBot, idleBot } from './bots';
import { createSimWorld, EVENT_TYPES, runSim } from './harness';

// Short runs that stay in the default suite. STUB expectations (the director is the
// wave-0 stand-in, where every `next` counts a shot): the integration ticket (T24)
// rewrites them for the real game and adds the long ones.
describe('headless runs', () => {
  it('starts a world the way GameScene does', () => {
    const w = createSimWorld('smoke', { lessonId: 'u1-test', startT: 5 });
    expect(w.lesson.spec.id).toBe('u1-test');
    expect(w.lesson.shots).toBe(5);
    expect(w.run.lives).toBe(3);
    expect(w.phase).toBe('play');
  });

  it('an idle player never finishes and nothing breaks', () => {
    const run = runSim('smoke', idleBot(), 30);
    expect(run.result.outcome).toBe('timeout');
    expect(run.result.ticks).toBe(1800);
    expect(run.events[0]).toMatchObject({ type: 'runStarted' });
  });

  it('the dope bot finishes a lesson', () => {
    const run = runSim('smoke', dopeBot(), 600, { lessonId: 'u1-open' });
    expect(run.result.outcome).toBe('victory');
    expect(run.stats.shots).toBe(12);
    expect(run.events.at(-1)).toMatchObject({ type: 'runOver' });
  });

  it('?t= starts a lesson part-way', () => {
    const run = runSim('smoke', godBot(), 600, { lessonId: 'u1-open', startT: 11 });
    expect(run.result.outcome).toBe('victory');
    expect(run.result.endT).toBeLessThan(5);
  });

  it('is deterministic: the same seed and bot give the same run', () => {
    const a = runSim('same', dopeBot(), 60);
    const b = runSim('same', dopeBot(), 60);
    expect(a.hash).toBe(b.hash);
    expect(a.events.length).toBe(b.events.length);
  });

  it('the harness listens to every event in GameEvents', () => {
    expect(new Set(EVENT_TYPES).size).toBe(EVENT_TYPES.length);
  });
});
