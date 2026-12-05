import '../../src/art';
import type { Scene } from '../../src/engine/scene';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { VOID } from '../../src/gfx/palette';
import { ResultsOverlay } from '../../src/scenes/ResultsOverlay';
import { SettingsOverlay } from '../../src/scenes/SettingsOverlay';
import { TitleScene } from '../../src/scenes/TitleScene';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

// The menu screens, drawn by the real scenes (display only: nothing here takes input).
registerGallerySection('Menus', (root, g) => {
  const results = new ResultsOverlay();
  results.enter({ launch: {}, result: { score: 1230, best: 1230, prevBest: 800, newBest: true } });
  const screens: [string, Scene][] = [
    ['Title', new TitleScene()],
    ['Settings', new SettingsOverlay()],
    ['Results', results],
  ];
  const grid = el('div', { class: 'grid' });
  const views = screens.map(([name, scene]) => {
    const c = pixelCanvas(240, 400, Math.min(g.zoom, 2), VOID.void);
    grid.append(el('div', { class: 'card' }, el('h3', { text: name }), c.canvas));
    return { scene, c, r: new CanvasRenderer(c.ctx) };
  });
  root.append(grid);
  g.animate((dt) => {
    for (const v of views) {
      v.scene.update(Math.min(dt, 0.05));
      v.c.ctx.fillStyle = VOID.indigo;
      v.c.ctx.fillRect(0, 0, 240, 400);
      v.scene.render(v.r, 1);
    }
  });
});
