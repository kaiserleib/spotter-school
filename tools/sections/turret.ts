import '../../src/art';
import { CLICK } from '../../src/content/reticles';
import { TURRET } from '../../src/content/turret';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK } from '../../src/gfx/palette';
import type { AngleUnit, Cmd } from '../../src/sim/types';
import { drawEntryLine, drawPad, ENTRY_LINE_H, type PadState } from '../../src/ui/pad';
import {
  bothLayout,
  createSpin,
  drawTurret,
  drawTurretStrip,
  spinDown,
  spinMove,
  spinTick,
  spinUp,
  turretDrumAt,
  turretLayout,
  type TurretKind,
  type TurretView,
} from '../../src/ui/turret';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

// The turret widget on its own (src/ui/turret.ts): both turrets, mil and MOA, standing,
// mid-spin and dimmed. The first card can be swiped; the app's clicks, sound and limits
// are the shot module's and are not here.

interface Card {
  name: string;
  kind: TurretKind;
  unit: AngleUnit;
  /** Where the drum stands at time t, clicks. */
  at: (t: number) => number;
  dimmed?: boolean;
  live?: boolean;
}

const ENTRY_Y = 2;
const TOP = ENTRY_Y + ENTRY_LINE_H + 4;
const H = TOP + 4 * 31;
const NONE: ReadonlySet<Cmd> = new Set();
const ALL: ReadonlySet<Cmd> = new Set<Cmd>(['back', 'card', 'zoom', 'left', 'right', 'enter']);
const DIGITS: readonly Cmd[] = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'dot'];
const ALL_BOTH: ReadonlySet<Cmd> = new Set<Cmd>([...ALL, ...DIGITS]);

const maxOf = (kind: TurretKind, unit: AngleUnit): number =>
  Math.round((kind === 'elev' ? TURRET.elevMax : TURRET.windMax)[unit] / CLICK[unit]);

/** The elevation turret goes a little below zero; the windage turret as far each way. */
const minOf = (kind: TurretKind, unit: AngleUnit): number =>
  kind === 'elev' ? -Math.round(TURRET.elevDown[unit] / CLICK[unit]) : -maxOf(kind, unit);

/** `L` / `R` before a hold, `D` before an elevation below zero. */
const prefixOf = (kind: TurretKind, clicks: number): string =>
  kind === 'wind' ? (clicks < 0 ? 'L' : clicks > 0 ? 'R' : '') : clicks < 0 ? 'D' : '';

registerGallerySection('Turrets', (root, g) => {
  const t0 = turretLayout(TOP);
  const cards: Card[] = [
    { name: 'Elevation, mil: swipe the drum', kind: 'elev', unit: 'mil', at: () => 0, live: true },
    { name: 'Elevation, mil: at 4.7', kind: 'elev', unit: 'mil', at: () => 47 },
    { name: 'Elevation, mil: D 0.5 (inside the zero)', kind: 'elev', unit: 'mil', at: () => -5 },
    { name: 'Elevation, MOA: D 1.75', kind: 'elev', unit: 'moa', at: () => -7 },
    {
      name: 'Elevation, mil: mid-spin (0 to 10 and back)',
      kind: 'elev',
      unit: 'mil',
      at: (t) => 50 - 50 * Math.cos(t * 1.2),
    },
    { name: 'Windage, mil: L 1.3', kind: 'wind', unit: 'mil', at: () => -13 },
    {
      name: 'Windage, mil: mid-spin through zero',
      kind: 'wind',
      unit: 'mil',
      at: (t) => 34 * Math.sin(t * 1.1),
    },
    { name: 'Elevation, MOA: at 13.25', kind: 'elev', unit: 'moa', at: () => 53 },
    {
      name: 'Elevation, MOA: mid-spin',
      kind: 'elev',
      unit: 'moa',
      at: (t) => 60 - 60 * Math.cos(t * 0.9),
    },
    { name: 'Windage, MOA: R 2.50', kind: 'wind', unit: 'moa', at: () => 10 },
    {
      name: 'Windage, MOA: mid-spin through zero',
      kind: 'wind',
      unit: 'moa',
      at: (t) => 30 * Math.sin(t * 0.8),
    },
    { name: 'Elevation, mil: at its stop (30.0)', kind: 'elev', unit: 'mil', at: () => 300 },
    {
      name: 'In flight: dimmed, nothing live',
      kind: 'wind',
      unit: 'mil',
      at: () => 8,
      dimmed: true,
    },
  ];

  const grid = el('div', { class: 'grid' });
  const views = cards.map((card) => {
    const c = pixelCanvas(240, H, Math.min(g.zoom, 2), DUSK.dark);
    const v = { card, c, r: new CanvasRenderer(c.ctx), clicks: 0, pos: 0, spin: createSpin() };
    if (card.live) {
      const x = (e: PointerEvent): number => {
        const b = c.canvas.getBoundingClientRect();
        return ((e.clientX - b.left) / b.width) * 240;
      };
      const y = (e: PointerEvent): number => {
        const b = c.canvas.getBoundingClientRect();
        return ((e.clientY - b.top) / b.height) * H;
      };
      c.canvas.style.touchAction = 'none';
      c.canvas.addEventListener('pointerdown', (e) => {
        if (!turretDrumAt(t0.drum, x(e), y(e))) return;
        c.canvas.setPointerCapture(e.pointerId);
        spinDown(v.spin, x(e));
      });
      c.canvas.addEventListener('pointermove', (e) => spinMove(v.spin, x(e)));
      c.canvas.addEventListener('pointerup', () => spinUp(v.spin));
      c.canvas.addEventListener('pointercancel', () => spinUp(v.spin));
    }
    grid.append(el('div', { class: 'card' }, el('h3', { text: card.name }), c.canvas));
    return v;
  });
  root.append(grid);

  const view: TurretView = { kind: 'elev', unit: 'mil', pos: 0, min: 0, max: 0, dimmed: false };
  const pad: PadState = { pressed: null, disabled: NONE, side: 0, enterLabel: 'ENTER' };
  g.animate((dt, t) => {
    for (const v of views) {
      const { card } = v;
      const max = maxOf(card.kind, card.unit);
      const min = minOf(card.kind, card.unit);
      if (card.live) {
        v.clicks = Math.max(min, Math.min(max, v.clicks + spinTick(v.spin)));
        v.pos += (v.clicks - v.pos) * (1 - Math.exp(-dt * 40));
      } else {
        v.pos = card.at(t);
        v.clicks = Math.round(v.pos);
      }
      v.c.ctx.fillStyle = DUSK.dark;
      v.c.ctx.fillRect(0, 0, 240, H);
      const amount = (Math.abs(v.clicks) * CLICK[card.unit]).toFixed(card.unit === 'mil' ? 1 : 2);
      drawEntryLine(v.r, ENTRY_Y, card.kind === 'elev' ? 'ELEVATION' : 'HOLD', amount, {
        prefix: prefixOf(card.kind, v.clicks),
        suffix: card.unit === 'mil' ? 'MIL' : 'MOA',
      });
      pad.disabled = card.dimmed ? ALL : NONE;
      drawPad(v.r, t0.keys, pad);
      view.kind = card.kind;
      view.unit = card.unit;
      view.pos = v.pos;
      view.min = min;
      view.max = max;
      view.dimmed = card.dimmed ?? false;
      drawTurret(v.r, t0.drum, view);
    }
  });
});

// INPUT set to BOTH: the drum as a strip over a compact number pad (`bothLayout`).
registerGallerySection('Turret and number keys together', (root, g) => {
  const t0 = bothLayout(TOP);
  const cards: (Card & { typed?: string })[] = [
    { name: 'Elevation, mil: swipe the strip', kind: 'elev', unit: 'mil', at: () => 0, live: true },
    { name: 'Elevation, mil: 4.7 typed', kind: 'elev', unit: 'mil', at: () => 47, typed: '4.7' },
    { name: 'Elevation, mil: dialed to its stop', kind: 'elev', unit: 'mil', at: () => 300 },
    { name: 'Elevation, mil: D 0.5, the key on D', kind: 'elev', unit: 'mil', at: () => -5 },
    {
      name: 'Elevation, mil: mid-spin through zero',
      kind: 'elev',
      unit: 'mil',
      at: (t) => 20 * Math.sin(t * 1.1),
    },
    { name: 'Windage, mil: L 1.3 dialed', kind: 'wind', unit: 'mil', at: () => -13 },
    {
      name: 'Windage, mil: mid-spin through zero',
      kind: 'wind',
      unit: 'mil',
      at: (t) => 34 * Math.sin(t * 1.1),
    },
    { name: 'Elevation, MOA: at 13.25', kind: 'elev', unit: 'moa', at: () => 53 },
    {
      name: 'Windage, MOA: mid-spin through zero',
      kind: 'wind',
      unit: 'moa',
      at: (t) => 30 * Math.sin(t * 0.8),
    },
    { name: 'Windage, MOA: R 12.50', kind: 'wind', unit: 'moa', at: () => 50, typed: '12.5' },
    {
      name: 'In flight: dimmed, nothing live',
      kind: 'wind',
      unit: 'mil',
      at: () => 8,
      dimmed: true,
    },
  ];

  const grid = el('div', { class: 'grid' });
  const views = cards.map((card) => {
    const c = pixelCanvas(240, H, Math.min(g.zoom, 2), DUSK.dark);
    const v = { card, c, r: new CanvasRenderer(c.ctx), clicks: 0, pos: 0, spin: createSpin() };
    if (card.live) {
      const x = (e: PointerEvent): number => {
        const b = c.canvas.getBoundingClientRect();
        return ((e.clientX - b.left) / b.width) * 240;
      };
      const y = (e: PointerEvent): number => {
        const b = c.canvas.getBoundingClientRect();
        return ((e.clientY - b.top) / b.height) * H;
      };
      c.canvas.style.touchAction = 'none';
      c.canvas.addEventListener('pointerdown', (e) => {
        if (!turretDrumAt(t0.drum, x(e), y(e))) return;
        c.canvas.setPointerCapture(e.pointerId);
        spinDown(v.spin, x(e));
      });
      c.canvas.addEventListener('pointermove', (e) => spinMove(v.spin, x(e)));
      c.canvas.addEventListener('pointerup', () => spinUp(v.spin));
      c.canvas.addEventListener('pointercancel', () => spinUp(v.spin));
    }
    grid.append(el('div', { class: 'card' }, el('h3', { text: card.name }), c.canvas));
    return v;
  });
  root.append(grid);

  const view: TurretView = { kind: 'elev', unit: 'mil', pos: 0, min: 0, max: 0, dimmed: false };
  const pad: PadState = { pressed: null, disabled: NONE, side: 0, enterLabel: 'ENTER' };
  g.animate((dt, t) => {
    for (const v of views) {
      const { card } = v;
      const max = maxOf(card.kind, card.unit);
      const min = minOf(card.kind, card.unit);
      if (card.live) {
        v.clicks = Math.max(min, Math.min(max, v.clicks + spinTick(v.spin)));
        v.pos += (v.clicks - v.pos) * (1 - Math.exp(-dt * 40));
      } else {
        v.pos = card.at(t);
        v.clicks = Math.round(v.pos);
      }
      v.c.ctx.fillStyle = DUSK.dark;
      v.c.ctx.fillRect(0, 0, 240, H);
      const dialed = (Math.abs(v.clicks) * CLICK[card.unit]).toFixed(card.unit === 'mil' ? 1 : 2);
      const wind = card.kind === 'wind';
      drawEntryLine(v.r, ENTRY_Y, wind ? 'HOLD' : 'ELEVATION', card.typed ?? dialed, {
        prefix: wind ? (v.clicks < 0 ? 'L' : 'R') : prefixOf('elev', v.clicks),
        suffix: card.unit === 'mil' ? 'MIL' : 'MOA',
        caret: card.typed !== undefined,
        t,
      });
      // The side key is L / R on a hold, U / D on an elevation.
      pad.disabled = card.dimmed ? ALL_BOTH : NONE;
      pad.side = card.dimmed ? 0 : v.clicks < 0 ? -1 : 1;
      pad.vertical = !wind;
      drawPad(v.r, t0.keys, pad);
      view.kind = card.kind;
      view.unit = card.unit;
      view.pos = v.pos;
      view.min = min;
      view.max = max;
      view.dimmed = card.dimmed ?? false;
      drawTurretStrip(v.r, t0.drum, view);
    }
  });
});
