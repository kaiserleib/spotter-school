import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { Fx, RAMP } from '../../src/gfx/fx';
import { DUSK } from '../../src/gfx/palette';
import { WORLD_H, WORLD_W } from '../../src/sim/types';
import { createWorld, type World } from '../../src/sim/world';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const DT = 1 / 60;

/** Each button fires what a gameplay module would; `n` counts presses to vary them. */
const ACTIONS: readonly (readonly [string, (w: World, fx: Fx, n: number) => void])[] = [
  ['sparks', (_w, fx) => fx.sparks(6, 120, 116, -Math.PI / 2, Math.PI, RAMP.white, 70)],
  ['gold sparks', (_w, fx) => fx.sparks(12, 120, 116, Math.PI / 2, 0.8, RAMP.gold, 110)],
  ['ring', (_w, fx) => fx.ring(120, 116, RAMP.gold, 2, 60, 0.25)],
  ['shards', (_w, fx) => fx.shards(6, 120, 116, RAMP.steel)],
  [
    'xp',
    (w, _fx, n) =>
      w.events.emit('scoreChanged', { score: 0, delta: [2, 5, 10][n % 3]!, x: 120, y: 160 }),
  ],
  ['shake', (w) => w.events.emit('shake', { mag: 3, dur: 0.5 })],
  ['toast', (w, _fx, n) => w.events.emit('toast', { text: `TOAST ${n + 1}` })],
];

registerGallerySection('FX', (root, g) => {
  root.append(
    el('p', {
      class: 'label',
      text: "The generic fx, fired by hand (the app's own reactions are under Juice). Shake moves the whole playfield; toasts stay put.",
    }),
  );
  const w = createWorld({ seed: 'gallery' });
  // Hitstop and haptics are left out: the gallery has no loop to freeze.
  const fx = new Fx({ haptic: () => {}, hitstop: () => {} });
  fx.attach(w);

  const bar = el('div', { class: 'grid' });
  ACTIONS.forEach(([name, fire]) => {
    let n = 0;
    const b = el('button', { text: name });
    b.addEventListener('click', () => fire(w, fx, n++));
    bar.append(b);
  });

  const { canvas, ctx } = pixelCanvas(WORLD_W, WORLD_H, g.zoom, DUSK.dark);
  const r = new CanvasRenderer(ctx);
  let acc = 0;
  g.animate((dt) => {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      acc -= DT;
      w.time += DT;
      fx.update(DT);
    }
    ctx.fillStyle = DUSK.dark;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    r.shakeX = fx.shake.x;
    r.shakeY = fx.shake.y;
    // Faint lattice so the shake can be seen.
    for (let y = 28; y < WORLD_H; y += 48) r.rect(0, y, WORLD_W, 1, DUSK.base);
    for (let x = 0; x < WORLD_W; x += 40) r.rect(x, 0, 1, WORLD_H, DUSK.base);
    fx.draw(r, acc / DT);
    r.shakeX = 0;
    r.shakeY = 0;
    fx.drawOverlay(r);
  });
  root.append(bar, canvas);
});
