// The view through the scope as the app draws it: the real layers, on a renderer with a
// real hi-res layer (a device-resolution canvas with the pixel buffer drawn over it, as
// `Display` does). Each card is its own world with a question put straight on show; the
// looping ones emit the shot's events so the kick, trace, swing, dust and bracket play.
// Drag a card to lay the reticle; double-click to flip the power.
import '../../src/art';
import { SCOPE_VIEW } from '../../src/content/grading';
import { DEFAULT_RIFLE } from '../../src/content/loads';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import {
  fixtureQuestion,
  fixtureShot,
  imageScale,
  scopeviewModule,
  type FixtureOpts,
} from '../../src/game/scopeview';
import type { DrawLayer } from '../../src/sim/world';
import { createWorld, emptySaid, type World } from '../../src/sim/world';
import type { Scope } from '../../src/sim/types';
import { el, registerGallerySection } from '../galleryRegistry';

const W = 240;
/** The playfield from its top to just under the bezel. */
const H = 222;
/** CSS px per logical px: about what a phone gives the playfield. */
const VIEW = 1.625;

const MIL_TREE: Scope = { unit: 'mil', plane: 'ffp', pattern: 'miltree' };

interface Fixture {
  name: string;
  q: FixtureOpts;
  scope?: Scope;
  /** Where the reticle is laid, mils from the plate's centre; `foot` = on its bottom edge. */
  aim?: readonly [number, number] | 'foot';
  /** What plays on a loop after the question has been on show a moment. */
  play?:
    | { type: 'shot'; holdOff: number; aimY: number; dialOff: number }
    | { type: 'measure'; right: boolean };
}

const FIXTURES: Fixture[] = [
  { name: 'dope · ask · gauge bar, 600 yd · LOW', q: { kind: 'dope', range: 600 } },
  {
    name: 'windDope · ask · 10 mph from 3 · LOW',
    q: { kind: 'windDope', range: 500, wind: { speed: 10, clock: 3 } },
  },
  {
    name: 'read · ask · 12 in round at 500 yd · HIGH (0.67 mil tall)',
    q: { kind: 'read', range: 500, plate: 'round12', zoom: 2 },
    aim: 'foot',
  },
  {
    name: 'mill · ask · IPSC at 400 yd · LOW',
    q: { kind: 'mill', range: 400, plate: 'ipsc' },
    aim: 'foot',
  },
  {
    name: 'clock · ask · wind from 4 · LOW',
    q: { kind: 'clock', range: 300, plate: 'square10', wind: { speed: 8, clock: 4 } },
  },
  {
    name: 'call · ask · 14 mph from 9, 700 yd · HIGH',
    q: { kind: 'call', range: 700, wind: { speed: 14, clock: 9 }, zoom: 2 },
  },
  {
    name: 'whole · ask · 66% IPSC at 450 yd, 6 mph from 2 · HIGH',
    q: { kind: 'whole', range: 450, plate: 'ipsc66', wind: { speed: 6, clock: 2 }, zoom: 2 },
    aim: [0.5, -0.3],
  },
  {
    name: 'whole · a hit in feedback (loops)',
    q: { kind: 'whole', range: 400, plate: 'ipsc', wind: { speed: 5, clock: 9 }, zoom: 2 },
    play: { type: 'shot', holdOff: 0.1, aimY: 0.25, dialOff: 0 },
  },
  {
    name: 'whole · a miss in feedback: wind (loops)',
    q: { kind: 'whole', range: 600, plate: 'round12', wind: { speed: 12, clock: 3 }, zoom: 2 },
    play: { type: 'shot', holdOff: -0.9, aimY: -0.1, dialOff: 0 },
  },
  {
    name: 'dope · a miss in feedback: low (loops)',
    q: { kind: 'dope', range: 800 },
    play: { type: 'shot', holdOff: 0, aimY: 0, dialOff: -0.4 },
  },
  {
    name: 'dope · a hit on the bar (loops)',
    q: { kind: 'dope', range: 500, zoom: 2 },
    play: { type: 'shot', holdOff: 0, aimY: 0, dialOff: 0.1 },
  },
  {
    name: 'read · the bracket, right (loops)',
    q: { kind: 'read', range: 500, plate: 'round12', zoom: 2 },
    aim: 'foot',
    play: { type: 'measure', right: true },
  },
  {
    name: 'read · the bracket, wrong, width (loops)',
    q: { kind: 'read', range: 350, plate: 'ipsc', dim: 'w' },
    play: { type: 'measure', right: false },
  },
  {
    name: 'mill · MOA TREE · FFP · HIGH',
    q: { kind: 'mill', range: 500, plate: 'ipsc66', zoom: 2 },
    scope: { unit: 'moa', plane: 'ffp', pattern: 'moatree' },
    aim: 'foot',
    play: { type: 'measure', right: true },
  },
  {
    name: 'read · MOA HASH · SFP · LOW (marks read double)',
    q: { kind: 'read', range: 300, plate: 'ipsc' },
    scope: { unit: 'moa', plane: 'sfp', pattern: 'moahash' },
    aim: 'foot',
  },
  {
    name: 'read · MIL-DOT · SFP · HIGH',
    q: { kind: 'read', range: 300, plate: 'ipsc', zoom: 2 },
    scope: { unit: 'mil', plane: 'sfp', pattern: 'mildot' },
    aim: 'foot',
  },
  {
    name: 'whole · MOA HASH · a miss high, MOA readout (loops)',
    q: { kind: 'whole', range: 700, plate: 'square10', wind: { speed: 9, clock: 8 }, zoom: 2 },
    scope: { unit: 'moa', plane: 'ffp', pattern: 'moahash' },
    play: { type: 'shot', holdOff: 0.3, aimY: 0.8, dialOff: 0 },
  },
];

interface Card {
  f: Fixture;
  w: World;
  r: CanvasRenderer;
  display: CanvasRenderingContext2D;
  buffer: HTMLCanvasElement;
  k: number;
  /** Seconds into the loop. */
  t: number;
}

const ASK = 1.4;
const FEEDBACK = 2.6;

function layAim(c: Card): void {
  const sh = c.w.shot;
  const aim = c.f.aim;
  if (aim === 'foot') {
    sh.aimX = 0;
    sh.aimY = sh.q ? -sh.q.plateH / 2 : 0;
  } else {
    sh.aimX = aim ? aim[0] : 0;
    sh.aimY = aim ? aim[1] : 0;
  }
}

function ask(c: Card): void {
  const sh = c.w.shot;
  const zoom = sh.q ? sh.zoom : null;
  fixtureShot(c.w, fixtureQuestion(c.w, c.f.q));
  if (zoom) sh.zoom = zoom;
  sh.said = emptySaid();
  c.w.events.emit('questionAsked', { kind: c.f.q.kind, items: [0] });
  c.t = 0;
}

/** One frame of a card's loop: what the shot module would do, by hand. */
function advance(c: Card, dt: number): void {
  const w = c.w;
  const sh = w.shot;
  const play = c.f.play;
  w.time += dt;
  sh.phaseT += dt;
  c.t += dt;
  if (!play || !sh.q) return;
  const flown = play.type === 'shot';
  if (sh.phase === 'ask' && c.t >= ASK) {
    if (flown) {
      const held = sh.q.steps.includes('windHold');
      if (held) {
        sh.aimX = sh.truth.wind + play.holdOff;
        sh.aimY = play.aimY;
      } else {
        sh.said.wind = sh.truth.wind + play.holdOff;
      }
      sh.dialed = sh.truth.elev + play.dialOff;
      sh.phase = 'flight';
      sh.phaseT = 0;
      w.events.emit('shotFired', { tof: sh.tof, range: sh.q.range });
    } else {
      grade(c, false, play.right, 0, 0);
    }
  } else if (sh.phase === 'flight' && sh.phaseT >= sh.tof && flown) {
    const x = play.holdOff;
    const y = (sh.q.steps.includes('windHold') ? play.aimY : 0) + play.dialOff;
    const hw = sh.q.plateW / 2;
    const hh = sh.q.plateH / 2;
    // Near enough for a fixture: the app tests the plate's real outline.
    const hit = Math.abs(x) <= hw && Math.abs(y) <= hh;
    w.events.emit('shotLanded', { hit, x, y, range: sh.q.range });
    grade(c, true, hit, x, y);
  } else if (sh.phase === 'feedback' && sh.phaseT >= FEEDBACK) {
    sh.count++;
    w.events.emit('questionOver', { right: sh.grade?.right ?? false });
    ask(c);
    layAim(c);
  }
}

function grade(c: Card, flown: boolean, right: boolean, x: number, y: number): void {
  const sh = c.w.shot;
  sh.grade = {
    right,
    items: [{ item: 0, right }],
    cause: right ? null : flown ? 'wind' : 'reading',
    flown,
    impactX: x,
    impactY: y,
    hit: flown && right,
    body: false,
    truth: sh.truth,
    said: sh.said,
  };
  sh.phase = 'feedback';
  sh.phaseT = 0;
  c.w.events.emit('questionGraded', {
    kind: c.f.q.kind,
    right,
    cause: sh.grade.cause,
    items: sh.grade.items,
    flown,
  });
}

function makeCard(f: Fixture, i: number): { card: Card; node: HTMLElement } {
  const dpr = window.devicePixelRatio || 1;
  const k = VIEW * dpr;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * k);
  canvas.height = Math.round(H * k);
  canvas.style.width = `${W * VIEW}px`;
  canvas.style.height = `${H * VIEW}px`;
  // Not pixel art: the buffer is scaled up by hand, the rest is drawn at device resolution.
  canvas.style.imageRendering = 'auto';
  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  const display = canvas.getContext('2d');
  const buffer = document.createElement('canvas');
  buffer.width = W;
  buffer.height = H;
  const bctx = buffer.getContext('2d');
  if (!display || !bctx) throw new Error('Canvas 2D unavailable');
  display.imageSmoothingEnabled = false;

  const w = createWorld({
    seed: `scope-${i}`,
    rifle: { ...DEFAULT_RIFLE, scope: f.scope ?? MIL_TREE },
  });
  scopeviewModule.init?.(w);
  const r = new CanvasRenderer(bctx);
  r.hi = { ctx: display, scale: k, x: 0, y: 0 };
  const card: Card = { f, w, r, display, buffer, k, t: 0 };
  ask(card);
  layAim(card);

  // Dragging moves the scene with the finger, so the aim goes the other way, as in the app.
  let last: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    last = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    const sh = w.shot;
    const px = imageScale(sh.zoom) * VIEW;
    const limit = SCOPE_VIEW.aimLimit / sh.zoom;
    sh.aimX = Math.max(-limit, Math.min(limit, sh.aimX - (e.clientX - last.x) / px));
    sh.aimY = Math.max(-limit, Math.min(limit, sh.aimY + (e.clientY - last.y) / px));
    last = { x: e.clientX, y: e.clientY };
  });
  const up = (): void => void (last = null);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('dblclick', () => {
    w.shot.zoom = w.shot.zoom === 1 ? 2 : 1;
    w.events.emit('zoomChanged', { zoom: w.shot.zoom });
  });

  return { card, node: el('div', { class: 'card' }, el('h3', { text: f.name }), canvas) };
}

registerGallerySection('Scope view', (root, g) => {
  root.append(
    el('div', {
      class: 'label',
      text:
        'The scope and bezel layers on a renderer with a hi-res layer, at devicePixelRatio. ' +
        'Drag to lay the reticle, double-click to flip the power. The last card has no ' +
        'hi-res layer: the pixel fallback.',
    }),
  );
  const layers = [...(scopeviewModule.layers ?? [])].sort((a, b) => a.z - b.z);
  const grid = el('div', { class: 'grid' });
  const cards = FIXTURES.map((f, i) => {
    const { card, node } = makeCard(f, i);
    grid.append(node);
    return card;
  });
  // The same layers with no hi-res layer, as a test sees them.
  const plain = makeCard(FIXTURES[2] as Fixture, 99);
  plain.card.r.hi = null;
  (plain.node.firstChild as HTMLElement).textContent = 'no hi-res layer: the pixel fallback';
  grid.append(plain.node);
  cards.push(plain.card);
  root.append(grid);

  g.animate((dt) => {
    for (const c of cards) {
      advance(c, dt);
      const ctx = c.display;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      c.r.ctx.clearRect(0, 0, W, H);
      for (const layer of layers) (layer as DrawLayer).draw(c.w, c.r, 1);
      ctx.drawImage(c.buffer, 0, 0, ctx.canvas.width, ctx.canvas.height);
    }
  });
});
