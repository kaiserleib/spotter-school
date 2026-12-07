// A student's whole course, day by day, with the real save rules: each string is a headless
// run, recorded with `recordLesson` into an in-memory save, and the next string is chosen
// the way the course screen leads. No Vitest imports: balance tests and tools use it.
import { LESSONS, MATCH_ID, REVIEW_ID, STAGE } from '../../src/content/course';
import { cashOut, summarize } from '../../src/game/lesson';
import { coldBoreSpec, masteredCount } from '../../src/game/srs';
import {
  COURSE_LESSON_IDS,
  createDefaultSave,
  getMemory,
  getSave,
  lessonFinished,
  lessonUnlocked,
  coldBoreExtras,
  passedUnits,
  recordLesson,
  useMemorySave,
  type SaveData,
} from '../../src/meta';
import type { LessonSpec, Rifle } from '../../src/sim/types';
import { learnerBot, type Bot, type BotSkill, type LearnerBot, type LearnerState } from './bots';
import { runSim, type Outcome, type SimRun } from './harness';

/** Longest a simulated string may run, in sim seconds: far beyond any real one. */
export const LESSON_TIME_CAP = 3600;
/** The Match has no end: a simulated student ends it after this many stages. */
export const MATCH_STAGES = 3;

export interface LessonLog {
  /** Day index, 0-based. */
  day: number;
  lessonId: string;
  outcome: Outcome;
  /** Finished: recorded as completed. */
  completed: boolean;
  shots: number;
  hits: number;
  strikes: number;
  /** Cold Bore: how the first shot went; null elsewhere. */
  coldBore: boolean | null;
  /** Sim seconds the string took. */
  seconds: number;
}

export interface CourseOptions {
  seed: string;
  /** Strings the student plays each day (Cold Bore, when there is one, is the first). */
  lessonsPerDay: number;
  /** Days to simulate at most. */
  days: number;
  /** The first day's number; default 100. */
  startDay?: number;
  /** Stop as soon as this holds (checked after every string). */
  until?: (save: Readonly<SaveData>) => boolean;
  /** Days on which the student does not play (0 = the first day). */
  skipDay?: (dayIndex: number) => boolean;
  /** The rifle; default the save's (the first example load). */
  rifle?: Rifle;
  /** Answer at once and skip the waits: the outcome is what is measured, not the clock. Default true. */
  hurry?: boolean;
}

export interface CourseResult {
  save: Readonly<SaveData>;
  lessons: LessonLog[];
  /** Days simulated (the last one may be partial when `until` stopped it). */
  days: number;
  /** Day index (0-based) on which each string was first completed. */
  firstDone: Record<string, number>;
  /** Items mastered at the end of each day. */
  masteredByDay: number[];
}

/**
 * What the student plays next, as the course screen leads them: Cold Bore first, once a
 * day, when it is unlocked; otherwise the first string in course order that is open and
 * not finished (a failed Qualification is taken again); the Match when the course is done.
 */
export function chooseLesson(
  save: Readonly<SaveData>,
  today: number,
  coldToday: boolean,
): { lessonId: string; spec?: LessonSpec } {
  if (!coldToday && lessonUnlocked(save, REVIEW_ID)) {
    return {
      lessonId: REVIEW_ID,
      spec: coldBoreSpec(getMemory(), passedUnits(), today, coldBoreExtras()),
    };
  }
  const next = COURSE_LESSON_IDS.find(
    (id) => id !== MATCH_ID && lessonUnlocked(save, id) && !lessonFinished(save, id),
  );
  return { lessonId: next ?? MATCH_ID };
}

/** Plays one string against the app-wide save and records it, as GameScene does. */
export function playLesson(
  bot: Bot,
  seed: string,
  today: number,
  lessonId: string,
  spec?: LessonSpec,
  rifle?: Rifle,
): { run: SimRun; log: LessonLog } {
  const match = LESSONS[lessonId]?.kind === 'match';
  const run = runSim(seed, bot, LESSON_TIME_CAP, {
    lessonId,
    spec,
    memory: getMemory(),
    today,
    rifle,
    onTick: match
      ? (w) => {
          // END MATCH from the pause menu, between stages.
          if (w.lesson.shots >= MATCH_STAGES * STAGE.shots && w.shot.phase === 'idle') cashOut(w);
        }
      : undefined,
  });
  const w = run.world;
  const completed = run.result.outcome === 'victory';
  recordLesson(summarize(w, completed), w.memory, today);
  return {
    run,
    log: {
      day: today,
      lessonId,
      outcome: run.result.outcome,
      completed,
      shots: w.lesson.shots,
      hits: w.lesson.hits,
      strikes: run.stats.livesLost,
      coldBore: w.lesson.coldBore,
      seconds: run.result.endT,
    },
  };
}

/**
 * A student of `skill` playing `lessonsPerDay` strings a day for up to `days` days.
 * Replaces the app-wide save with an in-memory one (`useMemorySave`).
 */
export function simulateCourse(
  skill: BotSkill,
  opts: CourseOptions,
  state?: LearnerState,
): CourseResult & { bot: LearnerBot } {
  const start = createDefaultSave();
  if (opts.rifle) start.profiles[0] = { ...opts.rifle, scope: { ...opts.rifle.scope } };
  start.onboarded = true;
  useMemorySave(start);
  const bot = learnerBot(skill, { hurry: opts.hurry ?? true });
  if (state) bot.importState(state);
  const first = opts.startDay ?? 100;
  const lessons: LessonLog[] = [];
  const firstDone: Record<string, number> = {};
  const masteredByDay: number[] = [];
  let days = 0;
  let stop = false;
  for (let d = 0; d < opts.days && !stop; d++) {
    days = d + 1;
    const today = first + d;
    if (!opts.skipDay?.(d)) {
      let cold = false;
      for (let n = 0; n < opts.lessonsPerDay && !stop; n++) {
        const next = chooseLesson(getSave(), today, cold);
        if (next.lessonId === REVIEW_ID) cold = true;
        const seed = `${opts.seed}/d${d}/l${n}`;
        const { log } = playLesson(bot, seed, today, next.lessonId, next.spec, opts.rifle);
        log.day = d;
        lessons.push(log);
        if (log.completed && firstDone[log.lessonId] === undefined) firstDone[log.lessonId] = d;
        stop = opts.until?.(getSave()) ?? false;
      }
    }
    masteredByDay.push(masteredCount(getSave().memory));
  }
  return { save: getSave(), lessons, days, firstDone, masteredByDay, bot };
}
