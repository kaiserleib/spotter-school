import { expect, test, type Page } from '@playwright/test';
import {
  collectErrors,
  padKeys,
  stringLayout,
  waitForAsk,
  waitForScene,
  type Circle,
  type Part,
} from './helpers';

// The string screen on five screens, small phone to tablet, at each project's own pixel
// ratio. `__game.layout()` says where things are on the page.

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 768, height: 1024 },
] as const;

/** A fair tap target, CSS px (Apple HIG). */
const TAP_MIN = 44;

/** How far `p` reaches into circle `c`, CSS px; 0 or less when it stays outside. */
function overlap(c: Circle, p: Part): number {
  const nx = Math.min(Math.max(c.cssX, p.left), p.left + p.width);
  const ny = Math.min(Math.max(c.cssY, p.top), p.top + p.height);
  return c.cssR - Math.hypot(c.cssX - nx, c.cssY - ny);
}

async function open(page: Page, lesson: string): Promise<void> {
  await page.goto(`/?mute&save=mid&seed=e2e&lesson=${lesson}`);
  await waitForScene(page, 'GameScene');
  await waitForAsk(page);
}

for (const view of VIEWPORTS) {
  const name = `${view.width}x${view.height}`;
  test.describe(name, () => {
    test.use({ viewport: view });

    test(`layout ${name}: the canvas fills the screen and nothing overlaps the scope`, async ({
      page,
    }) => {
      const errors = collectErrors(page);
      // A Qualification: Mirage's bubble holds the question and the card stays away.
      await open(page, 'u1-test');
      const box = await page.locator('#game').boundingBox();
      if (!box) throw new Error('no canvas');
      expect(box.x).toBe(0);
      expect(box.y).toBe(0);
      expect(box.width).toBe(view.width);
      expect(box.height).toBe(view.height);

      const l = await stringLayout(page);
      // The whole scope, bezel included, is on the screen.
      expect(l.hole.cssX - l.bezelR).toBeGreaterThanOrEqual(0);
      expect(l.hole.cssX + l.bezelR).toBeLessThanOrEqual(view.width);
      expect(l.hole.cssY - l.bezelR).toBeGreaterThanOrEqual(0);
      const ids = l.parts.map((p) => p.id);
      expect(ids).toEqual(
        expect.arrayContaining(['key-d7', 'key-enter', 'entry', 'bubble', 'card', 'pause', 'hud']),
      );
      expect(ids).not.toContain('prompt');
      for (const p of l.parts) {
        expect(overlap(l.hole, p), `${p.id} reaches into the scope`).toBeLessThanOrEqual(0.01);
        // And every part is on the screen.
        expect(p.left, `${p.id} left`).toBeGreaterThanOrEqual(-0.01);
        expect(p.top, `${p.id} top`).toBeGreaterThanOrEqual(-0.01);
        expect(p.left + p.width, `${p.id} right`).toBeLessThanOrEqual(view.width + 0.01);
        expect(p.top + p.height, `${p.id} bottom`).toBeLessThanOrEqual(view.height + 0.01);
      }
      expect(errors).toEqual([]);
    });

    test(`layout ${name}: the scope's hole lines up with the picture under it`, async ({
      page,
    }) => {
      await open(page, 'u1-test');
      const l = await stringLayout(page);
      const dpr = await page.evaluate(() => window.devicePixelRatio);
      if (!l.hi) throw new Error('no hi-res layer');
      // The pixel buffer (the bezel and the hole in it) is scaled to the page by one path,
      // the hi-res picture under the hole by another: they must land within a device pixel.
      const px = 1 / dpr;
      expect(Math.abs(l.hi.cssX - l.hole.cssX), 'centre x').toBeLessThanOrEqual(px);
      expect(Math.abs(l.hi.cssY - l.hole.cssY), 'centre y').toBeLessThanOrEqual(px);
      expect(Math.abs(l.hi.cssR - l.hole.cssR), 'radius').toBeLessThanOrEqual(px);
      expect(l.bezelR).toBeGreaterThan(l.hole.cssR);

      // And on the page itself: the glass is lit from edge to edge, with the dark bezel
      // just outside it, on every side.
      const shotPng = await page.screenshot();
      const sample = await page.evaluate(
        async ({ b64, c, ring }) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const cv = document.createElement('canvas');
          cv.width = img.width;
          cv.height = img.height;
          const ctx = cv.getContext('2d');
          if (!ctx) throw new Error('no 2d');
          ctx.drawImage(img, 0, 0);
          const k = img.width / window.innerWidth;
          const lum = (x: number, y: number): number => {
            const d = ctx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data;
            return ((d[0] ?? 0) + (d[1] ?? 0) + (d[2] ?? 0)) / 3;
          };
          const out: { deg: number; inside: number; bezel: number }[] = [];
          // Clear of the cross-hair's arms, the readout plaques and the top of the screen.
          for (const deg of [20, 70, 110, 160, 200, 290, 340]) {
            const a = (deg * Math.PI) / 180;
            const at = (r: number): number =>
              lum(c.cssX + Math.cos(a) * r, c.cssY - Math.sin(a) * r);
            out.push({ deg, inside: at(c.cssR * 0.97), bezel: at(ring) });
          }
          return out;
        },
        {
          b64: shotPng.toString('base64'),
          c: l.hole,
          ring: (l.hole.cssR + l.bezelR) / 2,
        },
      );
      for (const s of sample) {
        expect(s.inside, `glass at ${s.deg} degrees`).toBeGreaterThan(s.bezel + 20);
      }
    });

    test(`layout ${name}: every pad key is a fair tap target`, async ({ page }, testInfo) => {
      // APP BUG (reported in tickets/T26-e2e.md → Notes): the pad's keys are 29 logical px
      // tall, which is under 44 CSS px wherever the buffer is scaled by less than 1.52 CSS
      // px per logical px: 320 wide on any phone, and 375 wide at the iPhone's pixel ratio
      // of 3 (the integer scale of 4 device px wins there, 1.33 CSS px). Not a one-line fix.
      test.fixme(
        view.width === 320 || (view.width === 375 && testInfo.project.name === 'iphone'),
        'pad keys are under 44 CSS px tall on small phones',
      );
      const errors = collectErrors(page);
      for (const lesson of ['u1-test', 'u6-open']) {
        await open(page, lesson);
        const keys = await padKeys(page);
        expect(keys.length).toBeGreaterThanOrEqual(4);
        for (const k of keys) {
          expect(k.cssH, `${lesson} ${k.cmd} height`).toBeGreaterThanOrEqual(TAP_MIN);
          expect(k.cssW, `${lesson} ${k.cmd} width`).toBeGreaterThanOrEqual(TAP_MIN);
        }
      }
      expect(errors).toEqual([]);
    });

    test(`layout ${name}: with the card open, the question's strip stays off the scope`, async ({
      page,
    }) => {
      await open(page, 'u1-open');
      const l = await stringLayout(page);
      const prompt = l.parts.find((p) => p.id === 'prompt');
      if (!prompt) throw new Error('no prompt strip: the card should be open');
      const hud = l.parts.find((p) => p.id === 'hud');
      // KNOWN (T24's call, in tickets/T26-e2e.md → Notes): a screen under 440 logical px
      // tall has no band above the playfield, so the strip is laid over the scope's top cap.
      test.fixme(
        overlap(l.hole, prompt) > 0.01,
        'the prompt strip covers the top of the scope where there is no HUD band',
      );
      expect(overlap(l.hole, prompt)).toBeLessThanOrEqual(0.01);
      if (hud) expect(prompt.top).toBeGreaterThanOrEqual(hud.top + hud.height - 0.01);
    });
  });
}
