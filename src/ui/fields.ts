// The rifle setup screen as data (docs/design.md → "The rifle and the scope"): every field
// of a profile in display order, how it reads, and what a new value does to a draft. Pure:
// setters return a new Rifle and never touch the one passed in.
import type { Solver } from '../ballistics';
import { FIELD_LIMITS, LOADS, rifleFromLoad, type LoadPreset } from '../content/loads';
import { patternsFor } from '../content/reticles';
import { ballisticsChanged, clampField, convertRifle, type RifleNumberField } from '../meta';
import { formatAngle } from '../optics';
import type { AngleUnit, DragModel, FocalPlane, PatternId, Rifle, UnitSystem } from '../sim/types';

export type ChoiceFieldId = 'load' | 'system' | 'drag' | 'airBy' | 'unit' | 'plane' | 'pattern';
export type FieldId = RifleNumberField | ChoiceFieldId;

export interface Choice {
  value: string;
  label: string;
}

export interface NumberField {
  kind: 'number';
  id: RifleNumberField;
  label: string;
  /** The unit shown after the value; empty for a bare number. */
  suffix: Readonly<Record<UnitSystem, string>>;
  get(r: Readonly<Rifle>): number;
  /** Clamps and rounds to the field's limits in the rifle's system. */
  set(r: Readonly<Rifle>, v: number): Rifle;
}

export interface ChoiceField {
  kind: 'choice';
  id: ChoiceFieldId;
  label: string;
  /** What it can be for this rifle (the reticle's list depends on the scope's unit). */
  options(r: Readonly<Rifle>): readonly Choice[];
  get(r: Readonly<Rifle>): string;
  /** An unknown value changes nothing. */
  set(r: Readonly<Rifle>, value: string): Rifle;
}

export type Field = NumberField | ChoiceField;

const copy = (r: Readonly<Rifle>): Rifle => ({ ...r, scope: { ...r.scope } });

function num(
  id: RifleNumberField,
  label: string,
  imperial: string,
  metric: string = imperial,
): NumberField {
  return {
    kind: 'number',
    id,
    label,
    suffix: { imperial, metric },
    get: (r) => r[id],
    set: (r, v) => {
      const out = copy(r);
      out[id] = clampField(r.system, id, v);
      return out;
    },
  };
}

// --- Loads ---

/** What the LOAD row says, and the name a draft carries, when the numbers are the player's own. */
export const CUSTOM_LOAD = 'custom';
export const CUSTOM_NAME = 'CUSTOM';

/** The preset's numbers as a rifle in `system` holds them (the velocity converted and rounded). */
function presetIn(load: LoadPreset, system: UnitSystem): Rifle {
  return convertRifle(rifleFromLoad(load), system);
}

/** The preset this rifle still is: its name and all four of its numbers. Null once any was edited. */
export function loadOf(r: Readonly<Rifle>): LoadPreset | null {
  for (const load of LOADS) {
    if (r.name !== load.name) continue;
    const p = presetIn(load, r.system);
    if (r.mv === p.mv && r.bc === p.bc && r.drag === p.drag && r.weight === p.weight) return load;
  }
  return null;
}

/** A profile's name: its load's, or `RIFLE 1`…`3` by slot. Apply it before saving a draft. */
export function profileName(r: Readonly<Rifle>, slot: number): string {
  return loadOf(r)?.name ?? `RIFLE ${slot + 1}`;
}

const LOAD_OPTIONS: readonly Choice[] = [
  ...LOADS.map((l) => ({ value: l.id, label: l.name })),
  { value: CUSTOM_LOAD, label: CUSTOM_NAME },
];

// --- Choices ---

function choice(
  id: ChoiceFieldId,
  label: string,
  options: readonly Choice[] | ((r: Readonly<Rifle>) => readonly Choice[]),
  get: (r: Readonly<Rifle>) => string,
  apply: (out: Rifle, value: string) => Rifle | void,
): ChoiceField {
  const list = typeof options === 'function' ? options : () => options;
  return {
    kind: 'choice',
    id,
    label,
    options: list,
    get,
    set: (r, value) => {
      const out = copy(r);
      if (!list(r).some((o) => o.value === value)) return out;
      return apply(out, value) ?? out;
    },
  };
}

const patternChoices: Readonly<Record<AngleUnit, readonly Choice[]>> = {
  mil: patternsFor('mil').map((p) => ({ value: p.id, label: p.name })),
  moa: patternsFor('moa').map((p) => ({ value: p.id, label: p.name })),
};

/** Every field, in display order. `visibleFields` drops the air field that is not in use. */
export const FIELDS: readonly Field[] = [
  choice(
    'load',
    'LOAD',
    LOAD_OPTIONS,
    (r) => loadOf(r)?.id ?? CUSTOM_LOAD,
    (out, value) => {
      const load = LOADS.find((l) => l.id === value);
      // CUSTOM keeps the numbers and only lets go of the preset's name.
      if (!load) {
        out.name = CUSTOM_NAME;
        return;
      }
      const p = presetIn(load, out.system);
      out.name = load.name;
      out.mv = p.mv;
      out.bc = p.bc;
      out.drag = p.drag;
      out.weight = p.weight;
    },
  ),
  choice(
    'system',
    'UNITS',
    [
      { value: 'imperial', label: 'IMPERIAL' },
      { value: 'metric', label: 'METRIC' },
    ],
    (r) => r.system,
    (out, value) => {
      const was = loadOf(out);
      const next = convertRifle(out, value as UnitSystem);
      // A preset stays that preset in the other system, whatever the rounding did.
      return was ? { ...next, mv: presetIn(was, next.system).mv } : next;
    },
  ),
  num('mv', 'MUZZLE VELOCITY', 'FPS', 'M/S'),
  num('bc', 'BALLISTIC COEFF.', ''),
  choice(
    'drag',
    'DRAG MODEL',
    [
      { value: 'G1', label: 'G1' },
      { value: 'G7', label: 'G7' },
    ],
    (r) => r.drag,
    (out, value) => {
      out.drag = value as DragModel;
    },
  ),
  num('weight', 'BULLET WEIGHT', 'GR'),
  num('sightHeight', 'SIGHT HEIGHT', 'IN', 'CM'),
  num('zero', 'ZERO RANGE', 'YD', 'M'),
  num('temp', 'TEMPERATURE', 'F', 'C'),
  choice(
    'airBy',
    'AIR BY',
    [
      { value: 'pressure', label: 'PRESSURE' },
      { value: 'altitude', label: 'ALTITUDE' },
    ],
    (r) => r.airBy,
    (out, value) => {
      out.airBy = value as Rifle['airBy'];
    },
  ),
  num('pressure', 'PRESSURE', 'INHG', 'HPA'),
  num('altitude', 'ALTITUDE', 'FT', 'M'),
  num('humidity', 'HUMIDITY', '%'),
  choice(
    'unit',
    'SCOPE UNIT',
    [
      { value: 'mil', label: 'MIL' },
      { value: 'moa', label: 'MOA' },
    ],
    (r) => r.scope.unit,
    (out, value) => {
      const unit = value as AngleUnit;
      if (unit === out.scope.unit) return;
      // The old pattern is drawn in the other unit: take the new unit's first.
      out.scope.unit = unit;
      out.scope.pattern = (patternsFor(unit)[0]?.id ?? out.scope.pattern) as PatternId;
    },
  ),
  choice(
    'plane',
    'FOCAL PLANE',
    [
      { value: 'ffp', label: 'FIRST' },
      { value: 'sfp', label: 'SECOND' },
    ],
    (r) => r.scope.plane,
    (out, value) => {
      out.scope.plane = value as FocalPlane;
    },
  ),
  choice(
    'pattern',
    'RETICLE',
    (r) => patternChoices[r.scope.unit],
    (r) => r.scope.pattern,
    (out, value) => {
      out.scope.pattern = value as PatternId;
    },
  ),
];

export function fieldById(id: FieldId): Field {
  return FIELDS.find((f) => f.id === id) as Field;
}

/** The fields shown for this rifle: of pressure and altitude, only the one `airBy` points at. */
export function visibleFields(r: Readonly<Rifle>): Field[] {
  const hidden: FieldId = r.airBy === 'pressure' ? 'altitude' : 'pressure';
  return FIELDS.filter((f) => f.id !== hidden);
}

// --- Reading and writing ---

export interface FieldLimits {
  min: number;
  max: number;
  decimals: number;
}

export function fieldLimits(f: NumberField, system: UnitSystem): FieldLimits {
  const [min, max, decimals] = FIELD_LIMITS[system][f.id];
  return { min, max, decimals };
}

/** What the row shows: `2710 FPS`, `0.315`, `MIL TREE`. */
export function fieldText(f: Field, r: Readonly<Rifle>): string {
  if (f.kind === 'choice') {
    const v = f.get(r);
    return f.options(r).find((o) => o.value === v)?.label ?? v;
  }
  const text = f.get(r).toFixed(fieldLimits(f, r.system).decimals);
  const suffix = f.suffix[r.system];
  // `50%` reads as one thing; every other unit stands apart from its number.
  return suffix === '' ? text : suffix === '%' ? text + suffix : `${text} ${suffix}`;
}

/** The draft with a choice moved on by `dir` options, wrapping round. */
export function cycleChoice(f: ChoiceField, r: Readonly<Rifle>, dir = 1): Rifle {
  const opts = f.options(r);
  const i = opts.findIndex((o) => o.value === f.get(r));
  const next = opts[(((i < 0 ? 0 : i + dir) % opts.length) + opts.length) % opts.length];
  return next ? f.set(r, next.value) : copy(r);
}

/**
 * What typed `text` is worth in a number field: clamped to the field's limits and rounded
 * to its decimals. Null when it is not a number at all (empty, a lone point or sign).
 */
export function validate(f: NumberField, text: string, system: UnitSystem): number | null {
  const t = text.trim();
  if (t === '' || !/\d/.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) ? clampField(system, f.id, v) : null;
}

export interface FieldEntry {
  decimals: number;
  /** Most characters the pad should take, the point included and the sign not. */
  maxLen: number;
  /** The field goes below zero, so the pad needs its sign key. */
  signed: boolean;
}

/** How the pad types into a number field. */
export function fieldEntry(f: NumberField, system: UnitSystem): FieldEntry {
  const { min, max, decimals } = fieldLimits(f, system);
  const whole = String(Math.floor(Math.max(Math.abs(min), Math.abs(max)))).length;
  return { decimals, maxLen: whole + (decimals > 0 ? decimals + 1 : 0), signed: min < 0 };
}

// --- The draft against what is saved ---

export function sameRifle(a: Readonly<Rifle>, b: Readonly<Rifle>): boolean {
  return (
    a.name === b.name &&
    a.weight === b.weight &&
    a.scope.unit === b.scope.unit &&
    a.scope.plane === b.scope.plane &&
    a.scope.pattern === b.scope.pattern &&
    !ballisticsChanged(a, b)
  );
}

/**
 * What leaving the screen has to do with a draft: nothing (`clean`), write it (`save`), or
 * ask first (`confirm`) because writing it would erase what was learned about this rifle.
 */
export type DraftStatus = 'clean' | 'save' | 'confirm';

export function draftStatus(
  saved: Readonly<Rifle>,
  draft: Readonly<Rifle>,
  hasMemory: boolean,
): DraftStatus {
  if (sameRifle(saved, draft)) return 'clean';
  return hasMemory && ballisticsChanged(saved, draft) ? 'confirm' : 'save';
}

/** Where the readout under the reticle looks: 1000 yards or metres. */
export const READOUT_RANGE = 1000;

/** `1000 YD: UP 8.6 MIL, WIND 1.9`: what the rifle the solver was made for does far out. */
export function dopeReadout(solver: Solver, range: number = READOUT_RANGE): string {
  const { system, scope } = solver.rifle;
  const p = solver.at(range);
  const unit = scope.unit;
  const up = formatAngle(p.elev, unit);
  const wind = formatAngle(p.windRef, unit);
  return `${range} ${system === 'imperial' ? 'YD' : 'M'}: UP ${up} ${unit.toUpperCase()}, WIND ${wind}`;
}
