// STUB (T06 fills this): everything Mirage says, by mood. One line each for now, so the
// modules that speak have something to show.
import type { MirageMood } from '../sim/types';

/** `{n}` is replaced with the number an event carries. */
export const MIRAGE_LINES: Readonly<Record<MirageMood, readonly string[]>> = {
  open: ["CARD'S OPEN. ENJOY IT."],
  correct: ['MISS.'],
  praise: ['IMPACT.'],
  peek: ['LOOKING IT UP. NOTED.'],
  strike: ['THAT IS {n}.'],
  cease: ['CEASE FIRE. OFF THE LINE.'],
  pass: ['QUALIFIED.'],
  guilt: ["{n} DAYS. THE WIND DIDN'T TAKE {n} DAYS OFF."],
  coldHit: ['COLD BORE, ON STEEL.'],
  coldMiss: ['COLD BORE, IN THE DIRT.'],
  stage: ['STAGE {n}. SHOOTER READY.'],
};
