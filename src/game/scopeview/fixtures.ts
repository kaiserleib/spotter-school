// Questions put straight on show, for this folder's tests and its gallery section. The
// app never calls these: there the question maker makes questions and the shot module
// alone writes `world.shot`.
import { windHold } from '../../ballistics';
import { animalById, type AnimalId } from '../../content/animals';
import { GRADING } from '../../content/grading';
import { plateById } from '../../content/plates';
import { CLICK } from '../../content/reticles';
import { roundToClick, subtend, toMils, vitalRadius } from '../../optics';
import type { PlateId, Question, QuestionKind, StepKind, WindCall } from '../../sim/types';
import type { World } from '../../sim/world';

export interface FixtureOpts {
  kind: QuestionKind;
  range: number;
  /** For the kinds that show a plate; default the 12 in round. */
  plate?: PlateId;
  wind?: WindCall;
  dim?: 'h' | 'w';
  zoom?: 1 | 2;
  /** For a hunt: default the elk, facing right. */
  animal?: AnimalId;
  facing?: -1 | 1;
}

const STEPS: Readonly<Record<QuestionKind, StepKind[]>> = {
  dope: ['elev'],
  windDope: ['windTyped'],
  read: ['reading'],
  mill: ['range'],
  clock: ['clockValue', 'clockHold'],
  call: ['windTyped'],
  whole: ['range', 'windHold'],
  hunt: ['range', 'hold'],
};

/** A question of `kind` for the world's rifle, sized as the design sizes it. */
export function fixtureQuestion(w: World, o: FixtureOpts): Question {
  const sys = w.rifle.system;
  const unit = w.rifle.scope.unit;
  const gauge = o.kind === 'dope' || o.kind === 'windDope' || o.kind === 'call';
  const q: Question = {
    kind: o.kind,
    items: [0],
    steps: STEPS[o.kind],
    plate: null,
    shape: 'bar',
    sizeW: 0,
    sizeH: 0,
    plateW: 0,
    plateH: 0,
    range: o.range,
    rangeShown: gauge,
    wind: o.wind ?? null,
    dim: o.dim ?? 'h',
    zoom: o.zoom ?? 1,
    animal: null,
    facing: 1,
  };
  if (gauge) {
    // The bar is the tolerance: a click each way, or the call's window.
    const clicks = toMils(2 * GRADING.dopeClicks * CLICK[unit], unit);
    const hold = o.wind ? windHold(w.solver, o.range, o.wind.speed, o.wind.clock) : 0;
    const call = 2 * Math.max(GRADING.callMils, GRADING.callFrac * Math.abs(hold));
    q.plateW = o.kind === 'dope' ? GRADING.barLong : o.kind === 'call' ? call : clicks;
    q.plateH = o.kind === 'dope' ? clicks : GRADING.barLong;
  } else if (o.kind === 'hunt') {
    // The chest is the thing of known size; the vital zone is what has to be hit.
    const a = animalById(o.animal ?? 'elk');
    q.animal = a.id;
    q.facing = o.facing ?? 1;
    q.shape = 'round';
    q.sizeH = a.chest[sys];
    q.sizeW = a.vital[sys];
    q.plateH = subtend(q.sizeH, o.range, sys);
    q.plateW = 2 * vitalRadius(a.id) * q.plateH;
  } else {
    const p = plateById(o.plate ?? 'round12');
    q.plate = p.id;
    q.shape = p.shape;
    q.sizeW = p.w[sys];
    q.sizeH = p.h[sys];
    q.plateW = subtend(q.sizeW, o.range, sys);
    q.plateH = subtend(q.sizeH, o.range, sys);
  }
  return q;
}

/** Puts `q` on show in `ask`, with its truth worked out by the world's solver. */
export function fixtureShot(w: World, q: Question): void {
  const sh = w.shot;
  const unit = w.rifle.scope.unit;
  const at = w.solver.at(q.range);
  sh.q = q;
  sh.phase = 'ask';
  sh.phaseT = 0;
  sh.step = 0;
  sh.zoom = q.zoom;
  sh.aimX = 0;
  sh.aimY = 0;
  sh.tof = at.tof;
  sh.dialed = 0;
  sh.grade = null;
  sh.truth.range = q.range;
  sh.truth.elev = roundToClick(at.elev, unit);
  sh.truth.wind = q.wind
    ? roundToClick(windHold(w.solver, q.range, q.wind.speed, q.wind.clock), unit)
    : 0;
  sh.truth.reading = q.dim === 'h' ? q.plateH : q.plateW;
  // A hunt shot is held, not dialed: the hold is the solver's own, unrounded.
  sh.truth.holdY = q.kind === 'hunt' ? at.elev : 0;
  sh.truth.holdX =
    q.kind === 'hunt' && q.wind ? windHold(w.solver, q.range, q.wind.speed, q.wind.clock) : 0;
}
