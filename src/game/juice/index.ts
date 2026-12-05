// The app's own effects on top of the generic fx: the IMPACT and MISS marks, ticks on the
// entry line, the cease-fire dim, mastered toasts, stage sparks, the patch drop. Presentation
// only: it listens to events, never writes the world, and emits nothing but `shake`,
// `haptic`, `toast` and `sfx`.
import type { GameModule } from '../module';
import { initJuice, juiceLayers, juiceSystem } from './juice';

export {
  CEASE_DIM,
  CEASE_TIME,
  CEASE_X,
  CEASE_Y,
  CEASE_Z,
  HIT_HOLD,
  HIT_POP,
  HIT_SPARKS,
  MARKS_Z,
  MARK_X,
  MARK_Y,
  MISS_POP,
  PATCH_SCALE,
  PATCH_TIME,
  PATCH_X,
  PATCH_Y,
  ROW_BOTTOM,
  ROW_TOP,
  STAGE_SPARKS,
  TICK_POP,
  TICK_TIME,
  TICK_X,
  TICK_Y,
  ceaseAlpha,
  clearPatch,
  drawPatchDrop,
  dropPatch,
  juiceFor,
  patchFall,
  popScale,
  type Juice,
} from './juice';

export const juiceModule: GameModule = {
  name: 'juice',
  init: initJuice,
  systems: [juiceSystem],
  layers: juiceLayers,
};
