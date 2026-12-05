import type { PatternDef, SongDef } from '../song';
import { bars, gusts, STEPS_PER_BEAT, tacet, TACET } from './wind';

// Under a string: wind and nothing else. No tune and no pulse, because the player is
// doing arithmetic. Breaths and long swells come at uneven gaps, overlap, and sometimes
// leave the line quiet for a bar. Now and then a very low pedal note comes up under a
// swell and goes away again. The grid is 60 bpm only so the Match can lay a heartbeat
// over the same bars. 32 bars (one loop = 128 s), long enough that it never reads as a loop.

/** A pedal note held for two bars (8 s): long enough for its slow rise and fall. */
const pedal = (note: string): string =>
  bars(`${note} - - - - - - - - - - - - - - -`, '- - - - - - - - - - - - - - - -');

/** The wind bed's patterns, shared with the Match. */
export const RANGE_PATTERNS: Record<string, PatternDef> = {
  A: {
    noise: gusts('W...', '..w.', '....', '.W..', '...w', '..W.', '....', 'w...'),
    tri: bars(tacet(4), pedal('E2'), tacet(2)),
  },
  B: {
    noise: gusts('..W.', '....', 'w..w', '....', 'W...', '..W.', '...w', '....'),
  },
  C: {
    noise: gusts('.W..', '..w.', '....', 'W..w', '....', '.w..', '..W.', '....'),
    tri: bars(TACET, pedal('D2'), tacet(5)),
  },
  D: {
    noise: gusts('w...', '.W..', '....', '..w.', 'W...', '....', '.W.w', '....'),
    tri: bars(tacet(4), pedal('E2'), tacet(2)),
  },
};

const SILENT = { vol: 0, attack: 0, decay: 0, sustain: 0, release: 0 };

/** Everything about the bed except its id and patterns, so the Match is the same air. */
export const RANGE_VOICES = {
  bpm: 60,
  stepsPerBeat: STEPS_PER_BEAT,
  p1: SILENT,
  p2: SILENT,
  // Felt more than heard: a slow rise and a slower fall, well under the wind.
  tri: { vol: 0.1, attack: 2, decay: 1, sustain: 0.85, release: 2.4 },
  drums: 0.3,
  order: ['A', 'B', 'C', 'D'],
  loop: 0,
} satisfies Partial<SongDef>;

export const range: SongDef = { id: 'range', ...RANGE_VOICES, patterns: RANGE_PATTERNS };
