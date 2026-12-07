// The director. Owns `world.lesson`, `world.memory`, `world.run` and `world.phase`: draws
// each item through the scheduler, has the question made and asked, applies every grade to
// memory, hands out XP and misses, runs the card and the peek rule, the Qualification's
// cease-fire, Cold Bore and the Match's stages, tells Mirage when to speak, and ends the
// string. It never touches `world.shot`: the shot module does, and the director listens.
import { LESSON_TARGETS, MISSES_KEPT, STAGE } from '../../content/course';
import { STANDARD_TARGET_SIZE } from '../../content/grading';
import { ITEMS } from '../../content/items';
import { SRS } from '../../content/srs';
import { TIMING } from '../../content/timing';
import { XP } from '../../content/xp';
import type { GameEvents } from '../../engine/events';
import type { Grade, MirageMood, Question } from '../../sim/types';
import type { System, World } from '../../sim/world';
import {
  FAIR_FALLBACK,
  fairHuntItems,
  fairMillItems,
  matchQuestion,
  questionForItem,
  wholeQuestion,
} from '../drill';
import { mirageSpeaking, missTexts } from '../mirage';
import type { GameModule } from '../module';
import { abandonQuestion, askQuestion } from '../shot';
import {
  applyGrade,
  createAsked,
  createQueue,
  drawItem,
  dueRequeue,
  lessonPool,
  requeue,
  reviewPool,
  type RequeueQueue,
} from '../srs';

/** What a finished lesson hands to the save and the results screen. */
export interface LessonSummary {
  lessonId: string;
  /** Finished (no cease-fire, not quit). */
  completed: boolean;
  ceasedFire: boolean;
  shots: number;
  hits: number;
  xp: number;
  promoted: number;
  bestStreak: number;
  /** Cold Bore: how the first shot went; null elsewhere. */
  coldBore: boolean | null;
  /** The Match: stages finished, and the best stage's hits. */
  stages: number;
  bestStage: number;
  /**
   * The bonuses inside `xp`, as the director awarded them (XP each; `cleanStages` is a
   * count). Absent on a summary made before the string had a director.
   */
  bonuses?: LessonBonuses;
}

export interface LessonBonuses {
  done: number;
  passed: number;
  flawless: number;
  coldBore: number;
  /** The Match: stages shot clean, each worth `XP.cleanStage`. */
  cleanStages: number;
}

/** A right answer draws a word from Mirage this often. */
export const PRAISE_CHANCE = 0.25;
/** The Match: seconds between a stage ending and the next being called. */
export const STAGE_PAUSE = 1.5;
/** A line that must be read before a question covers it: this long after he stops typing... */
export const READ_PAUSE = 0.6;
/** ...and never longer than this in all. */
export const READ_MAX = 4;
/** A string needs this many shots before a clean one earns `XP.flawless`. */
export const FLAWLESS_SHOTS = LESSON_TARGETS.open;
/** Where XP pops up (playfield px): on the entry line. */
export const XP_X = 120;
export const XP_Y = 262;

const EPS = 1e-9;
/** In `Director.cold`: a planned item that has been right once. */
const COLD_DONE = -1;

interface Director {
  /** `startRun` has been called: until then the director asks nothing. */
  started: boolean;
  /** Items the string draws from, and due items of earlier units mixed in (may be empty). */
  pool: number[];
  review: number[];
  /** The pool by kind, for a whole shot's partner. */
  mills: number[];
  calls: number[];
  /** `asked[item] > 0`: already asked in this string. */
  asked: Uint8Array;
  queue: RequeueQueue;
  /** Questions asked so far: the requeue's clock. */
  asks: number;
  /** Shots of silent help still to come. */
  helpLeft: number;
  /** Seconds before the next question may be asked (the gap, the pause between stages). */
  hold: number;
  /** A line is on show that has to be read first; how long it has been up, and been still. */
  reading: boolean;
  readT: number;
  quietT: number;
  /** The Match: the stage to call before the next question; 0 when it has been called. */
  stageLine: number;
  /** The Match: the stage has ended and the next begins when `hold` runs out. */
  stageDue: boolean;
  /** A numbered strike line to say when the question on show is over; 0 for none. */
  strikeLine: number;
  /** The whole shot on show fell back to the fair plate: its milling item is not graded. */
  fallback: boolean;
  /** Mirage has remarked on a peek in this string. */
  peekSaid: boolean;
  /** Cold Bore: the planned items still to be got right once, and how many that is. */
  cold: number[];
  coldLeft: number;
  /** Cold Bore: the first shot's line is owed. */
  coldLine: boolean;
  /** The Match: stages finished and the best one's hits. */
  stages: number;
  bestStage: number;
  /** Shots graded since the string started (not the ones `?t=` counted). */
  graded: number;
  bonuses: LessonBonuses;
}

const directors = new WeakMap<World, Director>();

function newDirector(): Director {
  return {
    started: false,
    pool: [],
    review: [],
    mills: [],
    calls: [],
    asked: createAsked(),
    queue: createQueue(),
    asks: 0,
    helpLeft: 0,
    hold: 0,
    reading: false,
    readT: 0,
    quietT: 0,
    stageLine: 0,
    stageDue: false,
    strikeLine: 0,
    fallback: false,
    peekSaid: false,
    cold: [],
    coldLeft: 0,
    coldLine: false,
    stages: 0,
    bestStage: 0,
    graded: 0,
    bonuses: { done: 0, passed: 0, flawless: 0, coldBore: 0, cleanStages: 0 },
  };
}

function emitProgress(w: World): void {
  w.events.emit('lessonProgress', { counted: w.lesson.shots, target: w.lesson.spec.target });
}

/** Cold Bore ends at this many shots whatever is still to be got right. */
function shotCap(w: World): number {
  const spec = w.lesson.spec;
  return spec.kind === 'review' ? LESSON_TARGETS.reviewMax : spec.target;
}

/** Mirage says a line that the next question must not cover until it has been read. */
function sayAndWait(w: World, d: Director, mood: MirageMood, n?: number): void {
  if (n === undefined) w.events.emit('mirageSays', { mood });
  else w.events.emit('mirageSays', { mood, n });
  d.reading = true;
  d.readT = 0;
  d.quietT = 0;
}

/**
 * Starts the lesson in `w.lesson.spec`, with `startCounted` shots already counted
 * (the "jump to moment" hook, `?t=`). At least one shot is always left to fire.
 */
export function startRun(w: World, startCounted = 0): void {
  const l = w.lesson;
  const spec = l.spec;
  const d = newDirector();
  directors.set(w, d);
  d.started = true;

  // Cold Bore's spec arrives already narrowed to today's plan (`coldBoreSpec`); the table's
  // own (a dev jump straight in) is cut to a plan's length.
  d.pool = lessonPool(spec);
  if (spec.kind === 'review' && d.pool.length > LESSON_TARGETS.reviewMax) {
    d.pool.length = LESSON_TARGETS.reviewMax;
  }
  if (spec.ask === 'whole') {
    // Plates this rifle can't be asked fairly are left out, so the fallback stays rare.
    const fair = fairMillItems(w.solver);
    const kept = d.pool.filter((i) => ITEMS[i]?.kind !== 'mill' || fair.includes(i));
    // A pool whose plates are all unfair keeps them: the fallback covers it.
    if (kept.some((i) => ITEMS[i]?.kind === 'mill')) d.pool = kept;
  }
  if (spec.ask === 'hunt') {
    // Animals this rifle can't hold over for at their distance are left out, while any are left.
    const fair = fairHuntItems(w.solver);
    const kept = d.pool.filter((i) => fair.includes(i));
    if (kept.length > 0) d.pool = kept;
  }
  d.review = reviewPool(w.memory, spec, w.today);
  for (let i = 0; i < d.pool.length; i++) {
    const item = d.pool[i] as number;
    const kind = ITEMS[item]?.kind;
    if (kind === 'mill') d.mills.push(item);
    else if (kind === 'call') d.calls.push(item);
  }

  let counted = Math.max(0, Math.floor(startCounted));
  if (spec.kind === 'review') counted = Math.min(counted, d.pool.length - 1);
  else if (spec.target > 0) counted = Math.min(counted, spec.target - 1);
  counted = Math.max(0, counted);
  l.shots = counted;
  l.hits = counted;
  l.cleared = 0;

  if (spec.kind === 'review') {
    // `?t=`: the first `counted` of the plan are taken as got right.
    d.cold = d.pool.slice(counted);
    d.coldLeft = d.cold.length;
    l.cleared = counted;
  }
  if (spec.kind === 'match') {
    l.stage.n = 1;
    l.stage.shots = 0;
    l.stage.hits = 0;
    l.stage.timeLeft = STAGE.par;
    d.stageLine = 1;
  }

  w.events.emit('runStarted', { time: l.shots });
  w.events.emit('songRequested', { id: spec.kind === 'match' ? 'match' : 'range' });
  emitProgress(w);
  sayAndWait(w, d, 'open');
}

function addXp(w: World, delta: number): void {
  if (delta <= 0) return;
  w.run.score += delta;
  w.events.emit('scoreChanged', { score: w.run.score, delta, x: XP_X, y: XP_Y });
}

/** The string is finished: its own bonuses, then `runOver`. */
function finish(w: World, d: Director): void {
  if (w.phase !== 'play') return;
  const l = w.lesson;
  const test = l.spec.kind === 'test';
  // Sitting down and leaving (END MATCH before a shot) earns nothing.
  if (d.graded > 0) {
    const b = d.bonuses;
    b.done = XP.lessonDone;
    if (test) b.passed = XP.testPassed;
    if (l.shots >= FLAWLESS_SHOTS && l.hits === l.shots) b.flawless = XP.flawless;
    if (l.coldBore === true) b.coldBore = XP.coldBore;
    addXp(w, b.done + b.passed + b.flawless + b.coldBore);
  }
  w.phase = 'over';
  if (test) {
    w.events.emit('sfx', { id: 'pass' });
    w.events.emit('mirageSays', { mood: 'pass' });
  }
  w.events.emit('runOver', { victory: true });
}

/** Ends the lesson now as finished (the Match's END MATCH). No effect once it is over. */
export function cashOut(w: World): void {
  const d = directors.get(w);
  if (w.phase !== 'play' || !d || !d.started) return;
  finish(w, d);
}

/** Shots of silent help still to come (0 when it is off). For bots and tests: nothing shows it. */
export function silentHelpLeft(w: World): number {
  return directors.get(w)?.helpLeft ?? 0;
}

/** The lesson so far, for the save and the results screen. Valid at any time. */
export function summarize(w: World, completed: boolean): LessonSummary {
  const l = w.lesson;
  const d = directors.get(w);
  return {
    lessonId: l.spec.id,
    completed,
    ceasedFire: l.ceasedFire,
    shots: l.shots,
    hits: l.hits,
    xp: w.run.score,
    promoted: l.promoted,
    bestStreak: l.bestStreak,
    coldBore: l.coldBore,
    stages: d ? d.stages : 0,
    bestStage: d ? d.bestStage : 0,
    bonuses: d ? { ...d.bonuses } : undefined,
  };
}

function setCard(w: World, open: boolean, peek: boolean): void {
  const l = w.lesson;
  if (l.cardOpen === open) return;
  l.cardOpen = open;
  w.events.emit('cardToggled', { open, peek });
  if (open) w.events.emit('sfx', { id: 'card_open' });
  else w.events.emit('sfx', { id: 'card_shut' });
}

/** `card`: a peek, where the string allows one and a question is waiting. */
function peek(w: World, d: Director): void {
  const l = w.lesson;
  if (l.spec.kind !== 'peek' || l.cardOpen || w.shot.phase !== 'ask') return;
  l.peeked = true;
  setCard(w, true, true);
  if (!d.peekSaid) {
    d.peekSaid = true;
    w.events.emit('mirageSays', { mood: 'peek' });
  }
}

/** The item a miss is filed under: for a whole shot, the half the cause blames. */
function missItem(q: Question, grade: Grade): number {
  const wind = q.kind === 'whole' && (grade.cause === 'wind' || grade.cause === 'windSide');
  return (wind ? q.items[1] : q.items[0]) ?? 0;
}

function keepMiss(w: World, q: Question, grade: Grade): void {
  const l = w.lesson;
  if (grade.cause === null || l.misses.length >= MISSES_KEPT) return;
  const item = missItem(q, grade);
  for (let i = 0; i < l.misses.length; i++) if (l.misses[i]?.item === item) return;
  const texts = missTexts(q, grade, w.rifle);
  l.misses.push({ item, cause: grade.cause, said: texts.said, truth: texts.truth });
}

/**
 * A miss where misses count. True when the string ended on it (the third); otherwise the
 * caller still owes the correction.
 */
function strike(w: World, d: Director): boolean {
  const l = w.lesson;
  if (l.maxStrikes <= 0 || w.god || w.run.lives <= 0) return false;
  w.run.lives--;
  w.events.emit('lifeLost', { livesLeft: w.run.lives });
  w.events.emit('sfx', { id: 'strike' });
  if (w.run.lives === 0) {
    l.ceasedFire = true;
    // The shot freezes by itself: the last question stays on show under the dim.
    w.phase = 'over';
    w.events.emit('ceaseFire', {});
    w.events.emit('mirageSays', { mood: 'cease' });
    w.events.emit('runOver', { victory: false });
    return true;
  }
  const taken = l.maxStrikes - w.run.lives;
  if (taken >= SRS.helpAfterStrikes) {
    d.helpLeft = SRS.helpHands;
    d.strikeLine = taken;
  }
  return false;
}

/** Cold Bore: `item` has been right once. */
function markCold(w: World, d: Director, item: number): void {
  for (let i = 0; i < d.cold.length; i++) {
    if (d.cold[i] === item) {
      d.cold[i] = COLD_DONE;
      d.coldLeft--;
      w.lesson.cleared++;
      return;
    }
  }
}

function onQuestionGraded(w: World, e: GameEvents['questionGraded']): void {
  const d = directors.get(w);
  const q = w.shot.q;
  const grade = w.shot.grade;
  if (!d || !d.started || w.phase !== 'play' || !q || !grade) return;
  const l = w.lesson;
  const kind = l.spec.kind;
  l.shots++;
  d.graded++;
  if (kind === 'match') l.stage.shots++;

  const credit = !l.cardOpen && !l.peeked;
  for (let i = 0; i < e.items.length; i++) {
    const g = e.items[i];
    if (!g) continue;
    // A whole shot that fell back to the fair plate did not ask its milling item.
    if (d.fallback && i === 0) continue;
    const { from, to } = applyGrade(w.memory, g.item, g.right, credit, w.today);
    if (to > from) l.promoted++;
    w.events.emit('itemGraded', {
      item: g.item,
      right: g.right,
      credit: g.right && credit,
      from,
      to,
    });
    if (g.right) {
      if (kind === 'review') markCold(w, d, g.item);
    } else if (kind !== 'match') {
      // The Match draws fairly at random: nothing comes back on purpose.
      requeue(d.queue, g.item, d.asks, w.rng);
    }
  }

  // Cold Bore: the first shot of the string is the one on record.
  const cold = kind === 'review' && l.coldBore === null;
  if (cold) {
    l.coldBore = e.right;
    d.coldLine = true;
  }

  if (e.right) {
    l.hits++;
    l.streak++;
    if (l.streak > l.bestStreak) l.bestStreak = l.streak;
    if (kind === 'match') l.stage.hits++;
    addXp(w, l.peeked ? XP.peeked : XP.hit[kind]);
    // The cold shot gets its own line when the question is over.
    if (!cold && w.rng.chance(PRAISE_CHANCE)) w.events.emit('mirageSays', { mood: 'praise' });
    return;
  }

  l.streak = 0;
  keepMiss(w, q, grade);
  if (!strike(w, d)) w.events.emit('mirageSays', { mood: 'correct' });
}

function endStage(w: World, d: Director): void {
  const st = w.lesson.stage;
  const clean = st.hits >= STAGE.shots;
  d.stages++;
  if (st.hits > d.bestStage) d.bestStage = st.hits;
  w.events.emit('stageOver', { n: st.n, hits: st.hits, shots: st.shots, clean });
  if (clean) {
    d.bonuses.cleanStages++;
    addXp(w, XP.cleanStage);
  }
  // Mirage's `stage` lines all call a stage by its number, so the score is read out here
  // and he calls the next stage when the pause is over.
  w.events.emit('toast', { text: `STAGE ${st.n}: ${st.hits} OF ${STAGE.shots}` });
  d.stageDue = true;
  d.hold = STAGE_PAUSE;
}

function onQuestionOver(w: World): void {
  const d = directors.get(w);
  if (!d || !d.started || w.phase !== 'play') return;
  const l = w.lesson;
  const spec = l.spec;
  emitProgress(w);
  d.hold = TIMING.askGap;
  if (spec.kind === 'peek') {
    setCard(w, false, false);
    l.peeked = false;
  }

  if (spec.kind === 'match') {
    if (l.stage.shots >= STAGE.shots) endStage(w, d);
    return;
  }
  const cap = shotCap(w);
  const capped = cap > 0 && l.shots >= cap;
  if (capped || (spec.kind === 'review' && d.coldLeft <= 0)) {
    finish(w, d);
    return;
  }
  if (d.coldLine) sayAndWait(w, d, l.coldBore ? 'coldHit' : 'coldMiss');
  else if (d.strikeLine > 0) sayAndWait(w, d, 'strike', d.strikeLine);
  d.coldLine = false;
  d.strikeLine = 0;
}

/** Cold Bore draws from what is still to be got right, so no shot repeats a finished item. */
function coldPool(d: Director): number[] {
  // Compacted in place: a finished item is gone for good.
  let n = 0;
  for (let i = 0; i < d.cold.length; i++) {
    const item = d.cold[i] as number;
    if (item !== COLD_DONE) d.cold[n++] = item;
  }
  d.cold.length = n;
  return d.cold;
}

/** A missed item whose turn has come, or −1. */
function takeRequeued(d: Director, pool: readonly number[], cold: boolean): number {
  for (;;) {
    const item = dueRequeue(d.queue, d.asks);
    if (item === null) return -1;
    // Cold Bore: it may have been got right since it was queued.
    if (!cold || pool.includes(item)) return item;
  }
}

function nextQuestion(w: World, d: Director): Question | null {
  const spec = w.lesson.spec;
  d.asks++;
  const help = d.helpLeft > 0;
  if (help) d.helpLeft--;

  let q: Question;
  if (spec.kind === 'match') {
    q = matchQuestion(w.solver, w.rng, d.mills);
  } else {
    const cold = spec.kind === 'review';
    const pool = cold ? coldPool(d) : d.pool;
    let item = takeRequeued(d, pool, cold);
    let reviewing = false;
    if (item < 0 && d.review.length > 0 && w.rng.chance(SRS.reviewChance)) {
      item = drawItem(w.memory, d.review, d.asked, w.today, w.rng, false);
      reviewing = true;
    }
    if (item < 0) item = drawItem(w.memory, pool, d.asked, w.today, w.rng, help);
    if (item < 0) return null;
    d.asked[item] = 1;

    if (spec.ask === 'whole' && !reviewing) {
      // A milling item needs a call item beside it, and the reverse.
      const mill = ITEMS[item]?.kind === 'mill';
      const partner = drawItem(w.memory, mill ? d.calls : d.mills, d.asked, w.today, w.rng, help);
      if (partner < 0) return null;
      d.asked[partner] = 1;
      q = wholeQuestion(mill ? item : partner, mill ? partner : item, w.solver, w.rng);
    } else {
      // A Qualification is shot at the standard bar, whatever size the player has set.
      const size = spec.kind === 'test' ? STANDARD_TARGET_SIZE : w.targetSize;
      q = questionForItem(item, w.solver, w.rng, size);
    }
  }
  d.fallback =
    q.kind === 'whole' && q.plate === FAIR_FALLBACK.plate && q.range === FAIR_FALLBACK.range;
  return q;
}

/** The Match's par clock ran out: the question on show and the rest of the stage are misses. */
function timeUp(w: World): void {
  const l = w.lesson;
  const st = l.stage;
  st.timeLeft = 0;
  abandonQuestion(w);
  const rest = STAGE.shots - st.shots;
  if (rest > 0) {
    st.shots += rest;
    l.shots += rest;
  }
}

function update(w: World, dt: number): void {
  if (w.phase !== 'play') return;
  w.run.time += dt;
  const d = directors.get(w);
  if (!d || !d.started) return;
  const l = w.lesson;
  const phase = w.shot.phase;
  if (w.input.cmd === 'card') peek(w, d);

  if (l.spec.kind === 'match' && phase === 'ask' && l.stage.timeLeft > 0) {
    l.stage.timeLeft -= dt;
    if (l.stage.timeLeft <= EPS) timeUp(w);
  }
  if (phase !== 'idle') return;

  if (d.hold > 0) {
    d.hold -= dt;
    if (d.hold > EPS) return;
    d.hold = 0;
  }
  if (d.stageDue) {
    d.stageDue = false;
    const st = l.stage;
    st.n++;
    st.shots = 0;
    st.hits = 0;
    st.timeLeft = STAGE.par;
    d.stageLine = st.n;
  }
  if (d.reading) {
    d.readT += dt;
    d.quietT = mirageSpeaking(w) ? 0 : d.quietT + dt;
    // Space, or a tap on the pad, skips the rest of the line.
    const skip = w.input.cmd === 'next';
    if (!skip && d.quietT < READ_PAUSE - EPS && d.readT < READ_MAX - EPS) return;
    d.reading = false;
  }
  if (d.stageLine > 0) {
    const n = d.stageLine;
    d.stageLine = 0;
    sayAndWait(w, d, 'stage', n);
    return;
  }
  const q = nextQuestion(w, d);
  if (q) askQuestion(w, q);
}

const director: System = { name: 'lesson', update };

export const lessonModule: GameModule = {
  name: 'lesson',
  init(w) {
    w.events.on('questionGraded', (e) => onQuestionGraded(w, e));
    w.events.on('questionOver', () => onQuestionOver(w));
  },
  systems: [director],
};
