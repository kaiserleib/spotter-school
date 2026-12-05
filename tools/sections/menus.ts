import '../../src/art';
import type { Scene } from '../../src/engine/scene';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK, OKAY, RUST } from '../../src/gfx/palette';
import type { Renderer } from '../../src/gfx/renderer';
import { drawBar } from '../../src/gfx/ui';
import { ResultsOverlay } from '../../src/scenes/ResultsOverlay';
import { SettingsOverlay } from '../../src/scenes/SettingsOverlay';
import { TitleScene } from '../../src/scenes/TitleScene';
import {
  BANDS_GOLD,
  BANDS_PAPER,
  BANDS_RUST,
  DIM,
  drawBackdrop,
  drawBigText,
  drawButton,
  drawListRow,
  drawLogo,
  drawPanel,
  drawPipRow,
  drawToggleRow,
  drawValueRow,
  GOLD,
  rampBands,
  TEXT,
  type ButtonTone,
  type MenuItem,
} from '../../src/ui';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const TONES: readonly ButtonTone[] = ['rust', 'dusk', 'gold'];
const STATES = ['REST', 'FOCUS', 'PRESS', 'OFF', 'LOCK'] as const;

function box(x: number, y: number, w: number, h: number): MenuItem {
  return { id: '', x, y, w, h };
}

/** The backdrop as full-screen menus get it, with the logo and a few buttons on it. */
function drawRange(r: Renderer, t: number): void {
  drawBackdrop(r, t);
  drawLogo(r, 120, 40, t);
  drawButton(r, box(54, 200, 132, 24), 'BUTTON', { focused: true, t });
  drawButton(r, box(54, 232, 132, 24), 'BUTTON', { focused: false, t });
  drawButton(r, box(54, 264, 132, 24), 'BARE', { focused: false, t, bare: true });
}

/** The dimmed backdrop under a panel: headings, text colours, a bar, and every kind of row. */
function drawKit(r: Renderer, t: number): void {
  drawBackdrop(r, t, true);
  drawPanel(r, 8, 8, 224, 296);
  drawBigText(r, 'GOLD', 64, 18, 2, BANDS_GOLD);
  drawBigText(r, 'PAPER', 172, 18, 2, BANDS_PAPER);
  drawBigText(r, 'RUST', 64, 40, 2, BANDS_RUST);
  drawBigText(r, 'OKAY', 172, 40, 2, rampBands(OKAY));
  r.text('TEXT', 20, 64, { color: TEXT });
  r.text('DIM', 66, 64, { color: DIM });
  r.text('GOLD', 104, 64, { color: GOLD });
  drawBar(r, 152, 64, 68, 7, (t * 12) % 68, 68);
  let y = 80;
  const row = (): MenuItem => {
    const it = box(16, y, 208, 22);
    y += 24;
    return it;
  };
  drawListRow(r, row(), 'LIST ROW', { focused: false, t });
  drawListRow(r, row(), 'LIST ROW, FOCUSED', { focused: true, t });
  drawListRow(r, row(), 'LIST ROW, LOCKED', { focused: false, locked: true, t });
  drawValueRow(r, row(), 'ZERO', '100 YD', { focused: false, t });
  drawValueRow(r, row(), 'MUZZLE VELOCITY', '2710', { focused: true, t });
  drawToggleRow(r, row(), 'TOGGLE, ON', true, { focused: false, t });
  drawToggleRow(r, row(), 'TOGGLE, OFF', false, { focused: false, t });
  drawToggleRow(r, row(), 'TOGGLE, FOCUSED', Math.floor(t) % 2 === 0, { focused: true, t });
  drawPipRow(r, row(), 'PIPS', 3, 5, { focused: false, t });
  drawPanel(r, 8, 312, 108, 56, RUST);
  r.text('ACCENT: RUST', 62, 320, { align: 'center', color: DIM });
  drawButton(r, box(18, 336, 88, 22), 'BARE', { focused: true, t, bare: true });
  drawPanel(r, 124, 312, 108, 56, OKAY);
  r.text('ACCENT: OKAY', 178, 320, { align: 'center', color: DIM });
  drawButton(r, box(134, 336, 88, 22), 'BARE', { focused: false, t, bare: true });
}

/** Every tone (rows) in every state (columns), on the backdrop and on a panel. */
function drawButtons(r: Renderer, t: number): void {
  drawBackdrop(r, t);
  const bw = 42;
  const colX = (c: number): number => 10 + c * (bw + 3);
  const grid = (y0: number, bh: number): void => {
    STATES.forEach((s, c) => r.text(s, colX(c) + bw / 2, y0 - 12, { align: 'center', color: DIM }));
    TONES.forEach((tone, row) => {
      STATES.forEach((_, c) => {
        drawButton(
          r,
          box(colX(c), y0 + row * (bh + 4), bw, bh),
          c === 4 ? '' : tone.toUpperCase(),
          {
            focused: c === 1,
            pressed: c === 2,
            disabled: c === 3,
            locked: c === 4,
            tone,
            t,
          },
        );
      });
    });
  };
  grid(22, 24);
  drawPanel(r, 2, 116, 236, 112);
  grid(138, 24);
  // A locked button at the size the course list will use.
  drawButton(r, box(20, 240, 200, 26), 'LOCKED STRING', { focused: false, locked: true, t });
  drawButton(r, box(20, 272, 200, 26), 'CALL TO ACTION', { focused: true, tone: 'gold', t });
}

// The theme kit, then the menu screens drawn by the real scenes (display only: nothing
// here takes input).
registerGallerySection('Menus', (root, g) => {
  const results = new ResultsOverlay();
  results.enter({ launch: {}, result: { score: 1230, best: 1230, prevBest: 800, newBest: true } });
  const screens: [string, Scene][] = [
    ['Title', new TitleScene()],
    ['Settings', new SettingsOverlay()],
    ['Results', results],
  ];
  const zoom = Math.min(g.zoom, 2);
  const grid = el('div', { class: 'grid' });
  const kits = (
    [
      ['Backdrop and logo', drawRange, 400],
      ['Backdrop on a tall phone (520)', drawRange, 520],
      ['Dimmed backdrop, panel, rows', drawKit, 400],
      ['Buttons: every tone and state', drawButtons, 400],
    ] as const
  ).map(([name, draw, h]) => {
    const c = pixelCanvas(240, h, zoom, DUSK.outline);
    grid.append(el('div', { class: 'card' }, el('h3', { text: name }), c.canvas));
    return { draw, r: new CanvasRenderer(c.ctx) };
  });
  const views = screens.map(([name, scene]) => {
    const c = pixelCanvas(240, 400, zoom, DUSK.outline);
    grid.append(el('div', { class: 'card' }, el('h3', { text: name }), c.canvas));
    return { scene, c, r: new CanvasRenderer(c.ctx) };
  });
  root.append(grid);
  g.animate((dt, t) => {
    for (const k of kits) k.draw(k.r, t);
    for (const v of views) {
      v.scene.update(Math.min(dt, 0.05));
      // Overlays draw over a frozen game; stand in for it with the shooting mat's colour.
      v.c.ctx.fillStyle = DUSK.dark;
      v.c.ctx.fillRect(0, 0, 240, 400);
      v.scene.render(v.r, 1);
    }
  });
});
