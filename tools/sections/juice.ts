import '../../src/art';
import type { GameEvents } from '../../src/engine/events';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { fxModule } from '../../src/gfx/fx';
import { DUSK, PAPER, PLATE, SAND, SHELL, SKY } from '../../src/gfx/palette';
import type { Renderer } from '../../src/gfx/renderer';
import { createGame } from '../../src/game/game';
import { clearPatch, dropPatch, juiceModule } from '../../src/game/juice';
import { WORLD_H, WORLD_W } from '../../src/sim/types';
import type { World } from '../../src/sim/world';
import { ENTRY_LINE_Y, drawEntryLine, drawPad, padLayout, type PadState } from '../../src/ui/pad';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const DT = 1 / 60;

const GRADED: GameEvents['questionGraded'] = {
  kind: 'read',
  right: true,
  cause: null,
  items: [],
  flown: false,
};

/** Each button fires the events the shot and the director would; `n` counts presses. */
const ACTIONS: readonly (readonly [string, (w: World, n: number) => void])[] = [
  ['shotFired', (w) => w.events.emit('shotFired', { tof: 0.8, range: 500 })],
  ['hit', (w) => w.events.emit('shotLanded', { hit: true, x: 0, y: 0, range: 500 })],
  ['miss', (w) => w.events.emit('shotLanded', { hit: false, x: 0.8, y: -0.3, range: 500 })],
  [
    'next step',
    (w) => {
      w.events.emit('questionAsked', { kind: 'dope', items: [0] });
      w.events.emit('stepAsked', { step: 'elev', index: 0 });
    },
  ],
  ['no shot: right', (w) => w.events.emit('questionGraded', GRADED)],
  [
    'no shot: wrong',
    (w) => w.events.emit('questionGraded', { ...GRADED, right: false, cause: 'reading' }),
  ],
  [
    'promoted',
    (w) => w.events.emit('itemGraded', { item: 0, right: true, credit: true, from: 2, to: 3 }),
  ],
  [
    'mastered',
    (w) => w.events.emit('itemGraded', { item: 0, right: true, credit: true, from: 4, to: 5 }),
  ],
  ['stage', (w) => w.events.emit('stageOver', { n: 1, hits: 6, shots: 8, clean: false })],
  ['clean stage', (w) => w.events.emit('stageOver', { n: 1, hits: 8, shots: 8, clean: true })],
  ['cease fire', (w) => w.events.emit('ceaseFire', {})],
  ['patch', (w, n) => dropPatch(w, (n % 10) + 1)],
  [
    'reset',
    (w) => {
      clearPatch(w);
      w.events.emit('runStarted', { time: 0 });
    },
  ],
];

/** A stand-in for the string's screen, so each effect is seen where it lands. */
function drawScreen(r: Renderer, keys: ReturnType<typeof padLayout>, pad: PadState): void {
  r.rect(-4, -4, WORLD_W + 8, WORLD_H + 8, DUSK.dark);
  r.circle(120, 116, 96, SKY.base, true);
  r.rect(24, 130, 192, 1, SAND.dark);
  r.circle(120, 116, 10, PLATE.base, true);
  r.circle(120, 116, 96, DUSK.outline, false);
  r.rect(2, 214, 36, 36, SHELL.base);
  r.rect(42, 214, 196, 36, PAPER.base);
  r.text('MIRAGE AND HIS BUBBLE', 48, 228, { color: DUSK.outline, shadow: false, font: 'small' });
  drawEntryLine(r, ENTRY_LINE_Y, 'ELEV', '3.4', { suffix: 'MIL' });
  drawPad(r, keys, pad);
}

registerGallerySection('Juice', (root, g) => {
  root.append(
    el('p', {
      class: 'label',
      text: 'The app\'s own effects, fired by hand over a stand-in for the string\'s screen. "miss" holds until "next step"; "cease fire" and "patch" hold until "reset". Sounds and haptics are listed as they are asked for.',
    }),
  );
  const game = createGame({ seed: 'gallery', modules: [fxModule, juiceModule] });
  const w = game.world;
  const said = el('p', { class: 'label', text: 'events: —' });
  const recent: string[] = [];
  const say = (s: string): void => {
    recent.push(s);
    if (recent.length > 6) recent.shift();
    said.textContent = `events: ${recent.join(' · ')}`;
  };
  w.events.on('sfx', (p) => say(`sfx ${p.id}${p.delay ? ` +${p.delay}s` : ''}`));
  w.events.on('haptic', (p) => say(`haptic ${p.kind}`));
  w.events.on('shake', (p) => say(`shake ${p.mag}/${p.dur}`));
  w.events.on('toast', (p) => say(`toast ${p.text}`));

  const bar = el('div', { class: 'grid' });
  ACTIONS.forEach(([name, fire]) => {
    let n = 0;
    const b = el('button', { text: name });
    b.addEventListener('click', () => fire(w, n++));
    bar.append(b);
  });

  const keys = padLayout({ type: 'number' });
  const pad: PadState = { pressed: null, disabled: new Set(), side: 0, enterLabel: 'ENTER' };
  const { canvas, ctx } = pixelCanvas(WORLD_W, WORLD_H, Math.min(g.zoom, 2), DUSK.dark);
  const r = new CanvasRenderer(ctx);
  // The layers draw in z order; the screen goes in after the shake is set (z −1) and
  // before anything else, where the scope's own layer (z 0) paints in the app.
  const layers = [
    ...(fxModule.layers ?? []),
    ...(juiceModule.layers ?? []),
    { name: 'screen', z: 0, draw: () => drawScreen(r, keys, pad) },
  ].sort((a, b) => a.z - b.z);
  let acc = 0;
  g.animate((dt) => {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      acc -= DT;
      game.step(DT);
    }
    for (const l of layers) l.draw(w, r, acc / DT);
  });
  root.append(bar, said, el('div', { class: 'card' }, canvas));
});
