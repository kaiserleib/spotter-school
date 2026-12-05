// PLACEHOLDER GAME sprites. The first build wave deletes this file. It shows the
// pattern: string grids, one palette char per pixel, a ramp per material, 2-frame
// animation, and the id prefix (`ph_`) that tests/ids.test.ts audits.
import { CYAN, STEEL, WHITE, YELLOW } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { rampPal } from './grid';

defineSprite('ph_player', {
  palette: rampPal(CYAN, WHITE),
  frames: [
    `
    .....oo.....
    ....ohho....
    ....olbo....
    ...ohlbdo...
    ...olbbdo...
    .oohlwwbdoo.
    ohlllwwbbbdo
    olbbbbbbbddo
    obbdobbodbdo
    .oo.oddo.oo.
    ....o..o....
    ............`,
    `
    .....oo.....
    ....ohho....
    ....olbo....
    ...ohlbdo...
    ...olbbdo...
    .oohlwwbdoo.
    ohlllwwbbbdo
    olbbbbbbbddo
    obbdobbodbdo
    .oo.oddo.oo.
    ....oddo....
    .....oo.....`,
  ],
});

defineSprite('ph_star', {
  palette: rampPal(YELLOW, WHITE),
  frames: [
    `
    .....oo.....
    ....ohho....
    ....ohlo....
    ooooohlooooo
    ohhhhllbbbbo
    .olllllbbbo.
    ..olllbbbo..
    ..olbbbbdo..
    .olbbodbbdo.
    .obboo.obdo.
    oboo....oodo
    oo........oo`,
    `
    .....oo.....
    ....owwo....
    ....owho....
    ooooowhooooo
    owwwwhhllllo
    .ohhhhhlllo.
    ..ohhhlllo..
    ..ohllllbo..
    .ohllobllbo.
    .ollo..olbo.
    oloo....oobo
    oo........oo`,
  ],
});

defineSprite('ph_rock', {
  palette: rampPal(STEEL, WHITE),
  frames: [
    `
    ....oooo....
    ..oohllloo..
    .ohhllbbbdo.
    .ohlbbbbddo.
    ohllbbdbbddo
    olbbbddbbbdo
    olbbdbbbbddo
    obbbbbbdbddo
    .obdbbbbddo.
    .obbddbdddo.
    ..ooddddoo..
    ....oooo....`,
  ],
});
