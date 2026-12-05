import { describe, expect, it } from 'vitest';
import type { GameEvents } from '../../engine/events';
import { fxFor, fxModule, PK, RAMP } from '../../gfx/fx';
import { DUSK } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { createGame, type Game } from '../game';
import { MODULES, SIM_MODULES } from '../modules';
import {
  CEASE_DIM,
  CEASE_TIME,
  CEASE_Z,
  HIT_HOLD,
  HIT_POP,
  MARKS_Z,
  MISS_POP,
  PATCH_TIME,
  ROW_BOTTOM,
  ROW_TOP,
  TICK_TIME,
  ceaseAlpha,
  clearPatch,
  dropPatch,
  juiceFor,
  juiceModule,
  patchFall,
  popScale,
  type Juice,
} from './index';

const DT = 1 / 60;
const HIT: GameEvents['shotLanded'] = { hit: true, x: 0, y: 0, range: 500 };
const MISS: GameEvents['shotLanded'] = { hit: false, x: 0.8, y: -0.3, range: 500 };
const GRADED: GameEvents['questionGraded'] = {
  kind: 'read',
  right: true,
  cause: null,
  items: [{ item: 0, right: true }],
  flown: false,
};
const UP: GameEvents['itemGraded'] = { item: 3, right: true, credit: true, from: 2, to: 3 };

type Logged = { [K in keyof GameEvents]: [K, GameEvents[K]] }[keyof GameEvents];

function setup(withFx = false): { g: Game; s: Juice; log: Logged[] } {
  const g = createGame({
    seed: 'juice-test',
    lessonId: 'match',
    modules: withFx ? [fxModule, juiceModule] : [juiceModule],
  });
  const log: Logged[] = [];
  for (const type of ['shake', 'haptic', 'toast', 'hitstop', 'sfx', 'mirageSays'] as const) {
    g.world.events.on(type, (p) => log.push([type, { ...p }] as Logged));
  }
  return { g, s: juiceFor(g.world) as Juice, log };
}

function steps(g: Game, seconds: number): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) g.step(DT);
}

function sparks(g: Game): number {
  const p = fxFor(g.world)!.particles;
  let n = 0;
  for (let i = 0; i < p.count; i++) if (p.kind[i] === PK.spark) n++;
  return n;
}

interface Drawn {
  rects: { x: number; y: number; w: number; h: number; color: string; alpha: number }[];
  sprites: { id: string; x: number; y: number }[];
  scaled: number;
}

/** A renderer that records. Scaled sprites go through `ctx.drawImage`, which node lacks. */
function recorder(): { r: Renderer; d: Drawn } {
  const d: Drawn = { rects: [], sprites: [], scaled: 0 };
  const ctx = { globalAlpha: 1, drawImage: () => void d.scaled++ };
  const r = {
    hi: null,
    ctx,
    width: 240,
    height: 400,
    offsetY: 0,
    shakeX: 0,
    shakeY: 0,
    sprite: (id: string, x: number, y: number) => void d.sprites.push({ id, x, y }),
    rect: (x: number, y: number, w: number, h: number, color: string) =>
      void d.rects.push({ x, y, w, h, color, alpha: ctx.globalAlpha }),
    text: () => {
      throw new Error('juice draws no text');
    },
    circle: () => {
      throw new Error('juice draws no circles');
    },
  } as unknown as Renderer;
  return { r, d };
}

describe('the module', () => {
  it('has the marks at z 75 and the cease-fire at z 90, and one system', () => {
    expect(juiceModule.layers!.map((l) => [l.name, l.z])).toEqual([
      ['marks', 75],
      ['cease', 90],
    ]);
    expect([MARKS_Z, CEASE_Z]).toEqual([75, 90]);
    expect(juiceModule.systems!.length).toBe(1);
    expect(MODULES).toContain(juiceModule);
    expect(SIM_MODULES).not.toContain(juiceModule);
  });

  it('keeps its state per world', () => {
    const a = setup();
    const b = setup();
    a.g.world.events.emit('shotLanded', MISS);
    expect(a.s.missT).toBe(0);
    expect(b.s.missT).toBe(-1);
  });
});

describe('popScale', () => {
  it('runs from 2× to 1× and stays there', () => {
    expect(popScale(0, MISS_POP)).toBe(2);
    expect(popScale(MISS_POP / 2, MISS_POP)).toBeLessThan(2);
    expect(popScale(MISS_POP / 2, MISS_POP)).toBeGreaterThan(1);
    expect(popScale(MISS_POP, MISS_POP)).toBe(1);
    expect(popScale(5, MISS_POP)).toBe(1);
  });

  it('pops up from under size too', () => {
    expect(popScale(0, HIT_POP, 0.5)).toBe(0.5);
    expect(popScale(HIT_POP / 2, HIT_POP, 0.5)).toBeGreaterThan(0.5);
    expect(popScale(HIT_POP / 2, HIT_POP, 0.5)).toBeLessThan(1);
    expect(popScale(HIT_POP, HIT_POP, 0.5)).toBe(1);
  });
});

describe('the shot', () => {
  it('fired: the kick and a medium haptic', () => {
    const { g, log } = setup();
    g.world.events.emit('shotFired', { tof: 0.9, range: 500 });
    expect(log).toEqual([
      ['shake', { mag: 2, dur: 0.15 }],
      ['haptic', { kind: 'medium' }],
    ]);
  });

  it('a hit: IMPACT for 0.6 s, six white sparks from the scope, a light haptic', () => {
    const { g, s, log } = setup(true);
    g.world.events.emit('shotLanded', HIT);
    expect(s.hitT).toBe(0);
    expect(s.missT).toBe(-1);
    expect(sparks(g)).toBe(6);
    const p = fxFor(g.world)!.particles;
    expect(p.ramp[0]).toBe(RAMP.white);
    expect([p.x[0], p.y[0]]).toEqual([120, 116]);
    expect(log).toEqual([['haptic', { kind: 'light' }]]);
    steps(g, HIT_HOLD - 0.05);
    expect(s.hitT).toBe(0);
    steps(g, 0.1);
    expect(s.hitT).toBe(-1);
  });

  it('a hit without the fx module still marks', () => {
    const { g, s } = setup();
    g.world.events.emit('shotLanded', HIT);
    expect(s.hitT).toBe(0);
  });

  it('a miss: MISS holds until the next step is asked, with a shake and a heavy haptic', () => {
    const { g, s, log } = setup();
    g.world.events.emit('shotLanded', MISS);
    expect(s.missT).toBe(0);
    expect(log).toEqual([
      ['shake', { mag: 2, dur: 0.2 }],
      ['haptic', { kind: 'heavy' }],
    ]);
    steps(g, 5);
    expect(s.missT).toBe(0);
    g.world.events.emit('questionAsked', { kind: 'dope', items: [0] });
    expect(s.missT).toBe(0);
    g.world.events.emit('stepAsked', { step: 'elev', index: 0 });
    expect(s.missT).toBe(-1);
  });

  it('one mark at a time', () => {
    const { g, s } = setup();
    g.world.events.emit('shotLanded', HIT);
    g.world.events.emit('shotLanded', MISS);
    expect([s.hitT, s.missT]).toEqual([-1, 0]);
    g.world.events.emit('shotLanded', HIT);
    expect([s.hitT, s.missT]).toEqual([0, -1]);
  });

  it('a flown question is not marked twice when it is graded', () => {
    const { g, s, log } = setup(true);
    g.world.events.emit('questionGraded', { ...GRADED, flown: true });
    g.world.events.emit('questionGraded', { ...GRADED, flown: true, right: false, cause: 'elev' });
    expect(s.tickT).toBe(-1);
    expect(log).toEqual([]);
    expect(fxFor(g.world)!.particles.count).toBe(0);
  });
});

describe('a question with no shot', () => {
  it('right: a tick on the entry line for 0.5 s, and nothing else', () => {
    const { g, s, log } = setup(true);
    steps(g, 0.25);
    g.world.events.emit('questionGraded', GRADED);
    expect(s.tickT).toBeCloseTo(0.25);
    expect(s.tickRight).toBe(true);
    expect(log).toEqual([]);
    expect(fxFor(g.world)!.particles.count).toBe(0);
    steps(g, TICK_TIME - 0.05);
    expect(s.tickT).toBeCloseTo(0.25);
    steps(g, 0.1);
    expect(s.tickT).toBe(-1);
  });

  it('wrong: a cross, and the shake', () => {
    const { g, s, log } = setup();
    g.world.events.emit('questionGraded', { ...GRADED, right: false, cause: 'reading' });
    expect(s.tickT).toBe(0);
    expect(s.tickRight).toBe(false);
    expect(log).toEqual([['shake', { mag: 2, dur: 0.2 }]]);
  });
});

describe('the cease-fire', () => {
  it('dims over 0.6 s, then the mark lands with a shake; the sound is timed to it', () => {
    const { g, s, log } = setup();
    steps(g, 0.5);
    g.world.events.emit('ceaseFire', {});
    expect(s.ceaseT).toBeCloseTo(0.5);
    expect(s.ceaseLanded).toBe(false);
    expect(log).toEqual([['sfx', { id: 'cease', delay: CEASE_TIME }]]);
    steps(g, CEASE_TIME - 0.05);
    expect(s.ceaseLanded).toBe(false);
    steps(g, 0.1);
    expect(s.ceaseLanded).toBe(true);
    expect(log[1]).toEqual(['shake', { mag: 3, dur: 0.3 }]);
    steps(g, 5);
    // It stays down, and shakes once.
    expect(s.ceaseT).toBeCloseTo(0.5);
    expect(log.length).toBe(2);
    g.world.events.emit('runStarted', { time: 0 });
    expect(s.ceaseT).toBe(-1);
    expect(s.ceaseLanded).toBe(false);
  });

  it('the dim runs from nothing to 75% and holds', () => {
    expect(ceaseAlpha(-1)).toBe(0);
    expect(ceaseAlpha(0)).toBe(0);
    expect(ceaseAlpha(CEASE_TIME / 2)).toBeCloseTo(CEASE_DIM / 2);
    expect(ceaseAlpha(CEASE_TIME)).toBe(CEASE_DIM);
    expect(ceaseAlpha(10)).toBe(CEASE_DIM);
    expect(CEASE_DIM).toBe(0.75);
  });

  it('draws the dim above and below Mirage’s row, and leaves the row alone', () => {
    const { g } = setup();
    const { r, d } = recorder();
    g.world.events.emit('ceaseFire', {});
    steps(g, CEASE_TIME / 2);
    g.render(r, 0);
    expect(d.rects.length).toBe(2);
    const [above, below] = d.rects as [Drawn['rects'][0], Drawn['rects'][0]];
    expect(above.y + above.h).toBe(ROW_TOP);
    expect(above.y).toBeLessThanOrEqual(0);
    expect(below.y).toBe(ROW_BOTTOM);
    expect(below.y + below.h).toBeGreaterThanOrEqual(400);
    for (const q of d.rects) {
      expect(q.color).toBe(DUSK.outline);
      expect(q.alpha).toBeCloseTo(CEASE_DIM / 2);
      expect(q.x).toBeLessThanOrEqual(0);
      expect(q.x + q.w).toBeGreaterThanOrEqual(240);
    }
    expect([ROW_TOP, ROW_BOTTOM]).toEqual([214, 250]);
    expect(r.ctx.globalAlpha).toBe(1);
    // The mark has not landed yet.
    expect(d.sprites.length + d.scaled).toBe(0);
    steps(g, CEASE_TIME);
    g.render(r, 0);
    expect(d.sprites).toEqual([{ id: 'mark_cease', x: 120, y: 116 }]);
    expect(d.rects[3]!.alpha).toBe(CEASE_DIM);
  });
});

describe('drawing the marks', () => {
  it('draws nothing when idle', () => {
    const { g } = setup(true);
    const { r, d } = recorder();
    steps(g, 1);
    g.render(r, 0.5);
    expect(d.rects.length + d.sprites.length + d.scaled).toBe(0);
  });

  it('IMPACT and MISS sit under the scope’s centre once they have landed', () => {
    const { g } = setup();
    const { r, d } = recorder();
    g.world.events.emit('shotLanded', MISS);
    g.render(r, 0);
    // Still scaling in: not the 1× path.
    expect(d.sprites.length).toBe(0);
    expect(d.scaled).toBe(0);
    steps(g, 0.3);
    g.render(r, 0);
    expect(d.sprites).toEqual([{ id: 'mark_miss', x: 120, y: 196 }]);
    g.world.events.emit('shotLanded', HIT);
    steps(g, 0.3);
    d.sprites.length = 0;
    g.render(r, 0);
    expect(d.sprites).toEqual([{ id: 'mark_hit', x: 120, y: 196 }]);
    steps(g, HIT_HOLD);
    d.sprites.length = 0;
    g.render(r, 0);
    expect(d.sprites.length).toBe(0);
  });

  it('the tick and the cross go at the right of the entry line', () => {
    const { g } = setup();
    const { r, d } = recorder();
    g.world.events.emit('questionGraded', GRADED);
    steps(g, 0.2);
    g.render(r, 0);
    g.world.events.emit('questionGraded', { ...GRADED, right: false, cause: 'reading' });
    steps(g, 0.2);
    g.render(r, 0);
    expect(d.sprites.map((q) => q.id)).toEqual(['icon_tick', 'icon_cross']);
    for (const q of d.sprites) {
      expect(q.x).toBeGreaterThan(180);
      expect(q.y).toBeGreaterThan(252);
      expect(q.y).toBeLessThan(274);
    }
  });

  it('allocates nothing per frame: the state object and its fields are reused', () => {
    const { g, s } = setup(true);
    const { r } = recorder();
    g.world.events.emit('shotLanded', MISS);
    g.world.events.emit('ceaseFire', {});
    const before = { ...s };
    const rng = s.rng;
    steps(g, 0.3);
    for (let i = 0; i < 100; i++) g.render(r, i / 100);
    expect(juiceFor(g.world)).toBe(s);
    expect(s.rng).toBe(rng);
    expect(Object.keys(s)).toEqual(Object.keys(before));
    expect(s.missT).toBe(before.missT);
  });
});

describe('promotions', () => {
  it('mastered: a toast and its sound, on reaching 5 and only then', () => {
    const { g, log } = setup();
    const ev = g.world.events;
    ev.emit('itemGraded', { ...UP, from: 5, to: 5 });
    ev.emit('itemGraded', { ...UP, right: false, from: 5, to: 3 });
    ev.emit('itemGraded', { ...UP, from: 3, to: 3 });
    expect(log).toEqual([]);
    ev.emit('itemGraded', { ...UP, from: 4, to: 5 });
    expect(log).toEqual([
      ['toast', { text: 'MASTERED' }],
      ['sfx', { id: 'mastered' }],
    ]);
  });

  it('a promotion sounds once per question', () => {
    const { g, log } = setup();
    const ev = g.world.events;
    ev.emit('questionAsked', { kind: 'whole', items: [1, 2, 3] });
    ev.emit('itemGraded', UP);
    ev.emit('itemGraded', { ...UP, item: 4 });
    ev.emit('itemGraded', { ...UP, item: 5, from: 0, to: 1 });
    expect(log).toEqual([['sfx', { id: 'promote' }]]);
    ev.emit('questionAsked', { kind: 'whole', items: [1, 2, 3] });
    ev.emit('itemGraded', UP);
    expect(log.length).toBe(2);
  });

  it('a mastery is the one sound of its question, whichever order the items come in', () => {
    const { g, log } = setup();
    const ev = g.world.events;
    ev.emit('itemGraded', { ...UP, from: 4, to: 5 });
    ev.emit('itemGraded', UP);
    expect(log.map(([t, p]) => (t === 'sfx' ? p.id : t))).toEqual(['toast', 'mastered']);
    ev.emit('questionAsked', { kind: 'whole', items: [1, 2] });
    log.length = 0;
    ev.emit('itemGraded', UP);
    ev.emit('itemGraded', { ...UP, from: 4, to: 5 });
    expect(log.map(([t, p]) => (t === 'sfx' ? p.id : t))).toEqual(['promote', 'toast', 'mastered']);
  });
});

describe('a Match stage', () => {
  it('sounds, and throws 20 gold sparks across the top of the scope when clean', () => {
    const { g, log } = setup(true);
    g.world.events.emit('stageOver', { n: 1, hits: 6, shots: 8, clean: false });
    expect(log).toEqual([['sfx', { id: 'stage' }]]);
    expect(sparks(g)).toBe(0);
    g.world.events.emit('stageOver', { n: 2, hits: 8, shots: 8, clean: true });
    expect(log.length).toBe(2);
    expect(sparks(g)).toBe(20);
    const p = fxFor(g.world)!.particles;
    let minX = 240;
    let maxX = 0;
    for (let i = 0; i < p.count; i++) {
      expect(p.ramp[i]).toBe(RAMP.gold);
      // Inside the scope's circle (centre 120, 116, radius 96), near its top, heading down.
      expect(Math.hypot(p.x[i]! - 120, p.y[i]! - 116)).toBeLessThan(96);
      expect(p.y[i]).toBeLessThan(40);
      expect(p.vy[i]).toBeGreaterThan(0);
      minX = Math.min(minX, p.x[i]!);
      maxX = Math.max(maxX, p.x[i]!);
    }
    expect(maxX - minX).toBeGreaterThan(60);
  });

  it('is quiet about sparks without the fx module', () => {
    const { g, log } = setup();
    g.world.events.emit('stageOver', { n: 1, hits: 8, shots: 8, clean: true });
    expect(log).toEqual([['sfx', { id: 'stage' }]]);
  });
});

describe('the patch drop', () => {
  it('falls for 0.4 s with the stamp’s sound timed to the landing, and stays', () => {
    const { g, s, log } = setup();
    steps(g, 0.5);
    dropPatch(g.world, 3);
    expect(s.patchT).toBeCloseTo(0.5);
    expect(s.patchId).toBe('patch_u3');
    expect(log).toEqual([['sfx', { id: 'patch', delay: PATCH_TIME }]]);
    expect(PATCH_TIME).toBe(0.4);
    steps(g, 5);
    expect(s.patchT).toBeCloseTo(0.5);
    clearPatch(g.world);
    expect(s.patchT).toBe(-1);
  });

  it('ignores a unit with no patch, and a world without juice', () => {
    const { g, s, log } = setup();
    dropPatch(g.world, 0);
    dropPatch(g.world, 11);
    expect(s.patchT).toBe(-1);
    expect(log).toEqual([]);
    const bare = createGame({ modules: [] });
    expect(() => dropPatch(bare.world, 1)).not.toThrow();
    expect(() => clearPatch(bare.world)).not.toThrow();
  });

  it('gathers speed on the way down and stops at the mark', () => {
    expect(patchFall(-1)).toBe(0);
    expect(patchFall(0)).toBe(0);
    expect(patchFall(PATCH_TIME / 2)).toBeCloseTo(0.25);
    expect(patchFall(PATCH_TIME)).toBe(1);
    expect(patchFall(9)).toBe(1);
  });

  it('a new string clears it, with every mark', () => {
    const { g, s } = setup();
    dropPatch(g.world, 1);
    g.world.events.emit('shotLanded', MISS);
    g.world.events.emit('questionGraded', GRADED);
    g.world.events.emit('runStarted', { time: 0 });
    expect([s.patchT, s.missT, s.hitT, s.tickT, s.ceaseT]).toEqual([-1, -1, -1, -1, -1]);
  });
});

describe('juice stays out of the sim', () => {
  it('emits nothing but shake, haptic, toast and sfx, and leaves world.rng alone', () => {
    const { g, log } = setup(true);
    const w = g.world;
    const probe = createGame({ seed: 'juice-test', lessonId: 'match', modules: [] }).world.rng;
    w.events.emit('shotFired', { tof: 1, range: 500 });
    w.events.emit('shotLanded', HIT);
    w.events.emit('shotLanded', MISS);
    w.events.emit('questionGraded', { ...GRADED, right: false, cause: 'reading' });
    w.events.emit('itemGraded', { ...UP, from: 4, to: 5 });
    w.events.emit('stageOver', { n: 1, hits: 8, shots: 8, clean: true });
    w.events.emit('ceaseFire', {});
    dropPatch(w, 2);
    steps(g, 2);
    const kinds = new Set(log.map(([type]) => type));
    expect([...kinds].sort()).toEqual(['haptic', 'sfx', 'shake', 'toast']);
    expect(w.rng.next()).toBe(probe.next());
  });
});
