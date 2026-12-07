// The Hunt's animals (T31), three ways:
//  - large (chest 220 device px), with the hit-test polygon, the chest line and the vital
//    zone overlaid, so the contract can be checked by eye;
//  - through the scope of a 390 × 844 phone at 100 to 600 yards, low and high power, at
//    this screen's own pixel ratio (take the screenshot at @3 for the phone itself);
//  - a strip at 12 to 48 device px of chest on sky, sage and sand: the worst case, a
//    small desktop window at long range.
import { ANIMALS, type AnimalDef, type AnimalId } from '../../src/content/animals';
import { ANIMAL_SHAPES } from '../../src/content/animalShapes';
import { SCOPE_VIEW } from '../../src/content/grading';
import { drawAnimal, type AnimalLook } from '../../src/gfx/animals';
import { ALERT, INK, OKAY, SAGE, SAND, SKY } from '../../src/gfx/palette';
import { subtend, vitalCentreX, vitalCentreY, vitalRadius } from '../../src/optics';
import { el, registerGallerySection } from '../galleryRegistry';

/** CSS px per logical px on a 390 × 844 phone (`computeLayout`: 390 / 240). */
const PHONE = 1.625;
const RANGES = [100, 200, 300, 450, 600];
const VITALS: AnimalLook['vitals'][] = ['none', 'faint', 'shown'];
const SMALL = [12, 16, 24, 36, 48];
const BIG = 220;

function canvasOf(cssW: number, cssH: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const dpr = window.devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;
  // The gallery's stylesheet makes every canvas pixelated; these are not pixel art.
  canvas.style.imageRendering = 'auto';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  return [canvas, ctx];
}

/** Sky, a band of far sage and the sand, with the horizon at `horizon` (context px). */
function backdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizon: number,
  mil: number,
) {
  ctx.fillStyle = SKY.base;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = SKY.light;
  ctx.fillRect(0, horizon - 2.6 * mil, w, 2.6 * mil);
  ctx.fillStyle = SKY.hot;
  ctx.fillRect(0, horizon - mil, w, mil);
  ctx.fillStyle = SAGE.base;
  ctx.fillRect(0, horizon - 0.45 * mil, w, 0.45 * mil);
  ctx.fillStyle = SAND.base;
  ctx.fillRect(0, horizon, w, h - horizon);
}

/** The view through the scope: the animal with the middle of its chest at the centre. */
function scopeCell(
  a: AnimalDef,
  range: number,
  zoom: 1 | 2,
  facing: -1 | 1,
  vitals: AnimalLook['vitals'],
): HTMLElement {
  const dpr = window.devicePixelRatio || 1;
  const size = (SCOPE_VIEW.r + 2) * 2;
  const [canvas, ctx] = canvasOf(size * PHONE, size * PHONE);
  const k = PHONE * dpr;
  ctx.scale(k, k);
  const c = size / 2;
  const mil = SCOPE_VIEW.pxPerMil * zoom;
  const chestPx = subtend(a.chest.imperial, range, 'imperial') * mil;
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, SCOPE_VIEW.r, 0, Math.PI * 2);
  ctx.clip();
  const ground = c - ANIMAL_SHAPES[a.id].groundY * chestPx;
  backdrop(ctx, size, size, ground - 0.5 * mil, mil);
  drawAnimal(ctx, a.id, c, c, { chestPx, facing, u: 1 / k, vitals });
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(c, c, SCOPE_VIEW.r, 0, Math.PI * 2);
  ctx.stroke();
  const far = range > a.maxRange ? ' (past its limit)' : '';
  const label = `${range} yd${far} · chest ${Math.round(chestPx * k)} px · ${vitals}`;
  return el('div', {}, canvas, el('div', { class: 'label', text: label }));
}

/** A strip of one animal at small sizes, in device px, on a flat colour. */
function smallStrip(id: AnimalId, bg: string, facing: -1 | 1): HTMLCanvasElement {
  const dpr = window.devicePixelRatio || 1;
  const s = ANIMAL_SHAPES[id];
  let wPx = 8;
  for (const d of SMALL) wPx += d * 4.2 + 8;
  const top = 3.1;
  const hPx = (top - s.groundY) * (SMALL[SMALL.length - 1] as number) + 12;
  const [canvas, ctx] = canvasOf(wPx / dpr, hPx / dpr);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let x = 8;
  for (const d of SMALL) {
    // Whole device px, as the scope would have it at rest.
    const cx = Math.round(x + d * 2.1);
    const cy = Math.round(canvas.height - 6 + s.groundY * d);
    drawAnimal(ctx, id, cx, cy, { chestPx: d, facing, u: 1, vitals: 'none' });
    x += d * 4.2 + 8;
  }
  return canvas;
}

/** One animal large, with the geometry the sim uses drawn over it. */
function bigCell(a: AnimalDef, facing: -1 | 1, overlay: boolean): HTMLElement {
  const dpr = window.devicePixelRatio || 1;
  const s = ANIMAL_SHAPES[a.id];
  const k = BIG / dpr;
  const left = 2.15;
  const right = 1.75;
  const top = 3.0;
  const w = (left + right) * k;
  const h = (top - s.groundY + 0.25) * k;
  const [canvas, ctx] = canvasOf(w, h);
  ctx.scale(dpr, dpr);
  const cx = (facing === 1 ? left : right) * k;
  const cy = top * k;
  backdrop(ctx, w, h, cy - (s.groundY + 0.6) * k, k * 0.9);
  drawAnimal(ctx, a.id, cx, cy, {
    chestPx: k,
    facing,
    u: 1 / dpr,
    vitals: overlay ? 'none' : 'shown',
  });
  if (overlay) {
    ctx.lineWidth = 1 / dpr;
    ctx.strokeStyle = ALERT.base;
    ctx.beginPath();
    for (let i = 0; i < s.body.length; i += 2) {
      const x = cx + (s.body[i] as number) * facing * k;
      const y = cy - (s.body[i + 1] as number) * k;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    // The chest line, with ticks at +0.5 and -0.5, and the ground.
    ctx.strokeStyle = OKAY.base;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 0.5 * k);
    ctx.lineTo(cx, cy + 0.5 * k);
    for (const y of [-0.5, 0.5]) {
      ctx.moveTo(cx - 0.08 * k, cy + y * k);
      ctx.lineTo(cx + 0.08 * k, cy + y * k);
    }
    ctx.moveTo(0, cy - s.groundY * k);
    ctx.lineTo(w, cy - s.groundY * k);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(
      cx + vitalCentreX(a.id, facing) * k,
      cy - vitalCentreY(a.id) * k,
      vitalRadius(a.id) * k,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }
  const what = overlay
    ? 'orange: the hit-test polygon; green: the chest line and the ground; ink: the vital zone'
    : 'vitals shown';
  const label = `${a.name} · chest ${BIG} device px · facing ${facing === 1 ? 'right' : 'left'} · ${what}`;
  return el('div', {}, canvas, el('div', { class: 'label', text: label }));
}

registerGallerySection('Animals', (root) => {
  const big = el('div', { class: 'grid' });
  for (const a of ANIMALS) big.append(bigCell(a, 1, true), bigCell(a, -1, false));
  root.append(el('div', { class: 'card' }, el('h3', { text: 'large, with the contract' }), big));

  const small = el('div', { class: 'card' });
  small.append(
    el('h3', {
      text: `chest ${SMALL.join(', ')} device px, facing right then left, on sky, sage and sand`,
    }),
  );
  for (const a of ANIMALS) {
    const row = el('div', { class: 'row' });
    for (const bg of [SKY.hot, SAGE.base, SAND.base]) {
      row.append(smallStrip(a.id, bg, 1), smallStrip(a.id, bg, -1));
    }
    small.append(row);
  }
  root.append(small);

  for (const a of ANIMALS) {
    const card = el('div', { class: 'card' });
    card.append(
      el('h3', {
        text: `${a.name} through the scope of a 390 × 844 phone: low power facing right, high power facing left`,
      }),
    );
    for (const zoom of [1, 2] as const) {
      const row = el('div', { class: 'row' });
      RANGES.forEach((range, i) => {
        const vitals = VITALS[(i + zoom) % VITALS.length] as AnimalLook['vitals'];
        row.append(scopeCell(a, range, zoom, zoom === 1 ? 1 : -1, vitals));
      });
      card.append(row);
    }
    root.append(card);
  }
});
