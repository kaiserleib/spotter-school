// Test kit for the shot: hand-built questions and a scripted player. Used by this folder's
// tests; later tickets may use it for theirs. Not part of the app.
import { windHold } from '../../ballistics';
import { GRADING, REF_WIND, SCOPE_VIEW } from '../../content/grading';
import { DEFAULT_RIFLE } from '../../content/loads';
import { plateById } from '../../content/plates';
import { CLICK } from '../../content/reticles';
import type { GameEvents } from '../../engine/events';
import { formatAngle, roundToClick, subtend, toMils } from '../../optics';
import type { Cmd, PlateId, Question, Rifle, WindCall } from '../../sim/types';
import type { World, WorldOptions } from '../../sim/world';
import { createGame, type Game } from '../game';
import { shotModule } from './index';

export const DT = 1 / 60;

/** What a question builder needs to know about the shooter. A `World` will do. */
export type Shooter = Pick<World, 'rifle' | 'solver'>;

/** The default rifle with a MOA scope. */
export function moaRifle(): Rifle {
  return { ...DEFAULT_RIFLE, scope: { unit: 'moa', plane: 'ffp', pattern: 'moahash' } };
}

/**
 * A game with only the shot module, so nothing but the test asks questions or hears the
 * presses (the director would do both).
 */
export function shotGame(opts: WorldOptions = {}): Game {
  return createGame({ ...opts, modules: [shotModule] });
}

function bar(kind: Question['kind'], range: number, plateW: number, plateH: number): Question {
  return {
    kind,
    items: [0],
    steps: [kind === 'dope' ? 'elev' : 'windTyped'],
    plate: null,
    shape: 'bar',
    sizeW: 0,
    sizeH: 0,
    plateW,
    plateH,
    range,
    rangeShown: true,
    wind: null,
    dim: 'h',
    zoom: 1,
    animal: null,
    facing: 1,
  };
}

/** One turret click, mils. */
export function clickMils(s: Shooter): number {
  return toMils(CLICK[s.rifle.scope.unit], s.rifle.scope.unit);
}

export function dopeQ(s: Shooter, range: number): Question {
  return bar('dope', range, GRADING.barLong, 2 * GRADING.dopeClicks * clickMils(s));
}

export function windDopeQ(s: Shooter, range: number, clock: 3 | 9 = 3): Question {
  const q = bar('windDope', range, 2 * GRADING.dopeClicks * clickMils(s), GRADING.barLong);
  q.wind = { speed: REF_WIND[s.rifle.system], clock };
  return q;
}

export function callQ(s: Shooter, range: number, wind: WindCall): Question {
  const hold = roundToClick(windHold(s.solver, range, wind.speed, wind.clock), s.rifle.scope.unit);
  const tol = Math.max(GRADING.callMils, GRADING.callFrac * Math.abs(hold));
  const q = bar('call', range, 2 * tol, GRADING.barLong);
  q.wind = wind;
  return q;
}

function plateQ(s: Shooter, kind: Question['kind'], id: PlateId, range: number): Question {
  const p = plateById(id);
  const system = s.rifle.system;
  const sizeW = p.w[system];
  const sizeH = p.h[system];
  return {
    kind,
    items: [0],
    steps: [],
    plate: id,
    shape: p.shape,
    sizeW,
    sizeH,
    plateW: subtend(sizeW, range, system),
    plateH: subtend(sizeH, range, system),
    range,
    rangeShown: false,
    wind: null,
    dim: 'h',
    zoom: 1,
    animal: null,
    facing: 1,
  };
}

export function readQ(s: Shooter, id: PlateId, range: number, dim: 'h' | 'w' = 'h'): Question {
  const q = plateQ(s, 'read', id, range);
  q.steps = ['reading'];
  q.dim = dim;
  return q;
}

export function millQ(s: Shooter, id: PlateId, range: number): Question {
  const q = plateQ(s, 'mill', id, range);
  q.steps = ['range'];
  return q;
}

export function clockQ(s: Shooter, hour: number): Question {
  const q = plateQ(s, 'clock', 'ipsc', 400);
  q.steps = ['clockValue', 'clockHold'];
  q.wind = { speed: REF_WIND[s.rifle.system], clock: hour };
  return q;
}

/** Items: 0 is the milling item, 1 the call item. */
export function wholeQ(s: Shooter, id: PlateId, range: number, wind: WindCall): Question {
  const q = plateQ(s, 'whole', id, range);
  q.steps = ['range', 'windHold'];
  q.items = [0, 1];
  q.wind = wind;
  return q;
}

// --- The scripted player ---

/** One tick, with an optional press. */
export function tick(game: Game, cmd: Cmd | null = null): void {
  game.world.input.cmd = cmd;
  game.step(DT);
}

/** Types digits and points, one per tick: `type(game, '5.8')`. */
export function type(game: Game, text: string): void {
  for (const ch of text) tick(game, ch === '.' ? 'dot' : (`d${ch}` as Cmd));
}

/** Types an angle given in mils the way the rifle's scope shows it. Negative angles lose their sign. */
export function typeAngle(game: Game, mils: number): void {
  type(game, formatAngle(Math.abs(mils), game.world.rifle.scope.unit));
}

/** One tick with a drag of the view, logical px (+x right, +y down, as the finger moves). */
export function drag(game: Game, dx: number, dy: number): void {
  game.world.input.dragX = dx;
  game.world.input.dragY = dy;
  game.step(DT);
}

/** Drags the view until the reticle points at `(x, y)` mils from the plate's centre. */
export function layAim(game: Game, x: number, y: number): void {
  const s = game.world.shot;
  const px = SCOPE_VIEW.pxPerMil * s.zoom;
  drag(game, -(x - s.aimX) * px, (y - s.aimY) * px);
}

/** Runs `seconds` of ticks with no input. */
export function wait(game: Game, seconds: number): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) tick(game);
}

/** Ticks with no input until the shot leaves `phase`; returns the ticks it took. */
export function waitOut(game: Game, phase: World['shot']['phase'], maxTicks = 1200): number {
  let n = 0;
  while (game.world.shot.phase === phase && n < maxTicks) {
    tick(game);
    n++;
  }
  return n;
}

export interface Logged {
  type: keyof GameEvents;
  data: unknown;
}

/** Records every event of the given types, payloads copied at emit time. */
export function record(w: World, types: readonly (keyof GameEvents)[]): Logged[] {
  const log: Logged[] = [];
  for (const type of types) {
    w.events.on(type, (p) => log.push({ type, data: JSON.parse(JSON.stringify(p)) }));
  }
  return log;
}

export const SHOT_EVENTS: readonly (keyof GameEvents)[] = [
  'questionAsked',
  'stepAsked',
  'entryChanged',
  'stepAnswered',
  'zoomChanged',
  'shotFired',
  'shotLanded',
  'questionGraded',
  'questionOver',
];
