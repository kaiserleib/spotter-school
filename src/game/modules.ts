import { fxModule } from '../gfx/fx';
import { inputModule } from '../input';
import { hudModule } from './hud';
import type { GameModule } from './module';
import { placeholderModule } from './placeholder';

/**
 * The simulation, in system order. Headless runs (tests, bots) use exactly these
 * and write `world.input` themselves. A feature ticket adds its module here once.
 */
export const SIM_MODULES: readonly GameModule[] = [placeholderModule];

/** The game as played: input first, presentation after the sim. */
export const MODULES: readonly GameModule[] = [inputModule, ...SIM_MODULES, fxModule, hudModule];
