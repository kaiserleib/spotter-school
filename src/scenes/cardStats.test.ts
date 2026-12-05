import { describe, expect, it } from 'vitest';
import { STAGE } from '../content/course';
import { CARD_RANGES, ITEM_COUNT, itemByKey, itemsOf } from '../content/items';
import { DEFAULT_RIFLE } from '../content/loads';
import { RANKS } from '../content/xp';
import { convertRifle, createDefaultSave } from '../meta';
import type { Memory, Rifle } from '../sim/types';
import { debugSave } from '../ui/debugSaves';
import {
  canPrint,
  CARD_STEPS,
  cardStrengths,
  changedRows,
  headerLine,
  headerParts,
  hitRate,
  kindRates,
  nextStep,
  PRINT_MAX_ROWS,
  printDate,
  printStep,
  rankProgress,
  rateText,
  rowCount,
  rowTints,
  statsModel,
  tintFor,
  WAVE_STEP,
  waveStrengths,
  type StatsModel,
} from './cardStats';

const DAY = 20000;

function emptyMemory(): Memory {
  const zeros = (): number[] => new Array<number>(ITEM_COUNT).fill(0);
  return { strength: zeros(), due: zeros(), seen: zeros(), wrong: zeros() };
}

function elevId(range: number): number {
  return itemByKey(`elev:${range}`)!.id;
}

function allText(m: StatsModel): string {
  return [
    m.xpText,
    m.rankNote,
    ...m.numbers.flat(),
    ...m.kinds.map((k) => k.text),
    ...m.match.flat(),
  ].join(' | ');
}

describe('the header line', () => {
  const imperial: Rifle = {
    ...DEFAULT_RIFLE,
    mv: 2710,
    bc: 0.315,
    drag: 'G7',
    zero: 100,
    temp: 59,
    airBy: 'pressure',
    pressure: 29.92,
  };

  it('reads like the design example for an imperial rifle', () => {
    expect(headerLine(imperial)).toBe('2710 FPS · G7 .315 · ZERO 100 · 59°F 29.92');
  });

  it('uses metric units and a whole pressure for a metric rifle', () => {
    const metric = convertRifle(imperial, 'metric');
    expect(headerLine(metric)).toBe(
      `${metric.mv} M/S · G7 .315 · ZERO ${metric.zero} · ${metric.temp}°C ${Math.round(metric.pressure)}`,
    );
    expect(headerLine(metric)).toMatch(/^\d+ M\/S · G7 \.315 · ZERO \d+ · \d+°C \d+$/);
  });

  it('shows the altitude with its unit when the air is set by altitude', () => {
    expect(headerParts({ ...imperial, airBy: 'altitude', altitude: 5000 })[3]).toBe('59°F 5000 FT');
    const metric = { ...convertRifle(imperial, 'metric'), airBy: 'altitude' as const };
    metric.altitude = 1500;
    expect(headerParts(metric)[3]).toBe(`${metric.temp}°C 1500 M`);
  });

  it('keeps a pressure at two places and a short BC as it is', () => {
    const parts = headerParts({ ...imperial, pressure: 30, bc: 0.5, drag: 'G1' });
    expect(parts[1]).toBe('G1 .5');
    expect(parts[3]).toBe('59°F 30.00');
  });
});

describe('STEP', () => {
  it('cycles 100, 50, 25 and round again', () => {
    expect(CARD_STEPS).toEqual([100, 50, 25]);
    expect([100, 50, 25].map(nextStep)).toEqual([50, 25, 100]);
  });

  it('counts the rows of each step', () => {
    expect([100, 50, 25].map(rowCount)).toEqual([10, 19, 37]);
  });
});

describe('tints', () => {
  it('come from the elevation item of each hundred', () => {
    const m = emptyMemory();
    m.strength[elevId(300)] = 2;
    m.strength[elevId(1000)] = 5;
    // Another kind at the same range must not leak in.
    m.strength[itemByKey('wind:400')!.id] = 4;
    const s = cardStrengths(m);
    expect(s).toHaveLength(CARD_RANGES.length);
    expect(s).toEqual([0, 0, 2, 0, 0, 0, 0, 0, 0, 5]);
  });

  it('clamps a strength that is out of range', () => {
    const m = emptyMemory();
    m.strength[elevId(100)] = 9;
    m.strength[elevId(200)] = -1;
    expect(cardStrengths(m).slice(0, 2)).toEqual([5, 0]);
  });

  it('tint only the rows at the hundreds', () => {
    const s = [1, 2, 3, 4, 5, 0, 0, 0, 0, 5];
    expect(tintFor(s, 200)).toBe(2);
    expect(tintFor(s, 250)).toBeNull();
    expect(tintFor(s, 1000)).toBe(5);
    expect(tintFor(s, 1100)).toBeNull();
    expect(rowTints([100, 125, 150, 175, 200, 600], s)).toEqual([1, null, null, null, 2, 0]);
  });

  it('are all gold for the all save and all paper for a fresh one', () => {
    expect(cardStrengths(debugSave('all', DAY).memory)).toEqual(CARD_RANGES.map(() => 5));
    expect(cardStrengths(debugSave('fresh', DAY).memory)).toEqual(CARD_RANGES.map(() => 0));
  });
});

describe('changed rows', () => {
  it('is empty on a first look', () => {
    expect(changedRows(null, [5, 5, 5])).toEqual([]);
  });

  it('lists only the rows that rose, top first', () => {
    expect(changedRows([1, 3, 2, 5, 0], [2, 3, 1, 5, 4])).toEqual([0, 4]);
  });

  it('is empty when nothing rose', () => {
    expect(changedRows([2, 2], [2, 1])).toEqual([]);
  });
});

describe('the wave', () => {
  const prev = [1, 3, 2, 4];
  const now = [2, 3, 5, 5];
  const changed = changedRows(prev, now);

  it('shows the old tints before it starts', () => {
    expect(waveStrengths([], prev, now, changed, -1)).toEqual([1, 3, 2, 4]);
  });

  it('flips one changed row every step, top to bottom', () => {
    expect(waveStrengths([], prev, now, changed, 0)).toEqual([2, 3, 2, 4]);
    expect(waveStrengths([], prev, now, changed, WAVE_STEP)).toEqual([2, 3, 5, 4]);
    expect(waveStrengths([], prev, now, changed, WAVE_STEP * 2)).toEqual(now);
    expect(waveStrengths([], prev, now, changed, 10)).toEqual(now);
  });

  it('never shows a row that fell at its old, higher tint', () => {
    expect(waveStrengths([], [5, 1], [2, 3], changedRows([5, 1], [2, 3]), -1)).toEqual([2, 1]);
  });

  it('shows the present with nothing to compare against, reusing the array it is given', () => {
    const out = [9, 9, 9, 9];
    expect(waveStrengths(out, null, now, [], -1)).toBe(out);
    expect(out).toEqual(now);
  });
});

describe('PRINT', () => {
  it('prints the screen step while the rows stay readable, else the hundreds', () => {
    expect(PRINT_MAX_ROWS).toBeLessThanOrEqual(37);
    expect(printStep(100)).toBe(100);
    expect(printStep(50)).toBe(50);
    expect(printStep(25)).toBe(100);
  });

  it('is offered only where a browser can print', () => {
    expect(canPrint(true, 'web')).toBe(true);
    expect(canPrint(false, 'web')).toBe(false);
    expect(canPrint(true, 'native')).toBe(false);
  });

  it('writes the date out', () => {
    expect(printDate(new Date(2026, 11, 5))).toBe('5 December 2026');
    expect(printDate(new Date(2027, 0, 31))).toBe('31 January 2027');
  });
});

describe('rank progress', () => {
  it('starts at the bottom', () => {
    const p = rankProgress(0);
    expect(p.name).toBe(RANKS[0]!.name);
    expect(p.next).toBe(RANKS[1]!.name);
    expect(p.frac).toBe(0);
  });

  it('measures the way to the next rank', () => {
    const a = RANKS[2]!;
    const b = RANKS[3]!;
    const p = rankProgress(a.xp + (b.xp - a.xp) / 4);
    expect(p.index).toBe(2);
    expect(p.frac).toBeCloseTo(0.25);
    expect(p.span - p.into).toBe(((b.xp - a.xp) * 3) / 4);
  });

  it('is full at the top rank', () => {
    const p = rankProgress(RANKS[RANKS.length - 1]!.xp + 123);
    expect(p.next).toBeNull();
    expect(p.frac).toBe(1);
  });
});

describe('hit rates', () => {
  it('is a dash, not NaN, with nothing seen', () => {
    expect(hitRate(0, 0)).toBeNull();
    expect(rateText(hitRate(0, 0))).toBe('-');
    expect(rateText(NaN)).toBe('-');
  });

  it('is the share that were right', () => {
    expect(hitRate(10, 2)).toBeCloseTo(0.8);
    expect(rateText(hitRate(10, 2))).toBe('80%');
    expect(rateText(hitRate(3, 0))).toBe('100%');
  });

  it('stays inside 0..1 on bad counts', () => {
    expect(hitRate(2, 5)).toBe(0);
    expect(hitRate(2, -5)).toBe(1);
  });

  it('adds up each kind on its own', () => {
    const m = emptyMemory();
    const [e0, e1] = itemsOf('elev') as [number, number];
    m.seen[e0] = 6;
    m.wrong[e0] = 1;
    m.seen[e1] = 4;
    m.wrong[e1] = 4;
    const clock = itemsOf('clock')[0]!;
    m.seen[clock] = 3;
    const rates = kindRates(m);
    expect(rates.map((k) => k.label)).toEqual([
      'DOPE',
      'WIND',
      'READING',
      'MILLING',
      'CLOCK',
      'CALLS',
    ]);
    expect(rates.map((k) => k.text)).toEqual(['50%', '-', '-', '-', '100%', '-']);
    expect(rates[0]!.seen).toBe(10);
    expect(rates[1]!.rate).toBeNull();
  });
});

describe('stats rows', () => {
  const value = (rows: StatsModel['numbers'], name: string): string =>
    rows.find((r) => r[0] === name)![1];

  it('fresh: zeros and dashes, no NaN', () => {
    const m = statsModel(debugSave('fresh', DAY), DAY);
    expect(m.rank.name).toBe('TOURIST');
    expect(m.xpText).toBe('0 XP');
    expect(m.rankNote).toBe('500 XP TO PLINKER');
    expect(m.numbers).toEqual([
      ['STREAK', '0 DAYS'],
      ['BEST STREAK', '0 DAYS'],
      ['COLD BORE RUN', '0 DAYS'],
      ['BEST COLD BORE', '0 DAYS'],
      ['STRINGS', '0'],
      ['SHOTS', '0'],
      ['HIT RATE', '-'],
    ]);
    expect(m.kinds.map((k) => k.text)).toEqual(['-', '-', '-', '-', '-', '-']);
    expect(m.match).toEqual([
      ['STAGES', '0'],
      ['BEST STAGE', '-'],
      ['LONGEST RUN', '0'],
    ]);
    expect(allText(m)).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('is the same for a default save', () => {
    expect(statsModel(createDefaultSave(), DAY)).toEqual(statsModel(debugSave('fresh', DAY), DAY));
  });

  it('mid: a marksman with a streak that is still alive', () => {
    const save = debugSave('mid', DAY);
    const m = statsModel(save, DAY);
    expect(m.rank.name).toBe('MARKSMAN');
    expect(m.xpText).toBe('2,600 XP');
    expect(m.rankNote).toBe('2,400 XP TO SHARPSHOOTER');
    expect(value(m.numbers, 'STREAK')).toBe('5 DAYS');
    expect(value(m.numbers, 'BEST STREAK')).toBe('9 DAYS');
    expect(value(m.numbers, 'COLD BORE RUN')).toBe('3 DAYS');
    expect(value(m.numbers, 'BEST COLD BORE')).toBe('4 DAYS');
    expect(value(m.numbers, 'STRINGS')).toBe('19');
    expect(value(m.numbers, 'SHOTS')).toBe('412');
    expect(value(m.numbers, 'HIT RATE')).toBe(`${Math.round((331 / 412) * 100)}%`);
    // Units 1 to 4 are passed: their kinds have a rate, and nothing is NaN.
    expect(m.kinds.find((k) => k.kind === 'elev')!.rate).not.toBeNull();
    expect(value(m.match, 'BEST STAGE')).toBe('-');
    expect(allText(m)).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('mid: the streak and the cold-bore run lapse after a missed day', () => {
    const m = statsModel(debugSave('mid', DAY), DAY + 3);
    expect(value(m.numbers, 'STREAK')).toBe('0 DAYS');
    expect(value(m.numbers, 'BEST STREAK')).toBe('9 DAYS');
    expect(value(m.numbers, 'COLD BORE RUN')).toBe('0 DAYS');
  });

  it('all: the top rank, every kind seen, the Match shot clean', () => {
    const m = statsModel(debugSave('all', DAY), DAY);
    expect(m.rank.name).toBe('WIND WIZARD');
    expect(m.xpText).toBe('23,000 XP');
    expect(m.rankNote).toBe('TOP RANK');
    expect(m.rank.frac).toBe(1);
    expect(value(m.numbers, 'STREAK')).toBe('12 DAYS');
    expect(value(m.numbers, 'COLD BORE RUN')).toBe('7 DAYS');
    expect(value(m.numbers, 'BEST COLD BORE')).toBe('9 DAYS');
    expect(value(m.numbers, 'SHOTS')).toBe('2,140');
    expect(value(m.numbers, 'HIT RATE')).toBe('92%');
    for (const k of m.kinds) {
      expect(k.rate).not.toBeNull();
      expect(k.rate!).toBeGreaterThan(0.8);
      expect(k.text).toMatch(/^\d+%$/);
    }
    expect(m.match).toEqual([
      ['STAGES', '31'],
      ['BEST STAGE', `${STAGE.shots} OF ${STAGE.shots}`],
      ['LONGEST RUN', '19'],
    ]);
  });

  it('says 1 DAY, not 1 DAYS', () => {
    const save = debugSave('mid', DAY);
    save.streak = { current: 1, best: 1, lastDay: DAY };
    expect(statsModel(save, DAY).numbers[0]).toEqual(['STREAK', '1 DAY']);
  });
});
