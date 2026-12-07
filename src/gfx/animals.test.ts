import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANIMAL_IDS } from '../content/animals';
import { vitalRadius } from '../optics/animal';
import { drawAnimal, SIZES, type AnimalLook } from './animals';

/** A context that only counts: every method call by name, and what was passed to fill and arc. */
function fakeCtx() {
  const calls: Record<string, number> = {};
  const paths = new Set<unknown>();
  const arcs: number[] = [];
  const state: Record<string, unknown> = {};
  let depth = 0;
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls[key] = (calls[key] ?? 0) + 1;
        if (key === 'save') depth++;
        if (key === 'restore') depth--;
        if (key === 'arc') arcs.push(args[2] as number);
        if ((key === 'fill' || key === 'stroke' || key === 'clip') && typeof args[0] === 'object') {
          paths.add(args[0]);
        }
      };
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  });
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    calls,
    paths,
    arcs,
    state,
    depth: () => depth,
  };
}

const SIZES_PX = [12, 60, 220];
const VITALS: AnimalLook['vitals'][] = ['none', 'faint', 'shown'];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe.each(ANIMAL_IDS)('drawAnimal: %s', (id) => {
  it('draws at every size, facing and vitals state, and shows the ring only when asked', () => {
    for (const chestPx of SIZES_PX) {
      for (const facing of [1, -1] as const) {
        for (const vitals of VITALS) {
          const f = fakeCtx();
          expect(() =>
            drawAnimal(f.ctx, id, 100, 80, { chestPx, facing, u: 1, vitals }),
          ).not.toThrow();
          expect(f.calls.fill ?? 0).toBeGreaterThanOrEqual(1);
          expect(f.calls.stroke ?? 0).toBeGreaterThanOrEqual(1);
          // Balanced, and nothing left switched on for whoever draws next.
          expect(f.depth()).toBe(0);
          expect(f.state.globalAlpha ?? 1).toBe(1);
          if (vitals === 'none') {
            expect(f.arcs).toHaveLength(0);
          } else {
            expect(f.arcs.length).toBeGreaterThanOrEqual(1);
            for (const r of f.arcs) expect(r).toBeCloseTo(vitalRadius(id) * chestPx, 9);
          }
        }
      }
    }
  });

  it('drops detail as it gets small', () => {
    const fills = (px: number): number => {
      const f = fakeCtx();
      drawAnimal(f.ctx, id, 0, 0, { chestPx: px, facing: 1, u: 1, vitals: 'none' });
      return f.calls.fill ?? 0;
    };
    expect(fills(12)).toBeLessThan(fills(SIZES.behind));
    expect(fills(SIZES.behind)).toBeLessThanOrEqual(fills(220));
    // `u` is what counts, not the context's own units: 12 px of chest at 3 px to the unit.
    const f = fakeCtx();
    drawAnimal(f.ctx, id, 0, 0, { chestPx: 4, facing: 1, u: 1 / 3, vitals: 'none' });
    expect(f.calls.fill).toBe(fills(12));
  });

  it('mirrors about the chest line', () => {
    const scaleX = (facing: -1 | 1): number => {
      const f = fakeCtx();
      let sx = 0;
      (f.state as { scale: unknown }).scale = (x: number) => {
        sx = x;
      };
      drawAnimal(f.ctx, id, 0, 0, { chestPx: 50, facing, u: 1, vitals: 'none' });
      return sx;
    };
    expect(scaleX(1)).toBe(50);
    expect(scaleX(-1)).toBe(-50);
  });
});

describe('drawAnimal allocates nothing per call', () => {
  it('builds its Path2Ds once, at module load, and reuses them', async () => {
    let made = 0;
    class FakePath {
      constructor() {
        made++;
      }
      moveTo(): void {}
      lineTo(): void {}
      closePath(): void {}
    }
    vi.stubGlobal('Path2D', FakePath);
    vi.resetModules();
    const mod = await import('./animals');
    const atLoad = made;
    expect(atLoad).toBeGreaterThan(0);

    const first = fakeCtx();
    const again = fakeCtx();
    for (const f of [first, again]) {
      for (const id of ANIMAL_IDS) {
        for (const facing of [1, -1] as const) {
          for (const vitals of VITALS) {
            mod.drawAnimal(f.ctx, id, 10, 10, { chestPx: 220, facing, u: 1, vitals });
            mod.drawAnimal(f.ctx, id, 10, 10, { chestPx: 12, facing, u: 1, vitals });
          }
        }
      }
    }
    expect(made).toBe(atLoad);
    expect(first.paths.size).toBeGreaterThan(0);
    for (const p of again.paths) expect(first.paths.has(p)).toBe(true);
    // With paths to hand, the outline is never traced point by point.
    expect(first.calls.lineTo ?? 0).toBeLessThan(200);
  });

  it('keeps no arrays growing between calls without Path2D either', () => {
    const a = fakeCtx();
    const b = fakeCtx();
    const look: AnimalLook = { chestPx: 220, facing: 1, u: 1, vitals: 'shown' };
    drawAnimal(a.ctx, 'elk', 0, 0, look);
    drawAnimal(b.ctx, 'elk', 0, 0, look);
    // The same work, call after call: nothing cached, nothing accumulated.
    expect(b.calls).toEqual(a.calls);
  });
});
