// The results screen's numbers and words. Pure: a summary and what the save made of it
// in, rows out.
import { animalById } from '../content/animals';
import { HUNT_UNIT, LESSONS, MATCH_ID, REVIEW_ID, unitOf } from '../content/course';
import { ITEMS } from '../content/items';
import { HUNT_LINES, MIRAGE_LINES } from '../content/mirage';
import { plateById } from '../content/plates';
import { RANKS, XP } from '../content/xp';
import type { LessonSummary } from '../game/lesson';
import type { LessonResult } from '../meta';
import type { LessonKind, Miss, UnitSystem } from '../sim/types';

/** The value a counter shows `t` seconds into a `dur`-second count-up (ease-out). */
export function countUp(target: number, t: number, dur: number): number {
  if (t >= dur || dur <= 0) return target;
  if (t <= 0) return 0;
  const k = 1 - (1 - t / dur) ** 3;
  return Math.floor(target * k);
}

/** 12345 → "12,345". */
export function formatScore(n: number): string {
  const s = String(Math.max(0, Math.floor(n)));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += ',';
    out += s[i];
  }
  return out;
}

/**
 * How a string ended: finished, a Qualification passed, the third miss, the Match ended,
 * Cold Bore shot, or left before the end.
 */
export type Outcome = 'done' | 'passed' | 'ceased' | 'match' | 'cold' | 'left';

/** What the results screen is told about the string that just ended. */
export interface ResultsInput {
  summary: Readonly<LessonSummary>;
  result: Readonly<LessonResult>;
  /** `world.lesson.misses`, oldest first. */
  misses: readonly Readonly<Miss>[];
  /** The rifle's units, for the plates' names. */
  system: UnitSystem;
}

export interface MissRow {
  /** Sprite id of the plate, for a milling item; null otherwise. */
  icon: string | null;
  /** What was asked: "DOPE 600", "66% IPSC", "CLOCK 4". */
  label: string;
  /** What was said and what was right, with units; both empty when the clock ran out. */
  said: string;
  truth: string;
}

export interface ResultsModel {
  outcome: Outcome;
  title: string;
  /** "10/12" */
  hits: string;
  /** Everything the string added to the save; the screen counts it up. */
  xp: number;
  /** "+20 DONE"…, in a fixed order. Parts of `xp`, never on top of it. */
  bonuses: string[];
  /** "3 ITEMS PROMOTED", or null. */
  promoted: string | null;
  rank: string;
  rankUp: boolean;
  /** The bar toward the next rank: XP into this rank, and the rank's width (0 at the top rank). */
  rankInto: number;
  rankSpan: number;
  /** "2,745 / 5,000", or just the total at the top rank. */
  rankXp: string;
  streak: number;
  streakGrew: boolean;
  /** Unit number of the patch this string earned; 0 for none. */
  patch: number;
  /** "UNIT 2: YOUR DOPE II", "COLD BORE", "PEEK STRING"…, in course order. */
  unlocked: string[];
  misses: MissRow[];
  /** Mirage's closing line; empty when he has nothing to say. */
  mirage: string;
}

export function outcomeOf(summary: Readonly<LessonSummary>, kind: LessonKind): Outcome {
  if (summary.ceasedFire) return 'ceased';
  if (!summary.completed) return 'left';
  if (kind === 'match') return 'match';
  if (kind === 'review') return 'cold';
  return kind === 'test' ? 'passed' : 'done';
}

const TITLES: Readonly<Record<Outcome, string>> = {
  done: 'STRING DONE',
  passed: 'QUALIFIED',
  ceased: 'CEASE FIRE',
  match: 'MATCH OVER',
  cold: 'COLD BORE',
  left: 'STRING OVER',
};

/** A string of at least this many shots with no miss is flawless (docs/design.md → "Strings"). */
const FLAWLESS_SHOTS = 12;

/**
 * The bonuses inside `result.xp`, one line each: the parts the director reports in the
 * summary, then the save's first-of-the-day. A summary without the parts (an older one)
 * has them worked out again from the rules, and shown only if they fit inside the
 * string's XP.
 */
export function bonusLines(d: ResultsInput, kind: LessonKind): string[] {
  const s = d.summary;
  const out: string[] = [];
  let sum = 0;
  const add = (on: boolean, xp: number, label: string): void => {
    if (!on || xp <= 0) return;
    out.push(`+${xp} ${label}`);
    sum += xp;
  };
  const first = d.result.bonus > 0 ? [`+${d.result.bonus} FIRST TODAY`] : [];
  const b = s.bonuses;
  if (b) {
    add(true, b.done, 'DONE');
    add(true, b.passed, 'QUALIFIED');
    add(true, b.flawless, 'NO MISSES');
    add(true, b.coldBore, 'COLD BORE HIT');
    const n = b.cleanStages;
    add(n > 0, n * XP.cleanStage, n === 1 ? 'CLEAN STAGE' : `${n} CLEAN STAGES`);
    return [...out, ...first];
  }
  add(s.completed, XP.lessonDone, 'DONE');
  add(s.completed && kind === 'test', XP.testPassed, 'QUALIFIED');
  add(s.completed && s.shots >= FLAWLESS_SHOTS && s.hits >= s.shots, XP.flawless, 'NO MISSES');
  add(kind === 'review' && s.coldBore === true, XP.coldBore, 'COLD BORE HIT');
  return sum <= s.xp ? [...out, ...first] : first;
}

/** The name the results give a string that has just opened. */
export function unlockName(lessonId: string): string {
  if (lessonId === REVIEW_ID) return 'COLD BORE';
  if (lessonId === MATCH_ID) return 'THE MATCH';
  const spec = LESSONS[lessonId];
  if (!spec) return lessonId.toUpperCase();
  if (spec.kind === 'peek') return 'PEEK STRING';
  if (spec.kind === 'test') return 'QUALIFICATION';
  if (spec.unit === HUNT_UNIT) return unitOf(spec.unit)?.title ?? '';
  return `UNIT ${spec.unit}: ${unitOf(spec.unit)?.title ?? ''}`;
}

/** One miss as the list shows it. An unknown item gets a bare row rather than none. */
export function missRow(m: Readonly<Miss>, system: UnitSystem): MissRow {
  const it = ITEMS[m.item];
  let icon: string | null = null;
  let label = 'SHOT';
  if (it) {
    switch (it.kind) {
      case 'elev':
        label = `DOPE ${it.range}`;
        break;
      case 'wind':
        label = `WIND ${it.range}`;
        break;
      case 'clock':
        label = `CLOCK ${it.hour}`;
        break;
      case 'read':
        label = it.dim === 'h' ? 'READ HEIGHT' : 'READ WIDTH';
        break;
      case 'call':
        label = 'WIND CALL';
        break;
      case 'mill':
        if (it.plate) {
          icon = `plate_${it.plate}`;
          label = plateById(it.plate).name[system];
        } else label = 'MILLING';
        break;
      case 'hunt':
        label = it.animal ? animalById(it.animal).name : 'HUNT';
        break;
    }
  }
  return { icon, label, said: m.said, truth: m.truth };
}

/**
 * Lines Mirage can close on. A plain finished string gets his faint praise: the `pass`
 * lines are all about qualifying. `hunt`: a hunt string, which ends in the Hunt's own words.
 */
export function closingLines(
  outcome: Outcome,
  coldBore: boolean | null,
  hunt = false,
): readonly string[] {
  switch (outcome) {
    case 'ceased':
      return hunt ? HUNT_LINES.cease : MIRAGE_LINES.cease;
    case 'passed':
      return hunt ? HUNT_LINES.pass : MIRAGE_LINES.pass;
    case 'cold':
      return coldBore === null
        ? MIRAGE_LINES.praise
        : MIRAGE_LINES[coldBore ? 'coldHit' : 'coldMiss'];
    case 'done':
    case 'match':
      // "IMPACT." is about one shot, not twelve.
      return MIRAGE_LINES.praise.filter((l) => !l.startsWith('IMPACT'));
    default:
      return [];
  }
}

/** `pick(n)` returns an index 0..n-1 (the scene passes its own rng; tests pass a constant). */
export function resultsModel(d: ResultsInput, pick: (n: number) => number = () => 0): ResultsModel {
  const s = d.summary;
  const res = d.result;
  const kind = LESSONS[s.lessonId]?.kind ?? 'open';
  const outcome = outcomeOf(s, kind);
  const lines = closingLines(outcome, s.coldBore, LESSONS[s.lessonId]?.unit === HUNT_UNIT);
  const promoted = Math.max(0, Math.floor(s.promoted));
  const rank = RANKS[res.rankAfter];
  const next = RANKS[res.rankAfter + 1];
  const floor = rank?.xp ?? 0;
  const patch = res.patch ? Number(res.patch.slice(1)) : 0;
  return {
    outcome,
    title: TITLES[outcome],
    hits: `${s.hits}/${s.shots}`,
    xp: res.xp,
    bonuses: bonusLines(d, kind),
    promoted: promoted > 0 ? `${promoted} ${promoted === 1 ? 'ITEM' : 'ITEMS'} PROMOTED` : null,
    rank: rank?.name ?? '',
    rankUp: res.rankAfter > res.rankBefore,
    rankInto: next ? res.totalXp - floor : 0,
    rankSpan: next ? next.xp - floor : 0,
    rankXp: next
      ? `${formatScore(res.totalXp)} / ${formatScore(next.xp)}`
      : formatScore(res.totalXp),
    streak: res.streak,
    streakGrew: res.streakExtended,
    patch: Number.isInteger(patch) && patch > 0 ? patch : 0,
    unlocked: res.unlocked.map(unlockName),
    misses: d.misses.map((m) => missRow(m, d.system)),
    mirage:
      lines.length > 0
        ? (lines[Math.min(lines.length - 1, Math.max(0, Math.floor(pick(lines.length))))] as string)
        : '',
  };
}

/** How many of `misses` rows fit: each costs `rowH`, and the list goes before anything else does. */
export function missesThatFit(misses: number, fixedH: number, rowH: number, avail: number): number {
  return Math.max(0, Math.min(misses, Math.floor((avail - fixedH) / rowH)));
}
