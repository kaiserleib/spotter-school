// HUD and menu icons.
import {
  ALERT,
  CHROME,
  DUSK,
  GOLD,
  INK,
  OKAY,
  PAPER,
  PINK,
  PLATE,
  RUST,
  SKY,
  WHITE,
} from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { rampPal } from './grid';
import { at, erode, mask, render } from './kit';

// Still drawn by the scaffold's HUD and the app-icon stand-in until T18 and T25 replace them.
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

defineSprite('icon_tick', {
  palette: rampPal(OKAY),
  frames: [
    `
    .........
    .......o.
    ......olo
    .o...olo.
    obo.obo..
    .obobo...
    ..obo....
    ...o.....
    .........`,
  ],
});

defineSprite('icon_cross', {
  palette: rampPal(ALERT),
  frames: [
    `
    .o.....o.
    olo...olo
    .olo.obo.
    ..olobo..
    ...obo...
    ..obobo..
    .obo.obo.
    obo...obo
    .o.....o.`,
  ],
});

// Miss pips: an empty socket, then the hi-vis orange.
const pip = mask(9, 9, (x, y) => (x - 4) ** 2 + (y - 4) ** 2 <= 20);
const pipInner = erode(pip);
defineSprite('icon_strike', {
  palette: { ...rampPal(ALERT), g: DUSK.light, k: DUSK.outline },
  frames: [
    render(pip, (x, y) => (at(pipInner, x, y) ? 'k' : 'g')),
    render(pip, (x, y) => {
      if (!at(pipInner, x, y)) return 'o';
      const v = x - 4 + (y - 4);
      if (x === 2 && y === 2) return 'h';
      return v < -2 ? 'l' : v > 3 ? 'd' : 'b';
    }),
  ],
});

defineSprite('icon_flame', {
  palette: { o: RUST.outline, r: RUST.base, y: GOLD.base, h: GOLD.hot },
  frames: [
    `
    ....o....
    ...oro...
    ...orro..
    ..orrro..
    .orryrro.
    .oryyyro.
    orryhyrro
    oryyhyyro
    oryhhhyro
    .oryhyro.
    ..ooooo..`,
    `
    .....o...
    ....oro..
    ...orro..
    ...orrro.
    ..orryro.
    .orryyro.
    orryyhrro
    oryyhhyro
    oryhhhyro
    .oryhyro.
    ..ooooo..`,
  ],
});

defineSprite('icon_lock', {
  palette: { ...rampPal(GOLD), s: PLATE.base },
  frames: [
    `
    ..sss..
    .s...s.
    .s...s.
    ooooooo
    olllbdo
    olbobdo
    olbobdo
    obbbddo
    ooooooo`,
  ],
});

defineSprite('icon_card', {
  palette: { o: PAPER.outline, l: PAPER.light, d: PAPER.dark, r: RUST.base, k: INK },
  frames: [
    `
    oooooooooooo
    orrrrrrrrrro
    ollllllllllo
    olkklkklkklo
    ollllllllllo
    olkklkklkklo
    ollllllllllo
    olkklkklkklo
    oldddddddddo
    oooooooooooo`,
  ],
});

defineSprite('icon_snow', {
  palette: { h: SKY.hot, l: SKY.light },
  frames: [
    `
    ....h....
    .l.hhh.l.
    ..l.h.l..
    .h.lhl.h.
    hhhhlhhhh
    .h.lhl.h.
    ..l.h.l..
    .l.hhh.l.
    ....h....`,
  ],
});
