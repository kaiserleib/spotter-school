// The spaced-repetition items (docs/design.md → "Spaced repetition"). An item's id is its
// index in ITEMS and is stored in saves: never reorder, only append.
import type { PlateId, QuestionKind } from '../sim/types';
import { ANIMALS, HUNT_MIN_RANGE, type AnimalId } from './animals';
import { PLATES } from './plates';

export type ItemKind = 'elev' | 'wind' | 'clock' | 'read' | 'mill' | 'call' | 'hunt';

/** The hundreds the dope card lists, in the rifle's range unit. */
export const CARD_RANGES: readonly number[] = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
export const MIN_RANGE = 100;
export const MAX_RANGE = 1000;

/**
 * How big the measured dimension looks, mils: [from, to). Band 0 is the biggest (closest).
 * Reading and milling items are cut by these.
 */
export const ANGLE_BANDS: readonly (readonly [number, number])[] = [
  [2.0, 3.2],
  [1.3, 2.0],
  [0.8, 1.3],
  [0.5, 0.8],
];
/** A plate has a milling item for a band only if the band covers at least this much range. */
export const MILL_MIN_SPAN = 30;

/** Range bands for wind calls: [from, to]. */
export const CALL_BANDS: readonly (readonly [number, number])[] = [
  [200, 400],
  [400, 600],
  [600, 800],
  [800, 1000],
];
/** Wind strengths for calls, whole speeds [from, to]: mph (imperial), m/s (metric). */
export const WIND_STRENGTHS = {
  imperial: [
    [3, 6],
    [7, 12],
    [13, 20],
  ],
  metric: [
    [1, 2],
    [3, 5],
    [6, 9],
  ],
} as const;
/** Clock hours a call uses: full value, and the rest that have any value. 12 and 6 are never called. */
export const FULL_HOURS: readonly number[] = [3, 9];
export const PART_HOURS: readonly number[] = [1, 2, 4, 5, 7, 8, 10, 11];

/**
 * Range bands for the Hunt, in the rifle's range unit (yards and metres alike): [from, to),
 * and the last one takes its top as well. An animal has an item for a band only where its
 * `maxRange` leaves at least `HUNT_MIN_SPAN` of it.
 */
export const HUNT_BANDS: readonly (readonly [number, number])[] = [
  [HUNT_MIN_RANGE, 250],
  [250, 400],
  [400, 600],
];
export const HUNT_MIN_SPAN = 50;

export interface ItemDef {
  id: number;
  /** Stable, readable: "elev:600", "mill:ipsc:1", "call:2:1:full". */
  key: string;
  kind: ItemKind;
  /** elev, wind: the card range. */
  range: number;
  /** clock: 1..12. */
  hour: number;
  /** read: the dimension. */
  dim: 'h' | 'w';
  /** read, mill: index into ANGLE_BANDS. call: index into CALL_BANDS. hunt: index into HUNT_BANDS. */
  band: number;
  /** mill: the plate. */
  plate: PlateId | null;
  /** hunt: the animal. */
  animal: AnimalId | null;
  /** call: index into WIND_STRENGTHS. */
  strength: number;
  /** call: a full-value hour, or a part-value one. */
  full: boolean;
  /** Belongs to the rifle profile: starts again when the load changes. */
  perRifle: boolean;
}

/**
 * The imperial range span [from, to] in which `sizeIn` inches looks `band` big, cut to the
 * course's ranges; null when what is left is narrower than MILL_MIN_SPAN.
 */
export function millSpan(sizeIn: number, band: number): readonly [number, number] | null {
  const b = ANGLE_BANDS[band];
  if (!b) return null;
  const at = (mils: number): number => (sizeIn * 1000) / 36 / mils;
  const from = Math.max(MIN_RANGE, at(b[1]));
  const to = Math.min(MAX_RANGE, at(b[0]));
  return to - from >= MILL_MIN_SPAN ? [from, to] : null;
}

function build(): ItemDef[] {
  const out: ItemDef[] = [];
  const add = (key: string, kind: ItemKind, patch: Partial<ItemDef>): void => {
    out.push({
      id: out.length,
      key,
      kind,
      range: 0,
      hour: 0,
      dim: 'h',
      band: 0,
      plate: null,
      animal: null,
      strength: 0,
      full: false,
      // A hunt item is the hold for an animal at a distance: the rifle's, like its dope.
      perRifle: kind === 'elev' || kind === 'wind' || kind === 'call' || kind === 'hunt',
      ...patch,
    });
  };
  for (const r of CARD_RANGES) add(`elev:${r}`, 'elev', { range: r });
  for (const r of CARD_RANGES) add(`wind:${r}`, 'wind', { range: r });
  for (let h = 1; h <= 12; h++) add(`clock:${h}`, 'clock', { hour: h });
  for (const dim of ['h', 'w'] as const)
    for (let b = 0; b < ANGLE_BANDS.length; b++) add(`read:${dim}:${b}`, 'read', { dim, band: b });
  // Milling measures the plate's height. Which (plate, band) pairs exist is decided on the
  // imperial sizes, so both unit systems share one item list.
  for (const p of PLATES)
    for (let b = 0; b < ANGLE_BANDS.length; b++)
      if (millSpan(p.h.imperial, b)) add(`mill:${p.id}:${b}`, 'mill', { plate: p.id, band: b });
  for (let b = 0; b < CALL_BANDS.length; b++)
    for (let s = 0; s < 3; s++)
      for (const full of [true, false])
        add(`call:${b}:${s}:${full ? 'full' : 'part'}`, 'call', { band: b, strength: s, full });
  // The Hunt (T30), appended: everything above keeps the id it has in every save.
  for (const a of ANIMALS)
    for (let b = 0; b < HUNT_BANDS.length; b++) {
      const band = HUNT_BANDS[b] as readonly [number, number];
      if (Math.min(a.maxRange, band[1]) - band[0] >= HUNT_MIN_SPAN)
        add(`hunt:${a.id}:${b}`, 'hunt', { animal: a.id, band: b });
    }
  return out;
}

export const ITEMS: readonly ItemDef[] = build();
export const ITEM_COUNT = ITEMS.length;
/** How many items there were before the Hunt: the ten units' own. Saves from then have this many. */
export const COURSE_ITEM_COUNT = ITEMS.filter((i) => i.kind !== 'hunt').length;

export function itemsOf(kind: ItemKind): number[] {
  return ITEMS.filter((i) => i.kind === kind).map((i) => i.id);
}

export function itemByKey(key: string): ItemDef | undefined {
  return ITEMS.find((i) => i.key === key);
}

/** The question a lone item is asked as (Cold Bore, review shots). */
export const QUESTION_OF_ITEM: Readonly<Record<ItemKind, QuestionKind>> = {
  elev: 'dope',
  wind: 'windDope',
  clock: 'clock',
  read: 'read',
  mill: 'mill',
  call: 'call',
  hunt: 'hunt',
};
