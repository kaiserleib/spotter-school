// The course: ten units and their strings (docs/design.md → "The course").
import type { LessonKind, LessonSpec, QuestionKind } from '../sim/types';
import { ITEMS, itemsOf } from './items';

export interface UnitDef {
  /** 1..10; 11 for the Hunt, which is not in `UNITS`. */
  n: number;
  id: string;
  title: string;
  ask: QuestionKind;
  /** The items this unit teaches. */
  items: readonly number[];
  lessons: readonly string[];
}

export const LESSON_TARGETS = {
  open: 12,
  peek: 12,
  test: 15,
  reviewMin: 6,
  reviewMax: 20,
} as const;

/** The Match: shots in a stage, and the par clock for the whole stage, seconds. */
export const STAGE = { shots: 8, par: 150 } as const;
export const STRIKES = 3;
/** `Lesson.misses` keeps this many unique misses. */
export const MISSES_KEPT = 12;

const elev = itemsOf('elev');
const mill = ITEMS.filter((i) => i.kind === 'mill');
const ipsc = (id: string | null): boolean => id === 'ipsc' || id === 'ipsc66';

type UnitSeed = Omit<UnitDef, 'n' | 'id' | 'lessons'>;
const SEEDS: readonly UnitSeed[] = [
  { title: 'YOUR DOPE I', ask: 'dope', items: elev.slice(0, 6) },
  { title: 'YOUR DOPE II', ask: 'dope', items: elev.slice(6) },
  { title: 'READING THE RETICLE', ask: 'read', items: itemsOf('read') },
  { title: 'MILLING I', ask: 'mill', items: mill.filter((i) => ipsc(i.plate)).map((i) => i.id) },
  { title: 'MILLING II', ask: 'mill', items: mill.filter((i) => !ipsc(i.plate)).map((i) => i.id) },
  { title: 'THE CLOCK', ask: 'clock', items: itemsOf('clock') },
  { title: 'YOUR WIND', ask: 'windDope', items: itemsOf('wind') },
  { title: 'WIND CALLS', ask: 'call', items: itemsOf('call') },
  { title: 'THE WHOLE SHOT', ask: 'whole', items: [...mill.map((i) => i.id), ...itemsOf('call')] },
  { title: 'THE MATCH', ask: 'whole', items: [...mill.map((i) => i.id), ...itemsOf('call')] },
];

export const MATCH_UNIT = 10;
export const REVIEW_ID = 'coldbore';
export const MATCH_ID = 'match';
const KINDS: readonly LessonKind[] = ['open', 'peek', 'test'];

export const UNITS: readonly UnitDef[] = SEEDS.map((s, i) => {
  const n = i + 1;
  return {
    ...s,
    n,
    id: `u${n}`,
    lessons: n === MATCH_UNIT ? [MATCH_ID] : KINDS.map((k) => `u${n}-${k}`),
  };
});

/**
 * The Hunt: a small course of its own beside the ten units (docs/design.md → "The Hunt").
 * It has a unit number so its strings, patch and Mirage's words hang off the same model,
 * but it is not in `UNITS`: nothing that walks the ten units ever meets it, it unlocks by
 * its own rule (open from the first launch) and it unlocks nothing.
 */
export const HUNT_UNIT = 11;
export const HUNT: UnitDef = {
  n: HUNT_UNIT,
  id: 'hunt',
  title: 'THE HUNT',
  ask: 'hunt',
  items: itemsOf('hunt'),
  lessons: KINDS.map((k) => `hunt-${k}`),
};
export const HUNT_LESSON_IDS: readonly string[] = HUNT.lessons;

function specOf(u: UnitDef, id: string, kind: LessonKind): LessonSpec {
  const t = LESSON_TARGETS;
  return {
    id,
    unit: u.n,
    kind,
    ask: u.ask,
    items: u.items,
    target: kind === 'match' ? 0 : kind === 'test' ? t.test : kind === 'peek' ? t.peek : t.open,
  };
}

/**
 * Cold Bore as shipped in the table. Its real pool and length depend on the save, so the
 * director narrows `items` and sets `target` when the string starts.
 */
const REVIEW: LessonSpec = {
  id: REVIEW_ID,
  unit: 0,
  kind: 'review',
  ask: 'byItem',
  // The ten units' items, as before the Hunt: its items join a plan only through the save.
  items: ITEMS.filter((i) => i.kind !== 'hunt').map((i) => i.id),
  target: LESSON_TARGETS.reviewMin,
};

export const LESSONS: Readonly<Record<string, LessonSpec>> = Object.fromEntries([
  ...UNITS.flatMap((u) =>
    u.lessons.map((id) => {
      const kind = id === MATCH_ID ? 'match' : (id.slice(id.indexOf('-') + 1) as LessonKind);
      return [id, specOf(u, id, kind)] as const;
    }),
  ),
  [REVIEW_ID, REVIEW] as const,
  ...HUNT.lessons.map(
    (id) => [id, specOf(HUNT, id, id.slice(id.indexOf('-') + 1) as LessonKind)] as const,
  ),
]);

export const LESSON_IDS: readonly string[] = Object.keys(LESSONS);
export const FIRST_LESSON = 'u1-open';

/** The lesson for an id; the first lesson for an unknown one. */
export function lessonById(id: string | null | undefined): LessonSpec {
  return (id ? LESSONS[id] : undefined) ?? (LESSONS[FIRST_LESSON] as LessonSpec);
}

/** The unit with this number: one of the ten, or the Hunt. */
export function unitOf(n: number): UnitDef | undefined {
  return n === HUNT_UNIT ? HUNT : UNITS[n - 1];
}

/** "u3-test" → "u3", "hunt-peek" → "hunt"; ids with no unit (Cold Bore) → "". */
export function unitIdOfLesson(id: string): string {
  const spec = LESSONS[id];
  return spec && spec.unit > 0 ? (unitOf(spec.unit)?.id ?? '') : '';
}

/** One of the Hunt's three strings. */
export function isHuntLesson(id: string | null | undefined): boolean {
  return !!id && HUNT_LESSON_IDS.includes(id);
}
