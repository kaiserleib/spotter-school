// The six steel plates (docs/design.md → "Plates"). Metric players see the cm sizes, which
// are their own round numbers, not conversions.
import type { PlateId, PlateShape, UnitSystem } from '../sim/types';

export interface PlateDef {
  id: PlateId;
  /** Short name for prompts and the card: "IPSC", "12 ROUND". */
  name: Record<UnitSystem, string>;
  shape: PlateShape;
  /** Width and height: inches (imperial), centimetres (metric). */
  w: Record<UnitSystem, number>;
  h: Record<UnitSystem, number>;
}

const plate = (
  id: PlateId,
  shape: PlateShape,
  wIn: number,
  hIn: number,
  wCm: number,
  hCm: number,
  nameIn: string,
  nameCm: string,
): PlateDef => ({
  id,
  shape,
  name: { imperial: nameIn, metric: nameCm },
  w: { imperial: wIn, metric: wCm },
  h: { imperial: hIn, metric: hCm },
});

export const PLATES: readonly PlateDef[] = [
  plate('ipsc', 'ipsc', 18, 30, 45, 75, 'IPSC', 'IPSC'),
  plate('ipsc66', 'ipsc', 12, 20, 30, 50, '66% IPSC', '66% IPSC'),
  plate('round12', 'round', 12, 12, 30, 30, '12 ROUND', '30 ROUND'),
  plate('square10', 'rect', 10, 10, 25, 25, '10 SQUARE', '25 SQUARE'),
  plate('round8', 'round', 8, 8, 20, 20, '8 ROUND', '20 ROUND'),
  plate('diamond6', 'diamond', 6, 6, 15, 15, '6 DIAMOND', '15 DIAMOND'),
];

export const PLATE_IDS: readonly PlateId[] = PLATES.map((p) => p.id);

export function plateById(id: PlateId): PlateDef {
  return PLATES.find((p) => p.id === id) as PlateDef;
}

/** An IPSC plate is a body with a head: the head is the top fifth, a third as wide, centred. */
export const IPSC_HEAD = { heightFrac: 0.2, widthFrac: 1 / 3 } as const;

/** "18×30 IN", "30 CM" (one number when the plate is as wide as it is tall). */
export function plateSizeLabel(p: PlateDef, system: UnitSystem): string {
  const unit = system === 'imperial' ? 'IN' : 'CM';
  const w = p.w[system];
  const h = p.h[system];
  return w === h ? `${w} ${unit}` : `${w}×${h} ${unit}`;
}
