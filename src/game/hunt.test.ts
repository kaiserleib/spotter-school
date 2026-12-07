// The Hunt as the screen tells it: what Mirage asks and says, what the pad shows, and where
// the scope view puts the animal. Real hunt shots played through the shot module.
import { describe, expect, it } from 'vitest';
import { ANIMAL_IDS, animalById, chestLabel } from '../content/animals';
import { ANIMAL_SHAPES } from '../content/animalShapes';
import { SCOPE_VIEW } from '../content/grading';
import { DEFAULT_RIFLE } from '../content/loads';
import {
  CORRECTIONS,
  HUNT_CORRECTIONS,
  HUNT_LINES,
  MIRAGE_LINES,
  MIRAGE_MAX_ROWS,
  wrapLine,
} from '../content/mirage';
import { createRng } from '../engine/rng';
import { subtend, toMils, vitalCentreX, vitalCentreY, vitalRadius } from '../optics';
import type { Grade, LessonKind, Question, Rifle, WindCall } from '../sim/types';
import type { World } from '../sim/world';
import { createGame, type Game } from './game';
import {
  correctionRows,
  correctionText,
  missTexts,
  NO_WIND_PROMPT,
  promptText,
} from './mirage/words';
import { padEntry, padMode, padModule } from './pad';
import { HOLD_LABELS } from './pad/mode';
import {
  animalExtent,
  chestBracketShown,
  createLayout,
  fixtureQuestion,
  imageScale,
  layoutScene,
  scopeviewModule,
  viewState,
  vitalsLook,
} from './scopeview';
import { askQuestion, impactOnAnimal, shotModule, truthOf, vitalMils } from './shot';
import { layAim, moaRifle, tick, type, waitOut } from './shot/testkit';

const metric = (): Rifle => ({
  ...DEFAULT_RIFLE,
  system: 'metric',
  mv: 826,
  sightHeight: 5,
  temp: 15,
  pressure: 1013,
});

function game(kind: LessonKind = 'test', rifle: Rifle = DEFAULT_RIFLE): Game {
  return createGame({
    lessonId: `hunt-${kind}`,
    rifle,
    modules: [shotModule, scopeviewModule, padModule],
  });
}

const huntQ = (
  w: World,
  animal: (typeof ANIMAL_IDS)[number],
  range: number,
  wind?: WindCall,
  facing: -1 | 1 = 1,
  zoom: 1 | 2 = 1,
): Question => fixtureQuestion(w, { kind: 'hunt', animal, range, wind, facing, zoom });

/** Asks `q`, says `range`, lays the reticle `(dx, dy)` mils off the true hold, sends, waits for the grade. */
function shoot(g: Game, q: Question, range: number, dx: number, dy: number): Grade {
  const w = g.world;
  askQuestion(w, q);
  type(g, String(range));
  tick(g, 'enter');
  const t = truthOf(q, w.solver, w.rifle);
  layAim(g, t.holdX + dx, t.holdY + dy);
  tick(g, 'enter');
  waitOut(g, 'flight');
  return w.shot.grade as Grade;
}

/** An offset from the vital centre that is on the animal and outside the vital zone. */
function bodyOffset(q: Question): [number, number] {
  const r = vitalMils(q) * 1.3;
  for (let a = 0; a < 16; a++) {
    const x = Math.cos((a * Math.PI) / 8) * r;
    const y = Math.sin((a * Math.PI) / 8) * r;
    if (impactOnAnimal(q, x, y)) return [x, y];
  }
  throw new Error('no body around the vitals');
}

describe('what Mirage asks on a hunt shot', () => {
  it("the range step names the animal and its chest, in the rifle's units, in two rows at most", () => {
    for (const rifle of [DEFAULT_RIFLE, metric()]) {
      const w = game('open', rifle).world;
      for (const id of ANIMAL_IDS) {
        const a = animalById(id);
        const text = promptText(huntQ(w, id, 300), 0, rifle);
        expect(text).toBe(`${a.name}. ${chestLabel(a, rifle.system)}. HOW FAR?`);
        expect(wrapLine(text).length).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
      }
    }
    const w = game().world;
    expect(promptText(huntQ(w, 'elk', 300), 0, DEFAULT_RIFLE)).toBe(
      'BULL ELK. CHEST 25 IN. HOW FAR?',
    );
  });

  it('the hold step gives the wind, or says there is none', () => {
    const w = game().world;
    expect(promptText(huntQ(w, 'elk', 300, { speed: 6, clock: 9 }), 1, DEFAULT_RIFLE)).toBe(
      '6 MPH FROM 9. HOLD OVER. SEND.',
    );
    expect(promptText(huntQ(w, 'elk', 300), 1, DEFAULT_RIFLE)).toBe(NO_WIND_PROMPT);
    expect(NO_WIND_PROMPT).toBe('NO WIND. LUCKY YOU. HOLD OVER.');
    const m = game('test', metric()).world;
    const text = promptText(huntQ(m, 'elk', 300, { speed: 3, clock: 2 }), 1, m.rifle);
    expect(text).toMatch(/^3 M\/S FROM 2\. HOLD OVER\. SEND\.$/);
    expect(wrapLine(text).length).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
  });
});

describe('what Mirage says about a hunt miss', () => {
  it('the range said wrong: both ranges and which way it went', () => {
    const g = game();
    const w = g.world;
    const q = huntQ(w, 'pronghorn', 300);
    const t = truthOf(q, w.solver, w.rifle);
    // Said far too long and held for it: over its back, whatever its outline is.
    const said = [600, 650, 700, 750].find(
      (r) => !impactOnAnimal(q, 0, w.solver.at(r).elev - t.holdY),
    )!;
    askQuestion(w, q);
    type(g, String(said));
    tick(g, 'enter');
    layAim(g, 0, w.solver.at(said).elev);
    tick(g, 'enter');
    waitOut(g, 'flight');
    const grade = w.shot.grade!;
    expect(grade).toMatchObject({ cause: 'range', body: false });
    expect(missTexts(q, grade, w.rifle)).toEqual({ said: `${said} YD`, truth: '300 YD' });
    for (let i = 0; i < 12; i++) {
      const text = correctionText(q, grade, w.rifle, createRng(`r${i}`));
      expect(text).toContain('300 YD');
      expect(text).toContain(`${said} YD`);
      expect(text).toContain('HIGH');
      expect(text).not.toMatch(/[{}]/);
    }
  });

  it("ranged right and held wrong: the hold laid and the hold it wanted, in the scope's unit", () => {
    for (const rifle of [DEFAULT_RIFLE, moaRifle()]) {
      const g = game('test', rifle);
      const w = g.world;
      const q = huntQ(w, 'whitetail', 300);
      let y = vitalMils(q);
      while (impactOnAnimal(q, 0, y)) y += 0.1;
      const grade = shoot(g, q, 300, 0, y + 0.2);
      expect(grade).toMatchObject({ right: false, body: false, cause: 'hold' });
      const unit = rifle.scope.unit === 'mil' ? 'MIL' : 'MOA';
      const texts = missTexts(q, grade, rifle);
      expect(texts.said).toMatch(new RegExp(`^\\d+\\.\\d+ ${unit}$`));
      expect(texts.truth).toMatch(new RegExp(`^\\d+\\.\\d+ ${unit}$`));
      for (let i = 0; i < 12; i++) {
        const rows = correctionRows(q, grade, rifle, createRng(`h${i}`), []);
        expect(rows.length).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
        const text = rows.join(' ');
        expect(CORRECTIONS.hold.some((t) => text.startsWith(t.split('{')[0]!))).toBe(true);
        expect(text).not.toMatch(/[{}]/);
      }
    }
  });

  it('a hold-under held as a hold-over: both say which way', () => {
    const g = createGame({
      lessonId: 'hunt-test',
      rifle: { ...DEFAULT_RIFLE, zero: 200 },
      modules: [shotModule],
    });
    const w = g.world;
    const q = huntQ(w, 'pronghorn', 120);
    const t = truthOf(q, w.solver, w.rifle);
    expect(t.holdY).toBeLessThan(0);
    // Held as far over as it wanted under, and then some: off the top of the vitals.
    const grade = shoot(g, q, 120, 0, -2 * t.holdY + vitalMils(q) + 0.3);
    expect(grade.cause).toBe('hold');
    const texts = missTexts(q, grade, w.rifle);
    expect(texts.said).toMatch(/^U \d/);
    expect(texts.truth).toMatch(/^D \d/);
  });

  it('the wind: the hold-off laid against the one it wanted; no wind at all has its own words', () => {
    const g = game();
    const w = g.world;
    const q = huntQ(w, 'pronghorn', 480, { speed: 9, clock: 3 });
    const t = truthOf(q, w.solver, w.rifle);
    const grade = shoot(g, q, 480, -t.holdX, 0);
    expect(grade.cause).toBe('wind');
    const texts = missTexts(q, grade, w.rifle);
    expect(texts.truth).toMatch(/^[LR] \d+\.\d MIL$/);
    for (let i = 0; i < 12; i++) {
      const text = correctionText(q, grade, w.rifle, createRng(`w${i}`));
      expect(
        HUNT_CORRECTIONS.wind.some(
          (tpl) => text.startsWith(tpl.split('{')[0]!) || tpl.startsWith('{'),
        ),
      ).toBe(true);
      expect(text).not.toMatch(/[{}]/);
    }
    // No wind, and the reticle laid off to one side anyway.
    const calm = game();
    const cq = huntQ(calm.world, 'pronghorn', 400);
    const cg = shoot(calm, cq, 400, vitalMils(cq) + 0.6, 0);
    expect(cg.cause).toBe('wind');
    const said = correctionText(cq, cg, calm.world.rifle, createRng('c'));
    expect(HUNT_CORRECTIONS.calm.some((tpl) => said.startsWith(tpl.split('{')[0]!))).toBe(true);
    expect(said).not.toMatch(/[{}]/);
  });

  it('on the animal outside the vitals: the body lines, whatever the cause, with where it struck', () => {
    const g = game();
    const w = g.world;
    const q = huntQ(w, 'elk', 200, { speed: 4, clock: 3 });
    const [x, y] = bodyOffset(q);
    const grade = shoot(g, q, 200, x, y);
    expect(grade).toMatchObject({ right: false, body: true });
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const rows = correctionRows(q, grade, w.rifle, createRng(`b${i}`), []);
      expect(rows.length).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
      const text = rows.join(' ');
      expect(text).not.toMatch(/[{}]/);
      const tpl = HUNT_LINES.body.find((b) => {
        const parts = b.split(/\{\w+\}/).filter((p) => p.trim().length > 2);
        return parts.every((p) => text.includes(p.trim()));
      });
      expect(tpl, text).toBeDefined();
      seen.add(tpl!);
    }
    expect(seen.size).toBe(HUNT_LINES.body.length);
  });

  it("none of the Hunt's words is about blood, a wound or a kill, and none is the steel's", () => {
    const all = [
      ...Object.values(HUNT_LINES).flat(),
      ...Object.values(HUNT_CORRECTIONS).flat(),
      ...CORRECTIONS.hold,
    ];
    for (const line of all) {
      expect(line).not.toMatch(
        /BLOOD|WOUND|KILL|DEAD|DIE|GUT|BLEED|DROP(PED|S)? IT|STEEL|PLATE|RING/,
      );
      const plain = line.replace(/\{\w+\}/g, '');
      expect(plain).toBe(plain.toUpperCase());
    }
    // And the plain lines are still what a string of steel gets.
    expect(MIRAGE_LINES.cease).not.toEqual(HUNT_LINES.cease);
  });
});

describe('the pad on a hunt shot', () => {
  it('range: digits, no point, no side; hold: only zoom, CARD and SEND', () => {
    const g = game('peek');
    const w = g.world;
    askQuestion(w, huntQ(w, 'elk', 300));
    tick(g);
    let mode = padMode(w);
    expect(mode.kind).toBe('range');
    expect(mode.turret).toBeNull();
    expect(mode.live.has('d5')).toBe(true);
    expect(mode.live.has('dot')).toBe(false);
    expect(mode.enterLabel).toBe('ENTER');
    expect(padEntry(w)).toMatchObject({ label: 'RANGE', suffix: 'YD', typing: true });
    type(g, '300');
    tick(g, 'enter');
    tick(g);
    mode = padMode(w);
    expect(mode.kind).toBe('hold');
    expect(mode.enterLabel).toBe('SEND');
    expect([...mode.live].sort()).toEqual(['card', 'enter', 'zoom']);
    expect(padEntry(w).typing).toBe(false);
  });

  it('the turret settings change nothing: a hunt shot has no dial to turn', () => {
    for (const opts of [{ turrets: true }, { both: true }]) {
      const g = createGame({ lessonId: 'hunt-peek', ...opts, modules: [shotModule, padModule] });
      const w = g.world;
      askQuestion(w, huntQ(w, 'elk', 300));
      tick(g);
      expect(padMode(w).turret).toBeNull();
      type(g, '300');
      tick(g, 'enter');
      tick(g);
      expect(padMode(w).turret).toBeNull();
      expect(padMode(w).kind).toBe('hold');
    }
  });

  it('after the shot the line shows the hold-over laid, and on a miss the one it wanted', () => {
    const g = game();
    const w = g.world;
    const q = huntQ(w, 'whitetail', 300);
    const t = truthOf(q, w.solver, w.rifle);
    shoot(g, q, 300, 0, 0);
    tick(g);
    let e = padEntry(w);
    expect(e.label).toBe(HOLD_LABELS.over);
    expect(e.value).toBe(t.holdY.toFixed(1));
    expect(e.truth).toBe('');
    expect(e.suffix).toBe('MIL');

    const g2 = game();
    const q2 = huntQ(g2.world, 'whitetail', 300);
    let y = vitalMils(q2);
    while (impactOnAnimal(q2, 0, y)) y += 0.1;
    shoot(g2, q2, 300, 0, y + 0.2);
    tick(g2);
    e = padEntry(g2.world);
    expect(e.label).toBe(HOLD_LABELS.over);
    expect(e.value).toBe((t.holdY + y + 0.2).toFixed(1));
    expect(e.truth).toBe(t.holdY.toFixed(1));
  });

  it('a wind miss shows the hold-off with its side; a range miss shows the two ranges', () => {
    const g = game();
    const w = g.world;
    const q = huntQ(w, 'pronghorn', 480, { speed: 9, clock: 3 });
    const t = truthOf(q, w.solver, w.rifle);
    shoot(g, q, 480, -t.holdX, 0);
    tick(g);
    let e = padEntry(w);
    expect(e.label).toBe(HOLD_LABELS.off);
    expect(e.value).toBe('0.0');
    expect(e.truth).toBe(`${t.holdX < 0 ? 'L' : 'R'} ${Math.abs(t.holdX).toFixed(1)}`);

    const g2 = game();
    const q2 = huntQ(g2.world, 'pronghorn', 480);
    askQuestion(g2.world, q2);
    type(g2, '350');
    tick(g2, 'enter');
    layAim(g2, 0, g2.world.solver.at(350).elev);
    tick(g2, 'enter');
    waitOut(g2, 'flight');
    tick(g2);
    e = padEntry(g2.world);
    expect(e).toMatchObject({ label: 'RANGE', value: '350', truth: '480', suffix: 'YD' });
  });
});

describe('the animal in the scope', () => {
  it('its chest line is drawn exactly as long as the chest subtends, at both powers, in every unit', () => {
    for (const rifle of [DEFAULT_RIFLE, moaRifle(), metric()]) {
      const sys = rifle.system;
      for (const id of ANIMAL_IDS) {
        for (const range of [150, 300, 525]) {
          for (const zoom of [1, 2] as const) {
            for (const facing of [-1, 1] as const) {
              const g = game('open', rifle);
              const w = g.world;
              const q = huntQ(w, id, range, undefined, facing, zoom);
              askQuestion(w, q);
              expect(w.shot.q).toBe(q);
              layAim(g, 0.4, -0.7);
              const l = layoutScene(w.shot, 0, createLayout());
              const px = imageScale(zoom);
              expect(px).toBe(SCOPE_VIEW.pxPerMil * zoom);
              expect(l.animal).toBe(true);
              // Withers to brisket in px is the chest's subtension in mils times px per mil.
              const mils = subtend(animalById(id).chest[sys], range, sys);
              expect(q.plateH).toBeCloseTo(mils, 12);
              expect(l.chestPx).toBeCloseTo(mils * px, 9);
              expect(l.chestPx / px).toBeCloseTo(toMils(q.plateH, 'mil'), 9);
              // The scene's origin is the vital centre; the chest line is offset from it by the shape's own numbers.
              expect(l.plateX).toBeCloseTo(SCOPE_VIEW.cx - w.shot.aimX * px, 9);
              expect(l.plateY).toBeCloseTo(SCOPE_VIEW.cy + w.shot.aimY * px, 9);
              expect(l.chestX).toBeCloseTo(l.plateX - vitalCentreX(id, facing) * l.chestPx, 9);
              expect(l.chestY).toBeCloseTo(l.plateY + vitalCentreY(id) * l.chestPx, 9);
              expect(l.plateW).toBeCloseTo(2 * vitalRadius(id) * l.chestPx, 9);
              // It stands on the ground, under open sky: no berm, no post.
              expect(l.groundY).toBeCloseTo(l.chestY - ANIMAL_SHAPES[id].groundY * l.chestPx, 9);
              expect(l.groundY).toBeGreaterThan(l.chestY + l.chestPx / 2);
              expect(l.horizonY).toBeLessThan(l.chestY - l.chestPx / 2);
              expect(l.bermTopHalf).toBe(0);
              expect(l.bermFootHalf).toBe(0);
              expect(l.bermTopY).toBe(l.horizonY);
              // The flag stands clear of the animal on its right.
              const e = animalExtent(id);
              const reach = (facing === 1 ? e.maxX : -e.minX) * l.chestPx;
              expect(l.flagX).toBeGreaterThan(l.chestX + reach);
            }
          }
        }
      }
    }
  });

  it('a plate question is laid out as it always was', () => {
    const g = createGame({ modules: [shotModule] });
    const w = g.world;
    askQuestion(w, fixtureQuestion(w, { kind: 'whole', range: 400, plate: 'ipsc' }));
    const l = layoutScene(w.shot, 0, createLayout());
    expect(l.animal).toBe(false);
    expect(l.bermTopHalf).toBeGreaterThan(0);
  });

  it('the vital ring: faint with the card open, hidden otherwise, plain once the shot has landed', () => {
    for (const kind of ['open', 'peek', 'test'] as const) {
      const g = game(kind);
      const w = g.world;
      const q = huntQ(w, 'muledeer', 300);
      askQuestion(w, q);
      tick(g);
      const s = viewState(w);
      expect(vitalsLook(w, s)).toBe(kind === 'open' ? 'faint' : 'none');
      expect(chestBracketShown(w)).toBe(kind === 'open');
      type(g, '300');
      tick(g, 'enter');
      tick(g);
      // The bracket is for the range step only.
      expect(chestBracketShown(w)).toBe(false);
      expect(vitalsLook(w, s)).toBe(kind === 'open' ? 'faint' : 'none');
      const t = truthOf(q, w.solver, w.rifle);
      layAim(g, t.holdX, t.holdY);
      tick(g, 'enter');
      expect(vitalsLook(w, s)).toBe(kind === 'open' ? 'faint' : 'none');
      waitOut(g, 'flight');
      tick(g);
      expect(w.shot.phase).toBe('feedback');
      expect(vitalsLook(w, s)).toBe('shown');
      expect(s.hit).toBe(true);
      expect(s.body).toBe(false);
    }
  });

  it('a body hit is marked on the animal; a clean miss is not', () => {
    const g = game();
    const q = huntQ(g.world, 'elk', 200);
    const [x, y] = bodyOffset(q);
    shoot(g, q, 200, x, y);
    tick(g);
    const s = viewState(g.world);
    expect(s.landed).toBe(true);
    expect(s.hit).toBe(false);
    expect(s.body).toBe(true);
    expect(s.impactX).toBeCloseTo(x, 9);
    expect(s.impactY).toBeCloseTo(y, 9);

    const g2 = game();
    const q2 = huntQ(g2.world, 'whitetail', 300);
    let up = vitalMils(q2);
    while (impactOnAnimal(q2, 0, up)) up += 0.1;
    shoot(g2, q2, 300, 0, up + 0.2);
    tick(g2);
    const s2 = viewState(g2.world);
    expect(s2.landed).toBe(true);
    expect(s2.hit).toBe(false);
    expect(s2.body).toBe(false);
  });
});
