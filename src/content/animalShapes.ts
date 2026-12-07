// The animals' outlines, as geometry: one description for hit-testing (`src/optics/animal`)
// and for drawing (`src/gfx/animals`).
//
// Coordinates are CHEST UNITS: 1 = the animal's chest depth (withers to brisket). The origin
// is the middle of the chest line, the vertical line just behind the front leg along which
// the chest is measured, so the outline crosses x = 0 at exactly y = +0.5 (withers) and
// y = -0.5 (brisket). +x is toward the head (the animal is authored facing RIGHT), +y is up.
//
// STUB (T31): these are boxes with legs so the sim can be built. T31 draws the real animals.
import type { AnimalId } from './animals';

export interface AnimalShape {
  /**
   * The whole animal that a bullet can strike (body, neck, head, legs) as one closed
   * polygon, x0, y0, x1, y1…, not self-intersecting. Antlers and horns are not in it.
   */
  body: readonly number[];
  /** Centre of the vital zone. Its radius is `vital / chest / 2` from `content/animals`. */
  vitalX: number;
  vitalY: number;
  /** y of the ground under the hooves (negative). */
  groundY: number;
}

const box = (len: number, leg: number): AnimalShape => ({
  body: [
    -len,
    0.5,
    0.25,
    0.5,
    0.7,
    1.1,
    1.15,
    1.1,
    1.15,
    0.8,
    0.75,
    0.75,
    0.4,
    -0.2,
    0.15,
    -0.5,
    0.1,
    -leg,
    -0.1,
    -leg,
    -0.1,
    -0.5,
    -len + 0.25,
    -0.45,
    -len + 0.2,
    -leg,
    -len,
    -leg,
  ],
  vitalX: 0.02,
  vitalY: -0.12,
  groundY: -leg,
});

export const ANIMAL_SHAPES: Readonly<Record<AnimalId, AnimalShape>> = {
  elk: box(1.55, 1.5),
  muledeer: box(1.5, 1.6),
  whitetail: box(1.5, 1.65),
  pronghorn: box(1.45, 1.7),
};
