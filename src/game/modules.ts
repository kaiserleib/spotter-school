import { fxModule } from '../gfx/fx';
import { cardviewModule } from './cardview';
import { hudModule } from './hud';
import { juiceModule } from './juice';
import { lessonModule } from './lesson';
import { mirageModule } from './mirage';
import type { GameModule } from './module';
import { padModule } from './pad';
import { scopeviewModule } from './scopeview';
import { shotModule } from './shot';

/**
 * The simulation, in system order: the director reads the press first (the card, pacing,
 * the next question), then the shot takes the answer. Headless runs (tests, bots) use
 * exactly these and write `world.input` themselves.
 */
export const SIM_MODULES: readonly GameModule[] = [lessonModule, shotModule];

/** The app as used: presentation after the sim. GameScene writes `world.input`. */
export const MODULES: readonly GameModule[] = [
  ...SIM_MODULES,
  scopeviewModule,
  mirageModule,
  cardviewModule,
  padModule,
  fxModule,
  juiceModule,
  hudModule,
];
