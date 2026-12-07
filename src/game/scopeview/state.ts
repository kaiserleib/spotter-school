// What the view remembers between frames: the backdrop for this question and when the
// last shot broke and landed. Presentation only: it never writes the world.
import { hashSeed } from '../../engine/rng';
import { measure as textWidth } from '../../gfx/font';
import { formatElev } from '../../optics';
import { impactOnAnimal } from '../shot';
import type { World } from '../../sim/world';
import {
  bracketDim,
  HILL_SAMPLES,
  hillProfile,
  missLabel,
  readingLabel,
  sandStreaks,
  SCENE,
} from './geometry';

export interface ViewState {
  /** The backdrop: -1 until it is first built. */
  backdrop: number;
  far: Float32Array;
  near: Float32Array;
  streaks: Float32Array;
  /** The shot in the air or just landed. Times are `world.time`. */
  fired: boolean;
  firedAt: number;
  /** Where it is going, mils from the plate's centre: worked out at the shot, set right when it lands. */
  impactX: number;
  impactY: number;
  landed: boolean;
  landedAt: number;
  hit: boolean;
  /** A hunt shot that struck the animal outside the vital zone: a miss with no dust. */
  body: boolean;
  missText: string;
  /** The measuring bracket of a no-shot question. */
  bracket: 'h' | 'w' | null;
  bracketRight: boolean;
  bracketText: string;
  /** The turret readout, rebuilt only when the dial moves. */
  dialed: number;
  dialedText: string;
  /** The plaque's width for that text, px. */
  dialedW: number;
}

const states = new WeakMap<World, ViewState>();

export function viewState(w: World): ViewState {
  let s = states.get(w);
  if (!s) {
    s = {
      backdrop: -1,
      far: new Float32Array(HILL_SAMPLES),
      near: new Float32Array(HILL_SAMPLES),
      streaks: new Float32Array(SCENE.streaks * 3),
      fired: false,
      firedAt: 0,
      impactX: 0,
      impactY: 0,
      landed: false,
      landedAt: 0,
      hit: false,
      body: false,
      missText: '',
      bracket: null,
      bracketRight: false,
      bracketText: '',
      dialed: NaN,
      dialedText: '',
      dialedW: 0,
    };
    states.set(w, s);
  }
  return s;
}

/** A new backdrop for the question after `shot.count` others: its own hills and sand. */
export function buildBackdrop(w: World, s: ViewState): void {
  const seed = (hashSeed(w.run.seed) + Math.imul(w.shot.count + 1, 0x632be5ab)) | 0;
  hillProfile(s.far, seed, 0.45, 1.1, 5);
  hillProfile(s.near, seed + 1, 0.12, 0.6, 2.2);
  sandStreaks(s.streaks, seed + 2);
  s.backdrop = w.shot.count;
}

export function clearShot(s: ViewState): void {
  s.fired = false;
  s.landed = false;
  s.bracket = null;
}

/**
 * The trigger broke at `at`. The shot module only says where the bullet went when it
 * lands, so the trace flies to where the design's rule puts it (docs/design.md →
 * "Flying a shot") and `land` sets it right.
 */
export function fire(w: World, s: ViewState, at: number): void {
  const sh = w.shot;
  const q = sh.q;
  const held = q !== null && q.steps[q.steps.length - 1] === 'windHold';
  const typed = Number.isNaN(sh.said.wind) ? sh.truth.wind : sh.said.wind;
  s.fired = true;
  s.firedAt = at;
  s.landed = false;
  if (q !== null && q.kind === 'hunt') {
    // Held over with nothing dialed: the aim, less the hold the shot needed.
    s.impactX = sh.aimX - sh.truth.holdX;
    s.impactY = sh.aimY - sh.truth.holdY;
    return;
  }
  s.impactX = (held ? sh.aimX : typed) - sh.truth.wind;
  s.impactY = (held ? sh.aimY : 0) + sh.dialed - sh.truth.elev;
}

export function land(w: World, s: ViewState, hit: boolean, x: number, y: number, at: number): void {
  if (!s.fired) {
    s.fired = true;
    s.firedAt = at - w.shot.tof;
  }
  s.landed = true;
  s.landedAt = at;
  s.hit = hit;
  s.body = !hit && w.shot.q !== null && impactOnAnimal(w.shot.q, x, y);
  s.impactX = x;
  s.impactY = y;
  s.missText = hit ? '' : missLabel(x, y, w.rifle.scope.unit);
}

/** A no-shot question was graded: show the bracket, if its kind has one. */
export function measure(w: World, s: ViewState, right: boolean): void {
  const q = w.shot.q;
  const dim = q ? bracketDim(q) : null;
  s.bracket = dim;
  if (!q || !dim) return;
  s.bracketRight = right;
  s.bracketText = readingLabel(dim === 'h' ? q.plateH : q.plateW, w.rifle.scope.unit);
}

/**
 * Brings the state in line with `world.shot`, for a world whose events this module never
 * heard (a fixture in the gallery or a test, a world joined mid-question).
 */
export function syncState(w: World, s: ViewState): void {
  const sh = w.shot;
  if (s.backdrop < 0) buildBackdrop(w, s);
  if (sh.phase === 'idle' || sh.phase === 'ask') {
    clearShot(s);
  } else if (sh.phase === 'flight') {
    if (!s.fired) fire(w, s, w.time - sh.phaseT);
  } else if (sh.grade) {
    const g = sh.grade;
    if (g.flown) {
      if (!s.landed) land(w, s, g.hit, g.impactX, g.impactY, w.time - sh.phaseT);
    } else if (!s.bracket) {
      measure(w, s, g.right);
    }
  }
  if (sh.dialed !== s.dialed) {
    s.dialed = sh.dialed;
    s.dialedText = formatElev(sh.dialed, w.rifle.scope.unit);
    s.dialedW = textWidth(s.dialedText, 'small') + 5;
  }
}

/** Subscribes the view to the shot's events. Once per world. */
export function initState(w: World): void {
  const s = viewState(w);
  w.events.on('questionAsked', () => {
    clearShot(s);
    buildBackdrop(w, s);
  });
  w.events.on('shotFired', () => fire(w, s, w.time));
  w.events.on('shotLanded', (e) => land(w, s, e.hit, e.x, e.y, w.time));
  w.events.on('questionGraded', (e) => {
    if (!e.flown) measure(w, s, e.right);
  });
}
