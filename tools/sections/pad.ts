import '../../src/art';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK } from '../../src/gfx/palette';
import type { Cmd } from '../../src/sim/types';
import {
  drawEntryLine,
  drawPad,
  ENTRY_LINE_H,
  PAD_SIDE_CMD,
  padKeyAt,
  padLayout,
  type EntryLineOpts,
  type PadKey,
  type PadState,
} from '../../src/ui/pad';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

interface Entry {
  label: string;
  value: string;
  opts: EntryLineOpts;
}

interface Card {
  name: string;
  keys: PadKey[];
  state: PadState;
  entry: Entry;
  /** Keys light under the pointer, so the hit areas can be felt out. */
  live?: boolean;
}

const NONE: ReadonlySet<Cmd> = new Set();
const ENTRY_Y = 2;
const PAD_Y = ENTRY_Y + ENTRY_LINE_H + 4;
const H = PAD_Y + 4 * 31 - 2 + 2;

const state = (over: Partial<PadState> = {}): PadState => ({
  pressed: null,
  disabled: NONE,
  side: 0,
  enterLabel: 'ENTER',
  ...over,
});

registerGallerySection('Pad', (root, g) => {
  const num = padLayout({ type: 'number' }, PAD_Y);
  const opts = (n: number): PadKey[] =>
    padLayout(
      {
        type: 'options',
        labels: ['FIRST FOCAL PLANE', 'SECOND FOCAL PLANE', 'IT DEPENDS', 'NEITHER'].slice(0, n),
      },
      PAD_Y,
    );
  const cards: Card[] = [
    {
      name: 'Number: range, no side (hover or press a key)',
      keys: num,
      state: state(),
      entry: { label: 'RANGE', value: '585', opts: { caret: true, suffix: 'YD' } },
      live: true,
    },
    {
      name: 'Number: hold, side R, SEND',
      keys: num,
      state: state({ side: 1, enterLabel: 'SEND' }),
      entry: { label: 'HOLD', value: '0.8', opts: { caret: true, prefix: 'R', suffix: 'MIL' } },
    },
    {
      name: 'Number: side L, 5 pressed',
      keys: num,
      state: state({ side: -1, pressed: 'd5' }),
      entry: { label: 'WIND', value: '1.2', opts: { caret: true, prefix: 'L', suffix: 'MIL' } },
    },
    {
      name: 'Number: ENTER pressed, empty entry',
      keys: num,
      state: state({ pressed: 'enter' }),
      entry: { label: 'COME-UP', value: '', opts: { caret: true, suffix: 'MIL' } },
    },
    {
      name: 'Number: . L/R CARD ENTER disabled',
      keys: num,
      state: state({ disabled: new Set<Cmd>(['dot', PAD_SIDE_CMD, 'card', 'enter']) }),
      entry: { label: 'RANGE', value: '1000', opts: { suffix: 'M' } },
    },
    {
      name: 'Number: everything disabled',
      keys: num,
      state: state({ disabled: new Set<Cmd>(num.map((k) => k.cmd)) }),
      entry: { label: 'WAIT', value: '', opts: {} },
    },
    {
      name: 'Options: 2',
      keys: opts(2),
      state: state(),
      entry: { label: 'WHICH PLANE?', value: '', opts: {} },
      live: true,
    },
    {
      name: 'Options: 3, second pressed',
      keys: opts(3),
      state: state({ pressed: 'opt1' }),
      entry: { label: 'WHICH PLANE?', value: '', opts: {} },
    },
    {
      name: 'Options: 4, ZOOM and the last disabled',
      keys: opts(4),
      state: state({ disabled: new Set<Cmd>(['zoom', 'opt3']) }),
      entry: { label: 'WHICH PLANE?', value: '', opts: {} },
    },
  ];

  const grid = el('div', { class: 'grid' });
  const views = cards.map((card) => {
    const c = pixelCanvas(240, H, Math.min(g.zoom, 2), DUSK.dark);
    const view = { card, c, r: new CanvasRenderer(c.ctx), hover: null as Cmd | null };
    if (card.live) {
      const at = (e: PointerEvent): Cmd | null => {
        const b = c.canvas.getBoundingClientRect();
        const x = ((e.clientX - b.left) / b.width) * 240;
        const y = ((e.clientY - b.top) / b.height) * H;
        return padKeyAt(card.keys, x, y)?.cmd ?? null;
      };
      c.canvas.addEventListener('pointermove', (e) => (view.hover = at(e)));
      c.canvas.addEventListener('pointerdown', (e) => (view.hover = at(e)));
      c.canvas.addEventListener('pointerleave', () => (view.hover = null));
    }
    grid.append(el('div', { class: 'card' }, el('h3', { text: card.name }), c.canvas));
    return view;
  });
  root.append(grid);

  g.animate((_dt, t) => {
    for (const v of views) {
      const { card } = v;
      v.c.ctx.fillStyle = DUSK.dark;
      v.c.ctx.fillRect(0, 0, 240, H);
      card.entry.opts.t = t;
      drawEntryLine(v.r, ENTRY_Y, card.entry.label, card.entry.value, card.entry.opts);
      if (card.live) card.state.pressed = v.hover;
      drawPad(v.r, card.keys, card.state);
    }
  });
});
