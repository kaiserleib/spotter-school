// HUD and menu icons.
import { CHROME, PINK, WHITE } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { rampPal } from './grid';

defineSprite('icon_life', {
  palette: rampPal(PINK, WHITE),
  frames: [
    `
    .oo.oo.
    olhobbo
    ohlbbbo
    obbbbdo
    .obbdo.
    ..odo..
    ...o...`,
  ],
});

defineSprite('icon_pause', {
  palette: rampPal(CHROME, WHITE),
  frames: [
    `
    ooo.ooo
    ohl.ohl
    olb.olb
    olb.olb
    olb.olb
    obd.obd
    ooo.ooo`,
  ],
});
