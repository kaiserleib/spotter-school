import '../../src/art';
import type { Scene } from '../../src/engine/scene';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK } from '../../src/gfx/palette';
import { dayNumber } from '../../src/meta';
import { CardScene } from '../../src/scenes/CardScene';
import { cardStrengths } from '../../src/scenes/cardStats';
import { StatsScene } from '../../src/scenes/StatsScene';
import { debugSave } from '../../src/ui';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const SAVES = ['fresh', 'mid', 'all'] as const;
/** The wave card starts again this often, so it can be watched. */
const WAVE_EVERY = 3;

// The Dope Card and Stats screens drawn by the real scenes for each debug save (display
// only: nothing here takes input, so STEP is shown by a scene already stepped).
registerGallerySection('Card screen', (root, g) => {
  const today = dayNumber();
  const zoom = Math.min(g.zoom, 2);
  const views: { scene: Scene; r: CanvasRenderer; remake?: () => Scene; age: number }[] = [];
  const add = (grid: HTMLElement, name: string, h: number, make: () => Scene, loop = false) => {
    const c = pixelCanvas(240, h, zoom, DUSK.outline);
    grid.append(el('div', { class: 'card' }, el('h3', { text: name }), c.canvas));
    views.push({
      scene: make(),
      r: new CanvasRenderer(c.ctx),
      remake: loop ? make : undefined,
      age: 0,
    });
  };
  /** A card scene with STEP pressed `presses` times. */
  const stepped = (id: (typeof SAVES)[number], presses: number): Scene => {
    const scene = new CardScene(debugSave(id, today), null);
    const step = { id: 'step', x: 0, y: 0, w: 0, h: 0 };
    const press = scene as unknown as { activate(it: typeof step): void };
    for (let i = 0; i < presses; i++) press.activate(step);
    return scene;
  };

  root.append(el('h3', { text: 'Dope Card' }));
  const cards = el('div', { class: 'grid' });
  for (const id of SAVES) add(cards, `card: ${id}`, 400, () => stepped(id, 0));
  add(cards, 'card: mid, step 50', 400, () => stepped('mid', 1));
  add(cards, 'card: all, step 25 (scrolls)', 400, () => stepped('all', 2));
  add(cards, 'card: all, step 25, tall phone (520)', 520, () => stepped('all', 2));
  add(
    cards,
    `card: the wave, fresh to all (every ${WAVE_EVERY} s)`,
    400,
    () => new CardScene(debugSave('all', today), cardStrengths(debugSave('fresh', today).memory)),
    true,
  );
  root.append(cards);

  root.append(el('h3', { text: 'Stats' }));
  const stats = el('div', { class: 'grid' });
  for (const id of SAVES) {
    add(stats, `stats: ${id}`, 400, () => new StatsScene(debugSave(id, today), today));
  }
  add(
    stats,
    'stats: mid, tall phone (520)',
    520,
    () => new StatsScene(debugSave('mid', today), today),
  );
  root.append(stats);

  g.animate((dt) => {
    for (const v of views) {
      v.age += dt;
      if (v.remake && v.age >= WAVE_EVERY) {
        v.scene = v.remake();
        v.age = 0;
      }
      v.scene.update(Math.min(dt, 0.05));
      v.scene.render(v.r, 1);
    }
  });
});
