import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { HUNT_LESSON_IDS, HUNT_UNIT, STAGE } from '../content/course';
import {
  STANDARD_TARGET_SIZE,
  TARGET_SIZE_MAX,
  TARGET_SIZE_MIN,
  TARGET_SIZES,
} from '../content/grading';
import { COURSE_ITEM_COUNT, ITEM_COUNT, ITEMS, itemByKey, itemsOf } from '../content/items';
import { DEFAULT_RIFLE, FIELD_LIMITS, MAX_PROFILES } from '../content/loads';
import { SRS } from '../content/srs';
import { debugSave } from '../ui/debugSaves';
import {
  COURSE_LESSON_IDS,
  createDefaultSave,
  DEFAULT_SETTINGS,
  normalize,
  normalizeMemory,
  parseSave,
  PER_RIFLE_ITEMS,
  SAVE_VERSION,
  SaveFormatError,
  serializeSave,
  TEST_UNITS,
  INPUT_STYLES,
  nextInputStyle,
} from './schema';

const DAY = 20500;
const id = (key: string): number => (itemByKey(key) as { id: number }).id;
const roundTrip = (s: unknown): unknown => normalize(JSON.parse(JSON.stringify(s)));

describe('defaults', () => {
  it('is a new player with the default rifle, not onboarded', () => {
    const s = createDefaultSave();
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.settings).toEqual(DEFAULT_SETTINGS);
    expect(s.profiles).toEqual([DEFAULT_RIFLE, null, null]);
    expect(s.active).toBe(0);
    expect(s.onboarded).toBe(false);
    expect(s.memory.strength).toHaveLength(ITEM_COUNT);
    expect(s.memory.strength.every((v) => v === 0)).toBe(true);
    expect(s.shelves).toHaveLength(MAX_PROFILES);
    expect(s.progress).toEqual({ lessons: [], best: {}, patches: [], xp: 0 });
    expect(s.streak).toEqual({ current: 0, best: 0, lastDay: 0 });
    expect(s.coldBore).toEqual({ lastDay: 0, hit: false, run: 0, best: 0 });
    expect(s.match).toEqual({ stages: 0, bestStage: 0, bestStreak: 0 });
    expect(s.stats).toEqual({ shots: 0, hits: 0, strings: 0 });
  });

  it('hands out independent objects', () => {
    const a = createDefaultSave();
    a.settings.musicVolume = 0;
    a.memory.strength[0] = 5;
    (a.profiles[0] as { mv: number }).mv = 1;
    (a.profiles[0] as { scope: { unit: string } }).scope.unit = 'moa';
    const b = createDefaultSave();
    expect(b.settings.musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
    expect(b.memory.strength[0]).toBe(0);
    expect(b.profiles[0]).toEqual(DEFAULT_RIFLE);
    expect(DEFAULT_RIFLE.scope.unit).toBe('mil');
  });

  it('there are per-rifle items and shared items', () => {
    expect(PER_RIFLE_ITEMS.length).toBe(ITEMS.filter((i) => i.perRifle).length);
    expect(PER_RIFLE_ITEMS.length).toBeGreaterThan(0);
    expect(PER_RIFLE_ITEMS.length).toBeLessThan(ITEM_COUNT);
    expect(TEST_UNITS).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, HUNT_UNIT]);
  });
});

describe('normalize', () => {
  it('a save written by this code loads back identical', () => {
    for (const which of ['fresh', 'mid', 'all'] as const) {
      const s = debugSave(which, DAY);
      expect(parseSave(serializeSave(s)), which).toEqual(s);
      expect(roundTrip(roundTrip(s)), which).toEqual(s);
    }
  });

  it('turns anything that is not an object into defaults', () => {
    for (const v of [null, 5, 'x', [], undefined])
      expect(normalize(v)).toEqual(createDefaultSave());
  });

  it('loads a scaffold save as a new player who keeps their settings', () => {
    const s = normalize({
      version: 1,
      settings: { musicVolume: 0.2, haptics: false },
      progress: { highScore: 120 },
      stats: { runs: 4 },
    });
    expect(s.settings.musicVolume).toBe(0.2);
    expect(s.settings.haptics).toBe(false);
    expect(s.progress).not.toHaveProperty('highScore');
    expect({ ...s, settings: DEFAULT_SETTINGS }).toEqual(createDefaultSave());
  });

  it('repairs settings field by field and keeps the good ones', () => {
    const s = normalize({
      settings: { musicVolume: 7, sfxVolume: 'loud', haptics: 'yes', stickRadiusScale: 99 },
    }).settings;
    expect(s.musicVolume).toBe(1);
    expect(s.sfxVolume).toBe(DEFAULT_SETTINGS.sfxVolume);
    expect(s.haptics).toBe(DEFAULT_SETTINGS.haptics);
    expect(s).not.toHaveProperty('stickRadiusScale');
  });

  it('keeps the input style, and puts anything else (and saves from before it) on the pad', () => {
    expect(DEFAULT_SETTINGS.input).toBe('pad');
    expect(normalize({ settings: { input: 'turrets' } }).settings.input).toBe('turrets');
    expect(normalize({ settings: { input: 'pad' } }).settings.input).toBe('pad');
    // An older save has no such field.
    expect(normalize({ settings: { musicVolume: 0.2, haptics: false } }).settings.input).toBe(
      'pad',
    );
    for (const bad of ['dial', 'TURRETS', 1, true, null, ['turrets'], {}]) {
      expect(normalize({ settings: { input: bad } }).settings.input, String(bad)).toBe('pad');
    }
    // It survives a round trip with the rest.
    const s = normalize({ settings: { input: 'turrets', sfxVolume: 0.4 } });
    expect(normalize(JSON.parse(JSON.stringify(s))).settings).toEqual(s.settings);
  });

  it('BOTH is a third input style: kept on load, and the row steps round all three', () => {
    expect(INPUT_STYLES).toEqual(['pad', 'turrets', 'both']);
    expect(normalize({ settings: { input: 'both' } }).settings.input).toBe('both');
    const s = normalize({ settings: { input: 'both', haptics: false } });
    expect(normalize(JSON.parse(JSON.stringify(s))).settings).toEqual(s.settings);
    for (const bad of ['BOTH', 'pad+turrets', 2]) {
      expect(normalize({ settings: { input: bad } }).settings.input, String(bad)).toBe('pad');
    }
    expect(nextInputStyle('pad')).toBe('turrets');
    expect(nextInputStyle('turrets')).toBe('both');
    expect(nextInputStyle('both')).toBe('pad');
    expect(nextInputStyle('pad', -1)).toBe('both');
    expect(nextInputStyle('both', -1)).toBe('turrets');
    expect(nextInputStyle('turrets', -1)).toBe('pad');
  });

  it('keeps the target size, and gives anything else (and saves from before it) the standard bar', () => {
    const size = (settings: unknown): number => normalize({ settings }).settings.targetSize;
    expect(DEFAULT_SETTINGS.targetSize).toBe(STANDARD_TARGET_SIZE);
    for (const mils of [0.2, 0.4, 0.6, 1, TARGET_SIZE_MIN])
      expect(size({ targetSize: mils })).toBe(mils);
    // An older save has no such field.
    expect(size({ input: 'turrets' })).toBe(STANDARD_TARGET_SIZE);
    expect(size({ targetSize: 9 })).toBe(TARGET_SIZE_MAX);
    expect(size({ targetSize: -3 })).toBe(TARGET_SIZE_MIN);
    for (const bad of ['0.6', true, null, NaN, Infinity, [1], {}]) {
      expect(size({ targetSize: bad }), String(bad)).toBe(STANDARD_TARGET_SIZE);
    }
    // For a day it was saved as `target`, a place in the list: that place's size is kept.
    TARGET_SIZES.mil.forEach((mils, i) => expect(size({ target: i })).toBe(mils));
    expect(size({ target: 7 })).toBe(STANDARD_TARGET_SIZE);
    expect(size({ target: 1.5 })).toBe(STANDARD_TARGET_SIZE);
    expect(size({ target: 2, targetSize: 0.4 })).toBe(0.4);
    expect(normalize({ settings: { target: 2 } }).settings).not.toHaveProperty('target');
    const s = normalize({ settings: { targetSize: 0.6, input: 'turrets' } });
    expect(normalize(JSON.parse(JSON.stringify(s))).settings).toEqual(s.settings);
  });

  it('pads, cuts and clamps memory', () => {
    const m = normalizeMemory({
      strength: [9, -1, 2.7, 'x', null],
      due: [DAY, NaN, Infinity],
      seen: new Array(ITEM_COUNT + 20).fill(3),
      wrong: 'none',
    });
    for (const a of [m.strength, m.due, m.seen, m.wrong]) expect(a).toHaveLength(ITEM_COUNT);
    expect(m.strength.slice(0, 6)).toEqual([SRS.maxStrength, 0, 2, 0, 0, 0]);
    expect(m.due.slice(0, 3)).toEqual([DAY, 0, 0]);
    expect(m.seen.every((v) => v === 3)).toBe(true);
    expect(m.wrong.every((v) => v === 0)).toBe(true);
    expect(normalize({ memory: 7 }).memory).toEqual(normalizeMemory(null));
  });

  it('repairs profiles: garbage slots empty, fields clamped, extra slots cut', () => {
    const s = normalize({
      profiles: [
        'rifle',
        { name: '  MINE  ', system: 'metric', mv: 99999, bc: 'high', sightHeight: 5.26, zero: -4 },
        { mv: 2800.6, bc: 0.31249, drag: 'G9', airBy: 'feel', humidity: 150, temp: NaN },
        { mv: 3000 },
      ],
      active: 0,
      onboarded: true,
    });
    expect(s.profiles).toHaveLength(MAX_PROFILES);
    expect(s.profiles[0]).toBeNull();
    const metric = s.profiles[1] as NonNullable<(typeof s.profiles)[number]>;
    expect(metric.name).toBe('MINE');
    expect(metric.system).toBe('metric');
    expect(metric.mv).toBe(FIELD_LIMITS.metric.mv[1]);
    expect(metric.sightHeight).toBe(5.3);
    expect(metric.zero).toBe(FIELD_LIMITS.metric.zero[0]);
    expect(metric.bc).toBe(DEFAULT_RIFLE.bc);
    const imp = s.profiles[2] as NonNullable<(typeof s.profiles)[number]>;
    expect(imp.name).toBe('RIFLE 3');
    expect(imp.mv).toBe(2801);
    expect(imp.bc).toBe(0.312);
    expect(imp.drag).toBe(DEFAULT_RIFLE.drag);
    expect(imp.airBy).toBe('pressure');
    expect(imp.humidity).toBe(100);
    expect(imp.temp).toBe(DEFAULT_RIFLE.temp);
    expect(imp.scope).toEqual(DEFAULT_RIFLE.scope);
    // The active index pointed at an empty slot.
    expect(s.active).toBe(1);
    expect(s.onboarded).toBe(true);
  });

  it('repairs a scope whose pattern does not match its unit', () => {
    const scope = (v: unknown): unknown =>
      normalize({ profiles: [{ scope: v }] }).profiles[0]?.scope;
    expect(scope({ unit: 'moa', plane: 'sfp', pattern: 'miltree' })).toEqual({
      unit: 'moa',
      plane: 'sfp',
      pattern: 'moahash',
    });
    expect(scope({ unit: 'mil', pattern: 'moatree' })).toEqual({
      unit: 'mil',
      plane: 'ffp',
      pattern: 'mildot',
    });
    expect(scope({ unit: 'moa', plane: 'ffp', pattern: 'moatree' })).toEqual({
      unit: 'moa',
      plane: 'ffp',
      pattern: 'moatree',
    });
    expect(scope('glass')).toEqual(DEFAULT_RIFLE.scope);
  });

  it('a save with no profiles gets the default rifle and is not onboarded', () => {
    const s = normalize({ profiles: [null, 3, []], active: 2, onboarded: true });
    expect(s.profiles).toEqual([DEFAULT_RIFLE, null, null]);
    expect(s.active).toBe(0);
    expect(s.onboarded).toBe(false);
  });

  it('shelves keep only per-rifle items, and only for inactive profiles', () => {
    const full = { strength: new Array(ITEM_COUNT).fill(3), seen: new Array(ITEM_COUNT).fill(2) };
    const s = normalize({
      profiles: [DEFAULT_RIFLE, DEFAULT_RIFLE, null],
      active: 0,
      shelves: [full, full, full],
    });
    expect(s.shelves[0]).toEqual(normalizeMemory(null));
    expect(s.shelves[2]).toEqual(normalizeMemory(null));
    const shelf = s.shelves[1] as (typeof s.shelves)[number];
    expect(shelf.strength[id('elev:600')]).toBe(3);
    expect(shelf.strength[id('call:0:0:full')]).toBe(3);
    expect(shelf.strength[id('clock:3')]).toBe(0);
    expect(shelf.seen[id('read:h:0')]).toBe(0);
    expect(normalize({ shelves: 'x' }).shelves).toHaveLength(MAX_PROFILES);
  });

  it('repairs progress: unknown ids and repeats dropped, course order, numbers floored', () => {
    const p = normalize({
      progress: {
        lessons: ['u2-open', 'nope', 'u1-open', 'u1-open', 'coldbore', 5],
        best: { 'u1-open': 99, 'u2-open': 7.9, nope: 4, coldbore: 9, match: 40, 'u1-peek': -2 },
        patches: [3, 3, 12, '1', 0],
        xp: 12.7,
      },
    }).progress;
    expect(p.lessons).toEqual(['u1-open', 'u2-open', 'u3-test']);
    expect(p.best).toEqual({ 'u1-open': 12, 'u2-open': 7, match: 40, coldbore: 9 });
    expect(p.patches).toEqual([3]);
    expect(p.xp).toBe(12);
  });

  it("keeps the Hunt beside the course: its strings after the course's, its patch tied to its Qualification", () => {
    const a = normalize({ progress: { lessons: ['hunt-peek', 'u1-open', 'hunt-open'] } }).progress;
    expect(a.lessons).toEqual(['u1-open', 'hunt-open', 'hunt-peek']);
    expect(a.patches).toEqual([]);
    const b = normalize({ progress: { lessons: ['hunt-test'], best: { 'hunt-test': 99 } } });
    expect(b.progress.patches).toEqual([HUNT_UNIT]);
    expect(b.progress.best).toEqual({ 'hunt-test': 15 });
    const c = normalize({ progress: { patches: [HUNT_UNIT] } }).progress;
    expect(c.lessons).toEqual(['hunt-test']);
    // The Hunt's patch is not the Match's, and says nothing about the ten units.
    expect(b.match.bestStage).toBe(0);
    expect(c.patches).toEqual([HUNT_UNIT]);
  });

  it('a finished Qualification and its patch always agree', () => {
    const p = normalize({ progress: { lessons: ['u1-test'], patches: [2] } }).progress;
    expect(p.lessons).toEqual(['u1-test', 'u2-test']);
    expect(p.patches).toEqual([1, 2]);
  });

  it("a clean Match stage and unit 10's patch always agree", () => {
    const a = normalize({ match: { bestStage: 99 } });
    expect(a.match.bestStage).toBe(STAGE.shots);
    expect(a.progress.patches).toEqual([10]);
    const b = normalize({ progress: { patches: [10] }, match: { bestStage: 3 } });
    expect(b.match.bestStage).toBe(STAGE.shots);
    expect(normalize({ match: { bestStage: 7 } }).progress.patches).toEqual([]);
  });

  it('repairs streak, cold bore, match and totals', () => {
    const s = normalize({
      streak: { current: 4, best: 2, lastDay: DAY + 0.5 },
      coldBore: { lastDay: DAY, hit: true, run: 0, best: 0 },
      match: { stages: -1, bestStreak: 12.5 },
      stats: { shots: 10, hits: 30, strings: 'x' },
    });
    expect(s.streak).toEqual({ current: 4, best: 4, lastDay: DAY });
    expect(s.coldBore).toEqual({ lastDay: DAY, hit: true, run: 1, best: 1 });
    expect(s.match).toEqual({ stages: 0, bestStage: 0, bestStreak: 12 });
    expect(s.stats).toEqual({ shots: 10, hits: 10, strings: 0 });
    expect(normalize({ coldBore: { lastDay: DAY, hit: false, run: 6, best: 8 } }).coldBore).toEqual(
      { lastDay: DAY, hit: false, run: 0, best: 8 },
    );
    expect(normalize({ coldBore: { hit: true, run: 3 } }).coldBore.run).toBe(0);
  });

  it('drops unknown fields', () => {
    expect(normalize({ junk: 1, progress: { junk: 2 } })).toEqual(createDefaultSave());
  });
});

describe('parseSave', () => {
  it('throws SaveFormatError on invalid JSON or a non-object', () => {
    expect(() => parseSave('{nope')).toThrow(SaveFormatError);
    expect(() => parseSave('[1]')).toThrow(SaveFormatError);
    expect(() => parseSave('null')).toThrow(SaveFormatError);
  });

  it('keeps what it understands from a newer version, with a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = parseSave(JSON.stringify({ version: SAVE_VERSION + 1, progress: { xp: 40 } }));
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.progress.xp).toBe(40);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe('a save from before the Hunt', () => {
  // Written by the code on `main` before the Hunt: `debugSave('mid' | 'all', 500)`, serialized.
  const old = JSON.parse(readFileSync('tests/fixtures/save-pre-hunt.json', 'utf8')) as Record<
    'mid' | 'all',
    { memory: Record<string, number[]>; shelves: Record<string, number[]>[] }
  >;

  it('had 84 items, and loads with nothing moved: memory padded, the rest as it was', () => {
    expect(COURSE_ITEM_COUNT).toBe(84);
    for (const which of ['mid', 'all'] as const) {
      const raw = old[which];
      expect(raw.memory.strength).toHaveLength(COURSE_ITEM_COUNT);
      const s = parseSave(JSON.stringify(raw));
      expect(s.version).toBe(SAVE_VERSION);
      for (const key of ['strength', 'due', 'seen', 'wrong'] as const) {
        expect(s.memory[key], `${which} ${key}`).toHaveLength(ITEM_COUNT);
        expect(s.memory[key].slice(0, COURSE_ITEM_COUNT)).toEqual(raw.memory[key]);
        expect(s.memory[key].slice(COURSE_ITEM_COUNT).every((v) => v === 0)).toBe(true);
        s.shelves.forEach((shelf, i) => {
          expect(shelf[key]).toHaveLength(ITEM_COUNT);
          expect(shelf[key].slice(0, COURSE_ITEM_COUNT)).toEqual(raw.shelves[i]![key]);
        });
      }
      // Everything but the item arrays is what was written, key for key.
      expect({ ...s, memory: null, shelves: null }, which).toEqual({
        ...raw,
        memory: null,
        shelves: null,
      });
      for (const i of itemsOf('hunt')) expect(s.memory.seen[i]).toBe(0);
    }
  });

  it('knows nothing of the Hunt: no hunt string finished, no patch', () => {
    const s = parseSave(JSON.stringify(old.all));
    expect(s.progress.lessons.filter((l) => HUNT_LESSON_IDS.includes(l))).toEqual([]);
    expect(s.progress.patches).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

describe('debug saves', () => {
  it('fresh is a new player', () => {
    expect(debugSave('fresh', DAY)).toEqual(createDefaultSave());
  });

  it('mid: onboarded, units 1 to 4 passed, a spread of strengths, a 5-day streak', () => {
    const s = debugSave('mid', DAY);
    expect(s.onboarded).toBe(true);
    expect(s.progress.patches).toEqual([1, 2, 3, 4]);
    expect(s.progress.lessons).toContain('u4-test');
    expect(s.progress.lessons).toContain('u5-open');
    expect(s.progress.lessons).not.toContain('u5-peek');
    expect(new Set(s.memory.strength).size).toBeGreaterThanOrEqual(5);
    expect(s.streak.current).toBe(5);
    expect(s.streak.lastDay).toBe(DAY - 1);
    // Something is due, so Cold Bore has a pool.
    expect(s.memory.strength.some((v, i) => v > 0 && (s.memory.due[i] as number) <= DAY)).toBe(
      true,
    );
    // Units past 5 are untouched.
    expect(s.memory.seen[id('clock:3')]).toBe(0);
    expect(s.memory.seen[id('wind:300')]).toBe(0);
    expect(s.profiles.filter((p) => p !== null)).toHaveLength(2);
    expect(s.shelves[1]?.seen[id('elev:300')]).toBeGreaterThan(0);
  });

  it('all: everything passed, every item at 5', () => {
    const s = debugSave('all', DAY);
    expect(s.onboarded).toBe(true);
    expect(s.progress.lessons).toEqual([...COURSE_LESSON_IDS, ...HUNT_LESSON_IDS]);
    expect(s.progress.patches).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, HUNT_UNIT]);
    expect(s.memory.strength.every((v) => v === SRS.maxStrength)).toBe(true);
    expect(s.memory.due.every((v) => v > DAY)).toBe(true);
    expect(s.profiles.every((p) => p !== null)).toBe(true);
    expect(s.profiles[2]?.system).toBe('metric');
    expect(s.stats.hits).toBeLessThanOrEqual(s.stats.shots);
  });
});
