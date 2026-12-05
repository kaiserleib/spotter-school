import { describe, expect, it } from 'vitest';
import { DEFAULT_RIFLE, FIELD_LIMITS, LOADS, rifleFromLoad } from '../content/loads';
import type { Rifle } from '../sim/types';
import {
  ballisticsChanged,
  clampField,
  convertRifle,
  normalizeRifle,
  RIFLE_NAME_MAX,
  RIFLE_NUMBER_FIELDS,
} from './rifle';

const rifle = (patch: Partial<Rifle> = {}): Rifle => ({
  ...DEFAULT_RIFLE,
  scope: { ...DEFAULT_RIFLE.scope },
  ...patch,
});

describe('clampField', () => {
  it('rounds to the field decimals and clamps to its limits', () => {
    expect(clampField('imperial', 'bc', 0.31549)).toBe(0.315);
    expect(clampField('imperial', 'sightHeight', 1.756)).toBe(1.76);
    expect(clampField('metric', 'sightHeight', 4.44)).toBe(4.4);
    expect(clampField('imperial', 'mv', 9000)).toBe(FIELD_LIMITS.imperial.mv[1]);
    expect(clampField('metric', 'temp', -80)).toBe(FIELD_LIMITS.metric.temp[0]);
  });
});

describe('convertRifle', () => {
  it('converts every unit-bearing field, rounded to the field', () => {
    const m = convertRifle(rifle({ altitude: 5000 }), 'metric');
    expect(m.system).toBe('metric');
    expect(m.mv).toBe(826);
    expect(m.sightHeight).toBe(5.1);
    expect(m.zero).toBe(91);
    expect(m.temp).toBe(15);
    expect(m.pressure).toBe(1013);
    expect(m.altitude).toBe(1524);
    // Unitless and grains stay as they are.
    expect(m.bc).toBe(DEFAULT_RIFLE.bc);
    expect(m.weight).toBe(DEFAULT_RIFLE.weight);
    expect(m.humidity).toBe(DEFAULT_RIFLE.humidity);
    expect(m.name).toBe(DEFAULT_RIFLE.name);
    expect(m.scope).toEqual(DEFAULT_RIFLE.scope);
  });

  it('returns a copy, also when the system is already right', () => {
    const r = rifle();
    const same = convertRifle(r, 'imperial');
    expect(same).toEqual(r);
    expect(same).not.toBe(r);
    expect(same.scope).not.toBe(r.scope);
  });

  it('there and back lands within the rounding of each field', () => {
    // Half a metric step, seen from imperial, plus half an imperial step.
    const tol: Record<(typeof RIFLE_NUMBER_FIELDS)[number], number> = {
      mv: 0.5 * 3.2809 + 0.5,
      bc: 0,
      weight: 0,
      sightHeight: 0.05 / 2.54 + 0.005,
      zero: 0.5 * 1.0937 + 0.5,
      temp: 0.5 * 1.8 + 0.5,
      pressure: 0.5 / 33.8639 + 0.005,
      altitude: 0.5 * 3.2809 + 0.5,
      humidity: 0,
    };
    for (const load of LOADS) {
      const a = { ...rifleFromLoad(load), altitude: 4321, temp: 71, pressure: 27.43 };
      const back = convertRifle(convertRifle(a, 'metric'), 'imperial');
      for (const f of RIFLE_NUMBER_FIELDS) {
        expect(Math.abs(back[f] - a[f]), `${load.id} ${f}`).toBeLessThanOrEqual(tol[f] + 1e-9);
      }
      expect(back.system).toBe('imperial');
      expect(back.drag).toBe(a.drag);
    }
  });

  it('a second round trip changes nothing more for standard numbers', () => {
    const once = convertRifle(convertRifle(rifle(), 'metric'), 'imperial');
    expect(once.zero).toBe(100);
    expect(once.temp).toBe(59);
    expect(once.pressure).toBeCloseTo(29.91, 2);
  });

  it('keeps converted numbers inside the target limits', () => {
    const m = convertRifle(rifle({ altitude: 15000, temp: 130, zero: 25 }), 'metric');
    expect(m.altitude).toBeLessThanOrEqual(FIELD_LIMITS.metric.altitude[1]);
    expect(m.temp).toBeLessThanOrEqual(FIELD_LIMITS.metric.temp[1]);
    expect(m.zero).toBeGreaterThanOrEqual(FIELD_LIMITS.metric.zero[0]);
  });
});

describe('normalizeRifle', () => {
  it('passes a valid rifle through unchanged, as a copy', () => {
    for (const load of LOADS) {
      const r = rifleFromLoad(load);
      expect(normalizeRifle(r)).toEqual(r);
      const m = convertRifle(r, 'metric');
      expect(normalizeRifle(m)).toEqual(m);
    }
    expect(normalizeRifle(DEFAULT_RIFLE)).not.toBe(DEFAULT_RIFLE);
  });

  it('is null for anything that is not an object', () => {
    for (const v of [null, undefined, 3, 'r', []]) expect(normalizeRifle(v)).toBeNull();
  });

  it('defaults a metric rifle from metric numbers', () => {
    const r = normalizeRifle({ system: 'metric' }) as Rifle;
    expect(r).toEqual(convertRifle(DEFAULT_RIFLE, 'metric'));
  });

  it('cuts long names and falls back on an empty one', () => {
    expect(normalizeRifle({ name: 'X'.repeat(80) })?.name).toHaveLength(RIFLE_NAME_MAX);
    expect(normalizeRifle({ name: '   ' }, 'RIFLE 2')?.name).toBe('RIFLE 2');
  });
});

describe('ballisticsChanged', () => {
  it('is false for the same rifle and for changes that do not move the trajectory', () => {
    const a = rifle();
    expect(ballisticsChanged(a, rifle())).toBe(false);
    expect(ballisticsChanged(a, rifle({ name: 'OTHER' }))).toBe(false);
    expect(ballisticsChanged(a, rifle({ weight: 147 }))).toBe(false);
    expect(
      ballisticsChanged(a, rifle({ scope: { unit: 'moa', plane: 'sfp', pattern: 'moahash' } })),
    ).toBe(false);
  });

  it('is true for each input of the trajectory', () => {
    const a = rifle();
    const patches: Partial<Rifle>[] = [
      { mv: a.mv + 10 },
      { bc: a.bc + 0.01 },
      { drag: 'G1' },
      { sightHeight: a.sightHeight + 0.1 },
      { zero: 200 },
      { temp: 80 },
      { airBy: 'altitude' },
      { pressure: 28 },
      { altitude: 3000 },
      { humidity: 10 },
    ];
    for (const p of patches) expect(ballisticsChanged(a, rifle(p)), JSON.stringify(p)).toBe(true);
    expect(ballisticsChanged(a, convertRifle(a, 'metric'))).toBe(true);
  });
});
