// Example loads to start a rifle profile from (docs/design.md → "The rifle and the scope").
// Generic numbers for a class of load, not any maker's data: the player edits them.
import type { Rifle, Scope } from '../sim/types';

export interface LoadPreset {
  id: string;
  name: string;
  /** fps */
  mv: number;
  bc: number;
  drag: 'G1' | 'G7';
  /** grains */
  weight: number;
}

export const LOADS: readonly LoadPreset[] = [
  { id: '65-140', name: '6.5 MM 140 GR', mv: 2710, bc: 0.315, drag: 'G7', weight: 140 },
  { id: '308-175', name: '.308 175 GR', mv: 2600, bc: 0.243, drag: 'G7', weight: 175 },
  { id: '6-105', name: '6 MM 105 GR', mv: 2850, bc: 0.275, drag: 'G7', weight: 105 },
  { id: '223-77', name: '.223 77 GR', mv: 2750, bc: 0.19, drag: 'G7', weight: 77 },
];

export const DEFAULT_SCOPE: Scope = { unit: 'mil', plane: 'ffp', pattern: 'miltree' };

/** Standard air, a 100 yard zero, the scope 2 inches over the bore. */
export const IMPERIAL_DEFAULTS = {
  sightHeight: 2,
  zero: 100,
  temp: 59,
  pressure: 29.92,
  altitude: 0,
  humidity: 50,
} as const;

export const METRIC_DEFAULTS = {
  sightHeight: 5,
  zero: 100,
  temp: 15,
  pressure: 1013,
  altitude: 0,
  humidity: 50,
} as const;

/** A rifle profile from a preset, imperial, with the default scope. */
export function rifleFromLoad(load: LoadPreset): Rifle {
  return {
    name: load.name,
    system: 'imperial',
    mv: load.mv,
    bc: load.bc,
    drag: load.drag,
    weight: load.weight,
    ...IMPERIAL_DEFAULTS,
    airBy: 'pressure',
    scope: { ...DEFAULT_SCOPE },
  };
}

/** What a world is built with when no rifle is given (tests, the gallery, a new player). */
export const DEFAULT_RIFLE: Rifle = rifleFromLoad(LOADS[0] as LoadPreset);

/** How many profiles a save keeps. */
export const MAX_PROFILES = 3;

/** What each field accepts on the setup screen: [min, max, decimals], per unit system. */
export const FIELD_LIMITS = {
  imperial: {
    mv: [500, 4500, 0],
    bc: [0.05, 1.2, 3],
    weight: [15, 800, 0],
    sightHeight: [0.5, 5, 2],
    zero: [25, 300, 0],
    temp: [-40, 130, 0],
    pressure: [15, 32, 2],
    altitude: [-1000, 15000, 0],
    humidity: [0, 100, 0],
  },
  metric: {
    mv: [150, 1400, 0],
    bc: [0.05, 1.2, 3],
    weight: [15, 800, 0],
    sightHeight: [1, 13, 1],
    zero: [25, 300, 0],
    temp: [-40, 55, 0],
    pressure: [500, 1090, 0],
    altitude: [-300, 4600, 0],
    humidity: [0, 100, 0],
  },
} as const;
