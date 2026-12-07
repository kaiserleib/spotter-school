// The words of a question and of a correction, built from the question and its grade so
// the numbers are always the real ones. Pure. The sentences Mirage says are templates in
// `src/content/mirage.ts`; only the question prompts are written here.
import { CLOCK_VALUE_NAMES } from '../../content/grading';
import {
  CORRECTIONS,
  fillLine,
  HUNT_CORRECTIONS,
  HUNT_LINES,
  MIRAGE_LINES,
  MIRAGE_MAX_ROWS,
  RANGE_FLOWN_CORRECTIONS,
  wrapLine,
} from '../../content/mirage';
import { animalById, chestLabel } from '../../content/animals';
import { plateById, plateSizeLabel } from '../../content/plates';
import type { Rng } from '../../engine/rng';
import { formatAngle, formatElev, toUnit } from '../../optics';
import type { AngleUnit, Grade, Question, Rifle, UnitSystem, WindCall } from '../../sim/types';
import { fillable, pickFresh } from './lines';

const RANGE_UNIT: Readonly<Record<UnitSystem, string>> = { imperial: 'YD', metric: 'M' };
const SPEED_UNIT: Readonly<Record<UnitSystem, string>> = { imperial: 'MPH', metric: 'M/S' };
const ANGLE_UNIT: Readonly<Record<AngleUnit, string>> = { mil: 'MIL', moa: 'MOA' };
/** A reading is graded finer than a click, so it is shown finer: decimals by scope unit. */
const READING_DECIMALS: Readonly<Record<AngleUnit, number>> = { mil: 2, moa: 1 };
/** A step that was never answered. */
const UNSAID = '--';

function rangeText(range: number, system: UnitSystem): string {
  return Number.isFinite(range) ? `${Math.round(range)} ${RANGE_UNIT[system]}` : UNSAID;
}

function windText(wind: WindCall, system: UnitSystem): string {
  return `${wind.speed} ${SPEED_UNIT[system]} FROM ${wind.clock}`;
}

/** "8.4 MIL", "28.75 MOA". */
function angleText(mils: number, unit: AngleUnit): string {
  return Number.isFinite(mils)
    ? `${formatAngle(Math.abs(mils), unit)} ${ANGLE_UNIT[unit]}`
    : UNSAID;
}

/** A wind hold with its side, as the entry line shows it: "L 0.8 MIL". A zero hold has no side. */
function holdText(mils: number, unit: AngleUnit): string {
  if (!Number.isFinite(mils)) return UNSAID;
  const text = angleText(mils, unit);
  // Sided by what is shown: a hold that rounds to zero is not left or right of anything.
  if (Number(formatAngle(Math.abs(mils), unit)) === 0) return text;
  return `${mils < 0 ? 'L' : 'R'} ${text}`;
}

/** An elevation with its direction when it is down ("D 0.5 MIL"), and when `up` asks, up too. */
function elevText(mils: number, unit: AngleUnit, up: boolean): string {
  if (!Number.isFinite(mils)) return UNSAID;
  return `${formatElev(mils, unit, up)} ${ANGLE_UNIT[unit]}`;
}

function readingText(mils: number, unit: AngleUnit): string {
  if (!Number.isFinite(mils)) return UNSAID;
  return `${toUnit(mils, unit).toFixed(READING_DECIMALS[unit])} ${ANGLE_UNIT[unit]}`;
}

function clockValueText(index: number): string {
  return CLOCK_VALUE_NAMES[index] ?? UNSAID;
}

function sideText(side: number): string {
  if (!Number.isFinite(side)) return UNSAID;
  return side < 0 ? 'LEFT' : side > 0 ? 'RIGHT' : (CLOCK_VALUE_NAMES[0] as string);
}

/**
 * What the bubble asks for step `stepIndex` of `q`, in the rifle's units. At most two rows
 * of the bubble for any question the drill makes.
 */
export function promptText(q: Question, stepIndex: number, rifle: Rifle): string {
  const sys = rifle.system;
  const step = q.steps[stepIndex] ?? q.steps[0];
  const range = rangeText(q.range, sys);
  switch (step) {
    case 'elev':
      return `${range}. YOUR ELEVATION?`;
    case 'windTyped':
      return q.wind ? `${range}. ${windText(q.wind, sys)}. HOLD?` : `${range}. YOUR WIND HOLD?`;
    case 'reading':
      return q.dim === 'h' ? 'HOW TALL IS IT?' : 'HOW WIDE IS IT?';
    case 'range': {
      if (q.animal) {
        const animal = animalById(q.animal);
        return `${animal.name}. ${chestLabel(animal, sys)}. HOW FAR?`;
      }
      if (!q.plate) return 'HOW FAR?';
      const plate = plateById(q.plate);
      return `${plate.name[sys]}, ${plateSizeLabel(plate, sys)}. HOW FAR?`;
    }
    case 'clockValue':
      return q.wind ? `WIND FROM ${q.wind.clock} O'CLOCK. WORTH?` : 'WHAT IS THE WIND WORTH?';
    case 'clockHold':
      return 'HOLD WHICH WAY?';
    case 'windHold':
      return q.wind ? `${windText(q.wind, sys)}. HOLD AND SEND.` : 'HOLD AND SEND.';
    case 'hold':
      return q.wind ? `${windText(q.wind, sys)}. HOLD OVER. SEND.` : NO_WIND_PROMPT;
    default:
      return '';
  }
}

/** A hunt shot with no wind to hold for. */
export const NO_WIND_PROMPT = 'NO WIND. LUCKY YOU. HOLD OVER.';

/** A hunt shot: the miss is told by `HUNT_LINES` and `HUNT_CORRECTIONS` where they have words for it. */
const isHunt = (q: Question): boolean => q.kind === 'hunt';

export interface MissTexts {
  said: string;
  truth: string;
}

/**
 * What was said and what was right for the step that missed, with units ("520 YD" /
 * "585 YD", "L 0.8 MIL" / "R 1.4 MIL", "HALF" / "FULL"). Both empty when nothing was
 * answered wrongly: a hit, or the par clock running out.
 */
export function missTexts(q: Question, grade: Grade, rifle: Rifle): MissTexts {
  const unit = rifle.scope.unit;
  const { said, truth } = grade;
  switch (grade.cause) {
    case 'range':
      return {
        said: rangeText(said.range, rifle.system),
        truth: rangeText(truth.range, rifle.system),
      };
    case 'elev': {
      // Dialed the wrong way: both carry their direction ("U 0.5 MIL" / "D 0.5 MIL").
      const crossed = said.elev * truth.elev < 0;
      return {
        said: elevText(said.elev, unit, crossed),
        truth: elevText(truth.elev, unit, crossed),
      };
    }
    case 'hold': {
      // Held under where it wanted over, or the reverse: both carry their direction.
      const crossed = said.aimY * truth.holdY < 0;
      return {
        said: elevText(said.aimY, unit, crossed),
        truth: elevText(truth.holdY, unit, crossed),
      };
    }
    case 'wind':
    case 'windSide':
      // A hunt shot's hold-off is where the reticle was laid, not a number that was typed.
      if (isHunt(q)) return { said: holdText(said.aimX, unit), truth: holdText(truth.holdX, unit) };
      return { said: holdText(said.wind, unit), truth: holdText(truth.wind, unit) };
    case 'reading':
      return { said: readingText(said.reading, unit), truth: readingText(truth.reading, unit) };
    case 'clockValue':
      return { said: clockValueText(said.clockValue), truth: clockValueText(truth.clockValue) };
    case 'clockHold':
      return { said: sideText(said.clockHold), truth: sideText(truth.clockHold) };
    default:
      return { said: '', truth: '' };
  }
}

/** A difference of two answers; 0 when either was never given. */
function gap(said: number, truth: number): number {
  return Number.isFinite(said) && Number.isFinite(truth) ? said - truth : 0;
}

/**
 * Every placeholder this miss can fill (`CORRECTION_VARS` in the content file). `{off}`
 * and `{dir}` come from the impact when a shot flew, otherwise from the answers.
 */
export function correctionVars(q: Question, grade: Grade, rifle: Rifle): Record<string, string> {
  const vars: Record<string, string> = {};
  const cause = grade.cause;
  if (cause === null || cause === 'time') return vars;
  const unit = rifle.scope.unit;
  const texts = missTexts(q, grade, rifle);
  vars.said = texts.said;
  vars.was = texts.truth;
  if (q.wind) vars.from = String(q.wind.clock);
  vars.range = rangeText(q.range, rifle.system);

  const { said, truth } = grade;
  if (cause === 'wind' || cause === 'windSide') {
    const x = grade.flown ? grade.impactX : gap(said.wind, truth.wind);
    vars.off = formatAngle(Math.abs(x), unit);
    vars.dir = x < 0 ? 'LEFT' : 'RIGHT';
  } else if (cause === 'elev' || cause === 'hold' || (cause === 'range' && grade.flown)) {
    const y = grade.flown ? grade.impactY : gap(said.elev, truth.elev);
    vars.off = formatAngle(Math.abs(y), unit);
    vars.dir = y < 0 ? 'LOW' : 'HIGH';
  }
  return vars;
}

// A value keeps its unit and its side on one row ("R 1.3 MIL" never breaks): its spaces
// are held by a character the wrap does not split on, and put back afterwards.
const GLUE = '\u0001';

function glued(vars: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(vars)) out[key] = (vars[key] as string).replaceAll(' ', GLUE);
  return out;
}

function wrapGlued(text: string): string[] {
  return wrapLine(text).map((row) => row.replaceAll(GLUE, ' '));
}

/**
 * The correction for a miss, wrapped for the bubble, from a template that has not been
 * `used` lately (the caller keeps one `used` list per `correctionKey`). Templates that
 * this miss cannot fill, or that would not fit the bubble with these numbers, are left out.
 */
export function correctionRows(
  q: Question,
  grade: Grade,
  rifle: Rifle,
  rng: Rng,
  used: string[],
): string[] {
  const vars = glued(correctionVars(q, grade, rifle));
  const group = correctionGroup(q, grade);
  const fillableOnes = group.filter((line) => fillable(line, vars));
  const fitting = fillableOnes.filter(
    (line) => wrapLine(fillLine(line, vars)).length <= MIRAGE_MAX_ROWS,
  );
  // Nothing this miss can fill: one of the plain lines, rather than a brace on screen.
  const pool =
    fitting.length > 0 ? fitting : fillableOnes.length > 0 ? fillableOnes : MIRAGE_LINES.correct;
  const rows = wrapGlued(fillLine(pickFresh(pool, used, rng), vars));
  if (rows.length > MIRAGE_MAX_ROWS) rows.length = MIRAGE_MAX_ROWS;
  return rows;
}

/** The templates a miss is corrected from. */
function correctionGroup(q: Question, grade: Grade): readonly string[] {
  const cause = grade.cause;
  if (cause === null) return MIRAGE_LINES.correct;
  if (isHunt(q)) {
    // On the animal and outside the vitals: that is said first, whatever caused it.
    if (grade.body) return HUNT_LINES.body;
    if (cause === 'range') return HUNT_CORRECTIONS.range;
    if (cause === 'wind') return q.wind ? HUNT_CORRECTIONS.wind : HUNT_CORRECTIONS.calm;
  }
  return cause === 'range' && grade.flown ? RANGE_FLOWN_CORRECTIONS : CORRECTIONS[cause];
}

/** Which `used` list a grade's correction draws against. */
export function correctionKey(grade: Grade): string {
  if (grade.cause === null) return 'correct';
  if (grade.body) return 'correct:body';
  return grade.cause === 'range' && grade.flown ? 'correct:rangeFlown' : `correct:${grade.cause}`;
}

/** Mirage's correction for a miss, with the real numbers. Wrap it with `correctionRows` to keep values whole. */
export function correctionText(q: Question, grade: Grade, rifle: Rifle, rng: Rng): string {
  return correctionRows(q, grade, rifle, rng, []).join(' ');
}
