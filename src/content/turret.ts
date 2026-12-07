// The turrets (docs/design.md → "Controls"): how far they travel, how a swipe turns them
// and how their clicks sound. One click is `CLICK` in `reticles.ts`.
export const TURRET = {
  /** Elevation travel up from zero, in the scope's unit. */
  elevMax: { mil: 30, moa: 100 },
  /**
   * Elevation travel down from zero: a range inside the zero range is dialed down. The
   * example loads zeroed at 300 want 1.3 mil at 100; a subsonic load wants several.
   */
  elevDown: { mil: 10, moa: 35 },
  /** Windage travel to each side of zero, in the scope's unit. */
  windMax: { mil: 15, moa: 50 },
  /** Logical px of swipe across the drum per click. */
  pxPerClick: 4,
  /** A finger lifted while moving faster than this (px per tick) leaves the drum spinning. */
  flickMin: 7,
  /** The fastest a flick spins the drum, px per tick. */
  flickMax: 24,
  /** What is left of a free spin's speed after each tick. */
  friction: 0.9,
  /** A free spin slower than this (px per tick) has stopped, on a click. */
  spinStop: 1,
  /** Shift + an arrow key turns this many clicks. */
  keyBig: 10,
  /** At most one click is heard (and felt) per this many seconds, however fast it spins. */
  soundGap: 0.025,
  /** Each click's pitch is off by up to this fraction either way, by where the dial stands. */
  pitchSpread: 0.024,
} as const;
