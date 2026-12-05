import '../../src/art';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { createGame } from '../../src/game/game';
import { MODULES } from '../../src/game/modules';
import { startRun } from '../../src/game/lesson';
import { WORLD_H, WORLD_W } from '../../src/sim/types';
import { dopeBot } from '../../tests/sim/bots';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const DT = 1 / 60;

// The whole game running outside the app, played by the dope bot. Feature tickets add
// sections like this for their own module in isolation.
registerGallerySection('Game (bot)', (root, g) => {
  const game = createGame({ seed: 'gallery', lessonId: 'match', modules: MODULES });
  const bot = dopeBot();
  startRun(game.world, 0);
  bot.start(game.world);
  const { canvas, ctx } = pixelCanvas(WORLD_W, WORLD_H, Math.min(g.zoom, 2));
  const r = new CanvasRenderer(ctx);
  let acc = 0;
  g.animate((dt) => {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      acc -= DT;
      bot.decide(game.world);
      game.step(DT);
    }
    game.render(r, acc / DT);
  });
  root.append(el('div', { class: 'card' }, canvas));
});
