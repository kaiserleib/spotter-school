import type { PatternDef, SongDef } from '../song';
import { RANGE_PATTERNS, RANGE_VOICES } from './range';
import { bars, overlay } from './wind';

// The Match: the same wind, and your pulse. A two-beat heartbeat (lub, dub, wait) once a
// second on the kick, under every bar, never speeding up: the clock on the screen does
// the hurrying.
const HEART_BAR = 'k k . . k k . . k k . . k k . .';

function withHeart(p: PatternDef): PatternDef {
  const n = p.noise!.split('|').length;
  return { ...p, noise: overlay(p.noise!, bars(...new Array<string>(n).fill(HEART_BAR))) };
}

const patterns: Record<string, PatternDef> = {};
for (const [name, p] of Object.entries(RANGE_PATTERNS)) patterns[name] = withHeart(p);

export const match: SongDef = { id: 'match', ...RANGE_VOICES, patterns };
