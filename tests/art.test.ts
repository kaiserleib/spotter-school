import { describe, expect, it } from 'vitest';
import '../src/art';
import { isSnesColor } from '../src/gfx/palette';
import { getSpriteEntry } from '../src/gfx/sprite';
import type { GridSpriteEntry } from '../src/gfx/sprite';

// docs/art-direction.md → "Sprite list", without Mirage (T06).
const LIST: readonly [ids: string[], w: number, h: number, frames: number][] = [
  [['plate_ipsc', 'plate_ipsc66', 'plate_round12', 'plate_square10'], 16, 16, 1],
  [['plate_round8', 'plate_diamond6', 'plate_bar_h', 'plate_bar_v'], 16, 16, 1],
  // Ten units and the Hunt.
  [Array.from({ length: 11 }, (_, i) => `patch_u${i + 1}`), 18, 18, 2],
  [['range_flag'], 9, 14, 4],
  [['range_hills_far', 'range_hills_near'], 240, 40, 1],
  [['range_berm'], 240, 24, 1],
  [['range_cactus'], 16, 24, 1],
  [['range_rock'], 16, 12, 1],
  [['range_stand'], 12, 20, 1],
  [['key_back', 'key_enter', 'key_send', 'key_card', 'key_zoom'], 11, 9, 1],
  [['mark_hit', 'mark_miss'], 64, 20, 1],
  [['mark_cease'], 84, 26, 1],
  [['icon_tick', 'icon_cross', 'icon_snow'], 9, 9, 1],
  [['icon_strike'], 9, 9, 2],
  [['icon_flame'], 9, 11, 2],
  [['icon_lock'], 7, 9, 1],
  [['icon_card'], 12, 10, 1],
  [['icon_pause'], 7, 7, 1],
];

const grid = (id: string) => getSpriteEntry(id) as GridSpriteEntry;

function px(id: string, frame: number, x: number, y: number): string {
  const b = grid(id).pixels[frame]!;
  const i = (y * b.w + x) * 4;
  if (b.data[i + 3] === 0) return '';
  return '#' + [0, 1, 2].map((c) => b.data[i + c]!.toString(16).padStart(2, '0')).join('');
}

function bounds(id: string, frame = 0): { w: number; h: number; n: number } {
  const b = grid(id).pixels[frame]!;
  let x0 = b.w;
  let x1 = -1;
  let y0 = b.h;
  let y1 = -1;
  let n = 0;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (!px(id, frame, x, y)) continue;
      n++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  return { w: x1 - x0 + 1, h: y1 - y0 + 1, n };
}

describe('art kit', () => {
  it('defines every listed sprite at its size and frame count', () => {
    for (const [ids, w, h, frames] of LIST)
      for (const id of ids) {
        const e = getSpriteEntry(id);
        expect(e, id).toBeDefined();
        expect([id, e!.w, e!.h, e!.frameCount]).toEqual([id, w, h, frames]);
      }
  });

  it('uses only 15-bit colours', () => {
    for (const [ids] of LIST)
      for (const id of ids) {
        const e = grid(id);
        for (let f = 0; f < e.frameCount; f++)
          for (let y = 0; y < e.h; y++)
            for (let x = 0; x < e.w; x++) {
              const c = px(id, f, x, y);
              if (c && !isSnesColor(c)) throw new Error(`${id}: ${c} at ${x},${y}`);
            }
      }
  });

  it('keeps the plates in order of size, the IPSC filling the cell', () => {
    expect(bounds('plate_ipsc').h).toBe(16);
    const order = ['ipsc', 'ipsc66', 'round12', 'square10', 'round8', 'diamond6'];
    const areas = order.map((p) => bounds(`plate_${p}`).n);
    expect([...areas].sort((a, b) => b - a)).toEqual(areas);
    expect(new Set(areas).size).toBe(areas.length);
  });

  it('gives each patch its own earned face and a bare outline when not earned', () => {
    const faces = new Set<string>();
    for (let u = 1; u <= 11; u++) {
      const id = `patch_u${u}`;
      const b = grid(id).pixels;
      faces.add(b[0]!.data.join(','));
      const colours = new Set<string>();
      for (let y = 0; y < 18; y++)
        for (let x = 0; x < 18; x++) {
          const c = px(id, 1, x, y);
          if (c) colours.add(c);
          // The grey outline is the earned patch's own outline.
          if (c) expect(px(id, 0, x, y), `${id} ${x},${y}`).not.toBe('');
        }
      expect(colours.size, id).toBe(1);
      expect(bounds(id, 1).n).toBeLessThan(bounds(id, 0).n / 2);
    }
    expect(faces.size).toBe(11);
  });

  it('tiles the menu scenery: every column is filled to the bottom and the ends meet', () => {
    for (const id of ['range_hills_far', 'range_hills_near', 'range_berm']) {
      const e = grid(id);
      const top = (x: number): number => {
        let y = 0;
        while (y < e.h && !px(id, 0, x, y)) y++;
        return y;
      };
      let steepest = 0;
      for (let x = 0; x < e.w; x++) {
        expect(top(x), `${id} column ${x}`).toBeLessThan(e.h - 2);
        for (let y = top(x); y < e.h; y++) expect(px(id, 0, x, y)).not.toBe('');
        if (x > 0) steepest = Math.max(steepest, Math.abs(top(x) - top(x - 1)));
      }
      // The step across the seam is no bigger than a step anywhere else.
      expect(Math.abs(top(0) - top(e.w - 1)), id).toBeLessThanOrEqual(steepest);
    }
  });
});
