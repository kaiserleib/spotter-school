// The five reticle patterns (docs/design.md → "Reticles"). Angles here are in the
// pattern's own unit. `src/optics` turns a pattern into marks and draws them.
import type { AngleUnit, PatternId } from '../sim/types';

export interface PatternDef {
  id: PatternId;
  name: string;
  unit: AngleUnit;
  /** How far the marked part of each arm reaches from the centre. */
  reach: number;
  /** Spacing of the smallest marks along the arms. */
  minor: number;
  /** Every `mid` and `major` units a mark is longer. `mid` 0 = none. */
  mid: number;
  major: number;
  /** Full length of a minor, mid and major hash, across the arm. */
  hash: readonly [number, number, number];
  /** Marks are round dots this wide rather than hashes (mil-dot). 0 = hashes. */
  dot: number;
  /** Numbers beside the arms every this many units; 0 = none. */
  numberEvery: number;
  /** Below the centre: a row of wind dots at each of these drops; empty = no tree. */
  treeRows: readonly number[];
  /** Spacing of the dots in a row. Row n reaches `treeSpread × drop` to each side, at most `reach`. */
  treeStep: number;
  treeSpread: number;
}

export const PATTERNS: readonly PatternDef[] = [
  {
    id: 'mildot',
    name: 'MIL-DOT',
    unit: 'mil',
    reach: 5,
    minor: 1,
    mid: 0,
    major: 1,
    hash: [0, 0, 0],
    dot: 0.2,
    numberEvery: 0,
    treeRows: [],
    treeStep: 0,
    treeSpread: 0,
  },
  {
    id: 'milhash',
    name: 'MIL HASH',
    unit: 'mil',
    reach: 6,
    minor: 0.5,
    mid: 0,
    major: 1,
    hash: [0.2, 0.2, 0.4],
    dot: 0,
    numberEvery: 2,
    treeRows: [],
    treeStep: 0,
    treeSpread: 0,
  },
  {
    id: 'miltree',
    name: 'MIL TREE',
    unit: 'mil',
    reach: 6,
    minor: 0.2,
    mid: 1,
    major: 1,
    hash: [0.1, 0.25, 0.4],
    dot: 0,
    numberEvery: 2,
    treeRows: [1, 2, 3, 4, 5, 6],
    treeStep: 0.5,
    treeSpread: 0.5,
  },
  {
    id: 'moahash',
    name: 'MOA HASH',
    unit: 'moa',
    reach: 20,
    minor: 1,
    mid: 0,
    major: 5,
    hash: [0.6, 0.6, 1.4],
    dot: 0,
    numberEvery: 10,
    treeRows: [],
    treeStep: 0,
    treeSpread: 0,
  },
  {
    id: 'moatree',
    name: 'MOA TREE',
    unit: 'moa',
    reach: 20,
    minor: 1,
    mid: 0,
    major: 5,
    hash: [0.6, 0.6, 1.4],
    dot: 0,
    numberEvery: 10,
    treeRows: [4, 8, 12, 16, 20],
    treeStep: 2,
    treeSpread: 0.5,
  },
];

export function patternById(id: PatternId): PatternDef {
  return PATTERNS.find((p) => p.id === id) as PatternDef;
}

export function patternsFor(unit: AngleUnit): PatternDef[] {
  return PATTERNS.filter((p) => p.unit === unit);
}

/** One turret click, in the scope's unit. */
export const CLICK = { mil: 0.1, moa: 0.25 } as const;
