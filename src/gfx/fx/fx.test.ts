import type { GameEvents } from '../../engine/events';
import { afterEach, describe, expect, it } from 'vitest';
import { createRng } from '../../engine/rng';
import { createGame, createHeadlessGame, type Game } from '../../game/game';
import { juiceModule } from '../../game/juice';
import { MODULES, SIM_MODULES } from '../../game/modules';
import { startRun } from '../../game/lesson';
import { platform, setPlatform, type HapticKind } from '../../platform';
import { WORLD_H } from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { HUES, WHITE } from '../palette';
import type { Renderer } from '../renderer';
import { Fx, fxFor, fxModule, hapticsAreEnabled, setHapticsEnabled, setHitstopSink } from './index';
import { HITSTOP_MAX, HitstopGate, requestHitstop } from './hitstop';
import { PARTICLE_CAPACITY, PK, ParticlePool, RAMP, SPARK_SOFT_CAP } from './particles';
import { POPUP_CAPACITY, ScorePopups, popupColor } from './popups';
import { SHAKE_MAX, Shake } from './shake';
import { TOAST_QUEUE_MAX, TOAST_TIME, TOAST_Y, Toasts } from './toasts';

const DT = 1 / 60;
const RIGHT: GameEvents['questionGraded'] = {
  kind: 'dope',
  right: true,
  cause: null,
  items: [{ item: 0, right: true }],
  flown: true,
};
const WRONG: GameEvents['questionGraded'] = { ...RIGHT, right: false, cause: 'elev' };

function setup(log: string[] = []): { w: World; fx: Fx } {
  const w = createWorld({ seed: 'fx-test' });
  const fx = new Fx({
    haptic: (k) => log.push(`haptic ${k}`),
    hitstop: (d) => log.push(`hitstop ${d}`),
  });
  fx.attach(w);
  return { w, fx };
}

function countKind(p: ParticlePool, kind: number): number {
  let n = 0;
  for (let i = 0; i < p.count; i++) if (p.kind[i] === kind) n++;
  return n;
}

describe('ParticlePool', () => {
  it('holds at least 256 and drops spawns past capacity without throwing', () => {
    const p = new ParticlePool();
    expect(PARTICLE_CAPACITY).toBeGreaterThanOrEqual(256);
    for (let i = 0; i < PARTICLE_CAPACITY + 50; i++) p.spawn(PK.shard, 0, 0, 0, 0, 1, RAMP.pink);
    expect(p.count).toBe(PARTICLE_CAPACITY);
    expect(p.dropped).toBe(50);
  });

  it('never allocates after construction', () => {
    const p = new ParticlePool();
    const arrays = [p.x, p.y, p.vx, p.vy, p.g, p.drag, p.life, p.ttl, p.size, p.grow];
    const buffers = arrays.map((a) => a.buffer);
    const rng = createRng('pool');
    let peak = 0;
    for (let tick = 0; tick < 600; tick++) {
      for (let i = 0; i < 20; i++) {
        p.spawn(rng.int(0, 3) as 0, 0, 0, rng.range(-50, 50), 0, rng.range(0.05, 1), RAMP.cyan);
      }
      p.update(DT);
      peak = Math.max(peak, p.count);
      expect(p.count).toBeLessThanOrEqual(p.capacity);
    }
    expect(peak).toBeGreaterThan(SPARK_SOFT_CAP);
    expect([p.x, p.y, p.vx, p.vy, p.g, p.drag, p.life, p.ttl, p.size, p.grow]).toEqual(arrays);
    arrays.forEach((a, i) => {
      expect(a.buffer).toBe(buffers[i]);
      expect(a.length).toBe(PARTICLE_CAPACITY);
    });
    expect(p.kind.length).toBe(PARTICLE_CAPACITY);
    expect(p.ramp.length).toBe(PARTICLE_CAPACITY);
  });

  it('throttles sparks near the cap, but not other kinds', () => {
    const p = new ParticlePool();
    for (let i = 0; i <= SPARK_SOFT_CAP; i++) p.spawn(PK.shard, 0, 0, 0, 0, 1, RAMP.pink);
    expect(p.spawn(PK.spark, 0, 0, 0, 0, 1, RAMP.white)).toBe(-1);
    expect(p.spawn(PK.shard, 0, 0, 0, 0, 1, RAMP.pink)).toBeGreaterThanOrEqual(0);
  });

  it('moves, applies gravity and drag, and expires particles', () => {
    const p = new ParticlePool();
    p.spawn(PK.shard, 0, 0, 60, 0, 0.5, RAMP.pink);
    p.spawn(PK.shard, 0, 0, 60, 0, 0.5, RAMP.pink, 1, 100, 0.1);
    p.update(0.25);
    expect(p.x[0]).toBeCloseTo(15);
    expect(p.x[1] as number).toBeLessThan(15);
    expect(p.y[0]).toBe(0);
    expect(p.y[1] as number).toBeGreaterThan(0);
    p.update(0.3);
    expect(p.count).toBe(0);
  });
});

describe('Shake', () => {
  it('offsets in whole pixels, capped at 3 px, decaying to exactly 0', () => {
    const s = new Shake();
    const rng = createRng('shake');
    s.add(20, 0.5);
    let maxSeen = 0;
    for (let i = 0; i < 20; i++) {
      s.update(DT, rng);
      expect(Number.isInteger(s.x) && Number.isInteger(s.y)).toBe(true);
      maxSeen = Math.max(maxSeen, Math.abs(s.x), Math.abs(s.y));
    }
    expect(SHAKE_MAX).toBe(3);
    expect(maxSeen).toBeLessThanOrEqual(SHAKE_MAX);
    expect(maxSeen).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) s.update(DT, rng);
    expect(Object.is(s.x, 0) && Object.is(s.y, 0)).toBe(true);
    expect(s.current()).toBe(0);
    expect(s.active).toBe(false);
  });

  it('keeps the stronger shake and ignores bad input', () => {
    const s = new Shake();
    s.add(3, 0.25);
    s.add(1, 5);
    expect(s.current()).toBe(3);
    s.add(NaN, 1);
    s.add(2, 0);
    expect(s.current()).toBe(3);
  });

  it('stops drawing from its rng once it is over', () => {
    const s = new Shake();
    const rng = createRng('idle');
    s.add(3, 0.1);
    for (let i = 0; i < 10; i++) s.update(DT, rng);
    const probe = createRng('idle');
    let used = 0;
    const after = rng.next();
    while (probe.next() !== after) used++;
    for (let i = 0; i < 10; i++) s.update(DT, rng);
    expect(rng.next()).toBe(probe.next());
    expect(used).toBeGreaterThan(0);
  });
});

describe('HitstopGate', () => {
  it('caps a request and ignores requests while one is running', () => {
    let now = 0;
    const g = new HitstopGate(() => now);
    expect(g.request(1)).toBe(HITSTOP_MAX);
    now = 50;
    expect(g.request(0.05)).toBe(0);
    now = 121;
    expect(g.request(0.05)).toBe(0.05);
    expect(g.request(0)).toBe(0);
  });

  it('forwards to the sink, and is a no-op without one', () => {
    setHitstopSink(null);
    expect(requestHitstop(0.05)).toBe(false);
    const got: number[] = [];
    setHitstopSink((s) => got.push(s));
    expect(requestHitstop(0.05)).toBe(true);
    expect(got).toEqual([0.05]);
    setHitstopSink(null);
  });
});

describe('Toasts', () => {
  it('shows one line at a time for 1.2 s, in the top third', () => {
    const t = new Toasts();
    t.push('FIRST');
    t.push('SECOND');
    expect(t.text).toBe('FIRST');
    expect(t.queued).toBe(1);
    for (let i = 0; i < Math.ceil(TOAST_TIME / DT) - 2; i++) t.update(DT);
    expect(t.text).toBe('FIRST');
    for (let i = 0; i < 4; i++) t.update(DT);
    expect(t.text).toBe('SECOND');
    for (let i = 0; i < Math.ceil(TOAST_TIME / DT) + 2; i++) t.update(DT);
    expect(t.visible).toBe(false);
    expect(TOAST_Y).toBeLessThan(WORLD_H / 3);
  });

  it('drops the oldest waiting line under a flood', () => {
    const t = new Toasts();
    for (let i = 0; i < TOAST_QUEUE_MAX + 5; i++) t.push(`T${i}`);
    expect(t.text).toBe('T0');
    expect(t.queued).toBe(TOAST_QUEUE_MAX);
    for (let i = 0; i < Math.ceil(TOAST_TIME / DT) + 1; i++) t.update(DT);
    expect(t.text).toBe('T5');
    t.push('');
    expect(t.queued).toBe(TOAST_QUEUE_MAX - 1);
  });
});

describe('ScorePopups', () => {
  it('bigger scores read hotter', () => {
    expect(popupColor(10)).toBe(HUES.cyan);
    expect(popupColor(50)).toBe(HUES.yellow);
    expect(popupColor(100)).toBe(WHITE);
  });

  it('recycles the oldest when full', () => {
    const p = new ScorePopups();
    for (let i = 0; i < POPUP_CAPACITY; i++) {
      p.spawn(0, 0, i);
      p.update(DT);
    }
    p.spawn(0, 0, 999);
    expect(p.count).toBe(POPUP_CAPACITY);
    expect(p.items.some((x) => x.text === '+0')).toBe(false);
    expect(p.items.some((x) => x.text === '+999')).toBe(true);
    for (let i = 0; i < 60; i++) p.update(DT);
    expect(p.count).toBe(0);
  });
});

describe('Fx reactions', () => {
  it("leaves the app's own events to the juice module: no stand-in reaction", () => {
    const log: string[] = [];
    const { w, fx } = setup(log);
    w.events.emit('questionGraded', RIGHT);
    w.events.emit('questionGraded', WRONG);
    w.events.emit('questionGraded', { ...WRONG, flown: false });
    w.events.emit('shotFired', { tof: 1, range: 500 });
    w.events.emit('shotLanded', { hit: true, x: 0, y: 0, range: 500 });
    w.events.emit('shotLanded', { hit: false, x: 1, y: 0, range: 500 });
    expect(fx.particles.count).toBe(0);
    expect(fx.shake.active).toBe(false);
    expect(log).toEqual([]);
  });

  it('ring, sparks and shards spawn what they say', () => {
    const { fx } = setup();
    fx.ring(120, 116, RAMP.gold, 2, 60);
    fx.sparks(5, 120, 116, 0, Math.PI, RAMP.white);
    fx.shards(6, 120, 116, RAMP.steel);
    expect(countKind(fx.particles, PK.ring)).toBe(1);
    expect(countKind(fx.particles, PK.spark)).toBe(5);
    expect(countKind(fx.particles, PK.shard)).toBe(6);
  });

  it('scoreChanged: a +N popup; none for zero', () => {
    const { w, fx } = setup();
    w.events.emit('scoreChanged', { score: 10, delta: 10, x: 50, y: 60 });
    w.events.emit('scoreChanged', { score: 10, delta: 0, x: 50, y: 60 });
    expect(fx.popups.count).toBe(1);
    expect(fx.popups.items[0]!.text).toBe('+10');
  });

  it('shake, hitstop, haptic and toast events are applied', () => {
    const log: string[] = [];
    const { w, fx } = setup(log);
    w.events.emit('shake', { mag: 2, dur: 0.2 });
    w.events.emit('hitstop', { dur: 0.05 });
    w.events.emit('haptic', { kind: 'medium' });
    w.events.emit('toast', { text: 'HELLO' });
    expect(fx.shake.active).toBe(true);
    expect(log).toEqual(['hitstop 0.05', 'haptic medium']);
    expect(fx.toasts.text).toBe('HELLO');
  });

  it('a flood of events never overflows the pool', () => {
    const { w, fx } = setup();
    for (let i = 0; i < 400; i++) {
      w.events.emit('shake', { mag: 3, dur: 0.2 });
      fx.sparks(5, 120, 116, 0, Math.PI, RAMP.white);
      fx.shards(6, 120, 116, RAMP.steel);
    }
    expect(fx.particles.count).toBeLessThanOrEqual(PARTICLE_CAPACITY);
    expect(fx.particles.dropped).toBeGreaterThan(0);
    for (let i = 0; i < 120; i++) fx.update(DT);
    expect(fx.particles.count).toBe(0);
  });

  it('detach stops reacting', () => {
    const { w, fx } = setup();
    fx.detach();
    w.events.emit('shake', { mag: 2, dur: 0.2 });
    w.events.emit('toast', { text: 'HELLO' });
    w.events.emit('scoreChanged', { score: 10, delta: 10, x: 50, y: 60 });
    expect(fx.shake.active).toBe(false);
    expect(fx.toasts.visible).toBe(false);
    expect(fx.popups.count).toBe(0);
  });
});

describe('haptics flag', () => {
  const original = platform;
  afterEach(() => {
    setPlatform(original);
    setHapticsEnabled(true);
  });

  it('is on by default and gates platform.haptics.impact', () => {
    const got: HapticKind[] = [];
    setPlatform({ ...original, haptics: { impact: (k) => got.push(k) } });
    const w = createWorld();
    new Fx().attach(w);
    expect(hapticsAreEnabled()).toBe(true);
    w.events.emit('haptic', { kind: 'light' });
    setHapticsEnabled(false);
    w.events.emit('haptic', { kind: 'heavy' });
    setHapticsEnabled(true);
    w.events.emit('haptic', { kind: 'medium' });
    expect(got).toEqual(['light', 'medium']);
  });
});

describe('drawing', () => {
  it('draws every effect through the Renderer primitives without touching ctx', () => {
    const calls = { rect: 0, text: 0, circle: 0 };
    const r = {
      get ctx(): never {
        throw new Error('fx must not use ctx directly');
      },
      width: 240,
      height: 400,
      offsetY: 0,
      shakeX: 0,
      shakeY: 0,
      sprite: () => {},
      rect: () => void calls.rect++,
      text: () => void calls.text++,
      circle: () => void calls.circle++,
    } as unknown as Renderer;
    const { w, fx } = setup();
    fx.ring(120, 116, RAMP.gold, 2, 60, 0.25);
    fx.sparks(5, 120, 116, 0, Math.PI, RAMP.white);
    fx.shards(6, 120, 116, RAMP.steel);
    w.events.emit('scoreChanged', { score: 10, delta: 10, x: 50, y: 60 });
    w.events.emit('toast', { text: 'HELLO' });
    for (let i = 0; i < 8; i++) fx.update(DT);
    fx.draw(r, 0.5);
    fx.drawOverlay(r);
    expect(calls.rect).toBeGreaterThan(5);
    expect(calls.circle).toBeGreaterThan(0);
    expect(calls.text).toBeGreaterThan(1);
  });
});

const HIT: GameEvents['shotLanded'] = { hit: true, x: 0, y: 0, range: 500 };
const MISS: GameEvents['shotLanded'] = { hit: false, x: 1, y: 0, range: 500 };

// A scripted player that keeps pressing, with shots landing as the shot module's would.
function drive(g: Game, t: number): void {
  g.world.input.cmd = t % 45 === 0 ? 'next' : null;
  if (t % 30 === 0) g.world.events.emit('shotLanded', t % 60 === 0 ? MISS : HIT);
}

function snapshot(g: Game): string {
  const w = g.world;
  const l = w.lesson;
  return `${w.tick}|${w.run.score}|${w.run.lives}|${l.shots}|${w.shot.phase}|${w.rng.next()}`;
}

function run(g: Game, ticks: number): void {
  startRun(g.world, 0);
  for (let t = 1; t <= ticks; t++) {
    drive(g, t);
    g.step(DT);
  }
}

describe('fx never changes the sim', () => {
  it('is in MODULES but not SIM_MODULES', () => {
    expect(MODULES).toContain(fxModule);
    expect(SIM_MODULES).not.toContain(fxModule);
  });

  it('1200 ticks with fx attached match a headless run exactly', () => {
    // With juice too: it is what turns the shot's events into sparks and shakes.
    const withFx = createGame({
      seed: 'determinism',
      modules: [...SIM_MODULES, fxModule, juiceModule],
    });
    const headless = createHeadlessGame({ seed: 'determinism' });
    const fx = fxFor(withFx.world);
    expect(fx).toBeDefined();
    expect(fxFor(headless.world)).toBeUndefined();
    run(withFx, 1200);
    run(headless, 1200);
    // The fx really ran: otherwise this test proves nothing.
    expect(fx!.particles.spawned).toBeGreaterThan(10);
    expect(snapshot(withFx)).toBe(snapshot(headless));
  });
});
