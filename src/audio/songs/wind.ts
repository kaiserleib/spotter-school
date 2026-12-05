// The wind, and the authoring helpers the three songs share. Everything is on a
// sixteenth-note grid: four steps a beat, sixteen a bar.
export const STEPS_PER_BEAT = 4;
export const STEPS_PER_BAR = 16;

/**
 * One swell of wind: band-passed noise that rises to `peak` and falls away again, the
 * band opening from `f0` to `f1` as it rises. Far longer than a drum hit, so swells
 * overlap and the bed never has an edge.
 */
export interface WindDef {
  /** Seconds, start to silence. */
  len: number;
  /** Fraction of `len` spent rising. */
  rise: number;
  /** Gain at the top, before the song's drum level. */
  peak: number;
  f0: number;
  f1: number;
  q: number;
}

/**
 * Drum tokens `w` (a breath) and `W` (a long swell). The peaks were set by rendering
 * `range` offline and measuring: at the songs' drum level a swell tops out near −42 dBFS
 * RMS, 15 to 30 dB under the sound effects.
 */
export const WIND: Record<'w' | 'W', WindDef> = {
  w: { len: 4.5, rise: 0.4, peak: 0.6, f0: 260, f1: 620, q: 1.1 },
  W: { len: 9, rise: 0.45, peak: 0.85, f0: 200, f1: 520, q: 0.9 },
};

/**
 * The swell's loudness shape, 0 → 1 → 0, as raised cosines either side of the top. A
 * straight ramp has a corner at each end, and a corner in a slow fade is heard as the
 * wind being switched on.
 */
export function windCurve(rise: number, points = 64): Float32Array {
  const out = new Float32Array(points);
  const top = rise * (points - 1);
  for (let i = 0; i < points; i++) {
    const x = i <= top ? i / top : (points - 1 - i) / (points - 1 - top);
    out[i] = 0.5 - 0.5 * Math.cos(Math.PI * x);
  }
  return out;
}

/** Joins bars with a visual bar line. */
export const bars = (...b: string[]): string => b.join(' | ');

/** A silent bar. */
export const TACET = '. . . . . . . . . . . . . . . .';

/** `n` silent bars. */
export const tacet = (n: number): string => bars(...new Array<string>(n).fill(TACET));

/**
 * Wind written a bar at a time, one character a beat: `.` nothing, `w` a breath, `W` a
 * long swell. `gusts('W...', '..w.')` is two bars. A swell starts on the third step of
 * its beat, which leaves the first two free for the Match's heartbeat.
 */
export function gusts(...beats: string[]): string {
  return bars(
    ...beats.map((bar) => {
      if (!/^[.wW]{4}$/.test(bar)) throw new Error(`bad gust bar "${bar}"`);
      return [...bar].map((c) => `. . ${c} .`).join(' ');
    }),
  );
}

/** Lays `over` on top of `under`, step for step, keeping the bar lines. Two hits on one step is an error. */
export function overlay(under: string, over: string): string {
  const a = under.split('|').map((b) => b.trim().split(/\s+/));
  const b = over.split('|').map((x) => x.trim().split(/\s+/));
  if (a.length !== b.length) throw new Error('overlay: bar counts differ');
  return bars(
    ...a.map((bar, i) => {
      const top = b[i]!;
      if (top.length !== bar.length) throw new Error(`overlay: bar ${i + 1} lengths differ`);
      return bar
        .map((t, j) => {
          const o = top[j]!;
          if (o === '.') return t;
          if (t !== '.') throw new Error(`overlay: bar ${i + 1} step ${j + 1} is taken`);
          return o;
        })
        .join(' ');
    }),
  );
}
