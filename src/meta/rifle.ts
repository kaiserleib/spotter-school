// Rifle profiles as data: repairing one from anything, converting between unit systems,
// and telling whether a change moves the trajectory. Pure.
import { DEFAULT_RIFLE, DEFAULT_SCOPE, FIELD_LIMITS } from '../content/loads';
import { PATTERNS, patternsFor } from '../content/reticles';
import type { PatternId, Rifle, Scope, UnitSystem } from '../sim/types';

/** The numeric fields a profile holds, each with limits in `FIELD_LIMITS`. */
export const RIFLE_NUMBER_FIELDS = [
  'mv',
  'bc',
  'weight',
  'sightHeight',
  'zero',
  'temp',
  'pressure',
  'altitude',
  'humidity',
] as const;
export type RifleNumberField = (typeof RIFLE_NUMBER_FIELDS)[number];

export const RIFLE_NAME_MAX = 24;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Rounds to the field's decimals and clamps to its limits for `system`. */
export function clampField(system: UnitSystem, field: RifleNumberField, v: number): number {
  const [min, max, decimals] = FIELD_LIMITS[system][field];
  const k = 10 ** decimals;
  return Math.min(max, Math.max(min, Math.round(v * k) / k));
}

const FT_PER_M = 1 / 0.3048;
const YD_PER_M = 1 / 0.9144;
const IN_PER_CM = 1 / 2.54;
const INHG_PER_HPA = 1 / 33.8639;

/** Metric → imperial for each field; the inverse is used the other way. */
const TO_IMPERIAL: Readonly<Record<RifleNumberField, (v: number) => number>> = {
  mv: (v) => v * FT_PER_M,
  bc: (v) => v,
  weight: (v) => v,
  sightHeight: (v) => v * IN_PER_CM,
  zero: (v) => v * YD_PER_M,
  temp: (v) => (v * 9) / 5 + 32,
  pressure: (v) => v * INHG_PER_HPA,
  altitude: (v) => v * FT_PER_M,
  humidity: (v) => v,
};

const TO_METRIC: Readonly<Record<RifleNumberField, (v: number) => number>> = {
  mv: (v) => v / FT_PER_M,
  bc: (v) => v,
  weight: (v) => v,
  sightHeight: (v) => v / IN_PER_CM,
  zero: (v) => v / YD_PER_M,
  temp: (v) => ((v - 32) * 5) / 9,
  pressure: (v) => v / INHG_PER_HPA,
  altitude: (v) => v / FT_PER_M,
  humidity: (v) => v,
};

/**
 * The same rifle in `system`: every number converted, rounded to its field's decimals and
 * kept inside its limits. A rifle already in `system` comes back as a copy.
 */
export function convertRifle(rifle: Readonly<Rifle>, system: UnitSystem): Rifle {
  const out: Rifle = { ...rifle, scope: { ...rifle.scope }, system };
  if (rifle.system === system) return out;
  const table = system === 'imperial' ? TO_IMPERIAL : TO_METRIC;
  for (const f of RIFLE_NUMBER_FIELDS) out[f] = clampField(system, f, table[f](rifle[f]));
  return out;
}

const METRIC_DEFAULT_RIFLE: Readonly<Rifle> = convertRifle(DEFAULT_RIFLE, 'metric');

/** A scope whose pattern doesn't belong to its unit gets the unit's first pattern; no scope at all, the default one. */
export function normalizeScope(v: unknown): Scope {
  if (!isObj(v)) return { ...DEFAULT_SCOPE };
  const s = v;
  const unit = s.unit === 'mil' || s.unit === 'moa' ? s.unit : DEFAULT_SCOPE.unit;
  const plane = s.plane === 'ffp' || s.plane === 'sfp' ? s.plane : DEFAULT_SCOPE.plane;
  const known = PATTERNS.find((p) => p.id === s.pattern && p.unit === unit);
  const pattern: PatternId = known ? known.id : (patternsFor(unit)[0]?.id ?? DEFAULT_SCOPE.pattern);
  return { unit, plane, pattern };
}

/** A valid Rifle from an object: bad fields defaulted, numbers clamped and rounded. Null for a non-object. */
export function normalizeRifle(v: unknown, fallbackName = DEFAULT_RIFLE.name): Rifle | null {
  if (!isObj(v)) return null;
  const system: UnitSystem = v.system === 'metric' ? 'metric' : 'imperial';
  const d = system === 'metric' ? METRIC_DEFAULT_RIFLE : DEFAULT_RIFLE;
  const num = (f: RifleNumberField): number => {
    const raw = v[f];
    return clampField(system, f, typeof raw === 'number' && Number.isFinite(raw) ? raw : d[f]);
  };
  const name = typeof v.name === 'string' ? v.name.trim().slice(0, RIFLE_NAME_MAX) : '';
  return {
    name: name || fallbackName,
    system,
    mv: num('mv'),
    bc: num('bc'),
    drag: v.drag === 'G1' || v.drag === 'G7' ? v.drag : d.drag,
    weight: num('weight'),
    sightHeight: num('sightHeight'),
    zero: num('zero'),
    temp: num('temp'),
    airBy: v.airBy === 'altitude' || v.airBy === 'pressure' ? v.airBy : d.airBy,
    pressure: num('pressure'),
    altitude: num('altitude'),
    humidity: num('humidity'),
    scope: normalizeScope(v.scope),
  };
}

/**
 * True when going from `a` to `b` moves the trajectory, so what was learned about `a`'s
 * dope no longer holds. The name, the bullet's weight and the scope don't.
 */
export function ballisticsChanged(a: Readonly<Rifle>, b: Readonly<Rifle>): boolean {
  return (
    // The same numbers mean different things in the other system (600 yards, 600 metres).
    a.system !== b.system ||
    a.mv !== b.mv ||
    a.bc !== b.bc ||
    a.drag !== b.drag ||
    a.sightHeight !== b.sightHeight ||
    a.zero !== b.zero ||
    a.temp !== b.temp ||
    a.airBy !== b.airBy ||
    a.pressure !== b.pressure ||
    a.altitude !== b.altitude ||
    a.humidity !== b.humidity
  );
}
