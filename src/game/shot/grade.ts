// What is right, and whether what was said is. Pure: no world, no events.
import { clockSide, windHold, type Solver } from '../../ballistics';
import { GRADING } from '../../content/grading';
import { plateContains, roundToClick } from '../../optics';
import type { Grade, ItemGrade, MissCause, Question, Rifle, Said, Truth } from '../../sim/types';

/** Where a flown shot landed relative to the plate's centre, mils (+x right, +y up). */
export interface Impact {
  x: number;
  y: number;
}

/** 12 and 6 are worth nothing, 3 and 9 everything (docs/design.md → "The clock"). */
const CLOCK_VALUE_OF_HOUR: readonly number[] = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1];

/** A clock hour's value as an index into `CLOCK_VALUES`: 0 none, 1 half, 2 most, 3 full. */
export function clockValueOf(hour: number): number {
  const h = ((Math.round(hour) % 12) + 12) % 12;
  return CLOCK_VALUE_OF_HOUR[h] as number;
}

/** What is right for a question, for this rifle. Asks the solver; call it once per question. */
export function truthOf(q: Question, solver: Solver, rifle: Rifle): Truth {
  const unit = rifle.scope.unit;
  const wind = q.wind;
  return {
    range: q.range,
    // `+ 0` turns a rounded -0 into 0, so truths compare cleanly.
    elev: roundToClick(solver.at(q.range).elev, unit) + 0,
    wind: wind ? roundToClick(windHold(solver, q.range, wind.speed, wind.clock), unit) + 0 : 0,
    reading: q.dim === 'w' ? q.plateW : q.plateH,
    clockValue: wind ? clockValueOf(wind.clock) : 0,
    clockHold: wind ? clockSide(wind.clock) : 0,
  };
}

/** Whether an impact is on the question's plate. An impact exactly on the edge is a hit. */
export function impactHits(q: Question, x: number, y: number): boolean {
  // Pulled towards the centre by the float allowance, so "exactly one click off" on a
  // gauge bar doesn't turn on the last bit of a subtraction.
  const e = GRADING.eps;
  const px = x > e ? x - e : x < -e ? x + e : 0;
  const py = y > e ? y - e : y < -e ? y + e : 0;
  return plateContains(q.shape, q.plateW, q.plateH, px, py);
}

/** A said value within `tol` of the true one. NaN (not answered) is never within. */
function within(said: number, truth: number, tol: number): boolean {
  return Math.abs(said - truth) <= tol + GRADING.eps;
}

/** The hold is on the other side of the plate from where the wind needs it. */
function wrongSide(truth: Truth, said: Said): boolean {
  return said.wind * truth.wind < 0;
}

function callTolerance(truth: Truth): number {
  return Math.max(GRADING.callMils, GRADING.callFrac * Math.abs(truth.wind));
}

function itemGrades(q: Question, each: (index: number) => boolean): ItemGrade[] {
  const out: ItemGrade[] = [];
  for (let i = 0; i < q.items.length; i++) out.push({ item: q.items[i] as number, right: each(i) });
  return out;
}

/**
 * Grades a finished question. `impact` is where the shot landed for the kinds that fly
 * one (dope, windDope, call, whole) and null for the ones that don't (read, mill, clock).
 * `_rifle` is part of the signature for tolerances that may come to depend on the scope;
 * today every tolerance is in mils.
 */
export function gradeQuestion(
  q: Question,
  truth: Truth,
  said: Said,
  impact: Impact | null,
  _rifle: Rifle,
): Grade {
  const kind = q.kind;
  const flown = kind !== 'read' && kind !== 'mill' && kind !== 'clock';
  const hit = flown && impact !== null && impactHits(q, impact.x, impact.y);
  let right = hit;
  let cause: MissCause = 'wind';
  let items: ItemGrade[] | null = null;

  switch (kind) {
    case 'dope':
      cause = 'elev';
      break;
    case 'windDope':
    case 'call':
      cause = wrongSide(truth, said) ? 'windSide' : 'wind';
      break;
    case 'whole': {
      const rangeOk = within(said.range, truth.range, GRADING.rangeFrac * truth.range);
      const callOk = within(said.wind, truth.wind, callTolerance(truth));
      // A light wind's hold can sit a hair across the centre line and still be inside the
      // tolerance: that is not the wrong side.
      const side = !callOk && wrongSide(truth, said);
      // Item 0 is the milling item, item 1 the call item; each is graded on its own
      // part, whatever the bullet did.
      items = itemGrades(q, (i) => (i === 0 ? rangeOk : callOk));
      if (!rangeOk) cause = 'range';
      else if (side) cause = 'windSide';
      else if (
        impact !== null &&
        said.range !== truth.range &&
        impactHits(q, impact.x, 0) &&
        !impactHits(q, 0, impact.y)
      ) {
        // The wind was held well enough and it still went over or under: that is the
        // few percent of range error that the milling tolerance lets through.
        cause = 'range';
      } else cause = 'wind';
      break;
    }
    case 'read': {
      const tol = truth.reading < GRADING.readSplit ? GRADING.readSmall : GRADING.readLarge;
      right = within(said.reading, truth.reading, tol);
      cause = 'reading';
      break;
    }
    case 'mill':
      right = within(said.range, truth.range, GRADING.rangeFrac * truth.range);
      cause = 'range';
      break;
    case 'clock': {
      const valueOk = said.clockValue === truth.clockValue;
      right = valueOk && said.clockHold === truth.clockHold;
      cause = valueOk ? 'clockHold' : 'clockValue';
      break;
    }
  }

  return {
    right,
    items: items ?? itemGrades(q, () => right),
    cause: right ? null : cause,
    flown,
    impactX: flown && impact ? impact.x : 0,
    impactY: flown && impact ? impact.y : 0,
    hit,
    truth,
    said,
  };
}

/** The grade of a question dropped unanswered (the par clock): wrong all round, nothing flown. */
export function abandonedGrade(q: Question, truth: Truth, said: Said): Grade {
  return {
    right: false,
    items: itemGrades(q, () => false),
    cause: 'time',
    flown: false,
    impactX: 0,
    impactY: 0,
    hit: false,
    truth,
    said,
  };
}
