import '../../src/art';
import { MATCH_ID, REVIEW_ID } from '../../src/content/course';
import { CARD_SLIDE_TIME, cardviewModule } from '../../src/game/cardview';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { CARD_STRIP } from '../../src/gfx/dopecard';
import { DUSK, INK, PAPER, STEEL } from '../../src/gfx/palette';
import type { Renderer } from '../../src/gfx/renderer';
import type { Question, QuestionKind } from '../../src/sim/types';
import { createWorld, type World } from '../../src/sim/world';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

// The window shown: the bottom of the scope's bezel, Mirage's row, the top of the entry line.
const TOP = 198;
const H = 62;
const layer = cardviewModule.layers![0]!;

function question(kind: QuestionKind, range: number, rangeShown: boolean): Question {
  return {
    kind,
    items: [0],
    steps: [],
    plate: null,
    shape: 'bar',
    sizeW: 0,
    sizeH: 0,
    plateW: 1,
    plateH: 1,
    range,
    rangeShown,
    wind: null,
    dim: 'h',
    zoom: 1,
    animal: null,
    facing: 1,
  };
}

function world(lessonId: string, q: Question | null): World {
  const w = createWorld({ lessonId });
  cardviewModule.init?.(w);
  if (q) {
    w.shot.q = q;
    w.shot.phase = 'ask';
  }
  return w;
}

/** A stand-in for what T14 and T16 draw around the strip. */
function drawMock(r: Renderer, says: string): void {
  r.rect(0, TOP, 240, H, DUSK.dark);
  r.rect(40, TOP, 160, CARD_STRIP.y - 2 - TOP, STEEL.dark);
  r.sprite('mirage_idle', 20, 250);
  r.rect(42, 214, 196, 36, PAPER.light);
  r.text(says, 48, 228, { color: INK, shadow: false });
  r.rect(0, 252, 240, 1, DUSK.light);
}

function frame(ctx: CanvasRenderingContext2D, w: World, says: string): void {
  const r = new CanvasRenderer(ctx);
  r.offsetY = -TOP;
  drawMock(r, says);
  layer.draw(w, r, 0);
}

interface Case {
  name: string;
  lessonId: string;
  q: Question | null;
}

const CASES: readonly Case[] = [
  { name: 'dope (unit 1), 600 ringed', lessonId: 'u1-peek', q: question('dope', 600, true) },
  { name: 'dope (unit 7), 300 ringed', lessonId: 'u7-peek', q: question('windDope', 300, true) },
  { name: 'dope (the Match), no ring', lessonId: MATCH_ID, q: question('whole', 430, false) },
  { name: 'formula (unit 4)', lessonId: 'u4-peek', q: question('mill', 430, false) },
  { name: 'clock (unit 6)', lessonId: 'u6-peek', q: question('clock', 500, false) },
  { name: 'Cold Bore: read', lessonId: REVIEW_ID, q: question('read', 500, false) },
  { name: 'Cold Bore: clock', lessonId: REVIEW_ID, q: question('clock', 500, false) },
  { name: 'Cold Bore: call at 800', lessonId: REVIEW_ID, q: question('call', 800, true) },
];

function open(w: World, open: boolean): void {
  w.lesson.cardOpen = open;
  w.events.emit('cardToggled', { open, peek: open });
}

registerGallerySection('Card strip', (root, g) => {
  root.append(el('h3', { text: 'Open, over a mock of the scope bezel and Mirage’s row' }));
  const still = el('div', { class: 'grid' });
  for (const c of CASES) {
    const w = world(c.lessonId, c.q);
    open(w, true);
    w.time = 1;
    const cv = pixelCanvas(240, H, g.zoom);
    frame(cv.ctx, w, 'HIDDEN BY THE CARD');
    still.append(el('div', { class: 'card' }, el('h3', { text: c.name }), cv.canvas));
  }
  root.append(still);

  root.append(el('h3', { text: 'Mid-slide (clipped to the row), shut, and a correction' }));
  const mid = el('div', { class: 'grid' });
  for (const [name, lessonId, kind, frac] of [
    ['dope, opening, 40%', 'u1-peek', 'dope', 0.4],
    ['formula, opening, 60%', 'u4-peek', 'mill', 0.6],
    ['clock, closing, 50%', 'u6-peek', 'clock', -0.5],
  ] as const) {
    const w = world(lessonId, question(kind, 600, kind === 'dope'));
    if (frac < 0) {
      open(w, true);
      w.time = 1;
      open(w, false);
    } else {
      open(w, true);
    }
    w.time += Math.abs(frac) * CARD_SLIDE_TIME;
    const cv = pixelCanvas(240, H, g.zoom);
    frame(cv.ctx, w, 'RANGE 600. COME-UP?');
    mid.append(el('div', { class: 'card' }, el('h3', { text: name }), cv.canvas));
  }
  {
    const w = world('u1-peek', question('dope', 600, true));
    const cv = pixelCanvas(240, H, g.zoom);
    frame(cv.ctx, w, 'SHUT: THE ROW IS HIS');
    mid.append(el('div', { class: 'card' }, el('h3', { text: 'shut: nothing drawn' }), cv.canvas));
  }
  {
    const w = world('u1-open', question('dope', 600, true));
    w.time = 1;
    w.shot.phase = 'feedback';
    w.shot.grade = {
      right: false,
      items: [],
      cause: 'elev',
      flown: true,
      impactX: 0,
      impactY: 0,
      hit: false,
      body: false,
      truth: w.shot.truth,
      said: w.shot.said,
    };
    layer.draw(w, new CanvasRenderer(pixelCanvas(1, 1, 1).ctx), 0);
    w.time += CARD_SLIDE_TIME;
    const cv = pixelCanvas(240, H, g.zoom);
    frame(cv.ctx, w, 'LOW. YOU DIALED 3.1');
    mid.append(
      el(
        'div',
        { class: 'card' },
        el('h3', { text: 'card open, wrong feedback: hidden' }),
        cv.canvas,
      ),
    );
  }
  root.append(mid);

  root.append(el('h3', { text: 'Live: opens and shuts every 1.2 s, the question changes' }));
  const live = el('div', { class: 'grid' });
  for (const [name, lessonId, kind] of [
    ['dope', 'u1-peek', 'dope'],
    ['formula', 'u4-peek', 'mill'],
    ['clock', 'u6-peek', 'clock'],
  ] as const) {
    const w = world(lessonId, question(kind, 100, kind === 'dope'));
    const cv = pixelCanvas(240, H, g.zoom);
    let beat = -1;
    g.animate((dt) => {
      w.time += dt;
      const b = Math.floor(w.time / 1.2);
      if (b !== beat) {
        beat = b;
        const on = b % 2 === 0;
        if (on) w.shot.q!.range = 100 + ((b / 2) % 10) * 100;
        open(w, on);
      }
      frame(cv.ctx, w, 'RANGE. COME-UP?');
    });
    live.append(el('div', { class: 'card' }, el('h3', { text: name }), cv.canvas));
  }
  root.append(live);
});
