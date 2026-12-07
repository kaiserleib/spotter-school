// The Hunt's numbers (docs/design.md → "The Hunt"): what makes a hunt question fair for a
// rifle, and how light its winds are. The animals are in `animals.ts`, the range bands in
// `items.ts`.
export const HUNT_RULES = {
  /** A chest that reads under this many mils is not asked. */
  minChestMils: 0.5,
  /**
   * Nor one that reads over this many: it has to be measured against the reticle, and no
   * pattern's marks reach further than 5 mils from the centre. (An elk inside about 155
   * yards fills the glass; it is asked from there out.)
   */
  maxChestMils: 4.5,
  /**
   * The hold-over has to be laid with the reticle, so it stays this far inside what the
   * aim can be dragged to (`SCOPE_VIEW.aimLimit` at the power the question starts at),
   * mils: room to see the animal under the reticle and to overshoot a little.
   */
  holdRoom: 0.5,
  /** The wind's hold-off is never wider than this share of the hold limit. */
  windShare: 0.5,
  /** Winds are light: these indexes of `WIND_STRENGTHS`. */
  windStrengths: [0, 1],
  /** This share of questions has no wind at all. */
  calmChance: 0.25,
} as const;
