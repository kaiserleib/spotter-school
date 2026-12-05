// STUB (T14 fills this): the view through the scope, on the hi-res layer: the range, the
// plate, the reticle, the trace, the impact and the swinging plate. Presentation only.
import { SCOPE_VIEW } from '../../content/grading';
import { DUSK, SKY } from '../../gfx/palette';
import type { DrawLayer } from '../../sim/world';
import type { GameModule } from '../module';

const stand: DrawLayer = {
  name: 'scope',
  z: 0,
  draw(_w, r) {
    r.rect(0, 0, r.width, r.height, DUSK.dark);
    r.circle(SCOPE_VIEW.cx, SCOPE_VIEW.cy, SCOPE_VIEW.r, SKY.dark);
  },
};

export const scopeviewModule: GameModule = { name: 'scopeview', layers: [stand] };
