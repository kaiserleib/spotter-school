import { describe, expect, it } from 'vitest';
import { ITEM_COUNT } from '../content/items';
import { copyMemory, createMemory, createWorld, DEFAULT_SEED } from './world';

describe('createWorld', () => {
  it('builds an empty, seeded world on the first lesson', () => {
    const w = createWorld({ seed: 'abc' });
    expect(w.tick).toBe(0);
    expect(w.run.seed).toBe('abc');
    expect(w.phase).toBe('play');
    expect(w.god).toBe(false);
    expect(w.input.cmd).toBeNull();
    expect(w.lesson.spec.id).toBe('u1-open');
    expect(w.lesson.cardOpen).toBe(true);
    expect(w.run.lives).toBe(0);
    expect(w.shot.phase).toBe('idle');
    expect(w.rifle.scope.unit).toBe('mil');
    expect(w.solver.at(500).elev).toBeGreaterThan(1);
    expect(w.memory.strength).toHaveLength(ITEM_COUNT);
    expect(createWorld().run.seed).toBe(DEFAULT_SEED);
  });

  it('a Qualification has three misses and a shut card', () => {
    const w = createWorld({ lessonId: 'u2-test', today: 20000 });
    expect(w.lesson.maxStrikes).toBe(3);
    expect(w.run.lives).toBe(3);
    expect(w.lesson.cardOpen).toBe(false);
    expect(w.today).toBe(20000);
  });

  it('copies the memory it is given', () => {
    const m = createMemory();
    m.strength[5] = 3;
    const w = createWorld({ memory: m });
    w.memory.strength[5] = 4;
    expect(m.strength[5]).toBe(3);
    expect(copyMemory({ strength: [2], due: [], seen: [], wrong: [] }).strength).toHaveLength(
      ITEM_COUNT,
    );
  });

  it('the same seed gives the same random stream; ids count up from 1', () => {
    const a = createWorld({ seed: 's' });
    const b = createWorld({ seed: 's' });
    expect([a.rng.next(), a.rng.next()]).toEqual([b.rng.next(), b.rng.next()]);
    expect(createWorld({ seed: 't' }).rng.next()).not.toBe(createWorld({ seed: 's' }).rng.next());
    expect([a.nextId(), a.nextId()]).toEqual([1, 2]);
  });

  it('worlds do not share state', () => {
    const a = createWorld();
    const b = createWorld();
    a.run.score = 5;
    a.lesson.shots = 3;
    a.events.on('toast', () => {});
    expect(b.run.score).toBe(0);
    expect(b.lesson.shots).toBe(0);
    expect(a.events).not.toBe(b.events);
  });
});
