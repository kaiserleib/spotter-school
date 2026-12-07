// The Hunt's question maker: an animal, a range that is fair for this rifle, the way it
// faces and a light wind. Pure, like the rest of the drill.
import { windHold } from '../../ballistics';
import type { Solver } from '../../ballistics';
import { animalById, HUNT_MIN_RANGE } from '../../content/animals';
import type { AnimalDef } from '../../content/animals';
import { GRADING, SCOPE_VIEW } from '../../content/grading';
import { HUNT_RULES } from '../../content/hunt';
import {
  FULL_HOURS,
  HUNT_BANDS,
  ITEMS,
  PART_HOURS,
  WIND_STRENGTHS,
  itemsOf,
} from '../../content/items';
import type { ItemDef } from '../../content/items';
import type { Rng } from '../../engine/rng';
import { subtend, vitalRadius } from '../../optics';
import type { Question, WindCall } from '../../sim/types';

/** Hunt ranges are multiples of this, yards and metres alike. */
export const HUNT_RANGE_STEP = 5;
/** The scope starts at high power when the chest reads under this, mils, and the hold still fits. */
export const HUNT_ZOOM_BELOW = 1.3;

const HUNT_ITEMS: readonly number[] = itemsOf('hunt');
/** Every hour a wind can be called from that is worth anything. */
const WIND_HOURS: readonly number[] = [...FULL_HOURS, ...PART_HOURS];

function huntItem(id: number): ItemDef & { animal: NonNullable<ItemDef['animal']> } {
  const item = ITEMS[id];
  if (!item || item.kind !== 'hunt' || !item.animal) throw new Error(`drill: no hunt item ${id}`);
  return item as ItemDef & { animal: NonNullable<ItemDef['animal']> };
}

/** How far the reticle can be laid off the vital zone at a power, with room left over, mils. */
export function huntHoldLimit(zoom: 1 | 2): number {
  return SCOPE_VIEW.aimLimit / zoom - HUNT_RULES.holdRoom;
}

/**
 * The power a hunt question starts at: high when the chest is small and the hold-over can
 * still be laid there, low otherwise. 0 when the hold fits at neither (the range is not asked).
 */
export function huntZoom(chestMils: number, holdY: number): 0 | 1 | 2 {
  const hold = Math.abs(holdY);
  if (chestMils < HUNT_ZOOM_BELOW && hold <= huntHoldLimit(2) + GRADING.eps) return 2;
  return hold <= huntHoldLimit(1) + GRADING.eps ? 1 : 0;
}

/** The chest can be read against the reticle and the hold-over can be laid: this range can be asked. */
function askable(a: AnimalDef, range: number, solver: Solver): boolean {
  const system = solver.rifle.system;
  const chest = subtend(a.chest[system], range, system);
  if (chest < HUNT_RULES.minChestMils - GRADING.eps) return false;
  if (chest > HUNT_RULES.maxChestMils + GRADING.eps) return false;
  return huntZoom(chest, solver.at(range).elev) !== 0;
}

/**
 * Whether ranging the animal wrong by `GRADING.fairRangeFrac` either way and holding
 * perfectly for the range said still lands in the vital zone.
 */
export function isFairHunt(a: AnimalDef, range: number, solver: Solver): boolean {
  const system = solver.rifle.system;
  const radius = vitalRadius(a.id) * subtend(a.chest[system], range, system);
  const hold = solver.at(range).elev;
  for (let sign = -1; sign <= 1; sign += 2) {
    const said = range * (1 + sign * GRADING.fairRangeFrac);
    if (Math.abs(solver.at(said).elev - hold) > radius + GRADING.eps) return false;
  }
  return true;
}

/** A hunt item's band, cut to its animal's furthest range: every multiple of the step, first to last. */
function bandSteps(item: ItemDef, a: AnimalDef): [number, number] {
  const band = HUNT_BANDS[item.band];
  if (!band) throw new Error(`drill: no hunt band ${item.band}`);
  const last = item.band === HUNT_BANDS.length - 1;
  const top = Math.min(a.maxRange, last ? band[1] : band[1] - HUNT_RANGE_STEP);
  return [Math.ceil(band[0] / HUNT_RANGE_STEP), Math.floor(top / HUNT_RANGE_STEP)];
}

/**
 * The ranges a hunt item is asked at with this rifle: those of its band where the chest can
 * be read and the hold laid, and of those only the fair ones (`isFairHunt`) when there are
 * any. Empty when the rifle can't hold over that far at all. Allocates: once per question.
 */
export function huntRanges(itemId: number, solver: Solver): number[] {
  const item = huntItem(itemId);
  const a = animalById(item.animal);
  const [lo, hi] = bandSteps(item, a);
  const ok: number[] = [];
  const fair: number[] = [];
  for (let i = lo; i <= hi; i++) {
    const range = i * HUNT_RANGE_STEP;
    if (!askable(a, range, solver)) continue;
    ok.push(range);
    if (isFairHunt(a, range, solver)) fair.push(range);
  }
  return fair.length > 0 ? fair : ok;
}

/**
 * The hunt items this rifle can be asked at all: those with a range in their band. Every
 * hunt item when none has one (no rifle the app accepts is that weak at 100).
 */
export function fairHuntItems(solver: Solver): number[] {
  const out = HUNT_ITEMS.filter((id) => huntRanges(id, solver).length > 0);
  return out.length > 0 ? out : HUNT_ITEMS.slice();
}

/**
 * For an item with no range of its own for this rifle: the askable range nearest its band,
 * nearer first, then further. `HUNT_MIN_RANGE` if the animal has none at all.
 */
function nearestAskable(item: ItemDef, a: AnimalDef, solver: Solver): number {
  const [lo, hi] = bandSteps(item, a);
  for (let i = lo - 1; i * HUNT_RANGE_STEP >= HUNT_MIN_RANGE; i--) {
    if (askable(a, i * HUNT_RANGE_STEP, solver)) return i * HUNT_RANGE_STEP;
  }
  for (let i = hi + 1; i * HUNT_RANGE_STEP <= a.maxRange; i++) {
    if (askable(a, i * HUNT_RANGE_STEP, solver)) return i * HUNT_RANGE_STEP;
  }
  return HUNT_MIN_RANGE;
}

/** A light wind, or none; eased until its hold-off is inside `HUNT_RULES.windShare` of the limit. */
function huntWind(range: number, zoom: 1 | 2, solver: Solver, rng: Rng): WindCall | null {
  if (rng.chance(HUNT_RULES.calmChance)) return null;
  const system = solver.rifle.system;
  const strength = WIND_STRENGTHS[system][rng.pick(HUNT_RULES.windStrengths)];
  if (!strength) throw new Error('drill: no hunt wind strength');
  const wind = { speed: rng.int(strength[0], strength[1]), clock: rng.pick(WIND_HOURS) };
  const most = (SCOPE_VIEW.aimLimit / zoom) * HUNT_RULES.windShare;
  const perUnit = Math.abs(windHold(solver, range, 1, wind.clock));
  if (perUnit * wind.speed > most) wind.speed = Math.max(1, Math.floor(most / perUnit));
  return wind;
}

/**
 * A hunt shot for a hunt item: its animal, broadside, facing either way, at one of the
 * item's fair ranges for this rifle, in a light wind or none. When the rifle has no range
 * in the item's band (`huntRanges` is empty) it is asked at the furthest range short of it.
 */
export function huntQuestion(itemId: number, solver: Solver, rng: Rng): Question {
  const item = huntItem(itemId);
  const a = animalById(item.animal);
  const system = solver.rifle.system;
  const ranges = huntRanges(itemId, solver);
  const range = ranges.length > 0 ? rng.pick(ranges) : nearestAskable(item, a, solver);
  const facing = rng.chance(0.5) ? 1 : -1;
  const chest = subtend(a.chest[system], range, system);
  const zoom = huntZoom(chest, solver.at(range).elev) || 1;
  return {
    kind: 'hunt',
    items: [item.id],
    steps: ['range', 'hold'],
    plate: null,
    // What is graded is the vital zone, a circle: `sizeW` and `plateW` are its diameter.
    shape: 'round',
    sizeW: a.vital[system],
    sizeH: a.chest[system],
    plateW: 2 * vitalRadius(a.id) * chest,
    plateH: chest,
    range,
    rangeShown: false,
    wind: huntWind(range, zoom, solver, rng),
    dim: 'h',
    zoom,
    animal: a.id,
    facing,
  };
}
