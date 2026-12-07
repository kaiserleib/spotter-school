// Shot states set by hand, for the pad's tests and its gallery section. The shot module
// owns `world.shot` in the app; nothing in the app imports this file.
import { clockFactor, clockSide, windHold } from '../../ballistics';
import { CLOCK_VALUES } from '../../content/grading';
import { roundToClick, subtend } from '../../optics';
import type {
  MissCause,
  Question,
  QuestionKind,
  Said,
  ShotPhase,
  StepKind,
  Truth,
  WindCall,
} from '../../sim/types';
import { emptySaid, type World } from '../../sim/world';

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

export interface Fixture {
  kind: QuestionKind;
  range?: number;
  wind?: WindCall;
  phase?: ShotPhase;
  step?: number;
  entry?: string;
  side?: -1 | 1;
  /** The step is on a turret, standing at `clicks`. */
  dial?: boolean;
  clicks?: number;
  /** The number keys are beside the turret, and whether the entry was typed. */
  both?: boolean;
  typed?: boolean;
  phaseT?: number;
  said?: Partial<Said>;
  /** feedback: graded right (the default), or wrong for this cause. */
  cause?: MissCause;
}

export function fixtureQuestion(
  w: World,
  kind: QuestionKind,
  range: number,
  wind: WindCall,
): Question {
  const gauge = kind === 'dope' || kind === 'windDope' || kind === 'call';
  const size = w.rifle.system === 'imperial' ? 12 : 30;
  const mils = subtend(size, range, w.rifle.system);
  return {
    kind,
    items: [0],
    steps: [...STEPS[kind]],
    plate: gauge ? null : 'round12',
    shape: gauge ? 'bar' : 'round',
    sizeW: gauge ? 0 : size,
    sizeH: gauge ? 0 : size,
    plateW: mils,
    plateH: mils,
    range,
    rangeShown: gauge,
    wind: kind === 'dope' || kind === 'read' || kind === 'mill' ? null : wind,
    dim: 'h',
    zoom: 1,
    animal: null,
    facing: 1,
  };
}

export function fixtureTruth(w: World, q: Question): Truth {
  const unit = w.rifle.scope.unit;
  const factor = q.wind ? clockFactor(q.wind.clock) : 0;
  let value = 0;
  for (let i = 1; i < CLOCK_VALUES.length; i++) {
    const d = Math.abs((CLOCK_VALUES[i] as number) - factor);
    if (d < Math.abs((CLOCK_VALUES[value] as number) - factor)) value = i;
  }
  return {
    range: q.range,
    elev: roundToClick(w.solver.at(q.range).elev, unit),
    wind: q.wind ? roundToClick(windHold(w.solver, q.range, q.wind.speed, q.wind.clock), unit) : 0,
    reading: q.plateH,
    clockValue: value,
    clockHold: q.wind ? clockSide(q.wind.clock) : 0,
    holdX: 0,
    holdY: 0,
  };
}

/** Puts `w.shot` where the shot module would have it. */
export function stageShot(w: World, f: Fixture): void {
  const shot = w.shot;
  const q = fixtureQuestion(w, f.kind, f.range ?? 600, f.wind ?? { speed: 8, clock: 3 });
  shot.q = q;
  shot.truth = fixtureTruth(w, q);
  shot.phase = f.phase ?? 'ask';
  shot.phaseT = f.phaseT ?? 0;
  shot.step = f.step ?? 0;
  shot.entry = f.entry ?? '';
  shot.side = f.side ?? 1;
  shot.dial = f.dial ?? false;
  shot.clicks = f.clicks ?? 0;
  shot.both = f.both ?? false;
  shot.typed = f.typed ?? false;
  shot.zoom = q.zoom;
  shot.said = { ...emptySaid(), ...f.said };
  shot.grade = null;
  if (shot.phase === 'feedback') {
    const cause = f.cause ?? null;
    shot.grade = {
      right: cause === null,
      items: [{ item: 0, right: cause === null }],
      cause,
      flown: f.kind !== 'read' && f.kind !== 'mill' && f.kind !== 'clock',
      impactX: 0,
      impactY: 0,
      hit: cause === null,
      body: false,
      truth: shot.truth,
      said: shot.said,
    };
  }
}
