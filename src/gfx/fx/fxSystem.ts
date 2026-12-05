import type { GameEvents } from '../../engine/events';
import { createRng, type Rng } from '../../engine/rng';
import { platform, type HapticKind } from '../../platform';
import { WORLD_W } from '../../sim/types';
import type { DrawLayer, System, World } from '../../sim/world';
import type { Renderer } from '../renderer';
import { requestHitstop } from './hitstop';
import { PK, ParticlePool, RAMP, type RampId } from './particles';
import { ScorePopups } from './popups';
import { Shake } from './shake';
import { Toasts } from './toasts';

export const FX_Z = 70;
/** Above the playfield and the stick, below the HUD (100): toasts never shake. */
export const FX_OVERLAY_Z = 95;

let hapticsEnabled = true;

/** The settings screen flips this; on by default. */
export function setHapticsEnabled(on: boolean): void {
  hapticsEnabled = on;
}

export function hapticsAreEnabled(): boolean {
  return hapticsEnabled;
}

export interface FxOptions {
  /** Default: `platform.haptics.impact`, when haptics are enabled. */
  haptic?: (kind: HapticKind) => void;
  /** Default: `requestHitstop` (gated, wired to the loop by main.ts). */
  hitstop?: (dur: number) => void;
}

function defaultHaptic(kind: HapticKind): void {
  if (hapticsEnabled) platform.haptics.impact(kind);
}

function defaultHitstop(dur: number): void {
  requestHitstop(dur);
}

/** The centre of the scope (docs/design.md → "The screen"). */
const HAND_X = 120;
const HAND_Y = 116;

/**
 * Listens to world events and draws the juice. Never writes world state and
 * never touches `world.rng`: it has its own rng, so having fx attached can't
 * change the sim.
 */
export class Fx {
  readonly particles = new ParticlePool();
  readonly shake = new Shake();
  readonly toasts = new Toasts();
  readonly popups = new ScorePopups();

  private rng: Rng = createRng('fx');
  private offs: (() => void)[] = [];
  private tick = 0;
  private readonly haptic: (kind: HapticKind) => void;
  private readonly hitstop: (dur: number) => void;

  constructor(opts: FxOptions = {}) {
    this.haptic = opts.haptic ?? defaultHaptic;
    this.hitstop = opts.hitstop ?? defaultHitstop;
  }

  /** Subscribes to `w.events` and resets all effects. Returns an unsubscribe. */
  attach(w: World): () => void {
    this.detach();
    // Seeded from the run so replays look the same, but a separate stream from world.rng.
    this.rng = createRng(`${w.run.seed}#fx`);
    this.clear();
    const ev = w.events;
    this.offs = [
      // The game's own reactions (the juice ticket adds stamps and the rest in src/game/juice).
      ev.on('questionGraded', this.onQuestionGraded),
      // Generic.
      ev.on('scoreChanged', this.onScoreChanged),
      ev.on('shake', this.onShake),
      ev.on('hitstop', this.onHitstop),
      ev.on('haptic', this.onHaptic),
      ev.on('toast', this.onToast),
    ];
    return () => this.detach();
  }

  detach(): void {
    for (const off of this.offs) off();
    this.offs = [];
  }

  clear(): void {
    this.particles.clear();
    this.shake.reset();
    this.toasts.clear();
    this.popups.clear();
  }

  update(dt: number): void {
    this.tick++;
    this.particles.update(dt);
    this.popups.update(dt);
    this.toasts.update(dt);
    this.shake.update(dt, this.rng);
  }

  /** Playfield effects: everything that shakes with the world. */
  draw(r: Renderer, alpha = 1): void {
    // Seconds behind the latest tick this frame shows (0 at alpha 1).
    this.particles.draw(r, this.tick, (1 - alpha) / 60);
    this.popups.draw(r, this.tick);
  }

  /** Banners: drawn unshaken, over everything but the HUD. */
  drawOverlay(r: Renderer): void {
    this.toasts.draw(r, WORLD_W);
  }

  /** An expanding outline circle. */
  ring(x: number, y: number, ramp: RampId, r0: number, grow: number, ttl = 0.22): void {
    this.particles.spawn(PK.ring, x, y, 0, 0, ttl, ramp, r0, 0, 1, grow);
  }

  /** `n` sparks fanned ±`spread` rad around direction `dir`. */
  sparks(
    n: number,
    x: number,
    y: number,
    dir: number,
    spread: number,
    ramp: RampId,
    speed = 90,
  ): void {
    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      const a = dir + rng.range(-spread, spread);
      const s = speed * rng.range(0.6, 1.4);
      this.particles.spawn(
        PK.spark,
        x,
        y,
        Math.cos(a) * s,
        Math.sin(a) * s,
        rng.range(0.12, 0.24),
        ramp,
        1,
        120,
        0.05,
      );
    }
  }

  /** `n` square shards thrown outward and pulled down by gravity. */
  shards(n: number, x: number, y: number, ramp: RampId, gravity = 420): void {
    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      this.particles.spawn(
        PK.shard,
        x + rng.range(-3, 3),
        y + rng.range(-3, 3),
        rng.range(-70, 70),
        rng.range(-110, -20),
        rng.range(0.3, 0.5),
        ramp,
        rng.int(2, 3),
        gravity,
      );
    }
  }

  // Listeners copy what they need off the payload and never keep it.

  private readonly onQuestionGraded = (p: GameEvents['questionGraded']): void => {
    const x = HAND_X;
    const y = HAND_Y;
    if (p.right) {
      this.ring(x, y, RAMP.yellow, 2, 60, 0.25);
      this.sparks(5, x, y, -Math.PI / 2, Math.PI, RAMP.yellow, 70);
      this.haptic('light');
    } else {
      this.shards(6, x, y, RAMP.steel);
      this.ring(x, y, RAMP.pink, 3, 90, 0.3);
      this.hitstop(0.06);
    }
  };

  private readonly onScoreChanged = (p: GameEvents['scoreChanged']): void => {
    if (p.delta > 0) this.popups.spawn(p.x, p.y, p.delta);
  };

  private readonly onShake = (p: GameEvents['shake']): void => this.shake.add(p.mag, p.dur);
  private readonly onHitstop = (p: GameEvents['hitstop']): void => this.hitstop(p.dur);
  private readonly onHaptic = (p: GameEvents['haptic']): void => this.haptic(p.kind);
  private readonly onToast = (p: GameEvents['toast']): void => this.toasts.push(p.text);
}

// One Fx per world: the module is a singleton, but tests and scenes make many worlds.
const instances = new WeakMap<World, Fx>();

/** The Fx attached to a world by `fxModule.init`, if any. */
export function fxFor(w: World): Fx | undefined {
  return instances.get(w);
}

export function initFx(w: World): void {
  const fx = new Fx();
  fx.attach(w);
  instances.set(w, fx);
}

export const fxSystem: System = {
  name: 'fx',
  update(w, dt) {
    instances.get(w)?.update(dt);
  },
};

export const fxLayers: readonly DrawLayer[] = [
  {
    // Before the background (z 0), so the whole playfield shakes together.
    name: 'fxShake',
    z: -1,
    draw(w, r) {
      const fx = instances.get(w);
      r.shakeX = fx ? fx.shake.x : 0;
      r.shakeY = fx ? fx.shake.y : 0;
    },
  },
  {
    name: 'fx',
    z: FX_Z,
    draw(w, r, alpha) {
      instances.get(w)?.draw(r, alpha);
    },
  },
  {
    name: 'fxOverlay',
    z: FX_OVERLAY_Z,
    draw(w, r) {
      r.shakeX = 0;
      r.shakeY = 0;
      instances.get(w)?.drawOverlay(r);
    },
  },
];
