// PLACEHOLDER GAME. The first build wave deletes this folder (and content/placeholder.ts,
// art/placeholder.sprites.ts, the placeholder types and events) and puts the real
// features in their own folders. It exists so the scaffold runs end to end and shows
// one of everything: systems, draw layers, a content table, events, sprites, a test.
//
// The game: steer the craft, catch the stars, dodge the rocks. Three lives.
import { FALLERS, PLACEHOLDER, rampAt } from '../../content/placeholder';
import { clamp, lerp } from '../../engine/math';
import { createRng } from '../../engine/rng';
import { VOID, WHITE } from '../../gfx/palette';
import type { Renderer, SpriteOpts } from '../../gfx/renderer';
import { WORLD_H, WORLD_W, type Faller, type FallerKind } from '../../sim/types';
import type { DrawLayer, System, World } from '../../sim/world';
import type { GameModule } from '../module';

const P = PLACEHOLDER.player;
const S = PLACEHOLDER.spawn;

// Per-world module state lives beside the world, not in module variables, so two
// worlds (a test and the game, two test runs) never share a timer.
interface State {
  spawnT: number;
}
const states = new WeakMap<World, State>();
// Reused for every sprite draw: no options object per entity per frame.
const SPRITE: SpriteOpts = { frame: 0 };

function stateOf(w: World): State {
  let s = states.get(w);
  if (!s) {
    s = { spawnT: S.intervalStart };
    states.set(w, s);
  }
  return s;
}

/**
 * Starts the run, optionally `startT` seconds in. This is the "jump to moment" hook
 * (`?t=`): store screenshots and ad capture skip straight to a photogenic point.
 * A real game restores whatever a level script would have done by then.
 */
export function startRun(w: World, startT = 0): void {
  w.run.time = Math.max(0, startT);
  w.events.emit('runStarted', { time: w.run.time });
  w.events.emit('songRequested', { id: 'theme' });
}

const playerSystem: System = {
  name: 'player',
  update(w, dt) {
    const p = w.player;
    p.prevX = p.x;
    p.prevY = p.y;
    if (w.phase !== 'play') return;
    const i = w.input;
    if (i.targetX !== null && i.targetY !== null) {
      const dx = i.targetX - p.x;
      const dy = i.targetY - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 0.01) {
        // Full speed until the last few px, then ease in: no overshoot, no teleport.
        const v = Math.min(P.speed, (d / P.arrive) * P.speed);
        p.vx = (dx / d) * v;
        p.vy = (dy / d) * v;
      } else p.vx = p.vy = 0;
    } else {
      p.vx = i.x * P.speed;
      p.vy = i.y * P.speed;
    }
    p.x = clamp(p.x + p.vx * dt, P.margin, WORLD_W - P.margin);
    p.y = clamp(p.y + p.vy * dt, P.margin, WORLD_H - P.margin);
    if (p.invulnT > 0) p.invulnT = Math.max(0, p.invulnT - dt);
  },
};

const spawnSystem: System = {
  name: 'spawn',
  update(w, dt) {
    if (w.phase !== 'play') return;
    w.run.time += dt;
    const s = stateOf(w);
    s.spawnT -= dt;
    if (s.spawnT > 0) return;
    const k = rampAt(w.run.time);
    s.spawnT += lerp(S.intervalStart, S.intervalMin, k);
    const kind = w.rng.chance(lerp(S.badChanceStart, S.badChanceEnd, k)) ? 'bad' : 'good';
    spawnFaller(w, kind, w.rng.range(S.margin, WORLD_W - S.margin));
  },
};

/** Drops one faller in at the top. Also the `?sandbox` test key's entry point. */
export function spawnFaller(w: World, kind: FallerKind, x: number): Faller | null {
  const f = w.fallers.spawn();
  if (!f) return null;
  const def = FALLERS[kind];
  f.id = w.nextId();
  f.kind = kind;
  f.r = def.radius;
  f.x = f.prevX = x;
  f.y = f.prevY = -def.radius;
  f.vx = 0;
  f.vy = w.rng.range(def.speedMin, def.speedMax) * lerp(1, S.speedMulMax, rampAt(w.run.time));
  f.t = 0;
  return f;
}

const fallerSystem: System = {
  name: 'fallers',
  update(w, dt) {
    const p = w.player;
    const items = w.fallers.items;
    // Indexed loop over the pool: no closure per tick.
    for (let i = 0; i < w.fallers.count; i++) {
      const f = items[i] as Faller;
      if (!f.active) continue;
      f.prevX = f.x;
      f.prevY = f.y;
      f.y += f.vy * dt;
      f.t += dt;
      if (f.y - f.r > WORLD_H) {
        w.fallers.release(f);
        continue;
      }
      if (w.phase !== 'play') continue;
      const dx = f.x - p.x;
      const dy = f.y - p.y;
      const rr = f.r + p.r;
      if (dx * dx + dy * dy > rr * rr) continue;
      if (f.kind === 'good') {
        w.fallers.release(f);
        const delta = FALLERS.good.score;
        w.run.score += delta;
        w.events.emit('fallerCaught', { kind: f.kind, x: f.x, y: f.y });
        w.events.emit('scoreChanged', { score: w.run.score, delta, x: f.x, y: f.y });
        w.events.emit('sfx', { id: 'catch', x: f.x });
      } else if (!w.god && p.invulnT <= 0) {
        w.fallers.release(f);
        hurt(w, f.x, f.y);
      }
    }
  },
};

function hurt(w: World, x: number, y: number): void {
  w.run.lives--;
  w.player.invulnT = P.invuln;
  w.events.emit('playerHit', { x, y });
  w.events.emit('lifeLost', { livesLeft: w.run.lives });
  w.events.emit('sfx', { id: 'hit', x });
  w.events.emit('shake', { mag: 3, dur: 0.25 });
  w.events.emit('haptic', { kind: 'heavy' });
  if (w.run.lives > 0) return;
  w.phase = 'over';
  w.events.emit('sfx', { id: 'game_over' });
  w.events.emit('runOver', { victory: false });
}

// Presentation randomness never comes from world.rng: drawing must not change the sim.
const STARS = (() => {
  const rng = createRng('placeholder-bg');
  return Array.from({ length: 40 }, () => ({
    x: rng.int(0, WORLD_W - 1),
    y: rng.range(0, WORLD_H),
    speed: rng.pick([8, 14, 24]),
  }));
})();

const backgroundLayer: DrawLayer = {
  name: 'background',
  z: 0,
  draw(w, r) {
    r.rect(0, 0, WORLD_W, WORLD_H, VOID.void);
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i]!;
      const y = (s.y + w.time * s.speed) % WORLD_H;
      r.rect(s.x, y, 1, 1, s.speed > 20 ? WHITE : s.speed > 10 ? VOID.haze : VOID.grid);
    }
  },
};

function drawFallers(w: World, r: Renderer, alpha: number): void {
  const items = w.fallers.items;
  for (let i = 0; i < w.fallers.count; i++) {
    const f = items[i] as Faller;
    if (!f.active) continue;
    SPRITE.frame = Math.floor(f.t * 4);
    r.sprite(FALLERS[f.kind].sprite, lerp(f.prevX, f.x, alpha), lerp(f.prevY, f.y, alpha), SPRITE);
  }
}

const playerLayer: DrawLayer = {
  name: 'player',
  z: 60,
  draw(w, r, alpha) {
    const p = w.player;
    // Blink while invulnerable.
    if (p.invulnT > 0 && Math.floor(p.invulnT * 12) % 2 === 0) return;
    SPRITE.frame = Math.floor(w.time * 8);
    r.sprite(P.sprite, lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha), SPRITE);
  },
};

export const placeholderModule: GameModule = {
  name: 'placeholder',
  init(w) {
    stateOf(w);
  },
  systems: [playerSystem, spawnSystem, fallerSystem],
  layers: [backgroundLayer, { name: 'fallers', z: 40, draw: drawFallers }, playerLayer],
};
