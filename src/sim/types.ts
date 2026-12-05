// Core contracts. Change only additively; note changes in your ticket's "Contract changes".

export type EntityId = number;

/** Playfield, logical px. Origin top-left, +y down. Matches `engine/display.ts`. */
export const WORLD_W = 240;
export const WORLD_H = 400;

/** One tick of player intent. Written before any system runs (input module, bots, tests). */
export interface Intent {
  /** Stick/keys vector, each -1..1, length ≤ 1. Used when the target is null. */
  x: number;
  y: number;
  /** Mouse mode: the playfield point to move toward; null on stick/keys. */
  targetX: number | null;
  targetY: number | null;
  /** True on the tick the player taps, clicks or presses confirm. */
  action: boolean;
}

/** Every pooled entity. `active=false` means the slot is free. */
export interface Body {
  active: boolean;
  id: EntityId;
  /** Center, logical px. */
  x: number;
  y: number;
  /** For render interpolation; set at the start of each tick by the owning system. */
  prevX: number;
  prevY: number;
  /** px / second */
  vx: number;
  vy: number;
  /** Collision radius. */
  r: number;
}

// --- PLACEHOLDER GAME: the first build wave replaces everything below with the real entities. ---

export interface Player extends Body {
  /** Seconds of invulnerability left after a hit (the sprite blinks). */
  invulnT: number;
}

export const FALLER_KINDS = ['good', 'bad'] as const;
export type FallerKind = (typeof FALLER_KINDS)[number];

export interface Faller extends Body {
  kind: FallerKind;
  /** Seconds alive, for animation. */
  t: number;
}
