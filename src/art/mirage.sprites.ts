// Mirage: a desert tortoise in a faded boonie hat, lying behind a small spotting scope on a
// tripod (docs/art-direction.md → `mirage_*`). He faces left, down the range. Every pose is
// the same scene painted from shapes with the head, eye, mouth and near foreleg moved, so
// the shell, the scope and the ground line hold still when poses swap. The shapes are in
// 36×36 units; `mirage_big` paints the same scene at two pixels a unit, so its curves are
// finer rather than doubled. All frames are anchored at the bottom, on the ground.
import { INK, PAPER, PLATE, SAND, SHELL } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';

const PALETTE = {
  // shell and skin
  o: SHELL.outline,
  d: SHELL.dark,
  b: SHELL.base,
  l: SHELL.light,
  h: SHELL.hot,
  // hat, and the plastron under the shell
  Q: SAND.outline,
  q: SAND.dark,
  p: SAND.base,
  P: SAND.light,
  // scope and tripod
  x: PLATE.outline,
  g: PLATE.dark,
  G: PLATE.base,
  X: PLATE.hot,
  // eye
  i: INK,
  w: PAPER.hot,
};

const SIZE = 36;

type Inside = (x: number, y: number) => boolean;
type Shade = (x: number, y: number) => string;

function ell(cx: number, cy: number, rx: number, ry: number): Inside {
  return (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
}

function segDist(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function capsule(x1: number, y1: number, x2: number, y2: number, r: number): Inside {
  return (x, y) => segDist(x, y, x1, y1, x2, y2) <= r;
}

/** Light from the top-left: `ramp` runs brightest to darkest across the shape's box. */
function lit(cx: number, cy: number, rx: number, ry: number, ramp: string, cuts: number[]): Shade {
  return (x, y) => {
    const t = ((x - cx) / rx + (y - cy) / ry) / 2;
    let i = 0;
    while (i < cuts.length && t > (cuts[i] as number)) i++;
    return ramp[Math.min(i, ramp.length - 1)] as string;
  };
}

class Painter {
  readonly n: number;
  private readonly cells: string[];

  /** `scale` pixels to a unit. */
  constructor(readonly scale: number) {
    this.n = SIZE * scale;
    this.cells = new Array<string>(this.n * this.n).fill('.');
  }

  /** Fills a shape, with a 1 px outline around it that later parts paint over. */
  part(inside: Inside, shade: Shade, outline: string | null): void {
    const { n, scale, cells } = this;
    const hit = new Uint8Array(n * n);
    for (let py = 0; py < n; py++) {
      for (let px = 0; px < n; px++) {
        if (inside((px + 0.5) / scale, (py + 0.5) / scale)) hit[py * n + px] = 1;
      }
    }
    for (let py = 0; py < n; py++) {
      for (let px = 0; px < n; px++) {
        const at = py * n + px;
        if (hit[at]) {
          cells[at] = shade((px + 0.5) / scale, (py + 0.5) / scale);
        } else if (
          outline &&
          ((px > 0 && hit[at - 1]) ||
            (px < n - 1 && hit[at + 1]) ||
            (py > 0 && hit[at - n]) ||
            (py < n - 1 && hit[at + n]))
        ) {
          cells[at] = outline;
        }
      }
    }
  }

  /** Stamps a small pixel map with its top-left at unit (x, y); each char is one unit square. */
  stamp(x: number, y: number, rows: readonly string[]): void {
    const { n, scale, cells } = this;
    const x0 = Math.round(x * scale);
    const y0 = Math.round(y * scale);
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx] as string;
        if (ch === '.') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = x0 + rx * scale + sx;
            const py = y0 + ry * scale + sy;
            if (px >= 0 && px < n && py >= 0 && py < n) cells[py * n + px] = ch;
          }
        }
      }
    });
  }

  grid(): string {
    const rows: string[] = [];
    for (let y = 0; y < this.n; y++)
      rows.push(this.cells.slice(y * this.n, (y + 1) * this.n).join(''));
    return rows.join('\n');
  }
}

type Eye = 'rest' | 'blink' | 'glance' | 'squeeze';

interface Pose {
  /** Head offset from rest, units. */
  hx: number;
  hy: number;
  eye: Eye;
  mouth: boolean;
  point: boolean;
}

const REST: Pose = { hx: 0, hy: 0, eye: 'rest', mouth: false, point: false };

// The socket is 3×2 units. Rest is a heavy lid over half an eye, looking down the scope.
const EYES: Readonly<Record<Eye, readonly string[]>> = {
  rest: ['ooo', 'iwb'],
  blink: ['lll', 'ooo'],
  glance: ['ooo', 'wib'],
  squeeze: ['olo', 'lol'],
};

const SKIN = 'hlb';
const SKIN_CUTS = [-0.45, 0.25];

const SHELL_X = 24.5;
const SHELL_RX = 9.8;
const SCUTE_SEAMS = [0.35, 1.15, 1.95, 2.75];

function shellShade(scale: number): Shade {
  const cx = SHELL_X;
  const cy = 30.5;
  const rx = SHELL_RX;
  const ry = 11.5;
  const half = 0.55 / scale;
  return (x, y) => {
    // The marginal scutes: a dark band along the bottom edge with a seam every 3 units.
    if (y >= 29) return y < 29 + 1 / scale || Math.floor(x) % 3 === 0 ? 'o' : 'd';
    const u = (x - cx) / rx;
    const v = (y - cy) / ry;
    const r = Math.hypot(u, v);
    if (Math.abs(r - 0.6) * rx <= half) return 'd';
    if (r > 0.6) {
      for (const a of SCUTE_SEAMS) {
        const ex = cx + Math.cos(a) * rx;
        const ey = cy - Math.sin(a) * ry;
        if (segDist(x, y, cx, cy, ex, ey) <= half) return 'd';
      }
    }
    const t = (u + v) / 2;
    if (r < 0.6) return t < -0.3 ? 'h' : t < -0.05 ? 'l' : 'b';
    return t < -0.42 ? 'l' : 'b';
  };
}

function paintMirage(scale: number, pose: Pose): string {
  const p = new Painter(scale);
  const { hx, hy } = pose;

  // Tripod and scope.
  for (const foot of [1.5, 4.5, 7.5]) {
    p.part(capsule(4.5, 21.5, foot, 35.5, 0.5), () => 'x', null);
  }
  p.part(capsule(2.5, 19, 6.3, 19, 1.4), (_x, y) => (y < 18.5 ? 'G' : 'g'), 'x');
  p.part(ell(1.9, 19, 1.9, 2.6), (x, y) => (x < 1 ? 'X' : y < 18 ? 'G' : 'g'), 'x');
  p.part(ell(4.5, 21.5, 1, 1), () => 'g', 'x');

  // Far foreleg, hind leg.
  p.part(capsule(22, 30, 21.5, 33.4, 1.7), () => 'b', 'o');
  p.part(capsule(30.5, 30, 31, 33.3, 2.1), lit(31, 31.5, 3, 4, SKIN, SKIN_CUTS), 'o');

  // Neck: follows the head half way, so a pulled-in head shortens it.
  p.part(capsule(14.5 + hx, 21.5 + hy, 18.5, 27, 2.2), lit(16.5, 24, 4, 5, 'lb', [0.1]), 'o');

  // Plastron, then the shell over it.
  p.part(
    (x, y) => x >= 17 && x <= 32.5 && y >= 31 && y <= 32.6,
    (_x, y) => (y < 32 ? 'p' : 'q'),
    'Q',
  );
  const dome = ell(SHELL_X, 30.5, SHELL_RX, 11.5);
  p.part((x, y) => y < 31 && dome(x, y), shellShade(scale), 'o');

  // Near foreleg: planted, or out along the ground for the cease-fire.
  if (pose.point) {
    p.part(capsule(18.5, 29, 9.5, 27, 1.6), lit(14, 28, 6, 3, SKIN, SKIN_CUTS), 'o');
    p.stamp(7, 26, ['h', 'h']);
  } else {
    p.part(capsule(18.3, 29, 17, 33.3, 2.1), lit(17.5, 31, 3, 4, SKIN, SKIN_CUTS), 'o');
  }

  // Head, with a blunt beak toward the eyepiece.
  const skull = ell(13 + hx, 20 + hy, 4.2, 3.6);
  const beak = ell(10.8 + hx, 20.8 + hy, 2.6, 2.5);
  // Talking drops the jaw two units below the closed mouth.
  const jaw = ell(11 + hx, 24 + hy, 2.4, 1.6);
  p.part(
    (x, y) => skull(x, y) || beak(x, y) || (pose.mouth && jaw(x, y)),
    lit(12.5 + hx, 20 + hy, 5, 3.6, SKIN, SKIN_CUTS),
    'o',
  );
  p.stamp(10 + hx, 18 + hy, EYES[pose.eye]);
  if (pose.mouth) p.stamp(8 + hx, 21 + hy, ['.dddd', 'ooooo', 'oooo.']);
  else p.stamp(9 + hx, 22 + hy, ['dddd']);

  // Hat: a low flat crown with a band, and a wide brim that hides the top of the head.
  const crown = ell(13.5 + hx, 15.8 + hy, 4.4, 4.6);
  p.part(
    (x, y) => y >= 12.5 + hy && y < 16.4 + hy && crown(x, y),
    (x, y) => (y >= 14.6 + hy && y < 15.6 + hy ? 'q' : x + y < 26.5 + hx + hy ? 'P' : 'p'),
    'Q',
  );
  p.part(
    ell(13 + hx, 16.8 + hy, 7.2, 1.5),
    (x, y) => (y < 16.9 + hy ? (x < 12 + hx ? 'P' : 'p') : 'q'),
    'Q',
  );

  return p.grid();
}

function frames(scale: number, poses: readonly Partial<Pose>[]): string[] {
  return poses.map((pose) => paintMirage(scale, { ...REST, ...pose }));
}

defineSprite('mirage_idle', {
  palette: PALETTE,
  anchor: 'bottom',
  frames: frames(1, [{}, { eye: 'blink' }, { hy: -1, eye: 'glance' }]),
});

defineSprite('mirage_talk', {
  palette: PALETTE,
  anchor: 'bottom',
  frames: frames(1, [{}, { mouth: true }]),
});

defineSprite('mirage_wince', {
  palette: PALETTE,
  anchor: 'bottom',
  frames: frames(1, [
    { hx: 3, hy: 2, eye: 'squeeze' },
    { hx: 1, hy: 1, eye: 'blink' },
  ]),
});

defineSprite('mirage_nod', {
  palette: PALETTE,
  anchor: 'bottom',
  frames: frames(1, [{ hy: -1 }, { hy: 1, eye: 'blink' }]),
});

defineSprite('mirage_point', {
  palette: PALETTE,
  anchor: 'bottom',
  frames: frames(1, [{ hy: -1, eye: 'glance', point: true }]),
});

defineSprite('mirage_big', {
  palette: PALETTE,
  anchor: 'bottom',
  frames: frames(2, [{}, { eye: 'blink' }]),
});
