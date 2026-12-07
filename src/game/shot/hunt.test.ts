import { describe, expect, it } from 'vitest';
import { windHold } from '../../ballistics';
import { animalById, type AnimalId } from '../../content/animals';
import { GRADING, SCOPE_VIEW } from '../../content/grading';
import { DEFAULT_RIFLE } from '../../content/loads';
import { TIMING } from '../../content/timing';
import { animalContains, subtend, vitalCentreX, vitalCentreY, vitalRadius } from '../../optics';
import type { Question, Rifle, WindCall } from '../../sim/types';
import type { Game } from '../game';
import {
  askQuestion,
  gradeQuestion,
  impactHits,
  impactOnAnimal,
  truthOf,
  vitalMils,
} from './index';
import {
  layAim,
  moaRifle,
  record,
  shotGame,
  tick,
  type,
  wait,
  waitOut,
  type Logged,
  type Shooter,
} from './testkit';

/** A hunt question built by hand: `animal` at `range`, facing `facing`, in `wind`. */
function huntQ(
  s: Shooter,
  animal: AnimalId,
  range: number,
  wind: WindCall | null = null,
  facing: -1 | 1 = 1,
): Question {
  const sys = s.rifle.system;
  const a = animalById(animal);
  const chest = subtend(a.chest[sys], range, sys);
  return {
    kind: 'hunt',
    items: [0],
    steps: ['range', 'hold'],
    plate: null,
    shape: 'round',
    sizeW: a.vital[sys],
    sizeH: a.chest[sys],
    plateW: 2 * vitalRadius(animal) * chest,
    plateH: chest,
    range,
    rangeShown: false,
    wind,
    dim: 'h',
    zoom: 1,
    animal,
    facing,
  };
}

/** Types the range, lays the reticle at `(x, y)` mils from the vital zone, sends, and waits for the grade. */
function shoot(game: Game, q: Question, range: number, x: number, y: number): Logged[] {
  const w = game.world;
  const log = record(w, ['shotFired', 'shotLanded', 'questionGraded', 'sfx', 'stepAnswered']);
  askQuestion(w, q);
  type(game, String(range));
  tick(game, 'enter');
  expect(w.shot.step).toBe(1);
  layAim(game, x, y);
  expect(w.shot.aimX).toBeCloseTo(x, 9);
  expect(w.shot.aimY).toBeCloseTo(y, 9);
  tick(game, 'enter');
  expect(w.shot.phase).toBe('flight');
  waitOut(game, 'flight');
  return log;
}

const sfxIds = (log: Logged[]): string[] =>
  log.filter((e) => e.type === 'sfx').map((e) => (e.data as { id: string }).id);

const zero200 = (): Rifle => ({ ...DEFAULT_RIFLE, scope: { ...DEFAULT_RIFLE.scope }, zero: 200 });

describe('a hunt shot', () => {
  it("truth: the hold is the solver's own come-up and wind hold, not rounded to a click", () => {
    const game = shotGame();
    const w = game.world;
    const wind = { speed: 6, clock: 9 };
    const q = huntQ(w, 'elk', 435, wind);
    const t = truthOf(q, w.solver, w.rifle);
    expect(t.range).toBe(435);
    expect(t.holdY).toBe(w.solver.at(435).elev);
    expect(t.holdX).toBe(windHold(w.solver, 435, 6, 9));
    expect(t.holdX).toBeLessThan(0);
    // Every other question's truth has no hold.
    const plain = truthOf({ ...q, kind: 'whole', animal: null }, w.solver, w.rifle);
    expect([plain.holdX, plain.holdY]).toEqual([0, 0]);
    expect(truthOf(huntQ(w, 'elk', 300), w.solver, w.rifle).holdX).toBe(0);
  });

  it('range typed, the true hold laid, sent: the bullet lands in the middle of the vitals', () => {
    const game = shotGame();
    const w = game.world;
    const q = huntQ(w, 'muledeer', 380, { speed: 5, clock: 3 });
    const t = truthOf(q, w.solver, w.rifle);
    const log = shoot(game, q, 380, t.holdX, t.holdY);
    const g = w.shot.grade!;
    expect(g).toMatchObject({ right: true, hit: true, body: false, cause: null, flown: true });
    expect(g.impactX).toBeCloseTo(0, 9);
    expect(g.impactY).toBeCloseTo(0, 9);
    // What was said: the range, and where the reticle pointed.
    expect(g.said.range).toBe(380);
    expect(g.said.aimX).toBeCloseTo(t.holdX, 9);
    expect(g.said.aimY).toBeCloseTo(t.holdY, 9);
    // Nothing was dialed: the turret is on the zero.
    expect(w.shot.dialed).toBe(0);
    // A dull thump, late by the speed of sound; never the steel.
    const landed = log.find((e) => e.type === 'shotLanded')!.data as { hit: boolean };
    expect(landed.hit).toBe(true);
    const ids = sfxIds(log);
    expect(ids).toContain('shot');
    expect(ids).toContain('thump');
    expect(ids).not.toContain('steel');
    expect(ids).not.toContain('dirt');
    const thump = log.find((e) => (e.data as { id?: string }).id === 'thump')!.data as {
      delay: number;
    };
    expect(thump.delay).toBeCloseTo(Math.min(380 * TIMING.soundPerYard, TIMING.soundMax), 9);
  });

  it('the bullet lands where the reticle pointed, less the hold it needed', () => {
    for (const [x, y] of [
      [0, 0],
      [0.7, 2.5],
      [-1.1, -0.4],
    ] as const) {
      const game = shotGame();
      const w = game.world;
      const q = huntQ(w, 'elk', 500, { speed: 7, clock: 2 });
      const t = truthOf(q, w.solver, w.rifle);
      shoot(game, q, 500, x, y);
      expect(w.shot.grade!.impactX).toBeCloseTo(x - t.holdX, 9);
      expect(w.shot.grade!.impactY).toBeCloseTo(y - t.holdY, 9);
    }
  });

  it('held on the middle of the chest with no hold-over at long range: low, and a miss', () => {
    const game = shotGame();
    const w = game.world;
    const q = huntQ(w, 'elk', 550);
    const t = truthOf(q, w.solver, w.rifle);
    // The middle of the chest line, measured from the vital zone.
    const cx = -vitalCentreX('elk', 1) * q.plateH;
    const cy = -vitalCentreY('elk') * q.plateH;
    const log = shoot(game, q, 550, cx, cy);
    const g = w.shot.grade!;
    expect(g.right).toBe(false);
    expect(g.hit).toBe(false);
    expect(g.impactY).toBeCloseTo(cy - t.holdY, 9);
    expect(g.impactY).toBeLessThan(-vitalMils(q));
    // The range was said right, so it is the hold that was wrong.
    expect(g.cause).toBe('hold');
    expect(sfxIds(log)).not.toContain('steel');
  });

  it('inside the zero range the hold is a hold-under', () => {
    const game = shotGame({ rifle: zero200() });
    const w = game.world;
    const q = huntQ(w, 'pronghorn', 120);
    const t = truthOf(q, w.solver, w.rifle);
    expect(t.holdY).toBeLessThan(0);
    expect(t.holdY).toBe(w.solver.at(120).elev);
    shoot(game, q, 120, 0, t.holdY);
    expect(w.shot.grade).toMatchObject({ right: true, hit: true });
    expect(w.shot.grade!.impactY).toBeCloseTo(0, 9);
  });

  it('wind only: the hold-over right and no hold-off is a wind miss; the wrong side says so', () => {
    const wind = { speed: 9, clock: 3 };
    const far = (game: Game): Question => huntQ(game.world, 'pronghorn', 480, wind);
    let game = shotGame();
    let q = far(game);
    let t = truthOf(q, game.world.solver, game.world.rifle);
    // The wind's push is wider than the vital zone here, or the test proves nothing.
    expect(Math.abs(t.holdX)).toBeGreaterThan(vitalMils(q));
    shoot(game, q, 480, 0, t.holdY);
    expect(game.world.shot.grade).toMatchObject({ right: false, cause: 'wind' });
    expect(game.world.shot.grade!.impactX).toBeCloseTo(-t.holdX, 9);
    expect(game.world.shot.grade!.impactY).toBeCloseTo(0, 9);

    game = shotGame();
    q = far(game);
    t = truthOf(q, game.world.solver, game.world.rifle);
    shoot(game, q, 480, -t.holdX, t.holdY);
    expect(game.world.shot.grade).toMatchObject({ right: false, cause: 'windSide' });
  });

  it('range only: said wrong and held for what was said is a range miss', () => {
    const game = shotGame();
    const w = game.world;
    const q = huntQ(w, 'pronghorn', 480);
    const t = truthOf(q, w.solver, w.rifle);
    const said = 350;
    const held = w.solver.at(said).elev;
    expect(Math.abs(held - t.holdY)).toBeGreaterThan(vitalMils(q));
    shoot(game, q, said, 0, held);
    const g = w.shot.grade!;
    expect(g).toMatchObject({ right: false, hit: false, cause: 'range' });
    expect(g.said.range).toBe(said);
    expect(g.truth.range).toBe(480);
    expect(g.impactY).toBeCloseTo(held - t.holdY, 9);
  });

  it('the range said is reported, never graded by itself: wrong range, right hold, in the vitals', () => {
    const game = shotGame();
    const w = game.world;
    const q = huntQ(w, 'elk', 300);
    const t = truthOf(q, w.solver, w.rifle);
    shoot(game, q, 900, 0, t.holdY);
    expect(w.shot.grade).toMatchObject({ right: true, hit: true, cause: null });
    expect(w.shot.grade!.said.range).toBe(900);
  });

  it('on the animal outside the vitals: a miss, marked as a body hit, with the same thump', () => {
    const game = shotGame();
    const w = game.world;
    const q = huntQ(w, 'elk', 200);
    const t = truthOf(q, w.solver, w.rifle);
    // A point on the animal a little outside the vital zone, found from the outline itself.
    const r = vitalMils(q);
    let off: [number, number] | null = null;
    for (let a = 0; a < 16 && !off; a++) {
      const x = Math.cos((a * Math.PI) / 8) * r * 1.25;
      const y = Math.sin((a * Math.PI) / 8) * r * 1.25;
      if (impactOnAnimal(q, x, y)) off = [x, y];
    }
    expect(off).not.toBeNull();
    const [x, y] = off!;
    const log = shoot(game, q, 200, t.holdX + x, t.holdY + y);
    const g = w.shot.grade!;
    expect(g).toMatchObject({ right: false, hit: false, body: true });
    expect(g.cause).not.toBeNull();
    const ids = sfxIds(log);
    expect(ids).toContain('thump');
    expect(ids).not.toContain('dirt');
    expect(ids).not.toContain('steel');
  });

  it('off the animal: a clean miss, dirt, no body', () => {
    const game = shotGame();
    const w = game.world;
    const q = huntQ(w, 'whitetail', 300);
    const t = truthOf(q, w.solver, w.rifle);
    // Straight up from the vitals until the outline is left behind.
    let y = vitalMils(q);
    while (impactOnAnimal(q, 0, y)) y += 0.1;
    y += 0.1;
    expect(t.holdY + y).toBeLessThan(SCOPE_VIEW.aimLimit);
    const log = shoot(game, q, 300, t.holdX, t.holdY + y);
    expect(w.shot.grade).toMatchObject({ right: false, hit: false, body: false, cause: 'hold' });
    const ids = sfxIds(log);
    expect(ids).toContain('dirt');
    expect(ids).not.toContain('thump');
  });

  it('the vital zone is a circle about its own centre, and the outline is hit-tested about the chest', () => {
    const game = shotGame();
    for (const facing of [-1, 1] as const) {
      const q = huntQ(game.world, 'muledeer', 250, null, facing);
      const r = vitalMils(q);
      expect(r).toBeCloseTo(vitalRadius('muledeer') * q.plateH, 12);
      expect(impactHits(q, 0, 0)).toBe(true);
      expect(impactHits(q, r, 0)).toBe(true);
      expect(impactHits(q, 0, -r)).toBe(true);
      expect(impactHits(q, r * 0.75, r * 0.75)).toBe(false);
      expect(impactHits(q, r + 2 * GRADING.eps, 0)).toBe(false);
      // The vital centre is on the animal; so is the middle of the chest line.
      expect(impactOnAnimal(q, 0, 0)).toBe(true);
      const cx = -vitalCentreX('muledeer', facing) * q.plateH;
      const cy = -vitalCentreY('muledeer') * q.plateH;
      expect(impactOnAnimal(q, cx, cy)).toBe(true);
      expect(animalContains('muledeer', facing, 0, 0)).toBe(true);
      // Far above its back there is only sky.
      expect(impactOnAnimal(q, cx, cy + 3 * q.plateH)).toBe(false);
    }
    // A question with no animal is never "on the animal".
    const bar = { ...huntQ(game.world, 'elk', 300), animal: null };
    expect(impactOnAnimal(bar, 0, 0)).toBe(false);
  });

  it('which half is blamed: the axis that alone would miss, up and down first', () => {
    const game = shotGame();
    const w = game.world;
    const q = huntQ(w, 'pronghorn', 450, { speed: 8, clock: 9 });
    const t = truthOf(q, w.solver, w.rifle);
    const r = vitalMils(q);
    const grade = (range: number, x: number, y: number) =>
      gradeQuestion(
        q,
        t,
        { ...w.shot.said, range, aimX: t.holdX + x, aimY: t.holdY + y },
        { x, y },
        w.rifle,
      ).cause;
    // Both far out: the vertical is named, by whether the range was said well enough.
    expect(grade(450, r * 2, -r * 2)).toBe('hold');
    expect(grade(600, r * 2, -r * 2)).toBe('range');
    expect(grade(450 * (1 + GRADING.rangeFrac), 0, r * 2)).toBe('hold');
    // Only sideways.
    expect(grade(450, r * 1.5, 0.1 * r)).toBe('wind');
    // Each inside by itself, outside together: the larger.
    expect(grade(450, r * 0.8, r * 0.7)).toBe('wind');
    expect(grade(450, r * 0.7, r * 0.8)).toBe('hold');
    expect(grade(600, r * 0.7, r * 0.8)).toBe('range');
    // In the vitals nothing is blamed.
    expect(grade(600, r * 0.5, r * 0.5)).toBeNull();
  });

  it('the reticle starts near the middle of the chest, not on the vitals', () => {
    for (const facing of [-1, 1] as const) {
      const game = shotGame({ seed: `start ${facing}` });
      const w = game.world;
      const q = huntQ(w, 'elk', 400, null, facing);
      askQuestion(w, q);
      const cx = -vitalCentreX('elk', facing) * q.plateH;
      const cy = -vitalCentreY('elk') * q.plateH;
      expect(Math.abs(w.shot.aimX - cx)).toBeLessThanOrEqual(SCOPE_VIEW.startOff + 1e-9);
      expect(Math.abs(w.shot.aimY - cy)).toBeLessThanOrEqual(SCOPE_VIEW.startOff + 1e-9);
      expect(w.shot.dial).toBe(false);
    }
  });

  it('Space sends as well as SEND, the digits do nothing on the hold, and the turrets change nothing', () => {
    for (const opts of [{}, { turrets: true }, { both: true }]) {
      const game = shotGame({ ...opts, rifle: moaRifle() });
      const w = game.world;
      const q = huntQ(w, 'elk', 300);
      const t = truthOf(q, w.solver, w.rifle);
      askQuestion(w, q);
      // The range is typed whatever INPUT says: it is not an angle.
      expect(w.shot.dial).toBe(false);
      type(game, '300');
      tick(game, 'enter');
      expect(w.shot.step).toBe(1);
      expect(w.shot.dial).toBe(false);
      layAim(game, 0, t.holdY);
      tick(game, 'd5');
      tick(game, 'back');
      tick(game, 'left');
      expect(w.shot.phase).toBe('ask');
      expect(w.shot.aimY).toBeCloseTo(t.holdY, 9);
      tick(game, 'next');
      expect(w.shot.phase).toBe('flight');
      waitOut(game, 'flight');
      expect(w.shot.grade).toMatchObject({ right: true, hit: true });
      expect(w.shot.dialed).toBe(0);
    }
  });

  it('zoom works on the hold, and the aim stays inside what the power can reach', () => {
    const game = shotGame();
    const w = game.world;
    askQuestion(w, huntQ(w, 'elk', 300));
    type(game, '300');
    tick(game, 'enter');
    layAim(game, 0, 99);
    expect(w.shot.aimY).toBe(SCOPE_VIEW.aimLimit);
    tick(game, 'zoom');
    expect(w.shot.zoom).toBe(2);
    expect(w.shot.aimY).toBe(SCOPE_VIEW.aimLimit / 2);
    wait(game, 0.1);
    expect(w.shot.phase).toBe('ask');
  });
});
