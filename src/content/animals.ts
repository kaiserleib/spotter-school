// The game animals of the Hunt (docs/design.md → "The Hunt"). An animal is ranged by its
// chest: the depth from the top of the withers to the bottom of the brisket, which is the
// one dimension that barely changes with how the animal stands. Sizes are typical adults,
// rounded; metric players see their own round numbers, not conversions.
import type { UnitSystem } from '../sim/types';

export type AnimalId = 'elk' | 'muledeer' | 'whitetail' | 'pronghorn';

export interface AnimalDef {
  id: AnimalId;
  /** Short name for prompts: "BULL ELK". */
  name: string;
  /** Withers to brisket: inches (imperial), centimetres (metric). */
  chest: Record<UnitSystem, number>;
  /** Diameter of the vital zone (heart and lungs, broadside), same units. */
  vital: Record<UnitSystem, number>;
  /** The furthest it is ever asked at, in the rifle's range unit (yards and metres alike). */
  maxRange: number;
}

const animal = (
  id: AnimalId,
  name: string,
  chestIn: number,
  vitalIn: number,
  chestCm: number,
  vitalCm: number,
  maxRange: number,
): AnimalDef => ({
  id,
  name,
  chest: { imperial: chestIn, metric: chestCm },
  vital: { imperial: vitalIn, metric: vitalCm },
  maxRange,
});

export const ANIMALS: readonly AnimalDef[] = [
  animal('elk', 'BULL ELK', 25, 14, 64, 36, 600),
  animal('muledeer', 'MULE DEER', 19, 10, 48, 25, 500),
  animal('whitetail', 'WHITETAIL', 17, 9, 43, 23, 400),
  animal('pronghorn', 'PRONGHORN', 15, 8, 38, 20, 500),
];

export const ANIMAL_IDS: readonly AnimalId[] = ANIMALS.map((a) => a.id);

export function animalById(id: AnimalId): AnimalDef {
  return ANIMALS.find((a) => a.id === id) as AnimalDef;
}

/** The closest an animal is asked at. */
export const HUNT_MIN_RANGE = 100;

/** "CHEST 25 IN", "CHEST 64 CM". */
export function chestLabel(a: AnimalDef, system: UnitSystem): string {
  return `CHEST ${a.chest[system]} ${system === 'imperial' ? 'IN' : 'CM'}`;
}
