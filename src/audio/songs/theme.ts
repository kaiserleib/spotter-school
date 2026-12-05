import type { SongDef } from '../song';
import { bars, gusts, STEPS_PER_BAR, STEPS_PER_BEAT, TACET } from './wind';

// Menus: E minor at 80 bpm, and mostly air. One guitar says two notes, a quieter one
// repeats them a dotted eighth later like an echo off a far wall, and then nothing
// happens for a bar. A low drone sits under each four-bar phrase and lets go before the
// next. 16 bars (one loop = 48 s):
//   A  E drone   the figure rises (B–E, B–G), and is answered coming down
//   B  E drone   the same start, the answer turned upward; a breath of wind
//   C  C drone   the figure lifts to its highest note and falls back
//   D  D → B     a step down, the leading tone, then a long silence before the top

/** Two plucked notes, a beat apart; the second rings for two beats. Starts on beat 1. */
const call = (a: string, b: string): string => `${a} - - - ${b} - - - - - - - . . . .`;
/** The same on beats 3 and 4, after half a bar of nothing. */
const answer = (a: string, b: string): string => `. . . . . . . . ${a} - - - ${b} - - -`;

/** The echo: the same line three steps late. What falls off the end is dropped. */
const ECHO_STEPS = 3;
function echo(line: string): string {
  const steps = line.split(/[\s|]+/).filter((t) => t.length > 0);
  const late = [...new Array<string>(ECHO_STEPS).fill('.'), ...steps].slice(0, steps.length);
  const out: string[] = [];
  for (let i = 0; i < late.length; i += STEPS_PER_BAR) {
    out.push(late.slice(i, i + STEPS_PER_BAR).join(' '));
  }
  return bars(...out);
}

/** A drone held for `held` steps of a phrase of `total`, then let go. */
const drone = (note: string, held: number, total: number): string[] => [
  note,
  ...new Array<string>(held - 1).fill('-'),
  ...new Array<string>(total - held).fill('.'),
];
function phrase(...steps: string[][]): string {
  const all = steps.flat();
  const out: string[] = [];
  for (let i = 0; i < all.length; i += STEPS_PER_BAR) {
    out.push(all.slice(i, i + STEPS_PER_BAR).join(' '));
  }
  return bars(...out);
}

const A = bars(call('B3', 'E4'), TACET, call('B3', 'G4'), answer('F#4', 'E4'));
const B = bars(call('B3', 'E4'), answer('D4', 'E4'), call('G4', 'A4'), TACET);
const C = bars(call('E4', 'G4'), TACET, call('E4', 'C5'), answer('B4', 'G4'));
const D = bars(call('A4', 'F#4'), TACET, call('F#4', 'D#4'), TACET);

export const theme: SongDef = {
  id: 'theme',
  bpm: 80,
  stepsPerBeat: STEPS_PER_BEAT,
  // A plucked string: all attack, a quick fall, and a thin tail that wavers as it dies.
  p1: {
    vol: 0.2,
    duty: 0.25,
    attack: 0.003,
    decay: 0.4,
    sustain: 0.18,
    release: 0.15,
    vibrato: 6,
    vibratoDelay: 0.5,
  },
  // Its echo: thinner and well under.
  p2: { vol: 0.07, duty: 0.125, attack: 0.004, decay: 0.22, sustain: 0.12, release: 0.12 },
  // The drone fades in and out rather than starting.
  tri: { vol: 0.16, attack: 0.4, decay: 0.6, sustain: 0.8, release: 0.7 },
  drums: 0.3,
  patterns: {
    A: { p1: A, p2: echo(A), tri: phrase(drone('E2', 48, 64)) },
    B: {
      p1: B,
      p2: echo(B),
      tri: phrase(drone('E2', 44, 64)),
      noise: gusts('....', '....', '...w', '....'),
    },
    C: { p1: C, p2: echo(C), tri: phrase(drone('C2', 48, 64)) },
    D: {
      p1: D,
      p2: echo(D),
      tri: phrase(drone('D2', 32, 32), drone('B1', 20, 32)),
      noise: gusts('....', '....', '....', 'w...'),
    },
  },
  order: ['A', 'B', 'C', 'D'],
  loop: 0,
};
