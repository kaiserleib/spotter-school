// Drawing the Hunt's animals on the hi-res layer. Presentation only.
//
// Drawn the way the plate is: flat tones, a shade strip on the side away from the light
// (top-left), a one-device-pixel outline. Everything is drawn in the animal's own chest
// units under one transform, from paths built once at module load, so a frame allocates
// nothing. Detail drops out by the chest's size in device px (`chestPx / u`) instead of
// turning to mush: see `SIZES`.
import { ANIMAL_IDS } from '../content/animals';
import type { AnimalId } from '../content/animals';
import { ANIMAL_SHAPES } from '../content/animalShapes';
import type { AnimalMark } from '../content/animalShapes';
import { vitalCentreX, vitalCentreY, vitalRadius } from '../optics/animal';
import { BUFF, HIDE, INK, PAPER } from './palette';

export interface AnimalLook {
  /** Px per chest unit: the chest line is drawn exactly this tall. */
  chestPx: number;
  /** 1 faces right, -1 faces left. */
  facing: -1 | 1;
  /** One device pixel, in context units (line widths, minimum sizes). */
  u: number;
  /** Draw the vital zone's ring on top (after a shot, and as help in a card-open string). */
  vitals: 'none' | 'faint' | 'shown';
}

/** What is drawn from which chest size up, device px. Coat marks carry their own (`minPx`). */
export const SIZES = {
  /** The far legs, far ear and far antler. */
  behind: 22,
  /** Every tine, as a hairline; below this only the main beams. */
  tines: 14,
  /** Antlers as tapered solids with an outline; below this, hairlines. */
  solidRack: 30,
  /** The shade strip. */
  shade: 30,
} as const;

/** The shade strip's width, chest units. */
const SHADE = 0.04;
const SHADE_ALPHA = 0.3;
/** An antler drawn as a line is at least this wide, chest units. */
const HAIRLINE = 0.045;
const TAU = Math.PI * 2;

/** An animal's colours: three to five from the palette, and its outline. */
interface Coat {
  hide: string;
  dark: string;
  pale: string;
  /** Outline, eyes, noses, black marks. */
  line: string;
  /** Antlers or horns. */
  rack: string;
  /** The far legs, ear and antler. */
  far: string;
}

const COATS: Readonly<Record<AnimalId, Coat>> = {
  elk: {
    hide: BUFF.base,
    dark: HIDE.dark,
    pale: BUFF.light,
    line: HIDE.outline,
    rack: HIDE.base,
    far: HIDE.outline,
  },
  muledeer: {
    hide: BUFF.dark,
    dark: HIDE.dark,
    pale: BUFF.hot,
    line: HIDE.outline,
    rack: HIDE.light,
    far: HIDE.dark,
  },
  whitetail: {
    hide: HIDE.base,
    dark: HIDE.dark,
    pale: BUFF.hot,
    line: HIDE.outline,
    rack: BUFF.light,
    far: HIDE.dark,
  },
  pronghorn: {
    hide: HIDE.light,
    dark: HIDE.dark,
    pale: BUFF.hot,
    line: HIDE.outline,
    rack: HIDE.outline,
    far: HIDE.base,
  },
};

/** Some outlines, with a `Path2D` of them where the platform has one (not under test). */
interface Part {
  polys: readonly (readonly number[])[];
  closed: boolean;
  path: Path2D | null;
}

function trace(
  to: CanvasRenderingContext2D | Path2D,
  polys: readonly (readonly number[])[],
  closed: boolean,
  dx: number,
  dy: number,
): void {
  for (let j = 0; j < polys.length; j++) {
    const p = polys[j] as readonly number[];
    for (let i = 0; i < p.length; i += 2) {
      const x = (p[i] as number) + dx;
      const y = (p[i + 1] as number) + dy;
      if (i === 0) to.moveTo(x, y);
      else to.lineTo(x, y);
    }
    if (closed) to.closePath();
  }
}

const HAS_PATH = typeof Path2D !== 'undefined';

function part(polys: readonly (readonly number[])[], closed: boolean): Part {
  let path: Path2D | null = null;
  if (HAS_PATH) {
    path = new Path2D();
    trace(path, polys, closed, 0, 0);
  }
  return { polys, closed, path };
}

interface Kit {
  body: Part;
  /** The body and the body again moved toward the light: filled even-odd, their difference. */
  shadeRight: Part;
  shadeLeft: Part;
  behind: Part;
  marks: readonly Part[];
  beams: Part;
  tines: Part;
  solid: Part;
}

/** The body twice, the second copy moved by `dx`, `dy`. */
function doubled(body: readonly number[], dx: number, dy: number): Part {
  const moved: number[] = [];
  for (let i = 0; i < body.length; i += 2) {
    moved.push((body[i] as number) + dx, (body[i + 1] as number) + dy);
  }
  return part([body, moved], true);
}

function kit(id: AnimalId): Kit {
  const s = ANIMAL_SHAPES[id];
  return {
    body: part([s.body], true),
    // The light is at the top-left of the screen whichever way the animal faces.
    shadeRight: doubled(s.body, -SHADE, SHADE),
    shadeLeft: doubled(s.body, SHADE, SHADE),
    behind: part(s.behind, true),
    marks: s.marks.map((m) => part([m.poly], true)),
    beams: part(s.rack.lines.slice(0, s.rack.beams), false),
    tines: part(s.rack.lines, false),
    solid: part(s.rack.solid, true),
  };
}

const KITS: Readonly<Record<AnimalId, Kit>> = Object.fromEntries(
  ANIMAL_IDS.map((id) => [id, kit(id)]),
) as Record<AnimalId, Kit>;

function fill(ctx: CanvasRenderingContext2D, p: Part, evenOdd: boolean): void {
  if (p.path) {
    if (evenOdd) ctx.fill(p.path, 'evenodd');
    else ctx.fill(p.path);
    return;
  }
  ctx.beginPath();
  trace(ctx, p.polys, p.closed, 0, 0);
  if (evenOdd) ctx.fill('evenodd');
  else ctx.fill();
}

function stroke(ctx: CanvasRenderingContext2D, p: Part): void {
  if (p.path) {
    ctx.stroke(p.path);
    return;
  }
  ctx.beginPath();
  trace(ctx, p.polys, p.closed, 0, 0);
  ctx.stroke();
}

function clip(ctx: CanvasRenderingContext2D, p: Part): void {
  if (p.path) {
    ctx.clip(p.path);
    return;
  }
  ctx.beginPath();
  trace(ctx, p.polys, p.closed, 0, 0);
  ctx.clip();
}

/** Antlers or horns at the size they can be drawn at: solids, hairlines, or only the beams. */
function drawRack(
  ctx: CanvasRenderingContext2D,
  k: Kit,
  px: number,
  hair: number,
  colour: string,
  line: string,
  outlined: boolean,
): void {
  if (px >= SIZES.solidRack) {
    if (outlined) {
      // The outline first and twice as wide: the fill covers its inner half and every
      // line where a tine meets the beam.
      ctx.strokeStyle = line;
      ctx.lineWidth = hair * 2;
      stroke(ctx, k.solid);
    }
    ctx.fillStyle = colour;
    fill(ctx, k.solid, false);
    return;
  }
  // Too small for a pale antler with an edge: a dark hairline reads against sky and sand.
  ctx.strokeStyle = line;
  ctx.lineWidth = Math.max(hair, HAIRLINE);
  stroke(ctx, px >= SIZES.tines ? k.tines : k.beams);
}

function toneOf(c: Coat, tone: AnimalMark['tone']): string {
  return tone === 'dark' ? c.dark : tone === 'pale' ? c.pale : c.line;
}

/**
 * Draws animal `id` with the middle of its chest line at `(cx, cy)`, context coordinates
 * (+y DOWN). No allocations: called every frame.
 */
export function drawAnimal(
  ctx: CanvasRenderingContext2D,
  id: AnimalId,
  cx: number,
  cy: number,
  look: AnimalLook,
): void {
  const s = ANIMAL_SHAPES[id];
  const kt = KITS[id];
  const c = COATS[id];
  const k = look.chestPx;
  const f = look.facing;
  /** The chest in device px, and one device px in chest units. */
  const px = k / look.u;
  const hair = look.u / k;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k * f, -k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (px >= SIZES.behind) {
    ctx.save();
    ctx.translate(s.rack.farDx, s.rack.farDy);
    drawRack(ctx, kt, px, hair, c.dark, c.line, false);
    ctx.restore();
    ctx.fillStyle = c.far;
    fill(ctx, kt.behind, false);
    ctx.strokeStyle = c.line;
    ctx.lineWidth = hair;
    stroke(ctx, kt.behind);
  }

  ctx.fillStyle = c.hide;
  fill(ctx, kt.body, false);
  ctx.save();
  clip(ctx, kt.body);
  for (let i = 0; i < s.marks.length; i++) {
    const m = s.marks[i] as AnimalMark;
    if (px < m.minPx) continue;
    ctx.fillStyle = toneOf(c, m.tone);
    fill(ctx, kt.marks[i] as Part, false);
  }
  if (px >= SIZES.shade) {
    ctx.globalAlpha = SHADE_ALPHA;
    ctx.fillStyle = c.line;
    fill(ctx, f === 1 ? kt.shadeRight : kt.shadeLeft, true);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.strokeStyle = c.line;
  ctx.lineWidth = hair;
  stroke(ctx, kt.body);

  drawRack(ctx, kt, px, hair, c.rack, c.line, true);
  ctx.restore();

  if (look.vitals === 'none') return;
  const vx = cx + vitalCentreX(id, f) * k;
  const vy = cy - vitalCentreY(id) * k;
  const vr = vitalRadius(id) * k;
  const u = look.u;
  if (look.vitals === 'faint') {
    // A hairline, pale over dark so it shows on any coat, and mostly seen through.
    ctx.beginPath();
    ctx.arc(vx, vy, vr, 0, TAU);
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3 * u;
    ctx.stroke();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = PAPER.hot;
    ctx.lineWidth = u;
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  // Shown: a pale ring with a dark edge, clear on any coat, and a centre tick.
  const w = Math.max(1.5 * u, 0.012 * k);
  const tick = Math.max(3 * u, 0.05 * k);
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? INK : PAPER.hot;
    ctx.lineWidth = pass === 0 ? w + 2 * u : w;
    const t = pass === 0 ? tick + u : tick;
    ctx.beginPath();
    ctx.arc(vx, vy, vr, 0, TAU);
    ctx.moveTo(vx - t, vy);
    ctx.lineTo(vx + t, vy);
    ctx.moveTo(vx, vy - t);
    ctx.lineTo(vx, vy + t);
    ctx.stroke();
  }
}
