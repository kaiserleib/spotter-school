/**
 * sfxr-style voice parameters. A preset layers one or more voices; punchy
 * hits pair a pitched transient with a noise body.
 */
export interface SfxVoice {
  wave: 'square' | 'saw' | 'triangle' | 'sine' | 'noise';
  /** Start pitch in Hz. For noise: playback rate, 1 = full-band white noise. */
  freq: number;
  /** Pitch at the end of `slide` seconds (exponential). */
  freqEnd?: number;
  /** Defaults to the whole envelope. */
  slide?: number;
  /** Square only. */
  duty?: 0.125 | 0.25 | 0.5;
  attack?: number;
  decay: number;
  /** Fraction of `vol` held for `hold` seconds after the decay. */
  sustain?: number;
  hold?: number;
  release?: number;
  vol: number;
  /** Vibrato as a fraction of the pitch, e.g. 0.05. */
  vibrato?: number;
  vibratoRate?: number;
  /** Low-pass cutoff, optionally swept to `lowpassEnd` over the envelope. */
  lowpass?: number;
  lowpassEnd?: number;
  highpass?: number;
  /** Semitone offsets applied every `arpRate` seconds, like sfxr's "change". */
  arp?: number[];
  arpRate?: number;
  /** Re-triggers the whole voice this many times in total. */
  repeat?: number;
  repeatRate?: number;
  /** Per-repeat pitch multiplier, for rising or falling repeats. */
  repeatPitch?: number;
  /** Seconds after the preset starts. */
  delay?: number;
}

export type SfxPreset = readonly SfxVoice[];

export function voiceLength(v: SfxVoice): number {
  return (v.attack ?? 0) + v.decay + (v.hold ?? 0) + (v.release ?? 0.01);
}

/** Seconds from start until the last layer and repeat has finished. */
export function presetDuration(p: SfxPreset): number {
  let end = 0;
  for (const v of p) {
    const reps = v.repeat ?? 1;
    const t = (v.delay ?? 0) + (reps - 1) * (v.repeatRate ?? 0) + voiceLength(v);
    if (t > end) end = t;
  }
  return end;
}

export const PITCH_MIN = 0.25;
export const PITCH_MAX = 8;

/** Sanitises an `sfx` event's pitch: missing or nonsense plays as written. */
export function clampPitch(pitch: number | undefined): number {
  if (pitch === undefined || !(pitch > 0) || !Number.isFinite(pitch)) return 1;
  return pitch < PITCH_MIN ? PITCH_MIN : pitch > PITCH_MAX ? PITCH_MAX : pitch;
}

/**
 * Frequency multiplier for one voice on its `rep`-th repeat. Noise layers
 * ignore the event pitch so a pitched-up pluck keeps the same click.
 */
export function voicePitch(v: SfxVoice, pitch: number, rep = 0): number {
  const base = v.repeatPitch === undefined || rep === 0 ? 1 : Math.pow(v.repeatPitch, rep);
  return v.wave === 'noise' ? base : base * pitch;
}

export const DELAY_MAX = 5;

/** Sanitises an `sfx` event's delay: missing or nonsense plays now. */
export function clampDelay(delay: number | undefined): number {
  if (delay === undefined || !(delay > 0) || !Number.isFinite(delay)) return 0;
  return delay > DELAY_MAX ? DELAY_MAX : delay;
}

/**
 * When one voice's `rep`-th repeat starts, in seconds after `t0`. `delay`
 * moves the whole preset later, so its layers keep their spacing.
 */
export function voiceStart(v: SfxVoice, t0: number, rep = 0, delay = 0): number {
  return t0 + delay + (v.delay ?? 0) + rep * (v.repeatRate ?? 0);
}

/** One sustained note of a melodic line: `at` seconds in, `len` seconds long. */
function note(freq: number, at: number, len: number, vol: number): SfxVoice {
  return {
    wave: 'triangle',
    freq,
    attack: 0.004,
    decay: 0.05,
    sustain: 0.6,
    hold: Math.max(len - 0.1, 0),
    release: 0.05,
    vol,
    delay: at,
  };
}

/** A quiet pulse behind a low-pass: the bright edge on a fanfare note. */
function ping(freq: number, at: number, len: number, vol: number): SfxVoice {
  return { wave: 'square', duty: 0.25, freq, decay: len, vol, lowpass: 3500, delay: at };
}

/** One partial of struck steel: a sine that rings out over `tail` seconds. */
function partial(freq: number, tail: number, vol: number): SfxVoice {
  return { wave: 'sine', freq, attack: 0.001, decay: tail, release: 0.05, vol };
}

const UI_SELECT: SfxVoice[] = [
  {
    wave: 'triangle',
    freq: 659,
    attack: 0.002,
    decay: 0.05,
    sustain: 0.6,
    hold: 0.06,
    release: 0.07,
    vol: 0.2,
    arp: [0, 5],
    arpRate: 0.05,
  },
  { wave: 'square', duty: 0.25, freq: 1319, decay: 0.09, vol: 0.04, lowpass: 3000, delay: 0.05 },
];

// Soft edges: triangles and sines, pulses behind a low-pass, a few ms of attack.
// Chatty sounds stay quiet; only rare, important ones get real weight.
export const SFX = {
  // --- The shot. ---
  // The loudest thing in the app. The weight is a sine well under 100 Hz; the
  // crack is short and low-passed so it reads as a report, not a hiss.
  shot: [
    { wave: 'sine', freq: 150, freqEnd: 38, slide: 0.12, attack: 0.001, decay: 0.2, vol: 0.4 },
    {
      wave: 'triangle',
      freq: 320,
      freqEnd: 70,
      slide: 0.05,
      attack: 0.001,
      decay: 0.08,
      vol: 0.22,
    },
    {
      wave: 'noise',
      freq: 1,
      freqEnd: 0.4,
      attack: 0.001,
      decay: 0.05,
      vol: 0.3,
      lowpass: 5500,
      lowpassEnd: 1200,
    },
    { wave: 'noise', freq: 0.35, attack: 0.002, decay: 0.16, vol: 0.2, lowpass: 700 },
  ],
  flight: [
    {
      wave: 'noise',
      freq: 1.3,
      freqEnd: 0.55,
      attack: 0.03,
      decay: 0.42,
      release: 0.05,
      vol: 0.07,
      highpass: 2600,
      lowpass: 9000,
      lowpassEnd: 3500,
    },
  ],
  // The reward. Partials at a free bar's ratios (1 : 2.76 : 5.4), so it rings
  // like a plate and not like a bell chord; the high ones die first.
  steel: [
    partial(1480, 0.9, 0.22),
    partial(1480 * 2.76, 0.6, 0.1),
    partial(1480 * 5.4, 0.3, 0.05),
    { wave: 'noise', freq: 1, attack: 0.001, decay: 0.015, vol: 0.12, highpass: 3000 },
  ],
  dirt: [
    {
      wave: 'noise',
      freq: 0.5,
      freqEnd: 0.25,
      attack: 0.006,
      decay: 0.2,
      vol: 0.2,
      lowpass: 1100,
      lowpassEnd: 350,
    },
    { wave: 'sine', freq: 110, freqEnd: 60, attack: 0.004, decay: 0.09, vol: 0.1 },
  ],
  // The Hunt: a strike on the animal, heard late like the steel. Dull and low, with
  // nothing that rings: a sine falling away under a soft, muffled knock.
  thump: [
    { wave: 'sine', freq: 92, freqEnd: 46, attack: 0.004, decay: 0.22, release: 0.05, vol: 0.26 },
    {
      wave: 'noise',
      freq: 0.4,
      freqEnd: 0.2,
      attack: 0.003,
      decay: 0.07,
      vol: 0.1,
      lowpass: 420,
      lowpassEnd: 160,
    },
  ],

  // --- The pad: heard hundreds of times a session, so barely there. ---
  key: [
    {
      wave: 'noise',
      freq: 1,
      attack: 0.001,
      decay: 0.012,
      vol: 0.06,
      highpass: 2200,
      lowpass: 7000,
    },
    { wave: 'triangle', freq: 1250, attack: 0.001, decay: 0.014, vol: 0.04 },
  ],
  key_back: [
    {
      wave: 'noise',
      freq: 0.8,
      attack: 0.001,
      decay: 0.016,
      vol: 0.06,
      highpass: 1500,
      lowpass: 5000,
    },
    { wave: 'triangle', freq: 840, freqEnd: 620, attack: 0.001, decay: 0.03, vol: 0.05 },
  ],
  key_enter: [
    {
      wave: 'noise',
      freq: 1,
      attack: 0.001,
      decay: 0.014,
      vol: 0.07,
      highpass: 2000,
      lowpass: 7000,
    },
    { wave: 'triangle', freq: 990, attack: 0.001, decay: 0.03, vol: 0.07 },
    { wave: 'triangle', freq: 1485, attack: 0.001, decay: 0.04, vol: 0.06, delay: 0.035 },
  ],
  // One detent of the power ring.
  zoom: [
    {
      wave: 'noise',
      freq: 0.7,
      attack: 0.001,
      decay: 0.02,
      vol: 0.08,
      highpass: 800,
      lowpass: 3200,
    },
    { wave: 'triangle', freq: 420, attack: 0.001, decay: 0.025, vol: 0.05 },
  ],
  // One click of a turret: a dry tick with a little body under it, shorter and quieter
  // than a key, so thirty in a row are a ratchet and not a buzz.
  turret: [
    {
      wave: 'noise',
      freq: 1.4,
      attack: 0.001,
      decay: 0.005,
      release: 0.004,
      vol: 0.05,
      highpass: 3800,
      lowpass: 9500,
    },
    {
      wave: 'square',
      duty: 0.25,
      freq: 560,
      attack: 0.001,
      decay: 0.007,
      release: 0.004,
      vol: 0.03,
    },
  ],
  // A whole-number mark going by: the same click with more weight.
  turret_mark: [
    {
      wave: 'noise',
      freq: 1,
      attack: 0.001,
      decay: 0.008,
      release: 0.006,
      vol: 0.06,
      highpass: 1800,
      lowpass: 8000,
    },
    {
      wave: 'square',
      duty: 0.25,
      freq: 370,
      attack: 0.001,
      decay: 0.016,
      release: 0.006,
      vol: 0.05,
    },
  ],

  // --- The card. ---
  card_open: [
    {
      wave: 'noise',
      freq: 0.6,
      freqEnd: 1.2,
      attack: 0.01,
      decay: 0.11,
      vol: 0.12,
      highpass: 900,
      lowpass: 5000,
    },
    { wave: 'triangle', freq: 300, freqEnd: 520, attack: 0.004, decay: 0.08, vol: 0.05 },
  ],
  card_shut: [
    {
      wave: 'noise',
      freq: 1.1,
      freqEnd: 0.5,
      attack: 0.004,
      decay: 0.08,
      vol: 0.12,
      highpass: 900,
      lowpass: 5000,
    },
    { wave: 'noise', freq: 0.4, decay: 0.04, vol: 0.12, lowpass: 800, delay: 0.07 },
  ],

  // --- Grading. ---
  right: [note(784, 0, 0.07, 0.16), note(1175, 0.07, 0.14, 0.16), ping(2349, 0.07, 0.1, 0.03)],
  wrong: [
    {
      wave: 'square',
      duty: 0.5,
      freq: 196,
      freqEnd: 147,
      attack: 0.004,
      decay: 0.2,
      vol: 0.14,
      lowpass: 900,
    },
    { wave: 'triangle', freq: 98, freqEnd: 73, attack: 0.004, decay: 0.2, vol: 0.14 },
  ],
  strike: [
    { wave: 'triangle', freq: 165, freqEnd: 110, attack: 0.002, decay: 0.24, vol: 0.24 },
    { wave: 'square', duty: 0.25, freq: 330, freqEnd: 220, decay: 0.16, vol: 0.07, lowpass: 1200 },
    { wave: 'noise', freq: 0.4, decay: 0.07, vol: 0.14, lowpass: 900 },
  ],
  // A low two-note fall, and it takes its time.
  cease: [
    note(147, 0, 0.32, 0.26),
    note(98, 0.34, 0.6, 0.26),
    {
      wave: 'square',
      duty: 0.5,
      freq: 73.4,
      attack: 0.01,
      decay: 0.5,
      vol: 0.08,
      lowpass: 500,
      delay: 0.34,
    },
  ],
  pass: [
    note(523, 0, 0.09, 0.2),
    note(659, 0.09, 0.09, 0.2),
    note(784, 0.18, 0.09, 0.2),
    note(1047, 0.27, 0.3, 0.22),
    ping(2093, 0.27, 0.25, 0.04),
  ],

  // --- Progress. ---
  promote: [note(659, 0, 0.06, 0.15), note(880, 0.06, 0.12, 0.15)],
  mastered: [
    note(659, 0, 0.07, 0.18),
    note(880, 0.07, 0.07, 0.18),
    note(1319, 0.14, 0.28, 0.2),
    ping(2637, 0.14, 0.3, 0.04),
  ],
  patch: [
    // Sewn on: a thump, then the fanfare.
    { wave: 'noise', freq: 0.4, decay: 0.05, vol: 0.14, lowpass: 700 },
    note(392, 0.04, 0.1, 0.2),
    note(523, 0.14, 0.1, 0.2),
    note(659, 0.24, 0.1, 0.2),
    note(784, 0.34, 0.4, 0.22),
    note(523, 0.34, 0.4, 0.1),
    ping(1568, 0.34, 0.35, 0.04),
  ],
  // The range officer's whistle, more or less: one held note with a wobble.
  stage: [
    {
      wave: 'triangle',
      freq: 1047,
      attack: 0.01,
      decay: 0.06,
      sustain: 0.7,
      hold: 0.28,
      release: 0.1,
      vol: 0.18,
      vibrato: 0.02,
      vibratoRate: 14,
    },
    note(523, 0, 0.36, 0.08),
  ],
  // A tortoise clearing his throat: low, slow, dry.
  mirage: [
    {
      wave: 'square',
      duty: 0.25,
      freq: 104,
      freqEnd: 87,
      attack: 0.006,
      decay: 0.07,
      vol: 0.1,
      lowpass: 700,
      repeat: 2,
      repeatRate: 0.1,
      repeatPitch: 0.84,
    },
  ],

  // --- Menus (used by src/ui). ---
  ui_move: [{ wave: 'triangle', freq: 880, attack: 0.002, decay: 0.04, vol: 0.16 }],
  ui_select: UI_SELECT,
  ui_back: [
    {
      wave: 'triangle',
      freq: 880,
      attack: 0.002,
      decay: 0.05,
      sustain: 0.5,
      hold: 0.04,
      release: 0.06,
      vol: 0.16,
      arp: [0, -5],
      arpRate: 0.05,
    },
  ],
} satisfies Record<string, SfxPreset>;

export type SfxId = keyof typeof SFX;

/** Per-id voice limits tighter than the limiter's defaults (3 voices, 30 ms apart). */
export const SFX_LIMITS: Partial<Record<SfxId, { perId: number; minGap: number }>> = {
  shot: { perId: 1, minGap: 0.1 },
  flight: { perId: 1, minGap: 0.1 },
  key: { perId: 2, minGap: 0.03 },
  zoom: { perId: 2, minGap: 0.04 },
  // The shot module already spaces the clicks; these only keep a frame hitch from muting one.
  turret: { perId: 3, minGap: 0.012 },
  turret_mark: { perId: 2, minGap: 0.012 },
  mirage: { perId: 1, minGap: 0.1 },
};
export const SFX_IDS = Object.keys(SFX) as SfxId[];
