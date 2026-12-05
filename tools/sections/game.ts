import '../../src/art';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { createGame } from '../../src/game/game';
import { hudModule } from '../../src/game/hud';
import { SIM_MODULES } from '../../src/game/modules';
import { startRun } from '../../src/game/placeholder';
import { fxModule } from '../../src/gfx/fx';
import { WORLD_H, WORLD_W } from '../../src/sim/types';
import { godBot } from '../../tests/sim/bots';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const DT = 1 / 60;

// PLACEHOLDER: the sim, fx and HUD running outside the app, flown by the test bot.
// Feature tickets add sections like this for their own module in isolation.
registerGallerySection('Game (bot)', (root, g) => {
  const game = createGame({ seed: 'gallery', modules: [...SIM_MODULES, fxModule, hudModule] });
  const bot = godBot();
  startRun(game.world, 45);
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
