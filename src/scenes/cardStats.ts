// The pure models behind the Dope Card and Stats screens: what the screens show, worked
// out from a rifle, a memory and a save. No drawing, no store, no clock.
import { STAGE } from '../content/course';
import { CARD_RANGES, itemByKey, ITEMS, type ItemKind } from '../content/items';
import { SRS } from '../content/srs';
import { RANKS, rankIndex, type Rank } from '../content/xp';
import { currentColdBoreRun, currentStreak, type SaveData } from '../meta';
import type { Memory, Rifle } from '../sim/types';

// ---------------------------------------------------------------------------
// The card.

/** What STEP cycles through, in the rifle's range unit. */
export const CARD_STEPS: readonly number[] = [100, 50, 25];
export const CARD_FROM = 100;
export const CARD_TO = 1000;

export function nextStep(step: number): number {
  const i = CARD_STEPS.indexOf(step);
  return CARD_STEPS[(i + 1) % CARD_STEPS.length] as number;
}

export const HEADER_SEP = ' · ';

/** ".315" the way a bullet box prints it; a BC of 1 or more keeps its whole part. */
function bcText(bc: number): string {
  return String(bc).replace(/^0\./, '.');
}

/** The rifle's inputs as the header shows them: speed, drag and BC, zero, air. */
export function headerParts(rifle: Readonly<Rifle>): string[] {
  const imperial = rifle.system === 'imperial';
  const air =
    rifle.airBy === 'pressure'
      ? imperial
        ? rifle.pressure.toFixed(2)
        : String(Math.round(rifle.pressure))
      : `${Math.round(rifle.altitude)} ${imperial ? 'FT' : 'M'}`;
  return [
    `${Math.round(rifle.mv)} ${imperial ? 'FPS' : 'M/S'}`,
    `${rifle.drag} ${bcText(rifle.bc)}`,
    `ZERO ${rifle.zero}`,
    `${Math.round(rifle.temp)}°${imperial ? 'F' : 'C'} ${air}`,
  ];
}

/** "2710 FPS · G7 .315 · ZERO 100 · 59°F 29.92" */
export function headerLine(rifle: Readonly<Rifle>): string {
  return headerParts(rifle).join(HEADER_SEP);
}

const ELEV_ITEMS: readonly number[] = CARD_RANGES.map((range) => {
  const it = itemByKey(`elev:${range}`);
  if (!it) throw new Error(`no elevation item for ${range}`);
  return it.id;
});

function clampStrength(s: number | undefined): number {
  return Math.max(0, Math.min(SRS.maxStrength, Math.floor(s ?? 0)));
}

/** Strength (0..5) of each card range's elevation item, in `CARD_RANGES` order. */
export function cardStrengths(memory: Readonly<Memory>): number[] {
  return ELEV_ITEMS.map((id) => clampStrength(memory.strength[id]));
}

/** The tint for the row at `range`: its strength at one of the card's hundreds, else null. */
export function tintFor(strengths: readonly number[], range: number): number | null {
  const i = CARD_RANGES.indexOf(range);
  return i < 0 ? null : (strengths[i] ?? 0);
}

/** One entry per row: the strength that tints it, or null for a row between the hundreds. */
export function rowTints(
  ranges: readonly number[],
  strengths: readonly number[],
): (number | null)[] {
  return ranges.map((range) => tintFor(strengths, range));
}

/**
 * Indexes into `CARD_RANGES` whose strength has gone up since `prev`, top of the card
 * first. Nothing has changed on a first look (`prev` null).
 */
export function changedRows(prev: readonly number[] | null, now: readonly number[]): number[] {
  const out: number[] = [];
  if (!prev) return out;
  for (let i = 0; i < now.length; i++) if ((now[i] ?? 0) > (prev[i] ?? 0)) out.push(i);
  return out;
}

/** Seconds between one row's flip and the next. */
export const WAVE_STEP = 0.06;

/**
 * The strengths on show `t` seconds into the wave: the first `floor(t / WAVE_STEP) + 1`
 * changed rows have flipped to `now`, the rest still show `prev`. Writes into `out`.
 */
export function waveStrengths(
  out: number[],
  prev: readonly number[] | null,
  now: readonly number[],
  changed: readonly number[],
  t: number,
): number[] {
  for (let i = 0; i < now.length; i++) out[i] = now[i] ?? 0;
  if (!prev) return out;
  const flipped = t < 0 ? 0 : Math.floor(t / WAVE_STEP + 1e-9) + 1;
  for (let k = flipped; k < changed.length; k++) {
    const i = changed[k] as number;
    out[i] = prev[i] ?? 0;
  }
  return out;
}

/** The printed card keeps its rows readable: more than this and it prints the hundreds. */
export const PRINT_MAX_ROWS = 19;

export function rowCount(step: number): number {
  return Math.floor((CARD_TO - CARD_FROM) / step + 1e-9) + 1;
}

/** The step the printed card uses when the screen is at `step`. */
export function printStep(step: number): number {
  return rowCount(step) <= PRINT_MAX_ROWS ? step : 100;
}

/** PRINT needs a browser's print dialog; the native shell's web view has none worth opening. */
export function canPrint(hasPrint: boolean, kind: 'web' | 'native'): boolean {
  return hasPrint && kind !== 'native';
}

const MONTHS: readonly string[] = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "5 December 2026", from the date's local fields. */
export function printDate(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

// ---------------------------------------------------------------------------
// Stats.

export interface RankProgress {
  /** Index into `RANKS`. */
  index: number;
  name: string;
  /** The next rank's name; null at the top. */
  next: string | null;
  /** XP earned since this rank began. */
  into: number;
  /** XP from this rank to the next; 0 at the top. */
  span: number;
  /** 0..1 of the way to the next rank; 1 at the top. */
  frac: number;
}

export function rankProgress(xp: number): RankProgress {
  const index = rankIndex(xp);
  const rank = RANKS[index] as Rank;
  const next = RANKS[index + 1];
  const into = Math.max(0, xp - rank.xp);
  if (!next) return { index, name: rank.name, next: null, into, span: 0, frac: 1 };
  const span = next.xp - rank.xp;
  return { index, name: rank.name, next: next.name, into, span, frac: Math.min(1, into / span) };
}

/** Share of `seen` that were right, 0..1; null when nothing has been seen. */
export function hitRate(seen: number, wrong: number): number | null {
  if (!(seen > 0)) return null;
  return Math.min(1, Math.max(0, (seen - Math.max(0, wrong)) / seen));
}

/** "81%", or a dash for no rate at all. */
export function rateText(rate: number | null): string {
  return rate === null || !Number.isFinite(rate) ? '-' : `${Math.round(rate * 100)}%`;
}

/** 12345 → "12,345". */
function count(n: number): string {
  return Math.max(0, Math.floor(n) || 0).toLocaleString('en-US');
}

/** The six kinds in the order the course teaches them, under the names the player knows. */
export const KIND_LABELS: readonly (readonly [ItemKind, string])[] = [
  ['elev', 'DOPE'],
  ['wind', 'WIND'],
  ['read', 'READING'],
  ['mill', 'MILLING'],
  ['clock', 'CLOCK'],
  ['call', 'CALLS'],
];

export interface KindRate {
  kind: ItemKind;
  label: string;
  seen: number;
  /** 0..1, or null when no item of the kind has been seen. */
  rate: number | null;
  text: string;
}

/** Hit rate per item kind, from `seen` and `wrong` over the kind's items. */
export function kindRates(memory: Readonly<Memory>): KindRate[] {
  return KIND_LABELS.map(([kind, label]) => {
    let seen = 0;
    let wrong = 0;
    for (const it of ITEMS) {
      if (it.kind !== kind) continue;
      seen += Math.max(0, memory.seen[it.id] ?? 0);
      wrong += Math.max(0, memory.wrong[it.id] ?? 0);
    }
    const rate = hitRate(seen, wrong);
    return { kind, label, seen, rate, text: rateText(rate) };
  });
}

export type StatRow = readonly [label: string, value: string];

export interface StatsModel {
  rank: RankProgress;
  /** "2,600 XP" */
  xpText: string;
  /** "2,400 XP TO SHARPSHOOTER", or "TOP RANK". */
  rankNote: string;
  /** Streak, cold bore and totals. */
  numbers: StatRow[];
  kinds: KindRate[];
  match: StatRow[];
}

function days(n: number): string {
  return n === 1 ? '1 DAY' : `${count(n)} DAYS`;
}

/** Everything the Stats screen shows. `today` is the day number the screen is opened on. */
export function statsModel(save: Readonly<SaveData>, today: number): StatsModel {
  const rank = rankProgress(save.progress.xp);
  const s = save.stats;
  const m = save.match;
  return {
    rank,
    xpText: `${count(save.progress.xp)} XP`,
    rankNote:
      rank.next === null ? 'TOP RANK' : `${count(rank.span - rank.into)} XP TO ${rank.next}`,
    numbers: [
      ['STREAK', days(currentStreak(save, today))],
      ['BEST STREAK', days(save.streak.best)],
      ['COLD BORE RUN', days(currentColdBoreRun(save, today))],
      ['BEST COLD BORE', days(save.coldBore.best)],
      ['STRINGS', count(s.strings)],
      ['SHOTS', count(s.shots)],
      ['HIT RATE', rateText(hitRate(s.shots, s.shots - s.hits))],
    ],
    kinds: kindRates(save.memory),
    match: [
      ['STAGES', count(m.stages)],
      ['BEST STAGE', m.stages > 0 ? `${m.bestStage} OF ${STAGE.shots}` : '-'],
      ['LONGEST RUN', count(m.bestStreak)],
    ],
  };
}
