// Core contracts. Change only additively; note changes in your ticket's "Contract changes".
//
// Units, everywhere in the sim:
//   - angles are MILS (milliradians). Presentation converts to the scope's unit to show
//     them, and the shot module converts what the player types (`src/optics`).
//   - ranges are in the rifle's range unit: yards (imperial) or metres (metric).
//   - plate sizes are in the rifle's small unit: inches (imperial) or centimetres (metric).
//   - x is positive to the RIGHT, y is positive UP, as seen through the scope.

import type { AnimalId } from '../content/animals';

export type EntityId = number;

/** Playfield, logical px. Origin top-left, +y down. Matches `engine/display.ts`. */
export const WORLD_W = 240;
export const WORLD_H = 400;

// --- Input ---

/**
 * One press. `d0`..`d9`, `dot`, `back` edit the entry. `left` / `right` pick the wind
 * hold's side, and on an elevation step its direction (`left` down, `right` up). `enter` submits the step (SEND, on a hold step). On a step answered on a
 * turret (`shot.dial`) `left` / `right` turn it one click down / up and `back` returns it
 * to zero; with the number keys beside the turret (`shot.both`) they are the pad's again.
 * `card` opens or shuts
 * the dope card. `zoom` flips the power. `next` skips a wait. `opt0`..`opt3` answer a
 * choice step by option index.
 */
export type Cmd =
  | 'd0'
  | 'd1'
  | 'd2'
  | 'd3'
  | 'd4'
  | 'd5'
  | 'd6'
  | 'd7'
  | 'd8'
  | 'd9'
  | 'dot'
  | 'back'
  | 'left'
  | 'right'
  | 'enter'
  | 'card'
  | 'zoom'
  | 'next'
  | 'opt0'
  | 'opt1'
  | 'opt2'
  | 'opt3';

/** One tick of player intent. Written before any system runs (GameScene, bots, tests). */
export interface Intent {
  /** Unused scaffold fields (movement). Nothing in this app writes them. */
  x: number;
  y: number;
  targetX: number | null;
  targetY: number | null;
  action: boolean;
  /** The press this tick, or null. `game.step` clears it after the systems have run. */
  cmd: Cmd | null;
  /**
   * How far the view was dragged this tick, logical px (+x right, +y DOWN, as the finger
   * moves). The scene moves with the finger, so the reticle's aim moves the other way.
   * Cleared with `cmd`.
   */
  dragX: number;
  dragY: number;
  /**
   * How many clicks the turret was turned this tick, signed (+ = up on the elevation
   * turret, right on the windage turret). Only a step answered on a turret reads it
   * (`shot.dial`). Cleared with `cmd`.
   */
  clicks: number;
}

// --- The rifle (docs/design.md → "The rifle and the scope") ---

export type UnitSystem = 'imperial' | 'metric';
export type DragModel = 'G1' | 'G7';
export type AngleUnit = 'mil' | 'moa';
export type FocalPlane = 'ffp' | 'sfp';
/** Reticle patterns, from `src/content/reticles.ts`. */
export type PatternId = 'mildot' | 'milhash' | 'miltree' | 'moahash' | 'moatree';

export interface Scope {
  unit: AngleUnit;
  plane: FocalPlane;
  /** Always a pattern of `unit`. */
  pattern: PatternId;
}

/**
 * One rifle profile, in its own unit system. Imperial: fps, inches, yards, °F, inHg, feet.
 * Metric: m/s, cm, metres, °C, hPa, metres. Bullet weight is grains in both.
 */
export interface Rifle {
  name: string;
  system: UnitSystem;
  /** Muzzle velocity. */
  mv: number;
  bc: number;
  drag: DragModel;
  /** Grains. */
  weight: number;
  /** Centre of the scope above the bore. */
  sightHeight: number;
  /** Zero range. */
  zero: number;
  temp: number;
  /** Which of `pressure` (station pressure) and `altitude` (standard air at that height) is used. */
  airBy: 'pressure' | 'altitude';
  pressure: number;
  altitude: number;
  /** Relative humidity, 0..100. */
  humidity: number;
  scope: Scope;
}

// --- Questions ---

/** The six steel plates, from `src/content/plates.ts`. */
export type PlateId = 'ipsc' | 'ipsc66' | 'round12' | 'square10' | 'round8' | 'diamond6';
/** `bar`: a gauge plate, sized to a tolerance (docs/design.md → "Grading"). */
export type PlateShape = 'ipsc' | 'rect' | 'round' | 'diamond' | 'bar';

/**
 * What is being asked. dope: your elevation at a stated range. windDope: your reference
 * wind at a stated range. read: how many mils tall or wide. mill: how far. clock: what a
 * direction is worth and which way to hold. call: a typed hold for a called wind at a
 * stated range. whole: range it, then hold the wind in the reticle and send it. hunt: range
 * an animal by its chest, then hold over (and off for the wind) in the reticle and send it.
 */
export type QuestionKind =
  'dope' | 'windDope' | 'read' | 'mill' | 'clock' | 'call' | 'whole' | 'hunt';

/**
 * One thing to answer. elev, windTyped, reading, range: typed on the pad. clockValue,
 * clockHold: one of the options. windHold: drag the reticle, then `enter` sends the shot.
 * hold: the same drag, read in both axes: elevation is held too, with nothing dialed.
 */
export type StepKind =
  'elev' | 'windTyped' | 'reading' | 'range' | 'clockValue' | 'clockHold' | 'windHold' | 'hold';

/** A called wind: `speed` in mph (imperial) or m/s (metric), from `clock` o'clock (1..12). */
export interface WindCall {
  speed: number;
  clock: number;
}

/** One shot of a string, made by `src/game/drill` and asked by the shot module. */
export interface Question {
  kind: QuestionKind;
  /** Spaced-repetition items this question is graded on (one, or two for `whole`). */
  items: number[];
  steps: StepKind[];
  /** The plate on show. Gauge questions (dope, windDope, call) show a `bar`. */
  plate: PlateId | null;
  shape: PlateShape;
  /**
   * The plate's real size, small units; 0 for a bar. For an animal `sizeH` is its chest
   * depth and `sizeW` the diameter of its vital zone.
   */
  sizeW: number;
  sizeH: number;
  /**
   * What the plate subtends at the true range, mils. For a bar this is the tolerance window.
   * For an animal `plateH` is what its chest subtends, so one chest unit of its outline is
   * `plateH` mils, and `plateW` is the vital zone's diameter.
   */
  plateW: number;
  plateH: number;
  /** The true range. */
  range: number;
  /** The range is told to the player (dope, windDope, call) rather than asked. */
  rangeShown: boolean;
  wind: WindCall | null;
  /** read: which dimension is asked for. */
  dim: 'h' | 'w';
  /** The power the scope starts at: 1 low, 2 high. */
  zoom: 1 | 2;
  /**
   * hunt: the animal on show; null everywhere else. `plate` is then null and `shape` is
   * 'round' (the vital zone is a circle): the animal's outline is `ANIMAL_SHAPES`.
   */
  animal: AnimalId | null;
  /** hunt: 1 when the animal faces right, -1 left. 1 everywhere else. */
  facing: -1 | 1;
}

/** What is right, worked out when the question is asked. Angles in mils. */
export interface Truth {
  range: number;
  /** Come-up for the true range, rounded to the scope's click. */
  elev: number;
  /** The wind hold, signed (+ = hold right), rounded to the click; 0 with no wind. */
  wind: number;
  /** read: the asked dimension's angle, exact. */
  reading: number;
  /** clock: 0 none, 1 half, 2 most, 3 full. */
  clockValue: number;
  /** clock: -1 hold left, 0 no hold, 1 hold right. */
  clockHold: number;
  /**
   * hunt: where the reticle has to point to put the bullet in the middle of the vital zone,
   * relative to that middle, mils: `holdY` up (the come-up for the true range, not rounded:
   * a hold is not clicked; negative inside the zero range) and `holdX` right (into the
   * wind). 0 everywhere else.
   */
  holdX: number;
  holdY: number;
}

/** What the player said. A field is NaN until its step has been answered. */
export interface Said {
  range: number;
  /** Mils. */
  elev: number;
  /** Mils, signed (+ = hold right). */
  wind: number;
  /** Mils. */
  reading: number;
  clockValue: number;
  clockHold: number;
  /** hunt: where the reticle pointed when the shot was sent, relative to the middle of the vital zone, mils (+x right, +y up). */
  aimX: number;
  aimY: number;
}

/**
 * What was off, for Mirage's correction. `hold`: a hunt shot ranged well enough and held
 * too high or too low (its `range` is a range said wrong, its `wind` a hold-off wrong).
 */
export type MissCause =
  'range' | 'elev' | 'wind' | 'windSide' | 'reading' | 'clockValue' | 'clockHold' | 'time' | 'hold';

export interface ItemGrade {
  item: number;
  right: boolean;
}

/** The last graded question, kept for drawing and for Mirage. */
export interface Grade {
  right: boolean;
  /** One entry per item in the question. */
  items: ItemGrade[];
  /** null when right. */
  cause: MissCause | null;
  /** A shot was flown (every kind but read, mill and clock). */
  flown: boolean;
  /** Where it landed relative to the plate's centre (hunt: the middle of the vital zone), mils (+x right, +y up). */
  impactX: number;
  impactY: number;
  /** It struck the plate (hunt: the vital zone). Equal to `right` for a flown shot. */
  hit: boolean;
  /** hunt: it struck the animal outside the vital zone. A miss, and worse than a clean one. */
  body: boolean;
  truth: Truth;
  said: Said;
}

/**
 * Where the shot is.
 * idle: waiting for the director to ask a question. ask: waiting on step `step`.
 * flight: the bullet is in the air for `tof` seconds. feedback: graded, on show.
 */
export type ShotPhase = 'idle' | 'ask' | 'flight' | 'feedback';

/** Written only by the shot module. */
export interface Shot {
  phase: ShotPhase;
  /** Seconds spent in `phase`. */
  phaseT: number;
  q: Question | null;
  truth: Truth;
  /** Index into `q.steps` of the step being answered. */
  step: number;
  /**
   * What is typed so far for this step, e.g. "58", "0.8". At most 5 characters typed. On a
   * turret step it is what the turret reads, to the click: "5.3", "13.25" (up to "100.00").
   * On a `both` step it is whichever was done last, and '' until either is.
   */
  entry: string;
  /**
   * Wind side picked for a typed hold: -1 left, 1 right. On an `elev` step it is the
   * elevation's direction: -1 down (a range inside the zero range), 1 up. On a turret it
   * follows the dial.
   */
  side: -1 | 1;
  /** This step is answered on a turret, not typed (`world.turrets` when it was asked). */
  dial: boolean;
  /** Where the turret stands, clicks from zero, signed (windage: + = right). 0 off a turret. */
  clicks: number;
  /**
   * The number keys are up beside the turret (`world.both` when the step was asked): the
   * entry can be typed or dialed, and the turret follows whatever is typed.
   */
  both: boolean;
  /** On a `both` step: the entry on show was typed, so the next digit adds to it. A dialed one is replaced. */
  typed: boolean;
  /** Where the reticle's centre points, relative to the plate's centre (hunt: the middle of the vital zone), mils. */
  aimX: number;
  aimY: number;
  /** 1 low power, 2 high. */
  zoom: 1 | 2;
  said: Said;
  /** Elevation on the turret for the shot in flight, mils. */
  dialed: number;
  /** Time of flight of the shot in the air, seconds. */
  tof: number;
  /** null until the first question is graded. */
  grade: Grade | null;
  /** Questions finished since the world was made. */
  count: number;
}

// --- Lessons ---

export type LessonKind = 'open' | 'peek' | 'test' | 'review' | 'match';

/** One string, from `src/content/course.ts`. */
export interface LessonSpec {
  id: string;
  /** 1..10; 0 for Cold Bore; 11 for the Hunt. */
  unit: number;
  kind: LessonKind;
  /** What every question is, or `byItem`: whatever the drawn item's kind calls for. */
  ask: QuestionKind | 'byItem';
  /** The items this string draws from. */
  items: readonly number[];
  /** Shots to finish; 0 = endless (the Match). */
  target: number;
}

/** A miss, for the results screen. */
export interface Miss {
  item: number;
  cause: MissCause;
  /** What was said and what was right, already in display units, e.g. "520" / "585". */
  said: string;
  truth: string;
}

/** The Match's current stage. */
export interface Stage {
  /** 1-based; 0 outside the Match. */
  n: number;
  shots: number;
  hits: number;
  /** Seconds left on the par clock. */
  timeLeft: number;
}

/** Written only by the lesson module (the director). */
export interface Lesson {
  spec: LessonSpec;
  /** Questions graded. */
  shots: number;
  hits: number;
  /** 3 in a Qualification, 0 elsewhere. `world.run.lives` is what is left. */
  maxStrikes: number;
  /** The dope card is on screen right now. */
  cardOpen: boolean;
  /** The player opened the card during this question: no credit for it. */
  peeked: boolean;
  /** Consecutive hits, and the best in this string. */
  streak: number;
  bestStreak: number;
  /** Items whose strength went up this string. */
  promoted: number;
  /** Unique misses, oldest first, at most 12. */
  misses: Miss[];
  /** The string ended on the third miss. */
  ceasedFire: boolean;
  stage: Stage;
  /** Cold Bore: how the first shot went; null until it is graded (and outside Cold Bore). */
  coldBore: boolean | null;
  /** Cold Bore: planned items got right once so far (the HUD's bar); 0 elsewhere. */
  cleared: number;
}

/** Why Mirage is speaking; the keys of the line table in `src/content/mirage.ts`. */
export type MirageMood =
  | 'open'
  | 'correct'
  | 'praise'
  | 'peek'
  | 'strike'
  | 'cease'
  | 'pass'
  | 'guilt'
  | 'coldHit'
  | 'coldMiss'
  | 'stage';

// --- Spaced repetition ---

/** The player's memory: one entry per item, indexed by item id (length ITEM_COUNT). */
export interface Memory {
  /** 0 new .. 5 mastered. */
  strength: number[];
  /** Day number the item is next due. */
  due: number[];
  seen: number[];
  wrong: number[];
}
