import { describe, expect, it } from 'vitest';
import { createSolver } from '../ballistics';
import { FIELD_LIMITS, LOADS, rifleFromLoad, type LoadPreset } from '../content/loads';
import { patternsFor } from '../content/reticles';
import { ballisticsChanged, convertRifle, RIFLE_NUMBER_FIELDS } from '../meta';
import { formatAngle } from '../optics';
import type { Rifle } from '../sim/types';
import {
  CUSTOM_LOAD,
  cycleChoice,
  dopeReadout,
  draftStatus,
  fieldById,
  fieldEntry,
  fieldLimits,
  FIELDS,
  fieldText,
  loadOf,
  profileName,
  sameRifle,
  validate,
  visibleFields,
  type ChoiceField,
  type NumberField,
} from './fields';

const load = (i: number): LoadPreset => LOADS[i] as LoadPreset;
const base = (): Rifle => rifleFromLoad(load(0));
const number = (id: string): NumberField => fieldById(id as NumberField['id']) as NumberField;
const choice = (id: string): ChoiceField => fieldById(id as ChoiceField['id']) as ChoiceField;

describe('the field list', () => {
  it('lists every field of a profile once, in the design order', () => {
    expect(FIELDS.map((f) => f.id)).toEqual([
      'load',
      'system',
      'mv',
      'bc',
      'drag',
      'weight',
      'sightHeight',
      'zero',
      'temp',
      'airBy',
      'pressure',
      'altitude',
      'humidity',
      'unit',
      'plane',
      'pattern',
    ]);
    for (const f of RIFLE_NUMBER_FIELDS) expect(fieldById(f).kind).toBe('number');
  });

  it('hides whichever of pressure and altitude is not in use', () => {
    const r = base();
    expect(visibleFields(r).map((f) => f.id)).not.toContain('altitude');
    expect(visibleFields(r).map((f) => f.id)).toContain('pressure');
    const high = choice('airBy').set(r, 'altitude');
    expect(visibleFields(high).map((f) => f.id)).toContain('altitude');
    expect(visibleFields(high).map((f) => f.id)).not.toContain('pressure');
    expect(visibleFields(high)).toHaveLength(FIELDS.length - 1);
  });

  it('labels fit a value row beside their longest value', () => {
    for (const f of FIELDS) expect(f.label.length).toBeLessThanOrEqual(16);
  });
});

describe('number fields', () => {
  it('each reads and writes its own number and nothing else', () => {
    for (const id of RIFLE_NUMBER_FIELDS) {
      const f = number(id);
      const r = base();
      const [min, max] = FIELD_LIMITS.imperial[id];
      const target = (min + max) / 2;
      const next = f.set(r, target);
      expect(f.get(next)).toBe(validate(f, String(target), 'imperial'));
      expect(next).not.toBe(r);
      expect(r).toEqual(base());
      expect({ ...next, [id]: r[id] }).toEqual(r);
    }
  });

  it('clamps to the limits of the rifle’s own system', () => {
    for (const system of ['imperial', 'metric'] as const) {
      const r = convertRifle(base(), system);
      for (const id of RIFLE_NUMBER_FIELDS) {
        const f = number(id);
        const { min, max } = fieldLimits(f, system);
        expect(f.get(f.set(r, 1e9))).toBe(max);
        expect(f.get(f.set(r, -1e9))).toBe(min);
        expect(validate(f, '99999', system)).toBe(max);
      }
    }
  });

  it('rounds to the field’s decimals', () => {
    expect(validate(number('mv'), '2710.6', 'imperial')).toBe(2711);
    expect(validate(number('bc'), '0.31549', 'imperial')).toBe(0.315);
    expect(validate(number('pressure'), '29.926', 'imperial')).toBe(29.93);
    expect(validate(number('sightHeight'), '5.25', 'metric')).toBeCloseTo(5.3, 9);
    expect(validate(number('temp'), '-12', 'imperial')).toBe(-12);
  });

  it('takes nothing for an entry that is not a number', () => {
    for (const text of ['', ' ', '.', '-', '-.']) {
      expect(validate(number('mv'), text, 'imperial')).toBeNull();
    }
    expect(validate(number('bc'), '0.', 'imperial')).toBe(0.05);
  });

  it('tells the pad how to type into it', () => {
    expect(fieldEntry(number('mv'), 'imperial')).toEqual({ decimals: 0, maxLen: 4, signed: false });
    expect(fieldEntry(number('bc'), 'imperial')).toEqual({ decimals: 3, maxLen: 5, signed: false });
    expect(fieldEntry(number('pressure'), 'imperial')).toEqual({
      decimals: 2,
      maxLen: 5,
      signed: false,
    });
    expect(fieldEntry(number('altitude'), 'imperial')).toEqual({
      decimals: 0,
      maxLen: 5,
      signed: true,
    });
    expect(fieldEntry(number('temp'), 'metric').signed).toBe(true);
    // Every limit can be typed in full.
    for (const system of ['imperial', 'metric'] as const) {
      for (const id of RIFLE_NUMBER_FIELDS) {
        const f = number(id);
        const { min, max, decimals } = fieldLimits(f, system);
        const { maxLen } = fieldEntry(f, system);
        expect(Math.abs(min).toFixed(decimals).length).toBeLessThanOrEqual(maxLen);
        expect(max.toFixed(decimals).length).toBeLessThanOrEqual(maxLen);
      }
    }
  });

  it('shows its value with the system’s unit', () => {
    const r = base();
    expect(fieldText(number('mv'), r)).toBe('2710 FPS');
    expect(fieldText(number('bc'), r)).toBe('0.315');
    expect(fieldText(number('pressure'), r)).toBe('29.92 INHG');
    expect(fieldText(number('humidity'), r)).toBe('50%');
    const m = convertRifle(r, 'metric');
    expect(fieldText(number('mv'), m)).toBe(`${m.mv} M/S`);
    expect(fieldText(number('zero'), m)).toBe(`${m.zero} M`);
    expect(fieldText(number('sightHeight'), m)).toBe(`${m.sightHeight.toFixed(1)} CM`);
  });
});

describe('choices', () => {
  it('each reads one of its options and cycles through all of them and round', () => {
    for (const f of FIELDS) {
      if (f.kind !== 'choice') continue;
      let r = base();
      const seen: string[] = [];
      const n = f.options(r).length;
      expect(n).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < n; i++) {
        expect(f.options(r).map((o) => o.value)).toContain(f.get(r));
        seen.push(f.get(r));
        r = cycleChoice(f, r);
      }
      // The system round trip may round numbers; the choice itself is back where it began.
      expect(f.get(r)).toBe(seen[0]);
      expect(new Set(seen).size).toBe(n);
      expect(f.get(cycleChoice(f, base(), -1))).toBe(seen[n - 1]);
    }
  });

  it('ignore a value that is not an option', () => {
    for (const f of FIELDS) {
      if (f.kind === 'choice') expect(f.set(base(), 'nonsense')).toEqual(base());
    }
  });

  it('drag, air, focal plane and reticle change only themselves', () => {
    const r = base();
    expect(choice('drag').set(r, 'G1')).toEqual({ ...r, drag: 'G1' });
    expect(choice('airBy').set(r, 'altitude')).toEqual({ ...r, airBy: 'altitude' });
    expect(choice('plane').set(r, 'sfp')).toEqual({ ...r, scope: { ...r.scope, plane: 'sfp' } });
    expect(choice('pattern').set(r, 'mildot')).toEqual({
      ...r,
      scope: { ...r.scope, pattern: 'mildot' },
    });
    expect(r).toEqual(base());
  });

  it('switching system converts every number, and back lands within rounding', () => {
    const f = choice('system');
    const r = number('altitude').set(number('temp').set(base(), 88), 4300);
    const m = f.set(r, 'metric');
    expect(m).toEqual({ ...convertRifle(r, 'metric') });
    expect(m.system).toBe('metric');
    expect(m.mv).not.toBe(r.mv);
    const back = f.set(m, 'imperial');
    expect(back.system).toBe('imperial');
    for (const id of RIFLE_NUMBER_FIELDS) {
      const [, , decimals] = FIELD_LIMITS.imperial[id];
      // One rounding step of the coarser (metric) field, seen from the imperial side.
      const slack = { mv: 2, sightHeight: 0.03, zero: 1, temp: 1, pressure: 0.02, altitude: 2 }[
        id as string
      ];
      expect(Math.abs(back[id] - r[id])).toBeLessThanOrEqual(slack ?? 10 ** -decimals / 2);
    }
    expect(f.set(r, 'imperial')).toEqual(r);
  });

  it('a preset is still that preset in the other system', () => {
    const f = choice('system');
    for (const l of LOADS) {
      const r = rifleFromLoad(l);
      const m = f.set(r, 'metric');
      expect(loadOf(m)).toBe(l);
      expect(loadOf(f.set(m, 'imperial'))).toBe(l);
      expect(f.set(m, 'imperial').mv).toBe(l.mv);
    }
  });

  it('switching the scope’s unit repairs the pattern to the new unit’s first', () => {
    const f = choice('unit');
    const r = base();
    const moa = f.set(r, 'moa');
    expect(moa.scope).toEqual({
      unit: 'moa',
      plane: r.scope.plane,
      pattern: patternsFor('moa')[0]?.id,
    });
    const tree = choice('pattern').set(moa, 'moatree');
    expect(f.set(tree, 'mil').scope.pattern).toBe(patternsFor('mil')[0]?.id);
    // Setting the unit it already has keeps the pattern.
    expect(f.set(r, 'mil')).toEqual(r);
    expect(f.set(tree, 'moa')).toEqual(tree);
  });

  it('the reticle’s options are the scope unit’s patterns', () => {
    const f = choice('pattern');
    expect(f.options(base()).map((o) => o.value)).toEqual(patternsFor('mil').map((p) => p.id));
    const moa = choice('unit').set(base(), 'moa');
    expect(f.options(moa).map((o) => o.value)).toEqual(patternsFor('moa').map((p) => p.id));
    expect(fieldText(f, moa)).toBe(patternsFor('moa')[0]?.name);
  });
});

describe('the load', () => {
  it('offers the presets and CUSTOM', () => {
    const f = choice('load');
    expect(f.options(base()).map((o) => o.value)).toEqual([...LOADS.map((l) => l.id), CUSTOM_LOAD]);
    expect(f.get(base())).toBe(load(0).id);
    expect(fieldText(f, base())).toBe(load(0).name);
  });

  it('a preset overwrites exactly its fields', () => {
    const f = choice('load');
    let r = base();
    r = number('zero').set(r, 200);
    r = number('temp').set(r, 20);
    r = choice('unit').set(r, 'moa');
    const l = load(1);
    const next = f.set(r, l.id);
    expect(next).toEqual({
      ...r,
      name: l.name,
      mv: l.mv,
      bc: l.bc,
      drag: l.drag,
      weight: l.weight,
    });
    expect(loadOf(next)).toBe(l);
  });

  it('a preset on a metric rifle gets its velocity in m/s', () => {
    const m = convertRifle(base(), 'metric');
    const l = load(2);
    const next = choice('load').set(m, l.id);
    expect(next.mv).toBe(convertRifle(rifleFromLoad(l), 'metric').mv);
    expect(next.system).toBe('metric');
    expect(loadOf(next)).toBe(l);
  });

  it('editing any of its numbers makes it CUSTOM, and editing back makes it the preset again', () => {
    const f = choice('load');
    const r = base();
    for (const next of [
      number('mv').set(r, r.mv + 15),
      number('bc').set(r, r.bc + 0.01),
      number('weight').set(r, r.weight + 1),
      choice('drag').set(r, 'G1'),
    ]) {
      expect(loadOf(next)).toBeNull();
      expect(f.get(next)).toBe(CUSTOM_LOAD);
    }
    expect(loadOf(number('mv').set(number('mv').set(r, 2000), r.mv))).toBe(load(0));
    expect(loadOf(number('zero').set(r, 200))).toBe(load(0));
  });

  it('CUSTOM keeps the numbers and lets go of the name', () => {
    const f = choice('load');
    const r = base();
    const own = f.set(r, CUSTOM_LOAD);
    expect({ ...own, name: r.name }).toEqual(r);
    expect(f.get(own)).toBe(CUSTOM_LOAD);
    expect(ballisticsChanged(r, own)).toBe(false);
  });

  it('names a profile after its load, or its slot', () => {
    expect(profileName(base(), 2)).toBe(load(0).name);
    const own = choice('load').set(base(), CUSTOM_LOAD);
    expect(profileName(own, 0)).toBe('RIFLE 1');
    expect(profileName(number('mv').set(base(), 2000), 2)).toBe('RIFLE 3');
  });
});

describe('the draft against what is saved', () => {
  const saved = base();

  it('an untouched draft is clean, whatever was learned', () => {
    expect(draftStatus(saved, base(), true)).toBe('clean');
    expect(draftStatus(saved, base(), false)).toBe('clean');
  });

  it('a change that moves the trajectory asks first, but only when there is memory to lose', () => {
    const edits: Rifle[] = [
      number('mv').set(saved, 2650),
      number('bc').set(saved, 0.3),
      choice('drag').set(saved, 'G1'),
      number('sightHeight').set(saved, 2.5),
      number('zero').set(saved, 200),
      number('temp').set(saved, 90),
      number('pressure').set(saved, 25),
      number('humidity').set(saved, 10),
      choice('airBy').set(saved, 'altitude'),
      choice('system').set(saved, 'metric'),
      choice('load').set(saved, load(1).id),
    ];
    for (const draft of edits) {
      expect(sameRifle(saved, draft)).toBe(false);
      expect(draftStatus(saved, draft, true)).toBe('confirm');
      expect(draftStatus(saved, draft, false)).toBe('save');
    }
  });

  it('the scope, the weight and the name just save', () => {
    const edits: Rifle[] = [
      choice('unit').set(saved, 'moa'),
      choice('plane').set(saved, 'sfp'),
      choice('pattern').set(saved, 'milhash'),
      number('weight').set(saved, 147),
      { ...saved, name: 'RIFLE 1' },
    ];
    for (const draft of edits) {
      expect(sameRifle(saved, draft)).toBe(false);
      expect(draftStatus(saved, draft, true)).toBe('save');
    }
  });

  it('an edit taken back is clean again', () => {
    const there = number('mv').set(saved, 2000);
    expect(draftStatus(saved, number('mv').set(there, saved.mv), true)).toBe('clean');
  });
});

describe('the readout', () => {
  it('says what the solver says at 1000, in the scope’s unit', () => {
    for (const rifle of [
      base(),
      choice('unit').set(rifleFromLoad(load(1)), 'moa'),
      convertRifle(rifleFromLoad(load(3)), 'metric'),
    ]) {
      const solver = createSolver(rifle);
      const p = solver.at(1000);
      const unit = rifle.scope.unit;
      expect(dopeReadout(solver)).toBe(
        `1000 ${rifle.system === 'imperial' ? 'YD' : 'M'}: UP ${formatAngle(p.elev, unit)} ` +
          `${unit.toUpperCase()}, WIND ${formatAngle(p.windRef, unit)}`,
      );
    }
  });

  it('moves when the muzzle velocity does', () => {
    const slow = number('mv').set(base(), 2400);
    expect(dopeReadout(createSolver(slow))).not.toBe(dopeReadout(createSolver(base())));
  });
});
