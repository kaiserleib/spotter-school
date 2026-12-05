// Every wait in a string, in seconds (docs/design.md → "Timings").

export const TIMING = {
  /** Between a question ending and the next being asked. */
  askGap: 0.35,
  /** The flight shown is the real time of flight, kept inside these. */
  flightMin: 0.3,
  flightMax: 2,
  /** Feedback after a right answer; nothing skips it. */
  feedbackRight: 0.9,
  /** After a wrong one: nothing skips it before `Min`; it ends by itself at `Max`. */
  feedbackWrongMin: 1,
  feedbackWrongMax: 6,
  /** The ring of steel is heard this long after the hit, per range unit of distance... */
  soundPerYard: 0.0027,
  soundPerMetre: 0.0029,
  /** ...and never later than this. */
  soundMax: 3,
  /** GameScene: run over → results overlay. */
  overVictory: 1.2,
  overCeaseFire: 2.4,
} as const;
