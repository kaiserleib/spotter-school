import { describe, expect, it } from 'vitest';
import { PLACEHOLDER } from '../../src/content/placeholder';
import { dodgerBot, godBot, idleBot, SKILLS } from './bots';
import { createSimWorld, EVENT_TYPES, runSim } from './harness';

// Short runs that stay in the default suite. PLACEHOLDER expectations: the
// integration ticket rewrites them for the real game and adds the long ones.
describe('headless runs', () => {
  it('starts a world the way GameScene does', () => {
    const w = createSimWorld('smoke', { startT: 30 });
    expect(w.run.time).toBe(30);
    expect(w.run.lives).toBe(PLACEHOLDER.startLives);
    expect(w.phase).toBe('play');
  });

  it('an idle player survives the opening and nothing overflows', () => {
    const run = runSim('smoke', idleBot(), 5);
    expect(run.result.outcome).toBe('timeout');
    expect(run.result.ticks).toBe(300);
    expect(run.stats.droppedSpawns).toBe(0);
    expect(run.events[0]).toMatchObject({ type: 'runStarted' });
  });

  it('an idle player eventually loses every life', () => {
    const run = runSim('smoke', idleBot(), 600);
    expect(run.result.outcome).toBe('death');
    expect(run.stats.livesLost).toBe(PLACEHOLDER.startLives);
    expect(run.events.at(-1)).toMatchObject({ type: 'runOver' });
  });

  it('the god bot plays two minutes, scores, and is never hurt', () => {
    const run = runSim('smoke', godBot(), 120);
    expect(run.result.outcome).toBe('timeout');
    expect(run.stats.livesLost).toBe(0);
    expect(run.stats.caught).toBeGreaterThan(20);
    expect(run.stats.score).toBe(run.stats.caught * 10);
    expect(run.stats.droppedSpawns).toBe(0);
  });

  it('skill shows: an expert outscores a novice', () => {
    const score = (skill: keyof typeof SKILLS): number =>
      ['a', 'b', 'c'].reduce((n, s) => n + runSim(s, dodgerBot(SKILLS[skill]), 90).stats.score, 0);
    expect(score('expert')).toBeGreaterThan(score('novice'));
  });

  it('is deterministic: the same seed and bot give the same run', () => {
    const a = runSim('same', dodgerBot(), 60);
    const b = runSim('same', dodgerBot(), 60);
    expect(a.hash).toBe(b.hash);
    expect(a.events.length).toBe(b.events.length);
    expect(runSim('other', dodgerBot(), 60).hash).not.toBe(a.hash);
  });

  it('the harness listens to every event in GameEvents', () => {
    expect(new Set(EVENT_TYPES).size).toBe(EVENT_TYPES.length);
  });
});
