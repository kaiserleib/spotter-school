// The shot. Owns `world.shot`: asks a question step by step, takes the typed entry, the
// options and the aim, flies the shot with the solver, grades it (grade.ts) and shows the
// feedback. Nothing here touches memory, XP or misses: the director hears `questionGraded`.
import { GRADING, SCOPE_VIEW } from '../../content/grading';
import { CLICK } from '../../content/reticles';
import { TIMING } from '../../content/timing';
import { TURRET } from '../../content/turret';
import { clamp } from '../../engine/math';
import { roundToClick, toMils, vitalCentreX, vitalCentreY } from '../../optics';
import type { Cmd, Grade, Question, Shot, StepKind } from '../../sim/types';
import { emptySaid, type System, type World } from '../../sim/world';
import { editEntry, type EntryOpts } from '../../ui/pad';
import type { GameModule } from '../module';
import {
  clickPitch,
  clicksPerWhole,
  crossesMark,
  dialMax,
  dialMin,
  dialText,
  isDialStep,
} from './dial';
import {
  abandonedGrade,
  gradeQuestion,
  impactHits,
  impactOnAnimal,
  truthOf,
  type Impact,
} from './grade';

export {
  clickPitch,
  clicksPerWhole,
  crossesMark,
  dialMax,
  dialMin,
  dialText,
  isDialStep,
} from './dial';
export {
  clockValueOf,
  gradeQuestion,
  impactHits,
  impactOnAnimal,
  truthOf,
  vitalMils,
  type Impact,
} from './grade';

// Typing rules per step (docs/design.md → "Controls"); shared so a key press allocates nothing.
const RANGE_ENTRY: EntryOpts = { decimals: 0, maxLen: 4 };
const ANGLE_ENTRY: Readonly<Record<'mil' | 'moa', EntryOpts>> = {
  mil: { decimals: 1, maxLen: 5 },
  moa: { decimals: 2, maxLen: 5 },
};

// Scratch for the landing, so a flight allocates only its grade.
const impact: Impact = { x: 0, y: 0 };

function isTyped(step: StepKind): boolean {
  return step === 'elev' || step === 'windTyped' || step === 'reading' || step === 'range';
}

function optionIndex(cmd: Cmd): number {
  return cmd === 'opt0' ? 0 : cmd === 'opt1' ? 1 : cmd === 'opt2' ? 2 : cmd === 'opt3' ? 3 : -1;
}

function clampAim(s: Shot): void {
  const limit = SCOPE_VIEW.aimLimit / s.zoom;
  s.aimX = clamp(s.aimX, -limit, limit);
  s.aimY = clamp(s.aimY, -limit, limit);
}

/** When each world's turret was last heard, and where it stood then. */
interface DialSound {
  at: number;
  clicks: number;
}
const dialSounds = new WeakMap<World, DialSound>();

/** Clears the entry for a step, and stands the turret at zero when the step is dialed. */
function beginStep(w: World, step: StepKind): void {
  const s = w.shot;
  s.both = w.both && isDialStep(step);
  s.dial = s.both || (w.turrets && isDialStep(step));
  s.clicks = 0;
  s.typed = false;
  // With the keys beside it the entry starts empty, as on the pad: the turret is at zero.
  s.entry = s.dial && !s.both ? dialText(0, w.rifle.scope.unit) : '';
  if (s.dial) {
    s.side = 1;
    if (step === 'elev') s.dialed = 0;
  }
}

/**
 * Turns the turret `delta` clicks (or back to zero), inside its travel. The entry, the
 * side and, for elevation, the readout follow, so ENTER submits it exactly as if typed.
 */
function turnDial(w: World, step: StepKind, delta: number, zero: boolean): void {
  const s = w.shot;
  const unit = w.rifle.scope.unit;
  const from = s.clicks;
  const to = zero ? 0 : clamp(from + delta, dialMin(step, unit), dialMax(step, unit));
  if (to === from) return;
  s.clicks = to;
  s.entry = dialText(to, unit);
  s.typed = false;
  // Below zero the elevation turret is dialed down: the sign is the side, as on windage.
  if (step === 'elev') s.dialed = Math.sign(to) * toMils(Number(s.entry), unit) + 0;
  // Beside the keys, a turret brought back to zero keeps the side its key shows.
  if (to !== 0 || !s.both) s.side = to < 0 ? -1 : 1;
  w.events.emit('entryChanged', { text: s.entry, side: s.side });
  // A fast spin is many clicks a tick: one is heard per `soundGap`, and it is the heavy
  // one when a whole-number mark went by since the last click heard.
  let d = dialSounds.get(w);
  if (!d) dialSounds.set(w, (d = { at: -Infinity, clicks: from }));
  const since = w.time - d.at;
  if (since < TURRET.soundGap - GRADING.eps) return;
  const heard = since < 2 * TURRET.soundGap + 1 / 60 ? d.clicks : from;
  d.at = w.time;
  d.clicks = to;
  const mark = zero || crossesMark(heard, to, clicksPerWhole(unit));
  w.events.emit('sfx', { id: mark ? 'turret_mark' : 'turret', pitch: clickPitch(to) });
  w.events.emit('haptic', { kind: 'light' });
}

function setPhase(s: Shot, phase: Shot['phase']): void {
  s.phase = phase;
  s.phaseT = 0;
}

/** Puts a question on screen. The director calls this while the shot is `idle`; ignored otherwise. */
export function askQuestion(w: World, q: Question): void {
  const s = w.shot;
  if (s.phase !== 'idle') return;
  s.q = q;
  s.truth = truthOf(q, w.solver, w.rifle);
  s.step = 0;
  s.side = 1;
  s.said = emptySaid();
  s.zoom = q.zoom;
  s.dialed = 0;
  beginStep(w, q.steps[0] as StepKind);
  s.tof = 0;
  s.aimX = w.rng.range(-SCOPE_VIEW.startOff, SCOPE_VIEW.startOff);
  s.aimY = w.rng.range(-SCOPE_VIEW.startOff, SCOPE_VIEW.startOff);
  if (q.animal) {
    // The aim is measured from the vital zone, and starts near the middle of the chest
    // line: where the reticle first rests must not say where the vitals are.
    s.aimX -= vitalCentreX(q.animal, q.facing) * q.plateH;
    s.aimY -= vitalCentreY(q.animal) * q.plateH;
  }
  clampAim(s);
  setPhase(s, 'ask');
  w.events.emit('questionAsked', { kind: q.kind, items: q.items });
  w.events.emit('zoomChanged', { zoom: s.zoom });
  w.events.emit('stepAsked', { step: q.steps[0] as StepKind, index: 0 });
}

/**
 * Drops the question in progress (the Match's par clock ran out): it is graded wrong with
 * cause `time`, nothing is flown, and it goes through feedback like any wrong answer.
 * Only while a step is waiting for an answer.
 */
export function abandonQuestion(w: World): void {
  const s = w.shot;
  if (s.phase !== 'ask' || !s.q) return;
  showGrade(w, s.q, abandonedGrade(s.q, s.truth, s.said));
}

function showGrade(w: World, q: Question, g: Grade): void {
  const s = w.shot;
  s.grade = g;
  setPhase(s, 'feedback');
  w.events.emit('questionGraded', {
    kind: q.kind,
    right: g.right,
    cause: g.cause,
    items: g.items,
    flown: g.flown,
  });
  // A flown shot has already been heard landing.
  if (!g.flown) w.events.emit('sfx', { id: g.right ? 'right' : 'wrong' });
}

function fire(w: World, q: Question): void {
  const s = w.shot;
  const unit = w.rifle.scope.unit;
  // One solver lookup per shot (`at` allocates), two for a whole shot.
  if (q.kind === 'dope') s.dialed = s.said.elev;
  else if (q.kind === 'whole') s.dialed = roundToClick(w.solver.at(s.said.range).elev, unit);
  // A hunt shot is held over: the turret stays on the zero.
  else if (q.kind === 'hunt') s.dialed = 0;
  else s.dialed = s.truth.elev;
  s.tof = clamp(w.solver.at(q.range).tof, TIMING.flightMin, TIMING.flightMax);
  if (q.steps.indexOf('windHold') < 0 && q.steps.indexOf('hold') < 0) {
    // A typed hold is laid on the plate for the flight, so the view shows what was said.
    s.aimX = Number.isNaN(s.said.wind) ? 0 : s.said.wind;
    s.aimY = 0;
    clampAim(s);
  }
  setPhase(s, 'flight');
  w.events.emit('shotFired', { tof: s.tof, range: q.range });
  w.events.emit('sfx', { id: 'shot' });
  w.events.emit('sfx', { id: 'flight' });
}

function land(w: World, q: Question): void {
  const s = w.shot;
  const hunt = q.kind === 'hunt';
  if (hunt) {
    // Nothing is dialed: the bullet lands where the reticle pointed, less the hold it needed.
    impact.x = s.said.aimX - s.truth.holdX;
    impact.y = s.said.aimY - s.truth.holdY;
  } else {
    // The hold is what was said, not the aim: a typed hold beyond the view's limit still counts.
    const holdX = Number.isNaN(s.said.wind) ? 0 : s.said.wind;
    impact.x = holdX - s.truth.wind;
    impact.y = s.aimY + s.dialed - s.truth.elev;
  }
  const hit = impactHits(q, impact.x, impact.y);
  w.events.emit('shotLanded', { hit, x: impact.x, y: impact.y, range: q.range });
  const perUnit = w.rifle.system === 'imperial' ? TIMING.soundPerYard : TIMING.soundPerMetre;
  const late = Math.min(q.range * perUnit, TIMING.soundMax);
  if (hunt) {
    // No steel out here. Anything that struck the animal is the same dull thump, vitals or
    // not; only a clean miss throws dirt.
    if (hit || impactOnAnimal(q, impact.x, impact.y)) {
      w.events.emit('sfx', { id: 'thump', delay: late });
    } else w.events.emit('sfx', { id: 'dirt' });
  } else if (hit) {
    w.events.emit('sfx', { id: 'steel', delay: late });
  } else {
    w.events.emit('sfx', { id: 'dirt' });
  }
  showGrade(w, q, gradeQuestion(q, s.truth, s.said, impact, w.rifle));
}

/** Every step is answered: grade it, or fly it and grade the impact. */
function finish(w: World, q: Question): void {
  if (q.kind === 'read' || q.kind === 'mill' || q.kind === 'clock') {
    showGrade(w, q, gradeQuestion(q, w.shot.truth, w.shot.said, null, w.rifle));
  } else {
    fire(w, q);
  }
}

/**
 * Records a step's answer and moves on; `last` ends the question whatever steps remain.
 * `shot.step` stays on the last step answered, so `q.steps[shot.step]` is always a step.
 */
function answer(w: World, q: Question, step: StepKind, value: number, last = false): void {
  const s = w.shot;
  w.events.emit('sfx', { id: 'key_enter' });
  w.events.emit('stepAnswered', { step, value });
  if (last || s.step + 1 >= q.steps.length) {
    finish(w, q);
    return;
  }
  s.step++;
  beginStep(w, q.steps[s.step] as StepKind);
  w.events.emit('stepAsked', { step: q.steps[s.step] as StepKind, index: s.step });
}

function entryChanged(w: World, sfx: string): void {
  const s = w.shot;
  w.events.emit('entryChanged', { text: s.entry, side: s.side });
  w.events.emit('sfx', { id: sfx });
}

function typedStep(w: World, q: Question, step: StepKind, cmd: Cmd): void {
  const s = w.shot;
  const unit = w.rifle.scope.unit;
  if (cmd === 'enter') {
    if (s.entry === '') return;
    const typed = Number(s.entry);
    if (!Number.isFinite(typed)) return;
    let value = typed;
    if (step === 'range') {
      s.said.range = value;
      // A whole shot: the turret is dialed for the range said, and the readout shows it.
      if (q.kind === 'whole') s.dialed = roundToClick(w.solver.at(value).elev, unit);
    }
    // Signed like a hold: `side` −1 is down (a range inside the zero), and `+ 0` keeps zero 0.
    else if (step === 'elev') s.said.elev = value = s.side * toMils(typed, unit) + 0;
    else if (step === 'reading') s.said.reading = value = toMils(typed, unit);
    // `+ 0`: a zero hold to the left is 0, not -0.
    else s.said.wind = value = s.side * toMils(typed, unit) + 0;
    answer(w, q, step, value);
    return;
  }
  if (cmd === 'left' || cmd === 'right') {
    const side = cmd === 'left' ? -1 : 1;
    // The side key: L / R of a hold, D / U of an elevation.
    if ((step !== 'windTyped' && step !== 'elev') || side === s.side) return;
    s.side = side;
    entryChanged(w, 'key');
    return;
  }
  const next = editEntry(s.entry, cmd, step === 'range' ? RANGE_ENTRY : ANGLE_ENTRY[unit]);
  if (next === s.entry) return;
  s.entry = next;
  entryChanged(w, cmd === 'back' ? 'key_back' : 'key');
}

/** On a `both` step the turret stands at whatever is typed: the nearest click, inside its travel. */
function followEntry(w: World, step: StepKind): void {
  const s = w.shot;
  const unit = w.rifle.scope.unit;
  // '' and '0.' are zero; '5.' is 5.
  const v = Number(s.entry);
  const n = Number.isFinite(v) ? Math.round(v / CLICK[unit]) : 0;
  const mag = Math.min(n, s.side < 0 ? -dialMin(step, unit) : dialMax(step, unit));
  s.clicks = s.side * mag + 0;
  if (step === 'elev') s.dialed = s.side * toMils(Number(dialText(mag, unit)), unit) + 0;
}

/** On a `both` step the side key was pressed: the turret crosses zero. */
function followSide(w: World, step: StepKind): void {
  const s = w.shot;
  const unit = w.rifle.scope.unit;
  if (s.typed || s.entry === '') {
    followEntry(w, step);
    return;
  }
  // A dialed number is what the turret reads, so it stays inside the travel on that side.
  const mag = Math.min(Math.abs(s.clicks), s.side < 0 ? -dialMin(step, unit) : dialMax(step, unit));
  s.clicks = s.side * mag + 0;
  if (dialText(mag, unit) !== s.entry) {
    s.entry = dialText(mag, unit);
    w.events.emit('entryChanged', { text: s.entry, side: s.side });
  }
  if (step === 'elev') s.dialed = s.side * toMils(Number(s.entry), unit) + 0;
}

/**
 * A press on a step that has a turret and the number keys (`shot.both`). Typing edits the
 * entry by the pad's rules and the turret follows, without a click: only a turret turned
 * by hand is heard. ENTER goes through `typedStep` like everything else.
 */
function bothStep(w: World, q: Question, step: StepKind, cmd: Cmd): void {
  const s = w.shot;
  const unit = w.rifle.scope.unit;
  if (cmd === 'enter') {
    // Nothing typed is the turret at zero, and a turret can be sent at zero.
    if (s.entry === '') s.entry = dialText(s.clicks, unit);
    typedStep(w, q, step, cmd);
    return;
  }
  if (cmd === 'left' || cmd === 'right') {
    // The side key: the turret goes across zero to the same amount (or to its stop).
    const was = s.side;
    typedStep(w, q, step, cmd);
    if (s.side !== was) followSide(w, step);
    return;
  }
  const edits = cmd === 'back' || cmd === 'dot' || (cmd.length === 2 && cmd.charCodeAt(0) === 100);
  if (!edits) return;
  // A number that was dialed is not added to: the first key starts afresh, and BACK clears it.
  const next = editEntry(s.typed ? s.entry : '', cmd, ANGLE_ENTRY[unit]);
  if (next === s.entry && (s.typed || next === '')) return;
  s.entry = next;
  s.typed = true;
  followEntry(w, step);
  entryChanged(w, cmd === 'back' ? 'key_back' : 'key');
}

function choiceStep(w: World, q: Question, step: StepKind, cmd: Cmd): void {
  const s = w.shot;
  const opt = optionIndex(cmd);
  if (opt < 0) return;
  if (step === 'clockValue') {
    s.said.clockValue = opt;
    if (opt !== 0) {
      answer(w, q, step, opt);
      return;
    }
    // NONE has no side to ask for. If that is true the hold is "none" too; if it isn't,
    // the hold stays unanswered and the question is wrong on its value.
    if (s.truth.clockValue === 0) s.said.clockHold = 0;
    answer(w, q, step, opt, true);
  } else if (opt <= 1) {
    s.said.clockHold = opt === 0 ? -1 : 1;
    answer(w, q, step, opt);
  }
}

function ask(w: World, q: Question): void {
  const s = w.shot;
  const input = w.input;
  if (input.dragX !== 0 || input.dragY !== 0) {
    // The scene follows the finger, so the aim goes the other way; screen y is down.
    const px = SCOPE_VIEW.pxPerMil * s.zoom;
    s.aimX -= input.dragX / px;
    s.aimY += input.dragY / px;
    clampAim(s);
  }
  const cmd = input.cmd;
  const step = q.steps[s.step] as StepKind;
  if (s.dial) {
    // The swipe's clicks, and the nudge keys: `left` is one click down, `right` one up.
    // Beside the number keys there are no nudges: `left` / `right` are the side, `back` edits.
    const nudge = s.both ? 0 : cmd === 'right' ? 1 : cmd === 'left' ? -1 : 0;
    const zero = cmd === 'back' && !s.both;
    const turn = input.clicks + nudge;
    if (turn !== 0 || zero) turnDial(w, step, turn, zero);
  }
  if (cmd === null) return;
  if (cmd === 'zoom') {
    s.zoom = s.zoom === 1 ? 2 : 1;
    clampAim(s);
    w.events.emit('zoomChanged', { zoom: s.zoom });
    w.events.emit('sfx', { id: 'zoom' });
    return;
  }
  if (s.both) bothStep(w, q, step, cmd);
  else if (s.dial) {
    // The dial keeps the entry and the side as typing would: the same code takes them.
    if (cmd === 'enter') typedStep(w, q, step, cmd);
  } else if (isTyped(step)) typedStep(w, q, step, cmd);
  else if (step === 'windHold') {
    if (cmd !== 'enter') return;
    s.said.wind = s.aimX;
    answer(w, q, step, s.aimX);
  } else if (step === 'hold') {
    // SEND, Enter or Space: there is nothing else on this step to skip.
    if (cmd !== 'enter' && cmd !== 'next') return;
    s.said.aimX = s.aimX;
    s.said.aimY = s.aimY;
    answer(w, q, step, s.aimY);
  } else choiceStep(w, q, step, cmd);
}

function feedback(w: World): void {
  const s = w.shot;
  const right = s.grade !== null && s.grade.right;
  if (right) {
    if (s.phaseT < TIMING.feedbackRight - GRADING.eps) return;
  } else if (s.phaseT < TIMING.feedbackWrongMax - GRADING.eps) {
    const cmd = w.input.cmd;
    if (cmd !== 'next' && cmd !== 'enter') return;
    if (s.phaseT < TIMING.feedbackWrongMin - GRADING.eps) return;
  }
  // `q` stays for drawing until the next question is asked.
  s.count++;
  setPhase(s, 'idle');
  w.events.emit('questionOver', { right });
}

const shotSystem: System = {
  name: 'shot',
  update(w, dt) {
    if (w.phase !== 'play') return;
    const s = w.shot;
    const q = s.q;
    if (s.phase === 'idle' || q === null) return;
    s.phaseT += dt;
    if (s.phase === 'ask') ask(w, q);
    else if (s.phase === 'flight') {
      if (s.phaseT >= s.tof - GRADING.eps) land(w, q);
    } else feedback(w);
  },
};

export const shotModule: GameModule = { name: 'shot', systems: [shotSystem] };
