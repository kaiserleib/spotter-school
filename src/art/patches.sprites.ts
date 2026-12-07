// Unit patches: one per unit of the course and one for the Hunt, earned by its Qualification. Each has its own
// outline and colour pair so a row of them reads at a glance; frame 1 is the same outline
// in grey, for a patch not yet earned.
import { DUSK, GOLD, INK, PAPER, PLATE, RUST, SAGE, SAND, SKY } from '../gfx/palette';
import type { ColorRamp } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { over } from './grid';
import { at, erode, mask, render } from './kit';

const S = 18;
const C = (S - 1) / 2;

interface PatchDef {
  shape: (dx: number, dy: number) => boolean;
  fill: string;
  border: ColorRamp;
  /** Mark colours: m, n, k. */
  ink: readonly [string, string?, string?];
  mark: string;
  /** Rows to move the mark off centre, for shapes whose middle isn't the cell's. */
  nudge?: number;
}

const PATCHES: readonly PatchDef[] = [
  // 1 YOUR DOPE I: the elevation turret.
  {
    shape: (dx, dy) => dx * dx + dy * dy <= 80,
    fill: DUSK.base,
    border: SAND,
    ink: [PAPER.hot, DUSK.outline],
    mark: `
    ..mmmmm..
    .mmmmmmm.
    .mnmnmnm.
    .mnmnmnm.
    .mmmmmmm.
    mmmmmmmmm
    .........
    m.m.m.m.m`,
  },
  // 2 YOUR DOPE II: the turret again, dialled up for the far ranges.
  {
    shape: (dx, dy) => Math.abs(dx) <= (dy <= 0 ? 8.5 : 8.5 * (1 - (dy / 9.4) ** 1.7)),
    fill: SKY.dark,
    border: GOLD,
    ink: [PAPER.hot, SKY.outline],
    nudge: -1,
    mark: `
    ....m....
    ...mmm...
    ..m.m.m..
    ....m....
    ..mmmmm..
    .mnmnmnm.
    .mmmmmmm.
    mmmmmmmmm`,
  },
  // 3 READING THE RETICLE: a crosshair with its hash marks.
  {
    shape: (dx, dy) => Math.abs(dx) + Math.abs(dy) <= 15,
    fill: PAPER.base,
    border: RUST,
    ink: [INK, RUST.base],
    mark: `
    ....m....
    ...mmm...
    ....m....
    .m.....m.
    mmm.n.mmm
    .m.....m.
    ....m....
    ...mmm...
    ....m....`,
  },
  // 4 MILLING I: an IPSC against a ruler.
  {
    shape: (dx, dy) => Math.abs(dx) <= 7.6 && Math.abs(dy) + Math.abs(dx) * 0.55 <= 8.8,
    fill: SAGE.dark,
    border: PAPER,
    ink: [PLATE.hot, GOLD.light],
    mark: `
    nn...mm..
    n....mm..
    n..mmmmmm
    nn.mmmmmm
    n..mmmmmm
    n..mmmmmm
    nn.mmmmmm
    n...mmmm.
    nn.......`,
  },
  // 5 MILLING II: the round and the diamond over a ruler.
  {
    shape: (dx, dy) => Math.abs(dx) + Math.abs(dy) <= 9,
    fill: RUST.dark,
    border: PLATE,
    ink: [PLATE.hot, GOLD.light],
    mark: `
    .mmm.....
    mmmmm..m.
    mmmmm.mmm
    mmmmm..m.
    .mmm.....
    .........
    .nnnnnnn.
    .n.n.n.n.`,
  },
  // 6 THE CLOCK: a face showing three o'clock, full value.
  {
    shape: (dx, dy) => Math.abs(dx) + Math.abs(dy) <= 12.5,
    fill: SKY.outline,
    border: PAPER,
    ink: [PAPER.hot, INK],
    mark: `
    ..mmmmm..
    .mmmnmmm.
    mmmmnmmmm
    mmmmnmmmm
    mmmmnnnnm
    mmmmmmmmm
    mmmmmmmmm
    .mmmmmmm.
    ..mmmmm..`,
  },
  // 7 YOUR WIND: a flag standing out.
  {
    shape: (dx, dy) => (dy >= 0 ? true : dx * dx + dy * dy <= 80),
    fill: SAND.base,
    border: SAGE,
    ink: [RUST.base, INK],
    nudge: 1,
    mark: `
    nmmm....
    nmmmmmm.
    nmmmmmmm
    nmmmmmm.
    nmmm....
    n.......
    n.......
    n.......
    nnn.....`,
  },
  // 8 WIND CALLS: which way, and how hard.
  {
    shape: (dx, dy) => Math.abs(dx) <= (dy >= -1.5 ? 8.5 : 8.5 - (-1.5 - dy) * 1.2),
    fill: SAGE.base,
    border: SAND,
    ink: [PAPER.hot, SAGE.outline],
    nudge: 2,
    mark: `
    ......m..
    mmmmmmmm.
    mmmmmmmmm
    mmmmmmmm.
    ......m..
    .........
    .nnnnn...
    ...nnnnn.`,
  },
  // 9 THE WHOLE SHOT: steel under the crosshair.
  {
    shape: (dx, dy) => (dx / 9) ** 2 + (dy / 7.2) ** 2 <= 1,
    fill: SAGE.outline,
    border: PLATE,
    ink: [PLATE.hot, INK, RUST.base],
    mark: `
    ....n....
    ..mmnmm..
    .mmmnmmm.
    .mmmnmmm.
    nnnnknnnn
    .mmmnmmm.
    .mmmnmmm.
    ..mmnmm..
    ....n....`,
  },
  // 10 THE MATCH: a rosette and a star.
  {
    shape: (dx, dy) => Math.hypot(dx, dy) <= 8.1 + 0.9 * Math.cos(8 * Math.atan2(dy, dx)),
    fill: RUST.base,
    border: GOLD,
    ink: [GOLD.hot],
    mark: `
    ....m....
    ....m....
    ...mmm...
    mmmmmmmmm
    .mmmmmmm.
    ..mmmmm..
    ..mmmmm..
    .mmm.mmm.
    .mm...mm.`,
  },
  // 11 THE HUNT: a track in the sand, the two halves of a cloven hoof.
  {
    shape: (dx, dy) => Math.abs(dy) <= 8.5 && Math.abs(dx) + Math.abs(dy) * 0.45 <= 9.4,
    fill: SAND.dark,
    border: SAGE,
    ink: [DUSK.outline],
    mark: `
    ..m...m..
    .mm...mm.
    .mm...mm.
    mmm...mmm
    mmm...mmm
    mmm...mmm
    .mm...mm.
    .........
    .m.....m.`,
  },
];

PATCHES.forEach((p, i) => {
  const m = mask(S, S, (x, y) => p.shape(x - C, y - C));
  const m1 = erode(m);
  const m2 = erode(m1);
  const earned = render(m, (x, y) => {
    if (!at(m1, x, y)) return 'o';
    if (at(m2, x, y)) return 'b';
    // The stitched border, lit from the top-left.
    const d = x + y;
    return d <= 13 ? 't' : d >= 21 ? 'e' : 'r';
  });
  const rows = p.mark.trim().split('\n');
  const mw = (rows[0] as string).trim().length;
  const mx = Math.floor((S - mw) / 2);
  const my = Math.floor((S - rows.length) / 2) + (p.nudge ?? 0);
  const locked = render(m, (x, y) => (at(m1, x, y) ? '.' : 'g'));
  defineSprite(`patch_u${i + 1}`, {
    palette: {
      o: p.border.outline,
      t: p.border.light,
      r: p.border.base,
      e: p.border.dark,
      b: p.fill,
      m: p.ink[0],
      n: p.ink[1] ?? p.ink[0],
      k: p.ink[2] ?? p.ink[0],
      g: PLATE.dark,
    },
    frames: [over(earned, p.mark, mx, my), locked],
  });
});
