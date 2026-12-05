import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  clampDelay,
  clampPitch,
  DELAY_MAX,
  PITCH_MAX,
  PITCH_MIN,
  presetDuration,
  SFX,
  SFX_IDS,
  voiceLength,
  voicePitch,
  voiceStart,
  type SfxPreset,
  type SfxVoice,
} from './presets';

const presets = SFX as Record<string, SfxPreset>;

/** The ids in the sfx table of docs/design.md → "Audio". */
function designIds(): string[] {
  const doc = readFileSync('docs/design.md', 'utf8');
  const table = doc.slice(doc.indexOf('| Sfx id |'));
  const rows = table.slice(0, table.indexOf('\n\n')).split('\n').slice(2);
  return rows.flatMap((row) => [...row.split('|')[1]!.matchAll(/`([a-z_]+)`/g)].map((m) => m[1]!));
}

// The scaffold's menus play `ui_confirm`; the design calls it `ui_select`. Both exist
// until the menus are renamed (see tickets/T07-sfx.md, Notes).
const ALIASES = ['ui_confirm'];

/** The most the voices of a preset can add up to at any moment, envelopes at their peaks. */
function peak(p: SfxPreset): number {
  let most = 0;
  for (const at of p) {
    const t = voiceStart(at, 0);
    let sum = 0;
    for (const v of p) {
      const reps = v.repeat ?? 1;
      for (let r = 0; r < reps; r++) {
        const s = voiceStart(v, 0, r);
        if (s <= t && t < s + voiceLength(v)) sum += v.vol;
      }
    }
    if (sum > most) most = sum;
  }
  return most;
}

describe('sfx presets', () => {
  it('cover the design table exactly', () => {
    const design = designIds();
    expect(design.length).toBeGreaterThan(20);
    expect(design).toContain('steel');
    expect(design.filter((id) => !SFX_IDS.includes(id as never))).toEqual([]);
    expect(SFX_IDS.filter((id) => !design.includes(id) && !ALIASES.includes(id))).toEqual([]);
  });

  it('include the menu sounds src/ui plays', () => {
    for (const id of ['ui_move', 'ui_confirm', 'ui_select', 'ui_back'])
      expect(SFX_IDS).toContain(id);
    expect(presets.ui_confirm).toBe(presets.ui_select);
  });

  it('have valid voices', () => {
    const waves = ['square', 'saw', 'triangle', 'sine', 'noise'];
    for (const id of SFX_IDS) {
      expect(presets[id]!.length, id).toBeGreaterThan(0);
      for (const v of presets[id]!) {
        expect(waves, id).toContain(v.wave);
        expect(v.vol, id).toBeGreaterThan(0);
        expect(v.decay, id).toBeGreaterThan(0);
        for (const k of ['attack', 'hold', 'release', 'delay', 'slide', 'repeatRate'] as const)
          expect(v[k] ?? 0, `${id}.${k}`).toBeGreaterThanOrEqual(0);
        if (v.sustain !== undefined) expect(v.sustain, id).toBeLessThanOrEqual(1);
        if (v.duty !== undefined) expect(v.wave, id).toBe('square');
        if (v.lowpass !== undefined) expect(v.lowpass, id).toBeGreaterThan(0);
        if (v.highpass !== undefined) expect(v.highpass, id).toBeGreaterThan(0);
        if (v.lowpass !== undefined && v.highpass !== undefined)
          expect(v.lowpass, id).toBeGreaterThan(v.highpass);
        if (v.repeat !== undefined) {
          expect(Number.isInteger(v.repeat) && v.repeat >= 1, id).toBe(true);
          if (v.repeat > 1) expect(v.repeatRate, id).toBeGreaterThan(0);
        }
        // A noise voice's `freq` is a playback rate, not Hz.
        if (v.wave === 'noise') expect(v.freq, id).toBeLessThanOrEqual(4);
        else expect(v.freq, id).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('make the shot the loudest thing, and keep the keys quiet', () => {
    const shot = peak(presets.shot!);
    for (const id of SFX_IDS)
      if (id !== 'shot') expect(peak(presets[id]!), id).toBeLessThan(shot * 0.6);
    for (const id of ['key', 'key_back', 'zoom']) expect(peak(presets[id]!), id).toBeLessThan(0.15);
  });

  it('keep to the lengths the design asks for', () => {
    expect(presetDuration(presets.shot!)).toBeLessThan(0.25);
    expect(presetDuration(presets.flight!)).toBeCloseTo(0.5, 1);
    expect(presetDuration(presets.steel!)).toBeGreaterThanOrEqual(0.9);
    expect(presetDuration(presets.steel!)).toBeLessThan(1.1);
    expect(presetDuration(presets.key!)).toBeLessThan(0.05);
  });

  it('ring the steel with two inharmonic partials over the fundamental', () => {
    const tones = presets.steel!.filter((v) => v.wave === 'sine');
    expect(tones).toHaveLength(3);
    for (const v of tones.slice(1)) {
      const ratio = v.freq / tones[0]!.freq;
      expect(Math.abs(ratio - Math.round(ratio))).toBeGreaterThan(0.2);
    }
  });

  it('have finite, bounded durations', () => {
    for (const id of SFX_IDS) {
      const d = presetDuration(presets[id]!);
      expect(d, id).toBeGreaterThan(0);
      expect(d, id).toBeLessThan(2.5);
    }
  });

  it('stay under the volume ceiling', () => {
    for (const id of SFX_IDS)
      for (const v of presets[id]!) expect(v.vol, id).toBeLessThanOrEqual(0.4);
  });

  it('never slide to a zero pitch or cutoff (exponential ramps need > 0)', () => {
    for (const id of SFX_IDS) {
      for (const v of presets[id]!) {
        expect(v.freq).toBeGreaterThan(0);
        if (v.freqEnd !== undefined) expect(v.freqEnd).toBeGreaterThan(0);
        if (v.lowpassEnd !== undefined) expect(v.lowpassEnd).toBeGreaterThan(0);
      }
    }
  });
});

describe('presetDuration', () => {
  it('accounts for delay and repeats', () => {
    expect(
      presetDuration([{ wave: 'square', freq: 100, decay: 0.1, release: 0, delay: 0.2, vol: 1 }]),
    ).toBeCloseTo(0.3);
    expect(
      presetDuration([
        { wave: 'noise', freq: 1, decay: 0.1, release: 0, repeat: 3, repeatRate: 0.05, vol: 1 },
      ]),
    ).toBeCloseTo(0.2);
  });
});

describe('pitch', () => {
  const tone: SfxVoice = { wave: 'triangle', freq: 440, decay: 0.1, vol: 0.2, repeatPitch: 2 };
  const noise: SfxVoice = { wave: 'noise', freq: 1, decay: 0.1, vol: 0.2 };

  it('scales tonal voices and leaves noise alone', () => {
    expect(voicePitch(tone, 1.5)).toBe(1.5);
    expect(voicePitch(tone, 1.5, 2)).toBe(6);
    expect(voicePitch(noise, 1.5)).toBe(1);
  });

  it('clamps nonsense to something playable', () => {
    expect(clampPitch(undefined)).toBe(1);
    expect(clampPitch(NaN)).toBe(1);
    expect(clampPitch(-2)).toBe(1);
    expect(clampPitch(0.001)).toBe(PITCH_MIN);
    expect(clampPitch(1000)).toBe(PITCH_MAX);
  });
});

describe('delay', () => {
  const v: SfxVoice = {
    wave: 'noise',
    freq: 1,
    decay: 0.1,
    vol: 0.2,
    delay: 0.2,
    repeat: 3,
    repeatRate: 0.05,
  };

  it('moves every layer and repeat later by the same amount', () => {
    expect(voiceStart(v, 10)).toBeCloseTo(10.2);
    expect(voiceStart(v, 10, 2)).toBeCloseTo(10.3);
    expect(voiceStart(v, 10, 2, 1.5)).toBeCloseTo(11.8);
    for (const id of SFX_IDS)
      for (const voice of presets[id]!)
        expect(voiceStart(voice, 3, 0, 1.5) - voiceStart(voice, 3), id).toBeCloseTo(1.5);
  });

  it('clamps nonsense to now', () => {
    expect(clampDelay(undefined)).toBe(0);
    expect(clampDelay(NaN)).toBe(0);
    expect(clampDelay(-1)).toBe(0);
    expect(clampDelay(1.5)).toBe(1.5);
    expect(clampDelay(3)).toBe(3);
    expect(clampDelay(1000)).toBe(DELAY_MAX);
  });
});
