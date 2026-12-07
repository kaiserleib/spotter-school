// SNES BGR555: 5 bits per channel, so every channel is a multiple of 8 (0..248).
// Material ramps run outline → dark → base → light → hot with the light source at the top-left.
// The outline is a dark shade of the ramp's own hue, never pure black.
// These values are a starting kit: the art ticket replaces them per docs/art-direction.md.

function q(v: number): number {
  const c = Math.round(v / 8) * 8;
  return c < 0 ? 0 : c > 248 ? 248 : c;
}

/** One channel quantized to BGR555 (a multiple of 8 in 0..248), for code that works in numbers. */
export const snesChannel = q;

function hex2(v: number): string {
  return v.toString(16).padStart(2, '0');
}

/** Quantizes to 15-bit color: `snes('#2244a3')` or `snes(34, 68, 163)` → `'#2040a0'`. */
export function snes(hexOrR: string | number, g?: number, b?: number): string {
  let r: number;
  if (typeof hexOrR === 'string') {
    const m = /^#?([0-9a-f]{6})$/i.exec(hexOrR.trim());
    if (!m) throw new Error(`snes(): bad color "${hexOrR}"`);
    const n = parseInt(m[1] as string, 16);
    r = (n >> 16) & 255;
    g = (n >> 8) & 255;
    b = n & 255;
  } else {
    r = hexOrR;
  }
  return `#${hex2(q(r))}${hex2(q(g ?? 0))}${hex2(q(b ?? 0))}`;
}

/** True if `hex` is `#rrggbb` with every channel a multiple of 8. */
export function isSnesColor(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1] as string, 16);
  return ((n >> 16) & 7) === 0 && ((n >> 8) & 7) === 0 && (n & 7) === 0;
}

/** Linear blend of two colors, re-quantized. For building in-between ramp steps and gradients. */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => ((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * t;
  return snes(ch(16), ch(8), ch(0));
}

type Ramp = Readonly<Record<string, string>>;

function ramp<T extends Record<string, string>>(r: T): Readonly<T> {
  const out: Record<string, string> = {};
  for (const k in r) out[k] = snes(r[k] as string);
  return Object.freeze(out) as Readonly<T>;
}

/** Default sprite outline: a near-black violet, never pure black. */
export const OUTLINE = snes('#100818');
export const WHITE = snes('#f8f8f8');
export const BLACK = snes('#000000');
export const TRANSPARENT = 'transparent';

/** Key layout shared by every material ramp, so one sprite grid can be re-skinned by swapping ramps. */
export type ColorRamp = Readonly<{
  outline: string;
  dark: string;
  base: string;
  light: string;
  hot: string;
}>;

function ramp5(outline: string, dark: string, base: string, light: string, hot: string): ColorRamp {
  return ramp({ outline, dark, base, light, hot });
}

// Six hues around the wheel.
export const PINK = ramp5('#58083c', '#b01070', '#ff2a9d', '#ff80c8', '#ffd0ec');
export const ORANGE = ramp5('#581808', '#b84008', '#ff6c11', '#ffa858', '#ffe0b0');
export const YELLOW = ramp5('#583800', '#b88800', '#f9c80e', '#ffe870', '#fff8c8');
export const MINT = ramp5('#064830', '#10a068', '#3dffb0', '#98ffd8', '#e0fff0');
export const CYAN = ramp5('#063c58', '#1090b0', '#2de2e6', '#90f4f8', '#e0ffff');
export const VIOLET = ramp5('#281060', '#6028b8', '#9d4dff', '#c498ff', '#ecdcff');

// Accents.
export const MAGENTA = ramp5('#40085c', '#8800b0', '#d400ff', '#e878ff', '#f8d0ff');
export const BLUE = ramp5('#0c1860', '#1c38b0', '#3a6bff', '#88a8ff', '#d8e0ff');

/** Polished metal. */
export const CHROME = ramp5('#20244c', '#4a5078', '#9aa6c8', '#ccd4ec', '#f0f4ff');
/** Dull, unlit metal. */
export const STEEL = ramp5('#18182c', '#343850', '#585e78', '#8088a0', '#b0b8c8');

// --- Spotter School (docs/art-direction.md → Palette) ---
/** Desert floor, berms, dust. */
export const SAND = ramp5('#3c2810', '#906838', '#d0a868', '#e8cc98', '#f8ecc8');
/** Brush and far hills. */
export const SAGE = ramp5('#182818', '#385030', '#688058', '#98b080', '#c8dca8');
/** Rock, target stands, buttons. */
export const RUST = ramp5('#381008', '#782810', '#b84820', '#e07840', '#f8b888');
/** Dawn sky. */
export const SKY = ramp5('#102840', '#305878', '#68a0c0', '#a0cce0', '#d8f0f8');
/** Painted steel plates. */
export const PLATE = ramp5('#303840', '#788088', '#c0c8d0', '#e8eef0', '#f8f8f8');
/** Trim, mastered rows, patches. */
export const GOLD = ramp5('#402800', '#906000', '#d8a020', '#f8d058', '#fff4b8');
/** Hi-vis orange. Misses only. */
export const ALERT = ramp5('#582000', '#b84800', '#ff7010', '#ffa860', '#ffe0c0');
/** Hits. */
export const OKAY = ramp5('#084018', '#108830', '#30d058', '#88f098', '#d8ffd8');
/** The dope card, keys, text. */
export const PAPER = ramp5('#403828', '#a09070', '#e8dcc0', '#f8f0d8', '#fffff0');
/** Mirage the tortoise. */
export const SHELL = ramp5('#202810', '#405020', '#708838', '#a0b860', '#d0e098');
/** Panels and menu backgrounds: the desert before sunrise. */
export const DUSK = ramp5('#180c10', '#30181c', '#583028', '#885040', '#c08868');
/** Warm hide: the animals of the Hunt. Manes, legs and antlers at the dark end, summer coats above. */
export const HIDE = ramp5('#281408', '#583018', '#885028', '#a87040', '#c89860');
/** Pale buff: an elk's body, rump patches, throats and bellies, up to the white of a pronghorn. */
export const BUFF = ramp5('#403020', '#786048', '#a88868', '#d8c8a8', '#f8f0e0');

/** Text on paper, reticle lines. */
export const INK = snes('#181410');
/** Shadows on sand. */
export const SHADE = snes('#201408');

/** Dope-card tint by strength, 0 (new) to 5 (mastered). */
export const STRENGTH_TINTS: readonly string[] = [
  PAPER.base,
  snes('#e0b8a0'),
  snes('#e0b878'),
  snes('#e0c050'),
  snes('#f0d058'),
  GOLD.light,
];

/** Background darks. Backgrounds stay under ~35% brightness so sprites pop. */
export const VOID = ramp({
  void: '#0d0221',
  indigo: '#261447',
  grid: '#541388',
  haze: '#8a2ab0',
});

/** The flat base hues by name, for code that just needs "the cyan". */
export const HUES = ramp({
  pink: '#ff2a9d',
  magenta: '#d400ff',
  orange: '#ff6c11',
  yellow: '#f9c80e',
  mint: '#3dffb0',
  cyan: '#2de2e6',
  blue: '#3a6bff',
  violet: '#9d4dff',
  white: '#ffffff',
});

/** Menu windows and HUD, pointed at the desert ramps (docs/art-direction.md → UI). */
export const UI = ramp({
  windowTop: DUSK.dark,
  windowBottom: mix(DUSK.dark, DUSK.outline, 0.5),
  border: GOLD.dark,
  borderOuter: DUSK.outline,
  borderShade: DUSK.outline,
  text: PAPER.light,
  textDim: PAPER.dark,
  textGold: GOLD.light,
  textDebug: OKAY.light,
  textPink: RUST.hot,
  textCyan: SKY.light,
  cursor: PAPER.hot,
  select: GOLD.light,
  barBack: DUSK.outline,
  barFill: GOLD.base,
  barHigh: GOLD.hot,
  barWarn: ALERT.base,
  shadow: INK,
});

/** Every named ramp, for the gallery and the quantization test. Append new ramps here. */
export const RAMPS: Readonly<Record<string, Ramp>> = {
  PINK,
  ORANGE,
  YELLOW,
  MINT,
  CYAN,
  VIOLET,
  MAGENTA,
  BLUE,
  CHROME,
  STEEL,
  VOID,
  HUES,
  UI,
  SAND,
  SAGE,
  RUST,
  SKY,
  PLATE,
  GOLD,
  ALERT,
  OKAY,
  PAPER,
  SHELL,
  DUSK,
  HIDE,
  BUFF,
  MISC: { OUTLINE, WHITE, BLACK, INK, SHADE },
};
