import { describe, expect, it, vi } from 'vitest';
import type { ScenePointer } from '../engine/scene';
import { debugSave } from './debugSaves';
import { wasdNav } from './keys';
import { logoLines } from './logo';
import { hitTest, Menu, navTarget, type MenuItem } from './menu';
import { countUp, formatScore } from './results';
import { pipCount, pipTotal, SLIDERS, snapSetting, stepSetting } from './settings';

const item = (id: string, x: number, y: number, w = 100, h = 20): MenuItem => ({ id, x, y, w, h });
const list = [item('a', 20, 10), item('b', 20, 40), item('c', 20, 70)];
const grid = [
  item('tl', 0, 0, 50, 50),
  item('tr', 60, 0, 50, 50),
  item('bl', 0, 60, 50, 50),
  item('br', 60, 60, 50, 50),
];

function ptr(
  type: ScenePointer['type'],
  x: number,
  y: number,
  id = 1,
  pointerType = 'touch',
): ScenePointer {
  return { type, x, y, id, pointerType };
}

describe('hitTest', () => {
  it('finds the item under the point', () => {
    expect(hitTest(list, 50, 45, 1)).toBe(1);
    expect(hitTest(list, 50, 35, 1)).toBe(-1);
  });

  it('grows small items to the minimum tap size, nearest centre winning', () => {
    const small = [item('x', 0, 0, 10, 10), item('y', 0, 30, 10, 10)];
    expect(hitTest(small, 5, 13, 22)).toBe(0);
    expect(hitTest(small, 5, 27, 22)).toBe(1);
    expect(hitTest(small, 5, 13, 1)).toBe(-1);
  });

  it('prefers the item the point is really inside over a grown neighbour', () => {
    const rows = [item('x', 0, 0, 100, 20), item('y', 0, 20, 100, 20)];
    expect(hitTest(rows, 50, 19, 44)).toBe(0);
    expect(hitTest(rows, 50, 21, 44)).toBe(1);
  });
});

describe('navTarget', () => {
  it('moves through a list and wraps vertically', () => {
    expect(navTarget(list, 0, 0, 1)).toBe(1);
    expect(navTarget(list, 2, 0, 1)).toBe(0);
    expect(navTarget(list, 0, 0, -1)).toBe(2);
  });

  it('moves spatially in a grid without wrapping sideways', () => {
    expect(navTarget(grid, 0, 1, 0)).toBe(1);
    expect(navTarget(grid, 0, 0, 1)).toBe(2);
    expect(navTarget(grid, 3, -1, 0)).toBe(2);
    expect(navTarget(grid, 1, 1, 0)).toBe(-1);
  });
});

describe('Menu', () => {
  it('activates on release over the pressed item only', () => {
    const activate = vi.fn();
    const m = new Menu({ activate });
    m.setItems(list.map((i) => ({ ...i })));
    m.pointer(ptr('down', 50, 45));
    expect(m.focus).toBe(1);
    m.pointer(ptr('up', 50, 75));
    expect(activate).not.toHaveBeenCalled();
    m.pointer(ptr('down', 50, 45));
    m.pointer(ptr('up', 50, 46));
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('drops a press that is cancelled (a swipe took it over)', () => {
    const activate = vi.fn();
    const m = new Menu({ activate });
    m.setItems(list.map((i) => ({ ...i })));
    m.pointer(ptr('down', 50, 45));
    m.pointer(ptr('cancel', 50, 45));
    m.pointer(ptr('up', 50, 45));
    expect(activate).not.toHaveBeenCalled();
    expect(m.pressed).toBe(-1);
  });

  it('hover focuses with a mouse but not with touch', () => {
    const moved = vi.fn();
    const m = new Menu({ activate: () => {}, moved });
    m.setItems(list.map((i) => ({ ...i })));
    m.pointer(ptr('move', 50, 75, 1, 'touch'));
    expect(m.focus).toBe(0);
    m.pointer(ptr('move', 50, 75, 1, 'mouse'));
    expect(m.focus).toBe(2);
    expect(moved).toHaveBeenCalledTimes(1);
  });

  it('keyboard: arrows move focus and confirm activates the focused item', () => {
    const activate = vi.fn();
    const m = new Menu({ activate });
    m.setItems(list.map((i) => ({ ...i })));
    m.nav(0, 1);
    m.nav(0, 1);
    m.confirm();
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({ id: 'c' }));
  });

  it('routes left/right on sliders to adjust and drags to drag', () => {
    const adjust = vi.fn();
    const drag = vi.fn();
    const activate = vi.fn();
    const m = new Menu({ activate, adjust, drag });
    m.setItems([{ ...item('vol', 0, 0), slider: true }, item('done', 0, 30)]);
    m.nav(1, 0);
    expect(adjust).toHaveBeenCalledWith(expect.objectContaining({ id: 'vol' }), 1);
    m.pointer(ptr('down', 30, 10));
    m.pointer(ptr('move', 60, 12));
    m.pointer(ptr('up', 60, 12));
    expect(drag.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [30, true],
      [60, false],
    ]);
    expect(activate).not.toHaveBeenCalled();
  });

  it('keeps focus on the same id across setItems', () => {
    const m = new Menu({ activate: () => {} });
    m.setItems(list.map((i) => ({ ...i })));
    m.focusId('c');
    m.setItems([item('c', 0, 0), item('a', 0, 30)]);
    expect(m.focused?.id).toBe('c');
  });
});

describe('logo', () => {
  it('stacks one word per line', () => {
    expect(logoLines('TWO WORDS')).toEqual(['TWO', 'WORDS']);
    expect(logoLines('  SOLO ')).toEqual(['SOLO']);
    expect(logoLines().length).toBeGreaterThan(0);
  });
});

describe('results', () => {
  it('counts up with an ease-out and lands exactly', () => {
    expect(countUp(1000, 0, 1)).toBe(0);
    expect(countUp(1000, 0.5, 1)).toBeGreaterThan(500);
    expect(countUp(1000, 1, 1)).toBe(1000);
    expect(countUp(1000, 5, 0)).toBe(1000);
  });

  it('formats scores with thousands separators', () => {
    expect(formatScore(0)).toBe('0');
    expect(formatScore(999)).toBe('999');
    expect(formatScore(12345.9)).toBe('12,345');
    expect(formatScore(1234567)).toBe('1,234,567');
    expect(formatScore(-5)).toBe('0');
  });
});

describe('debug saves', () => {
  it('fresh is a new player; all has progress', () => {
    expect(debugSave('fresh').progress.highScore).toBe(0);
    expect(debugSave('all').progress.highScore).toBeGreaterThan(0);
  });
});

describe('settings', () => {
  const music = SLIDERS[0] as (typeof SLIDERS)[number];

  it('volumes have five steps', () => {
    expect(pipTotal(music)).toBe(5);
    expect(pipTotal(SLIDERS[1] as (typeof SLIDERS)[number])).toBe(5);
  });

  it('snaps and clamps slider values', () => {
    expect(snapSetting(music, 0.6 + 0.2)).toBe(0.8);
    expect(snapSetting(music, 1.2)).toBe(1);
    expect(snapSetting(music, -1)).toBe(0);
  });

  it('steps an off-grid value to the next grid line, not past it', () => {
    expect(stepSetting(music, 0.7, 1)).toBe(0.8);
    expect(stepSetting(music, 0.7, -1)).toBe(0.6);
    expect(stepSetting(music, 0.8, 1)).toBe(1);
    expect(stepSetting(music, 1, 1)).toBe(1);
    expect(stepSetting(music, 0.2, -1)).toBe(0);
    expect(stepSetting(music, 0, -1)).toBe(0);
  });

  it('lights pips for a value', () => {
    expect(pipCount(music, 0)).toBe(0);
    expect(pipCount(music, 0.05)).toBe(1);
    expect(pipCount(music, 0.6)).toBe(3);
    expect(pipCount(music, 1)).toBe(5);
  });
});

describe('keys', () => {
  it('maps WASD to nav directions', () => {
    expect(wasdNav('KeyW')).toEqual([0, -1]);
    expect(wasdNav('KeyD')).toEqual([1, 0]);
    expect(wasdNav('KeyQ')).toBeNull();
  });
});
