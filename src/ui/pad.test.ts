import { describe, expect, it } from 'vitest';
import type { Cmd } from '../sim/types';
import { editEntry, PAD_SIDE_CMD, padKeyAt, padLayout, type PadKey } from './pad';

const rect = (k: PadKey): number[] => [k.x, k.y, k.w, k.h];
const byCmd = (keys: PadKey[], cmd: Cmd): PadKey => {
  const k = keys.find((q) => q.cmd === cmd);
  if (!k) throw new Error(`no key ${cmd}`);
  return k;
};

describe('padLayout: number', () => {
  const keys = padLayout({ type: 'number' });

  it('has the 16 keys of the design, row by row', () => {
    expect(keys.map((k) => k.cmd)).toEqual([
      ...['d7', 'd8', 'd9', 'back'],
      ...['d4', 'd5', 'd6', 'card'],
      ...['d1', 'd2', 'd3', 'zoom'],
      ...[PAD_SIDE_CMD, 'd0', 'dot', 'enter'],
    ]);
    expect(keys.map((k) => k.label)).toEqual([
      ...['7', '8', '9', 'BACK'],
      ...['4', '5', '6', 'CARD'],
      ...['1', '2', '3', 'ZOOM'],
      ...['L/R', '0', '.', 'ENTER'],
    ]);
  });

  it('puts 58×29 keys on a 60×31 pitch from (1, 278)', () => {
    keys.forEach((k, i) => {
      expect(rect(k)).toEqual([1 + (i % 4) * 60, 278 + Math.floor(i / 4) * 31, 58, 29]);
    });
    expect(rect(keys[15] as PadKey)).toEqual([181, 371, 58, 29]);
  });

  it('fits the playfield exactly', () => {
    const last = keys[15] as PadKey;
    expect(last.x + last.w).toBe(239);
    expect(last.y + last.h).toBe(400);
  });

  it('gives each key its kind and the named keys their sprites', () => {
    expect(byCmd(keys, 'd5').kind).toBe('digit');
    expect(byCmd(keys, 'dot').kind).toBe('digit');
    expect(byCmd(keys, 'enter').kind).toBe('enter');
    expect(byCmd(keys, PAD_SIDE_CMD).kind).toBe('named');
    expect(byCmd(keys, PAD_SIDE_CMD).sprite).toBeUndefined();
    expect(byCmd(keys, 'back').sprite).toBe('key_back');
    expect(byCmd(keys, 'card').sprite).toBe('key_card');
    expect(byCmd(keys, 'zoom').sprite).toBe('key_zoom');
    expect(byCmd(keys, 'enter').sprite).toBe('key_enter');
    expect(byCmd(keys, 'd5').sprite).toBeUndefined();
  });

  it('moves with `top`', () => {
    const moved = padLayout({ type: 'number' }, 100);
    expect(rect(moved[0] as PadKey)).toEqual([1, 100, 58, 29]);
    expect(rect(moved[15] as PadKey)).toEqual([181, 193, 58, 29]);
  });
});

describe('padLayout: options', () => {
  const labels = ['FIRST', 'SECOND', 'THIRD', 'FOURTH'];

  for (const n of [2, 3, 4]) {
    it(`lays out ${n} options with CARD and ZOOM in the right column`, () => {
      const keys = padLayout({ type: 'options', labels: labels.slice(0, n) });
      expect(keys.length).toBe(n + 2);
      for (let i = 0; i < n; i++) {
        const k = keys[i] as PadKey;
        expect(k.cmd).toBe(`opt${i}`);
        expect(k.kind).toBe('option');
        expect(k.label).toBe(labels[i]);
        expect(rect(k)).toEqual([1, 278 + i * 31, 178, 29]);
      }
      expect(rect(byCmd(keys, 'card'))).toEqual([181, 309, 58, 29]);
      expect(rect(byCmd(keys, 'zoom'))).toEqual([181, 340, 58, 29]);
      expect(keys.some((k) => k.cmd === 'back' || k.cmd === 'enter')).toBe(false);
    });
  }

  it('keeps CARD and ZOOM where the number pad has them', () => {
    const num = padLayout({ type: 'number' });
    const opt = padLayout({ type: 'options', labels });
    expect(rect(byCmd(opt, 'card'))).toEqual(rect(byCmd(num, 'card')));
    expect(rect(byCmd(opt, 'zoom'))).toEqual(rect(byCmd(num, 'zoom')));
  });

  it('shows no more than four options', () => {
    const keys = padLayout({ type: 'options', labels: [...labels, 'FIFTH'] });
    expect(keys.filter((k) => k.kind === 'option').length).toBe(4);
  });

  it('moves with `top`', () => {
    const keys = padLayout({ type: 'options', labels }, 0);
    expect(rect(keys[3] as PadKey)).toEqual([1, 93, 178, 29]);
  });
});

describe('editEntry', () => {
  const whole = { decimals: 0 };
  const tenths = { decimals: 1 };
  const type = (cmds: Cmd[], opts: { decimals: number; maxLen?: number }, from = ''): string =>
    cmds.reduce((t, c) => editEntry(t, c, opts), from);

  it('appends digits', () => {
    expect(type(['d5', 'd8', 'd5'], whole)).toBe('585');
    expect(editEntry('', 'd0', whole)).toBe('0');
  });

  it('appends one point, only where decimals are allowed', () => {
    expect(editEntry('1', 'dot', tenths)).toBe('1.');
    expect(editEntry('1.', 'dot', tenths)).toBe('1.');
    expect(editEntry('1.2', 'dot', { decimals: 2 })).toBe('1.2');
    expect(editEntry('1', 'dot', whole)).toBe('1');
    expect(editEntry('', 'dot', whole)).toBe('');
  });

  it('starts an empty entry with 0. on a point', () => {
    expect(editEntry('', 'dot', tenths)).toBe('0.');
    expect(type(['dot', 'd8'], tenths)).toBe('0.8');
  });

  it('stops at the allowed digits after the point', () => {
    expect(editEntry('0.8', 'd5', tenths)).toBe('0.8');
    expect(editEntry('0.8', 'd5', { decimals: 2 })).toBe('0.85');
    expect(editEntry('0.85', 'd1', { decimals: 2 })).toBe('0.85');
  });

  it('stops at maxLen, 5 by default', () => {
    expect(type(['d1', 'd2', 'd3', 'd4', 'd5', 'd6'], whole)).toBe('12345');
    expect(type(['d1', 'd2', 'd3', 'd4'], { decimals: 0, maxLen: 3 })).toBe('123');
    expect(editEntry('12.3', 'd4', { decimals: 2 })).toBe('12.34');
    expect(editEntry('12.34', 'd5', { decimals: 3 })).toBe('12.34');
    // The point counts, and one that could never be followed by a digit is still allowed
    // only while there is room for it.
    expect(editEntry('12345', 'dot', tenths)).toBe('12345');
    expect(editEntry('', 'dot', { decimals: 1, maxLen: 1 })).toBe('');
  });

  it('has no leading zeros', () => {
    expect(type(['d0', 'd5'], whole)).toBe('5');
    expect(type(['d0', 'd0'], whole)).toBe('0');
    expect(type(['d0', 'dot', 'd0'], { decimals: 2 })).toBe('0.0');
    expect(type(['d1', 'd0', 'd0'], whole)).toBe('100');
  });

  it('deletes one character on back', () => {
    expect(editEntry('585', 'back', whole)).toBe('58');
    expect(editEntry('0.', 'back', tenths)).toBe('0');
    expect(editEntry('', 'back', whole)).toBe('');
  });

  it('ignores every other command', () => {
    const others: Cmd[] = ['left', 'right', 'enter', 'card', 'zoom', 'next', 'opt0', 'opt3'];
    for (const c of others) expect(editEntry('1.2', c, { decimals: 2 })).toBe('1.2');
  });
});

describe('padKeyAt', () => {
  const keys = padLayout({ type: 'number' });
  const at = (x: number, y: number): Cmd | null => padKeyAt(keys, x, y)?.cmd ?? null;

  it('finds the key under a point', () => {
    expect(at(30, 292)).toBe('d7');
    expect(at(210, 385)).toBe('enter');
    expect(at(90, 385)).toBe('d0');
  });

  it('splits each gap between its neighbours', () => {
    // The gap between columns 0 and 1 is x 59 and 60; between rows 0 and 1, y 307 and 308.
    expect(at(59, 292)).toBe('d7');
    expect(at(60, 292)).toBe('d8');
    expect(at(30, 307)).toBe('d7');
    expect(at(30, 308)).toBe('d4');
    expect(at(59.5, 307.5)).toBe('d7');
    expect(at(60, 308)).toBe('d5');
  });

  it('has no dead pixel anywhere on the pad', () => {
    for (let y = 277; y < 400; y++) {
      for (let x = 0; x < 240; x++) {
        if (!padKeyAt(keys, x + 0.5, y + 0.5)) throw new Error(`dead at ${x}, ${y}`);
      }
    }
  });

  it('reaches the screen edges', () => {
    expect(at(0, 300)).toBe('d7');
    expect(at(239.9, 300)).toBe('back');
    expect(at(100, 277)).toBe('d8');
  });

  it('is null outside the pad', () => {
    expect(at(120, 276.9)).toBeNull();
    expect(at(120, 260)).toBeNull();
    expect(at(-1.1, 300)).toBeNull();
    expect(at(240, 300)).toBeNull();
    expect(at(120, 401)).toBeNull();
  });

  it('is null in the empty cells of the options layout', () => {
    const opt = padLayout({ type: 'options', labels: ['A', 'B'] });
    const o = (x: number, y: number): Cmd | null => padKeyAt(opt, x, y)?.cmd ?? null;
    expect(o(90, 292)).toBe('opt0');
    expect(o(178, 320)).toBe('opt1');
    expect(o(179.5, 320)).toBe('opt1');
    expect(o(180, 320)).toBe('card');
    expect(o(210, 355)).toBe('zoom');
    expect(o(210, 292)).toBeNull();
    expect(o(210, 385)).toBeNull();
    expect(o(90, 355)).toBeNull();
  });
});
