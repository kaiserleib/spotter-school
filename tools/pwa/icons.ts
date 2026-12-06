// App icons composed from the game's own sprites and palette, so the PWA carries no
// hand-made image files. Pure: returns RGBA buffers.
import '../../src/art';
import {
  DUSK,
  GOLD,
  INK,
  mix,
  OUTLINE,
  PAPER,
  RUST,
  SAGE,
  SAND,
  SHELL,
  SKY,
} from '../../src/gfx/palette';
import { getSpriteEntry, parseHex, type PixelBuffer } from '../../src/gfx/sprite';

export type IconStyle =
  /** Full-bleed square (PWA "any", apple-touch-icon, favicon). */
  | 'square'
  /** Same art inside the 80% maskable safe zone, the backdrop running to the edges. */
  | 'maskable';

// The unquantized background color, so the icon's edge matches the manifest's theme and
// background color (game.config.json → themeColor, index.html, capacitor.config.ts).
export const ICON_BG = '#201018';

/** The scene is drawn on a 64×64 "art pixel" grid; maskable icons add a margin around it. */
const ART = 64;
const MARGIN: Record<IconStyle, number> = { square: 0, maskable: 8 };

type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const c = parseHex('icon', hex);
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

function spritePixels(id: string): PixelBuffer {
  const e = getSpriteEntry(id);
  if (!e || e.kind !== 'grid') throw new Error(`pwa icon: sprite "${id}" missing`);
  return e.pixels[0] as PixelBuffer;
}

function put(dst: PixelBuffer, x: number, y: number, c: Rgb): void {
  if (x < 0 || y < 0 || x >= dst.w || y >= dst.h) return;
  const i = (y * dst.w + x) * 4;
  dst.data[i] = c[0];
  dst.data[i + 1] = c[1];
  dst.data[i + 2] = c[2];
  dst.data[i + 3] = 255;
}

/** Copies `src` onto `dst` at (ox, oy), each source pixel `k`×`k` art pixels. */
function blit(dst: PixelBuffer, src: PixelBuffer, ox: number, oy: number, k = 1): void {
  for (let y = 0; y < src.h * k; y++) {
    for (let x = 0; x < src.w * k; x++) {
      const j = (Math.floor(y / k) * src.w + Math.floor(x / k)) * 4;
      if ((src.data[j + 3] ?? 0) === 0) continue;
      put(dst, ox + x, oy + y, [src.data[j] ?? 0, src.data[j + 1] ?? 0, src.data[j + 2] ?? 0]);
    }
  }
}

// The icon scene (docs/art-direction.md → App icon): a white IPSC plate seen through a
// mil-tree reticle on a dawn sky, Mirage's hat and eyes peering over the bottom edge.
// Everything below `renderScene` (scaling, maskable margin, native assets) is the
// scaffold's and stays.

function fill(dst: PixelBuffer, x: number, y: number, w: number, h: number, c: Rgb): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(dst, xx, yy, c);
}

/** The view through the scope: a disc centred a little above the middle, Mirage below it. */
const SCOPE = { cx: 32, cy: 30, r: 29 } as const;
/** Where the reticle crosses: on the plate's chest. */
const AIM = { x: 32, y: 28 } as const;
/** Art pixels per reticle mark. */
const MARK = 4;

/** The dawn sky, top down: the first row each band starts at. */
const SKY_BANDS: readonly (readonly [number, string])[] = [
  [0, SKY.dark],
  [9, mix(SKY.dark, SKY.base, 0.5)],
  [17, SKY.base],
  [26, SKY.light],
  [33, RUST.hot],
  [38, GOLD.hot],
];
const HORIZON = 41;

function skyAt(y: number): string {
  let color = SKY.dark;
  for (const [from, c] of SKY_BANDS) if (y >= from) color = c;
  return color;
}

/** Far hills along the horizon: their height above it at column `x`. */
function hillAt(x: number): number {
  return Math.round(2.5 + 2 * Math.sin(x / 5.5) + 1.5 * Math.sin(x / 2.3 + 1));
}

/** Scene pixels that are always backdrop and always art: the tests sample them. */
export const ICON_BACKDROP_AT = [1, 1] as const;
export const ICON_ART_AT = [
  [32, 6],
  [28, 20],
  [12, 28],
  [32, 50],
  [26, 59],
] as const;

/** The 64×64 scene (plus `margin` art pixels of backdrop on every side) at 1 px per art pixel. */
export function renderScene(margin = 0): PixelBuffer {
  const size = ART + margin * 2;
  const img: PixelBuffer = { w: size, h: size, data: new Uint8ClampedArray(size * size * 4) };
  fill(img, 0, 0, size, size, rgb(ICON_BG));
  const m = margin;

  // The scope's picture: sky, hills, sand, inside a tube wall two pixels thick.
  const wall = rgb(DUSK.base);
  const lip = rgb(OUTLINE);
  for (let y = 0; y < ART; y++) {
    for (let x = 0; x < ART; x++) {
      const d = Math.hypot(x + 0.5 - SCOPE.cx, y + 0.5 - SCOPE.cy);
      if (d > SCOPE.r + 2) continue;
      let color: Rgb;
      if (d > SCOPE.r + 1) color = wall;
      else if (d > SCOPE.r) color = lip;
      else if (y >= HORIZON) color = rgb(y === HORIZON ? SAND.light : SAND.base);
      else if (y >= HORIZON - hillAt(x)) color = rgb(SAGE.base);
      else color = rgb(skyAt(y));
      put(img, m + x, m + y, color);
    }
  }

  // The plate on its post, at two art pixels per sprite pixel: 20 wide, 32 tall.
  fill(img, m + 31, m + 42, 2, 6, rgb(RUST.dark));
  blit(img, spritePixels('plate_ipsc'), m + 16, m + 11, 2);

  // The reticle, in pixels because this is an icon: a cross with a mark every MARK
  // pixels and the tree's wind dots widening below the centre.
  const ink = rgb(INK);
  const inScope = (x: number, y: number): boolean =>
    Math.hypot(x + 0.5 - SCOPE.cx, y + 0.5 - SCOPE.cy) < SCOPE.r - 1;
  const dot = (x: number, y: number): void => {
    if (inScope(x, y)) put(img, m + x, m + y, ink);
  };
  for (let i = 0; i < ART; i++) {
    dot(i, AIM.y);
    dot(AIM.x, i);
  }
  for (let k = -7; k <= 7; k++) {
    if (k === 0) continue;
    const long = k % 2 === 0 ? 2 : 1;
    for (let t = -long; t <= long; t++) {
      dot(AIM.x + k * MARK, AIM.y + t);
      if (k < 0) dot(AIM.x + t, AIM.y + k * MARK);
    }
  }
  for (let row = 1; row <= 3; row++) {
    for (let k = -row; k <= row; k++) {
      dot(AIM.x + k * MARK, AIM.y + row * MARK);
      if (k !== 0) dot(AIM.x + k * MARK, AIM.y + row * MARK + 1);
    }
  }

  // Mirage, front on, in his own ramps: the boonie hat's crown and brim, then his face
  // down to the bottom edge. In the maskable icon the face runs on through the margin,
  // so the mask cuts him off rather than the scene's edge.
  const hatLine = rgb(SAND.outline);
  const hatLit = rgb(SAND.light);
  const hat = rgb(SAND.base);
  const hatBand = rgb(SAND.dark);
  const skinLine = rgb(SHELL.outline);
  const skin = rgb(SHELL.light);
  const skinShade = rgb(SHELL.base);
  const X = m;
  const Y = m;
  // crown, its top corners rounded
  fill(img, X + 23, Y + 43, 18, 1, hatLine);
  fill(img, X + 22, Y + 44, 20, 1, hatLine);
  fill(img, X + 21, Y + 45, 22, 6, hatLine);
  fill(img, X + 23, Y + 44, 18, 1, hat);
  fill(img, X + 22, Y + 45, 20, 4, hat);
  fill(img, X + 23, Y + 44, 8, 2, hatLit);
  fill(img, X + 22, Y + 49, 20, 2, hatBand);
  // brim, drooping at the ends
  fill(img, X + 14, Y + 51, 36, 1, hatLine);
  fill(img, X + 12, Y + 52, 40, 3, hatLine);
  fill(img, X + 11, Y + 53, 42, 2, hatLine);
  fill(img, X + 15, Y + 51, 34, 2, hat);
  fill(img, X + 13, Y + 52, 38, 1, hat);
  fill(img, X + 12, Y + 53, 40, 1, hat);
  fill(img, X + 15, Y + 51, 15, 1, hatLit);
  // face
  const bottom = size - Y;
  fill(img, X + 18, Y + 55, 28, bottom - 55, skinLine);
  fill(img, X + 19, Y + 55, 26, bottom - 55, skin);
  fill(img, X + 19, Y + 55, 26, 1, skinShade);
  fill(img, X + 41, Y + 56, 4, bottom - 56, skinShade);
  // Below the scene (maskable only): the shell's rim, so he is not a pillar.
  for (let y = ART + 2; y < bottom; y++) {
    const half = 15 + (y - ART - 2) * 4;
    fill(img, X + 32 - half - 1, Y + y, half * 2 + 2, 1, skinLine);
    fill(img, X + 32 - half, Y + y, half * 2, 1, y === ART + 2 ? skinLine : rgb(SHELL.dark));
  }
  // eyes: half-lidded, never impressed
  for (const ex of [23, 36]) {
    fill(img, X + ex - 1, Y + 56, 7, 6, skinLine);
    fill(img, X + ex, Y + 57, 5, 4, rgb(PAPER.hot));
    fill(img, X + ex, Y + 57, 5, 1, skinShade);
    fill(img, X + ex + 1, Y + 58, 3, 3, ink);
  }
  return img;
}

/** Nearest-neighbor upscale by an integer factor: keeps the pixel art crisp. */
function upscale(src: PixelBuffer, k: number): PixelBuffer {
  const w = src.w * k;
  const h = src.h * k;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = (Math.floor(y / k) * src.w + Math.floor(x / k)) * 4;
      data.set(src.data.subarray(j, j + 4), (y * w + x) * 4);
    }
  }
  return { w, h, data };
}

/** Area-average downscale, for sizes that are not an integer multiple of the art grid. */
function downscale(src: PixelBuffer, size: number): PixelBuffer {
  const data = new Uint8ClampedArray(size * size * 4);
  const f = src.w / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const x0 = x * f;
      const y0 = y * f;
      const acc = [0, 0, 0, 0];
      let total = 0;
      for (let sy = Math.floor(y0); sy < Math.min(src.h, Math.ceil(y0 + f)); sy++) {
        const wy = Math.min(sy + 1, y0 + f) - Math.max(sy, y0);
        for (let sx = Math.floor(x0); sx < Math.min(src.w, Math.ceil(x0 + f)); sx++) {
          const wgt = wy * (Math.min(sx + 1, x0 + f) - Math.max(sx, x0));
          const j = (sy * src.w + sx) * 4;
          for (let c = 0; c < 4; c++) acc[c] = (acc[c] ?? 0) + (src.data[j + c] ?? 0) * wgt;
          total += wgt;
        }
      }
      const i = (y * size + x) * 4;
      for (let c = 0; c < 4; c++) data[i + c] = Math.round((acc[c] ?? 0) / total);
    }
  }
  return { w: size, h: size, data };
}

/** Renders a `size`×`size` opaque RGBA icon. */
export function renderIcon(size: number, style: IconStyle): PixelBuffer {
  const scene = renderScene(MARGIN[style]);
  const big = upscale(scene, Math.max(1, Math.ceil(size / scene.w)));
  return big.w === size ? big : downscale(big, size);
}

/** Launcher and splash art for the native shells, besides the plain `square` icon. */
export type NativeStyle =
  | 'square'
  /** Android legacy round launcher: the maskable art cut to a circle. */
  | 'round'
  /** Android adaptive foreground: the scene inside the 66% safe zone, transparent around it. */
  | 'foreground'
  /** Launch screen, any aspect: the scene small and centred on the background color. */
  | 'splash';

const NATIVE_FILL: Record<'foreground' | 'splash', number> = { foreground: 0.6, splash: 0.4 };

/** Renders a `w`×`h` RGBA launcher icon or splash for the iOS and Android projects. */
export function renderNativeAsset(w: number, h: number, style: NativeStyle): PixelBuffer {
  if (style === 'square') return renderIcon(Math.min(w, h), 'square');
  if (style === 'round') {
    const img = renderIcon(Math.min(w, h), 'maskable');
    const r2 = (img.w / 2) ** 2;
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        if ((x + 0.5 - img.w / 2) ** 2 + (y + 0.5 - img.h / 2) ** 2 > r2)
          img.data[(y * img.w + x) * 4 + 3] = 0;
      }
    }
    return img;
  }
  const out: PixelBuffer = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  if (style === 'splash') {
    const bg = rgb(ICON_BG);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(out, x, y, bg);
  }
  const target = Math.min(w, h) * NATIVE_FILL[style];
  // Whole multiples of the art grid stay crisp; tiny densities fall back to averaging.
  const size = target >= ART ? Math.floor(target / ART) * ART : Math.round(target);
  blit(out, renderIcon(size, 'square'), Math.floor((w - size) / 2), Math.floor((h - size) / 2));
  return out;
}
