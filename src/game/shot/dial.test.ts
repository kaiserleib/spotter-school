import { describe, expect, it } from 'vitest';
import { CLICK } from '../../content/reticles';
import { TURRET } from '../../content/turret';
import { formatAngle, toMils } from '../../optics';
import type { Cmd, Question } from '../../sim/types';
import type { Game } from '../game';
import {
  askQuestion,
  clickPitch,
  clicksPerWhole,
  crossesMark,
  dialMax,
  dialMin,
  dialText,
} from './index';
import {
  callQ,
  dopeQ,
  DT,
  millQ,
  moaRifle,
  readQ,
  record,
  shotGame,
  tick,
  typeAngle,
  waitOut,
  wholeQ,
  windDopeQ,
} from './testkit';

type Opts = Parameters<typeof shotGame>[0];

/** Asks `make(world)` in a fresh game played on the turrets. */
function dialed(make: (g: Game) => Question, opts: Opts = {}): Game {
  const game = shotGame({ turrets: true, ...opts });
  askQuestion(game.world, make(game));
  return game;
}

/** One tick with the turret turned `clicks`, and an optional press. */
function turn(game: Game, clicks: number, cmd: Cmd | null = null): void {
  game.world.input.clicks = clicks;
  tick(game, cmd);
}

/** Turns the turret to `clicks` a few at a time, like a swipe. */
function spinTo(game: Game, clicks: number): void {
  const s = game.world.shot;
  for (let guard = 0; s.clicks !== clicks && guard < 2000; guard++) {
    turn(game, Math.max(-3, Math.min(3, clicks - s.clicks)));
  }
}

describe('click math', () => {
  it('a mil turret reads tenths, ten clicks to the whole number', () => {
    expect(clicksPerWhole('mil')).toBe(10);
    expect(dialText(0, 'mil')).toBe('0.0');
    expect(dialText(1, 'mil')).toBe('0.1');
    expect(dialText(53, 'mil')).toBe('5.3');
    expect(dialText(-13, 'mil')).toBe('1.3');
    expect(dialText(300, 'mil')).toBe('30.0');
    // Every click reads as the pad would have it typed.
    for (let c = 0; c <= 300; c++) {
      expect(dialText(c, 'mil')).toBe(formatAngle(toMils(c * CLICK.mil, 'mil'), 'mil'));
    }
  });

  it('a MOA turret reads quarters, four clicks to the whole number', () => {
    expect(clicksPerWhole('moa')).toBe(4);
    expect(dialText(0, 'moa')).toBe('0.00');
    expect(dialText(1, 'moa')).toBe('0.25');
    expect(dialText(53, 'moa')).toBe('13.25');
    expect(dialText(-6, 'moa')).toBe('1.50');
    expect(dialText(400, 'moa')).toBe('100.00');
    for (let c = 0; c <= 400; c++) {
      expect(dialText(c, 'moa')).toBe(formatAngle(toMils(c * CLICK.moa, 'moa'), 'moa'));
    }
  });

  it('travel: elevation a little below zero and far above, windage the same to each side', () => {
    expect(dialMin('elev', 'mil')).toBe(-TURRET.elevDown.mil * 10);
    expect(dialMin('elev', 'moa')).toBe(-TURRET.elevDown.moa * 4);
    expect(dialMin('elev', 'mil')).toBe(-100);
    expect(dialMin('elev', 'moa')).toBe(-140);
    expect(dialMax('elev', 'mil')).toBe(TURRET.elevMax.mil * 10);
    expect(dialMax('elev', 'moa')).toBe(TURRET.elevMax.moa * 4);
    expect(dialMax('windTyped', 'mil')).toBe(TURRET.windMax.mil * 10);
    expect(dialMin('windTyped', 'mil')).toBe(-TURRET.windMax.mil * 10);
    expect(dialMin('windTyped', 'moa')).toBe(-TURRET.windMax.moa * 4);
  });

  it('a whole-number mark counts when it is reached or passed, not when it is left', () => {
    expect(crossesMark(9, 10, 10)).toBe(true);
    expect(crossesMark(10, 11, 10)).toBe(false);
    expect(crossesMark(11, 10, 10)).toBe(true);
    expect(crossesMark(10, 9, 10)).toBe(false);
    expect(crossesMark(7, 23, 10)).toBe(true);
    expect(crossesMark(11, 19, 10)).toBe(false);
    expect(crossesMark(1, -1, 10)).toBe(true);
    expect(crossesMark(-1, 0, 10)).toBe(true);
    expect(crossesMark(0, -1, 10)).toBe(false);
    expect(crossesMark(3, 4, 4)).toBe(true);
    expect(crossesMark(5, 5, 4)).toBe(false);
  });

  it('pitch stays within a hair of 1 and is not one note', () => {
    const seen = new Set<number>();
    for (let c = -40; c <= 40; c++) {
      const p = clickPitch(c);
      expect(Math.abs(p - 1)).toBeLessThanOrEqual(TURRET.pitchSpread + 1e-12);
      seen.add(p);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect(clickPitch(7)).toBe(clickPitch(7));
  });
});

describe('which steps are dialed', () => {
  it('elevation and typed wind, when the world is on turrets', () => {
    expect(dialed((g) => dopeQ(g.world, 500)).world.shot.dial).toBe(true);
    expect(dialed((g) => windDopeQ(g.world, 500)).world.shot.dial).toBe(true);
    expect(dialed((g) => callQ(g.world, 500, { speed: 8, clock: 9 })).world.shot.dial).toBe(true);
  });

  it('a range, a reading and a hold in the reticle stay as they were', () => {
    const mill = dialed((g) => millQ(g.world, 'ipsc', 400));
    expect(mill.world.shot.dial).toBe(false);
    expect(mill.world.shot.entry).toBe('');
    turn(mill, 5);
    expect(mill.world.shot.clicks).toBe(0);
    expect(mill.world.shot.entry).toBe('');
    expect(dialed((g) => readQ(g.world, 'ipsc', 400)).world.shot.dial).toBe(false);
    const whole = dialed((g) => wholeQ(g.world, 'ipsc', 400, { speed: 5, clock: 3 }));
    expect(whole.world.shot.dial).toBe(false);
    tick(whole, 'd4');
    tick(whole, 'd0');
    tick(whole, 'd0');
    tick(whole, 'enter');
    expect(whole.world.shot.step).toBe(1);
    expect(whole.world.shot.dial).toBe(false);
  });

  it('on the pad nothing is dialed and clicks are ignored', () => {
    const game = shotGame();
    const w = game.world;
    askQuestion(w, dopeQ(w, 500));
    const log = record(w, ['entryChanged', 'sfx', 'haptic']);
    turn(game, 12);
    expect(w.shot.dial).toBe(false);
    expect(w.shot.clicks).toBe(0);
    expect(w.shot.entry).toBe('');
    expect(log).toEqual([]);
  });

  it('the setting is read when a step is asked, not in the middle of one', () => {
    const game = shotGame();
    const w = game.world;
    askQuestion(w, dopeQ(w, 500));
    w.turrets = true;
    turn(game, 4);
    expect(w.shot.dial).toBe(false);
    typeAngle(game, w.shot.truth.elev);
    tick(game, 'enter');
    waitOut(game, 'flight');
    waitOut(game, 'feedback');
    askQuestion(w, dopeQ(w, 600));
    expect(w.shot.dial).toBe(true);
    expect(w.shot.entry).toBe('0.0');
  });
});

describe('the elevation turret', () => {
  it('starts at zero, with the entry and the readout saying so', () => {
    const s = dialed((g) => dopeQ(g.world, 500)).world.shot;
    expect(s.clicks).toBe(0);
    expect(s.entry).toBe('0.0');
    expect(s.dialed).toBe(0);
  });

  it('follows the clicks: entry, readout and events', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    const w = game.world;
    const log = record(w, ['entryChanged']);
    turn(game, 3);
    expect(w.shot.clicks).toBe(3);
    expect(w.shot.entry).toBe('0.3');
    expect(w.shot.dialed).toBeCloseTo(0.3, 12);
    turn(game, 50);
    expect(w.shot.entry).toBe('5.3');
    expect(w.shot.dialed).toBeCloseTo(5.3, 12);
    turn(game, -1);
    expect(w.shot.entry).toBe('5.2');
    expect(log).toEqual([
      { type: 'entryChanged', data: { text: '0.3', side: 1 } },
      { type: 'entryChanged', data: { text: '5.3', side: 1 } },
      { type: 'entryChanged', data: { text: '5.2', side: 1 } },
    ]);
  });

  it('dials down through zero to its stop, and up to its travel', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    const w = game.world;
    turn(game, -5);
    // Below zero is down: the entry is the amount, the side its direction, the readout signed.
    expect([w.shot.clicks, w.shot.entry, w.shot.side]).toEqual([-5, '0.5', -1]);
    expect(w.shot.dialed).toBeCloseTo(-0.5, 12);
    turn(game, 9);
    expect([w.shot.clicks, w.shot.entry, w.shot.side]).toEqual([4, '0.4', 1]);
    expect(w.shot.dialed).toBeCloseTo(0.4, 12);
    turn(game, -100000);
    expect([w.shot.clicks, w.shot.entry]).toEqual([dialMin('elev', 'mil'), '10.0']);
    // Against the stop nothing turns, so nothing is heard.
    const log = record(w, ['entryChanged', 'sfx']);
    turn(game, -3);
    expect(log).toEqual([]);
    turn(game, 100000);
    expect(w.shot.clicks).toBe(dialMax('elev', 'mil'));
    expect(w.shot.entry).toBe('30.0');
  });

  it('in MOA a click is a quarter minute, and the readout is in mils', () => {
    const game = dialed((g) => dopeQ(g.world, 500), { rifle: moaRifle() });
    const s = game.world.shot;
    expect(s.entry).toBe('0.00');
    turn(game, 53);
    expect(s.entry).toBe('13.25');
    expect(s.dialed).toBeCloseTo(toMils(13.25, 'moa'), 12);
    turn(game, 100000);
    expect(s.entry).toBe('100.00');
  });

  it('the nudge keys are one click each way, and ZERO comes back to zero', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    const s = game.world.shot;
    tick(game, 'right');
    tick(game, 'right');
    expect(s.clicks).toBe(2);
    tick(game, 'left');
    expect(s.clicks).toBe(1);
    // A nudge and a swipe in one tick add up.
    turn(game, 5, 'right');
    expect(s.clicks).toBe(7);
    tick(game, 'back');
    expect(s.clicks).toBe(0);
    expect(s.entry).toBe('0.0');
    expect(s.dialed).toBe(0);
    // And on down past zero.
    tick(game, 'left');
    expect([s.clicks, s.entry, s.side]).toEqual([-1, '0.1', -1]);
    tick(game, 'back');
    expect([s.clicks, s.side, Object.is(s.dialed, 0)]).toEqual([0, 1, true]);
  });

  it('in MOA the stop below zero is 35 minutes', () => {
    const game = dialed((g) => dopeQ(g.world, 500), { rifle: moaRifle() });
    turn(game, -7);
    expect(game.world.shot.entry).toBe('1.75');
    expect(game.world.shot.dialed).toBeCloseTo(-toMils(1.75, 'moa'), 12);
    turn(game, -100000);
    expect(game.world.shot.entry).toBe('35.00');
  });

  it('a come-up dialed down is said as a negative angle; zero is 0, not -0', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    turn(game, -5);
    tick(game, 'enter');
    expect(game.world.shot.said.elev).toBeCloseTo(-0.5, 12);
    expect(game.world.shot.dialed).toBe(game.world.shot.said.elev);
    const zero = dialed((g) => dopeQ(g.world, 500));
    turn(zero, -3);
    turn(zero, 3);
    tick(zero, 'enter');
    expect(Object.is(zero.world.shot.said.elev, 0)).toBe(true);
  });

  it('digits and the point do nothing on a turret', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    turn(game, 12);
    for (const c of ['d5', 'dot', 'd0'] as Cmd[]) tick(game, c);
    expect(game.world.shot.entry).toBe('1.2');
    expect(game.world.shot.phase).toBe('ask');
  });

  it('ZOOM still flips the power', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    tick(game, 'zoom');
    expect(game.world.shot.zoom).toBe(2);
    expect(game.world.shot.clicks).toBe(0);
  });

  it('zero can be sent: a turret is never empty', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    tick(game, 'enter');
    expect(game.world.shot.phase).toBe('flight');
    expect(game.world.shot.said.elev).toBe(0);
  });
});

describe('the windage turret', () => {
  it('dials through zero: the sign is the side', () => {
    const game = dialed((g) => windDopeQ(g.world, 600));
    const w = game.world;
    const log = record(w, ['entryChanged']);
    expect(w.shot.entry).toBe('0.0');
    expect(w.shot.side).toBe(1);
    turn(game, -13);
    expect(w.shot.clicks).toBe(-13);
    expect(w.shot.entry).toBe('1.3');
    expect(w.shot.side).toBe(-1);
    turn(game, 13);
    expect(w.shot.entry).toBe('0.0');
    expect(w.shot.side).toBe(1);
    turn(game, 8);
    expect(w.shot.entry).toBe('0.8');
    expect(w.shot.side).toBe(1);
    expect(log.map((e) => e.data)).toEqual([
      { text: '1.3', side: -1 },
      { text: '0.0', side: 1 },
      { text: '0.8', side: 1 },
    ]);
  });

  it('stops at its travel on both sides', () => {
    const game = dialed((g) => windDopeQ(g.world, 600));
    const s = game.world.shot;
    turn(game, -100000);
    expect(s.clicks).toBe(dialMin('windTyped', 'mil'));
    expect(s.entry).toBe('15.0');
    expect(s.side).toBe(-1);
    turn(game, 100000);
    expect(s.clicks).toBe(dialMax('windTyped', 'mil'));
    expect(s.side).toBe(1);
  });

  it('a hold dialed left is said as a negative angle, and zero left is 0', () => {
    const game = dialed((g) => windDopeQ(g.world, 600, 9));
    const s = game.world.shot;
    expect(s.truth.wind).toBeLessThan(0);
    spinTo(game, Math.round(s.truth.wind / 0.1));
    expect(s.side).toBe(-1);
    tick(game, 'enter');
    expect(s.said.wind).toBeCloseTo(s.truth.wind, 9);
    waitOut(game, 'flight');
    expect(s.grade).toMatchObject({ right: true, hit: true });

    const zero = dialed((g) => windDopeQ(g.world, 600, 9));
    turn(zero, -1);
    turn(zero, 1);
    tick(zero, 'enter');
    expect(Object.is(zero.world.shot.said.wind, 0)).toBe(true);
  });

  it('the wrong side is a miss for that reason', () => {
    const game = dialed((g) => windDopeQ(g.world, 600, 3));
    const s = game.world.shot;
    spinTo(game, -Math.round(s.truth.wind / 0.1));
    tick(game, 'enter');
    waitOut(game, 'flight');
    expect(s.grade).toMatchObject({ right: false, cause: 'windSide' });
  });
});

describe('dialing is typing', () => {
  /** The same question answered both ways with the same number: what was said, and the grade. */
  function both(make: (g: Game) => Question, opts: Opts, clicks: number): void {
    const unit = (opts?.rifle ?? shotGame().world.rifle).scope.unit;
    const a = dialed(make, opts);
    spinTo(a, clicks);
    tick(a, 'enter');
    waitOut(a, 'flight');

    const b = shotGame(opts);
    askQuestion(b.world, make(b));
    for (const ch of dialText(clicks, unit)) tick(b, ch === '.' ? 'dot' : (`d${ch}` as Cmd));
    if (clicks < 0) tick(b, 'left');
    tick(b, 'enter');
    waitOut(b, 'flight');

    const sa = a.world.shot;
    const sb = b.world.shot;
    expect(sa.said).toEqual(sb.said);
    expect(sa.dialed).toBe(sb.dialed);
    expect(sa.grade).toEqual(sb.grade);
    expect(sa.grade).not.toBeNull();
  }

  it('elevation, mil and MOA, right and wrong', () => {
    for (const rifle of [undefined, moaRifle()]) {
      const opts = rifle ? { rifle } : {};
      const unit = rifle ? 'moa' : 'mil';
      const probe = dialed((g) => dopeQ(g.world, 700), opts);
      const right = Math.round(
        Number(formatAngle(probe.world.shot.truth.elev, unit)) / CLICK[unit],
      );
      for (const c of [right, right + 1, right - 1, right + 7, 0]) {
        both((g) => dopeQ(g.world, 700), opts, c);
      }
    }
  });

  it('wind, both sides, mil and MOA', () => {
    for (const rifle of [undefined, moaRifle()]) {
      const opts = rifle ? { rifle } : {};
      for (const clock of [3, 9] as const) {
        const unit = rifle ? 'moa' : 'mil';
        const probe = dialed((g) => windDopeQ(g.world, 800, clock), opts);
        const t = probe.world.shot.truth.wind;
        const right =
          Math.sign(t) * Math.round(Number(formatAngle(Math.abs(t), unit)) / CLICK[unit]);
        for (const c of [right, -right, right + 1, right * 3]) {
          both((g) => windDopeQ(g.world, 800, clock), opts, c);
          both((g) => callQ(g.world, 800, { speed: 7, clock }), opts, c);
        }
      }
    }
  });

  it('the right clicks are a hit, as the pad says of the same number', () => {
    const game = dialed((g) => dopeQ(g.world, 600));
    const s = game.world.shot;
    spinTo(game, Math.round(s.truth.elev / 0.1));
    expect(s.entry).toBe(formatAngle(s.truth.elev, 'mil'));
    tick(game, 'enter');
    expect(s.dialed).toBe(s.said.elev);
    waitOut(game, 'flight');
    expect(s.grade).toMatchObject({ right: true, hit: true, flown: true });
  });
});

describe('clicks heard and felt', () => {
  const clicksOf = (log: ReturnType<typeof record>): { id: string; pitch: number }[] =>
    log.filter((e) => e.type === 'sfx').map((e) => e.data as { id: string; pitch: number });

  it('one click: one sound and one light haptic', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    const log = record(game.world, ['sfx', 'haptic']);
    turn(game, 1);
    expect(log).toEqual([
      { type: 'sfx', data: { id: 'turret', pitch: clickPitch(1) } },
      { type: 'haptic', data: { kind: 'light' } },
    ]);
  });

  it('slow clicks are all heard, and the tenth is the heavy one', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    const log = record(game.world, ['sfx']);
    for (let i = 0; i < 20; i++) {
      turn(game, 1);
      tick(game);
      tick(game);
    }
    const ids = clicksOf(log).map((e) => e.id);
    expect(ids).toHaveLength(20);
    expect(ids.map((id, i) => (id === 'turret_mark' ? i + 1 : 0)).filter(Boolean)).toEqual([
      10, 20,
    ]);
    // Not one note.
    expect(new Set(clicksOf(log).map((e) => e.pitch)).size).toBeGreaterThan(2);
  });

  it('in MOA the heavy click is every whole minute', () => {
    const game = dialed((g) => dopeQ(g.world, 500), { rifle: moaRifle() });
    const log = record(game.world, ['sfx']);
    for (let i = 0; i < 8; i++) {
      turn(game, 1);
      tick(game);
      tick(game);
    }
    expect(clicksOf(log).map((e) => e.id)).toEqual([
      ...['turret', 'turret', 'turret', 'turret_mark'],
      ...['turret', 'turret', 'turret', 'turret_mark'],
    ]);
  });

  it('a fast spin is held to one click per soundGap, with as many haptics', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    const w = game.world;
    const times: number[] = [];
    let haptics = 0;
    w.events.on('sfx', () => times.push(w.time));
    w.events.on('haptic', () => haptics++);
    // A second of spinning at five clicks a tick: 300 clicks.
    for (let i = 0; i < 60; i++) turn(game, 5);
    expect(w.shot.clicks).toBe(300);
    expect(times.length).toBeGreaterThanOrEqual(25);
    expect(times.length).toBeLessThanOrEqual(Math.ceil(1 / TURRET.soundGap));
    expect(haptics).toBe(times.length);
    for (let i = 1; i < times.length; i++) {
      expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(TURRET.soundGap - 1e-9);
    }
    // No stutter either: the gaps are even.
    const gaps = times.slice(1).map((t, i) => Math.round((t - times[i]!) / DT));
    expect(new Set(gaps).size).toBe(1);
  });

  it('a spin past whole numbers sounds them, even when the click on the mark was not heard', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    const log = record(game.world, ['sfx']);
    // Three clicks a tick: the marks at 10 and 20 fall between sounds.
    for (let i = 0; i < 8; i++) turn(game, 3);
    const ids = clicksOf(log).map((e) => e.id);
    expect(ids.filter((id) => id === 'turret_mark')).toHaveLength(2);
    expect(ids.filter((id) => id === 'turret').length).toBeGreaterThan(0);
  });

  it('ZERO lands with the heavy click, and sending sounds like ENTER on the pad', () => {
    const game = dialed((g) => dopeQ(g.world, 500));
    turn(game, 7);
    tick(game);
    tick(game);
    const log = record(game.world, ['sfx']);
    tick(game, 'back');
    tick(game);
    tick(game, 'enter');
    expect(clicksOf(log).map((e) => e.id)).toEqual(['turret_mark', 'key_enter', 'shot', 'flight']);
  });
});
