import { describe, expect, it } from 'vitest';
import { createSolver, windHold } from '../../ballistics';
import { CLOCK_VALUE_NAMES } from '../../content/grading';
import { DEFAULT_RIFLE } from '../../content/loads';
import {
  CORRECTIONS,
  fillLine,
  MIRAGE_LINE_WIDTH,
  MIRAGE_LINES,
  MIRAGE_MAX_ROWS,
  OPEN_LINES,
  RANGE_FLOWN_CORRECTIONS,
  STRING_INTROS,
  wrapLine,
} from '../../content/mirage';
import { PLATE_IDS, plateById } from '../../content/plates';
import { createRng } from '../../engine/rng';
import { FONT_UI, measure } from '../../gfx/font';
import { formatAngle, roundToClick, subtend } from '../../optics';
import type {
  AngleUnit,
  Grade,
  MirageMood,
  MissCause,
  Question,
  QuestionKind,
  Rifle,
  Said,
  StepKind,
  Truth,
  UnitSystem,
} from '../../sim/types';
import { createWorld, emptySaid, emptyTruth, type World } from '../../sim/world';
import {
  BUBBLE_PAD_X,
  BUBBLE_RECT,
  correctionRows,
  correctionText,
  correctionVars,
  holdTime,
  mirageModule,
  mirageSpeaking,
  mirageView,
  missTexts,
  moodRows,
  pickFresh,
  promptText,
  typedChars,
  typeTime,
  type UsedLines,
} from './index';

const rifle = (system: UnitSystem, unit: AngleUnit): Rifle => ({
  ...DEFAULT_RIFLE,
  system,
  scope: { unit, plane: 'ffp', pattern: unit === 'mil' ? 'miltree' : 'moatree' },
});

const RIFLES: readonly Rifle[] = [
  rifle('imperial', 'mil'),
  rifle('imperial', 'moa'),
  rifle('metric', 'mil'),
  rifle('metric', 'moa'),
];
const MIL = RIFLES[0] as Rifle;
const MOA = RIFLES[1] as Rifle;
const METRIC = RIFLES[2] as Rifle;

// Angles for the fixtures come from the solver, never from a literal.
const solver = createSolver(DEFAULT_RIFLE);
const elevAt = (range: number): number => roundToClick(solver.at(range).elev, 'mil');
const holdAt = (range: number, speed: number, clock: number): number =>
  roundToClick(windHold(solver, range, speed, clock), 'mil');

const STEPS: Readonly<Record<QuestionKind, StepKind[]>> = {
  dope: ['elev'],
  windDope: ['windTyped'],
  read: ['reading'],
  mill: ['range'],
  clock: ['clockValue', 'clockHold'],
  call: ['windTyped'],
  whole: ['range', 'windHold'],
  hunt: ['range', 'hold'],
};

function question(kind: QuestionKind, over: Partial<Question> = {}): Question {
  const gauge = kind === 'dope' || kind === 'windDope' || kind === 'call';
  return {
    kind,
    items: [0],
    steps: STEPS[kind],
    plate: gauge ? null : 'ipsc',
    shape: gauge ? 'bar' : 'ipsc',
    sizeW: gauge ? 0 : 18,
    sizeH: gauge ? 0 : 30,
    plateW: 1,
    plateH: 1,
    range: 600,
    rangeShown: gauge,
    wind: null,
    dim: 'h',
    zoom: 1,
    animal: null,
    facing: 1,
    ...over,
  };
}

function grade(
  cause: MissCause,
  over: { truth?: Partial<Truth>; said?: Partial<Said>; flown?: boolean; x?: number; y?: number },
): Grade {
  return {
    right: false,
    items: [{ item: 0, right: false }],
    cause,
    flown: over.flown ?? false,
    impactX: over.x ?? 0,
    impactY: over.y ?? 0,
    hit: false,
    body: false,
    truth: { ...emptyTruth(), ...over.truth },
    said: { ...emptySaid(), ...over.said },
  };
}

function expectFits(text: string, where = text): void {
  expect(text, where).not.toMatch(/[{}]/);
  expect(text, where).toBe(text.toUpperCase());
  const rows = wrapLine(text);
  expect(rows.length, where).toBeGreaterThan(0);
  expect(rows.length, where).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
  for (const row of rows) {
    expect(row.length, where).toBeLessThanOrEqual(MIRAGE_LINE_WIDTH);
    expect(measure(row), where).toBeLessThanOrEqual(BUBBLE_RECT.w - 2 * BUBBLE_PAD_X);
    for (const ch of row) {
      const code = ch.charCodeAt(0);
      const has = ch === ' ' || (code < 128 ? !!FONT_UI.ascii[code] : FONT_UI.extra.has(code));
      expect(has, `"${ch}" in ${where}`).toBe(true);
    }
  }
}

describe('promptText', () => {
  it('words every kind and step as the design has it', () => {
    expect(promptText(question('dope'), 0, MIL)).toBe('600 YD. YOUR ELEVATION?');
    expect(
      promptText(question('windDope', { range: 700, wind: { speed: 10, clock: 3 } }), 0, MIL),
    ).toBe('700 YD. 10 MPH FROM 3. HOLD?');
    expect(promptText(question('read'), 0, MIL)).toBe('HOW TALL IS IT?');
    expect(promptText(question('read', { dim: 'w' }), 0, MIL)).toBe('HOW WIDE IS IT?');
    expect(promptText(question('mill'), 0, MIL)).toBe('IPSC, 18×30 IN. HOW FAR?');
    expect(promptText(question('whole', { wind: { speed: 8, clock: 9 } }), 0, MIL)).toBe(
      'IPSC, 18×30 IN. HOW FAR?',
    );
    const clock = question('clock', { wind: { speed: 10, clock: 4 } });
    expect(promptText(clock, 0, MIL)).toBe("WIND FROM 4 O'CLOCK. WORTH?");
    expect(promptText(clock, 1, MIL)).toBe('HOLD WHICH WAY?');
    expect(promptText(question('call', { wind: { speed: 8, clock: 4 } }), 0, MIL)).toBe(
      '600 YD. 8 MPH FROM 4. HOLD?',
    );
    expect(promptText(question('whole', { wind: { speed: 8, clock: 9 } }), 1, MIL)).toBe(
      '8 MPH FROM 9. HOLD AND SEND.',
    );
  });

  it("uses the rifle's units", () => {
    expect(promptText(question('dope'), 0, METRIC)).toBe('600 M. YOUR ELEVATION?');
    expect(promptText(question('call', { wind: { speed: 4, clock: 9 } }), 0, METRIC)).toBe(
      '600 M. 4 M/S FROM 9. HOLD?',
    );
    expect(promptText(question('mill', { plate: 'round12', shape: 'round' }), 0, METRIC)).toBe(
      '30 ROUND, 30 CM. HOW FAR?',
    );
    expect(promptText(question('whole', { wind: { speed: 9, clock: 11 } }), 1, METRIC)).toBe(
      '9 M/S FROM 11. HOLD AND SEND.',
    );
  });

  it('fits two rows of the bubble for every kind, step, plate and unit, at the longest values', () => {
    let seen = 0;
    for (const r of RIFLES) {
      const speeds = r.system === 'imperial' ? [3, 10, 20] : [1, 4, 9];
      for (const kind of Object.keys(STEPS) as QuestionKind[]) {
        for (const range of [100, 585, 1000]) {
          for (const speed of speeds) {
            for (const clock of [3, 9, 11, 12]) {
              for (const plate of PLATE_IDS) {
                for (const dim of ['h', 'w'] as const) {
                  const q = question(kind, { range, wind: { speed, clock }, dim });
                  if (q.plate) {
                    q.plate = plate;
                    q.shape = plateById(plate).shape;
                  }
                  for (let step = 0; step < q.steps.length; step++) {
                    const text = promptText(q, step, r);
                    expectFits(text, `${kind} step ${step}: ${text}`);
                    seen++;
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(1000);
  });

  it('still asks something when a question has no wind or plate', () => {
    for (const kind of Object.keys(STEPS) as QuestionKind[]) {
      const q = question(kind, { plate: null });
      for (let step = 0; step < q.steps.length; step++) expectFits(promptText(q, step, MIL));
    }
  });
});

describe('correctionVars', () => {
  it('range: what was said and what it was, with the unit', () => {
    const g = grade('range', { truth: { range: 585 }, said: { range: 520 } });
    expect(correctionVars(question('mill', { range: 585 }), g, MIL)).toMatchObject({
      said: '520 YD',
      was: '585 YD',
    });
    expect(correctionVars(question('mill', { range: 585 }), g, METRIC)).toMatchObject({
      said: '520 M',
      was: '585 M',
    });
    // No shot flew, so there is no impact to name.
    expect(correctionVars(question('mill'), g, MIL)).not.toHaveProperty('dir');
  });

  it('range on a flown shot: the impact too', () => {
    const y = elevAt(520) - elevAt(585);
    expect(y).toBeLessThan(0);
    const g = grade('range', { truth: { range: 585 }, said: { range: 520 }, flown: true, y });
    const vars = correctionVars(question('whole', { range: 585 }), g, MIL);
    expect(vars.dir).toBe('LOW');
    expect(vars.off).toBe(formatAngle(-y, 'mil'));
    const over = grade('range', {
      truth: { range: 520 },
      said: { range: 585 },
      flown: true,
      y: -y,
    });
    expect(correctionVars(question('whole'), over, MIL).dir).toBe('HIGH');
  });

  it('elev: a low impact says LOW, by the impact, in the scope unit', () => {
    const truth = elevAt(600);
    const said = elevAt(500);
    const g = grade('elev', { truth: { elev: truth }, said: { elev: said }, flown: true });
    g.impactY = said - truth;
    for (const r of [MIL, MOA]) {
      const unit = r.scope.unit;
      const tag = unit === 'mil' ? 'MIL' : 'MOA';
      expect(correctionVars(question('dope'), g, r)).toEqual({
        said: `${formatAngle(said, unit)} ${tag}`,
        was: `${formatAngle(truth, unit)} ${tag}`,
        off: formatAngle(truth - said, unit),
        dir: 'LOW',
        range: '600 YD',
      });
    }
    g.impactY = truth - said;
    expect(correctionVars(question('dope'), g, MIL).dir).toBe('HIGH');
  });

  it('wind: held left of the need says LEFT, with the sides on the holds', () => {
    const need = holdAt(700, 10, 3);
    expect(need).toBeGreaterThan(0);
    const held = need / 2;
    const q = question('call', { range: 700, wind: { speed: 10, clock: 3 } });
    const g = grade('wind', { truth: { wind: need }, said: { wind: held }, flown: true });
    g.impactX = held - need;
    expect(correctionVars(q, g, MIL)).toEqual({
      said: `R ${formatAngle(held, 'mil')} MIL`,
      was: `R ${formatAngle(need, 'mil')} MIL`,
      off: formatAngle(need - held, 'mil'),
      dir: 'LEFT',
      from: '3',
      range: '700 YD',
    });
    g.said.wind = need * 2;
    g.impactX = need;
    expect(correctionVars(q, g, MIL).dir).toBe('RIGHT');
  });

  it('windSide: the wrong side lands downwind', () => {
    const need = holdAt(600, 8, 9);
    expect(need).toBeLessThan(0);
    const q = question('call', { wind: { speed: 8, clock: 9 } });
    const g = grade('windSide', { truth: { wind: need }, said: { wind: -need }, flown: true });
    g.impactX = -need - need;
    const vars = correctionVars(q, g, MOA);
    expect(vars.said).toBe(`R ${formatAngle(need, 'moa').replace('-', '')} MOA`);
    expect(vars.was).toBe(`L ${formatAngle(-need, 'moa')} MOA`);
    expect(vars.dir).toBe('RIGHT');
    expect(vars.off).toBe(formatAngle(-2 * need, 'moa'));
    expect(vars.from).toBe('9');
  });

  it('a hold that shows as zero has no side', () => {
    const g = grade('wind', { truth: { wind: holdAt(600, 8, 3) }, said: { wind: 0 } });
    expect(correctionVars(question('call', { wind: { speed: 8, clock: 3 } }), g, MIL).said).toBe(
      '0.0 MIL',
    );
  });

  it('reading: shown finer than a click', () => {
    const was = subtend(30, 585, 'imperial');
    const g = grade('reading', { truth: { reading: was }, said: { reading: was + 0.2 } });
    expect(correctionVars(question('read'), g, MIL)).toMatchObject({
      said: `${(was + 0.2).toFixed(2)} MIL`,
      was: `${was.toFixed(2)} MIL`,
    });
    expect(correctionVars(question('read'), g, MOA).was).toMatch(/^\d+\.\d MOA$/);
  });

  it('clock: the names of the values and the sides', () => {
    const q = question('clock', { wind: { speed: 10, clock: 4 } });
    const value = grade('clockValue', { truth: { clockValue: 2 }, said: { clockValue: 3 } });
    expect(correctionVars(q, value, MIL)).toMatchObject({
      said: CLOCK_VALUE_NAMES[3],
      was: CLOCK_VALUE_NAMES[2],
      from: '4',
    });
    const hold = grade('clockHold', { truth: { clockHold: 1 }, said: { clockHold: -1 } });
    expect(correctionVars(q, hold, MIL)).toMatchObject({ said: 'LEFT', was: 'RIGHT', from: '4' });
  });

  it('time: nothing to fill', () => {
    expect(correctionVars(question('call'), grade('time', {}), MIL)).toEqual({});
  });
});

/** A miss for each cause, built on the longest numbers the course can produce. */
function worstCases(r: Rifle): { name: string; q: Question; g: Grade; group: readonly string[] }[] {
  const speed = r.system === 'imperial' ? 20 : 9;
  const wind = { speed, clock: 11 };
  const full = { speed, clock: 9 };
  const elev = elevAt(1000);
  const hold = holdAt(1000, 20, 9);
  const near = holdAt(1000, 20, 11);
  const call = question('call', { range: 1000, wind });
  return [
    {
      name: 'range',
      q: question('mill', { range: 1000 }),
      g: grade('range', { truth: { range: 1000 }, said: { range: 1250 } }),
      group: CORRECTIONS.range,
    },
    {
      name: 'range (flown)',
      q: question('whole', { range: 1000, wind }),
      g: grade('range', {
        truth: { range: 1000 },
        said: { range: 1150 },
        flown: true,
        y: -elev,
      }),
      group: RANGE_FLOWN_CORRECTIONS,
    },
    {
      name: 'elev',
      q: question('dope', { range: 1000 }),
      g: grade('elev', { truth: { elev }, said: { elev: elev * 2 }, flown: true, y: elev }),
      group: CORRECTIONS.elev,
    },
    {
      name: 'wind',
      q: question('call', { range: 1000, wind: full }),
      g: grade('wind', { truth: { wind: hold }, said: { wind: hold * 2 }, flown: true, x: hold }),
      group: CORRECTIONS.wind,
    },
    {
      name: 'windSide',
      q: call,
      g: grade('windSide', {
        truth: { wind: near },
        said: { wind: -hold },
        flown: true,
        x: -hold - near,
      }),
      group: CORRECTIONS.windSide,
    },
    {
      name: 'reading',
      q: question('read'),
      g: grade('reading', { truth: { reading: 3.19 }, said: { reading: 12.25 } }),
      group: CORRECTIONS.reading,
    },
    {
      name: 'clockValue',
      q: question('clock', { wind: { speed, clock: 12 } }),
      g: grade('clockValue', { truth: { clockValue: 0 }, said: { clockValue: 2 } }),
      group: CORRECTIONS.clockValue,
    },
    {
      name: 'clockHold',
      q: question('clock', { wind: { speed, clock: 10 } }),
      g: grade('clockHold', { truth: { clockHold: -1 }, said: { clockHold: 1 } }),
      group: CORRECTIONS.clockHold,
    },
    {
      name: 'time',
      q: call,
      g: grade('time', {}),
      group: CORRECTIONS.time,
    },
  ];
}

describe('correctionText', () => {
  it('fills a template for the cause and fits the bubble, at the worst values, in every unit', () => {
    for (const r of RIFLES) {
      for (const { name, q, g, group } of worstCases(r)) {
        const vars = correctionVars(q, g, r);
        const all = new Set(group.map((line) => fillLine(line, vars)));
        const said = new Set<string>();
        for (let seed = 0; seed < 40; seed++) {
          const text = correctionText(q, g, r, createRng(seed));
          expect(all.has(text), `${name}: ${text}`).toBe(true);
          expectFits(text, `${name} (${r.system} ${r.scope.unit}): ${text}`);
          said.add(text);
        }
        expect(said.size, name).toBeGreaterThan(1);
      }
    }
  });

  it('never breaks a value from its unit or its side', () => {
    for (const r of RIFLES) {
      for (const { name, q, g } of worstCases(r)) {
        const values = Object.values(correctionVars(q, g, r)).filter((v) => v.includes(' '));
        const used: string[] = [];
        const rng = createRng(name);
        for (let i = 0; i < 12; i++) {
          const rows = correctionRows(q, g, r, rng, used);
          expect(rows.length).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
          const text = rows.join(' ');
          for (const row of rows) expect(row.length, text).toBeLessThanOrEqual(MIRAGE_LINE_WIDTH);
          for (const value of values) {
            if (!text.includes(value)) continue;
            expect(
              rows.some((row) => row.includes(value)),
              `${name}: ${rows.join(' / ')}`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it('says the numbers', () => {
    const g = grade('range', { truth: { range: 585 }, said: { range: 520 } });
    for (let seed = 0; seed < 10; seed++) {
      const text = correctionText(question('mill', { range: 585 }), g, MIL, createRng(seed));
      expect(text).toContain('520 YD');
      expect(text).toContain('585 YD');
    }
  });

  it('leaves out a template it cannot fill', () => {
    // A wind miss with no called wind on the question: nothing with {from}.
    const g = grade('wind', { truth: { wind: 1 }, said: { wind: 0.5 }, flown: true, x: -0.5 });
    for (let seed = 0; seed < 30; seed++) {
      expectFits(correctionText(question('call'), g, MIL, createRng(seed)));
    }
  });

  it('is the same for the same seed', () => {
    const { q, g } = worstCases(MIL)[2] as { q: Question; g: Grade };
    expect(correctionText(q, g, MIL, createRng('a'))).toBe(
      correctionText(q, g, MIL, createRng('a')),
    );
  });

  it('goes through every template for a cause before repeating one', () => {
    const { q, g } = worstCases(MIL)[0] as { q: Question; g: Grade };
    const rng = createRng('round');
    const used: string[] = [];
    const round = CORRECTIONS.range.map(() => correctionRows(q, g, MIL, rng, used).join(' '));
    expect(new Set(round).size).toBe(CORRECTIONS.range.length);
  });
});

describe('missTexts', () => {
  it('gives what was said and what was right, with units', () => {
    const range = grade('range', { truth: { range: 585 }, said: { range: 520 } });
    expect(missTexts(question('mill'), range, MIL)).toEqual({ said: '520 YD', truth: '585 YD' });
    const need = holdAt(700, 10, 9);
    const wind = grade('windSide', { truth: { wind: need }, said: { wind: -need } });
    expect(missTexts(question('call'), wind, MIL)).toEqual({
      said: `R ${formatAngle(-need, 'mil')} MIL`,
      truth: `L ${formatAngle(-need, 'mil')} MIL`,
    });
    const clock = grade('clockValue', { truth: { clockValue: 1 }, said: { clockValue: 3 } });
    expect(missTexts(question('clock'), clock, MIL)).toEqual({
      said: CLOCK_VALUE_NAMES[3],
      truth: CLOCK_VALUE_NAMES[1],
    });
  });

  it('an elevation below the zero says D; dialed the wrong way, both say which way', () => {
    const up = elevAt(600);
    const amount = formatAngle(up, 'mil');
    // A come-up, as it always read.
    const plain = grade('elev', { truth: { elev: up }, said: { elev: up + 1 } });
    expect(missTexts(question('dope'), plain, MIL)).toEqual({
      said: `${formatAngle(up + 1, 'mil')} MIL`,
      truth: `${amount} MIL`,
    });
    // Down, answered down but off.
    const down = grade('elev', { truth: { elev: -up }, said: { elev: -up - 1 } });
    expect(missTexts(question('dope'), down, MIL)).toEqual({
      said: `D ${formatAngle(up + 1, 'mil')} MIL`,
      truth: `D ${amount} MIL`,
    });
    // Down, answered up.
    const crossed = grade('elev', {
      truth: { elev: -up },
      said: { elev: up },
      flown: true,
      y: 2 * up,
    });
    expect(missTexts(question('dope'), crossed, MIL)).toEqual({
      said: `U ${amount} MIL`,
      truth: `D ${amount} MIL`,
    });
    const vars = correctionVars(question('dope'), crossed, MIL);
    expect(vars).toMatchObject({ said: `U ${amount} MIL`, was: `D ${amount} MIL`, dir: 'HIGH' });
    // Every template for it names the direction, and fits the bubble.
    const rng = createRng('down');
    const used: string[] = [];
    for (let i = 0; i < CORRECTIONS.elev.length; i++) {
      const rows = correctionRows(question('dope'), crossed, MIL, rng, used);
      expect(rows.length).toBeLessThanOrEqual(2);
      expect(rows.join(' ')).toMatch(/D \d|HIGH/);
      expect(rows.join(' ')).not.toContain('-');
    }
  });

  it('marks a step that was never answered, and has nothing for a timeout', () => {
    const g = grade('range', { truth: { range: 585 } });
    expect(missTexts(question('mill'), g, MIL)).toEqual({ said: '--', truth: '585 YD' });
    expect(missTexts(question('call'), grade('time', {}), MIL)).toEqual({ said: '', truth: '' });
  });
});

describe('pickFresh', () => {
  const pool = ['A', 'B', 'C', 'D', 'E'];

  it('uses the whole pool before any line comes back, round after round', () => {
    const rng = createRng('fresh');
    const used: string[] = [];
    let last = '';
    for (let round = 0; round < 20; round++) {
      const said = pool.map(() => pickFresh(pool, used, rng));
      expect([...said].sort()).toEqual(pool);
      // Nor does a new round open with the line the last one closed on.
      expect(said[0]).not.toBe(last);
      last = said[said.length - 1] as string;
    }
  });

  it('is deterministic', () => {
    const run = (): string[] => {
      const rng = createRng('same');
      const used: string[] = [];
      return Array.from({ length: 12 }, () => pickFresh(pool, used, rng));
    };
    expect(run()).toEqual(run());
  });

  it('copes with a pool of one', () => {
    const used: string[] = [];
    const rng = createRng(1);
    expect([pickFresh(['A'], used, rng), pickFresh(['A'], used, rng)]).toEqual(['A', 'A']);
  });
});

describe('moodRows', () => {
  const spec = { unit: 1, kind: 'open' } as const;

  it('never repeats a line until the mood has used them all', () => {
    const moods = (Object.keys(MIRAGE_LINES) as MirageMood[]).filter((m) => m !== 'open');
    for (const mood of moods) {
      const rng = createRng(mood);
      const used: UsedLines = new Map();
      const said = MIRAGE_LINES[mood].map(() => moodRows(mood, 2, spec, rng, used).join(' '));
      expect(new Set(said).size, mood).toBe(MIRAGE_LINES[mood].length);
      for (const text of said) expectFits(text, `${mood}: ${text}`);
    }
  });

  it('fills {n}', () => {
    const used: UsedLines = new Map();
    const rng = createRng('n');
    const all = MIRAGE_LINES.strike.map((line) => fillLine(line, { n: 2 }));
    for (let i = 0; i < 6; i++) {
      expect(all).toContain(moodRows('strike', 2, spec, rng, used).join(' '));
    }
  });

  it('opens with what the string is, then a line for its kind', () => {
    for (let unit = 0; unit < STRING_INTROS.length; unit++) {
      for (const kind of Object.keys(OPEN_LINES) as (keyof typeof OPEN_LINES)[]) {
        const rows = moodRows('open', undefined, { unit, kind }, createRng(unit), new Map());
        expect(rows).toHaveLength(2);
        expect(rows[0]).toBe(STRING_INTROS[unit]);
        expect(OPEN_LINES[kind]).toContain(rows[1]);
      }
    }
  });
});

describe('the bubble clock', () => {
  it('types 40 characters a second', () => {
    expect(typeTime(40)).toBe(1);
    expect(typedChars(40, 0)).toBe(0);
    expect(typedChars(40, 0.5)).toBe(20);
    expect(typedChars(40, 5)).toBe(40);
    expect(holdTime(10)).toBeGreaterThan(1);
  });
});

describe('mirageModule', () => {
  const DT = 1 / 60;

  function setup(over: Partial<Parameters<typeof createWorld>[0]> = {}): {
    w: World;
    sfx: string[];
    run: (seconds: number) => void;
  } {
    const w = createWorld({ seed: 'mirage', ...over });
    const sfx: string[] = [];
    w.events.on('sfx', (p) => sfx.push(p.id));
    mirageModule.init?.(w);
    const system = mirageModule.systems?.[0];
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds - 1e-9; t += DT) {
        w.tick++;
        w.time += DT;
        system?.update(w, DT);
      }
    };
    return { w, sfx, run };
  }

  function ask(w: World, q: Question, index = 0): void {
    w.shot.q = q;
    w.shot.step = index;
    w.events.emit('stepAsked', { step: q.steps[index] as StepKind, index });
  }

  function gradeIt(w: World, g: Grade): void {
    w.shot.grade = g;
    w.events.emit('questionGraded', {
      kind: (w.shot.q as Question).kind,
      right: g.right,
      cause: g.cause,
      items: g.items,
      flown: g.flown,
    });
  }

  it('has one layer at z 50 and one system', () => {
    expect(mirageModule.layers?.map((l) => l.z)).toEqual([50]);
    expect(mirageModule.systems).toHaveLength(1);
  });

  it('is idle with no bubble before anything happens, and on a world it never joined', () => {
    const w = createWorld();
    expect(mirageView(w)).toMatchObject({ pose: 'idle', rows: [], showing: 'none' });
    expect(mirageSpeaking(w)).toBe(false);
  });

  it('shows the prompt for each step at once, idle, without a sound', () => {
    const { w, sfx } = setup();
    const q = question('clock', { wind: { speed: 10, clock: 4 } });
    ask(w, q, 0);
    let v = mirageView(w);
    expect(v.rows.join(' ')).toBe(promptText(q, 0, w.rifle));
    expect(v.chars).toBe(v.rows.join('').length);
    expect(v).toMatchObject({ pose: 'idle', showing: 'prompt' });
    ask(w, q, 1);
    v = mirageView(w);
    expect(v.rows.join(' ')).toBe(promptText(q, 1, w.rifle));
    expect(sfx).toEqual([]);
    expect(mirageSpeaking(w)).toBe(false);
  });

  it('blinks and glances while idle', () => {
    const { w, run } = setup();
    const frames = new Set<number>();
    for (let i = 0; i < 60 * 60; i++) {
      run(DT);
      const v = mirageView(w);
      expect(v.pose).toBe('idle');
      frames.add(v.frame);
    }
    expect([...frames].sort()).toEqual([0, 1, 2]);
  });

  it('types a line out while talking, with one sound', () => {
    const { w, sfx, run } = setup();
    w.events.emit('mirageSays', { mood: 'praise' });
    const total = mirageView(w).rows.join('').length;
    expect(MIRAGE_LINES.praise).toContain(mirageView(w).rows.join(' '));
    expect(mirageView(w).chars).toBe(0);
    expect(mirageSpeaking(w)).toBe(true);
    expect(sfx).toEqual(['mirage']);
    const poses = new Set<string>();
    const mouths = new Set<number>();
    let before = 0;
    for (let t = 0; t < typeTime(total) - DT; t += DT) {
      run(DT);
      const v = mirageView(w);
      expect(v.chars).toBeGreaterThanOrEqual(before);
      before = v.chars;
      poses.add(v.pose);
      mouths.add(v.frame);
    }
    expect([...poses]).toEqual(['talk']);
    if (total > 8) expect(mouths.size).toBe(2);
    run(0.1);
    expect(mirageView(w)).toMatchObject({ pose: 'idle', chars: total, showing: 'line' });
    expect(mirageSpeaking(w)).toBe(false);
    expect(sfx).toEqual(['mirage']);
  });

  it('nods at a hit for half a second', () => {
    const { w, run } = setup();
    ask(w, question('dope'));
    gradeIt(w, { ...grade('elev', {}), right: true, cause: null, hit: true });
    expect(mirageView(w).pose).toBe('nod');
    run(0.4);
    expect(mirageView(w).pose).toBe('nod');
    run(0.2);
    expect(mirageView(w).pose).toBe('idle');
  });

  it('winces at a miss, then gives the correction and keeps it up until the next step', () => {
    const { w, run } = setup();
    const q = question('mill', { range: 585 });
    ask(w, q);
    const g = grade('range', { truth: { range: 585 }, said: { range: 520 } });
    gradeIt(w, g);
    w.events.emit('mirageSays', { mood: 'correct' });
    const v = mirageView(w);
    expect(v).toMatchObject({ pose: 'wince', showing: 'correction' });
    const text = v.rows.join(' ');
    expect(CORRECTIONS.range.map((l) => fillLine(l, correctionVars(q, g, w.rifle)))).toContain(
      text,
    );
    run(0.6);
    expect(mirageView(w).pose).toBe('talk');
    run(10);
    expect(mirageView(w).rows.join(' ')).toBe(text);
    expect(mirageView(w).pose).toBe('idle');
    expect(mirageSpeaking(w)).toBe(true);
    ask(w, q);
    expect(mirageView(w).showing).toBe('prompt');
    expect(mirageSpeaking(w)).toBe(false);
  });

  it('falls back to a plain line when there is no miss to correct', () => {
    const { w } = setup();
    w.events.emit('mirageSays', { mood: 'correct' });
    expect(MIRAGE_LINES.correct).toContain(mirageView(w).rows.join(' '));
  });

  it('gives the bubble back to the question after a remark made over it', () => {
    const { w, run } = setup();
    const q = question('dope');
    ask(w, q);
    w.events.emit('mirageSays', { mood: 'peek' });
    const said = mirageView(w).rows;
    expect(MIRAGE_LINES.peek).toContain(said.join(' '));
    const chars = said.join('').length;
    run(typeTime(chars) + holdTime(chars) - 0.1);
    expect(mirageView(w).showing).toBe('line');
    run(0.2);
    expect(mirageView(w)).toMatchObject({ showing: 'prompt', rows: [promptText(q, 0, w.rifle)] });
  });

  it('leaves a remark up when no question is waiting', () => {
    const { w, run } = setup();
    ask(w, question('dope'));
    gradeIt(w, { ...grade('elev', {}), right: true, cause: null, hit: true });
    w.events.emit('mirageSays', { mood: 'praise' });
    run(10);
    expect(mirageView(w).showing).toBe('line');
  });

  it('opens with the string and its kind', () => {
    const { w } = setup({ lessonId: undefined });
    w.events.emit('mirageSays', { mood: 'open' });
    const rows = mirageView(w).rows;
    expect(rows[0]).toBe(STRING_INTROS[w.lesson.spec.unit]);
    expect(OPEN_LINES[w.lesson.spec.kind]).toContain(rows[1]);
  });

  it('fills the number of a strike and does not repeat a line', () => {
    const { w } = setup();
    const said = MIRAGE_LINES.strike.map((_, i) => {
      w.events.emit('mirageSays', { mood: 'strike', n: i + 1 });
      return mirageView(w).rows.join(' ');
    });
    for (const text of said) expect(text).not.toMatch(/[{}]/);
    expect(said.some((t) => t.includes('1'))).toBe(true);
    expect(new Set(said.map((t) => t.replace(/\d/g, '#'))).size).toBe(MIRAGE_LINES.strike.length);
  });

  it('points at the cease-fire and keeps pointing', () => {
    const { w, run } = setup();
    w.events.emit('ceaseFire', {});
    w.events.emit('mirageSays', { mood: 'cease' });
    expect(mirageView(w).pose).toBe('point');
    run(5);
    expect(mirageView(w).pose).toBe('point');
    expect(MIRAGE_LINES.cease).toContain(mirageView(w).rows.join(' '));
  });

  it("says the same things for the same seed, and takes nothing from the world's rng", () => {
    const script = (): string[] => {
      const { w } = setup();
      const before = createWorld({ seed: 'mirage' }).rng.next();
      const out: string[] = [];
      for (const mood of ['open', 'praise', 'praise', 'peek', 'stage'] as const) {
        w.events.emit('mirageSays', { mood, n: 2 });
        out.push(mirageView(w).rows.join(' '));
      }
      expect(w.rng.next()).toBe(before);
      return out;
    };
    expect(script()).toEqual(script());
  });
});
