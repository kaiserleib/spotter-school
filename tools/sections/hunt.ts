// The Hunt through the scope: real games with only the shot and the scope view, each
// played by hand to one moment of a hunt shot and left there (the ones in flight and in
// feedback loop). Card open and shut, mil and MOA, low and high power.
import '../../src/art';
import type { AnimalId } from '../../src/content/animals';
import { DEFAULT_RIFLE } from '../../src/content/loads';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { createGame, type Game } from '../../src/game/game';
import { fixtureQuestion, scopeviewModule } from '../../src/game/scopeview';
import { askQuestion, impactOnAnimal, shotModule, truthOf, vitalMils } from '../../src/game/shot';
import { layAim, tick, type } from '../../src/game/shot/testkit';
import { vitalCentreX, vitalCentreY } from '../../src/optics';
import type { Question, Scope, WindCall } from '../../src/sim/types';
import type { DrawLayer } from '../../src/sim/world';
import { el, registerGallerySection } from '../galleryRegistry';

const W = 240;
const H = 222;
const VIEW = 1.625;
const DT = 1 / 60;

const MIL: Scope = { unit: 'mil', plane: 'ffp', pattern: 'miltree' };
const MOA: Scope = { unit: 'moa', plane: 'ffp', pattern: 'moatree' };

type Moment = 'range' | 'hold' | 'flight' | 'vital' | 'body' | 'miss' | 'chest';

interface Fixture {
  name: string;
  moment: Moment;
  animal: AnimalId;
  range: number;
  /** Card open (`hunt-open`: bracket and faint vitals) or shut (`hunt-test`). */
  open: boolean;
  scope?: Scope;
  zoom?: 1 | 2;
  facing?: -1 | 1;
  wind?: WindCall;
}

const FIXTURES: Fixture[] = [
  {
    name: 'ask range · card open: chest bracket, faint vitals · elk 300 yd',
    moment: 'range',
    animal: 'elk',
    range: 300,
    open: true,
  },
  {
    name: 'ask range · card shut: neither · elk 300 yd',
    moment: 'range',
    animal: 'elk',
    range: 300,
    open: false,
  },
  {
    name: 'ask range · HIGH · pronghorn 400 yd, facing left',
    moment: 'range',
    animal: 'pronghorn',
    range: 400,
    open: true,
    zoom: 2,
    facing: -1,
  },
  {
    name: 'ask range · MOA TREE · mule deer 250 yd',
    moment: 'range',
    animal: 'muledeer',
    range: 250,
    open: true,
    scope: MOA,
  },
  {
    name: 'hold · card open · whitetail 350 yd, 6 mph from 3',
    moment: 'hold',
    animal: 'whitetail',
    range: 350,
    open: true,
    wind: { speed: 6, clock: 3 },
  },
  {
    name: 'hold · card shut · HIGH · whitetail 300 yd',
    moment: 'hold',
    animal: 'whitetail',
    range: 300,
    open: false,
    zoom: 2,
  },
  {
    name: 'hold · MOA TREE · elk 500 yd, 5 mph from 9',
    moment: 'hold',
    animal: 'elk',
    range: 500,
    open: false,
    scope: MOA,
    wind: { speed: 5, clock: 9 },
  },
  {
    name: 'in flight (loops) · elk 550 yd',
    moment: 'flight',
    animal: 'elk',
    range: 550,
    open: false,
  },
  {
    name: 'vital hit (loops) · mule deer 400 yd',
    moment: 'vital',
    animal: 'muledeer',
    range: 400,
    open: false,
  },
  {
    name: 'vital hit (loops) · HIGH · MOA · pronghorn 300 yd',
    moment: 'vital',
    animal: 'pronghorn',
    range: 300,
    open: false,
    zoom: 2,
    scope: MOA,
  },
  {
    name: 'body hit (loops): on the animal, outside the vitals · elk 250 yd',
    moment: 'body',
    animal: 'elk',
    range: 250,
    open: false,
  },
  {
    name: 'clean miss (loops): over its back · whitetail 300 yd',
    moment: 'miss',
    animal: 'whitetail',
    range: 300,
    open: false,
  },
  {
    name: 'held on the chest, no hold-over (loops): low · elk 550 yd',
    moment: 'chest',
    animal: 'elk',
    range: 550,
    open: false,
  },
];

interface Card {
  f: Fixture;
  game: Game;
  r: CanvasRenderer;
  display: CanvasRenderingContext2D;
  buffer: HTMLCanvasElement;
}

/** Where the reticle is laid for this moment, mils from the vital zone. */
function aimFor(f: Fixture, q: Question, holdX: number, holdY: number): [number, number] {
  const r = vitalMils(q);
  if (f.moment === 'body') {
    // The nearest point of the outline a little outside the vital zone.
    for (let a = 0; a < 16; a++) {
      const x = Math.cos((a * Math.PI) / 8) * r * 1.3;
      const y = Math.sin((a * Math.PI) / 8) * r * 1.3;
      if (impactOnAnimal(q, x, y)) return [holdX + x, holdY + y];
    }
  }
  if (f.moment === 'miss') {
    let y = r;
    while (impactOnAnimal(q, 0, y)) y += 0.1;
    return [holdX, holdY + y + 0.3];
  }
  if (f.moment === 'chest') {
    // The middle of the chest line, with nothing held over.
    return [-vitalCentreX(f.animal, q.facing) * q.plateH, -vitalCentreY(f.animal) * q.plateH];
  }
  return [holdX, holdY];
}

/** Plays the card's shot from the top to its moment. */
function stage(c: Card): void {
  const { f, game } = c;
  const w = game.world;
  const q = fixtureQuestion(w, {
    kind: 'hunt',
    range: f.range,
    animal: f.animal,
    facing: f.facing,
    wind: f.wind,
    zoom: f.zoom,
  });
  askQuestion(w, q);
  if (f.moment === 'range') return;
  type(game, String(f.range));
  tick(game, 'enter');
  const t = truthOf(q, w.solver, w.rifle);
  const [x, y] = aimFor(f, q, t.holdX, t.holdY);
  layAim(game, x, y);
  if (f.moment === 'hold') return;
  tick(game, 'enter');
}

function advance(c: Card): void {
  const sh = c.game.world.shot;
  const moving = sh.phase === 'flight' || sh.phase === 'feedback';
  if (c.f.moment === 'range' || c.f.moment === 'hold' || !moving) {
    // Standing on a question: only the view's own clock runs (mirage, flag).
    if (sh.phase === 'idle') stage(c);
    else c.game.world.time += DT;
    return;
  }
  tick(c.game);
  if (c.game.world.shot.phase === 'feedback' && c.game.world.shot.phaseT > 2.6) stage(c);
}

function makeCard(f: Fixture, i: number): { card: Card; node: HTMLElement } {
  const dpr = window.devicePixelRatio || 1;
  const k = VIEW * dpr;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * k);
  canvas.height = Math.round(H * k);
  canvas.style.width = `${W * VIEW}px`;
  canvas.style.height = `${H * VIEW}px`;
  canvas.style.imageRendering = 'auto';
  const display = canvas.getContext('2d');
  const buffer = document.createElement('canvas');
  buffer.width = W;
  buffer.height = H;
  const bctx = buffer.getContext('2d');
  if (!display || !bctx) throw new Error('Canvas 2D unavailable');
  display.imageSmoothingEnabled = false;
  const game = createGame({
    seed: `hunt-${i}`,
    lessonId: f.open ? 'hunt-open' : 'hunt-test',
    rifle: { ...DEFAULT_RIFLE, scope: f.scope ?? MIL },
    modules: [shotModule, scopeviewModule],
  });
  const r = new CanvasRenderer(bctx);
  r.hi = { ctx: display, scale: k, x: 0, y: 0 };
  const card: Card = { f, game, r, display, buffer };
  stage(card);
  return { card, node: el('div', { class: 'card' }, el('h3', { text: f.name }), canvas) };
}

registerGallerySection('Hunt', (root, g) => {
  root.append(
    el('div', {
      class: 'label',
      text:
        'A hunt shot at each step, played by the real shot module: ask range, hold, in ' +
        'flight, a vital hit, a body hit, a clean miss. The animal stands as it stood ' +
        'whatever happened; the only mark is the small dark dot a plate gets.',
    }),
  );
  const layers = [...(scopeviewModule.layers ?? [])].sort((a, b) => a.z - b.z);
  const grid = el('div', { class: 'grid' });
  const cards = FIXTURES.map((f, i) => {
    const { card, node } = makeCard(f, i);
    grid.append(node);
    return card;
  });
  root.append(grid);
  let acc = 0;
  g.animate((dt) => {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      for (const c of cards) advance(c);
      acc -= DT;
    }
    for (const c of cards) {
      const ctx = c.display;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      c.r.ctx.clearRect(0, 0, W, H);
      for (const layer of layers) (layer as DrawLayer).draw(c.game.world, c.r, 1);
      ctx.drawImage(c.buffer, 0, 0, ctx.canvas.width, ctx.canvas.height);
    }
  });
});
