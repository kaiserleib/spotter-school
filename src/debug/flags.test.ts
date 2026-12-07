import { describe, expect, it } from 'vitest';
import { parseFlags } from './flags';

describe('parseFlags', () => {
  it('reads every flag in a dev build', () => {
    const f = parseFlags(
      '?debug&god&sandbox&seed=abc&t=90&h=480&save=all&mute&lesson=u3-test&day=2&turrets&both',
      true,
    );
    expect(f).toEqual({
      debug: true,
      perf: true,
      god: true,
      sandbox: true,
      seed: 'abc',
      t: 90,
      lesson: 'u3-test',
      day: 2,
      h: 480,
      save: 'all',
      mute: true,
      turrets: true,
      both: true,
    });
  });

  it('defaults to everything off', () => {
    const f = parseFlags('', true);
    expect(f.debug || f.perf || f.god || f.sandbox || f.mute || f.turrets || f.both).toBe(false);
    expect([f.seed, f.t, f.h, f.save]).toEqual([null, null, null, null]);
  });

  it('?perf measures without the overlay', () => {
    const f = parseFlags('?perf', true);
    expect(f.perf).toBe(true);
    expect(f.debug).toBe(false);
  });

  it('ignores cheats in production but keeps the seed', () => {
    const f = parseFlags(
      '?debug&god&sandbox&seed=abc&t=90&save=all&mute&perf&lesson=floor&day=3&turrets&both',
      false,
    );
    expect(f).toEqual({
      debug: false,
      perf: false,
      god: false,
      sandbox: false,
      seed: 'abc',
      t: null,
      lesson: null,
      day: 0,
      h: null,
      save: null,
      mute: false,
      turrets: false,
      both: false,
    });
  });

  it('rejects malformed numbers and unknown save presets', () => {
    const f = parseFlags('?t=soon&h=&save=everything', true);
    expect([f.t, f.h, f.save]).toEqual([null, null, null]);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(parseFlags('', true))).toBe(true);
  });
});
