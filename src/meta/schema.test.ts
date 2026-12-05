import { describe, expect, it, vi } from 'vitest';
import {
  createDefaultSave,
  DEFAULT_SETTINGS,
  normalize,
  parseSave,
  SAVE_VERSION,
  SaveFormatError,
  serializeSave,
  STICK_RADIUS_SCALE_MAX,
} from './schema';

describe('defaults', () => {
  it('start with default settings and no progress', () => {
    const s = createDefaultSave();
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.settings).toEqual(DEFAULT_SETTINGS);
    expect(s.progress.highScore).toBe(0);
    expect(s.stats.runs).toBe(0);
  });

  it('hands out independent objects', () => {
    const a = createDefaultSave();
    a.settings.musicVolume = 0;
    expect(createDefaultSave().settings.musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
  });
});

describe('normalize', () => {
  it('round-trips a valid save', () => {
    const s = createDefaultSave();
    s.progress.highScore = 1230;
    s.stats.runs = 7;
    s.settings.haptics = false;
    expect(normalize(JSON.parse(serializeSave(s)))).toEqual(s);
  });

  it('turns anything that is not an object into defaults', () => {
    for (const v of [null, 5, 'x', [], undefined])
      expect(normalize(v)).toEqual(createDefaultSave());
  });

  it('repairs settings field by field and keeps the good ones', () => {
    const s = normalize({
      settings: { musicVolume: 7, sfxVolume: 'loud', haptics: 'yes', stickRadiusScale: 99 },
    }).settings;
    expect(s.musicVolume).toBe(1);
    expect(s.sfxVolume).toBe(DEFAULT_SETTINGS.sfxVolume);
    expect(s.haptics).toBe(DEFAULT_SETTINGS.haptics);
    expect(s.stickRadiusScale).toBe(STICK_RADIUS_SCALE_MAX);
    expect(s.stickOpacity).toBe(DEFAULT_SETTINGS.stickOpacity);
  });

  it('repairs progress and stats', () => {
    expect(normalize({ progress: { highScore: -5 }, stats: { runs: 2.9 } })).toMatchObject({
      progress: { highScore: 0 },
      stats: { runs: 2 },
    });
    expect(normalize({ progress: { highScore: NaN } }).progress.highScore).toBe(0);
  });

  it('drops unknown fields and always writes the current version', () => {
    const s = normalize({ version: 99, extra: 1, settings: { extra: 2 } }) as unknown as Record<
      string,
      unknown
    >;
    expect(s.version).toBe(SAVE_VERSION);
    expect('extra' in s).toBe(false);
    expect('extra' in (s.settings as object)).toBe(false);
  });
});

describe('parseSave', () => {
  it('throws SaveFormatError on invalid JSON or a non-object', () => {
    expect(() => parseSave('{nope')).toThrow(SaveFormatError);
    expect(() => parseSave('[1,2]')).toThrow(SaveFormatError);
    expect(() => parseSave('null')).toThrow(SaveFormatError);
  });

  it('repairs an object with missing sections instead of throwing', () => {
    expect(parseSave('{}')).toEqual(createDefaultSave());
  });

  it('keeps what it understands from a newer version', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = parseSave(JSON.stringify({ version: SAVE_VERSION + 1, progress: { highScore: 50 } }));
    expect(s.progress.highScore).toBe(50);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
