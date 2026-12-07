import { describe, expect, it } from 'vitest';
import { CLICK } from '../../content/reticles';
import { TURRET } from '../../content/turret';
import { formatAngle, toMils } from '../../optics';
import type { Cmd, Question } from '../../sim/types';
import type { Game } from '../game';
import { askQuestion, dialMax, dialText } from './index';
import {
  callQ,
  dopeQ,
  millQ,
  moaRifle,
  readQ,
  record,
  shotGame,
  tick,
  type,
  waitOut,
  wholeQ,
  windDopeQ,
} from './testkit';

// INPUT set to BOTH: a turret and the number keys on the same step. Either answers it, they
// can be mixed, and what is said and graded is what the pad alone would have said.

type Opts = Parameters<typeof shotGame>[0];
type Mode = 'pad' | 'turrets' | 'both';

function game(mode: Mode, make: (g: Game) => Question, opts: Opts = {}): Game {
  const g = shotGame({ turrets: mode === 'turrets', both: mode === 'both', ...opts });
  askQuestion(g.world, make(g));
  return g;
}

const both = (make: (g: Game) => Question, opts: Opts = {}): Game => game('both', make, opts);

function turn(g: Game, clicks: number, cmd: Cmd | null = null): void {
  g.world.input.clicks = clicks;
  tick(g, cmd);
}

function spinTo(g: Game, clicks: number): void {
  const s = g.world.shot;
  for (let guard = 0; s.clicks !== clicks && guard < 2000; guard++) {
    turn(g, Math.max(-3, Math.min(3, clicks - s.clicks)));
  }
}

const sounds = (log: ReturnType<typeof record>): string[] =>
  log.filter((e) => e.type === 'sfx').map((e) => (e.data as { id: string }).id);

describe('which steps have both', () => {
  it('elevation and a typed wind; `both` alone is enough, and wins over `turrets`', () => {
    for (const opts of [{}, { turrets: true }]) {
      const e = both((g) => dopeQ(g.world, 500), opts).world.shot;
      expect([e.dial, e.both, e.typed, e.entry, e.clicks]).toEqual([true, true, false, '', 0]);
      expect(both((g) => windDopeQ(g.world, 500), opts).world.shot.both).toBe(true);
      expect(both((g) => callQ(g.world, 500, { speed: 8, clock: 3 }), opts).world.shot.both).toBe(
        true,
      );
    }
  });

  it('a range, a reading and a hold in the reticle are the pad’s, exactly as before', () => {
    for (const make of [
      (g: Game) => millQ(g.world, 'ipsc', 500),
      (g: Game) => readQ(g.world, 'ipsc', 500),
      (g: Game) => wholeQ(g.world, 'ipsc', 500, { speed: 8, clock: 3 }),
    ]) {
      const a = both(make);
      const b = game('pad', make);
      expect([a.world.shot.dial, a.world.shot.both]).toEqual([false, false]);
      a.world.input.clicks = 5;
      type(a, '45');
      type(b, '45');
      expect(a.world.shot.entry).toBe(b.world.shot.entry);
      expect(a.world.shot.clicks).toBe(0);
    }
  });

  it('the pad and the turrets alone never set `both`', () => {
    expect(game('pad', (g) => dopeQ(g.world, 500)).world.shot.both).toBe(false);
    expect(game('turrets', (g) => dopeQ(g.world, 500)).world.shot.both).toBe(false);
  });

  it('the setting is read when a step is asked, not in the middle of one', () => {
    const g = both((g) => dopeQ(g.world, 500));
    g.world.both = false;
    type(g, '4.2');
    expect(g.world.shot.both).toBe(true);
    expect(g.world.shot.clicks).toBe(42);
  });
});

describe('typed: the drum follows', () => {
  it('each key moves the drum to what the entry reads, and the readout with it', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    const seen: [string, number][] = [];
    for (const cmd of ['d4', 'dot', 'd7', 'back', 'back', 'back'] as Cmd[]) {
      tick(g, cmd);
      seen.push([s.entry, s.clicks]);
    }
    expect(seen).toEqual([
      ['4', 40],
      ['4.', 40],
      ['4.7', 47],
      ['4.', 40],
      ['4', 40],
      ['', 0],
    ]);
    expect(s.typed).toBe(true);
    type(g, '12.3');
    expect([s.entry, s.clicks]).toEqual(['12.3', 123]);
    expect(s.dialed).toBeCloseTo(12.3, 9);
  });

  it('the typing rules are the pad’s: one decimal in mils, two in MOA, five characters', () => {
    const g = both((g) => dopeQ(g.world, 500));
    type(g, '1.234');
    expect(g.world.shot.entry).toBe('1.2');
    const m = both((g) => dopeQ(g.world, 500), { rifle: moaRifle() });
    type(m, '13.257');
    expect([m.world.shot.entry, m.world.shot.clicks]).toEqual(['13.25', 53]);
    expect(m.world.shot.dialed).toBeCloseTo(toMils(13.25, 'moa'), 9);
  });

  it('a number between clicks stands the drum on the nearest; one past the travel, at the stop', () => {
    const m = both((g) => dopeQ(g.world, 500), { rifle: moaRifle() });
    type(m, '1.3');
    expect(m.world.shot.clicks).toBe(5);
    const g = both((g) => dopeQ(g.world, 500));
    type(g, '45');
    expect(g.world.shot.clicks).toBe(dialMax('elev', 'mil'));
    // What was typed is what is said, as on the pad.
    tick(g, 'enter');
    expect(g.world.shot.said.elev).toBe(45);
  });

  it('typing makes the pad’s key sounds, and no turret click or haptic', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const log = record(g.world, ['sfx', 'haptic']);
    type(g, '12.5');
    tick(g, 'back');
    expect(g.world.shot.clicks).toBe(120);
    expect(sounds(log)).toEqual(['key', 'key', 'key', 'key', 'key_back']);
    expect(log.filter((e) => e.type === 'haptic')).toEqual([]);
    const w = both((g) => windDopeQ(g.world, 500));
    const wlog = record(w.world, ['sfx', 'haptic']);
    type(w, '2.5');
    tick(w, 'left');
    expect(w.world.shot.clicks).toBe(-25);
    expect(sounds(wlog)).toEqual(['key', 'key', 'key', 'key']);
    expect(wlog.filter((e) => e.type === 'haptic')).toEqual([]);
  });
});

describe('dialed: the entry shows it', () => {
  it('a swipe writes the entry, as on a turret, and clicks are heard and felt', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    const log = record(g.world, ['sfx', 'haptic', 'entryChanged']);
    turn(g, 3);
    expect([s.entry, s.clicks, s.typed]).toEqual(['0.3', 3, false]);
    expect(s.dialed).toBeCloseTo(0.3, 9);
    expect(sounds(log)).toEqual(['turret']);
    expect(log.filter((e) => e.type === 'haptic')).toHaveLength(1);
    expect(log.filter((e) => e.type === 'entryChanged')).toHaveLength(1);
    spinTo(g, 47);
    expect(s.entry).toBe('4.7');
  });

  it('down through zero, and never past its travel', () => {
    const g = both((g) => dopeQ(g.world, 500));
    turn(g, -4);
    expect([g.world.shot.entry, g.world.shot.clicks, g.world.shot.side]).toEqual(['0.4', -4, -1]);
    expect(g.world.shot.dialed).toBeCloseTo(-0.4, 12);
    turn(g, -5000);
    expect(g.world.shot.entry).toBe(TURRET.elevDown.mil.toFixed(1));
    turn(g, 50000);
    expect(g.world.shot.entry).toBe(TURRET.elevMax.mil.toFixed(1));
  });

  it('`left` and `right` are not nudges here, and BACK is not ZERO', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    turn(g, 7);
    // `right` is up, which it is already; `left` is down, to the same amount: never a click.
    tick(g, 'right');
    expect(s.clicks).toBe(7);
    tick(g, 'left');
    expect(s.clicks).toBe(-7);
    tick(g, 'right');
    expect(s.clicks).toBe(7);
    const log = record(g.world, ['sfx']);
    tick(g, 'back');
    // BACK clears a dialed number as it would the last digit of a typed one.
    expect([s.entry, s.clicks, s.typed]).toEqual(['', 0, true]);
    expect(sounds(log)).toEqual(['key_back']);
  });
});

describe('mixing the two', () => {
  it('dial, then type: the first key starts a fresh entry', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    spinTo(g, 47);
    tick(g, 'd5');
    expect([s.entry, s.clicks, s.typed]).toEqual(['5', 50, true]);
    tick(g, 'dot');
    tick(g, 'd2');
    expect([s.entry, s.clicks]).toEqual(['5.2', 52]);
    tick(g, 'enter');
    expect(s.said.elev).toBe(5.2);
  });

  it('dial, then the point: `0.`', () => {
    const g = both((g) => dopeQ(g.world, 500));
    spinTo(g, 47);
    tick(g, 'dot');
    expect([g.world.shot.entry, g.world.shot.clicks]).toEqual(['0.', 0]);
  });

  it('type, then dial: the clicks go on from what was typed', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    type(g, '4');
    turn(g, 3);
    expect([s.entry, s.clicks, s.typed]).toEqual(['4.3', 43, false]);
    turn(g, -1);
    expect(s.entry).toBe('4.2');
    tick(g, 'enter');
    expect(s.said.elev).toBe(4.2);
    expect(s.dialed).toBe(4.2);
  });

  it('type, dial, type again', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    type(g, '3.1');
    turn(g, 2);
    expect(s.entry).toBe('3.3');
    type(g, '6.5');
    expect([s.entry, s.clicks]).toEqual(['6.5', 65]);
    turn(g, 1);
    tick(g, 'enter');
    expect(s.said.elev).toBe(6.6);
  });

  it('a key and a click in the same tick: the key has the last word', () => {
    const g = both((g) => dopeQ(g.world, 500));
    turn(g, 3, 'd2');
    expect([g.world.shot.entry, g.world.shot.clicks]).toEqual(['2', 20]);
  });

  it('nothing typed or dialed can be sent, as a turret at zero can: it says zero', () => {
    const g = both((g) => dopeQ(g.world, 500));
    tick(g, 'enter');
    expect(g.world.shot.phase).toBe('flight');
    expect(g.world.shot.said.elev).toBe(0);
    // Cleared with BACK it is zero again.
    const b = both((g) => dopeQ(g.world, 500));
    type(b, '7');
    tick(b, 'back');
    tick(b, 'enter');
    expect(b.world.shot.said.elev).toBe(0);
  });

  it('ZOOM still flips the power', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const z = g.world.shot.zoom;
    tick(g, 'zoom');
    expect(g.world.shot.zoom).not.toBe(z);
  });
});

describe('the side of a hold, from either', () => {
  it('the L/R key flips it, and the drum goes across zero', () => {
    const g = both((g) => windDopeQ(g.world, 600));
    const s = g.world.shot;
    type(g, '1.3');
    expect([s.side, s.clicks]).toEqual([1, 13]);
    tick(g, 'left');
    expect([s.side, s.clicks, s.entry, s.typed]).toEqual([-1, -13, '1.3', true]);
    tick(g, 'left');
    expect(s.clicks).toBe(-13);
    tick(g, 'right');
    expect([s.side, s.clicks]).toEqual([1, 13]);
  });

  it('dialing through zero sets it', () => {
    const g = both((g) => windDopeQ(g.world, 600));
    const s = g.world.shot;
    spinTo(g, -8);
    expect([s.side, s.entry, s.clicks]).toEqual([-1, '0.8', -8]);
    spinTo(g, 5);
    expect([s.side, s.entry]).toEqual([1, '0.5']);
  });

  it('the side from the key, the amount from the drum', () => {
    const g = both((g) => windDopeQ(g.world, 600));
    const s = g.world.shot;
    // L picked first, then the drum turned toward L.
    tick(g, 'left');
    expect([s.side, s.clicks, s.entry]).toEqual([-1, 0, '']);
    spinTo(g, -13);
    expect([s.side, s.entry]).toEqual([-1, '1.3']);
    tick(g, 'enter');
    expect(s.said.wind).toBeCloseTo(-1.3, 9);
    // The amount dialed first, then the key: the same hold.
    const h = both((g) => windDopeQ(g.world, 600));
    spinTo(h, 13);
    tick(h, 'left');
    expect([h.world.shot.side, h.world.shot.clicks]).toEqual([-1, -13]);
    tick(h, 'enter');
    expect(h.world.shot.said.wind).toBe(s.said.wind);
  });

  it('a digit after the side is picked keeps the side', () => {
    const g = both((g) => windDopeQ(g.world, 600));
    spinTo(g, -8);
    type(g, '2');
    expect([g.world.shot.side, g.world.shot.clicks, g.world.shot.entry]).toEqual([-1, -20, '2']);
  });

  it('a drum brought back to zero keeps the side the key shows; zero left is 0, not -0', () => {
    const g = both((g) => windDopeQ(g.world, 600));
    const s = g.world.shot;
    spinTo(g, -3);
    spinTo(g, 0);
    expect([s.side, s.entry]).toEqual([-1, '0.0']);
    tick(g, 'enter');
    expect(Object.is(s.said.wind, 0)).toBe(true);
  });

  it('an elevation’s side is its direction: the key turns the drum down, the drum sets the key', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    type(g, '2');
    tick(g, 'left');
    expect([s.side, s.clicks, s.entry]).toEqual([-1, -20, '2']);
    expect(s.dialed).toBeCloseTo(-2, 12);
    tick(g, 'enter');
    expect(s.said.elev).toBe(-2);
    // Dialed below zero, the key shows D; typing after it keeps D.
    const d = both((g) => dopeQ(g.world, 500));
    turn(d, -5);
    expect(d.world.shot.side).toBe(-1);
    type(d, '0.7');
    expect([d.world.shot.clicks, d.world.shot.side]).toEqual([-7, -1]);
    tick(d, 'right');
    expect([d.world.shot.clicks, d.world.shot.side]).toEqual([7, 1]);
  });

  it('a number dialed beyond the down travel comes to the stop when the key turns it down', () => {
    const g = both((g) => dopeQ(g.world, 500));
    const s = g.world.shot;
    turn(g, 120);
    tick(g, 'left');
    expect([s.clicks, s.entry, s.side]).toEqual([-100, '10.0', -1]);
    expect(s.dialed).toBeCloseTo(-10, 12);
    // A typed one stays as typed, with the drum at the stop: what is typed is what is said.
    const t = both((g) => dopeQ(g.world, 500));
    type(t, '12');
    tick(t, 'left');
    expect([t.world.shot.clicks, t.world.shot.entry]).toEqual([-100, '12']);
  });
});

describe('the same answer in all three modes', () => {
  /** Ways of getting `clicks` in on a `both` step. */
  const WAYS: Record<string, (g: Game, clicks: number, unit: 'mil' | 'moa') => void> = {
    typed: (g, clicks, unit) => {
      type(g, dialText(clicks, unit));
      if (clicks < 0) tick(g, 'left');
    },
    dialed: (g, clicks) => spinTo(g, clicks),
    'typed then dialed': (g, clicks, unit) => {
      type(g, dialText(Math.trunc(clicks / 2), unit));
      if (clicks < 0) tick(g, 'left');
      spinTo(g, clicks);
    },
    'dialed then typed': (g, clicks, unit) => {
      spinTo(g, Math.sign(clicks) * 3 || 3);
      type(g, dialText(clicks, unit));
      if (clicks < 0 && g.world.shot.side > 0) tick(g, 'left');
      if (clicks >= 0 && g.world.shot.side < 0) tick(g, 'right');
    },
  };

  function same(make: (g: Game) => Question, opts: Opts, clicks: number): void {
    const unit = (opts?.rifle ?? shotGame().world.rifle).scope.unit;
    const pad = game('pad', make, opts);
    WAYS.typed!(pad, clicks, unit);
    const turret = game('turrets', make, opts);
    spinTo(turret, clicks);
    const games = [pad, turret];
    for (const way of Object.keys(WAYS)) {
      const g = both(make, opts);
      WAYS[way]!(g, clicks, unit);
      expect(g.world.shot.clicks, way).toBe(clicks);
      games.push(g);
    }
    for (const g of games) {
      tick(g, 'enter');
      waitOut(g, 'flight');
    }
    const want = pad.world.shot;
    expect(want.grade).not.toBeNull();
    games.forEach((g, i) => {
      const s = g.world.shot;
      expect(s.said, `way ${i}`).toEqual(want.said);
      expect(s.dialed, `way ${i}`).toBe(want.dialed);
      expect(s.grade, `way ${i}`).toEqual(want.grade);
    });
  }

  it('elevation, mil and MOA, right and wrong', () => {
    for (const rifle of [undefined, moaRifle()]) {
      const opts = rifle ? { rifle } : {};
      const unit = rifle ? 'moa' : 'mil';
      const probe = both((g) => dopeQ(g.world, 700), opts);
      const right = Math.round(
        Number(formatAngle(probe.world.shot.truth.elev, unit)) / CLICK[unit],
      );
      for (const c of [right, right + 1, right - 1, right + 7]) {
        same((g) => dopeQ(g.world, 700), opts, c);
      }
    }
  });

  it('wind, both sides, mil and MOA', () => {
    for (const rifle of [undefined, moaRifle()]) {
      const opts = rifle ? { rifle } : {};
      const unit = rifle ? 'moa' : 'mil';
      for (const clock of [3, 9] as const) {
        const probe = both((g) => windDopeQ(g.world, 800, clock), opts);
        const t = probe.world.shot.truth.wind;
        const right =
          Math.sign(t) * Math.round(Number(formatAngle(Math.abs(t), unit)) / CLICK[unit]);
        for (const c of [right, -right, right + 1, right * 3]) {
          same((g) => windDopeQ(g.world, 800, clock), opts, c);
          same((g) => callQ(g.world, 800, { speed: 7, clock }), opts, c);
        }
      }
    }
  });

  it('the right answer is a hit however it got in', () => {
    for (const way of Object.keys(WAYS)) {
      const g = both((g) => dopeQ(g.world, 600));
      const s = g.world.shot;
      WAYS[way]!(g, Math.round(s.truth.elev / 0.1), 'mil');
      tick(g, 'enter');
      waitOut(g, 'flight');
      expect(s.grade, way).toMatchObject({ right: true, hit: true, flown: true });
    }
  });
});
