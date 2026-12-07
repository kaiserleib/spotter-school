// The animals' outlines, as geometry: one description for hit-testing (`src/optics/animal`)
// and for drawing (`src/gfx/animals`).
//
// Coordinates are CHEST UNITS: 1 = the animal's chest depth (withers to brisket). The origin
// is the middle of the chest line, the vertical line just behind the front leg along which
// the chest is measured, so the outline crosses x = 0 at exactly y = +0.5 (withers) and
// y = -0.5 (brisket). +x is toward the head (the animal is authored facing RIGHT), +y up.
//
// Each animal is authored as a ring of control points and smoothed once, at module load,
// into the dense polygon that is both hit-tested and drawn, so the two cannot disagree.
// Original drawings, from the proportions of the living animals.
import type { AnimalId } from './animals';

/** A patch of colour inside the body: `dark` and `pale` hair, `line` for eyes, noses and black marks. */
export interface AnimalMark {
  tone: 'dark' | 'pale' | 'line';
  /** A closed polygon. It is clipped to `body` when drawn, so it may overhang the outline. */
  poly: readonly number[];
  /** Dropped when the chest is fewer device px than this. */
  minPx: number;
}

/** Antlers or horns of the near side. The far side is the same, moved by `farDx`, `farDy`. */
export interface AnimalRack {
  /** Centre lines (open polylines) for drawing small: the first `beams` are the main beams. */
  lines: readonly (readonly number[])[];
  beams: number;
  /** The same as tapered closed polygons, all wound the same way, for drawing large. */
  solid: readonly (readonly number[])[];
  farDx: number;
  farDy: number;
}

export interface AnimalShape {
  /**
   * The whole animal that a bullet can strike (body, neck, head, near ear, tail, near legs)
   * as one closed polygon, x0, y0, x1, y1…, not self-intersecting. Antlers, horns and the
   * far legs are not in it.
   */
  body: readonly number[];
  /** Centre of the vital zone. Its radius is `vital / chest / 2` from `content/animals`. */
  vitalX: number;
  vitalY: number;
  /** y of the ground under the hooves (negative). */
  groundY: number;
  /** The far legs and far ear: closed polygons drawn behind the body, darker. Not hit-tested. */
  behind: readonly (readonly number[])[];
  /** Coat marks, drawn in order over the hide. */
  marks: readonly AnimalMark[];
  rack: AnimalRack;
}

// --- Smoothing ---

/** A control point: x, y, and 1 for a corner (the curve turns sharply there). */
type Pt = readonly [number, number, 1?];

/** Longest step of a smoothed curve, chest units: 4 px at a 220 px chest. */
const STEP = 0.018;

/** Unit direction of the curve at point `i`, leaving it (`side` 1) or arriving (`side` -1). */
function tangent(
  pts: readonly Pt[],
  i: number,
  side: 1 | -1,
  closed: boolean,
  out: number[],
): void {
  const n = pts.length;
  const p = pts[i] as Pt;
  const hasPrev = closed || i > 0;
  const hasNext = closed || i < n - 1;
  const prev = pts[(i - 1 + n) % n] as Pt;
  const next = pts[(i + 1) % n] as Pt;
  let ax = 0;
  let ay = 0;
  let bx = 0;
  let by = 0;
  if (hasPrev) {
    const l = Math.hypot(p[0] - prev[0], p[1] - prev[1]) || 1;
    ax = (p[0] - prev[0]) / l;
    ay = (p[1] - prev[1]) / l;
  }
  if (hasNext) {
    const l = Math.hypot(next[0] - p[0], next[1] - p[1]) || 1;
    bx = (next[0] - p[0]) / l;
    by = (next[1] - p[1]) / l;
  }
  let tx: number;
  let ty: number;
  if (p[2] === 1 || !hasPrev || !hasNext) {
    // A corner or an end: follow the one segment on this side.
    const useNext = hasNext && (side === 1 || !hasPrev);
    tx = useNext ? bx : ax;
    ty = useNext ? by : ay;
  } else {
    tx = ax + bx;
    ty = ay + by;
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
  }
  out[0] = tx;
  out[1] = ty;
}

/**
 * A smooth curve through `pts` (a cubic Hermite with tangents the length of each chord, so
 * it never loops or overshoots much), as a flat polyline. Control points are emitted
 * exactly as written.
 */
function smooth(pts: readonly Pt[], closed: boolean): number[] {
  const n = pts.length;
  const out: number[] = [];
  const ta = [0, 0];
  const tb = [0, 0];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    const a = pts[i] as Pt;
    const b = pts[j] as Pt;
    out.push(a[0], a[1]);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (a[2] === 1 && b[2] === 1) continue;
    tangent(pts, i, 1, closed, ta);
    tangent(pts, j, -1, closed, tb);
    const steps = Math.min(24, Math.max(2, Math.ceil(len / STEP)));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      out.push(
        h00 * a[0] + h10 * len * (ta[0] as number) + h01 * b[0] + h11 * len * (tb[0] as number),
        h00 * a[1] + h10 * len * (ta[1] as number) + h01 * b[1] + h11 * len * (tb[1] as number),
      );
    }
  }
  if (!closed) {
    const last = pts[n - 1] as Pt;
    out.push(last[0], last[1]);
  }
  return out;
}

const ring = (pts: readonly Pt[]): number[] => smooth(pts, true);

/** A smooth open line widened into a closed sliver, `w0` wide at its start and `w1` at its tip. */
function taper(line: readonly number[], w0: number, w1: number): number[] {
  const n = line.length / 2;
  let total = 0;
  for (let i = 1; i < n; i++) {
    total += Math.hypot(
      (line[i * 2] as number) - (line[i * 2 - 2] as number),
      (line[i * 2 + 1] as number) - (line[i * 2 - 1] as number),
    );
  }
  const left: number[] = [];
  const right: number[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    const x = line[i * 2] as number;
    const y = line[i * 2 + 1] as number;
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(n - 1, i + 1);
    let dx = (line[i1 * 2] as number) - (line[i0 * 2] as number);
    let dy = (line[i1 * 2 + 1] as number) - (line[i0 * 2 + 1] as number);
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    if (i > 0) run += Math.hypot(x - (line[i * 2 - 2] as number), y - (line[i * 2 - 1] as number));
    const half = (w0 + (w1 - w0) * (total > 0 ? run / total : 0)) / 2;
    left.push(x - dy * half, y + dx * half);
    right.push(x + dy * half, y - dx * half);
  }
  const out = left.slice();
  for (let i = n - 1; i >= 0; i--) out.push(right[i * 2] as number, right[i * 2 + 1] as number);
  return out;
}

/** A tine or beam: its control points, and its width at the root and the tip. */
type Tine = readonly [pts: readonly Pt[], w0: number, w1: number];

function rack(tines: readonly Tine[], beams: number, farDx: number, farDy: number): AnimalRack {
  const lines = tines.map((t) => smooth(t[0], false));
  return {
    lines,
    beams,
    solid: lines.map((l, i) => taper(l, (tines[i] as Tine)[1], (tines[i] as Tine)[2])),
    farDx,
    farDy,
  };
}

function shift(pts: readonly Pt[], dx: number, dy: number): Pt[] {
  return pts.map((p): Pt => (p[2] === 1 ? [p[0] + dx, p[1] + dy, 1] : [p[0] + dx, p[1] + dy]));
}

const mark = (tone: AnimalMark['tone'], minPx: number, pts: readonly Pt[]): AnimalMark => ({
  tone,
  poly: ring(pts),
  minPx,
});

/** A small rounded diamond: eyes. */
const dot = (x: number, y: number, rx: number, ry: number): Pt[] => [
  [x - rx, y],
  [x, y + ry],
  [x + rx, y],
  [x, y - ry],
];

/**
 * The outline is authored in runs, clockwise from the withers: `top` (neck, head, breast),
 * `fore` (the near front leg, from its front edge down and back up to the elbow), the
 * brisket, `belly`, `hind` (the near hind leg), `rump` (buttock, tail, croup, back).
 * A far leg is its near leg again, moved forward and up a little and closed across the top.
 */
interface Parts {
  top: readonly Pt[];
  fore: readonly Pt[];
  belly: readonly Pt[];
  hind: readonly Pt[];
  rump: readonly Pt[];
  farFore: readonly [number, number];
  farHind: readonly [number, number];
  farEar?: readonly Pt[];
  vital: readonly [number, number];
  marks: readonly AnimalMark[];
  rack: AnimalRack;
}

function build(p: Parts): AnimalShape {
  const outline: Pt[] = [
    [0, 0.5],
    ...p.top,
    ...p.fore,
    [0, -0.5],
    ...p.belly,
    ...p.hind,
    ...p.rump,
  ];
  const body = ring(outline);
  let groundY = 0;
  for (let i = 1; i < body.length; i += 2) groundY = Math.min(groundY, body[i] as number);
  const farLeg = (leg: readonly Pt[], d: readonly [number, number]): number[] => {
    const first = leg[0] as Pt;
    const last = leg[leg.length - 1] as Pt;
    // Closed well up inside the body, where it is never seen.
    return ring([
      ...shift(leg, d[0], d[1]),
      [last[0] + d[0], last[1] + 0.35, 1],
      [first[0] + d[0], first[1] + 0.35, 1],
    ]);
  };
  const behind = [farLeg(p.fore, p.farFore), farLeg(p.hind, p.farHind)];
  if (p.farEar) behind.push(ring(p.farEar));
  return {
    body,
    vitalX: p.vital[0],
    vitalY: p.vital[1],
    groundY,
    behind,
    marks: p.marks,
    rack: p.rack,
  };
}

/**
 * The near front leg, from where its front edge leaves the breast down to the hoof and
 * back up to the elbow: `x` is the middle of the cannon bone, `g` the ground, `t` the
 * cannon's width.
 */
function foreLeg(x: number, g: number, t: number): Pt[] {
  const len = -0.5 - g;
  const knee = -0.5 - 0.5 * len;
  const fet = g + 0.17;
  const cor = g + 0.08;
  return [
    [x + 1.9 * t, -0.52],
    [x + 1.15 * t, -0.5 - 0.24 * len],
    [x + 0.72 * t, knee + 0.07],
    [x + 0.72 * t, knee - 0.03],
    [x + 0.5 * t, knee - 0.13],
    [x + 0.46 * t, fet + 0.07],
    [x + 0.58 * t, fet - 0.01],
    [x + 0.8 * t, cor],
    [x + 1.1 * t, g, 1],
    [x - 0.6 * t, g, 1],
    [x - 0.52 * t, cor],
    [x - 0.68 * t, fet],
    [x - 0.46 * t, fet + 0.09],
    [x - 0.5 * t, knee - 0.12],
    [x - 0.62 * t, knee + 0.02],
    [x - 0.78 * t, -0.5 - 0.22 * len],
    [x - 1.15 * t, -0.58],
  ];
}

/**
 * The near hind leg, from the stifle down the front of the gaskin to the hoof and back up
 * over the point of the hock to the thigh: `x` is the middle of the cannon bone.
 */
function hindLeg(x: number, g: number, t: number): Pt[] {
  const len = -0.5 - g;
  const hock = g + 0.6 * len;
  const fet = g + 0.17;
  const cor = g + 0.08;
  return [
    [x + 0.36, -0.5],
    [x + 0.25, hock + 0.3],
    [x + 0.12, hock + 0.08],
    [x + 0.56 * t, hock - 0.04],
    [x + 0.48 * t, hock - 0.2],
    [x + 0.46 * t, fet + 0.07],
    [x + 0.6 * t, fet - 0.01],
    [x + 0.9 * t, cor],
    [x + 1.2 * t, g, 1],
    [x - 0.5 * t, g, 1],
    [x - 0.46 * t, cor],
    [x - 0.66 * t, fet],
    [x - 0.46 * t, fet + 0.09],
    [x - 0.52 * t, hock - 0.18],
    [x - 0.8 * t, hock - 0.02],
    [x - 1.05 * t - 0.02, hock + 0.08],
    [x - 0.11, hock + 0.3],
    [x - 0.17, hock + 0.52],
  ];
}

// Marks may run well outside the body: they are clipped to it.
const FAR = 3;

// --- Bull elk: heavy neck and dark mane, pale rump, dark legs, tall swept six-point antlers ---

const ELK = build({
  top: [
    [0.22, 0.58],
    [0.46, 0.82],
    [0.66, 1.06],
    [0.78, 1.2],
    // The near ear.
    [0.76, 1.3],
    [0.6, 1.46],
    [0.56, 1.6, 1],
    [0.76, 1.52],
    [0.9, 1.4],
    // Forehead, face, nose.
    [1.0, 1.4],
    [1.14, 1.36],
    [1.36, 1.22],
    [1.56, 1.08],
    [1.63, 0.98],
    [1.6, 0.88],
    // Chin and jaw.
    [1.5, 0.83],
    [1.28, 0.85],
    [1.08, 0.88],
    // The throat and the mane hanging under the neck.
    [0.98, 0.72],
    [0.92, 0.42],
    [0.82, 0.12],
    [0.66, -0.14],
    [0.53, -0.32],
  ],
  fore: foreLeg(0.19, -1.7, 0.105),
  belly: [
    [-0.5, -0.5],
    [-1.0, -0.46],
    [-1.28, -0.38],
  ],
  hind: hindLeg(-1.66, -1.7, 0.105),
  rump: [
    [-1.87, -0.3],
    [-1.9, -0.02],
    [-1.84, 0.24],
    [-1.68, 0.42],
    [-1.3, 0.47],
    [-0.7, 0.43],
    [-0.28, 0.46],
  ],
  farFore: [0.16, 0.035],
  farHind: [0.16, 0.035],
  vital: [-0.03, -0.19],
  marks: [
    // The mane: head and neck back to the shoulder.
    mark('dark', 0, [
      [0.12, 0.62],
      [0.3, 0.42],
      [0.42, 0.1],
      [0.44, -0.2],
      [0.4, -0.42],
      [0.9, -0.42, 1],
      [FAR, 0.4, 1],
      [FAR, FAR, 1],
      [0, FAR, 1],
    ]),
    // Dark legs and belly.
    mark('dark', 0, [
      [-0.4, -0.64],
      [0.1, -0.56],
      [0.6, -0.66],
      [0.6, -FAR, 1],
      [-0.4, -FAR, 1],
    ]),
    mark('dark', 0, [
      [-1.2, -0.8],
      [-1.55, -0.7],
      [-1.95, -0.84],
      [-1.95, -FAR, 1],
      [-1.2, -FAR, 1],
    ]),
    mark('dark', 30, [
      [0.1, -0.56],
      [-0.5, -0.45],
      [-1.2, -0.36],
      [-1.2, -0.7, 1],
      [0.1, -0.7, 1],
    ]),
    // The pale rump patch.
    mark('pale', 0, [
      [-1.48, 0.6],
      [-1.62, 0.2],
      [-1.6, -0.2],
      [-1.7, -0.58],
      [-FAR, -0.6, 1],
      [-FAR, 0.6, 1],
    ]),
    mark('line', 40, dot(1.2, 1.23, 0.04, 0.03)),
    mark('line', 40, [
      [1.54, 1.12],
      [1.7, 1.12, 1],
      [1.7, 0.9, 1],
      [1.59, 0.92],
    ]),
  ],
  rack: rack(
    [
      // The main beam, sweeping up and back.
      [
        [
          [0.96, 1.33],
          [0.93, 1.62],
          [0.74, 2.0],
          [0.42, 2.34],
          [0.02, 2.55],
          [-0.22, 2.56],
        ],
        0.1,
        0.02,
      ],
      // Brow and bez tines, forward over the face.
      [
        [
          [0.96, 1.4],
          [1.2, 1.46],
          [1.4, 1.58],
          [1.46, 1.76],
        ],
        0.06,
        0.012,
      ],
      [
        [
          [0.95, 1.52],
          [1.14, 1.66],
          [1.26, 1.82],
          [1.27, 1.98],
        ],
        0.06,
        0.012,
      ],
      // Trez, then the royal (the long fourth), and the fifth.
      [
        [
          [0.86, 1.8],
          [0.98, 1.98],
          [1.02, 2.2],
        ],
        0.055,
        0.012,
      ],
      [
        [
          [0.6, 2.18],
          [0.68, 2.44],
          [0.66, 2.74],
        ],
        0.06,
        0.012,
      ],
      [
        [
          [0.26, 2.44],
          [0.28, 2.62],
          [0.22, 2.8],
        ],
        0.05,
        0.012,
      ],
    ],
    1,
    0.16,
    0.03,
  ),
});

// --- Mule deer buck: big ears, forked antlers, white rump with a thin black-tipped tail ---

const MULEDEER = build({
  top: [
    [0.2, 0.57],
    [0.4, 0.78],
    [0.56, 1.0],
    [0.64, 1.14],
    // The near ear: long and broad.
    [0.62, 1.24],
    [0.42, 1.48],
    [0.36, 1.74, 1],
    [0.62, 1.62],
    [0.8, 1.36],
    // Forehead, face, nose.
    [0.9, 1.33],
    [1.08, 1.2],
    [1.24, 1.08],
    [1.31, 1.0],
    [1.29, 0.92],
    // Chin and jaw.
    [1.2, 0.89],
    [1.02, 0.91],
    [0.88, 0.96],
    // Throat and the front of the neck.
    [0.8, 0.82],
    [0.7, 0.5],
    [0.6, 0.16],
    [0.5, -0.1],
    [0.44, -0.3],
  ],
  fore: foreLeg(0.17, -1.62, 0.09),
  belly: [
    [-0.45, -0.48],
    [-0.95, -0.42],
    [-1.26, -0.34],
  ],
  hind: hindLeg(-1.64, -1.62, 0.09),
  rump: [
    [-1.82, -0.32],
    // The tail: a thin rope lying on the rump.
    [-1.88, -0.3],
    [-1.93, -0.42, 1],
    [-1.97, -0.2],
    [-1.93, 0.05],
    [-1.86, 0.24],
    [-1.7, 0.41],
    [-1.3, 0.47],
    [-0.7, 0.43],
    [-0.28, 0.46],
  ],
  farFore: [0.16, 0.035],
  farHind: [0.19, 0.035],
  farEar: [
    [0.78, 1.3],
    [0.86, 1.56],
    [1.0, 1.8, 1],
    [1.06, 1.56],
    [0.96, 1.3],
  ],
  vital: [-0.03, -0.17],
  marks: [
    // The white rump patch and the tail's black tip.
    mark('pale', 0, [
      [-1.6, 0.34],
      [-1.68, 0.0],
      [-1.66, -0.36],
      [-1.74, -0.62],
      [-FAR, -0.62, 1],
      [-FAR, 0.3, 1],
    ]),
    mark('line', 24, [
      [-1.85, -0.27, 1],
      [-FAR, -0.27, 1],
      [-FAR, -0.6, 1],
      [-1.85, -0.6, 1],
    ]),
    // White throat patch and muzzle, dark forehead.
    mark('pale', 24, [
      [0.78, 0.98],
      [0.96, 0.98],
      [1.0, 0.8],
      [0.7, 0.72],
    ]),
    mark('pale', 24, [
      [1.14, 1.3],
      [1.1, 1.0],
      [1.14, 0.8],
      [FAR, 0.8, 1],
      [FAR, 1.3, 1],
    ]),
    mark('dark', 24, [
      [0.78, 1.5],
      [0.86, 1.28],
      [1.06, 1.17],
      [1.2, 1.3, 1],
    ]),
    // Pale inside the ear.
    mark('pale', 40, [
      [0.62, 1.3],
      [0.5, 1.48],
      [0.44, 1.64],
      [0.6, 1.54],
      [0.72, 1.38],
    ]),
    // Pale belly.
    mark('pale', 30, [
      [-0.1, -0.44],
      [-0.6, -0.4],
      [-1.2, -0.3],
      [-1.2, -0.6, 1],
      [-0.1, -0.6, 1],
    ]),
    mark('line', 40, dot(0.98, 1.2, 0.038, 0.03)),
    mark('line', 24, [
      [1.25, 1.1],
      [1.4, 1.1, 1],
      [1.4, 0.94, 1],
      [1.28, 0.95],
    ]),
  ],
  rack: rack(
    [
      // The main beam up to the first fork, then its back branch.
      [
        [
          [0.84, 1.34],
          [0.8, 1.56],
          [0.68, 1.8],
          [0.56, 2.0],
          [0.52, 2.26],
        ],
        0.075,
        0.012,
      ],
      // The front branch.
      [
        [
          [0.78, 1.62],
          [0.92, 1.8],
          [1.1, 1.94],
          [1.22, 2.14],
        ],
        0.065,
        0.012,
      ],
      // Each branch forks again.
      [
        [
          [0.6, 1.94],
          [0.42, 2.06],
          [0.3, 2.24],
        ],
        0.05,
        0.012,
      ],
      [
        [
          [1.0, 1.87],
          [0.96, 2.04],
          [0.98, 2.24],
        ],
        0.05,
        0.012,
      ],
      // A short brow tine.
      [
        [
          [0.84, 1.42],
          [0.94, 1.5],
          [0.98, 1.62],
        ],
        0.04,
        0.012,
      ],
    ],
    2,
    0.14,
    0.03,
  ),
});

// --- Whitetail buck: lighter build, white throat and belly, tines standing on a forward beam ---

const WHITETAIL = build({
  top: [
    [0.2, 0.57],
    [0.4, 0.8],
    [0.56, 1.04],
    [0.66, 1.2],
    // The near ear.
    [0.66, 1.28],
    [0.52, 1.44],
    [0.5, 1.6, 1],
    [0.7, 1.5],
    [0.8, 1.38],
    // Forehead, face, nose.
    [0.9, 1.35],
    [1.08, 1.22],
    [1.25, 1.09],
    [1.32, 1.01],
    [1.3, 0.93],
    // Chin and jaw.
    [1.21, 0.9],
    [1.02, 0.93],
    [0.88, 0.99],
    // Throat and the front of the neck.
    [0.79, 0.84],
    [0.68, 0.5],
    [0.57, 0.16],
    [0.47, -0.1],
    [0.41, -0.3],
  ],
  fore: foreLeg(0.16, -1.65, 0.082),
  belly: [
    [-0.45, -0.47],
    [-0.95, -0.4],
    [-1.26, -0.31],
  ],
  hind: hindLeg(-1.63, -1.65, 0.082),
  rump: [
    [-1.84, -0.3],
    // The tail: broad, hanging down, brown above and white at its edge.
    [-1.9, -0.24],
    [-2.0, -0.44, 1],
    [-2.05, -0.12],
    [-1.98, 0.14],
    [-1.86, 0.3],
    [-1.7, 0.41],
    [-1.3, 0.46],
    [-0.7, 0.42],
    [-0.28, 0.46],
  ],
  farFore: [0.15, 0.035],
  farHind: [0.18, 0.035],
  farEar: [
    [0.8, 1.34],
    [0.86, 1.52],
    [0.98, 1.64, 1],
    [1.0, 1.48],
    [0.94, 1.34],
  ],
  vital: [-0.03, -0.17],
  marks: [
    // White belly, running up inside the hind leg.
    mark('pale', 0, [
      [0.02, -0.42],
      [-0.6, -0.36],
      [-1.2, -0.24],
      [-1.44, -0.44],
      [-1.52, -0.7],
      [-1.3, -0.8, 1],
      [0.02, -0.8, 1],
    ]),
    // The tail's white edge.
    mark('pale', 0, [
      [-1.85, -0.02, 1],
      [-1.82, -0.5, 1],
      [-FAR, -0.5, 1],
      [-FAR, 0.12, 1],
      [-1.98, 0.12, 1],
      [-1.95, -0.02, 1],
    ]),
    // White throat patch, muzzle band and eye ring.
    mark('pale', 0, [
      [0.76, 1.02],
      [0.98, 1.0],
      [1.02, 0.8],
      [0.68, 0.7],
    ]),
    mark('pale', 24, [
      [1.13, 1.3],
      [1.1, 1.0],
      [1.14, 0.8],
      [FAR, 0.8, 1],
      [FAR, 1.3, 1],
    ]),
    mark('pale', 40, dot(0.98, 1.22, 0.062, 0.05)),
    mark('pale', 40, [
      [0.66, 1.32],
      [0.57, 1.44],
      [0.55, 1.54],
      [0.67, 1.47],
      [0.74, 1.39],
    ]),
    mark('line', 40, dot(0.98, 1.22, 0.038, 0.03)),
    mark('line', 24, [
      [1.26, 1.11],
      [1.4, 1.11, 1],
      [1.4, 0.95, 1],
      [1.29, 0.96],
    ]),
  ],
  rack: rack(
    [
      // The main beam: back a little, then out forward over the face.
      [
        [
          [0.84, 1.36],
          [0.76, 1.56],
          [0.82, 1.78],
          [1.04, 1.9],
          [1.28, 1.86],
          [1.44, 1.72],
        ],
        0.075,
        0.012,
      ],
      // Tines standing up off the beam: brow, G2 (the tallest), G3, G4.
      [
        [
          [0.82, 1.44],
          [0.9, 1.54],
          [0.92, 1.68],
        ],
        0.04,
        0.012,
      ],
      [
        [
          [0.8, 1.74],
          [0.74, 1.98],
          [0.76, 2.24],
        ],
        0.055,
        0.012,
      ],
      [
        [
          [1.0, 1.88],
          [1.0, 2.06],
          [1.04, 2.24],
        ],
        0.05,
        0.012,
      ],
      [
        [
          [1.22, 1.87],
          [1.24, 1.98],
          [1.28, 2.1],
        ],
        0.045,
        0.012,
      ],
    ],
    1,
    0.13,
    0.03,
  ),
});

// --- Pronghorn buck: short body, long legs, white sides, rump and throat bands, pronged horns ---

const PRONGHORN = build({
  top: [
    [0.18, 0.58],
    [0.33, 0.84],
    [0.42, 1.08],
    [0.48, 1.3],
    // The near ear: small and pointed.
    [0.5, 1.38],
    [0.44, 1.52],
    [0.46, 1.68, 1],
    [0.6, 1.56],
    [0.66, 1.46],
    // Brow, the long straight face, nose.
    [0.76, 1.45],
    [0.94, 1.3],
    [1.09, 1.14],
    [1.15, 1.05],
    [1.13, 0.97],
    // Chin and jaw.
    [1.05, 0.94],
    [0.88, 0.98],
    [0.76, 1.04],
    // Throat and the front of the neck.
    [0.7, 0.9],
    [0.64, 0.55],
    [0.56, 0.2],
    [0.46, -0.08],
    [0.4, -0.3],
  ],
  fore: foreLeg(0.15, -1.78, 0.075),
  belly: [
    [-0.45, -0.47],
    [-0.9, -0.4],
    [-1.18, -0.3],
  ],
  hind: hindLeg(-1.53, -1.78, 0.075),
  rump: [
    [-1.74, -0.3],
    [-1.78, -0.02],
    // A stub of a tail.
    [-1.83, 0.06],
    [-1.8, 0.24],
    [-1.64, 0.41],
    [-1.2, 0.47],
    [-0.65, 0.43],
    [-0.26, 0.46],
  ],
  farFore: [0.14, 0.035],
  farHind: [0.17, 0.035],
  farEar: [
    [0.66, 1.42],
    [0.7, 1.58],
    [0.8, 1.7, 1],
    [0.82, 1.56],
    [0.78, 1.42],
  ],
  vital: [-0.03, -0.17],
  marks: [
    // White belly and the white block up the side behind the shoulder.
    mark('pale', 0, [
      [0.34, -0.22],
      [-0.06, -0.06],
      [-0.6, -0.02],
      [-1.02, -0.08],
      [-1.26, -0.3],
      [-1.4, -0.6],
      [-1.3, -0.74, 1],
      [0.02, -0.7, 1],
      [0.38, -0.62, 1],
    ]),
    // The white rump.
    mark('pale', 0, [
      [-1.36, 0.6],
      [-1.44, 0.2],
      [-1.42, -0.12],
      [-1.56, -0.5],
      [-FAR, -0.5, 1],
      [-FAR, 0.6, 1],
    ]),
    // Two white bands across the throat.
    mark('pale', 20, [
      [0.46, 0.9],
      [0.9, 0.86, 1],
      [0.9, 0.72, 1],
      [0.5, 0.7],
    ]),
    mark('pale', 20, [
      [0.44, 0.44],
      [0.9, 0.4, 1],
      [0.9, 0.2, 1],
      [0.42, 0.16],
    ]),
    // White cheek and jaw; the buck's black cheek patch and black muzzle.
    mark('pale', 24, [
      [0.7, 1.16],
      [0.9, 1.2],
      [1.06, 1.06],
      [1.3, 0.96, 1],
      [1.3, 0.8, 1],
      [0.66, 0.9],
    ]),
    mark('line', 24, [
      [0.68, 1.14],
      [0.8, 1.14],
      [0.84, 1.02],
      [0.76, 0.94],
      [0.66, 1.0],
    ]),
    mark('line', 24, [
      [0.92, 1.36],
      [1.08, 1.1],
      [1.2, 0.98],
      [1.3, 1.0, 1],
      [1.3, 1.4, 1],
    ]),
    mark('line', 40, dot(0.8, 1.31, 0.045, 0.036)),
  ],
  rack: rack(
    [
      // The horn: straight up from over the eye, hooked back at the tip.
      [
        [
          [0.76, 1.42],
          [0.78, 1.7],
          [0.8, 2.0],
          [0.76, 2.2],
          [0.64, 2.3],
        ],
        0.1,
        0.02,
      ],
      // The prong, forward.
      [
        [
          [0.8, 1.86],
          [0.92, 1.96],
          [1.0, 2.0],
        ],
        0.09,
        0.02,
      ],
    ],
    1,
    0.11,
    0.02,
  ),
});

export const ANIMAL_SHAPES: Readonly<Record<AnimalId, AnimalShape>> = {
  elk: ELK,
  muledeer: MULEDEER,
  whitetail: WHITETAIL,
  pronghorn: PRONGHORN,
};
