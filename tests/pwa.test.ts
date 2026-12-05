import { readFileSync } from 'node:fs';
import game from '../game.config.json';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ICON_BG, renderIcon, renderScene } from '../tools/pwa/icons';
import { STATIC_PRECACHE, WEB_ICONS } from '../tools/pwa/plugin';
import { encodePng, pngSize } from '../tools/pwa/png';

type Img = { w: number; data: Uint8ClampedArray };
const hexAt = (img: Img, x: number, y: number): string => {
  const i = (y * img.w + x) * 4;
  return `#${[0, 1, 2].map((c) => (img.data[i + c] ?? 0).toString(16).padStart(2, '0')).join('')}`;
};

describe('PWA icons', () => {
  it('icons have the requested size and are fully opaque (iOS shows alpha as black)', () => {
    for (const style of ['square', 'maskable'] as const) {
      for (const size of [32, 180, 192]) {
        const img = renderIcon(size, style);
        expect([img.w, img.h]).toEqual([size, size]);
        for (let i = 3; i < img.data.length; i += 4) expect(img.data[i]).toBe(255);
      }
    }
  });

  it('sits on the theme color', () => {
    expect(ICON_BG).toBe(game.themeColor);
    expect(hexAt(renderIcon(192, 'square'), 0, 0)).toBe(ICON_BG);
  });

  it('maskable art is the square art inset by 10% per side', () => {
    const square = renderScene(0);
    const mask = renderScene(8);
    expect(square.w / mask.w).toBe(0.8);
    // Sprite pixels land at the same place relative to the scene.
    for (const [x, y] of [
      [32, 20],
      [32, 44],
    ] as const) {
      expect(hexAt(mask, x + 8, y + 8)).toBe(hexAt(square, x, y));
      expect(hexAt(square, x, y)).not.toBe(ICON_BG);
    }
    // Nothing but backdrop in the corners a circular mask cuts off.
    expect(hexAt(mask, 2, 2)).toBe(ICON_BG);
  });

  it('integer scales stay crisp pixel art', () => {
    const scene = renderScene(0);
    const img = renderIcon(192, 'square');
    expect(hexAt(img, 3 * 32 + 2, 3 * 20 + 2)).toBe(hexAt(scene, 32, 20));
  });

  it('encodes a valid, deterministic PNG', () => {
    const img = renderIcon(48, 'square');
    const a = encodePng(img);
    expect(a.equals(encodePng(img))).toBe(true);
    expect(pngSize(a)).toEqual({ w: 48, h: 48 });
    // IDAT holds filter byte + RGBA rows.
    const len = a.readUInt32BE(33);
    expect(a.toString('ascii', 37, 41)).toBe('IDAT');
    const raw = inflateSync(a.subarray(41, 41 + len));
    expect(raw.length).toBe((48 * 4 + 1) * 48);
    expect([...raw.subarray(1, 5)]).toEqual([...img.data.subarray(0, 4)]);
  });
});

describe('identity', () => {
  it('package.json, capacitor.config.ts and game.config.json agree', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string };
    const cap = readFileSync('capacitor.config.ts', 'utf8');
    expect(pkg.name).toBe(game.slug);
    expect(cap).toContain(`appId: '${game.bundleId}'`);
    expect(cap).toContain(`appName: '${game.name}'`);
    expect(cap).toContain(`backgroundColor: '${game.themeColor}'`);
    expect(game.site.endsWith(`/${game.slug}/`)).toBe(true);
  });

  it('keeps the Apple team id out of the repo', () => {
    // Game repos are public. The team id lives in .env.local (APPLE_TEAM_ID).
    expect(Object.keys(game)).not.toContain('appleTeamId');
  });
});

describe('PWA manifest', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
    name: string;
    start_url: string;
    scope: string;
    display: string;
    orientation: string;
    background_color: string;
    theme_color: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };

  it('describes a portrait fullscreen app on the theme color', () => {
    expect(manifest.name).toBe(game.name);
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.orientation).toBe('portrait');
    expect(manifest.background_color).toBe(game.themeColor);
    expect(manifest.theme_color).toBe(game.themeColor);
  });

  it('uses relative URLs so it works under any Pages path', () => {
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    for (const path of STATIC_PRECACHE) expect(path).not.toMatch(/^\/|:\/\//);
  });

  it('every icon is generated at the declared size', () => {
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of manifest.icons) {
      const def = WEB_ICONS[icon.src];
      expect(def, icon.src).toBeDefined();
      expect(icon.sizes).toBe(`${def?.size}x${def?.size}`);
      expect(def?.style).toBe(icon.purpose === 'maskable' ? 'maskable' : 'square');
    }
  });

  it('index.html links the manifest and icons with relative URLs', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('<link rel="manifest" href="manifest.webmanifest" />');
    expect(html).toContain('href="icons/apple-touch-icon.png"');
    expect(html).toContain(`<meta name="theme-color" content="${game.themeColor}" />`);
    expect(html).toContain(`<title>${game.name}</title>`);
  });
});
