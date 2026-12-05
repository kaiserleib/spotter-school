// Glyphs for the pad's named keys. Paper keys carry INK glyphs; ENTER and SEND sit on a
// rust key, so theirs are in the key's own text colour.
import { INK, PAPER } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';

const ON_PAPER = { k: INK };
const ON_RUST = { k: PAPER.hot };

defineSprite('key_back', {
  palette: ON_PAPER,
  frames: [
    `
    ...........
    ...kkkkkkkk
    ..kk......k
    .kk..k.k..k
    kk....k...k
    .kk..k.k..k
    ..kk......k
    ...kkkkkkkk
    ...........`,
  ],
});

defineSprite('key_enter', {
  palette: ON_RUST,
  frames: [
    `
    ...........
    .........kk
    .........kk
    ...k.....kk
    ..kk.....kk
    .kkkkkkkkkk
    ..kk.......
    ...k.......
    ...........`,
  ],
});

// SEND is the word for firing the shot: a cartridge.
defineSprite('key_send', {
  palette: ON_RUST,
  frames: [
    `
    ...........
    ...........
    kkkkkkk....
    k.kkkkkkkk.
    k.kkkkkkkkk
    k.kkkkkkkk.
    kkkkkkk....
    ...........
    ...........`,
  ],
});

defineSprite('key_card', {
  palette: ON_PAPER,
  frames: [
    `
    .kkkkkkkkk.
    .k.......k.
    .k.kk.kk.k.
    .k.......k.
    .k.kk.kk.k.
    .k.......k.
    .k.kk.kk.k.
    .k.......k.
    .kkkkkkkkk.`,
  ],
});

defineSprite('key_zoom', {
  palette: ON_PAPER,
  frames: [
    `
    ..kkkk.....
    .k....k....
    k...k..k...
    k..kkk.k...
    k...k..k...
    .k....k....
    ..kkkkkk...
    .......kk..
    ........kk.`,
  ],
});
