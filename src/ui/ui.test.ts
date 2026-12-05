import { describe, expect, it, vi, type Mock } from 'vitest';
import type { ScenePointer } from '../engine/scene';
import { DUSK, GOLD, INK, isSnesColor, PAPER, PINK, RUST, UI, VIOLET } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { backdropLayout, drawBackdrop, MOTE_COUNT, moteAt, RANGE_H } from './backdrop';
import { debugSave } from './debugSaves';
import {
  BANDS_CYAN,
  BANDS_GOLD,
  BANDS_PAPER,
  BANDS_PINK,
  BANDS_RUST,
  dim,
  drawBackdrop as drawBackdropFromDraw,
  drawButton,
  drawListRow,
  drawPanel,
  drawPipRow,
  drawSelectBar,
  drawToggleRow,
  drawValueRow,
  lockPos,
  pipRect,
  ROW_PAD,
  TOGGLE_H,
  TOGGLE_W,
  toggleRect,
  type ButtonTone,
} from './draw';
import { wasdNav } from './keys';
import { logoDotLit, logoLayout, logoLines, logoWidth } from './logo';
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

  it('fits the screen with a margin', () => {
    expect(logoWidth()).toBeLessThanOrEqual(220);
  });

  it('puts the crosshair between the two lines, centred', () => {
    const l = logoLayout('SPOTTER SCHOOL');
    expect(l.crossY).toBeGreaterThan(0);
    expect(l.subY).toBeGreaterThan(l.crossY + 13);
    expect(l.h).toBeGreaterThan(l.subY);
    expect(Math.abs(l.crossX + 6.5 - l.w / 2)).toBeLessThanOrEqual(0.5);
  });

  it('a one-word name has no crosshair', () => {
    const l = logoLayout('SOLO');
    expect(l.crossX).toBe(-1);
    expect(l.w).toBe(logoWidth('SOLO'));
  });

  it('blinks the dot only when given a clock', () => {
    expect(logoDotLit(0)).toBe(false);
    expect(logoDotLit(0.5)).toBe(false);
    expect(logoDotLit(1.4)).toBe(true);
    expect(logoDotLit(1.6 + 1.4)).toBe(true);
  });
});

describe('theme', () => {
  it('keeps every key the UI ramp had', () => {
    for (const k of [
      'windowTop',
      'windowBottom',
      'border',
      'borderOuter',
      'borderShade',
      'text',
      'textDim',
      'textGold',
      'textDebug',
      'textPink',
      'textCyan',
      'cursor',
      'select',
      'barBack',
      'barFill',
      'barHigh',
      'barWarn',
      'shadow',
    ]) {
      expect(UI, k).toHaveProperty(k);
    }
  });

  it('points the UI ramp at the desert palette', () => {
    expect(UI.windowTop).toBe(DUSK.dark);
    expect(UI.border).toBe(GOLD.dark);
    expect(UI.borderOuter).toBe(DUSK.outline);
    expect(UI.select).toBe(GOLD.light);
    expect(UI.text).toBe(PAPER.light);
  });

  it('heading bands are four palette colours each, and the scaffold names still resolve', () => {
    for (const bands of [BANDS_GOLD, BANDS_PAPER, BANDS_RUST]) {
      expect(bands).toHaveLength(4);
      for (const c of bands) expect(isSnesColor(c)).toBe(true);
    }
    expect(BANDS_CYAN).toBe(BANDS_PAPER);
    expect(BANDS_PINK).toBe(BANDS_RUST);
  });

  function fakeRenderer(h = 400): Renderer & { rect: Mock; text: Mock; sprite: Mock } {
    return {
      hi: null,
      ctx: {
        globalAlpha: 1,
        fillStyle: '',
        fillRect: vi.fn(),
      } as unknown as CanvasRenderingContext2D,
      width: 240,
      height: h,
      offsetY: 0,
      shakeX: 0,
      shakeY: 0,
      rect: vi.fn(),
      text: vi.fn(),
      sprite: vi.fn(),
      circle: vi.fn(),
    };
  }
  const TONES: ButtonTone[] = ['rust', 'dusk', 'gold'];
  const it0 = item('a', 20, 10, 100, 24);
  const colors = (m: Mock): string[] => m.mock.calls.map((c) => c[4] as string);
  type Label = { color?: string; shadow?: boolean; align?: string };
  const labels = (r: { text: Mock }): (Label & { str: string; x: number; y: number })[] => {
    const out: (Label & { str: string; x: number; y: number })[] = [];
    r.text.mockImplementation((str: string, x: number, y: number, o: Label) => {
      out.push({ str, x, y, ...o });
    });
    return out;
  };

  it('draws every kind of row in every tone and state, and leaves alpha at 1', () => {
    for (const tone of TONES) {
      for (const focused of [false, true]) {
        for (const pressed of [false, true]) {
          for (const off of ['', 'disabled', 'locked']) {
            const r = fakeRenderer();
            const o = {
              focused,
              pressed,
              disabled: off === 'disabled',
              locked: off === 'locked',
              tone,
              t: 0,
            };
            drawButton(r, it0, 'GO', o);
            drawButton(r, it0, 'VOL', { ...o, value: 'ON' });
            drawPipRow(r, it0, 'VOL', 2, 5, o);
            drawListRow(r, it0, 'ROW', o);
            drawValueRow(r, it0, 'ZERO', '100', o);
            drawToggleRow(r, it0, 'MILS', true, o);
            expect(r.text).toHaveBeenCalled();
            expect(r.ctx.globalAlpha).toBe(1);
            // The cursor marks focus, except on a disabled or locked item. (`icon_lock`
            // belongs to the art kit and is not defined here, so it draws nothing.)
            expect(r.sprite.mock.calls.length > 0).toBe(focused && !off);
          }
        }
      }
    }
  });

  it('a button is rust with paper text; pressed, it darkens a step and the label drops 1 px', () => {
    const rest = fakeRenderer();
    const restLabels = labels(rest);
    drawButton(rest, it0, 'GO', { focused: false, t: 0 });
    expect(colors(rest.rect)).toContain(RUST.dark);
    expect(restLabels[0]?.color).toBe(PAPER.light);

    const down = fakeRenderer();
    const downLabels = labels(down);
    drawButton(down, it0, 'GO', { focused: false, pressed: true, t: 0 });
    expect(colors(down.rect)).toContain(RUST.outline);
    expect(colors(down.rect)).not.toContain(RUST.base);
    expect((downLabels[0]?.y as number) - (restLabels[0]?.y as number)).toBe(1);
  });

  it('an item with a value is a dusk row unless told otherwise', () => {
    const r = fakeRenderer();
    drawButton(r, it0, 'HAPTICS', { focused: false, value: 'ON', t: 0 });
    expect(colors(r.rect)).toContain(DUSK.base);
    expect(colors(r.rect)).not.toContain(RUST.dark);
  });

  it('the focused item gets a gold border', () => {
    const r = fakeRenderer();
    drawButton(r, it0, 'GO', { focused: true, t: 0 });
    expect(colors(r.rect)).toContain(GOLD.light);
    const off = fakeRenderer();
    drawButton(off, it0, 'GO', { focused: true, locked: true, t: 0 });
    expect(colors(off.rect)).not.toContain(GOLD.light);
  });

  it('labels the gold face in unshadowed ink', () => {
    const r = fakeRenderer();
    const seen = labels(r);
    drawButton(r, it0, 'GO', { focused: false, tone: 'gold', t: 0 });
    expect(seen[0]?.color).toBe(INK);
    expect(seen[0]?.shadow).toBe(false);
  });

  it('rows put the label left and the value right; buttons centre theirs', () => {
    const r = fakeRenderer();
    const seen = labels(r);
    drawButton(r, it0, 'GO', { focused: false, t: 0 });
    drawListRow(r, it0, 'ROW', { focused: false, t: 0 });
    drawValueRow(r, it0, 'ZERO', '100', { focused: false, t: 0 });
    expect(seen.map((s) => [s.str, s.align, s.x])).toEqual([
      ['GO', 'center', it0.x + it0.w / 2],
      ['ROW', 'left', it0.x + ROW_PAD],
      ['ZERO', 'left', it0.x + ROW_PAD],
      ['100', 'right', it0.x + it0.w - ROW_PAD],
    ]);
    expect(seen[3]?.color).toBe(UI.textGold);
  });

  it("reads the scaffold scenes' neon as this theme", () => {
    const r = fakeRenderer();
    const seen = labels(r);
    drawButton(r, it0, 'RESET', { focused: false, color: PINK.light, t: 0 });
    expect(seen[0]?.color).toBe(RUST.hot);
    drawPanel(r, 0, 0, 60, 40, VIOLET);
    expect(colors(r.rect)).toContain(UI.border);
    expect(colors(r.rect)).not.toContain(VIOLET.base);
  });

  it('a panel takes a game ramp as its border', () => {
    const r = fakeRenderer();
    drawPanel(r, 0, 0, 60, 40, RUST);
    expect(colors(r.rect)).toContain(RUST.base);
    expect(colors(r.rect)).not.toContain(UI.border);
  });

  it('lays the switch, the pips and the lock inside the right edge, centred', () => {
    const t = toggleRect(it0);
    expect(t).toEqual({ x: 20 + 100 - ROW_PAD - TOGGLE_W, y: 10 + 7, w: TOGGLE_W, h: TOGGLE_H });
    const p = pipRect(it0, 5);
    expect(p.x + p.w).toBe(it0.x + it0.w - ROW_PAD);
    const l = lockPos(it0);
    expect(l.x + 7).toBe(it0.x + it0.w - ROW_PAD);
    expect(l.y).toBe(10 + 7);
  });

  it('the switch knob sits right when on and left when off', () => {
    const knobX = (on: boolean): number => {
      const r = fakeRenderer();
      drawToggleRow(r, it0, 'MILS', on, { focused: false, t: 0 });
      const knob = r.rect.mock.calls.filter((c) => c[2] === 8);
      return knob[0]?.[0] as number;
    };
    expect(knobX(true)).toBeGreaterThan(knobX(false));
  });
});

describe('backdrop', () => {
  const r = (h: number) => ({
    hi: null,
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D,
    width: 240,
    height: h,
    offsetY: 0,
    shakeX: 0,
    shakeY: 0,
    rect: vi.fn(),
    text: vi.fn(),
    sprite: vi.fn(),
    circle: vi.fn(),
  });

  it('hangs the scenery off the bottom edge at any buffer height', () => {
    for (const h of [400, 460, 520]) {
      const l = backdropLayout(h);
      expect(l.far).toBe(h - RANGE_H);
      expect(l.berm + 24).toBe(h);
      expect(l.far).toBeLessThan(l.near);
      expect(l.near + 40).toBe(l.berm);
      // The far hills stand on the horizon.
      expect(l.far + 40).toBe(l.horizon);
    }
  });

  it('covers the whole buffer with sky then ground, with no gap or overlap', () => {
    for (const h of [400, 520]) {
      const f = r(h);
      drawBackdrop(f, 3.7);
      const full = f.rect.mock.calls.filter((c) => c[0] === 0 && c[2] === 240);
      let y = 0;
      for (const c of full) {
        expect(c[1]).toBe(y);
        expect(c[3]).toBeGreaterThan(0);
        y += c[3] as number;
      }
      expect(y).toBe(h);
    }
  });

  it('draws nothing for sprites the art kit has not defined', () => {
    const f = r(400);
    drawBackdrop(f, 1);
    expect(f.sprite).not.toHaveBeenCalled();
  });

  it('dims 40% only when asked, and restores alpha', () => {
    const plain = r(400);
    drawBackdrop(plain, 1);
    expect(plain.ctx.fillRect).not.toHaveBeenCalled();
    const dimmed = r(400);
    let alpha = 1;
    (dimmed.ctx.fillRect as Mock).mockImplementation(() => {
      alpha = dimmed.ctx.globalAlpha;
    });
    drawBackdrop(dimmed, 1, true);
    expect(alpha).toBeCloseTo(0.4);
    expect(dimmed.ctx.globalAlpha).toBe(1);
  });

  it('is the backdrop every MenuScene draws', () => {
    expect(drawBackdropFromDraw).toBe(drawBackdrop);
  });

  it('motes drift on whole pixels inside the buffer, the same way every time', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 0 };
    let moved = 0;
    for (let i = 0; i < MOTE_COUNT; i++) {
      for (const t of [0, 1.3, 77.7, 4000]) {
        moteAt(i, t, 400, a);
        moteAt(i, t, 400, b);
        expect(a).toEqual(b);
        expect(Number.isInteger(a.x) && Number.isInteger(a.y)).toBe(true);
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x).toBeLessThan(240);
        expect(a.y).toBeGreaterThan(400 - 140);
        expect(a.y).toBeLessThan(400);
      }
      moteAt(i, 0, 400, a);
      moteAt(i, 2, 400, b);
      if (a.x !== b.x) moved++;
    }
    expect(moved).toBe(MOTE_COUNT);
  });

  it('draws the select bar, a panel and the dim at any buffer height', () => {
    for (const h of [400, 520]) {
      const f = r(h);
      drawPanel(f, 10, 10, 100, 60);
      drawSelectBar(f, 10, 10, 100, 20, 1);
      dim(f);
      expect(f.rect).toHaveBeenCalled();
      expect(f.ctx.globalAlpha).toBe(1);
    }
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
