import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import game from '../game.config.json';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { INK, PAPER, PLATE, SAND, SHELL, SKY } from '../src/gfx/palette';
import {
  ICON_ART_AT,
  ICON_BACKDROP_AT,
  ICON_BG,
  renderIcon,
  renderScene,
} from '../tools/pwa/icons';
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
    // The scope is a disc: every corner of the square icon is the theme color.
    const img = renderIcon(192, 'square');
    expect(hexAt(img, ICON_BACKDROP_AT[0] * 3, ICON_BACKDROP_AT[1] * 3)).toBe(ICON_BG);
    for (const [x, y] of [
      [0, 0],
      [191, 0],
      [0, 191],
      [191, 191],
    ] as const)
      expect(hexAt(img, x, y)).toBe(ICON_BG);
    const mask = renderIcon(512, 'maskable');
    for (const [x, y] of [
      [0, 0],
      [511, 0],
    ] as const)
      expect(hexAt(mask, x, y)).toBe(ICON_BG);
  });

  it('is a picture, not a flat colour, and still one at 48 px', () => {
    const colours = (img: Img): number => {
      const seen = new Set<number>();
      for (let i = 0; i < img.data.length; i += 4)
        seen.add(
          ((img.data[i] ?? 0) << 16) | ((img.data[i + 1] ?? 0) << 8) | (img.data[i + 2] ?? 0),
        );
      return seen.size;
    };
    const scene = renderScene(0);
    expect([scene.w, scene.h]).toEqual([64, 64]);
    // Sky bands, hills, sand, plate, reticle, hat and tortoise: well over a dozen colours.
    expect(colours(scene)).toBeGreaterThan(16);
    expect(colours(renderIcon(48, 'square'))).toBeGreaterThan(16);
    // No more than half the scene is bare backdrop.
    let bare = 0;
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) if (hexAt(scene, x, y) === ICON_BG) bare++;
    expect(bare).toBeLessThan(64 * 64 * 0.5);
    // The plate, the reticle, the sky, the hat and Mirage's skin and eyes are all there.
    const has = (hex: string): boolean => {
      for (let y = 0; y < 64; y++)
        for (let x = 0; x < 64; x++) if (hexAt(scene, x, y) === hex) return true;
      return false;
    };
    for (const hex of [PLATE.light, INK, SKY.base, SAND.base, SHELL.light, PAPER.hot])
      expect(has(hex), hex).toBe(true);
  });

  it('maskable art is the square art inset by 10% per side', () => {
    const square = renderScene(0);
    const mask = renderScene(8);
    expect(square.w / mask.w).toBe(0.8);
    // The whole scene lands at the same place relative to the margin.
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) expect(hexAt(mask, x + 8, y + 8)).toBe(hexAt(square, x, y));
    for (const [x, y] of ICON_ART_AT) expect(hexAt(square, x, y)).not.toBe(ICON_BG);
    // Nothing but backdrop in the corners a circular mask cuts off.
    expect(hexAt(mask, 2, 2)).toBe(ICON_BG);
    expect(hexAt(mask, 77, 2)).toBe(ICON_BG);
    // Mirage runs on to the bottom edge, so a mask cuts him off, not the scene's edge.
    expect(hexAt(mask, 40, 79)).not.toBe(ICON_BG);
  });

  it('integer scales stay crisp pixel art', () => {
    const scene = renderScene(0);
    const img = renderIcon(192, 'square');
    for (const [x, y] of ICON_ART_AT)
      expect(hexAt(img, 3 * x + 2, 3 * y + 2)).toBe(hexAt(scene, x, y));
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

  it('holds no private values in any tracked file', () => {
    // The repository is public. The Apple team id lives in .env.local (APPLE_TEAM_ID),
    // and the one contact address is on the privacy page.
    expect(Object.keys(game)).not.toContain('appleTeamId');
    const tracked = execSync('git ls-files', { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && f !== 'package-lock.json');
    expect(tracked.length).toBeGreaterThan(50);
    const address = /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}\b/i;
    // An id written out beside the words, or assigned to one of the names it goes by.
    const teamId =
      /[Tt]eam[ _-]?[Ii][Dd]\W{1,4}[A-Z0-9]{10}\b|(DEVELOPMENT_TEAM|APPLE_TEAM_ID|teamID)\W{1,12}[A-Z0-9]{10}\b/;
    // The patterns do catch the real thing (assembled here so this file stays clean).
    expect(address.test(['someone', 'example.com'].join('@'))).toBe(true);
    expect(teamId.test(`DEVELOPMENT_TEAM = ${'A1B2C'.repeat(2)};`)).toBe(true);
    expect(teamId.test(`Apple team id: ${'A1B2C'.repeat(2)}`)).toBe(true);
    for (const file of tracked) {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue; // deleted in the working tree
      }
      if (file !== 'public/privacy.html') expect(address.exec(text)?.[0], file).toBeUndefined();
      expect(teamId.exec(text)?.[0], file).toBeUndefined();
    }
    // The privacy page has exactly the one address stamping wrote, as a link and as its text.
    const page = readFileSync('public/privacy.html', 'utf8');
    const found = new Set(page.match(new RegExp(address.source, 'gi')) ?? []);
    expect(found.size).toBe(1);
  });
});

describe('PWA manifest', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
    name: string;
    short_name: string;
    description: string;
    categories: string[];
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

  it('has a short name that fits under a home-screen icon', () => {
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(game.name.startsWith(manifest.short_name)).toBe(true);
  });

  it('says what the app is: a calculator and a trainer, not a game', () => {
    const html = readFileSync('index.html', 'utf8').replace(/\s+/g, ' ');
    expect(manifest.description).toMatch(/ballistic calculator/i);
    expect(manifest.description).toMatch(/trainer/i);
    expect(manifest.description).not.toMatch(/arcade|game|template/i);
    expect(html).toContain(`content="${manifest.description}"`);
    expect(html).toContain(
      `<meta name="apple-mobile-web-app-title" content="${manifest.short_name}" />`,
    );
    expect(manifest.categories).toEqual(['education', 'sports', 'utilities']);
  });

  it('the privacy page and the README say the things that have to be true', () => {
    const page = readFileSync('public/privacy.html', 'utf8').replace(/\s+/g, ' ');
    expect(page).toContain(game.name);
    expect(page).toMatch(/no accounts, no ads, no analytics and no tracking/);
    expect(page).toMatch(/saved on your device only/);
    expect(page).not.toMatch(/\bgame\b/i);
    const readme = readFileSync('README.md', 'utf8');
    expect(readme).toContain(game.site);
    expect(readme).toMatch(/starting point/);
    expect(readme).toMatch(/confirm your dope/i);
    expect(readFileSync('store/listing.md', 'utf8')).toMatch(/DRAFT/);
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
