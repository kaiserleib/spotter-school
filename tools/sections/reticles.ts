// The five reticles at device resolution, each at both powers and in both focal planes,
// over an 18×30 in plate at 500 yards standing on the horizontal hair: its top should sit
// at 1.67 mil (5.73 MOA) wherever the reticle is true, and at half that in SFP at low power.
import { PATTERNS } from '../../src/content/reticles';
import { plateById } from '../../src/content/plates';
import { INK, PLATE, SAGE, SAND, SKY } from '../../src/gfx/palette';
import {
  drawReticle,
  platePath,
  reticleScale,
  reticleUnitScale,
  subtend,
  toUnit,
} from '../../src/optics';
import type { FocalPlane, Scope } from '../../src/sim/types';
import { el, registerGallerySection } from '../galleryRegistry';

// The scope in the game: radius 96 logical px, 14 px per mil at low power, 28 at high.
const RADIUS = 96;
const PX_PER_MIL = { 1: 14, 2: 28 } as const;
/** CSS px per logical px here: about what a phone gives the playfield. */
const VIEW = 1.5;
const SIZE = (RADIUS + 4) * 2;
const RANGE = 500;

function scopeCanvas(scope: Scope, zoom: 1 | 2): HTMLCanvasElement {
  const dpr = window.devicePixelRatio || 1;
  const k = VIEW * dpr;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(SIZE * k);
  canvas.height = Math.round(SIZE * k);
  canvas.style.width = `${SIZE * VIEW}px`;
  canvas.style.height = `${SIZE * VIEW}px`;
  // The gallery's stylesheet makes every canvas pixelated; this one is not pixel art.
  canvas.style.imageRendering = 'auto';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.scale(k, k);

  const c = SIZE / 2;
  const pxPerMil = PX_PER_MIL[zoom];
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, RADIUS, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = SKY.light;
  ctx.fillRect(0, 0, SIZE, c);
  ctx.fillStyle = SAGE.base;
  ctx.fillRect(0, c - 0.6 * pxPerMil, SIZE, 0.6 * pxPerMil);
  ctx.fillStyle = SAND.base;
  ctx.fillRect(0, c, SIZE, c);

  const plate = plateById('ipsc');
  const w = subtend(plate.w.imperial, RANGE, 'imperial') * pxPerMil;
  const h = subtend(plate.h.imperial, RANGE, 'imperial') * pxPerMil;
  platePath(ctx, plate.shape, c, c - h / 2, w, h);
  ctx.fillStyle = PLATE.light;
  ctx.fill();
  ctx.strokeStyle = PLATE.outline;
  ctx.lineWidth = 1 / k;
  ctx.stroke();
  ctx.restore();

  drawReticle(ctx, scope.pattern, {
    cx: c,
    cy: c,
    pxPerUnit: reticleUnitScale(scope, zoom, pxPerMil),
    radius: RADIUS,
    color: INK,
    line: Math.max(0.03 * pxPerMil * reticleScale(scope, zoom), 1 / k),
    minPx: 0.75 / k,
  });
  return canvas;
}

registerGallerySection('Reticles', (root) => {
  const tall = subtend(plateById('ipsc').h.imperial, RANGE, 'imperial');
  root.append(
    el('div', {
      class: 'label',
      text:
        `An 18×30 in IPSC at ${RANGE} yd, standing on the horizontal hair: ` +
        `${tall.toFixed(2)} mil (${toUnit(tall, 'moa').toFixed(2)} MOA) tall. ` +
        'SFP at low power reads half of that. Drawn at devicePixelRatio; the zoom buttons do nothing here.',
    }),
  );
  for (const p of PATTERNS) {
    const grid = el('div', { class: 'grid' });
    for (const plane of ['ffp', 'sfp'] as FocalPlane[]) {
      for (const zoom of [1, 2] as const) {
        const scope: Scope = { unit: p.unit, plane, pattern: p.id };
        grid.append(
          el(
            'div',
            { class: 'card' },
            el('h3', {
              text: `${p.name} · ${plane.toUpperCase()} · ${zoom === 1 ? 'LOW' : 'HIGH'}`,
            }),
            scopeCanvas(scope, zoom),
          ),
        );
      }
    }
    root.append(grid);
  }
});
