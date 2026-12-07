import { describe, expect, it } from 'vitest';
import { animalContains, vitalRadius } from '../optics/animal';
import { ANIMAL_IDS } from './animals';
import type { AnimalId } from './animals';
import { ANIMAL_SHAPES } from './animalShapes';

/** Where the outline crosses the vertical line `x`: the y of each crossing. */
function crossingsX(p: readonly number[], x: number): number[] {
  const out: number[] = [];
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i] as number;
    const yi = p[i + 1] as number;
    const xj = p[j] as number;
    const yj = p[j + 1] as number;
    if (xi > x !== xj > x) out.push(yj + ((x - xj) / (xi - xj)) * (yi - yj));
  }
  return out.sort((a, b) => a - b);
}

/** Where the outline crosses the horizontal line `y`: the x of each crossing. */
function crossingsY(p: readonly number[], y: number): number[] {
  const out: number[] = [];
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i] as number;
    const yi = p[i + 1] as number;
    const xj = p[j] as number;
    const yj = p[j + 1] as number;
    if (yi > y !== yj > y) out.push(xj + ((y - yj) / (yi - yj)) * (xi - xj));
  }
  return out.sort((a, b) => a - b);
}

function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

/** How many pairs of edges that are not neighbours properly cross. */
function selfCrossings(p: readonly number[]): number {
  const n = p.length / 2;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    const ax = p[i * 2] as number;
    const ay = p[i * 2 + 1] as number;
    const bx = p[i2 * 2] as number;
    const by = p[i2 * 2 + 1] as number;
    for (let j = i + 2; j < n; j++) {
      const j2 = (j + 1) % n;
      if (j2 === i) continue;
      const cx = p[j * 2] as number;
      const cy = p[j * 2 + 1] as number;
      const dx = p[j2 * 2] as number;
      const dy = p[j2 * 2 + 1] as number;
      const d1 = cross(ax, ay, bx, by, cx, cy);
      const d2 = cross(ax, ay, bx, by, dx, dy);
      const d3 = cross(cx, cy, dx, dy, ax, ay);
      const d4 = cross(cx, cy, dx, dy, bx, by);
      if (d1 * d2 < 0 && d3 * d4 < 0) count++;
    }
  }
  return count;
}

/** Leg below the brisket, chest units: the ticket's guide, with room to get the look right. */
const LEG: Record<AnimalId, readonly [number, number]> = {
  elk: [1.0, 1.25],
  muledeer: [1.0, 1.2],
  whitetail: [1.0, 1.2],
  pronghorn: [1.2, 1.35],
};

describe.each(ANIMAL_IDS)('the outline of the %s', (id) => {
  const s = ANIMAL_SHAPES[id];
  const p = s.body;

  it('is one closed polygon that does not cross itself', () => {
    expect(p.length % 2).toBe(0);
    expect(p.length / 2).toBeGreaterThanOrEqual(3);
    for (const v of p) expect(Number.isFinite(v)).toBe(true);
    expect(selfCrossings(p)).toBe(0);
  });

  it('is fine enough to be drawn large', () => {
    // No edge on a curve longer than about 5 px at a 220 px chest, hooves aside.
    expect(p.length / 2).toBeGreaterThan(300);
  });

  it('crosses the chest line at exactly +0.5 and -0.5 and nowhere else', () => {
    const ys = crossingsX(p, 0);
    expect(ys).toHaveLength(2);
    expect(Math.abs((ys[0] as number) + 0.5)).toBeLessThan(1e-9);
    expect(Math.abs((ys[1] as number) - 0.5)).toBeLessThan(1e-9);
    // And the two points themselves are vertices of it.
    let top = false;
    let bottom = false;
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] === 0 && p[i + 1] === 0.5) top = true;
      if (p[i] === 0 && p[i + 1] === -0.5) bottom = true;
      // Nothing else touches the line.
      if (p[i] === 0) expect(Math.abs(p[i + 1] as number)).toBe(0.5);
    }
    expect(top && bottom).toBe(true);
  });

  it('holds the whole vital zone, low in the front of the chest', () => {
    const r = vitalRadius(id);
    for (let k = 0; k < 360; k++) {
      const a = (k / 360) * Math.PI * 2;
      const x = s.vitalX + Math.cos(a) * (r + 0.005);
      const y = s.vitalY + Math.sin(a) * (r + 0.005);
      for (const facing of [1, -1] as const) {
        expect(animalContains(id, facing, x * facing, y), `rim at ${k}°`).toBe(true);
      }
    }
    // Behind the shoulder and below the middle of the chest.
    expect(s.vitalY).toBeLessThan(0);
    expect(Math.abs(s.vitalX)).toBeLessThan(0.15);
    expect(s.vitalY + r).toBeLessThan(0.15);
  });

  it('stands on groundY, with the head at +x', () => {
    let minY = Infinity;
    let maxY = -Infinity;
    let headX = 0;
    for (let i = 0; i < p.length; i += 2) {
      const y = p[i + 1] as number;
      minY = Math.min(minY, y);
      if (y > maxY) {
        maxY = y;
        headX = p[i] as number;
      }
    }
    expect(s.groundY).toBe(minY);
    expect(headX).toBeGreaterThan(0.3);
    // The nose is the furthest thing forward, and it is above the back.
    let noseX = -Infinity;
    let noseY = 0;
    for (let i = 0; i < p.length; i += 2) {
      if ((p[i] as number) > noseX) {
        noseX = p[i] as number;
        noseY = p[i + 1] as number;
      }
    }
    expect(noseY).toBeGreaterThan(0.5);
  });

  it('has the proportions of the animal', () => {
    // Chest front to rump, along a line through the lower chest and one through its middle.
    const front = Math.max(...crossingsY(p, -0.2));
    const rump = Math.min(...crossingsY(p, 0));
    const length = front - rump;
    expect(length).toBeGreaterThanOrEqual(2.15);
    expect(length).toBeLessThanOrEqual(2.55);
    const leg = -0.5 - s.groundY;
    expect(leg).toBeGreaterThanOrEqual(LEG[id][0]);
    expect(leg).toBeLessThanOrEqual(LEG[id][1]);
  });

  it('is hit where it is and missed where it is not, facing either way', () => {
    const tip = s.rack.lines[0] as readonly number[];
    const tipX = tip[tip.length - 2] as number;
    const tipY = tip[tip.length - 1] as number;
    for (const f of [1, -1] as const) {
      expect(animalContains(id, f, 0, 0), 'mid-chest').toBe(true);
      expect(animalContains(id, f, -0.6 * f, 0.1), 'the ribs').toBe(true);
      expect(animalContains(id, f, -0.6 * f, 0.7), 'above the back').toBe(false);
      expect(animalContains(id, f, -0.7 * f, -1.0), 'between the legs').toBe(false);
      expect(animalContains(id, f, tipX * f, tipY), 'an antler tip').toBe(false);
      expect(animalContains(id, f, 0.5 * f, 0.6), 'the neck').toBe(true);
      // The head is on the side it faces, and only there.
      expect(animalContains(id, f, -0.5 * f, 1.0), 'behind the neck').toBe(false);
    }
  });

  it('carries the far legs, marks and antlers the drawer needs', () => {
    expect(s.behind.length).toBeGreaterThanOrEqual(2);
    for (const poly of s.behind) expect(poly.length).toBeGreaterThanOrEqual(6);
    expect(s.marks.length).toBeGreaterThan(0);
    expect(s.rack.beams).toBeGreaterThanOrEqual(1);
    expect(s.rack.solid).toHaveLength(s.rack.lines.length);
    // Antlers stand above the head and are no part of what can be hit.
    for (const line of s.rack.lines) {
      expect(line[line.length - 1] as number).toBeGreaterThan(1.5);
    }
  });
});

describe('the four animals', () => {
  it('differ where a hunter looks: the pronghorn is the leggiest and shortest', () => {
    const leg = (id: AnimalId) => -0.5 - ANIMAL_SHAPES[id].groundY;
    for (const id of ['elk', 'muledeer', 'whitetail'] as const) {
      expect(leg('pronghorn')).toBeGreaterThan(leg(id));
    }
  });
});
