import { describe, expect, it } from 'vitest';
import { DRUMS, parseDrums, REST } from '../notes';
import { compileSong } from '../song';
import { SONG_IDS, SONGS } from './index';
import { gusts, overlay, STEPS_PER_BAR, STEPS_PER_BEAT, WIND, windCurve } from './wind';

// docs/design.md → Audio. The design gives `range` no tempo (it has no pulse); it shares
// the Match's grid so the Match can be the same bars with a heartbeat on top.
const DESIGN = {
  theme: { bpm: 80, bars: 16 },
  range: { bpm: 60, bars: 32 },
  match: { bpm: 60, bars: 32 },
};
const IDS = Object.keys(DESIGN) as (keyof typeof DESIGN)[];
const CHANNELS = ['p1', 'p2', 'tri', 'noise'] as const;
const MELODIC = ['p1', 'p2', 'tri'] as const;
const WIND_CODES: number[] = [DRUMS.w, DRUMS.W];

describe('the three songs', () => {
  it('are registered under the design ids', () => {
    expect([...SONG_IDS].sort()).toEqual([...IDS].sort());
    for (const id of IDS) expect(SONGS[id]?.id).toBe(id);
  });

  it.each(IDS)('%s has the design tempo and form, and loops from the top', (id) => {
    const s = compileSong(SONGS[id]!);
    expect(s.def.bpm).toBe(DESIGN[id].bpm);
    expect(s.def.stepsPerBeat).toBe(STEPS_PER_BEAT);
    expect(s.loop).toBe(0);
    expect(s.totalSteps).toBe(DESIGN[id].bars * STEPS_PER_BAR);
  });

  it.each(IDS)('%s plays at least 45 s before repeating', (id) => {
    expect(compileSong(SONGS[id]!).loopSeconds).toBeGreaterThanOrEqual(45);
  });

  // Channel lengths matching overall is not enough: a short bar and a long bar cancel
  // out and everything after the first drifts off the beat.
  it.each(IDS)('%s writes every channel it uses in whole 16-step bars', (id) => {
    for (const [name, p] of Object.entries(SONGS[id]!.patterns)) {
      for (const ch of CHANNELS) {
        const src = p[ch];
        if (src === undefined) continue;
        for (const bar of src.split('|')) {
          expect(bar.trim().split(/\s+/).length, `${id}/${name}/${ch}`).toBe(STEPS_PER_BAR);
        }
      }
    }
  });

  it.each(IDS)('%s holds nothing across a pattern seam or the loop point', (id) => {
    // A tie on a pattern's first step is dropped by the sequencer, and a note still
    // sounding on its last step is cut by whatever starts the next pattern.
    const s = compileSong(SONGS[id]!);
    for (const [name, p] of Object.entries(SONGS[id]!.patterns)) {
      for (const ch of MELODIC) {
        expect(p[ch]?.trim().startsWith('-') ?? false, `${id}/${name}/${ch}`).toBe(false);
      }
    }
    const last = s.entries[s.entries.length - 1]!.pattern;
    expect(last.tri!.notes[last.steps - 1]).toBe(REST);
    expect(last.tri!.lengths.every((len, i) => i + len < last.steps)).toBe(true);
  });
});

describe('theme', () => {
  const s = compileSong(SONGS.theme!);

  it('is sparse: the guitar is silent for at least half of every phrase', () => {
    for (const e of s.entries) {
      const p1 = e.pattern.p1!;
      let sounding = 0;
      p1.lengths.forEach((len) => (sounding += len));
      expect(sounding / e.pattern.steps).toBeLessThanOrEqual(0.5);
    }
  });

  it('says two notes at a time, and leaves at least a bar of rest in every phrase', () => {
    for (const e of s.entries) {
      const starts = Array.from(e.pattern.p1!.notes, (n, i) => (n === REST ? -1 : i)).filter(
        (i) => i >= 0,
      );
      expect(starts.length % 2).toBe(0);
      for (let i = 0; i < starts.length; i += 2) {
        expect(starts[i + 1]! - starts[i]!).toBe(STEPS_PER_BEAT);
      }
      const bar = (i: number): number => Math.floor(i / STEPS_PER_BAR);
      const used = new Set(starts.map(bar));
      expect(used.size).toBeLessThan(e.pattern.steps / STEPS_PER_BAR);
    }
  });

  it('echoes the guitar on the second pulse, three steps late', () => {
    for (const e of s.entries) {
      const { p1, p2 } = e.pattern;
      for (let i = 0; i + 3 < e.pattern.steps; i++) expect(p2!.notes[i + 3]).toBe(p1!.notes[i]);
    }
  });

  it('keeps a low drone under every phrase and lets it go before the next', () => {
    for (const e of s.entries) {
      const tri = e.pattern.tri!;
      expect(tri.notes[0]).not.toBe(REST);
      expect(tri.notes[0]).toBeLessThanOrEqual(40);
      expect(tri.lengths[0]).toBeGreaterThanOrEqual(2 * STEPS_PER_BAR);
      expect(tri.notes[e.pattern.steps - 1]).toBe(REST);
    }
  });
});

describe('range', () => {
  const s = compileSong(SONGS.range!);

  it('has no melody: the pulses never play and are silent if they did', () => {
    for (const e of s.entries) {
      expect(e.pattern.p1).toBeNull();
      expect(e.pattern.p2).toBeNull();
    }
    expect(s.def.p1.vol).toBe(0);
    expect(s.def.p2.vol).toBe(0);
  });

  it('is only wind on the noise channel, in every pattern', () => {
    for (const e of s.entries) {
      const hits = Array.from(e.pattern.noise!).filter((h) => h !== REST);
      expect(hits.length).toBeGreaterThan(0);
      for (const h of hits) expect(WIND_CODES).toContain(h);
    }
  });

  it('never leaves the line silent for long, and never settles into a regular gap', () => {
    const starts: number[] = [];
    const ends: number[] = [];
    let at = 0;
    for (const e of s.entries) {
      e.pattern.noise!.forEach((h, i) => {
        if (h === REST) return;
        const t = (at + i) * s.stepDur;
        starts.push(t);
        ends.push(t + (h === DRUMS.W ? WIND.W.len : WIND.w.len));
      });
      at += e.pattern.steps;
    }
    // Around the loop: the first swell of the next pass closes the last gap.
    starts.push(starts[0]! + s.loopSeconds);
    let covered = 0;
    for (let i = 0; i + 1 < starts.length; i++) {
      covered = Math.max(covered, ends[i]!);
      expect(starts[i + 1]! - covered, `silence after swell ${i}`).toBeLessThanOrEqual(6);
    }
    const gaps = starts.slice(1).map((t, i) => +(t - starts[i]!).toFixed(2));
    expect(new Set(gaps).size).toBeGreaterThanOrEqual(5);
  });

  it('brings a very low pedal up now and then, far under the menu drone', () => {
    let pedals = 0;
    for (const e of s.entries) {
      const tri = e.pattern.tri;
      if (!tri) continue;
      tri.notes.forEach((n, i) => {
        if (n === REST) return;
        pedals++;
        expect(n).toBeLessThanOrEqual(40);
        expect(tri.lengths[i]! * s.stepDur).toBeGreaterThanOrEqual(6);
      });
    }
    expect(pedals).toBeGreaterThanOrEqual(2);
    expect(pedals).toBeLessThanOrEqual(4);
    expect(s.def.tri.vol).toBeLessThan(SONGS.theme!.tri.vol);
  });
});

describe('match', () => {
  const m = compileSong(SONGS.match!);
  const r = compileSong(SONGS.range!);

  it('is the range bed with only kicks added', () => {
    expect(m.entries.length).toBe(r.entries.length);
    m.entries.forEach((e, n) => {
      const bed = r.entries[n]!.pattern;
      expect(e.pattern.tri?.notes ?? null).toEqual(bed.tri?.notes ?? null);
      e.pattern.noise!.forEach((h, i) => {
        if (h === DRUMS.k) expect(bed.noise![i]).toBe(REST);
        else expect(h).toBe(bed.noise![i]);
      });
    });
    expect(m.def.tri).toEqual(r.def.tri);
    expect(m.def.drums).toBe(r.def.drums);
  });

  it('beats lub-dub once a second, on every beat', () => {
    expect(m.stepDur * STEPS_PER_BEAT).toBe(1);
    for (const e of m.entries) {
      const noise = e.pattern.noise!;
      for (let i = 0; i < e.pattern.steps; i += STEPS_PER_BEAT) {
        expect(noise[i]).toBe(DRUMS.k);
        expect(noise[i + 1]).toBe(DRUMS.k);
        expect(noise[i + 2]).not.toBe(DRUMS.k);
        expect(noise[i + 3]).not.toBe(DRUMS.k);
      }
    }
  });
});

describe('wind', () => {
  it('parses as drum tokens', () => {
    expect(parseDrums('w . W')).toEqual([DRUMS.w, REST, DRUMS.W]);
  });

  it.each(Object.entries(WIND))('%s is a slow swell, not a hit', (_, w) => {
    expect(w.len * w.rise).toBeGreaterThanOrEqual(1.5);
    expect(w.len * (1 - w.rise)).toBeGreaterThanOrEqual(2);
    expect(w.f1).toBeGreaterThan(w.f0);
    // Low and dull: nothing up where the steel rings.
    expect(w.f1 * 1.2).toBeLessThan(1000);
  });

  it.each([0.3, 0.4, 0.45, 0.6])('the curve at rise %f goes 0 → 1 → 0 with one top', (rise) => {
    const c = windCurve(rise, 64);
    expect(c[0]).toBe(0);
    expect(c[63]).toBeCloseTo(0, 6);
    const top = c.indexOf(Math.max(...c));
    expect(c[top]).toBeGreaterThan(0.99);
    expect(Math.abs(top / 63 - rise)).toBeLessThan(0.02);
    for (let i = 1; i <= top; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]!);
    for (let i = top + 1; i < 64; i++) expect(c[i]).toBeLessThanOrEqual(c[i - 1]!);
    // No corner at either end: the first and last steps are far smaller than the steepest.
    const steepest = Math.max(...Array.from(c.slice(1), (v, i) => Math.abs(v - c[i]!)));
    expect(c[1]! - c[0]!).toBeLessThan(steepest / 4);
    expect(c[62]! - c[63]!).toBeLessThan(steepest / 4);
  });

  it('gusts writes one beat a character, off the heartbeat steps', () => {
    expect(gusts('W..w')).toBe('. . W . . . . . . . . . . . w .');
    expect(() => gusts('W.x.')).toThrow(/gust/);
    expect(() => gusts('W....')).toThrow(/gust/);
  });

  it('overlay merges step for step and refuses a collision', () => {
    expect(overlay('. w . . | . . . W', 'k . . . | k k . .')).toBe('k w . . | k k . W');
    expect(() => overlay('k . . .', 'k . . .')).toThrow(/taken/);
    expect(() => overlay('. . . .', '. . .')).toThrow(/lengths/);
    expect(() => overlay('. . | . .', '. .')).toThrow(/bar counts/);
  });
});
