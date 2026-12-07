// The question maker. Pure functions: an item (or two, for a whole shot), the rifle's
// solver and an rng in; a `Question` out. No world, no events. The truth of a question is
// the shot module's (`truthOf`), and its words are Mirage's.
import { windHold } from '../../ballistics';
import type { Solver } from '../../ballistics';
import { GRADING, REF_WIND, STANDARD_TARGET_SIZE, targetSizeIn } from '../../content/grading';
import {
  ANGLE_BANDS,
  CALL_BANDS,
  FULL_HOURS,
  ITEMS,
  MAX_RANGE,
  MIN_RANGE,
  PART_HOURS,
  QUESTION_OF_ITEM,
  WIND_STRENGTHS,
  itemsOf,
} from '../../content/items';
import type { ItemDef, ItemKind } from '../../content/items';
import { PLATES, plateById } from '../../content/plates';
import type { PlateDef } from '../../content/plates';
import { CLICK } from '../../content/reticles';
import type { Rng } from '../../engine/rng';
import { millRange, plateContains, roundToClick, subtend, toMils } from '../../optics';
import type {
  AngleUnit,
  Question,
  QuestionKind,
  StepKind,
  UnitSystem,
  WindCall,
} from '../../sim/types';
import { huntQuestion } from './hunt';

export {
  fairHuntItems,
  HUNT_RANGE_STEP,
  HUNT_ZOOM_BELOW,
  huntHoldLimit,
  huntQuestion,
  huntRanges,
  huntZoom,
  isFairHunt,
} from './hunt';

/** Milling and reading ranges are multiples of this, yards and metres alike. */
export const RANGE_STEP = 5;
/** Called winds are at multiples of this. */
export const CALL_RANGE_STEP = 25;
/** A clock question's plate looks this tall, mils: [from, to). */
export const CLOCK_LOOKS: readonly [number, number] = [1, 2.5];
/** The scope starts at high power when the measured dimension is under this, mils. */
export const ZOOM_BELOW = 1.3;
/** And for a gauge bar, when its tolerance window is under this, mils. */
export const BAR_ZOOM_BELOW = 0.5;
/** Which strength a clock question's wind blows at (index into WIND_STRENGTHS). */
const CLOCK_STRENGTH = 1;
/** Draws for a fair whole shot before the fallback. */
export const FAIR_TRIES = 8;
/** The whole shot nobody can call unfair. */
export const FAIR_FALLBACK = { plate: 'ipsc', range: 300 } as const;

const STEPS: Readonly<Record<QuestionKind, readonly StepKind[]>> = {
  dope: ['elev'],
  windDope: ['windTyped'],
  read: ['reading'],
  mill: ['range'],
  clock: ['clockValue', 'clockHold'],
  call: ['windTyped'],
  whole: ['range', 'windHold'],
  hunt: ['range', 'hold'],
};

const MILL_ITEMS: readonly number[] = itemsOf('mill');
const CALL_ITEMS: readonly number[] = itemsOf('call');

const FLOAT = 1e-9;

function itemOf(id: number, kind?: ItemKind): ItemDef {
  const item = ITEMS[id];
  if (!item) throw new Error(`drill: no item ${id}`);
  if (kind && item.kind !== kind) throw new Error(`drill: item ${item.key} is not a ${kind} item`);
  return item;
}

// The ranges, in RANGE_STEPs, at which `size` looks at least `minMils` and under `maxMils`,
// inside the course's ranges. Empty when hi < lo.
function stepLo(size: number, maxMils: number, system: UnitSystem): number {
  // Strictly beyond where it looks exactly `maxMils`: a band's top is the next band's.
  const beyond = Math.floor(millRange(size, maxMils, system) / RANGE_STEP + FLOAT) + 1;
  return Math.max(Math.ceil(MIN_RANGE / RANGE_STEP), beyond);
}
function stepHi(size: number, minMils: number, system: UnitSystem): number {
  const upTo = Math.floor(millRange(size, minMils, system) / RANGE_STEP + FLOAT);
  return Math.min(Math.floor(MAX_RANGE / RANGE_STEP), upTo);
}

/**
 * A range where `size` looks between `minMils` and `maxMils`, uniform over the multiples of
 * RANGE_STEP that do. `offCard` keeps it off the hundreds the dope card lists.
 */
function drawRange(
  size: number,
  minMils: number,
  maxMils: number,
  system: UnitSystem,
  offCard: boolean,
  rng: Rng,
): number {
  const lo = stepLo(size, maxMils, system);
  const hi = stepHi(size, minMils, system);
  // No step fits (no plate in the tables does this): the nearest one will do.
  if (hi < lo) {
    rng.next();
    return Math.max(MIN_RANGE, Math.min(MAX_RANGE, lo * RANGE_STEP));
  }
  let range = rng.int(lo, hi) * RANGE_STEP;
  if (offCard && range % 100 === 0) {
    if (range + RANGE_STEP <= hi * RANGE_STEP) range += RANGE_STEP;
    else if (range - RANGE_STEP >= lo * RANGE_STEP) range -= RANGE_STEP;
  }
  return range;
}

function band(index: number): readonly [number, number] {
  const b = ANGLE_BANDS[index];
  if (!b) throw new Error(`drill: no angle band ${index}`);
  return b;
}

function plateQuestion(
  kind: QuestionKind,
  items: number[],
  plate: PlateDef,
  range: number,
  wind: WindCall | null,
  dim: 'h' | 'w',
  system: UnitSystem,
): Question {
  const sizeW = plate.w[system];
  const sizeH = plate.h[system];
  const plateW = subtend(sizeW, range, system);
  const plateH = subtend(sizeH, range, system);
  return {
    kind,
    items,
    steps: [...STEPS[kind]],
    plate: plate.id,
    shape: plate.shape,
    sizeW,
    sizeH,
    plateW,
    plateH,
    range,
    rangeShown: false,
    wind,
    dim,
    zoom: (dim === 'w' ? plateW : plateH) < ZOOM_BELOW ? 2 : 1,
    animal: null,
    facing: 1,
  };
}

/** A gauge bar: `tol` mils either side of the truth, across (`wide`) or up and down. */
function barQuestion(
  kind: QuestionKind,
  item: number,
  range: number,
  wind: WindCall | null,
  tol: number,
  wide: boolean,
  targetSize: number,
  unit: AngleUnit,
): Question {
  // The power it starts at is the standard bar's, so a bigger target looks bigger.
  const zoom = 2 * tol + GRADING.eps < BAR_ZOOM_BELOW ? 2 : 1;
  const window = 2 * targetTolerance(tol, targetSize, unit) + GRADING.eps;
  const long = GRADING.barLong + GRADING.eps;
  return {
    kind,
    items: [item],
    steps: [...STEPS[kind]],
    plate: null,
    shape: 'bar',
    sizeW: 0,
    sizeH: 0,
    plateW: wide ? window : long,
    plateH: wide ? long : window,
    range,
    rangeShown: true,
    wind,
    dim: 'h',
    zoom,
    animal: null,
    facing: 1,
  };
}

function strengthSpeed(strength: number, system: UnitSystem, rng: Rng): number {
  const s = WIND_STRENGTHS[system][strength];
  if (!s) throw new Error(`drill: no wind strength ${strength}`);
  return rng.int(s[0], s[1]);
}

function calledWind(item: ItemDef, system: UnitSystem, rng: Rng): WindCall {
  const speed = strengthSpeed(item.strength, system, rng);
  return { speed, clock: rng.pick(item.full ? FULL_HOURS : PART_HOURS) };
}

/** The tolerance on a call, mils, for a true hold: half the width of a `call` bar. */
export function callTolerance(trueHold: number): number {
  return Math.max(GRADING.callMils, GRADING.callFrac * Math.abs(trueHold));
}

/**
 * Half of a gauge bar's graded dimension, mils: the drill's own tolerance `tol`, or half
 * the target size set (`targetSize`, mils, as this scope's unit has it) when that is
 * bigger. A bar is never tighter than the standard one.
 */
export function targetTolerance(tol: number, targetSize: number, unit: AngleUnit): number {
  return Math.max(tol, toMils(targetSizeIn(targetSize, unit), unit) / 2);
}

/**
 * Whether ranging `plate` at `range` wrong by `GRADING.fairRangeFrac` either way still
 * lands on it vertically, flown as the shot module flies it: the card's come-up for the
 * range said, against the come-up for the true one, both to the click.
 */
export function isFairWhole(plate: PlateDef, range: number, solver: Solver): boolean {
  const system = solver.rifle.system;
  const unit = solver.rifle.scope.unit;
  const w = subtend(plate.w[system], range, system);
  const h = subtend(plate.h[system], range, system);
  const elev = roundToClick(solver.at(range).elev, unit);
  for (let sign = -1; sign <= 1; sign += 2) {
    const said = range * (1 + sign * GRADING.fairRangeFrac);
    const dy = roundToClick(solver.at(said).elev, unit) - elev;
    if (!plateContains(plate.shape, w, h, 0, dy)) return false;
  }
  return true;
}

/**
 * The question a lone item is asked as (`QUESTION_OF_ITEM`), for this solver's rifle.
 * `targetSize` is the TARGET SIZE setting, mils: it sizes the gauge bars and nothing else.
 */
export function questionForItem(
  itemId: number,
  solver: Solver,
  rng: Rng,
  targetSize = STANDARD_TARGET_SIZE,
): Question {
  const item = itemOf(itemId);
  const kind = QUESTION_OF_ITEM[item.kind];
  const system = solver.rifle.system;
  const unit = solver.rifle.scope.unit;
  const clickTol = GRADING.dopeClicks * toMils(CLICK[unit], unit);

  switch (item.kind) {
    case 'elev':
      return barQuestion(kind, item.id, item.range, null, clickTol, false, targetSize, unit);
    case 'wind': {
      const wind = { speed: REF_WIND[system], clock: rng.pick(FULL_HOURS) };
      return barQuestion(kind, item.id, item.range, wind, clickTol, true, targetSize, unit);
    }
    case 'call': {
      const b = CALL_BANDS[item.band];
      if (!b) throw new Error(`drill: no call band ${item.band}`);
      const range = rng.int(b[0] / CALL_RANGE_STEP, b[1] / CALL_RANGE_STEP) * CALL_RANGE_STEP;
      const wind = calledWind(item, system, rng);
      // The window is cut round the truth as the shot module rounds it.
      const hold = roundToClick(windHold(solver, range, wind.speed, wind.clock), unit);
      return barQuestion(kind, item.id, range, wind, callTolerance(hold), true, targetSize, unit);
    }
    case 'clock': {
      const plate = rng.pick(PLATES);
      const range = drawRange(plate.h[system], CLOCK_LOOKS[0], CLOCK_LOOKS[1], system, false, rng);
      const wind = { speed: strengthSpeed(CLOCK_STRENGTH, system, rng), clock: item.hour };
      return plateQuestion(kind, [item.id], plate, range, wind, 'h', system);
    }
    case 'read': {
      const b = band(item.band);
      const size = (p: PlateDef): number => (item.dim === 'w' ? p.w : p.h)[system];
      const fits = PLATES.filter(
        (p) => stepHi(size(p), b[0], system) >= stepLo(size(p), b[1], system),
      );
      const plate = rng.pick(fits.length > 0 ? fits : PLATES);
      const range = drawRange(size(plate), b[0], b[1], system, false, rng);
      return plateQuestion(kind, [item.id], plate, range, null, item.dim, system);
    }
    case 'mill': {
      const b = band(item.band);
      const plate = plateById(item.plate ?? 'ipsc');
      const range = drawRange(plate.h[system], b[0], b[1], system, true, rng);
      return plateQuestion(kind, [item.id], plate, range, null, 'h', system);
    }
    case 'hunt':
      return huntQuestion(item.id, solver, rng);
  }
}

/**
 * A whole shot: range it, then hold the wind. The plate and the range come from the milling
 * item; the wind's strength and full or part value from the call item (its range band is
 * ignored). Only a fair plate and range are used (`isFairWhole`); after FAIR_TRIES unfair
 * draws it is FAIR_FALLBACK, still graded on the same two items.
 */
export function wholeQuestion(
  millItemId: number,
  callItemId: number,
  solver: Solver,
  rng: Rng,
): Question {
  const mill = itemOf(millItemId, 'mill');
  const call = itemOf(callItemId, 'call');
  const system = solver.rifle.system;
  const b = band(mill.band);
  let plate = plateById(mill.plate ?? 'ipsc');
  let range = 0;
  let fair = false;
  for (let i = 0; i < FAIR_TRIES && !fair; i++) {
    range = drawRange(plate.h[system], b[0], b[1], system, true, rng);
    fair = isFairWhole(plate, range, solver);
  }
  if (!fair) {
    plate = plateById(FAIR_FALLBACK.plate);
    range = FAIR_FALLBACK.range;
  }
  const wind = calledWind(call, system, rng);
  // A hold has to be laid inside the view: a weak load in a gale at distance is eased off.
  const perUnit = Math.abs(windHold(solver, range, 1, wind.clock));
  if (perUnit * wind.speed > GRADING.holdMax) {
    wind.speed = Math.max(1, Math.floor(GRADING.holdMax / perUnit));
  }
  return plateQuestion('whole', [mill.id, call.id], plate, range, wind, 'h', system);
}

/**
 * The share of a milling item's ranges that make a fair whole shot for this rifle, 0..1.
 * Walks the item's band, so it allocates: once per string, never per shot.
 */
export function fairShare(millItemId: number, solver: Solver): number {
  const mill = itemOf(millItemId, 'mill');
  const system = solver.rifle.system;
  const b = band(mill.band);
  const plate = plateById(mill.plate ?? 'ipsc');
  const size = plate.h[system];
  const lo = stepLo(size, b[1], system);
  const hi = stepHi(size, b[0], system);
  let fair = 0;
  let of = 0;
  for (let i = lo; i <= hi; i++) {
    const range = i * RANGE_STEP;
    // `drawRange` keeps whole shots off the card's hundreds.
    if (range % 100 === 0 && hi > lo) continue;
    of++;
    if (isFairWhole(plate, range, solver)) fair++;
  }
  return of > 0 ? fair / of : 0;
}

/**
 * The milling items worth asking as a whole shot with this rifle: those whose ranges are
 * fair at least `GRADING.fairShareMin` of the time, so `wholeQuestion` all but never falls
 * back. Every milling item when none qualifies (a rifle too weak for any of it).
 */
export function fairMillItems(solver: Solver): number[] {
  const out = MILL_ITEMS.filter((id) => fairShare(id, solver) >= GRADING.fairShareMin);
  return out.length > 0 ? out : MILL_ITEMS.slice();
}

/**
 * A shot of the Match: any milling item with any call item. `mills` narrows the plates
 * (the director passes `fairMillItems`, worked out once for the string).
 */
export function matchQuestion(solver: Solver, rng: Rng, mills?: readonly number[]): Question {
  const mill = rng.pick(mills && mills.length > 0 ? mills : MILL_ITEMS);
  const call = rng.pick(CALL_ITEMS);
  return wholeQuestion(mill, call, solver, rng);
}
