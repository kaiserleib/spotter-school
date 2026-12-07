// Drawing the Hunt's animals on the hi-res layer. Presentation only.
// STUB (T31): fills the outline in one colour. T31 draws the real animals.
import type { AnimalId } from '../content/animals';
import { ANIMAL_SHAPES } from '../content/animalShapes';
import { vitalCentreX, vitalCentreY, vitalRadius } from '../optics/animal';
import { RUST } from './palette';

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
  const p = ANIMAL_SHAPES[id].body;
  const k = look.chestPx;
  ctx.beginPath();
  for (let i = 0; i < p.length; i += 2) {
    const x = cx + (p[i] as number) * look.facing * k;
    const y = cy - (p[i + 1] as number) * k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = RUST.dark;
  ctx.fill();
  if (look.vitals !== 'none') {
    ctx.beginPath();
    ctx.arc(
      cx + vitalCentreX(id, look.facing) * k,
      cy - vitalCentreY(id) * k,
      vitalRadius(id) * k,
      0,
      Math.PI * 2,
    );
    ctx.globalAlpha = look.vitals === 'faint' ? 0.35 : 1;
    ctx.strokeStyle = RUST.hot;
    ctx.lineWidth = look.u;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
