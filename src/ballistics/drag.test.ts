import { describe, expect, it } from 'vitest';
import { dragCoefficient, dragTable } from './drag';

describe('drag tables', () => {
  it('G1 has the standard landmarks', () => {
    expect(dragCoefficient('G1', 0)).toBeCloseTo(0.2629, 4);
    expect(dragCoefficient('G1', 1.4)).toBeCloseTo(0.6625, 4);
    expect(dragCoefficient('G1', 2.5)).toBeCloseTo(0.5397, 4);
    let peak = 0;
    let peakMach = 0;
    for (let m = 0; m <= 5; m += 0.005) {
      const cd = dragCoefficient('G1', m);
      if (cd > peak) {
        peak = cd;
        peakMach = m;
      }
    }
    expect(peak).toBeGreaterThan(0.65);
    expect(peak).toBeLessThan(0.67);
    expect(peakMach).toBeGreaterThan(1.3);
    expect(peakMach).toBeLessThan(1.5);
  });

  it('G7 has the standard landmarks', () => {
    expect(dragCoefficient('G7', 0)).toBeCloseTo(0.1198, 4);
    expect(dragCoefficient('G7', 2.5)).toBeCloseTo(0.2697, 4);
    let peak = 0;
    let peakMach = 0;
    for (let m = 0; m <= 5; m += 0.005) {
      const cd = dragCoefficient('G7', m);
      if (cd > peak) {
        peak = cd;
        peakMach = m;
      }
    }
    expect(peak).toBeGreaterThan(0.39);
    expect(peak).toBeLessThan(0.41);
    expect(peakMach).toBeGreaterThan(1.0);
    expect(peakMach).toBeLessThan(1.1);
  });

  it.each(['G1', 'G7'] as const)('%s is a well-formed table', (model) => {
    const t = dragTable(model);
    expect(t.length % 2).toBe(0);
    expect(t.length / 2).toBe(model === 'G1' ? 79 : 84);
    expect(t[0]).toBe(0);
    expect(t[t.length - 2]).toBe(5);
    for (let i = 2; i < t.length; i += 2) {
      expect(t[i] as number).toBeGreaterThan(t[i - 2] as number);
      const cd = t[i + 1] as number;
      expect(cd).toBeGreaterThan(0.1);
      expect(cd).toBeLessThan(0.7);
      // No typo-sized jumps: the steepest real step (G7 through Mach 1) is under 0.1.
      expect(Math.abs(cd - (t[i - 1] as number))).toBeLessThan(0.1);
    }
  });

  it('interpolates linearly and clamps outside the table', () => {
    // Halfway between two entries is the mean of their values.
    const t = dragTable('G7');
    const mid = ((t[40] as number) + (t[42] as number)) / 2;
    expect(dragCoefficient('G7', mid)).toBeCloseTo(((t[41] as number) + (t[43] as number)) / 2, 10);
    expect(dragCoefficient('G7', -1)).toBe(t[1]);
    expect(dragCoefficient('G7', 9)).toBe(t[t.length - 1]);
    expect(dragCoefficient('G1', 9)).toBe(dragTable('G1')[157]);
  });
});
