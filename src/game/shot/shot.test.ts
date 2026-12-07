import { describe, expect, it } from 'vitest';
import { SCOPE_VIEW } from '../../content/grading';
import { LOADS, rifleFromLoad, type LoadPreset } from '../../content/loads';
import { TIMING } from '../../content/timing';
import { clamp } from '../../engine/math';
import { roundToClick, toMils } from '../../optics';
import type { Question } from '../../sim/types';
import type { Game } from '../game';
import { abandonQuestion, askQuestion, impactHits } from './index';
import {
  callQ,
  clickMils,
  clockQ,
  dopeQ,
  drag,
  DT,
  layAim,
  millQ,
  moaRifle,
  readQ,
  record,
  SHOT_EVENTS,
  shotGame,
  tick,
  type,
  typeAngle,
  wait,
  waitOut,
  wholeQ,
  windDopeQ,
} from './testkit';

/** Asks `make(world)` in a fresh game. */
function asked(make: (g: Game) => Question, opts: Parameters<typeof shotGame>[0] = {}): Game {
  const game = shotGame(opts);
  askQuestion(game.world, make(game));
  return game;
}

/** Sends `enter`, then lets a flight (if there is one) land. */
function send(game: Game): void {
  tick(game, 'enter');
  waitOut(game, 'flight');
}

describe('asking', () => {
  it('sets up the question and says so', () => {
    const game = shotGame();
    const w = game.world;
    const log = record(w, SHOT_EVENTS);
    const q = { ...dopeQ(w, 500), zoom: 2 as const };
    askQuestion(w, q);
    const s = w.shot;
    expect(s.phase).toBe('ask');
    expect(s.q).toBe(q);
    expect(s.step).toBe(0);
    expect(s.entry).toBe('');
    expect(s.side).toBe(1);
    expect(s.zoom).toBe(2);
    expect(Number.isNaN(s.said.elev) && Number.isNaN(s.said.wind)).toBe(true);
    expect(s.truth.elev).toBe(roundToClick(w.solver.at(500).elev, 'mil'));
    expect(Math.abs(s.aimX)).toBeLessThanOrEqual(SCOPE_VIEW.startOff);
    expect(Math.abs(s.aimY)).toBeLessThanOrEqual(SCOPE_VIEW.startOff);
    expect(s.aimX !== 0 || s.aimY !== 0).toBe(true);
    expect(log).toEqual([
      { type: 'questionAsked', data: { kind: 'dope', items: [0] } },
      { type: 'zoomChanged', data: { zoom: 2 } },
      { type: 'stepAsked', data: { step: 'elev', index: 0 } },
    ]);
  });

  it('is ignored unless the shot is idle', () => {
    const game = asked((g) => dopeQ(g.world, 500));
    const first = game.world.shot.q;
    askQuestion(game.world, dopeQ(game.world, 800));
    expect(game.world.shot.q).toBe(first);
  });

  it('does nothing while the string is not in play', () => {
    const game = asked((g) => dopeQ(g.world, 500));
    game.world.phase = 'over';
    type(game, '12');
    expect(game.world.shot.entry).toBe('');
    expect(game.world.shot.phaseT).toBe(0);
  });
});

describe('typing', () => {
  it('angles in mils take one decimal and five characters', () => {
    const game = asked((g) => dopeQ(g.world, 500));
    const w = game.world;
    const log = record(w, ['entryChanged', 'sfx']);
    type(game, '5.8');
    expect(w.shot.entry).toBe('5.8');
    type(game, '3.');
    expect(w.shot.entry).toBe('5.8');
    tick(game, 'back');
    tick(game, 'back');
    expect(w.shot.entry).toBe('5');
    expect(log).toEqual([
      { type: 'entryChanged', data: { text: '5', side: 1 } },
      { type: 'sfx', data: { id: 'key' } },
      { type: 'entryChanged', data: { text: '5.', side: 1 } },
      { type: 'sfx', data: { id: 'key' } },
      { type: 'entryChanged', data: { text: '5.8', side: 1 } },
      { type: 'sfx', data: { id: 'key' } },
      { type: 'entryChanged', data: { text: '5.', side: 1 } },
      { type: 'sfx', data: { id: 'key_back' } },
      { type: 'entryChanged', data: { text: '5', side: 1 } },
      { type: 'sfx', data: { id: 'key_back' } },
    ]);
  });

  it('angles in MOA take two decimals', () => {
    const game = asked((g) => dopeQ(g.world, 500), { rifle: moaRifle() });
    type(game, '12.255');
    expect(game.world.shot.entry).toBe('12.25');
  });

  it('a range is a whole number of at most four digits', () => {
    const game = asked((g) => millQ(g.world, 'ipsc', 585));
    type(game, '5.85123');
    expect(game.world.shot.entry).toBe('5851');
  });

  it('the side keys pick a typed wind’s side, and an elevation’s direction', () => {
    const wind = asked((g) => windDopeQ(g.world, 600, 9));
    const log = record(wind.world, ['entryChanged']);
    tick(wind, 'right');
    expect(log.length).toBe(0);
    tick(wind, 'left');
    expect(wind.world.shot.side).toBe(-1);
    expect(log).toEqual([{ type: 'entryChanged', data: { text: '', side: -1 } }]);
    // On an elevation `left` is down and `right` is up.
    const dope = asked((g) => dopeQ(g.world, 600));
    const dlog = record(dope.world, ['entryChanged']);
    tick(dope, 'right');
    expect(dlog.length).toBe(0);
    tick(dope, 'left');
    expect(dope.world.shot.side).toBe(-1);
    expect(dlog).toEqual([{ type: 'entryChanged', data: { text: '', side: -1 } }]);
    tick(dope, 'right');
    expect(dope.world.shot.side).toBe(1);
    // A range and a reading have neither.
    for (const make of [
      (g: Game) => millQ(g.world, 'ipsc', 500),
      (g: Game) => readQ(g.world, 'ipsc', 500),
    ]) {
      const other = asked(make);
      tick(other, 'left');
      expect(other.world.shot.side).toBe(1);
    }
  });

  it('an elevation typed down is said as a negative angle, and one typed up as before', () => {
    for (const rifle of [undefined, moaRifle()]) {
      const down = asked((g) => dopeQ(g.world, 600), rifle ? { rifle } : {});
      const unit = down.world.rifle.scope.unit;
      type(down, unit === 'mil' ? '0.5' : '1.75');
      tick(down, 'left');
      tick(down, 'enter');
      expect(down.world.shot.said.elev).toBeCloseTo(-toMils(unit === 'mil' ? 0.5 : 1.75, unit), 12);
      expect(down.world.shot.dialed).toBe(down.world.shot.said.elev);
    }
    const zero = asked((g) => dopeQ(g.world, 600));
    tick(zero, 'left');
    type(zero, '0');
    tick(zero, 'enter');
    expect(Object.is(zero.world.shot.said.elev, 0)).toBe(true);
  });

  it('a new question starts up again', () => {
    const game = asked((g) => dopeQ(g.world, 600));
    tick(game, 'left');
    type(game, '9');
    tick(game, 'enter');
    waitOut(game, 'flight');
    waitOut(game, 'feedback');
    askQuestion(game.world, dopeQ(game.world, 600));
    expect(game.world.shot.side).toBe(1);
  });

  it('enter needs something typed', () => {
    const game = asked((g) => dopeQ(g.world, 500));
    const log = record(game.world, ['stepAnswered', 'sfx']);
    tick(game, 'enter');
    expect(game.world.shot.phase).toBe('ask');
    expect(log.length).toBe(0);
  });

  it('option keys mean nothing on a typed step, nor digits on a choice', () => {
    const typed = asked((g) => dopeQ(g.world, 500));
    tick(typed, 'opt1');
    expect(typed.world.shot.phase).toBe('ask');
    const choice = asked((g) => clockQ(g.world, 4));
    type(choice, '3');
    tick(choice, 'enter');
    expect(choice.world.shot.entry).toBe('');
    expect(choice.world.shot.step).toBe(0);
  });
});

describe('dope', () => {
  it('the card value hits', () => {
    const game = asked((g) => dopeQ(g.world, 600));
    const s = game.world.shot;
    typeAngle(game, s.truth.elev);
    tick(game, 'enter');
    expect(s.phase).toBe('flight');
    expect(s.said.elev).toBeCloseTo(s.truth.elev, 9);
    expect(s.dialed).toBe(s.said.elev);
    expect(s.aimX).toBe(0);
    expect(s.aimY).toBe(0);
    waitOut(game, 'flight');
    expect(s.phase).toBe('feedback');
    expect(s.grade).toMatchObject({ right: true, hit: true, flown: true, cause: null });
  });

  it('one click off is right, two is wrong, in mils and in MOA', () => {
    for (const rifle of [undefined, moaRifle()]) {
      for (const [clicks, right] of [
        [1, true],
        [-1, true],
        [2, false],
        [-2, false],
      ] as const) {
        const game = asked((g) => dopeQ(g.world, 700), rifle ? { rifle } : {});
        const s = game.world.shot;
        typeAngle(game, s.truth.elev + clicks * clickMils(game.world));
        send(game);
        expect(s.grade?.right, `${rifle ? 'moa' : 'mil'} ${clicks}`).toBe(right);
        expect(s.grade?.cause).toBe(right ? null : 'elev');
      }
    }
  });

  it('a MOA scope converts what is typed', () => {
    const game = asked((g) => dopeQ(g.world, 500), { rifle: moaRifle() });
    const log = record(game.world, ['stepAnswered']);
    type(game, '10.25');
    tick(game, 'enter');
    expect(game.world.shot.said.elev).toBeCloseTo(toMils(10.25, 'moa'), 12);
    expect(log[0]?.data).toMatchObject({ step: 'elev' });
    expect((log[0]?.data as { value: number }).value).toBeCloseTo(toMils(10.25, 'moa'), 12);
  });

  it('too little elevation lands low, too much high', () => {
    const low = asked((g) => dopeQ(g.world, 600));
    typeAngle(low, low.world.shot.truth.elev - 0.5);
    send(low);
    expect(low.world.shot.grade?.impactY).toBeCloseTo(-0.5, 9);
    expect(low.world.shot.grade?.impactX).toBe(0);
    const high = asked((g) => dopeQ(g.world, 600));
    typeAngle(high, high.world.shot.truth.elev + 0.5);
    send(high);
    expect(high.world.shot.grade?.impactY).toBeCloseTo(0.5, 9);
  });
});

describe('typed wind', () => {
  it('windDope: the reference hold on the right side hits', () => {
    for (const clock of [3, 9] as const) {
      const game = asked((g) => windDopeQ(g.world, 800, clock));
      const s = game.world.shot;
      expect(Math.sign(s.truth.wind)).toBe(clock === 3 ? 1 : -1);
      if (clock === 9) tick(game, 'left');
      typeAngle(game, s.truth.wind);
      tick(game, 'enter');
      expect(s.said.wind).toBeCloseTo(s.truth.wind, 9);
      expect(s.dialed).toBe(s.truth.elev);
      expect(s.aimX).toBeCloseTo(s.truth.wind, 9);
      waitOut(game, 'flight');
      expect(s.grade).toMatchObject({ right: true, cause: null });
    }
  });

  it('windDope: two clicks off misses', () => {
    const game = asked((g) => windDopeQ(g.world, 800, 3));
    const s = game.world.shot;
    typeAngle(game, s.truth.wind + 0.2);
    send(game);
    expect(s.grade).toMatchObject({ right: false, cause: 'wind' });
  });

  it('call: the wrong side is wrong even with the right amount', () => {
    const game = asked((g) => callQ(g.world, 700, { speed: 12, clock: 3 }));
    const s = game.world.shot;
    tick(game, 'left');
    typeAngle(game, s.truth.wind);
    send(game);
    expect(s.said.wind).toBeCloseTo(-s.truth.wind, 9);
    expect(s.grade).toMatchObject({ right: false, hit: false, cause: 'windSide' });
    expect(s.grade?.impactX).toBeCloseTo(-2 * s.truth.wind, 9);
  });

  it('call: right inside the tolerance; holding too far right lands right', () => {
    const near = asked((g) => callQ(g.world, 700, { speed: 12, clock: 3 }));
    typeAngle(near, near.world.shot.truth.wind + 0.2);
    send(near);
    expect(near.world.shot.grade?.right).toBe(true);
    const far = asked((g) => callQ(g.world, 700, { speed: 12, clock: 3 }));
    typeAngle(far, far.world.shot.truth.wind + 0.6);
    send(far);
    expect(far.world.shot.grade).toMatchObject({ right: false, cause: 'wind' });
    expect(far.world.shot.grade?.impactX).toBeCloseTo(0.6, 9);
    expect(far.world.shot.grade?.impactY).toBe(0);
  });
});

describe('read, mill and clock are graded at once', () => {
  it('read', () => {
    const game = asked((g) => readQ(g.world, 'ipsc', 500));
    const log = record(game.world, ['shotFired', 'sfx']);
    const s = game.world.shot;
    typeAngle(game, s.truth.reading);
    tick(game, 'enter');
    expect(s.phase).toBe('feedback');
    expect(s.grade).toMatchObject({ right: true, flown: false, hit: false });
    expect(log.at(-1)).toEqual({ type: 'sfx', data: { id: 'right' } });
    expect(log.some((e) => e.type === 'shotFired')).toBe(false);

    const wrong = asked((g) => readQ(g.world, 'ipsc', 500, 'w'));
    const wlog = record(wrong.world, ['sfx']);
    typeAngle(wrong, wrong.world.shot.truth.reading + 0.3);
    tick(wrong, 'enter');
    expect(wrong.world.shot.grade).toMatchObject({ right: false, cause: 'reading' });
    expect(wlog.at(-1)).toEqual({ type: 'sfx', data: { id: 'wrong' } });
  });

  it('read in MOA: the same window', () => {
    const game = asked((g) => readQ(g.world, 'ipsc', 500), { rifle: moaRifle() });
    typeAngle(game, game.world.shot.truth.reading);
    tick(game, 'enter');
    expect(game.world.shot.grade?.right).toBe(true);
  });

  it('mill', () => {
    const game = asked((g) => millQ(g.world, 'ipsc66', 585));
    type(game, '570');
    tick(game, 'enter');
    expect(game.world.shot.said.range).toBe(570);
    expect(game.world.shot.grade).toMatchObject({ right: true, flown: false });
    const wrong = asked((g) => millQ(g.world, 'ipsc66', 585));
    type(wrong, '520');
    tick(wrong, 'enter');
    expect(wrong.world.shot.grade).toMatchObject({ right: false, cause: 'range' });
  });

  it('clock: the value, then the hold', () => {
    const game = asked((g) => clockQ(g.world, 4));
    const log = record(game.world, ['stepAsked', 'stepAnswered']);
    const s = game.world.shot;
    tick(game, 'opt2');
    expect(s.step).toBe(1);
    expect(s.phase).toBe('ask');
    tick(game, 'opt3');
    expect(s.phase).toBe('ask');
    tick(game, 'opt1');
    expect(s.said).toMatchObject({ clockValue: 2, clockHold: 1 });
    expect(s.grade).toMatchObject({ right: true, flown: false });
    expect(log).toEqual([
      { type: 'stepAnswered', data: { step: 'clockValue', value: 2 } },
      { type: 'stepAsked', data: { step: 'clockHold', index: 1 } },
      { type: 'stepAnswered', data: { step: 'clockHold', value: 1 } },
    ]);
  });

  it('clock: left is option 0', () => {
    const game = asked((g) => clockQ(g.world, 8));
    tick(game, 'opt2');
    tick(game, 'opt0');
    expect(game.world.shot.said.clockHold).toBe(-1);
    expect(game.world.shot.grade?.right).toBe(true);
    const wrong = asked((g) => clockQ(g.world, 8));
    tick(wrong, 'opt2');
    tick(wrong, 'opt1');
    expect(wrong.world.shot.grade).toMatchObject({ right: false, cause: 'clockHold' });
  });

  it('clock at 12: NONE skips the hold', () => {
    const game = asked((g) => clockQ(g.world, 12));
    const log = record(game.world, ['stepAsked']);
    tick(game, 'opt0');
    const s = game.world.shot;
    expect(s.phase).toBe('feedback');
    expect(s.said).toMatchObject({ clockValue: 0, clockHold: 0 });
    expect(s.grade?.right).toBe(true);
    expect(log.length).toBe(0);
    expect(s.q?.steps[s.step]).toBe('clockValue');
  });

  it('clock: NONE when it is not is wrong at once; a value at 12 is asked its hold and is wrong', () => {
    const game = asked((g) => clockQ(g.world, 4));
    tick(game, 'opt0');
    const s = game.world.shot;
    expect(s.phase).toBe('feedback');
    expect(s.grade).toMatchObject({ right: false, cause: 'clockValue' });
    expect(Number.isNaN(s.said.clockHold)).toBe(true);

    const noon = asked((g) => clockQ(g.world, 12));
    tick(noon, 'opt1');
    expect(noon.world.shot.phase).toBe('ask');
    tick(noon, 'opt0');
    expect(noon.world.shot.grade).toMatchObject({ right: false, cause: 'clockValue' });
  });
});

describe('the whole shot', () => {
  const wind = { speed: 15, clock: 3 };

  /** Says `range`, lays the reticle at `(holdX, aimY)` and sends it. */
  function shoot(game: Game, range: number, holdX: number, aimY = 0): void {
    type(game, String(range));
    tick(game, 'enter');
    expect(game.world.shot.step).toBe(1);
    layAim(game, holdX, aimY);
    send(game);
  }

  it('a 3% range error still hits a full IPSC at 400', () => {
    const game = asked((g) => wholeQ(g.world, 'ipsc', 400, wind));
    const w = game.world;
    const s = w.shot;
    shoot(game, 412, s.truth.wind);
    expect(s.said.range).toBe(412);
    expect(s.said.wind).toBeCloseTo(s.truth.wind, 9);
    expect(s.dialed).toBe(roundToClick(w.solver.at(412).elev, 'mil'));
    expect(s.grade).toMatchObject({ right: true, hit: true, flown: true });
    expect(s.grade?.impactY).toBeCloseTo(s.dialed - s.truth.elev, 9);
    expect(s.grade?.items).toEqual([
      { item: 0, right: true },
      { item: 1, right: true },
    ]);
  });

  it('a 12% range error loses the milling item, and misses where the plate is small', () => {
    // On a full IPSC at 400 the come-up changes too little for 12% to leave the steel:
    // the impact is still the grade, and only the milling item is wrong.
    const tall = asked((g) => wholeQ(g.world, 'ipsc', 400, wind));
    const st = tall.world.shot;
    shoot(tall, 448, st.truth.wind);
    expect(st.grade?.items[0]?.right).toBe(false);
    expect(st.grade?.right).toBe(st.q ? impactHits(st.q, 0, st.dialed - st.truth.elev) : null);

    const small = asked((g) => wholeQ(g.world, 'ipsc66', 800, wind));
    const ss = small.world.shot;
    shoot(small, 704, ss.truth.wind);
    expect(ss.grade).toMatchObject({ right: false, hit: false, cause: 'range' });
    expect(ss.grade?.impactY).toBeLessThan(-(ss.q?.plateH ?? 0) / 2);
    expect(ss.grade?.items).toEqual([
      { item: 0, right: false },
      { item: 1, right: true },
    ]);
  });

  it('a perfect range with the wind held on the wrong side', () => {
    const game = asked((g) => wholeQ(g.world, 'ipsc', 400, wind));
    const s = game.world.shot;
    shoot(game, 400, -s.truth.wind);
    expect(s.grade).toMatchObject({ right: false, cause: 'windSide' });
    expect(s.grade?.impactX).toBeCloseTo(-2 * s.truth.wind, 9);
    expect(s.grade?.items).toEqual([
      { item: 0, right: true },
      { item: 1, right: false },
    ]);
  });

  it('the vertical aim is used, and the aim stays where it was laid', () => {
    const game = asked((g) => wholeQ(g.world, 'ipsc', 400, wind));
    const s = game.world.shot;
    shoot(game, 400, s.truth.wind, 2);
    expect(s.aimY).toBeCloseTo(2, 9);
    expect(s.grade?.right).toBe(false);
    expect(s.grade?.impactY).toBeCloseTo(2, 9);
    expect(s.grade?.impactX).toBeCloseTo(0, 9);
  });

  it('digits mean nothing on the hold step', () => {
    const game = asked((g) => wholeQ(g.world, 'ipsc', 400, wind));
    type(game, '400');
    tick(game, 'enter');
    type(game, '12');
    tick(game, 'left');
    expect(game.world.shot.entry).toBe('');
    expect(game.world.shot.side).toBe(1);
  });
});

describe('the aim', () => {
  it('moves against the finger and with it vertically', () => {
    const game = asked((g) => readQ(g.world, 'ipsc', 500));
    const s = game.world.shot;
    const x = s.aimX;
    const y = s.aimY;
    drag(game, SCOPE_VIEW.pxPerMil, 0);
    expect(s.aimX).toBeCloseTo(x - 1, 9);
    expect(s.aimY).toBeCloseTo(y, 9);
    drag(game, 0, SCOPE_VIEW.pxPerMil);
    expect(s.aimY).toBeCloseTo(y + 1, 9);
  });

  it('moves half as far per pixel at high power', () => {
    const game = asked((g) => readQ(g.world, 'ipsc', 500));
    const s = game.world.shot;
    tick(game, 'zoom');
    const x = s.aimX;
    drag(game, -SCOPE_VIEW.pxPerMil, 0);
    expect(s.aimX).toBeCloseTo(x + 0.5, 9);
  });

  it('clamps, and zoom clamps again and says so', () => {
    const game = asked((g) => readQ(g.world, 'ipsc', 500));
    const s = game.world.shot;
    const log = record(game.world, ['zoomChanged', 'sfx']);
    drag(game, -1000, 1000);
    expect(s.aimX).toBe(SCOPE_VIEW.aimLimit);
    expect(s.aimY).toBe(SCOPE_VIEW.aimLimit);
    drag(game, 1000, -1000);
    expect(s.aimX).toBe(-SCOPE_VIEW.aimLimit);
    expect(s.aimY).toBe(-SCOPE_VIEW.aimLimit);
    tick(game, 'zoom');
    expect(s.zoom).toBe(2);
    expect(s.aimX).toBe(-SCOPE_VIEW.aimLimit / 2);
    expect(s.aimY).toBe(-SCOPE_VIEW.aimLimit / 2);
    tick(game, 'zoom');
    expect(s.zoom).toBe(1);
    expect(s.aimX).toBe(-SCOPE_VIEW.aimLimit / 2);
    expect(log).toEqual([
      { type: 'zoomChanged', data: { zoom: 2 } },
      { type: 'sfx', data: { id: 'zoom' } },
      { type: 'zoomChanged', data: { zoom: 1 } },
      { type: 'sfx', data: { id: 'zoom' } },
    ]);
  });

  it('does not move once the shot is away', () => {
    const game = asked((g) => dopeQ(g.world, 1000));
    typeAngle(game, game.world.shot.truth.elev);
    tick(game, 'enter');
    drag(game, 50, 50);
    tick(game, 'zoom');
    expect(game.world.shot.aimX).toBe(0);
    expect(game.world.shot.aimY).toBe(0);
    expect(game.world.shot.zoom).toBe(1);
  });
});

describe('flight', () => {
  function flightOf(game: Game): { tof: number; ticks: number } {
    const s = game.world.shot;
    typeAngle(game, s.truth.elev);
    tick(game, 'enter');
    expect(s.phase).toBe('flight');
    return { tof: s.tof, ticks: waitOut(game, 'flight') };
  }

  it('lasts the time of flight', () => {
    const game = asked((g) => dopeQ(g.world, 800));
    const real = game.world.solver.at(800).tof;
    expect(real).toBeGreaterThan(TIMING.flightMin);
    expect(real).toBeLessThan(TIMING.flightMax);
    const f = flightOf(game);
    expect(f.tof).toBe(real);
    expect(Math.abs(f.ticks * DT - real)).toBeLessThanOrEqual(DT);
  });

  it('is never shorter than the least or longer than the most', () => {
    const near = asked((g) => dopeQ(g.world, 100));
    expect(near.world.solver.at(100).tof).toBeLessThan(TIMING.flightMin);
    const n = flightOf(near);
    expect(n.tof).toBe(TIMING.flightMin);
    expect(n.ticks).toBe(Math.round(TIMING.flightMin / DT));

    const slow = rifleFromLoad(LOADS[3] as LoadPreset);
    const far = asked((g) => dopeQ(g.world, 1200), { rifle: slow });
    const real = far.world.solver.at(1200).tof;
    const f = flightOf(far);
    expect(f.tof).toBe(clamp(real, TIMING.flightMin, TIMING.flightMax));
    expect(real).toBeGreaterThan(TIMING.flightMax);
    expect(f.ticks).toBe(Math.round(TIMING.flightMax / DT));
  });

  it('is heard: the shot, the flight, then steel late by the speed of sound, or dirt', () => {
    const game = asked((g) => dopeQ(g.world, 600));
    const log = record(game.world, ['sfx']);
    typeAngle(game, game.world.shot.truth.elev);
    log.length = 0;
    send(game);
    expect(log.map((e) => (e.data as { id: string }).id)).toEqual([
      'key_enter',
      'shot',
      'flight',
      'steel',
    ]);
    expect((log[3]?.data as { delay: number }).delay).toBeCloseTo(600 * TIMING.soundPerYard, 9);

    const far = asked((g) => dopeQ(g.world, 1200));
    const flog = record(far.world, ['sfx']);
    typeAngle(far, far.world.shot.truth.elev);
    send(far);
    expect((flog.at(-1)?.data as { delay: number }).delay).toBe(TIMING.soundMax);

    const miss = asked((g) => dopeQ(g.world, 600));
    const mlog = record(miss.world, ['sfx']);
    typeAngle(miss, miss.world.shot.truth.elev + 1);
    send(miss);
    expect(mlog.at(-1)?.data).toEqual({ id: 'dirt' });
  });
});

describe('feedback', () => {
  function graded(right: boolean): Game {
    const game = asked((g) => millQ(g.world, 'ipsc', 500));
    type(game, right ? '500' : '300');
    tick(game, 'enter');
    expect(game.world.shot.phase).toBe('feedback');
    return game;
  }

  it('a right answer shows for its time and nothing skips it', () => {
    const game = graded(true);
    const log = record(game.world, ['questionOver']);
    const s = game.world.shot;
    tick(game, 'next');
    tick(game, 'enter');
    expect(s.phase).toBe('feedback');
    const ticks = 2 + waitOut(game, 'feedback');
    expect(ticks).toBe(Math.round(TIMING.feedbackRight / DT));
    expect(s.phase).toBe('idle');
    expect(s.count).toBe(1);
    expect(s.q).not.toBeNull();
    expect(log).toEqual([{ type: 'questionOver', data: { right: true } }]);
  });

  it('a wrong one can be skipped, but not at once', () => {
    const game = graded(false);
    const s = game.world.shot;
    wait(game, TIMING.feedbackWrongMin - 0.1);
    tick(game, 'next');
    tick(game, 'enter');
    expect(s.phase).toBe('feedback');
    wait(game, 0.2);
    tick(game, 'd5');
    expect(s.phase).toBe('feedback');
    tick(game, 'next');
    expect(s.phase).toBe('idle');
    expect(s.count).toBe(1);

    const other = graded(false);
    wait(other, TIMING.feedbackWrongMin + 0.1);
    tick(other, 'enter');
    expect(other.world.shot.phase).toBe('idle');
  });

  it('a wrong one ends by itself', () => {
    const game = graded(false);
    const log = record(game.world, ['questionOver']);
    const ticks = waitOut(game, 'feedback');
    expect(ticks).toBe(Math.round(TIMING.feedbackWrongMax / DT));
    expect(log).toEqual([{ type: 'questionOver', data: { right: false } }]);
  });

  it('the next question can be asked as soon as it is over', () => {
    const game = graded(true);
    waitOut(game, 'feedback');
    const w = game.world;
    const last = w.shot.grade;
    askQuestion(w, dopeQ(w, 300));
    expect(w.shot.phase).toBe('ask');
    expect(w.shot.entry).toBe('');
    expect(Number.isNaN(w.shot.said.range)).toBe(true);
    // The last grade stays on show until the next one.
    expect(w.shot.grade).toBe(last);
    expect(last?.said.range).toBe(500);
  });
});

describe('abandonQuestion', () => {
  it('grades the question wrong on time, and it runs out like a wrong answer', () => {
    const game = asked((g) => wholeQ(g.world, 'ipsc', 400, { speed: 10, clock: 9 }));
    const w = game.world;
    const log = record(w, [...SHOT_EVENTS, 'sfx']);
    type(game, '400');
    tick(game, 'enter');
    log.length = 0;
    abandonQuestion(w);
    expect(w.shot.phase).toBe('feedback');
    expect(w.shot.grade).toMatchObject({ right: false, cause: 'time', flown: false, hit: false });
    expect(log).toEqual([
      {
        type: 'questionGraded',
        data: {
          kind: 'whole',
          right: false,
          cause: 'time',
          items: [
            { item: 0, right: false },
            { item: 1, right: false },
          ],
          flown: false,
        },
      },
      { type: 'sfx', data: { id: 'wrong' } },
    ]);
    wait(game, TIMING.feedbackWrongMin + 0.1);
    tick(game, 'next');
    expect(w.shot.phase).toBe('idle');
    expect(log.at(-1)).toEqual({ type: 'questionOver', data: { right: false } });
  });

  it('only while a step is waiting', () => {
    const idle = shotGame();
    abandonQuestion(idle.world);
    expect(idle.world.shot.grade).toBeNull();
    const flying = asked((g) => dopeQ(g.world, 900));
    typeAngle(flying, flying.world.shot.truth.elev);
    tick(flying, 'enter');
    abandonQuestion(flying.world);
    expect(flying.world.shot.phase).toBe('flight');
    waitOut(flying, 'flight');
    abandonQuestion(flying.world);
    expect(flying.world.shot.grade?.right).toBe(true);
  });
});

describe('one question, start to finish', () => {
  function play(seed: string): { log: ReturnType<typeof record>; game: Game } {
    const game = shotGame({ seed });
    const w = game.world;
    const log = record(w, [...SHOT_EVENTS, 'sfx']);
    askQuestion(w, wholeQ(w, 'ipsc', 500, { speed: 8, clock: 2 }));
    tick(game, 'zoom');
    type(game, '505');
    tick(game, 'enter');
    drag(game, -6, 3);
    send(game);
    waitOut(game, 'feedback');
    askQuestion(w, clockQ(w, 7));
    tick(game, 'opt1');
    tick(game, 'opt0');
    waitOut(game, 'feedback');
    return { log, game };
  }

  it('emits every shot event, in order', () => {
    const game = shotGame();
    const w = game.world;
    const log = record(w, SHOT_EVENTS);
    askQuestion(w, callQ(w, 600, { speed: 10, clock: 9 }));
    const t = w.shot.truth;
    tick(game, 'zoom');
    tick(game, 'left');
    typeAngle(game, t.wind);
    send(game);
    waitOut(game, 'feedback');
    expect(log.map((e) => e.type)).toEqual([
      'questionAsked',
      'zoomChanged',
      'stepAsked',
      'zoomChanged',
      'entryChanged',
      ...Array.from(String(Math.abs(t.wind).toFixed(1)), () => 'entryChanged'),
      'stepAnswered',
      'shotFired',
      'shotLanded',
      'questionGraded',
      'questionOver',
    ]);
    const by = (type: string) => log.find((e) => e.type === type)?.data;
    expect(by('stepAnswered')).toMatchObject({ step: 'windTyped' });
    expect((by('stepAnswered') as { value: number }).value).toBeCloseTo(t.wind, 9);
    expect(by('shotFired')).toEqual({ tof: w.shot.tof, range: 600 });
    expect(by('shotLanded')).toMatchObject({ hit: true, range: 600 });
    expect(by('questionGraded')).toEqual({
      kind: 'call',
      right: true,
      cause: null,
      items: [{ item: 0, right: true }],
      flown: true,
    });
    expect(new Set(log.map((e) => e.type))).toEqual(new Set(SHOT_EVENTS));
  });

  it('is deterministic for a seed, and the seed sets where the aim starts', () => {
    const a = play('alpha');
    const b = play('alpha');
    const c = play('beta');
    expect(JSON.stringify(a.log)).toBe(JSON.stringify(b.log));
    expect(a.game.world.shot.count).toBe(2);
    expect(a.game.world.tick).toBe(b.game.world.tick);
    expect(JSON.stringify(a.log)).not.toBe(JSON.stringify(c.log));
  });
});
