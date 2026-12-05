// The menu's dawn range: two hill layers and a berm that tile across the screen, the set
// dressing that stands on the berm, and the wind flag.
import { mix, PLATE, RUST, SAGE, SAND, SHADE } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { paint, rampPal } from './grid';
import { at, erode, hash, mask, render } from './kit';

const W = 240;
const TAU = Math.PI * 2;

/** A sine that fits `k` whole times into the layer's width, so the layer meets itself. */
const wave = (x: number, k: number, phase: number) => Math.sin((TAU * k * x) / W + phase);
const wrap = (x: number) => ((x % W) + W) % W;

/** Paints a silhouette from its skyline. `l` is the lit rim, `b` the body, `d` shadow. */
function ridge(
  h: number,
  top: (x: number) => number,
  body: (x: number, depth: number, slope: number) => string,
): string {
  const tops: number[] = [];
  for (let x = 0; x < W; x++) tops.push(Math.max(0, Math.min(h - 3, Math.round(top(x)))));
  const t = (x: number) => tops[wrap(x)] as number;
  return paint(W, h, (x, y) => {
    const depth = y - t(x);
    if (depth < 0) return '.';
    // Positive where the ground falls away to the right, which is the side the light misses.
    const slope = t(x + 2) - t(x - 2);
    if (depth === 0) return slope > 0 ? 'b' : 'l';
    return body(x, depth, slope);
  });
}

// Far hills: soft and rolling, kept low in contrast so they sit behind everything.
defineSprite('range_hills_far', {
  palette: { l: SAGE.base, b: SAGE.dark, d: mix(SAGE.dark, SAGE.outline, 0.5) },
  anchor: 'bottom',
  frames: [
    ridge(
      40,
      (x) => 20 - 8 * wave(x, 2, 0.6) - 5 * wave(x, 5, 2.1) - 2.5 * wave(x, 11, 4) - wave(x, 23, 1),
      (x, depth, slope) => {
        if (slope > 1 && depth < 5 + hash(x, 0, 1) * 6) return 'd';
        if (slope < -1 && depth === 1) return 'l';
        return 'b';
      },
    ),
  ],
});

// Near hills: rust mesas. The clamp flattens the crests into table tops with steep sides.
defineSprite('range_hills_near', {
  palette: { l: RUST.base, b: RUST.dark, d: RUST.outline },
  anchor: 'bottom',
  frames: [
    ridge(
      40,
      (x) => {
        const mesa = Math.max(0, Math.min(13, 26 * (wave(x, 2, 1.3) + 0.6 * wave(x, 5, 0.2))));
        return 30 - 3 * wave(x, 3, 2.5) - mesa - (hash(x >> 1, 7, 2) < 0.3 ? 1 : 0);
      },
      (x, depth, slope) => {
        if (slope > 2 && depth < 10) return 'd';
        if (slope < -2 && depth < 3) return 'l';
        // Strata: broken dark lines every few rows down the faces.
        if (depth % 5 === 3 && depth < 16 && hash(x >> 2, depth, 3) < 0.55) return 'd';
        return 'b';
      },
    ),
  ],
});

// The berm: bulldozed sand, lit along its crest and stony below.
defineSprite('range_berm', {
  palette: { h: SAND.light, l: SAND.base, b: SAND.dark, d: SAND.outline, s: SHADE },
  anchor: 'bottom',
  frames: [
    ridge(
      24,
      (x) => 5 - 2.5 * wave(x, 1, 0.4) - 1.5 * wave(x, 4, 2) - 0.8 * wave(x, 9, 5),
      (x, depth) => {
        const n = hash(x, depth, 4);
        if (depth === 1) return n < 0.25 ? 'h' : 'l';
        if (depth === 2) return n < 0.5 ? 'l' : 'b';
        if (n < 0.05) return 'd';
        if (n > 0.97) return 'l';
        // Tyre-track streaks, a few pixels long.
        if (depth % 6 === 0 && hash(x >> 3, depth, 5) < 0.4) return 'd';
        if (depth > 17 && (x + depth) % 2 === 0 && n < 0.2 + (depth - 17) * 0.1) return 's';
        return 'b';
      },
    ),
  ],
});

defineSprite('range_cactus', {
  palette: rampPal(SAGE),
  anchor: 'bottom',
  frames: [
    `
    ......oooo......
    .....olbbdo.....
    .....ohbbdo.....
    .....olbbdo.....
    .ooo.olbbdo.....
    olbdoolbbdo.....
    ohbdoolbbdo.ooo.
    olbdoolbbdoolbdo
    olbdoolbbdoohbdo
    olbbbbbbbdoolbdo
    .odddbbbbdoolbdo
    ..ooolbbbbbbbbdo
    .....olbbbddddo.
    .....olbbdoooo..
    .....olbbdo.....
    .....ohbbdo.....
    .....olbbdo.....
    .....olbbdo.....
    .....olbbdo.....
    .....olbbdo.....
    .....ohbbdo.....
    .....olbbdo.....
    .....olbbdo.....
    .....olbbdo.....`,
  ],
});

// Two boulders leaning together.
const rock = mask(16, 12, (x, y) => {
  const a = ((x - 6) / 6.6) ** 2 + ((y - 11.5) / 11) ** 2 <= 1;
  const b = ((x - 11.5) / 4.6) ** 2 + ((y - 11.5) / 6.8) ** 2 <= 1;
  return a || b;
});
const rockInner = erode(rock);
defineSprite('range_rock', {
  palette: rampPal(RUST),
  anchor: 'bottom',
  frames: [
    render(rock, (x, y) => {
      if (!at(rockInner, x, y) && y < 11) return 'o';
      if (x === 0 || x === 15) return 'o';
      const v = (x - (x > 10 ? 11 : 5)) * 0.7 + (y - 6);
      if (x === 10 && y > 6) return 'd';
      if (v < -3.5) return 'h';
      if (v < -1) return 'l';
      return v < 3 ? 'b' : 'd';
    }),
  ],
});

// A target stand: a rust frame with a square of white steel hung on chain.
defineSprite('range_stand', {
  palette: {
    o: RUST.outline,
    r: RUST.base,
    d: RUST.dark,
    c: PLATE.dark,
    q: PLATE.outline,
    w: PLATE.light,
    h: PLATE.hot,
    s: PLATE.base,
  },
  anchor: 'bottom',
  frames: [
    `
    oooooooooooo
    orrrrrrrrrdo
    oooooooooooo
    ro..c..c..ro
    ro..c..c..ro
    ro.qqqqqq.ro
    ro.qhwwsq.ro
    ro.qwwwsq.ro
    ro.qwwwsq.ro
    ro.qwwwsq.ro
    ro.qssssq.ro
    ro.qqqqqq.ro
    ro........ro
    ro........ro
    ro........ro
    ro........ro
    ro........ro
    ro........ro
    ro........ro
    roo......roo`,
  ],
});

// The wind flag: limp, a quarter out, half out, full out. Drawn for wind from the right
// of the pole's side (the cloth flies to +x); flip it for the other way. Rust, not the
// hi-vis orange, which is kept for misses.
defineSprite('range_flag', {
  palette: { p: PLATE.dark, o: RUST.outline, d: RUST.dark, b: RUST.base, l: RUST.light },
  anchor: 'bottom',
  frames: [
    `
    p........
    pll......
    pbl......
    pbb......
    pbb......
    pbd......
    pbd......
    pd.......
    p........
    p........
    p........
    p........
    p........
    p........`,
    `
    p........
    pll......
    pbbl.....
    pbbbl....
    pdbbb....
    p.dbbb...
    p..dbb...
    p...dd...
    p........
    p........
    p........
    p........
    p........
    p........`,
    `
    p........
    plll.....
    pbbbll...
    pbbbbbl..
    pdbbbbb..
    p.ddbbbb.
    p...dddd.
    p........
    p........
    p........
    p........
    p........
    p........
    p........`,
    `
    p........
    pllllll..
    pbbbbbbll
    pbbbbbbbb
    pbbbbbbdd
    pdddddd..
    p........
    p........
    p........
    p........
    p........
    p........
    p........
    p........`,
  ],
});
