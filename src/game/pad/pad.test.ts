import { describe, expect, it } from 'vitest';
import { CLOCK_VALUE_NAMES, SCOPE_VIEW } from '../../content/grading';
import { DEFAULT_RIFLE } from '../../content/loads';
import { TIMING } from '../../content/timing';
import { formatAngle, toUnit } from '../../optics';
import type { AngleUnit, Cmd, LessonKind, Rifle, UnitSystem } from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { PAD_KEY_H, PAD_SIDE_CMD, padLayout, type PadKey } from '../../ui/pad';
import { stageShot, type Fixture } from './fixtures';
import {
  cmdAt,
  cmdForKey,
  cmdForKeyIn,
  padEntry,
  padMode,
  padModule,
  padPressed,
  turretAt,
  turretLive,
} from './index';

const rifle = (unit: AngleUnit, system: UnitSystem): Rifle => ({
  ...DEFAULT_RIFLE,
  system,
  ...(system === 'metric' ? { mv: 826, sightHeight: 5, temp: 15, pressure: 1013 } : {}),
  scope: { unit, plane: 'ffp', pattern: unit === 'mil' ? 'miltree' : 'moatree' },
});

function world(
  kind: LessonKind = 'test',
  unit: AngleUnit = 'mil',
  system: UnitSystem = 'imperial',
): World {
  const w = createWorld({ lessonId: `u1-${kind}`, rifle: rifle(unit, system) });
  padModule.init?.(w);
  return w;
}

function staged(f: Fixture, kind: LessonKind = 'test'): World {
  const w = world(kind);
  stageShot(w, f);
  return w;
}

const key = (w: World, cmd: Cmd): PadKey => {
  const k = padMode(w).keys.find((q) => q.cmd === cmd);
  if (!k) throw new Error(`no key ${cmd}`);
  return k;
};
const tap = (w: World, cmd: Cmd): Cmd | null => {
  const k = key(w, cmd);
  return cmdAt(w, k.x + k.w / 2, k.y + k.h / 2);
};
const cmds = (w: World): Cmd[] => padMode(w).keys.map((k) => k.cmd);
const disabled = (w: World): Cmd[] => [...padMode(w).disabled].sort();
const DIGITS: Cmd[] = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'];
const sorted = (c: Cmd[]): Cmd[] => [...c].sort();
const PAST = TIMING.feedbackWrongMin + 0.01;

describe('the mode for each step', () => {
  it('typed steps get the number layout with ENTER', () => {
    for (const kind of ['dope', 'windDope', 'read', 'mill', 'call'] as const) {
      const m = padMode(staged({ kind }));
      expect(m.keys).toHaveLength(16);
      expect(m.options).toBe(0);
      expect(m.enterLabel).toBe('ENTER');
    }
  });

  it('clockValue shows NONE, HALF, MOST, FULL', () => {
    const w = staged({ kind: 'clock' });
    expect(padMode(w).kind).toBe('clockValue');
    expect(cmds(w)).toEqual(['opt0', 'opt1', 'opt2', 'opt3', 'card', 'zoom']);
    expect(
      padMode(w)
        .keys.slice(0, 4)
        .map((k) => k.label),
    ).toEqual([...CLOCK_VALUE_NAMES]);
  });

  it('clockHold shows HOLD LEFT, HOLD RIGHT', () => {
    const w = staged({ kind: 'clock', step: 1 });
    expect(cmds(w)).toEqual(['opt0', 'opt1', 'card', 'zoom']);
    expect(
      padMode(w)
        .keys.slice(0, 2)
        .map((k) => k.label),
    ).toEqual(['HOLD LEFT', 'HOLD RIGHT']);
  });

  it('windHold keeps only SEND and ZOOM', () => {
    const w = staged({ kind: 'whole', step: 1 });
    expect(padMode(w).enterLabel).toBe('SEND');
    expect(disabled(w)).toEqual(sorted([...DIGITS, 'dot', 'back', PAD_SIDE_CMD, 'card']));
    expect(tap(w, 'enter')).toBe('enter');
    expect(tap(w, 'zoom')).toBe('zoom');
  });

  it('flight, idle and a right feedback have nothing live', () => {
    const waits: Fixture[] = [
      { kind: 'dope', phase: 'flight' },
      { kind: 'dope', phase: 'idle' },
      { kind: 'dope', phase: 'feedback', phaseT: 5 },
      { kind: 'dope', phase: 'feedback', cause: 'elev', phaseT: TIMING.feedbackWrongMin - 0.01 },
    ];
    for (const f of waits) {
      const m = padMode(staged(f));
      expect(m.keys).toHaveLength(16);
      expect(m.live.size).toBe(0);
      expect(m.enterLabel).toBe('ENTER');
    }
  });

  it('a wrong feedback past its minimum has NEXT and nothing else', () => {
    const w = staged({ kind: 'dope', phase: 'feedback', cause: 'elev', phaseT: PAST });
    expect(padMode(w).enterLabel).toBe('NEXT');
    expect([...padMode(w).live]).toEqual(['enter']);
  });

  it('is rebuilt when the step or phase changes, and not otherwise', () => {
    const w = staged({ kind: 'clock' });
    const a = padMode(w);
    expect(padMode(w)).toBe(a);
    w.shot.entry = '5';
    w.shot.phaseT = 3;
    expect(padMode(w)).toBe(a);
    w.shot.step = 1;
    const b = padMode(w);
    expect(b).not.toBe(a);
    w.shot.phase = 'feedback';
    expect(padMode(w)).not.toBe(b);
  });

  it('turns ENTER into NEXT as a wrong feedback passes its minimum', () => {
    const w = staged({ kind: 'mill', phase: 'feedback', cause: 'range' });
    expect(padMode(w).enterLabel).toBe('ENTER');
    w.shot.phaseT = PAST;
    expect(padMode(w).enterLabel).toBe('NEXT');
  });
});

describe('disabled keys', () => {
  it('range has no point and no side', () => {
    expect(disabled(staged({ kind: 'mill' }))).toEqual(sorted(['dot', PAD_SIDE_CMD, 'card']));
  });

  it('a reading has a point and no side; an elevation has its direction on the side key', () => {
    expect(disabled(staged({ kind: 'read' }))).toEqual(sorted([PAD_SIDE_CMD, 'card']));
    const w = staged({ kind: 'dope' });
    expect(disabled(w)).toEqual(['card']);
    expect([padMode(w).sideLive, padMode(w).vertical]).toEqual([true, true]);
    // One key that flips: U gives `left` (down), D gives `right` (up).
    expect(tap(w, PAD_SIDE_CMD)).toBe('left');
    w.shot.side = -1;
    expect(tap(w, PAD_SIDE_CMD)).toBe('right');
  });

  it('after a miss the right elevation says D when it is down, and both say which way when crossed', () => {
    const miss = (said: number, truth: number): World => {
      const w = staged({ kind: 'dope', phase: 'feedback', cause: 'elev', said: { elev: said } });
      // The fixture's truth is the solver's: these are stand-in angles, set by hand.
      w.shot.truth.elev = truth;
      return w;
    };
    expect(padEntry(miss(0.5, -0.5))).toMatchObject({ value: '0.5', prefix: 'U', truth: 'D 0.5' });
    expect(padEntry(miss(-0.9, -0.5))).toMatchObject({ value: '0.9', prefix: 'D', truth: 'D 0.5' });
    expect(padEntry(miss(-0.5, 0.5))).toMatchObject({ value: '0.5', prefix: 'D', truth: 'U 0.5' });
    // A come-up missed as a come-up reads as it always did.
    expect(padEntry(miss(4.7, 2.9))).toMatchObject({ value: '4.7', prefix: '', truth: '2.9' });
  });

  it('keyboard: U and D are an elevation’s, L and R a hold’s', () => {
    const e = staged({ kind: 'dope' });
    expect(cmdForKeyIn(e, 'KeyD')).toBe('left');
    expect(cmdForKeyIn(e, 'KeyU')).toBe('right');
    expect(cmdForKeyIn(e, 'KeyL')).toBeNull();
    expect(cmdForKeyIn(e, 'KeyR')).toBeNull();
    const h = staged({ kind: 'windDope' });
    expect(cmdForKeyIn(h, 'KeyL')).toBe('left');
    expect(cmdForKeyIn(h, 'KeyR')).toBe('right');
    expect(cmdForKeyIn(h, 'KeyU')).toBeNull();
    expect(cmdForKeyIn(h, 'KeyD')).toBeNull();
    for (const kind of ['read', 'mill', 'clock'] as const) {
      expect(cmdForKeyIn(staged({ kind }), 'KeyU'), kind).toBeNull();
      expect(cmdForKeyIn(staged({ kind }), 'KeyD'), kind).toBeNull();
    }
    // On the elevation turret both pairs are its nudges; on the windage turret only L and R.
    const te = staged({ kind: 'dope', dial: true });
    expect([cmdForKeyIn(te, 'KeyD'), cmdForKeyIn(te, 'KeyU')]).toEqual(['left', 'right']);
    expect([cmdForKeyIn(te, 'KeyL'), cmdForKeyIn(te, 'KeyR')]).toEqual(['left', 'right']);
    const tw = staged({ kind: 'windDope', dial: true });
    expect([cmdForKeyIn(tw, 'KeyD'), cmdForKeyIn(tw, 'KeyU')]).toEqual([null, null]);
  });

  it('the entry line writes an elevation that is down as `D`, and a come-up bare', () => {
    const w = staged({ kind: 'dope', entry: '0.5' });
    expect(padEntry(w)).toMatchObject({ value: '0.5', prefix: '' });
    w.shot.side = -1;
    expect(padEntry(w)).toMatchObject({ value: '0.5', prefix: 'D' });
    // On a turret it follows the dial.
    const t = staged({ kind: 'dope', dial: true, clicks: -7, side: -1, entry: '0.7' });
    expect(padEntry(t)).toMatchObject({ value: '0.7', prefix: 'D' });
    // In flight, from what was said.
    const f = staged({ kind: 'dope', phase: 'flight', entry: '0.5', said: { elev: -0.5 } });
    expect(padEntry(f)).toMatchObject({ value: '0.5', prefix: 'D' });
    const up = staged({ kind: 'dope', phase: 'flight', entry: '0.5', said: { elev: 0.5 } });
    expect(padEntry(up)).toMatchObject({ value: '0.5', prefix: '' });
  });

  it('a typed wind has the side', () => {
    const w = staged({ kind: 'call', side: -1 });
    expect(disabled(w)).toEqual(['card']);
    expect(padMode(w).sideLive).toBe(true);
    expect(padMode(w).vertical).toBe(false);
    expect(padMode(staged({ kind: 'read' })).sideLive).toBe(false);
  });

  it('CARD is live only in a peek string', () => {
    for (const kind of ['open', 'peek', 'test'] as const) {
      const w = staged({ kind: 'dope' }, kind);
      expect(padMode(w).live.has('card')).toBe(kind === 'peek');
      const c = staged({ kind: 'clock' }, kind);
      expect(padMode(c).live.has('card')).toBe(kind === 'peek');
    }
  });

  it('ZOOM is live while a step is asked and dead outside it', () => {
    expect(padMode(staged({ kind: 'dope' })).live.has('zoom')).toBe(true);
    expect(padMode(staged({ kind: 'clock' })).live.has('zoom')).toBe(true);
    expect(padMode(staged({ kind: 'dope', phase: 'flight' }, 'peek')).live.has('zoom')).toBe(false);
    expect(padMode(staged({ kind: 'dope', phase: 'flight' }, 'peek')).live.has('card')).toBe(false);
  });
});

describe('cmdAt', () => {
  it('gives the key under a tap', () => {
    const w = staged({ kind: 'dope' });
    expect(tap(w, 'd7')).toBe('d7');
    expect(tap(w, 'dot')).toBe('dot');
    expect(tap(w, 'back')).toBe('back');
    expect(tap(w, 'enter')).toBe('enter');
    const c = staged({ kind: 'clock' });
    expect(tap(c, 'opt2')).toBe('opt2');
  });

  it('gives null for a disabled key', () => {
    const w = staged({ kind: 'mill' });
    expect(tap(w, 'dot')).toBeNull();
    expect(tap(w, PAD_SIDE_CMD)).toBeNull();
    expect(tap(w, 'card')).toBeNull();
    expect(tap(staged({ kind: 'dope', phase: 'flight' }), 'd5')).toBeNull();
  });

  it('gives null off the keys', () => {
    const w = staged({ kind: 'clock', step: 1 });
    // Mirage's row, the entry line, and the rows the two options leave empty.
    expect(cmdAt(w, 120, 230)).toBeNull();
    expect(cmdAt(w, 120, 260)).toBeNull();
    expect(cmdAt(w, 60, 390)).toBeNull();
    expect(cmdAt(w, 120, SCOPE_VIEW.cy)).toBeNull();
  });

  it('turns the L/R key into the side that is not picked', () => {
    expect(tap(staged({ kind: 'call', side: 1 }), PAD_SIDE_CMD)).toBe('left');
    expect(tap(staged({ kind: 'call', side: -1 }), PAD_SIDE_CMD)).toBe('right');
  });

  it('in a wrong feedback, any tap below the scope is next', () => {
    const w = staged({ kind: 'dope', phase: 'feedback', cause: 'elev', phaseT: PAST });
    expect(tap(w, 'enter')).toBe('next');
    expect(tap(w, 'd5')).toBe('next');
    expect(cmdAt(w, 120, 230)).toBe('next');
    expect(cmdAt(w, 120, SCOPE_VIEW.cy)).toBeNull();
  });

  it('in a right feedback a tap is nothing', () => {
    const w = staged({ kind: 'dope', phase: 'feedback', phaseT: 0.5 });
    expect(tap(w, 'enter')).toBeNull();
    expect(cmdAt(w, 120, 230)).toBeNull();
  });

  it('between questions a tap below the scope is next: it skips the line being said', () => {
    const w = world();
    expect(cmdAt(w, 120, 320)).toBe('next');
    expect(cmdAt(w, 120, SCOPE_VIEW.cy)).toBeNull();
    stageShot(w, { kind: 'dope', phase: 'idle' });
    expect(cmdAt(w, 120, 320)).toBe('next');
    expect(cmdAt(w, 120, SCOPE_VIEW.cy)).toBeNull();
  });
});

describe('cmdForKeyIn', () => {
  it('is cmdForKey on a typed step, less the dimmed keys', () => {
    const w = staged({ kind: 'dope' });
    for (const code of ['Digit5', 'Numpad0', 'Period', 'Backspace', 'Enter', 'KeyZ', 'Space']) {
      expect(cmdForKeyIn(w, code)).toBe(cmdForKey(code));
    }
    expect(cmdForKeyIn(w, 'KeyL')).toBeNull();
    expect(cmdForKeyIn(w, 'KeyR')).toBeNull();
    expect(cmdForKeyIn(w, 'KeyB')).toBeNull();
    expect(cmdForKeyIn(w, 'KeyQ')).toBeNull();
    expect(cmdForKeyIn(staged({ kind: 'mill' }), 'Period')).toBeNull();
    expect(cmdForKeyIn(staged({ kind: 'dope' }, 'peek'), 'KeyB')).toBe('card');
  });

  it('L and R pick their own side on a typed wind', () => {
    const w = staged({ kind: 'call', side: 1 });
    expect(cmdForKeyIn(w, 'KeyL')).toBe('left');
    expect(cmdForKeyIn(w, 'KeyR')).toBe('right');
  });

  it('1 to 4 pick an option on a choice step', () => {
    const w = staged({ kind: 'clock' });
    expect(cmdForKeyIn(w, 'Digit1')).toBe('opt0');
    expect(cmdForKeyIn(w, 'Numpad4')).toBe('opt3');
    expect(cmdForKeyIn(w, 'Digit5')).toBeNull();
    expect(cmdForKeyIn(w, 'Digit0')).toBeNull();
    expect(cmdForKeyIn(w, 'Enter')).toBeNull();
    expect(cmdForKeyIn(w, 'Period')).toBeNull();
    expect(cmdForKeyIn(w, 'KeyZ')).toBe('zoom');
    w.shot.step = 1;
    expect(cmdForKeyIn(w, 'Digit2')).toBe('opt1');
    expect(cmdForKeyIn(w, 'Digit3')).toBeNull();
  });

  it('only SEND, ZOOM and Space on a hold step', () => {
    const w = staged({ kind: 'whole', step: 1 });
    expect(cmdForKeyIn(w, 'Digit5')).toBeNull();
    expect(cmdForKeyIn(w, 'Backspace')).toBeNull();
    expect(cmdForKeyIn(w, 'Enter')).toBe('enter');
    expect(cmdForKeyIn(w, 'KeyZ')).toBe('zoom');
    expect(cmdForKeyIn(w, 'Space')).toBe('next');
  });

  it('Enter is next in a wrong feedback past its minimum, and nothing in flight', () => {
    const w = staged({ kind: 'dope', phase: 'feedback', cause: 'elev', phaseT: PAST });
    expect(cmdForKeyIn(w, 'Enter')).toBe('next');
    expect(cmdForKeyIn(w, 'Digit5')).toBeNull();
    const f = staged({ kind: 'dope', phase: 'flight' });
    expect(cmdForKeyIn(f, 'Enter')).toBeNull();
    expect(cmdForKeyIn(f, 'KeyZ')).toBeNull();
    expect(cmdForKeyIn(f, 'Space')).toBe('next');
  });
});

describe('the entry line', () => {
  const UNITS: [AngleUnit, UnitSystem, string, string][] = [
    ['mil', 'imperial', 'MIL', 'YD'],
    ['moa', 'imperial', 'MOA', 'YD'],
    ['mil', 'metric', 'MIL', 'M'],
    ['moa', 'metric', 'MOA', 'M'],
  ];

  for (const [unit, system, angle, dist] of UNITS) {
    describe(`${unit}, ${system}`, () => {
      const at = (f: Fixture): World => {
        const w = world('test', unit, system);
        stageShot(w, f);
        return w;
      };

      it('labels each step, with its unit and a caret while typing', () => {
        expect(padEntry(at({ kind: 'dope', entry: '4.2' }))).toMatchObject({
          label: 'ELEVATION',
          value: '4.2',
          prefix: '',
          suffix: angle,
          truth: '',
          caret: true,
        });
        expect(padEntry(at({ kind: 'call', entry: '0.8', side: -1 }))).toMatchObject({
          label: 'HOLD',
          value: '0.8',
          prefix: 'L',
          suffix: angle,
          caret: true,
        });
        expect(padEntry(at({ kind: 'read', entry: '' }))).toMatchObject({
          label: 'READING',
          value: '',
          suffix: angle,
          caret: true,
        });
        expect(padEntry(at({ kind: 'mill', entry: '585' }))).toMatchObject({
          label: 'RANGE',
          value: '585',
          suffix: dist,
          caret: true,
        });
        expect(padEntry(at({ kind: 'clock' }))).toMatchObject({
          label: 'WIND VALUE',
          value: '',
          suffix: '',
          caret: false,
        });
        expect(padEntry(at({ kind: 'clock', step: 1 }))).toMatchObject({
          label: 'HOLD WHICH WAY',
          value: '',
          suffix: '',
          caret: false,
        });
        expect(padEntry(at({ kind: 'whole', step: 1 }))).toMatchObject({
          label: 'HOLD AND SEND',
          value: '',
          suffix: '',
          caret: false,
        });
      });

      it('follows the typing and the side without a rebuild', () => {
        const w = at({ kind: 'call', entry: '1', side: 1 });
        expect(padEntry(w)).toMatchObject({ value: '1', prefix: 'R' });
        w.shot.entry = '1.2';
        w.shot.side = -1;
        expect(padEntry(w)).toMatchObject({ value: '1.2', prefix: 'L' });
      });

      it('shows what was said in flight', () => {
        const w = world('test', unit, system);
        stageShot(w, { kind: 'dope' });
        const elev = w.shot.truth.elev;
        stageShot(w, { kind: 'dope', phase: 'flight', said: { elev } });
        expect(padEntry(w)).toMatchObject({
          label: 'ELEVATION',
          value: formatAngle(elev, unit),
          suffix: angle,
          truth: '',
          caret: false,
        });
      });

      it('shows the right range after a wrong one', () => {
        const w = at({
          kind: 'mill',
          range: 585,
          phase: 'feedback',
          cause: 'range',
          said: { range: 520 },
        });
        expect(padEntry(w)).toMatchObject({
          label: 'RANGE',
          value: '520',
          truth: '585',
          suffix: dist,
        });
      });

      it('shows the right hold and its side after a wrong one', () => {
        const w = world('test', unit, system);
        stageShot(w, { kind: 'call', wind: { speed: 10, clock: 3 } });
        const wind = w.shot.truth.wind;
        expect(wind).toBeGreaterThan(0);
        stageShot(w, {
          kind: 'call',
          wind: { speed: 10, clock: 3 },
          phase: 'feedback',
          cause: 'windSide',
          said: { wind: -wind },
        });
        const e = padEntry(w);
        expect(e).toMatchObject({
          label: 'HOLD',
          prefix: 'L',
          value: formatAngle(wind, unit),
          truth: `R ${formatAngle(wind, unit)}`,
        });
      });

      it('shows a reading to two places', () => {
        const w = world('test', unit, system);
        stageShot(w, { kind: 'read' });
        const reading = w.shot.truth.reading;
        stageShot(w, {
          kind: 'read',
          phase: 'feedback',
          cause: 'reading',
          said: { reading: reading / 2 },
        });
        expect(padEntry(w)).toMatchObject({
          label: 'READING',
          value: toUnit(reading / 2, unit).toFixed(2),
          truth: toUnit(reading, unit).toFixed(2),
          suffix: angle,
        });
      });
    });
  }

  it('shows no truth after a right answer', () => {
    const w = staged({ kind: 'mill', phase: 'feedback', said: { range: 600 } });
    expect(padEntry(w)).toMatchObject({ value: '600', truth: '', caret: false });
  });

  it('names the clock answers', () => {
    const value = staged({
      kind: 'clock',
      wind: { speed: 8, clock: 4 },
      phase: 'feedback',
      cause: 'clockValue',
      said: { clockValue: 1 },
    });
    expect(padEntry(value)).toMatchObject({ label: 'WIND VALUE', value: 'HALF', truth: 'MOST' });
    const hold = staged({
      kind: 'clock',
      wind: { speed: 8, clock: 4 },
      phase: 'feedback',
      step: 1,
      cause: 'clockHold',
      said: { clockValue: 2, clockHold: -1 },
    });
    expect(padEntry(hold)).toMatchObject({
      label: 'HOLD WHICH WAY',
      value: 'LEFT',
      truth: 'RIGHT',
    });
  });

  it('a whole shot shows the step the miss was about', () => {
    const said = { range: 520, wind: 0.5 };
    const range = staged({
      kind: 'whole',
      range: 585,
      phase: 'feedback',
      step: 1,
      cause: 'range',
      said,
    });
    expect(padEntry(range)).toMatchObject({ label: 'RANGE', value: '520', truth: '585' });
    const wind = staged({
      kind: 'whole',
      range: 585,
      phase: 'feedback',
      step: 1,
      cause: 'wind',
      said,
    });
    expect(padEntry(wind)).toMatchObject({ label: 'HOLD AND SEND', prefix: 'R' });
    expect(padEntry(wind).truth).toMatch(/^R \d/);
  });

  it('is blank while idle', () => {
    expect(padEntry(world())).toMatchObject({ label: '', value: '', suffix: '', truth: '' });
    expect(padEntry(staged({ kind: 'dope', phase: 'idle' }))).toMatchObject({
      label: '',
      value: '',
    });
  });
});

describe('the pressed look', () => {
  it('follows what the shot module says was taken, for a tenth of a second', () => {
    const w = staged({ kind: 'call' });
    w.events.emit('stepAsked', { step: 'windTyped', index: 0 });
    expect(padPressed(w)).toBeNull();
    w.events.emit('entryChanged', { text: '1', side: 1 });
    expect(padPressed(w)).toBe('d1');
    w.events.emit('entryChanged', { text: '1.', side: 1 });
    expect(padPressed(w)).toBe('dot');
    w.events.emit('entryChanged', { text: '1', side: 1 });
    expect(padPressed(w)).toBe('back');
    w.events.emit('entryChanged', { text: '1', side: -1 });
    expect(padPressed(w)).toBe(PAD_SIDE_CMD);
    w.time += 0.05;
    expect(padPressed(w)).toBe(PAD_SIDE_CMD);
    w.time += 0.06;
    expect(padPressed(w)).toBeNull();
    w.events.emit('stepAnswered', { step: 'windTyped', value: 1 });
    expect(padPressed(w)).toBe('enter');
  });

  it('a lone zero replaced by a digit is that digit', () => {
    const w = staged({ kind: 'mill' });
    w.events.emit('entryChanged', { text: '0', side: 1 });
    w.events.emit('entryChanged', { text: '5', side: 1 });
    expect(padPressed(w)).toBe('d5');
  });

  it('the entry clearing for the next step is not BACK', () => {
    const w = staged({ kind: 'whole' });
    w.events.emit('entryChanged', { text: '5', side: 1 });
    w.events.emit('stepAnswered', { step: 'range', value: 5 });
    w.events.emit('entryChanged', { text: '', side: 1 });
    expect(padPressed(w)).toBe('enter');
  });

  it('options, zoom and card', () => {
    const w = staged({ kind: 'clock' }, 'peek');
    w.events.emit('stepAnswered', { step: 'clockValue', value: 2 });
    expect(padPressed(w)).toBe('opt2');
    w.events.emit('stepAnswered', { step: 'clockHold', value: 1 });
    expect(padPressed(w)).toBe('opt1');
    w.time += 1;
    // A new question setting the power is not a press.
    w.events.emit('zoomChanged', { zoom: 2 });
    expect(padPressed(w)).toBeNull();
    w.input.cmd = 'zoom';
    w.events.emit('zoomChanged', { zoom: 1 });
    expect(padPressed(w)).toBe('zoom');
    w.input.cmd = null;
    w.events.emit('cardToggled', { open: true, peek: true });
    expect(padPressed(w)).toBe('card');
  });
});

describe('a turret in the pad\u2019s place', () => {
  const dial = (f: Fixture, kind: LessonKind = 'test'): World => staged({ dial: true, ...f }, kind);

  it('stands in for the pad on an elevation step and a typed wind, and nowhere else', () => {
    expect(padMode(dial({ kind: 'dope' })).turret?.kind).toBe('elev');
    expect(padMode(dial({ kind: 'windDope' })).turret?.kind).toBe('wind');
    expect(padMode(dial({ kind: 'call' })).turret?.kind).toBe('wind');
    // The shot module never dials these; a stale flag must not put a drum under them.
    expect(padMode(dial({ kind: 'mill' })).turret).toBeNull();
    expect(padMode(dial({ kind: 'read' })).turret).toBeNull();
    expect(padMode(dial({ kind: 'clock' })).turret).toBeNull();
    expect(padMode(dial({ kind: 'whole', step: 1 })).turret).toBeNull();
    expect(padMode(staged({ kind: 'dope' })).turret).toBeNull();
  });

  it('has ZERO, CARD, ZOOM, the nudges and ENTER, all live but CARD', () => {
    const w = dial({ kind: 'dope' });
    expect(cmds(w)).toEqual(['back', 'card', 'zoom', 'left', 'right', 'enter']);
    expect(disabled(w)).toEqual(['card']);
    expect(padMode(w).enterLabel).toBe('ENTER');
    expect(padMode(w).sideLive).toBe(false);
    expect(disabled(dial({ kind: 'windDope' }, 'peek'))).toEqual([]);
  });

  it('a tap on a nudge is that nudge whatever the side, and a tap on the drum is no key', () => {
    const w = dial({ kind: 'windDope', side: -1, clicks: -4, entry: '0.4' });
    expect(tap(w, 'left')).toBe('left');
    expect(tap(w, 'right')).toBe('right');
    expect(tap(w, 'back')).toBe('back');
    expect(tap(w, 'enter')).toBe('enter');
    expect(tap(w, 'card')).toBeNull();
    const d = padMode(w).turret!.drum;
    expect(cmdAt(w, d.x + d.w / 2, d.y + d.h / 2)).toBeNull();
    expect(turretAt(w, d.x + d.w / 2, d.y + d.h / 2)).toBe(true);
    expect(turretAt(w, 210, d.y + 5)).toBe(false);
    expect(turretLive(w)).toBe(true);
  });

  it('on the pad there is no drum to swipe', () => {
    const w = staged({ kind: 'dope' });
    expect(turretLive(w)).toBe(false);
    expect(turretAt(w, 90, 320)).toBe(false);
  });

  it('keys: L and R are the nudges, Backspace is ZERO, digits are nothing', () => {
    const w = dial({ kind: 'dope' });
    expect(cmdForKeyIn(w, 'KeyL')).toBe('left');
    expect(cmdForKeyIn(w, 'KeyR')).toBe('right');
    expect(cmdForKeyIn(w, 'Backspace')).toBe('back');
    expect(cmdForKeyIn(w, 'Enter')).toBe('enter');
    expect(cmdForKeyIn(w, 'KeyZ')).toBe('zoom');
    expect(cmdForKeyIn(w, 'Digit5')).toBeNull();
    expect(cmdForKeyIn(w, 'Period')).toBeNull();
  });

  it('stays on show, dimmed and dead, through the flight and the feedback', () => {
    const w = dial({
      kind: 'dope',
      phase: 'flight',
      clicks: 47,
      entry: '4.7',
      said: { elev: 4.7 },
    });
    const m = padMode(w);
    expect(m.turret?.kind).toBe('elev');
    expect(m.live.size).toBe(0);
    expect(turretLive(w)).toBe(false);
    const d = m.turret!.drum;
    expect(turretAt(w, d.x + 20, d.y + 20)).toBe(false);
    const wrong = dial({ kind: 'dope', phase: 'feedback', cause: 'elev', phaseT: PAST });
    expect([...padMode(wrong).live]).toEqual(['enter']);
    expect(padMode(wrong).enterLabel).toBe('NEXT');
    expect(tap(wrong, 'enter')).toBe('next');
  });

  it('the entry line shows what is dialed, live, with no caret', () => {
    const w = dial({ kind: 'dope', clicks: 47, entry: '4.7' });
    expect(padEntry(w)).toMatchObject({
      label: 'ELEVATION',
      value: '4.7',
      prefix: '',
      suffix: 'MIL',
      caret: false,
      typing: true,
    });
    w.shot.clicks = 48;
    w.shot.entry = '4.8';
    expect(padEntry(w).value).toBe('4.8');
  });

  it('a windage turret shows its side once it is off zero', () => {
    const w = dial({ kind: 'windDope', clicks: 0, entry: '0.0' });
    expect(padEntry(w)).toMatchObject({ label: 'HOLD', value: '0.0', prefix: '', caret: false });
    w.shot.clicks = -13;
    w.shot.entry = '1.3';
    w.shot.side = -1;
    expect(padEntry(w)).toMatchObject({ value: '1.3', prefix: 'L' });
    w.shot.clicks = 8;
    w.shot.entry = '0.8';
    w.shot.side = 1;
    expect(padEntry(w)).toMatchObject({ value: '0.8', prefix: 'R' });
  });

  it('a turret sent at zero shows no side in flight; a typed zero keeps the side picked', () => {
    const sent = { kind: 'windDope', phase: 'flight', entry: '0.0', said: { wind: 0 } } as const;
    expect(padEntry(dial({ ...sent, clicks: 0 }))).toMatchObject({ value: '0.0', prefix: '' });
    expect(padEntry(staged({ ...sent, side: -1 }))).toMatchObject({ value: '0.0', prefix: 'L' });
  });

  it('a nudge is seen pressed; a swipe presses nothing', () => {
    const w = dial({ kind: 'dope' });
    w.input.cmd = 'right';
    w.events.emit('entryChanged', { text: '0.1', side: 1 });
    expect(padPressed(w)).toBe('right');
    w.time += 1;
    w.input.cmd = null;
    w.events.emit('entryChanged', { text: '0.5', side: 1 });
    expect(padPressed(w)).toBeNull();
    w.input.cmd = 'back';
    w.events.emit('entryChanged', { text: '0.0', side: 1 });
    expect(padPressed(w)).toBe('back');
  });
});

describe('a turret and the number keys together (INPUT set to BOTH)', () => {
  const both = (f: Fixture, kind: LessonKind = 'test'): World =>
    staged({ dial: true, both: true, ...f }, kind);

  it('angle steps get the strip and every pad key; nothing else changes', () => {
    for (const kind of ['dope', 'windDope', 'call'] as const) {
      const m = padMode(both({ kind }));
      expect(m.turret, kind).toMatchObject({
        kind: kind === 'dope' ? 'elev' : 'wind',
        strip: true,
      });
      expect(sorted(m.keys.map((k) => k.cmd)), kind).toEqual(
        sorted(padLayout({ type: 'number' }).map((k) => k.cmd)),
      );
      for (const k of m.keys) expect(k.h).toBe(PAD_KEY_H);
    }
    // The turret alone is not the strip.
    expect(padMode(staged({ kind: 'dope', dial: true })).turret?.strip).toBe(false);
    // Steps a turret does not answer look exactly as they do on the pad.
    for (const f of [
      { kind: 'mill' },
      { kind: 'read' },
      { kind: 'clock' },
      { kind: 'clock', step: 1 },
      { kind: 'whole' },
      { kind: 'whole', step: 1 },
    ] as Fixture[]) {
      const a = padMode(both(f));
      const b = padMode(staged(f));
      expect(a.turret, f.kind).toBeNull();
      expect(a.keys, f.kind).toEqual(b.keys);
      expect([...a.disabled].sort(), f.kind).toEqual([...b.disabled].sort());
      expect(a.enterLabel).toBe(b.enterLabel);
    }
  });

  it('elevation: the digits, the point, BACK and the U/D key are live; CARD is not', () => {
    const w = both({ kind: 'dope' });
    expect(disabled(w)).toEqual(['card']);
    expect([padMode(w).sideLive, padMode(w).vertical]).toEqual([true, true]);
    for (const d of DIGITS) expect(tap(w, d)).toBe(d);
    expect(tap(w, 'dot')).toBe('dot');
    expect(tap(w, 'back')).toBe('back');
    expect(tap(w, 'enter')).toBe('enter');
    expect(tap(w, PAD_SIDE_CMD)).toBe('left');
    expect(disabled(both({ kind: 'dope' }, 'peek'))).toEqual([]);
  });

  it('a hold: the L/R key is the side key, and flips whichever side is picked', () => {
    const w = both({ kind: 'windDope', side: 1 });
    expect(padMode(w).sideLive).toBe(true);
    expect(disabled(w)).toEqual(['card']);
    expect(tap(w, PAD_SIDE_CMD)).toBe('left');
    w.shot.side = -1;
    expect(tap(w, PAD_SIDE_CMD)).toBe('right');
  });

  it('the drum is swiped across the whole width, and a touch on it is no key', () => {
    const w = both({ kind: 'dope' });
    const d = padMode(w).turret!.drum;
    expect(d.w).toBe(238);
    for (const x of [d.x + 2, d.x + d.w / 2, d.x + d.w - 2]) {
      expect(turretAt(w, x, d.y + d.h / 2)).toBe(true);
      expect(cmdAt(w, x, d.y + d.h / 2)).toBeNull();
    }
    expect(turretLive(w)).toBe(true);
    const seven = key(w, 'd7');
    expect(turretAt(w, seven.x + 5, seven.y + 5)).toBe(false);
  });

  it('keyboard: digits, the point and Backspace type; L / R are a hold’s side, U / D an elevation’s', () => {
    const e = both({ kind: 'dope' });
    expect(cmdForKeyIn(e, 'Digit5')).toBe('d5');
    expect(cmdForKeyIn(e, 'Numpad0')).toBe('d0');
    expect(cmdForKeyIn(e, 'Period')).toBe('dot');
    expect(cmdForKeyIn(e, 'Backspace')).toBe('back');
    expect(cmdForKeyIn(e, 'Enter')).toBe('enter');
    expect(cmdForKeyIn(e, 'KeyL')).toBeNull();
    expect(cmdForKeyIn(e, 'KeyR')).toBeNull();
    expect(cmdForKeyIn(e, 'KeyD')).toBe('left');
    expect(cmdForKeyIn(e, 'KeyU')).toBe('right');
    const h = both({ kind: 'windDope' });
    expect(cmdForKeyIn(h, 'KeyL')).toBe('left');
    expect(cmdForKeyIn(h, 'KeyR')).toBe('right');
  });

  it('the entry line: a caret while empty or typed, none on a number that was dialed', () => {
    const w = both({ kind: 'dope' });
    expect(padEntry(w)).toMatchObject({ label: 'ELEVATION', value: '', caret: true, typing: true });
    w.shot.entry = '4.7';
    w.shot.clicks = 47;
    expect(padEntry(w)).toMatchObject({ value: '4.7', caret: false });
    w.shot.entry = '5';
    w.shot.clicks = 50;
    w.shot.typed = true;
    expect(padEntry(w)).toMatchObject({ value: '5', caret: true });
  });

  it('a hold shows the side the key shows, even at zero', () => {
    const w = both({ kind: 'windDope', side: -1 });
    expect(padEntry(w)).toMatchObject({ label: 'HOLD', value: '', prefix: 'L' });
    w.shot.entry = '1.3';
    w.shot.clicks = -13;
    expect(padEntry(w)).toMatchObject({ value: '1.3', prefix: 'L' });
    w.shot.side = 1;
    w.shot.clicks = 13;
    expect(padEntry(w).prefix).toBe('R');
  });

  it('stays on show, dimmed and dead, through the flight and the feedback', () => {
    const w = both({
      kind: 'dope',
      phase: 'flight',
      clicks: 47,
      entry: '4.7',
      said: { elev: 4.7 },
    });
    const m = padMode(w);
    expect(m.turret?.strip).toBe(true);
    expect(m.live.size).toBe(0);
    expect(turretLive(w)).toBe(false);
    expect(padEntry(w).caret).toBe(false);
    const wrong = both({ kind: 'dope', phase: 'feedback', cause: 'elev', phaseT: PAST });
    expect([...padMode(wrong).live]).toEqual(['enter']);
    expect(tap(wrong, 'enter')).toBe('next');
  });

  it('a key is seen pressed; a swipe presses nothing', () => {
    const w = both({ kind: 'windDope' });
    w.input.cmd = 'd5';
    w.events.emit('entryChanged', { text: '5', side: 1 });
    expect(padPressed(w)).toBe('d5');
    w.time += 1;
    w.input.cmd = null;
    w.events.emit('entryChanged', { text: '5.3', side: 1 });
    expect(padPressed(w)).toBeNull();
    // A digit over a dialed number is a shorter entry, and still the digit's press.
    w.input.cmd = 'd2';
    w.events.emit('entryChanged', { text: '2', side: 1 });
    expect(padPressed(w)).toBe('d2');
    w.time += 1;
    w.input.cmd = 'left';
    w.events.emit('entryChanged', { text: '2', side: -1 });
    expect(padPressed(w)).toBe(PAD_SIDE_CMD);
    w.time += 1;
    w.input.cmd = 'back';
    w.events.emit('entryChanged', { text: '', side: -1 });
    expect(padPressed(w)).toBe('back');
  });
});
