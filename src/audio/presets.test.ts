import { describe, expect, it } from 'vitest';
import {
  clampPitch,
  PITCH_MAX,
  PITCH_MIN,
  presetDuration,
  SFX,
  SFX_IDS,
  voicePitch,
  type SfxPreset,
  type SfxVoice,
} from './presets';

const presets = SFX as Record<string, SfxPreset>;

describe('sfx presets', () => {
  it('include the menu sounds src/ui plays', () => {
    for (const id of ['ui_move', 'ui_confirm', 'ui_back']) expect(SFX_IDS).toContain(id);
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
