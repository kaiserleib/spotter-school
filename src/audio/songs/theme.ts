import type { SongDef } from '../song';

// PLACEHOLDER song: eight bars, loops. Shows the format (docs/tech-stack.md → Audio):
// three melodic channels and a drum line, one token per sixteenth-note step.
const BEAT = 'k . h . s . h . k . h k s . h .';
const FILL = 'k . h . s . h . k . s . t t s .';
const arp = (a: string, b: string, c: string) =>
  `${a} ${b} ${c} ${b} ${a} ${b} ${c} ${b} `.repeat(2);
const bass = (root: string) => `${root} - - . ${root} - . . ${root} - - . ${root} . ${root} .`;

export const theme: SongDef = {
  id: 'theme',
  bpm: 120,
  stepsPerBeat: 4,
  p1: {
    vol: 0.16,
    duty: 0.25,
    attack: 0.005,
    decay: 0.1,
    sustain: 0.7,
    release: 0.06,
    vibrato: 16,
    vibratoDelay: 0.2,
  },
  p2: { vol: 0.09, duty: 0.125, attack: 0.002, decay: 0.05, sustain: 0.4, release: 0.02 },
  tri: { vol: 0.45, attack: 0.002, decay: 0.05, sustain: 0.9, release: 0.02 },
  drums: 0.5,
  patterns: {
    A: {
      p1: 'A4 - - C5 - - E5 - - - D5 - C5 - - - | G4 - - B4 - - D5 - - - C5 - B4 - - -',
      p2: `${arp('A3', 'C4', 'E4')}${arp('G3', 'B3', 'D4')}`,
      tri: `${bass('A2')} ${bass('G2')}`,
      noise: `${BEAT} ${BEAT}`,
    },
    B: {
      p1: 'F4 - - A4 - - C5 - - - D5 - E5 - - - | E5 - - - D5 - B4 - G#4 - - - - - . .',
      p2: `${arp('F3', 'A3', 'C4')}${arp('E3', 'G#3', 'B3')}`,
      tri: `${bass('F2')} ${bass('E2')}`,
      noise: `${BEAT} ${FILL}`,
    },
  },
  order: ['A', 'B', 'A', 'B+0'],
  loop: 0,
};
