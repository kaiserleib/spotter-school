// The view through the scope: the range, the plate, the reticle, the trace and the
// impact at full device resolution inside the scope's circle, with the pixel-art mat and
// bezel around it. Presentation only: it reads the world and writes nothing in it.
import type { DrawLayer } from '../../sim/world';
import type { GameModule } from '../module';
import { drawBezel, drawScope } from './draw';
import { initState } from './state';

export { fixtureQuestion, fixtureShot, type FixtureOpts } from './fixtures';
export { chestBracketShown, vitalsLook } from './draw';
export {
  animalExtent,
  createLayout,
  imageScale,
  layoutScene,
  type AnimalExtent,
  type SceneLayout,
} from './geometry';
export { viewState } from './state';

const scope: DrawLayer = { name: 'scope', z: 0, draw: drawScope };
const bezel: DrawLayer = { name: 'bezel', z: 10, draw: drawBezel };

export const scopeviewModule: GameModule = {
  name: 'scopeview',
  init: initState,
  layers: [scope, bezel],
};
