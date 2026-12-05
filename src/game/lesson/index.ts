// STUB (T20 replaces this): the director. Owns `world.lesson`, `world.memory`,
// `world.run` and `world.phase`: picks each question, applies every grade, counts misses
// and XP, runs the Match's stages, and ends the string.
//
// Until then this is the empty run that keeps the app and its checks alive: every
// `next` or `enter` counts as a shot, and the string ends when its target is reached.
import type { System, World } from '../../sim/world';
import type { GameModule } from '../module';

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
}

/**
 * Starts the lesson in `w.lesson.spec`, with `startCounted` shots already counted
 * (the "jump to moment" hook, `?t=`).
 */
export function startRun(w: World, startCounted = 0): void {
  w.lesson.shots = Math.max(0, Math.floor(startCounted));
  w.events.emit('runStarted', { time: w.lesson.shots });
  w.events.emit('songRequested', { id: 'theme' });
}

/** Ends the lesson now as finished (the Match's END MATCH). No effect once it is over. */
export function cashOut(w: World): void {
  if (w.phase !== 'play') return;
  w.phase = 'over';
  w.events.emit('runOver', { victory: true });
}

/** The lesson so far, for the save and the results screen. Valid at any time. */
export function summarize(w: World, completed: boolean): LessonSummary {
  const l = w.lesson;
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
    stages: 0,
    bestStage: 0,
  };
}

const stubDirector: System = {
  name: 'lesson',
  update(w, dt) {
    if (w.phase !== 'play') return;
    w.run.time += dt;
    if (w.input.cmd !== 'next' && w.input.cmd !== 'enter') return;
    const l = w.lesson;
    l.shots++;
    l.hits++;
    w.events.emit('lessonProgress', { counted: l.shots, target: l.spec.target });
    if (l.spec.target > 0 && l.shots >= l.spec.target) cashOut(w);
  },
};

export const lessonModule: GameModule = { name: 'lesson', systems: [stubDirector] };
