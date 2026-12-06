// The balance targets of docs/design.md → "Bots and balance", over 10 seeds each: learners
// of three skills played through the whole course over simulated days, and the table the
// integration ticket asks for. The sim is fast enough for the default suite (a few hundred
// strings a second). `BALANCE_TABLE=/some/file.md npm run test` also writes the table.
import { writeFileSync } from 'node:fs';
import process from 'node:process';
import { describe, expect, it } from 'vitest';
import { createSolver } from '../../src/ballistics';
import { LESSON_TARGETS, LESSONS, STAGE, UNITS } from '../../src/content/course';
import { ITEM_COUNT } from '../../src/content/items';
import { LOADS, rifleFromLoad } from '../../src/content/loads';
import { createRng } from '../../src/engine/rng';
import { FAIR_FALLBACK, fairMillItems, matchQuestion } from '../../src/game/drill';
import { silentHelpLeft } from '../../src/game/lesson';
import type { LessonKind } from '../../src/sim/types';
import { learnerBot, SKILLS, wrongBot, type SkillId } from './bots';
import { simulateCourse, type CourseResult, type LessonLog } from './course';
import { runSim } from './harness';

const SEEDS = Array.from({ length: 10 }, (_, i) => `balance${i}`);
const SKILL_IDS: readonly SkillId[] = ['novice', 'typical', 'expert'];
const TEST_UNITS = UNITS.filter((u) => u.lessons.some((id) => LESSONS[id]?.kind === 'test'));
const DAYS = 30;
const PER_DAY = 3;

const mean = (xs: readonly number[]): number =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const pct = (x: number): string => `${Math.round(100 * x)}%`;

// One course per skill and seed, shared by the tests below: three strings a day for 30 days.
const courses = new Map<SkillId, CourseResult[]>();
function coursesOf(skill: SkillId): CourseResult[] {
  let list = courses.get(skill);
  if (!list) {
    list = SEEDS.map((seed) =>
      simulateCourse(SKILLS[skill], { seed, lessonsPerDay: PER_DAY, days: DAYS }),
    );
    courses.set(skill, list);
  }
  return list;
}

const logsOf = (skill: SkillId): LessonLog[] => coursesOf(skill).flatMap((c) => c.lessons);
const kindOf = (l: LessonLog): LessonKind | undefined => LESSONS[l.lessonId]?.kind;

/** For each course and unit that was attempted: the try (1-based) on which its Qualification was passed; 0 = never. */
function passTries(skill: SkillId): { unit: number; passedOn: number; tries: number }[] {
  const out: { unit: number; passedOn: number; tries: number }[] = [];
  for (const c of coursesOf(skill)) {
    for (const u of TEST_UNITS) {
      const tries = c.lessons.filter((l) => l.lessonId === `${u.id}-test`);
      if (tries.length === 0) continue;
      out.push({
        unit: u.n,
        passedOn: tries.findIndex((l) => l.completed) + 1,
        tries: tries.length,
      });
    }
  }
  return out;
}

/** Share of attempted Qualifications passed within `n` tries (an unfinished run of fewer than `n` failed tries is left out). */
function passedWithin(skill: SkillId, n: number, unit?: number): number {
  const all = passTries(skill).filter(
    (t) => (unit === undefined || t.unit === unit) && (t.passedOn > 0 || t.tries >= n),
  );
  return all.length
    ? all.filter((t) => t.passedOn > 0 && t.passedOn <= n).length / all.length
    : NaN;
}

/**
 * How long a unit's strings take at a student's own pace: one student per seed plays the
 * card-open string, the peek string and the Qualification in turn. A Qualification that
 * ends in a cease-fire is left out: it is the length of a pass that is being measured.
 */
const pacedCache = new Map<string, number[][]>();
function paced(skill: SkillId, unit: (typeof TEST_UNITS)[number]): number[][] {
  const key = `${skill}:${unit.id}`;
  let out = pacedCache.get(key);
  if (!out) {
    out = unit.lessons.map(() => []);
    for (const seed of SEEDS) {
      const bot = learnerBot(SKILLS[skill]);
      unit.lessons.forEach((lessonId, i) => {
        const run = runSim(`${seed}/${lessonId}`, bot, 3000, { lessonId });
        if (run.result.outcome === 'victory') out?.[i]?.push(run.result.endT);
      });
    }
    pacedCache.set(key, out);
  }
  return out;
}

/** How often a whole shot of the Match falls back to the fair plate, per example load. */
function fallbackRates(): { load: string; kept: number; rate: number }[] {
  return LOADS.map((load) => {
    const solver = createSolver(rifleFromLoad(load));
    const mills = fairMillItems(solver);
    const rng = createRng(`fallback:${load.id}`);
    const n = 4000;
    let fell = 0;
    for (let i = 0; i < n; i++) {
      const q = matchQuestion(solver, rng, mills);
      if (q.plate === FAIR_FALLBACK.plate && q.range === FAIR_FALLBACK.range) fell++;
    }
    return { load: load.name, kept: mills.length, rate: fell / n };
  });
}

describe('balance targets', () => {
  it('a typical learner always finishes a card-open string', () => {
    const open = logsOf('typical').filter((l) => kindOf(l) === 'open');
    expect(open.length).toBeGreaterThan(80);
    expect(open.filter((l) => !l.completed)).toEqual([]);
    // So does everyone: nothing fails a string but a Qualification.
    for (const s of SKILL_IDS) {
      for (const l of logsOf(s))
        if (kindOf(l) !== 'test') expect(l.completed, l.lessonId).toBe(true);
    }
  });

  it('a typical learner passes a Qualification first try about half the time', () => {
    const first = passedWithin('typical', 1);
    // 90 Qualifications: the share moves by five points with the seeds.
    expect(first, `first try ${pct(first)}`).toBeGreaterThanOrEqual(0.4);
    expect(first, `first try ${pct(first)}`).toBeLessThanOrEqual(0.75);
  });

  it('and by the third try about nine times in ten', () => {
    const third = passedWithin('typical', 3);
    expect(third, `by the third ${pct(third)}`).toBeGreaterThanOrEqual(0.85);
  });

  it('it is harder for a novice and easier for an expert', () => {
    expect(passedWithin('novice', 1)).toBeLessThan(passedWithin('typical', 1));
    expect(passedWithin('expert', 1)).toBeGreaterThan(passedWithin('typical', 1));
    expect(passedWithin('expert', 1)).toBeGreaterThanOrEqual(0.85);
  });

  it('Cold Bore takes 6 to 20 shots', () => {
    for (const s of SKILL_IDS) {
      const cold = logsOf(s).filter((l) => kindOf(l) === 'review');
      expect(cold.length).toBeGreaterThan(100);
      for (const l of cold) {
        expect(l.shots, s).toBeGreaterThanOrEqual(LESSON_TARGETS.reviewMin);
        expect(l.shots, s).toBeLessThanOrEqual(LESSON_TARGETS.reviewMax);
      }
    }
  });

  it('a string takes 45 seconds to a little over four minutes at a typical learner’s pace', () => {
    // Recall strings (a come-up, a wind, the clock) are the short ones; a whole shot is
    // milled, worked out and held, and takes four times as long.
    for (const u of TEST_UNITS) {
      paced('typical', u).forEach((t, i) => {
        if (t.length === 0) return;
        expect(mean(t), u.lessons[i]).toBeGreaterThanOrEqual(45);
        expect(mean(t), u.lessons[i]).toBeLessThanOrEqual(255);
      });
    }
    const peek = (n: number): number => mean(paced('typical', TEST_UNITS[n - 1]!)[1]!);
    expect(peek(9)).toBeGreaterThan(2 * peek(1));
  });

  it('every skill gets somewhere: experts and typical learners finish the course, novices pass unit 3', () => {
    for (const c of coursesOf('expert')) expect(c.firstDone['u9-test']).toBeLessThan(DAYS);
    for (const c of coursesOf('typical')) expect(c.firstDone['u9-test']).toBeLessThan(DAYS);
    for (const c of coursesOf('novice')) expect(c.save.progress.patches).toContain(3);
    const strings = (skill: SkillId): number =>
      mean(
        coursesOf(skill).map((c) => {
          const at = c.lessons.findIndex((l) => l.lessonId === 'u3-test' && l.completed);
          return at < 0 ? c.lessons.length : at + 1;
        }),
      );
    expect(strings('novice')).toBeGreaterThan(strings('expert'));
  });

  it('spaced repetition takes its time: nobody has the card mastered in a week', () => {
    for (const s of SKILL_IDS) {
      for (const c of coursesOf(s)) expect(c.masteredByDay[6]).toBe(0);
    }
    // And a month of daily Cold Bore gets an expert's first units there.
    expect(mean(coursesOf('expert').map((c) => c.masteredByDay.at(-1) ?? 0))).toBeGreaterThan(5);
  });

  it('silent help is silent, and does not carry a weak player through a Qualification', () => {
    let helped = 0;
    for (const seed of SEEDS) {
      let sawHelp = false;
      const run = runSim(seed, wrongBot(), 3000, {
        lessonId: 'u8-test',
        onTick: (w) => {
          if (silentHelpLeft(w) > 0) sawHelp = true;
        },
      });
      if (sawHelp) helped++;
      expect(run.result.outcome).toBe('death');
      expect(run.stats.shots).toBe(3);
      expect(run.events.some((e) => e.data.includes('help'))).toBe(false);
    }
    expect(helped).toBe(SEEDS.length);
  });

  it('a whole shot all but never falls back to the easy plate', () => {
    for (const f of fallbackRates()) {
      expect(f.rate, f.load).toBeLessThan(0.01);
      expect(f.kept, f.load).toBeGreaterThanOrEqual(10);
    }
  });

  it('writes the balance table when asked', () => {
    const table = balanceTable();
    expect(table).toContain('| open |');
    if (process.env.BALANCE_TABLE) writeFileSync(process.env.BALANCE_TABLE, table);
  });
});

// --- The table for the ticket's Notes ---

function cell(logs: readonly LessonLog[]): string {
  if (logs.length === 0) return '—';
  const shots = logs.reduce((n, l) => n + l.shots, 0);
  const hits = logs.reduce((n, l) => n + l.hits, 0);
  const done = logs.filter((l) => l.completed).length;
  return `${pct(shots ? hits / shots : 0)} hit · ${pct(done / logs.length)} done (${logs.length})`;
}

function balanceTable(): string {
  const out: string[] = [];
  const head = (first: string): void => {
    out.push(`| ${first} | novice | typical | expert |`, '|---|---|---|---|');
  };
  const row = (label: string, f: (s: SkillId) => string): void => {
    out.push(`| ${label} | ${SKILL_IDS.map(f).join(' | ')} |`);
  };

  head(
    `String (hits of shots · strings finished; ${SEEDS.length} seeds, ${PER_DAY} a day, ${DAYS} days)`,
  );
  for (const kind of ['open', 'peek', 'test', 'review', 'match'] as const) {
    row(kind, (s) => cell(logsOf(s).filter((l) => kindOf(l) === kind)));
  }
  out.push('');

  head('Qualification passed: first try · by the third');
  const tries = (s: SkillId, unit?: number): string => {
    const a = passedWithin(s, 1, unit);
    const b = passedWithin(s, 3, unit);
    return Number.isNaN(a) ? '—' : `${pct(a)} · ${Number.isNaN(b) ? '—' : pct(b)}`;
  };
  row('all units', (s) => tries(s));
  for (const u of TEST_UNITS) row(`${u.n} ${u.title}`, (s) => tries(s, u.n));
  out.push('');

  head('Measure');
  row('Cold Bore shots: mean (min–max)', (s) => {
    const n = logsOf(s)
      .filter((l) => kindOf(l) === 'review')
      .map((l) => l.shots);
    return `${mean(n).toFixed(1)} (${Math.min(...n)}–${Math.max(...n)})`;
  });
  row('Cold Bore first shot hit', (s) => {
    const cold = logsOf(s).filter((l) => kindOf(l) === 'review');
    return pct(cold.filter((l) => l.coldBore === true).length / cold.length);
  });
  row('Unit 9 Qualification passed on day', (s) => {
    const ds = coursesOf(s).map((c) => c.firstDone['u9-test']);
    const got = ds.filter((d): d is number => d !== undefined).map((d) => d + 1);
    if (got.length === 0) return `never in ${DAYS} days`;
    const range = `${Math.min(...got)}–${Math.max(...got)}`;
    return got.length === ds.length ? range : `${range} (${got.length} of ${ds.length})`;
  });
  row('Units passed by day 30, of 9', (s) => {
    const n = coursesOf(s).map((c) => c.save.progress.patches.filter((p) => p <= 9).length);
    return `${mean(n).toFixed(1)} (${Math.min(...n)}–${Math.max(...n)})`;
  });
  row(`Items mastered by day ${DAYS}, of ${ITEM_COUNT}`, (s) => {
    const m = coursesOf(s).map((c) => c.masteredByDay.at(-1) ?? 0);
    return `${Math.round(mean(m))} (${Math.min(...m)}–${Math.max(...m)})`;
  });
  row('Match stage: hits of 8', (s) => {
    const m = logsOf(s).filter((l) => kindOf(l) === 'match');
    if (m.length === 0) return '—';
    const shots = m.reduce((n, l) => n + l.shots, 0);
    return ((STAGE.shots * m.reduce((n, l) => n + l.hits, 0)) / shots).toFixed(1);
  });
  out.push('');

  head('Seconds a string takes at the learner’s own pace: card open · peek · Qualification');
  for (const u of TEST_UNITS) {
    row(`${u.n} ${u.title}`, (s) =>
      paced(s, u)
        .map((t) => (t.length ? String(Math.round(mean(t))) : '—'))
        .join(' · '),
    );
  }
  out.push('');

  out.push(
    '| Whole shots that fall back to the IPSC at 300 | milling items kept, of 20 | fallback rate |',
    '|---|---|---|',
  );
  for (const f of fallbackRates()) {
    out.push(`| ${f.load} | ${f.kept} | ${(100 * f.rate).toFixed(2)}% |`);
  }
  out.push('');
  return out.join('\n') + '\n';
}
