import { describe, expect, it } from 'vitest';
import { SCOPE_VIEW } from '../../content/grading';
import { DEFAULT_RIFLE } from '../../content/loads';
import { PLATE_IDS } from '../../content/plates';
import { ALERT, OKAY, PLATE, RUST, SAND } from '../../gfx/palette';
import type { HiRes, Renderer } from '../../gfx/renderer';
import { MIL_PER_MOA } from '../../optics';
import type { Grade, QuestionKind, Scope, ShotPhase } from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { fixtureQuestion, fixtureShot, type FixtureOpts } from './fixtures';
import {
  bracketDim,
  createLayout,
  flagAngle,
  flagLean,
  HILL_SAMPLES,
  hillProfile,
  imageScale,
  kickAt,
  layoutScene,
  missLabel,
  readingLabel,
  SCENE,
  surfaceY,
  swingAt,
  traceAt,
  tracePt,
} from './geometry';
import { scopeviewModule } from './index';
import { viewState } from './state';

type Call = { fn: string; args: unknown[]; fillStyle: unknown; strokeStyle: unknown };

/** A canvas context that takes any call and any property, and remembers the calls. */
function fakeCtx(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const props: Record<string, unknown> = {};
  const ctx = new Proxy(props, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push({ fn: key, args, fillStyle: target.fillStyle, strokeStyle: target.strokeStyle });
        return undefined;
      };
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

interface Fake {
  r: Renderer;
  buffer: Call[];
  hi: Call[];
  rects: { x: number; y: number; w: number; h: number; color: string }[];
  circles: { x: number; y: number; r: number; color: string }[];
  texts: { str: string; x: number; y: number; color: string | undefined }[];
}

function fakeRenderer(scale: number | null): Fake {
  const buffer = fakeCtx();
  const hi = fakeCtx();
  const out: Fake = {
    r: null as unknown as Renderer,
    buffer: buffer.calls,
    hi: hi.calls,
    rects: [],
    circles: [],
    texts: [],
  };
  const layer: HiRes | null = scale === null ? null : { ctx: hi.ctx, scale, x: 0, y: 0 };
  out.r = {
    hi: layer,
    ctx: buffer.ctx,
    width: 240,
    height: 400,
    offsetY: 0,
    shakeX: 0,
    shakeY: 0,
    sprite: () => {},
    rect: (x, y, w, h, color) => void out.rects.push({ x, y, w, h, color }),
    circle: (x, y, r, color) => void out.circles.push({ x, y, r, color }),
    text: (str, x, y, opts) => void out.texts.push({ str, x, y, color: opts?.color }),
  };
  return out;
}

const SCOPES: Record<string, Scope> = {
  milFfp: { unit: 'mil', plane: 'ffp', pattern: 'miltree' },
  milSfp: { unit: 'mil', plane: 'sfp', pattern: 'milhash' },
  moaFfp: { unit: 'moa', plane: 'ffp', pattern: 'moatree' },
  moaSfp: { unit: 'moa', plane: 'sfp', pattern: 'moahash' },
};

function world(o: FixtureOpts, scope: Scope = SCOPES.milFfp as Scope): World {
  const w = createWorld({ seed: 'scope-test', rifle: { ...DEFAULT_RIFLE, scope } });
  scopeviewModule.init?.(w);
  fixtureShot(w, fixtureQuestion(w, o));
  return w;
}

function draw(w: World, f: Fake): void {
  for (const layer of scopeviewModule.layers ?? []) layer.draw(w, f.r, 1);
}

function grade(w: World, flown: boolean, right: boolean, x = 0, y = 0): Grade {
  return {
    right,
    items: [{ item: 0, right }],
    cause: right ? null : 'wind',
    flown,
    impactX: x,
    impactY: y,
    hit: flown && right,
    body: false,
    truth: w.shot.truth,
    said: w.shot.said,
  };
}

const { cx: CX, cy: CY, r: R } = SCOPE_VIEW;

describe('the module', () => {
  it('has the scope at z 0 and the bezel at z 10, and no systems', () => {
    expect(scopeviewModule.layers?.map((l) => [l.name, l.z])).toEqual([
      ['scope', 0],
      ['bezel', 10],
    ]);
    expect(scopeviewModule.systems).toBeUndefined();
  });
});

describe('geometry', () => {
  it('draws the image at 14 px per mil at low power and 28 at high', () => {
    expect(imageScale(1)).toBe(SCOPE_VIEW.pxPerMil);
    expect(imageScale(2)).toBe(SCOPE_VIEW.pxPerMil * 2);
  });

  it('puts the plate opposite the aim: the reticle stays at the centre', () => {
    const w = world({ kind: 'read', range: 500 });
    const l = createLayout();
    layoutScene(w.shot, 0, l);
    expect([l.plateX, l.plateY]).toEqual([CX, CY]);

    w.shot.aimX = 1.5;
    w.shot.aimY = -0.5;
    layoutScene(w.shot, 0, l);
    // Aiming right of and below the plate puts it left of and above the centre.
    expect(l.plateX).toBeCloseTo(CX - 1.5 * 14);
    expect(l.plateY).toBeCloseTo(CY - 0.5 * 14);

    w.shot.zoom = 2;
    layoutScene(w.shot, 0, l);
    expect(l.plateX).toBeCloseTo(CX - 1.5 * 28);
    expect(l.plateY).toBeCloseTo(CY - 0.5 * 28);
    expect(l.plateW).toBeCloseTo(w.shot.q!.plateW * 28);
    expect(l.plateH).toBeCloseTo(w.shot.q!.plateH * 28);
  });

  it('a 12 in round at 500 yd is 0.67 mil tall on the image', () => {
    const w = world({ kind: 'read', range: 500, plate: 'round12', zoom: 2 });
    const l = layoutScene(w.shot, 0, createLayout());
    expect(readingLabel(l.plateH / l.px, 'mil')).toBe('0.67');
  });

  it('stacks the scene: horizon over the berm over the plate over the sand', () => {
    const w = world({ kind: 'mill', range: 400, plate: 'ipsc' });
    const l = layoutScene(w.shot, 0, createLayout());
    const top = l.plateY - l.plateH / 2;
    expect(l.horizonY).toBeLessThan(l.bermTopY);
    expect(l.bermTopY).toBeLessThan(top);
    expect(l.groundY).toBeGreaterThan(l.plateY + l.plateH / 2);
    expect(surfaceY(l, l.plateX)).toBe(l.bermTopY);
    expect(surfaceY(l, l.plateX + 500)).toBe(l.horizonY);
  });

  it('lays out a range with no question on show', () => {
    const w = createWorld();
    const l = layoutScene(w.shot, 0, createLayout());
    expect(l.hasPlate).toBe(false);
    expect(l.horizonY).toBeLessThan(l.groundY);
  });

  it('kicks the view up 0.3 mil and settles in 0.25 s', () => {
    expect(kickAt(0)).toBeCloseTo(0.3);
    expect(kickAt(0.1)).toBeGreaterThan(0);
    expect(kickAt(0.1)).toBeLessThan(0.3);
    expect(kickAt(0.25)).toBe(0);
    expect(kickAt(-1)).toBe(0);
    const w = world({ kind: 'dope', range: 500 });
    const l = createLayout();
    expect(layoutScene(w.shot, 0.3, l).plateY).toBeCloseTo(CY - 0.3 * 14);
  });

  it('swings the plate no more than 6° and stills it by 0.8 s', () => {
    let max = 0;
    for (let t = 0; t < 0.8; t += 1 / 240) max = Math.max(max, Math.abs(swingAt(t)));
    expect(max).toBeLessThanOrEqual((6 * Math.PI) / 180);
    expect(max).toBeGreaterThan((4.5 * Math.PI) / 180);
    expect(swingAt(0.8)).toBe(0);
    expect(swingAt(-1)).toBe(0);
  });

  it('blows the flag downwind, further out in more wind', () => {
    expect(flagLean(3)).toBeCloseTo(-1);
    expect(flagLean(9)).toBeCloseTo(1);
    expect(flagLean(12)).toBe(0);
    expect(flagLean(6)).toBe(0);
    expect(flagLean(2)).toBeLessThan(0);
    expect(flagAngle(5, 'imperial')).toBeLessThan(flagAngle(12, 'imperial'));
    expect(flagAngle(40, 'imperial')).toBeLessThan(Math.PI / 2);
    // 4 m/s is about 9 mph.
    expect(flagAngle(4, 'metric')).toBeCloseTo(flagAngle(8.95, 'imperial'), 2);
  });

  it('names a miss by its larger axis, in the scope unit', () => {
    expect(missLabel(-0.4, 0.1, 'mil')).toBe('L 0.4');
    expect(missLabel(0.62, -0.3, 'mil')).toBe('R 0.6');
    expect(missLabel(0.1, -0.3, 'mil')).toBe('LOW 0.3');
    expect(missLabel(0, 0.5, 'mil')).toBe('HIGH 0.5');
    expect(missLabel(0, -1 * MIL_PER_MOA, 'moa')).toBe('LOW 1.00');
  });

  it('brackets the height for mill and the asked dimension for read', () => {
    const w = world({ kind: 'read', range: 500, dim: 'w' });
    expect(bracketDim(w.shot.q!)).toBe('w');
    expect(bracketDim(fixtureQuestion(w, { kind: 'mill', range: 500 }))).toBe('h');
    expect(bracketDim(fixtureQuestion(w, { kind: 'clock', range: 500 }))).toBeNull();
    expect(bracketDim(fixtureQuestion(w, { kind: 'dope', range: 500 }))).toBeNull();
    expect(readingLabel(2 * MIL_PER_MOA, 'moa')).toBe('2.0');
  });

  it('makes a hill profile from its seed alone, inside its band', () => {
    const a = new Float32Array(HILL_SAMPLES);
    const b = new Float32Array(HILL_SAMPLES);
    const c = new Float32Array(HILL_SAMPLES);
    hillProfile(a, 7, 0.4, 1, 5);
    hillProfile(b, 7, 0.4, 1, 5);
    hillProfile(c, 8, 0.4, 1, 5);
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
    for (const v of a) {
      expect(v).toBeGreaterThanOrEqual(0.4);
      expect(v).toBeLessThanOrEqual(1.4001);
    }
    expect(HILL_SAMPLES * SCENE.hillStep).toBeGreaterThan(2 * (SCOPE_VIEW.aimLimit + R / 14));
  });

  it('flies the trace from under the scope, over the impact and down into it', () => {
    traceAt(0, 120, 216, 100, 110, 20);
    expect([tracePt.x, tracePt.y]).toEqual([120, 216]);
    traceAt(1, 120, 216, 100, 110, 20);
    expect(tracePt.x).toBeCloseTo(100);
    expect(tracePt.y).toBeCloseTo(110);
    let top = Infinity;
    for (let t = 0; t <= 1; t += 0.01) {
      traceAt(t, 120, 216, 100, 110, 20);
      top = Math.min(top, tracePt.y);
    }
    expect(top).toBeLessThan(110);
    traceAt(0.99, 120, 216, 100, 110, 20);
    expect(tracePt.y).toBeLessThan(110);
  });
});

describe('the scope layer on a hi-res renderer', () => {
  it('clips the picture a pixel wider than the hole and punches the hole at the circle', () => {
    const w = world({ kind: 'read', range: 500 });
    const f = fakeRenderer(3);
    draw(w, f);

    expect(f.hi.find((c) => c.fn === 'setTransform')?.args).toEqual([3, 0, 0, 3, 0, 0]);
    // Centred on the hole, whose middle is the middle of a pixel.
    expect(f.hi.find((c) => c.fn === 'translate')?.args).toEqual([0.5, 0.5]);
    const clipAt = f.hi.findIndex((c) => c.fn === 'clip');
    expect(f.hi[clipAt - 1]).toMatchObject({ fn: 'arc', args: [CX, CY, R + 1, 0, Math.PI * 2] });

    // The mat fills the whole buffer first; the hole is cleared row by row afterwards.
    const mat = f.buffer.find((c) => c.fn === 'fillRect');
    expect(mat?.args).toEqual([0, 0, 240, 400]);
    const holes = f.buffer.filter((c) => c.fn === 'clearRect');
    expect(holes.length).toBe(R * 2 + 1);
    const ys = holes.map((c) => c.args[1] as number);
    expect(Math.min(...ys)).toBe(CY - R);
    expect(Math.max(...ys)).toBe(CY + R);
    const mid = holes.find((c) => c.args[1] === CY);
    expect(mid?.args).toEqual([CX - R, CY, R * 2 + 1, 1]);
    for (const c of holes) {
      const [x, y, width] = c.args as number[];
      const dy = (y as number) - CY;
      expect(Math.hypot((x as number) - CX, dy)).toBeLessThanOrEqual(R + 0.001);
      expect((x as number) + (width as number) - 1 - CX).toBe(CX - (x as number));
    }
  });

  it('follows the buffer offset and the shake', () => {
    const w = world({ kind: 'read', range: 500 });
    const f = fakeRenderer(2);
    f.r.offsetY = 40;
    f.r.shakeX = 2;
    draw(w, f);
    expect(f.hi.find((c) => c.fn === 'setTransform')?.args).toEqual([2, 0, 0, 2, 4, 80]);
    const mid = f.buffer.filter((c) => c.fn === 'clearRect')[R];
    expect(mid?.args).toEqual([CX + 2 - R, CY + 40, R * 2 + 1, 1]);

    // A shake of part of a pixel moves the hole by whole pixels; the picture goes with it.
    const g = fakeRenderer(2);
    g.r.shakeX = 1.3;
    g.r.shakeY = -0.6;
    draw(w, g);
    expect(g.buffer.filter((c) => c.fn === 'clearRect')[R]?.args).toEqual([
      CX + 1 - R,
      CY - 1,
      R * 2 + 1,
      1,
    ]);
    const [tx, ty] = g.hi.find((c) => c.fn === 'translate')!.args as number[];
    expect(1.3 + tx!).toBeCloseTo(1.5);
    expect(-0.6 + ty!).toBeCloseTo(-0.5);
  });

  it('draws the plate where the aim and the power put it', () => {
    const w = world({ kind: 'read', range: 500, plate: 'round12' });
    w.shot.aimX = -1;
    w.shot.aimY = 0.5;
    w.shot.zoom = 2;
    const f = fakeRenderer(3);
    draw(w, f);
    const q = w.shot.q!;
    const plates = f.hi.filter((c) => c.fn === 'ellipse');
    expect(plates.length).toBeGreaterThan(0);
    // The last one traced is the outline, at the plate's true size.
    const [x, y, rx, ry] = plates[plates.length - 1]!.args as number[];
    expect(x).toBeCloseTo(CX + 28);
    expect(y).toBeCloseTo(CY + 14);
    expect(rx).toBeCloseTo((q.plateW * 28) / 2);
    expect(ry).toBeCloseTo((q.plateH * 28) / 2);
    // 1 device px, whatever the scale.
    const stroke = f.hi.filter((c) => c.fn === 'stroke' && c.strokeStyle === PLATE.outline);
    expect(stroke.length).toBeGreaterThan(0);
  });

  it.each([
    ['milFfp', 1, 14],
    ['milFfp', 2, 28],
    ['milSfp', 1, 28],
    ['milSfp', 2, 28],
    ['moaFfp', 1, 14 * MIL_PER_MOA],
    ['moaFfp', 2, 28 * MIL_PER_MOA],
    ['moaSfp', 1, 28 * MIL_PER_MOA],
    ['moaSfp', 2, 28 * MIL_PER_MOA],
  ] as const)('scales the %s reticle at power %i to %f px per unit', (scope, zoom, pxPerUnit) => {
    const s = SCOPES[scope] as Scope;
    const w = world({ kind: 'read', range: 500, zoom }, s);
    const f = fakeRenderer(3);
    draw(w, f);
    // A major hash one unit out along the right arm is drawn at cx + pxPerUnit.
    const xs = f.hi.filter((c) => c.fn === 'moveTo').map((c) => c.args[0] as number);
    const major = s.unit === 'mil' ? 1 : 5;
    expect(xs.some((x) => Math.abs(x - (CX + major * pxPerUnit)) < 1e-6)).toBe(true);
  });

  it('never draws a hairline thinner than one device px', () => {
    const w = world({ kind: 'read', range: 500 });
    const { ctx } = fakeCtx();
    const widths: number[] = [];
    const spy = new Proxy(ctx, {
      set(target, key, value) {
        if (key === 'lineWidth') widths.push(value as number);
        return Reflect.set(target, key, value);
      },
    });
    const f = fakeRenderer(3);
    f.r.hi = { ctx: spy, scale: 3, x: 0, y: 0 };
    draw(w, f);
    expect(widths.length).toBeGreaterThan(2);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(1 / 3 - 1e-9);
  });

  it('draws nothing of the plate when no question is on show', () => {
    const w = createWorld();
    scopeviewModule.init?.(w);
    const f = fakeRenderer(3);
    expect(() => draw(w, f)).not.toThrow();
    expect(f.hi.some((c) => c.fn === 'fill' && c.fillStyle === PLATE.light)).toBe(false);
    expect(f.buffer.filter((c) => c.fn === 'clearRect').length).toBe(R * 2 + 1);
  });
});

describe('every phase, kind and plate', () => {
  const kinds: QuestionKind[] = ['dope', 'windDope', 'read', 'mill', 'clock', 'call', 'whole'];
  const phases: ShotPhase[] = ['idle', 'ask', 'flight', 'feedback'];

  it.each([3, null])('draws without throwing (hi scale %s)', (scale) => {
    for (const kind of kinds) {
      for (const plate of PLATE_IDS) {
        for (const zoom of [1, 2] as const) {
          const w = world({ kind, range: 450, plate, zoom, wind: { speed: 8, clock: 4 } });
          const f = fakeRenderer(scale);
          for (const phase of phases) {
            for (const right of [true, false]) {
              w.shot.phase = phase;
              w.shot.phaseT = 0.1;
              w.time += 0.1;
              const flown = kind !== 'read' && kind !== 'mill' && kind !== 'clock';
              w.shot.grade = phase === 'feedback' ? grade(w, flown, right, 0.7, -0.4) : null;
              expect(() => draw(w, f)).not.toThrow();
            }
          }
        }
      }
    }
  });
});

describe('the shot, from its events', () => {
  it('kicks on shotFired, then swings the plate and leaves a splash on a hit', () => {
    const w = world({ kind: 'whole', range: 400, plate: 'ipsc', wind: { speed: 5, clock: 9 } });
    const s = viewState(w);
    w.shot.aimX = w.shot.truth.wind + 0.2;
    w.shot.aimY = 0.3;
    w.shot.dialed = w.shot.truth.elev;
    w.shot.phase = 'flight';
    w.shot.phaseT = 0;
    w.events.emit('shotFired', { tof: w.shot.tof, range: 400 });
    expect(s.fired).toBe(true);
    // The design's rule for the impact, before the shot module says where it went.
    expect(s.impactX).toBeCloseTo(0.2);
    expect(s.impactY).toBeCloseTo(0.3);

    const f = fakeRenderer(3);
    draw(w, f);
    // The stand starts at the plate's centre: 0.3 mil below the reticle by the aim, and
    // the whole image is up 0.3 mil at the instant of the shot.
    // (The flag's pole is the first thing in that colour; the stand is the second.)
    const stand = f.hi.filter((c) => c.fn === 'fillRect' && c.fillStyle === RUST.dark)[1];
    expect(stand!.args[1] as number).toBeCloseTo(CY);

    w.time += w.shot.tof;
    w.shot.phase = 'feedback';
    w.shot.phaseT = 0;
    w.shot.grade = grade(w, true, true, 0.2, 0.3);
    w.events.emit('shotLanded', { hit: true, x: 0.2, y: 0.3, range: 400 });
    expect(s.landed && s.hit).toBe(true);

    const flash = fakeRenderer(3);
    draw(w, flash);
    expect(flash.hi.some((c) => c.fn === 'fill' && c.fillStyle === PLATE.hot)).toBe(true);
    expect(flash.hi.some((c) => c.fn === 'rotate')).toBe(false);

    w.time += 0.1;
    const swung = fakeRenderer(3);
    draw(w, swung);
    const rot = swung.hi.find((c) => c.fn === 'rotate');
    expect(Math.abs(rot!.args[0] as number)).toBeGreaterThan(0.02);
    expect(swung.hi.some((c) => c.fn === 'fill' && c.fillStyle === PLATE.hot)).toBe(false);
    expect(swung.hi.some((c) => c.fn === 'fill' && c.fillStyle === PLATE.dark)).toBe(true);
    expect(swung.texts.some((t) => t.color === ALERT.base)).toBe(false);

    w.time += 1;
    const still = fakeRenderer(3);
    draw(w, still);
    expect(still.hi.some((c) => c.fn === 'rotate')).toBe(false);
  });

  it('shows a miss as dust, an orange line and the distance by its larger axis', () => {
    const w = world({ kind: 'dope', range: 800 });
    w.shot.phase = 'feedback';
    w.shot.phaseT = 0;
    w.shot.grade = grade(w, true, false, 0.1, -0.4);
    w.events.emit('shotLanded', { hit: false, x: 0.1, y: -0.4, range: 800 });
    w.time += 0.2;
    const f = fakeRenderer(3);
    draw(w, f);
    expect(f.texts).toContainEqual(expect.objectContaining({ str: 'LOW 0.4', color: ALERT.base }));
    expect(f.hi.some((c) => c.fn === 'stroke' && c.strokeStyle === ALERT.base)).toBe(true);
    expect(f.hi.some((c) => c.fn === 'fill' && c.fillStyle === SAND.light)).toBe(true);
    const label = f.texts.find((t) => t.str === 'LOW 0.4')!;
    expect(Math.hypot(label.x - CX, label.y - CY)).toBeLessThan(R);

    // The dust has gone by 0.6 s; the line stays for the feedback.
    w.time += 0.6;
    const later = fakeRenderer(3);
    draw(w, later);
    expect(later.hi.some((c) => c.fn === 'fill' && c.fillStyle === SAND.light)).toBe(false);
    expect(later.texts.some((t) => t.str === 'LOW 0.4')).toBe(true);
  });

  it('keeps the label of a far miss inside the glass', () => {
    const w = world({ kind: 'dope', range: 800 });
    w.shot.phase = 'feedback';
    w.shot.grade = grade(w, true, false, -30, 4);
    w.events.emit('shotLanded', { hit: false, x: -30, y: 4, range: 800 });
    const f = fakeRenderer(3);
    draw(w, f);
    const label = f.texts.find((t) => t.color === ALERT.base)!;
    expect(label.str).toBe('L 30.0');
    expect(Math.hypot(label.x - CX, label.y - CY)).toBeLessThan(R - 10);
  });

  it('brackets a read in green when right and orange when wrong', () => {
    for (const right of [true, false]) {
      const w = world({ kind: 'read', range: 500, plate: 'round12', zoom: 2 });
      w.shot.phase = 'feedback';
      w.shot.grade = grade(w, false, right);
      w.events.emit('questionGraded', {
        kind: 'read',
        right,
        cause: right ? null : 'reading',
        items: [],
        flown: false,
      });
      const f = fakeRenderer(3);
      draw(w, f);
      const color = right ? OKAY.base : ALERT.base;
      expect(f.texts).toContainEqual(expect.objectContaining({ str: '0.67', color }));
      expect(f.hi.some((c) => c.fn === 'stroke' && c.strokeStyle === color)).toBe(true);
    }
  });

  it('clears the last shot when the next question is asked', () => {
    const w = world({ kind: 'dope', range: 800 });
    const s = viewState(w);
    w.events.emit('shotFired', { tof: 1, range: 800 });
    w.events.emit('shotLanded', { hit: false, x: 1, y: 0, range: 800 });
    expect(s.landed).toBe(true);
    w.events.emit('questionAsked', { kind: 'dope', items: [0] });
    expect(s.fired || s.landed).toBe(false);
    const f = fakeRenderer(3);
    draw(w, f);
    expect(f.texts.some((t) => t.color === ALERT.base)).toBe(false);
  });

  it('gives each question its own hills, the same for the same seed', () => {
    const a = world({ kind: 'dope', range: 800 });
    const b = world({ kind: 'dope', range: 800 });
    a.events.emit('questionAsked', { kind: 'dope', items: [0] });
    b.events.emit('questionAsked', { kind: 'dope', items: [0] });
    const first = Array.from(viewState(a).far);
    expect(Array.from(viewState(b).far)).toEqual(first);
    a.shot.count++;
    a.events.emit('questionAsked', { kind: 'dope', items: [0] });
    expect(Array.from(viewState(a).far)).not.toEqual(first);
  });
});

describe('the bezel', () => {
  it('rings the hole with 3 px that touch it and shows the power and the turret', () => {
    const w = world({ kind: 'dope', range: 600 });
    w.shot.dialed = 3.4;
    const f = fakeRenderer(3);
    draw(w, f);
    expect(f.texts.map((t) => t.str)).toEqual(expect.arrayContaining(['LOW', '3.4']));
    w.shot.zoom = 2;
    const g = fakeRenderer(3);
    draw(w, g);
    expect(g.texts.map((t) => t.str)).toContain('HIGH');

    // On the scope's middle row the ring is the 3 px each side of the hole.
    const row = f.buffer.filter(
      (c) => c.fn === 'fillRect' && c.args[1] === CY && c.args[3] === 1 && c.args[2] !== 240,
    );
    const spans = row.map((c) => [c.args[0], c.args[2]]);
    expect(spans).toContainEqual([CX - R - 3, 3]);
    expect(spans).toContainEqual([CX + R + 1, 3]);
    expect(spans).toContainEqual([CX - R - 2, 1]);
    expect(spans).toContainEqual([CX + R + 2, 1]);
  });

  it('shows the turret in the scope unit', () => {
    const w = world({ kind: 'dope', range: 600 }, SCOPES.moaFfp);
    w.shot.dialed = 10 * MIL_PER_MOA;
    const f = fakeRenderer(3);
    draw(w, f);
    expect(f.texts.map((t) => t.str)).toContain('10.00');
  });
});

describe('with no hi-res layer', () => {
  it('draws a pixel fallback into the buffer and punches nothing', () => {
    const w = world({ kind: 'read', range: 300, plate: 'ipsc' });
    const f = fakeRenderer(null);
    draw(w, f);
    expect(f.circles[0]).toMatchObject({ x: CX, y: CY, r: R });
    expect(f.buffer.some((c) => c.fn === 'clearRect')).toBe(false);
    const q = w.shot.q!;
    const plate = f.rects.find((r) => r.color === PLATE.light)!;
    expect(plate.w).toBe(Math.round(q.plateW * 14));
    expect(plate.h).toBe(Math.round(q.plateH * 14));
    expect(Math.abs(plate.x + plate.w / 2 - CX)).toBeLessThanOrEqual(0.5);
    // A 1 px crosshair through the centre.
    expect(f.rects).toContainEqual(expect.objectContaining({ x: CX - R, y: CY, h: 1 }));
    expect(f.rects).toContainEqual(expect.objectContaining({ x: CX, y: CY - R, w: 1 }));
  });
});
