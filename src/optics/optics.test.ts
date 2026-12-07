import { describe, expect, it } from 'vitest';
import { IPSC_HEAD } from '../content/plates';
import { PATTERNS, patternById } from '../content/reticles';
import type { PatternId, PlateShape, Scope } from '../sim/types';
import {
  buildReticle,
  drawReticle,
  formatElev,
  MIL_PER_MOA,
  plateContains,
  platePath,
  reticleLabelHeight,
  reticleUnitScale,
  toMils,
  type Mark,
  type ReticleView,
} from './index';

type Line = Extract<Mark, { type: 'line' }>;
type Dot = Extract<Mark, { type: 'dot' }>;
type Label = Extract<Mark, { type: 'label' }>;

const lines = (id: PatternId) => buildReticle(id).filter((m): m is Line => m.type === 'line');
const dots = (id: PatternId) => buildReticle(id).filter((m): m is Dot => m.type === 'dot');
const labels = (id: PatternId) => buildReticle(id).filter((m): m is Label => m.type === 'label');

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
/** A hash crossing the horizontal arm at x (vertical, centred on y = 0). */
const hashOnX = (id: PatternId, x: number) =>
  lines(id).find((l) => near(l.x1, x) && near(l.x2, x) && near(l.y1, -l.y2) && !l.heavy);
const hashOnY = (id: PatternId, y: number) =>
  lines(id).find((l) => near(l.y1, y) && near(l.y2, y) && near(l.x1, -l.x2) && !l.heavy);
const steps = (from: number, to: number, step: number) => {
  const out: number[] = [];
  for (let i = Math.round(from / step); i <= Math.round(to / step); i++) out.push(i * step);
  return out;
};
const sorted = (v: number[]) => [...v].sort((a, b) => a - b);

/** Records every call, so a test can read back what was drawn. */
function fakeCtx() {
  const calls: { fn: string; args: unknown[] }[] = [];
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(t, key: string) {
      if (key in t) return t[key];
      return (...args: unknown[]) => {
        calls.push({ fn: key, args });
      };
    },
    set(t, key: string, value) {
      t[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const count = (fn: string) => calls.filter((c) => c.fn === fn).length;
  return { ctx, calls, count };
}

describe('buildReticle', () => {
  it('returns the same array for the same id', () => {
    for (const p of PATTERNS) expect(buildReticle(p.id)).toBe(buildReticle(p.id));
  });

  it('gives every pattern an open crosshair, a centre dot and three posts', () => {
    for (const p of PATTERNS) {
      const gap = p.unit === 'mil' ? 0.1 : 0.35;
      const arms = lines(p.id).filter(
        (l) =>
          !l.heavy && near(Math.hypot(l.x1, l.y1), gap) && near(Math.hypot(l.x2, l.y2), p.reach),
      );
      expect(arms).toHaveLength(4);
      const centre = dots(p.id).filter((d) => d.x === 0 && d.y === 0);
      expect(centre).toHaveLength(1);
      expect(centre[0]?.d).toBe(p.unit === 'mil' ? 0.05 : 0.15);

      const posts = lines(p.id).filter((l) => l.heavy);
      expect(posts).toHaveLength(3);
      for (const post of posts) {
        expect(Math.hypot(post.x1, post.y1)).toBeCloseTo(p.reach);
        expect(Math.hypot(post.x2, post.y2)).toBeCloseTo(p.reach * 3);
        expect(post.y2).toBeLessThanOrEqual(0);
      }
    }
  });

  it('MIL HASH has a hash at every half mil from -6 to 6 on both axes, except the centre', () => {
    for (const v of steps(-6, 6, 0.5)) {
      if (v === 0) {
        expect(hashOnX('milhash', 0)).toBeUndefined();
        continue;
      }
      const len = Number.isInteger(v) ? 0.4 : 0.2;
      const hx = hashOnX('milhash', v);
      const hy = hashOnY('milhash', v);
      expect(hx && Math.abs(hx.y2 - hx.y1)).toBeCloseTo(len);
      expect(hy && Math.abs(hy.x2 - hy.x1)).toBeCloseTo(len);
    }
    // 4 arm lines + 3 posts + 12 hashes on each of 4 arms.
    expect(lines('milhash')).toHaveLength(4 + 3 + 48);
    expect(dots('milhash')).toHaveLength(1);
  });

  it('MIL-DOT has 5 dots per arm and no hashes or numbers', () => {
    const d = dots('mildot').filter((m) => m.x !== 0 || m.y !== 0);
    expect(d).toHaveLength(20);
    for (const m of d) expect(m.d).toBe(0.2);
    expect(sorted(d.filter((m) => m.y === 0 && m.x > 0).map((m) => m.x))).toEqual([1, 2, 3, 4, 5]);
    expect(sorted(d.filter((m) => m.x === 0 && m.y < 0).map((m) => m.y))).toEqual([
      -5, -4, -3, -2, -1,
    ]);
    expect(lines('mildot')).toHaveLength(4 + 3);
    expect(labels('mildot')).toHaveLength(0);
  });

  it('MIL TREE has a hash every 0.2 mil, wholes longest, and exact positions', () => {
    expect(lines('miltree')).toHaveLength(4 + 3 + 30 * 4);
    const three = hashOnX('miltree', 3);
    expect(three && three.y2 - three.y1).toBeCloseTo(0.4);
    const fine = hashOnX('miltree', 0.6);
    expect(fine && fine.y2 - fine.y1).toBeCloseTo(0.1);
  });

  it("MIL TREE's row at 4 mils has dots from -2 to 2 every 0.5, without 0", () => {
    const row = dots('miltree').filter((d) => d.y === -4 && d.tree);
    expect(sorted(row.map((d) => d.x))).toEqual([-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2]);
    for (const d of row) expect(d.d).toBe(0.06);
    // Rows 1..6 reach n/2 to each side: 2 × (1 + 2 + 3 + 4 + 5 + 6) dots.
    expect(dots('miltree').filter((d) => d.tree)).toHaveLength(42);
  });

  it('tree rows carry their drop at each end', () => {
    for (const id of ['miltree', 'moatree'] as const) {
      const p = patternById(id);
      for (const drop of p.treeRows) {
        const ends = labels(id).filter((l) => l.y === -drop && l.text === String(drop));
        const reach = Math.min(p.reach, p.treeSpread * drop);
        expect(ends).toHaveLength(2);
        expect(ends[0]?.x).toBe(-(ends[1]?.x ?? NaN));
        expect(Math.abs(ends[0]?.x ?? 0)).toBeGreaterThan(reach);
      }
    }
  });

  it("MOA TREE's rows are every 2 MOA out to half the drop", () => {
    const row = (drop: number) =>
      sorted(
        dots('moatree')
          .filter((d) => d.y === -drop && d.tree)
          .map((d) => d.x),
      );
    expect(row(4)).toEqual([-2, 2]);
    expect(row(12)).toEqual([-6, -4, -2, 2, 4, 6]);
    expect(row(20)).toHaveLength(10);
    expect(dots('moahash').filter((d) => d.tree)).toHaveLength(0);
  });

  it('MOA patterns hash every minute, every fifth longer', () => {
    for (const id of ['moahash', 'moatree'] as const) {
      expect(lines(id)).toHaveLength(4 + 3 + 80);
      const five = hashOnY(id, -15);
      const one = hashOnY(id, 7);
      expect(five && five.x2 - five.x1).toBeCloseTo(1.4);
      expect(one && one.x2 - one.x1).toBeCloseTo(0.6);
    }
  });

  it('numbers the left, right and bottom arms every numberEvery, beside the arm', () => {
    for (const p of PATTERNS) {
      if (p.numberEvery === 0) continue;
      const armLabels = labels(p.id);
      for (const v of steps(p.numberEvery, p.reach, p.numberEvery)) {
        const text = String(v);
        const right = armLabels.filter((l) => near(l.x, v) && l.text === text && l.y > 0);
        const left = armLabels.filter((l) => near(l.x, -v) && l.text === text && l.y > 0);
        expect(right).toHaveLength(1);
        expect(left).toHaveLength(1);
        // Clear of the longest hash.
        expect((right[0]?.y ?? 0) - reticleLabelHeight(p.unit) / 2).toBeGreaterThan(p.hash[2] / 2);

        // The bottom arm: its own number, or the tree row's pair where there is a row.
        const below = armLabels.filter((l) => near(l.y, -v) && l.text === text);
        expect(below).toHaveLength(p.treeRows.includes(v) ? 2 : 1);
        for (const l of below) expect(Math.abs(l.x)).toBeGreaterThan(p.hash[2] / 2);
      }
      // Nothing on the top arm.
      expect(armLabels.filter((l) => l.y > p.hash[2] + reticleLabelHeight(p.unit))).toEqual([]);
    }
  });
});

describe('reticleUnitScale', () => {
  const scope = (unit: Scope['unit'], plane: Scope['plane']): Scope => ({
    unit,
    plane,
    pattern: unit === 'mil' ? 'milhash' : 'moahash',
  });

  it('first focal plane: the reticle is the image, at either power', () => {
    expect(reticleUnitScale(scope('mil', 'ffp'), 1, 14)).toBe(14);
    expect(reticleUnitScale(scope('mil', 'ffp'), 2, 28)).toBe(28);
    expect(reticleUnitScale(scope('moa', 'ffp'), 1, 14)).toBeCloseTo(14 * MIL_PER_MOA);
    expect(reticleUnitScale(scope('moa', 'ffp'), 2, 28)).toBeCloseTo(28 * MIL_PER_MOA);
  });

  it('second focal plane: one size on the glass, true at high power', () => {
    expect(reticleUnitScale(scope('mil', 'sfp'), 2, 28)).toBe(28);
    expect(reticleUnitScale(scope('mil', 'sfp'), 1, 14)).toBe(28);
    expect(reticleUnitScale(scope('moa', 'sfp'), 2, 28)).toBeCloseTo(28 * MIL_PER_MOA);
    expect(reticleUnitScale(scope('moa', 'sfp'), 1, 14)).toBeCloseTo(28 * MIL_PER_MOA);
  });
});

describe('plateContains', () => {
  const W = 18;
  const H = 30;
  const E = 0.01;
  const all: PlateShape[] = ['rect', 'bar', 'round', 'diamond', 'ipsc'];

  it('has the centre and the middle of each edge it reaches, and nothing just past them', () => {
    for (const shape of all) {
      expect(plateContains(shape, W, H, 0, 0)).toBe(true);
      expect(plateContains(shape, W, H, W / 2 - E, 0)).toBe(true);
      expect(plateContains(shape, W, H, -W / 2 + E, 0)).toBe(true);
      expect(plateContains(shape, W, H, 0, H / 2 - E)).toBe(true);
      expect(plateContains(shape, W, H, 0, -H / 2 + E)).toBe(true);
      expect(plateContains(shape, W, H, W / 2 + E, 0)).toBe(false);
      expect(plateContains(shape, W, H, -W / 2 - E, 0)).toBe(false);
      expect(plateContains(shape, W, H, 0, H / 2 + E)).toBe(false);
      expect(plateContains(shape, W, H, 0, -H / 2 - E)).toBe(false);
    }
  });

  it('rectangles and bars have their corners', () => {
    for (const shape of ['rect', 'bar'] as const) {
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          expect(plateContains(shape, W, H, sx * (W / 2 - E), sy * (H / 2 - E))).toBe(true);
          expect(plateContains(shape, W, H, sx * (W / 2 + E), sy * (H / 2 - E))).toBe(false);
          expect(plateContains(shape, W, H, sx * (W / 2 - E), sy * (H / 2 + E))).toBe(false);
        }
      }
    }
  });

  it('round plates and diamonds have no corners', () => {
    for (const shape of ['round', 'diamond'] as const) {
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          expect(plateContains(shape, W, H, sx * (W / 2 - E), sy * (H / 2 - E))).toBe(false);
        }
      }
    }
  });

  it('a round plate is the ellipse inscribed in its box', () => {
    const k = Math.SQRT1_2;
    expect(plateContains('round', W, H, (W / 2) * k - E, (H / 2) * k - E)).toBe(true);
    expect(plateContains('round', W, H, (W / 2) * k + E, (H / 2) * k + E)).toBe(false);
    expect(plateContains('round', 12, 12, 4.2, 4.2)).toBe(true);
    expect(plateContains('round', 12, 12, 4.3, 4.3)).toBe(false);
  });

  it('a diamond is edged by the lines between the middles of its sides', () => {
    expect(plateContains('diamond', W, H, W / 4 - E, H / 4 - E)).toBe(true);
    expect(plateContains('diamond', W, H, W / 4 + E, H / 4 + E)).toBe(false);
    expect(plateContains('diamond', W, H, -W / 4 - E, -H / 4 - E)).toBe(false);
  });

  it('an IPSC has a head, shoulders, and nothing beside the head', () => {
    const shoulder = H / 2 - H * IPSC_HEAD.heightFrac;
    const head = (W * IPSC_HEAD.widthFrac) / 2;
    // The body's corners: bottom two, and the two shoulders.
    for (const sx of [-1, 1]) {
      expect(plateContains('ipsc', W, H, sx * (W / 2 - E), -H / 2 + E)).toBe(true);
      expect(plateContains('ipsc', W, H, sx * (W / 2 - E), shoulder - E)).toBe(true);
      expect(plateContains('ipsc', W, H, sx * (W / 2 - E), shoulder + E)).toBe(false);
      // The head's sides and top corners.
      expect(plateContains('ipsc', W, H, sx * (head - E), H / 2 - E)).toBe(true);
      expect(plateContains('ipsc', W, H, sx * (head + E), H / 2 - E)).toBe(false);
      expect(plateContains('ipsc', W, H, sx * (head + E), shoulder + E)).toBe(false);
      expect(plateContains('ipsc', W, H, sx * (W / 2 - E), H / 2 - E)).toBe(false);
    }
  });

  it('a plate with no size holds nothing', () => {
    expect(plateContains('rect', 0, 10, 0, 0)).toBe(false);
    expect(plateContains('round', 10, 0, 0, 0)).toBe(false);
  });
});

describe('platePath', () => {
  it('traces one closed outline for every shape', () => {
    for (const shape of ['rect', 'bar', 'round', 'diamond', 'ipsc'] as PlateShape[]) {
      const f = fakeCtx();
      platePath(f.ctx, shape, 100, 50, 18, 30);
      expect(f.calls[0]?.fn).toBe('beginPath');
      expect(f.count('beginPath')).toBe(1);
      expect(f.calls.at(-1)?.fn).toBe('closePath');
      expect(f.count('fill') + f.count('stroke')).toBe(0);
    }
  });

  it('keeps every point inside the box, with the head at the top (smaller y)', () => {
    const f = fakeCtx();
    platePath(f.ctx, 'ipsc', 100, 50, 18, 30);
    const pts = f.calls
      .filter((c) => c.fn === 'moveTo' || c.fn === 'lineTo')
      .map((c) => c.args as [number, number]);
    expect(pts).toHaveLength(8);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(91);
      expect(x).toBeLessThanOrEqual(109);
      expect(y).toBeGreaterThanOrEqual(35);
      expect(y).toBeLessThanOrEqual(65);
    }
    const top = pts.filter(([, y]) => y === 35).map(([x]) => x);
    expect(sorted(top)).toEqual([97, 103]);
    expect(pts.filter(([, y]) => y === 65)).toHaveLength(2);
    // Every vertex is on the plate as `plateContains` sees it (+y up there).
    for (const [x, y] of pts) expect(plateContains('ipsc', 18, 30, x - 100, 50 - y)).toBe(true);
  });

  it('draws the other shapes with the canvas primitives they are', () => {
    const rect = fakeCtx();
    platePath(rect.ctx, 'rect', 10, 10, 4, 6);
    expect(rect.calls.find((c) => c.fn === 'rect')?.args).toEqual([8, 7, 4, 6]);
    const round = fakeCtx();
    platePath(round.ctx, 'round', 10, 10, 4, 6);
    expect(round.calls.find((c) => c.fn === 'ellipse')?.args.slice(0, 4)).toEqual([10, 10, 2, 3]);
    const diamond = fakeCtx();
    platePath(diamond.ctx, 'diamond', 10, 10, 4, 6);
    expect(diamond.calls.filter((c) => c.fn !== 'beginPath' && c.fn !== 'closePath')).toEqual([
      { fn: 'moveTo', args: [10, 7] },
      { fn: 'lineTo', args: [12, 10] },
      { fn: 'lineTo', args: [10, 13] },
      { fn: 'lineTo', args: [8, 10] },
    ]);
  });
});

describe('drawReticle', () => {
  const view = (over: Partial<ReticleView> = {}): ReticleView => ({
    cx: 120,
    cy: 116,
    pxPerUnit: 14,
    radius: 96,
    color: '#181410',
    line: 0.42,
    ...over,
  });

  it('draws every pattern without throwing, clipped, and leaves the context as it found it', () => {
    for (const p of PATTERNS) {
      const f = fakeCtx();
      expect(() => drawReticle(f.ctx, p.id, view())).not.toThrow();
      expect(f.count('save')).toBe(1);
      expect(f.count('restore')).toBe(1);
      expect(f.count('clip')).toBe(1);
      // The clip, hairlines, posts, dots: one path each.
      expect(f.count('beginPath')).toBe(4);
      expect(f.count('stroke')).toBe(2);
      expect(f.count('fill')).toBe(1);
    }
  });

  it('puts marks where the view says, +y up', () => {
    const f = fakeCtx();
    drawReticle(f.ctx, 'milhash', view({ pxPerUnit: 10, radius: 500 }));
    const moves = f.calls.filter((c) => c.fn === 'moveTo').map((c) => c.args);
    const tos = f.calls.filter((c) => c.fn === 'lineTo').map((c) => c.args);
    // The hash 2 mils up the top arm: 0.4 mil wide, 20 px above the centre.
    const i = moves.findIndex(([x, y]) => near(x as number, 118) && near(y as number, 96));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(tos[i]).toEqual([122, 96]);
    const texts = f.calls.filter((c) => c.fn === 'fillText');
    expect(texts).toHaveLength(labels('milhash').length);
    expect(String(f.ctx.font)).toMatch(/sans-serif/);
  });

  it('skips marks wholly outside the clip circle', () => {
    // At high power 96 px is 3.4 mils: of MIL HASH's marks only those within it are sent.
    const f = fakeCtx();
    const v = view({ pxPerUnit: 28 });
    drawReticle(f.ctx, 'milhash', v);
    const inside = lines('milhash').filter(
      (l) => Math.min(Math.hypot(l.x1, l.y1), Math.hypot(l.x2, l.y2)) * 28 <= 96 + 4 * v.line,
    );
    expect(inside.length).toBeLessThan(lines('milhash').length);
    expect(f.count('lineTo')).toBe(inside.length);
    for (const c of f.calls.filter((k) => k.fn === 'fillText')) {
      const [, x, y] = c.args as [string, number, number];
      expect(Math.hypot(x - v.cx, y - v.cy)).toBeLessThan(v.radius + 28 * 0.28);
    }
    // The 2s on the left, right and bottom arms.
    expect(f.count('fillText')).toBe(3);

    // Nothing but the centre survives a tiny scope; the posts are never reached.
    const tiny = fakeCtx();
    drawReticle(tiny.ctx, 'miltree', view({ radius: 2 }));
    expect(tiny.count('lineTo')).toBe(4);
    expect(tiny.count('fillText')).toBe(0);
    expect(tiny.calls.filter((c) => c.fn === 'arc')).toHaveLength(2);
  });

  it('drops wind dots and numbers under minPx, and nothing else', () => {
    const arcs = (minPx?: number, pxPerUnit = 14) => {
      const f = fakeCtx();
      drawReticle(f.ctx, 'miltree', view({ pxPerUnit, radius: 1000, minPx }));
      return { arcs: f.count('arc') - 1, texts: f.count('fillText'), lines: f.count('lineTo') };
    };
    const all = arcs();
    expect(all.arcs).toBe(43);
    expect(all.texts).toBe(labels('miltree').length);
    // A wind dot is 0.84 px here and a number 3.9 px.
    expect(arcs(0.75)).toEqual(all);
    expect(arcs(0.9)).toEqual({ ...all, arcs: 1 });
    expect(arcs(1)).toEqual({ arcs: 1, texts: 0, lines: all.lines });
  });
});

describe('formatElev', () => {
  it('a come-up is bare, one below the zero says D, and there is never a minus', () => {
    expect(formatElev(8.4, 'mil')).toBe('8.4');
    expect(formatElev(-0.5, 'mil')).toBe('D 0.5');
    expect(formatElev(toMils(-1.75, 'moa'), 'moa')).toBe('D 1.75');
    expect(formatElev(toMils(28.75, 'moa'), 'moa')).toBe('28.75');
  });

  it('what rounds to zero has no direction', () => {
    for (const v of [0, -0, -0.04, 0.04]) {
      expect(formatElev(v, 'mil'), String(v)).toBe('0.0');
      expect(formatElev(v, 'mil', true), String(v)).toBe('0.0');
    }
    expect(formatElev(toMils(-0.1, 'moa'), 'moa')).toBe('0.00');
  });

  it('`up` marks a come-up too, for telling the two apart', () => {
    expect(formatElev(0.5, 'mil', true)).toBe('U 0.5');
    expect(formatElev(-0.5, 'mil', true)).toBe('D 0.5');
  });
});
