import '../../src/art';
import { createSolver } from '../../src/ballistics';
import { DEFAULT_RIFLE } from '../../src/content/loads';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import {
  CARD_STRIP,
  cardRows,
  cardTableHeight,
  drawCardStrip,
  drawCardTable,
  type CardStripPage,
} from '../../src/gfx/dopecard';
import { DUSK } from '../../src/gfx/palette';
import { dopeCardHtml, printHtml } from '../../src/print';
import type { Rifle } from '../../src/sim/types';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const MOA_METRIC: Rifle = {
  ...DEFAULT_RIFLE,
  name: '6.5 MM 140 GR (METRIC, MOA)',
  system: 'metric',
  mv: 826,
  sightHeight: 5,
  temp: 15,
  pressure: 1013,
  scope: { unit: 'moa', plane: 'sfp', pattern: 'moahash' },
};

const PAD = 2;

registerGallerySection('Dope card', (root, g) => {
  const rifles: Rifle[] = [DEFAULT_RIFLE, MOA_METRIC];
  const date = new Date().toLocaleDateString(undefined, { dateStyle: 'long' });

  for (const rifle of rifles) {
    const solver = createSolver(rifle);
    const rows = cardRows(solver, 100, 1000, 100);
    const fine = cardRows(solver, 100, 1000, 25);
    root.append(el('h3', { text: `${rifle.name}: ${rifle.system}, ${rifle.scope.unit}` }));
    const grid = el('div', { class: 'grid' });

    const table = pixelCanvas(240, cardTableHeight(rows.length) + PAD * 2, g.zoom, DUSK.dark);
    drawCardTable(new CanvasRenderer(table.ctx), PAD, PAD, rows, {
      // Every strength, then back down, so each tint is on show.
      tints: (range) => Math.min(5, Math.abs(5 - (range / 100 - 1))),
      highlightRange: 600,
    });
    grid.append(
      el(
        'div',
        { class: 'card' },
        el('h3', { text: 'table, tints 5..0..4, 600 ringed' }),
        table.canvas,
      ),
    );

    const scrolled = pixelCanvas(240, cardTableHeight(8) + PAD * 2, g.zoom, DUSK.dark);
    drawCardTable(new CanvasRenderer(scrolled.ctx), PAD, PAD, fine, {
      tints: (range) => (range % 100 === 0 ? 2 : null),
      scroll: 10,
      rows: 8,
      highlightRange: 400,
    });
    grid.append(
      el(
        'div',
        { class: 'card' },
        el('h3', { text: 'step 25, scroll 10, 8 rows' }),
        scrolled.canvas,
      ),
    );
    root.append(grid);

    const strips = el('div', { class: 'grid' });
    for (const page of ['dope', 'formula', 'clock'] as CardStripPage[]) {
      const c = pixelCanvas(240, CARD_STRIP.h + PAD * 2, g.zoom, DUSK.dark);
      drawCardStrip(new CanvasRenderer(c.ctx), page, {
        rows,
        system: rifle.system,
        unit: rifle.scope.unit,
        highlightRange: 700,
        x: PAD,
        y: PAD,
      });
      strips.append(el('div', { class: 'card' }, el('h3', { text: `strip: ${page}` }), c.canvas));
    }
    root.append(strips);

    const buttons = el('div', { class: 'grid' });
    for (const [label, set] of [
      ['Open the printable card', rows],
      ['Open it at step 25', fine],
    ] as const) {
      const open = el('button', { text: `${label} in a new tab` });
      open.onclick = () => {
        const url = URL.createObjectURL(
          new Blob([dopeCardHtml(rifle, set, date)], { type: 'text/html' }),
        );
        window.open(url, '_blank');
      };
      buttons.append(open);
    }
    const print = el('button', { text: 'printHtml() it' });
    print.onclick = () => printHtml(dopeCardHtml(rifle, rows, date));
    buttons.append(print);
    root.append(buttons);
  }
});
