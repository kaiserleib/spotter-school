// Hit-testing an animal. Pure. Everything is in CHEST UNITS about the middle of the chest
// line (`src/content/animalShapes.ts`), +y up; `facing` is 1 when the animal faces right,
// -1 when it faces left (the outline is mirrored about x = 0).
import { animalById } from '../content/animals';
import type { AnimalId } from '../content/animals';
import { ANIMAL_SHAPES } from '../content/animalShapes';

/** Whether `(x, y)` is on the animal (body, neck, head or legs). */
export function animalContains(id: AnimalId, facing: -1 | 1, x: number, y: number): boolean {
  const p = ANIMAL_SHAPES[id].body;
  const px = x * facing;
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i] as number;
    const yi = p[i + 1] as number;
    const xj = p[j] as number;
    const yj = p[j + 1] as number;
    if (yi > y !== yj > y && px < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The vital zone's radius, chest units. */
export function vitalRadius(id: AnimalId): number {
  const a = animalById(id);
  return a.vital.imperial / a.chest.imperial / 2;
}

/** Where the vital zone's centre is for an animal facing `facing`, chest units. */
export function vitalCentreX(id: AnimalId, facing: -1 | 1): number {
  return ANIMAL_SHAPES[id].vitalX * facing;
}
export function vitalCentreY(id: AnimalId): number {
  return ANIMAL_SHAPES[id].vitalY;
}

/** Whether `(x, y)` is in the vital zone. The edge counts. */
export function vitalContains(id: AnimalId, facing: -1 | 1, x: number, y: number): boolean {
  const dx = x - vitalCentreX(id, facing);
  const dy = y - vitalCentreY(id);
  const r = vitalRadius(id);
  return dx * dx + dy * dy <= r * r + 1e-12;
}
