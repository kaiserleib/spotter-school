import { describe, expect, it } from 'vitest';
import { TURRET } from '../content/turret';
import { PAD_KEY_H, PAD_SIDE_CMD, padKeyAt, padLayout, type PadKey } from './pad';
import {
  bothLayout,
  createSpin,
  spinDown,
  spinMove,
  spinReset,
  spinTick,
  spinUp,
  stripColumn,
  turretColumn,
  turretDrumAt,
  turretLayout,
  turretNumber,
  type TurretSpin,
} from './turret';

const PX = TURRET.pxPerClick;
const byCmd = (keys: PadKey[], cmd: string): PadKey => {
  const k = keys.find((q) => q.cmd === cmd);
  if (!k) throw new Error(`no key ${cmd}`);
  return k;
};

describe('turretLayout', () => {
  const t = turretLayout();
  const pad = padLayout({ type: 'number' });

  it('puts the drum over the pad’s first three columns and rows', () => {
    expect(t.drum).toEqual({ x: 1, y: 278, w: 178, h: 91 });
  });

  it('has ZERO, CARD, ZOOM, the two nudges and ENTER', () => {
    expect(t.keys.map((k) => k.cmd)).toEqual(['back', 'card', 'zoom', 'left', 'right', 'enter']);
    expect(byCmd(t.keys, 'back').label).toBe('ZERO');
    expect(byCmd(t.keys, 'left').kind).toBe('nudge');
    expect(byCmd(t.keys, 'right').kind).toBe('nudge');
    expect(byCmd(t.keys, 'enter').kind).toBe('enter');
  });

  it('leaves CARD, ZOOM and ENTER exactly where the pad has them', () => {
    for (const cmd of ['card', 'zoom', 'enter'] as const) {
      const a = byCmd(t.keys, cmd);
      const b = byCmd(pad, cmd);
      expect([a.x, a.y, a.w, a.h, a.sprite]).toEqual([b.x, b.y, b.w, b.h, b.sprite]);
    }
    const zero = byCmd(t.keys, 'back');
    const back = byCmd(pad, 'back');
    expect([zero.x, zero.y, zero.w, zero.h]).toEqual([back.x, back.y, back.w, back.h]);
  });

  it('makes every key as tall as a pad key, and the nudges wider', () => {
    for (const k of t.keys) expect(k.h, k.cmd).toBe(PAD_KEY_H);
    expect(byCmd(t.keys, 'left').w).toBe(88);
    expect(byCmd(t.keys, 'right').w).toBe(88);
    expect(t.drum.h).toBeGreaterThanOrEqual(PAD_KEY_H);
  });

  it('fits the playfield with nothing overlapping', () => {
    const rects = [t.drum, ...t.keys];
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(1);
      expect(r.x + r.w).toBeLessThanOrEqual(239);
      expect(r.y + r.h).toBeLessThanOrEqual(400);
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]!;
        const b = rects[j]!;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${i} and ${j}`).toBe(true);
      }
    }
  });

  it('moves with `top`', () => {
    const moved = turretLayout(100);
    expect(moved.drum.y).toBe(100);
    expect(byCmd(moved.keys, 'enter').y).toBe(100 + 93);
  });
});

describe('hit-testing', () => {
  const t = turretLayout();

  it('the drum takes a touch anywhere on it, and half the gap round it', () => {
    const d = t.drum;
    expect(turretDrumAt(d, d.x + d.w / 2, d.y + d.h / 2)).toBe(true);
    expect(turretDrumAt(d, d.x, d.y)).toBe(true);
    expect(turretDrumAt(d, d.x + d.w, d.y + d.h)).toBe(true);
    expect(turretDrumAt(d, d.x + d.w + 1, d.y + 10)).toBe(false);
    expect(turretDrumAt(d, d.x + 10, d.y + d.h + 1)).toBe(false);
    expect(turretDrumAt(d, d.x + 10, d.y - 2)).toBe(false);
  });

  it('no point is both the drum and a key, and the keys answer to their own centres', () => {
    for (const k of t.keys) {
      const cx = k.x + k.w / 2;
      const cy = k.y + k.h / 2;
      expect(padKeyAt(t.keys, cx, cy)?.cmd).toBe(k.cmd);
      expect(turretDrumAt(t.drum, cx, cy), k.cmd).toBe(false);
    }
    for (let x = 0; x < 240; x += 3) {
      for (let y = 276; y < 400; y += 3) {
        if (turretDrumAt(t.drum, x, y)) expect(padKeyAt(t.keys, x, y)).toBeNull();
      }
    }
  });
});

/** A finger moving `dx` px a tick for `ticks` ticks, then lifted (or not). Returns every tick's clicks. */
function swipe(s: TurretSpin, dx: number, ticks: number, lift = true): number[] {
  const out: number[] = [];
  let x = 100;
  spinDown(s, x);
  for (let i = 0; i < ticks; i++) {
    x += dx;
    spinMove(s, x);
    out.push(spinTick(s));
  }
  if (lift) spinUp(s);
  return out;
}
const sum = (a: number[]): number => a.reduce((n, v) => n + v, 0);
/** Ticks until the drum is at rest; the clicks it coasted. */
function coast(s: TurretSpin): number[] {
  const out: number[] = [];
  for (let i = 0; i < 600; i++) {
    out.push(spinTick(s));
    if (s.v === 0 && !s.freed) break;
  }
  return out;
}

describe('a swipe turned into clicks', () => {
  it('a click every pxPerClick, and none before', () => {
    const s = createSpin();
    spinDown(s, 50);
    spinMove(s, 50 - (PX - 1));
    expect(spinTick(s)).toBe(0);
    spinMove(s, 50 - PX);
    expect(spinTick(s)).toBe(1);
    spinMove(s, 50 - 3 * PX);
    expect(spinTick(s)).toBe(2);
  });

  it('left is up (and right on the windage turret), right is down', () => {
    expect(sum(swipe(createSpin(), -2, 10, false))).toBe((2 * 10) / PX);
    expect(sum(swipe(createSpin(), 2, 10, false))).toBe(-(2 * 10) / PX);
  });

  it('back and forth ends where it began', () => {
    const s = createSpin();
    spinDown(s, 0);
    let n = 0;
    for (const x of [-9, -22, -40, -31, -10, 0]) {
      spinMove(s, x);
      n += spinTick(s);
    }
    expect(n).toBe(0);
  });

  it('counts every pixel however the moves fall between ticks', () => {
    const a = createSpin();
    spinDown(a, 0);
    for (let x = -1; x >= -37; x--) spinMove(a, x);
    expect(spinTick(a)).toBe(Math.trunc(37 / PX));
    const b = createSpin();
    spinDown(b, 0);
    let n = 0;
    for (let x = -1; x >= -37; x--) {
      spinMove(b, x);
      n += spinTick(b);
    }
    expect(n).toBe(Math.trunc(37 / PX));
  });

  it('moves with no finger down are nothing', () => {
    const s = createSpin();
    spinMove(s, 500);
    expect(spinTick(s)).toBe(0);
    spinUp(s);
    expect(spinTick(s)).toBe(0);
  });

  it('a slow swipe stops when the finger lifts', () => {
    const s = createSpin();
    const n = sum(swipe(s, -(TURRET.flickMin - 1), 20));
    expect(n).toBe(Math.trunc(((TURRET.flickMin - 1) * 20) / PX));
    expect(sum(coast(s))).toBe(0);
    expect(s.v).toBe(0);
    expect(s.acc).toBe(0);
  });

  it('a finger that stops before lifting leaves no spin', () => {
    const s = createSpin();
    let x = 0;
    spinDown(s, x);
    for (let i = 0; i < 6; i++) {
      x -= 20;
      spinMove(s, x);
      spinTick(s);
    }
    for (let i = 0; i < 8; i++) spinTick(s);
    spinUp(s);
    expect(sum(coast(s))).toBe(0);
  });

  it('a flick keeps turning, slows, and stops on a click', () => {
    const s = createSpin();
    const drag = sum(swipe(s, -12, 10));
    expect(drag).toBe(30);
    const after = coast(s);
    const extra = sum(after);
    expect(extra).toBeGreaterThan(10);
    expect(extra).toBeLessThan(60);
    // It only slows (the first tick is the lift itself): no tick turns more than the one
    // before it by more than the rounding.
    for (let i = 2; i < after.length; i++) {
      expect(after[i]!).toBeLessThanOrEqual(after[i - 1]! + 1);
    }
    expect(after.length).toBeLessThan(60);
    expect(s.v).toBe(0);
    expect(s.acc).toBe(0);
    expect(spinTick(s)).toBe(0);
  });

  it('a flick the other way spins down', () => {
    const s = createSpin();
    swipe(s, 12, 10);
    expect(sum(coast(s))).toBeLessThan(-10);
  });

  it('the fastest flick is capped', () => {
    const fast = createSpin();
    swipe(fast, -200, 3);
    const faster = createSpin();
    swipe(faster, -900, 3);
    expect(sum(coast(fast))).toBe(sum(coast(faster)));
  });

  it('a touch catches a spinning drum, and a reset stops it', () => {
    const s = createSpin();
    swipe(s, -15, 8);
    spinTick(s);
    expect(s.v).not.toBe(0);
    spinDown(s, 10);
    expect(spinTick(s)).toBe(0);
    expect(s.v).toBe(0);
    swipe(s, -15, 8);
    spinTick(s);
    spinReset(s);
    expect(spinTick(s)).toBe(0);
    expect(s.held).toBe(false);
  });

  it('is the same every time for the same moves', () => {
    const go = (): number[] => {
      const s = createSpin();
      return [...swipe(s, -7.5, 9), ...coast(s)];
    };
    expect(go()).toEqual(go());
  });

  it('ten mils is two or three swipes across the drum', () => {
    // A brisk swipe across most of the drum (150 px in a fifth of a second), lifted moving.
    const s = createSpin();
    const one = sum(swipe(s, -12.5, 12)) + sum(coast(s));
    expect(one).toBeGreaterThanOrEqual(34);
    expect(Math.ceil(100 / one)).toBeLessThanOrEqual(3);
    expect(Math.ceil(100 / one)).toBeGreaterThanOrEqual(2);
  });
});

describe('what is engraved', () => {
  it('elevation says up or down, windage its side, and zero is 0', () => {
    expect(turretNumber('elev', 0)).toBe('0');
    expect(turretNumber('elev', 12)).toBe('U12');
    expect(turretNumber('elev', -2)).toBe('D2');
    expect(turretNumber('wind', 0)).toBe('0');
    expect(turretNumber('wind', 3)).toBe('R3');
    expect(turretNumber('wind', -3)).toBe('L3');
  });

  it('the click under the index is at the drum’s middle, a click beside it pxPerClick away', () => {
    expect(turretColumn(40, 40)).toBe(89);
    expect(turretColumn(41, 40) - turretColumn(40, 40)).toBe(PX);
    expect(turretColumn(40, 40) - turretColumn(39, 40)).toBe(PX);
  });

  it('clicks close up toward the edges and go round the back', () => {
    const near = turretColumn(1, 0) - turretColumn(0, 0);
    const far = turretColumn(26, 0) - turretColumn(25, 0);
    expect(far).toBeLessThan(near);
    expect(turretColumn(60, 0)).toBe(-1);
    expect(turretColumn(-60, 0)).toBe(-1);
    for (let k = -31; k <= 31; k++) {
      const c = turretColumn(k, 0);
      expect(c).toBeGreaterThanOrEqual(5);
      expect(c).toBeLessThanOrEqual(173);
    }
  });

  it('turns smoothly: half a click moves the scale half as far', () => {
    expect(turretColumn(40, 40.5)).toBe(89 - PX / 2);
  });
});

describe('bothLayout: the drum as a strip over a compact number pad', () => {
  const b = bothLayout();
  const pad = padLayout({ type: 'number' });

  it('has every key the pad has, and no nudges', () => {
    const cmds = (keys: PadKey[]): string[] => keys.map((k) => k.cmd).sort();
    expect(cmds(b.keys)).toEqual(cmds(pad));
    expect(b.keys.some((k) => k.kind === 'nudge')).toBe(false);
    expect(byCmd(b.keys, PAD_SIDE_CMD).label).toBe('L/R');
    expect(byCmd(b.keys, 'back').label).toBe('BACK');
    expect(byCmd(b.keys, 'enter').kind).toBe('enter');
  });

  it('the drum is one key tall across the whole pad', () => {
    expect(b.drum).toEqual({ x: 1, y: 278, w: 238, h: PAD_KEY_H });
  });

  it('every key is as tall as a pad key and at least 38 px wide; ENTER is three keys wide', () => {
    for (const k of b.keys) {
      expect(k.h, k.cmd).toBe(PAD_KEY_H);
      expect(k.w, k.cmd).toBeGreaterThanOrEqual(38);
    }
    expect(byCmd(b.keys, 'enter').w).toBe(118);
  });

  it('fits the pad’s 122 px with nothing overlapping, at 240×400 with no bands', () => {
    const rects = [b.drum, ...b.keys];
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(1);
      expect(r.x + r.w).toBeLessThanOrEqual(239);
      expect(r.y).toBeGreaterThanOrEqual(278);
      expect(r.y + r.h).toBeLessThanOrEqual(400);
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]!;
        const c = rects[j]!;
        const apart = a.x + a.w <= c.x || c.x + c.w <= a.x || a.y + a.h <= c.y || c.y + c.h <= a.y;
        expect(apart, `${i} and ${j}`).toBe(true);
      }
    }
  });

  it('the digits keep the pad’s order, with ENTER at the bottom right', () => {
    const at = (cmd: string): [number, number] => [byCmd(b.keys, cmd).x, byCmd(b.keys, cmd).y];
    expect(at('d7')[1]).toBe(at('d8')[1]);
    expect(at('d7')[0]).toBeLessThan(at('d8')[0]);
    expect(at('d4')[1]).toBeGreaterThan(at('d7')[1]);
    expect(at('d1')[1]).toBeGreaterThan(at('d4')[1]);
    const enter = byCmd(b.keys, 'enter');
    expect(enter.x + enter.w).toBe(239);
    expect(enter.y + enter.h).toBe(400);
  });

  it('hit-testing: every key answers to its centre, and the drum to its whole width', () => {
    for (const k of b.keys) {
      const cx = k.x + k.w / 2;
      const cy = k.y + k.h / 2;
      expect(padKeyAt(b.keys, cx, cy)?.cmd).toBe(k.cmd);
      expect(turretDrumAt(b.drum, cx, cy), k.cmd).toBe(false);
    }
    for (let x = 1; x < 239; x += 2) {
      expect(turretDrumAt(b.drum, x, 292), `x ${x}`).toBe(true);
    }
    for (let x = 0; x < 240; x += 3) {
      for (let y = 276; y < 400; y += 3) {
        const key = padKeyAt(b.keys, x, y);
        if (turretDrumAt(b.drum, x, y)) expect(key).toBeNull();
        // No dead strips between them either.
        else if (x >= 1 && x < 239 && y >= 278) expect(key, `${x},${y}`).not.toBeNull();
      }
    }
  });

  it('moves with `top`', () => {
    const moved = bothLayout(100);
    expect(moved.drum.y).toBe(100);
    expect(byCmd(moved.keys, 'd7').y).toBe(131);
    expect(byCmd(moved.keys, 'enter').y).toBe(100 + 93);
  });

  it('the strip’s scale: the index at its middle, a click pxPerClick wide, closing up to the edges', () => {
    expect(stripColumn(40, 40)).toBe(119);
    expect(stripColumn(41, 40) - stripColumn(40, 40)).toBe(PX);
    expect(stripColumn(40, 40) - stripColumn(39, 40)).toBe(PX);
    expect(stripColumn(41, 0) - stripColumn(40, 0)).toBeLessThan(PX);
    expect(stripColumn(90, 0)).toBe(-1);
    expect(stripColumn(-90, 0)).toBe(-1);
    for (let k = -43; k <= 43; k++) {
      expect(stripColumn(k, 0)).toBeGreaterThanOrEqual(3);
      expect(stripColumn(k, 0)).toBeLessThanOrEqual(235);
    }
  });
});
