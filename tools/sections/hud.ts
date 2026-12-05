import '../../src/art';
import { STAGE } from '../../src/content/course';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK } from '../../src/gfx/palette';
import { createGame, type Game } from '../../src/game/game';
import { hudModule } from '../../src/game/hud';
import { WORLD_H, WORLD_W } from '../../src/sim/types';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const DT = 1 / 60;
/** Seconds between the stand-in director's shots. */
const SHOT_EVERY = 0.7;
/** A strip just tall enough for the overlaid row and the sparks falling off it. */
const STRIP_H = 28;

interface Case {
  label: string;
  lessonId: string;
  /** Canvas height: a strip, or a whole screen (480 and up have bands). */
  height: number;
  /** Puts the world where the case wants it, before the first frame. */
  start?(game: Game): void;
  /** One stand-in shot: the section plays the director, since the HUD only reads. */
  shot?(game: Game, n: number): void;
  /** Every tick. */
  tick?(game: Game): void;
}

/** A string shot to its end and begun again, with the sparks at the finish. */
function shoot(game: Game, n: number): void {
  const w = game.world;
  const l = w.lesson;
  const target = l.spec.target;
  const k = n % (target + 4);
  if (k === 0) {
    l.shots = 0;
    w.run.lives = l.maxStrikes;
    w.events.emit('runStarted', { time: 0 });
    return;
  }
  if (k > target) return;
  l.shots = k;
  if (l.maxStrikes > 0 && k % 6 === 5 && w.run.lives > 1) {
    w.run.lives--;
    w.events.emit('lifeLost', { livesLeft: w.run.lives });
  }
  if (k === target) w.events.emit('runOver', { victory: true });
}

function qualification(misses: number): (game: Game) => void {
  return (game) => {
    const w = game.world;
    w.lesson.shots = 5;
    w.run.lives = w.lesson.maxStrikes - misses;
    w.events.emit('runStarted', { time: 5 });
  };
}

function coldBore(first: boolean | null): (game: Game) => void {
  return (game) => {
    const l = game.world.lesson;
    l.shots = first === null ? 0 : 2;
    l.coldBore = first;
    game.world.events.emit('runStarted', { time: l.shots });
  };
}

function stage(n: number, shots: number, timeLeft: number): (game: Game) => void {
  return (game) => {
    const s = game.world.lesson.stage;
    s.n = n;
    s.shots = shots;
    s.timeLeft = timeLeft;
    game.world.events.emit('runStarted', { time: 0 });
  };
}

/** The Match with the clock run at 8× so the last 20 seconds come round often. */
const MATCH_LIVE: Pick<Case, 'start' | 'shot' | 'tick'> = {
  start: stage(1, 0, STAGE.par),
  shot(game) {
    const s = game.world.lesson.stage;
    if (s.shots < STAGE.shots) s.shots++;
  },
  tick(game) {
    const s = game.world.lesson.stage;
    s.timeLeft -= DT * 8;
    if (s.timeLeft > -8) return;
    s.n++;
    s.shots = 0;
    s.timeLeft = STAGE.par;
  },
};

const CASES: readonly Case[] = [
  { label: 'u1-open: shot to the end, sparks', lessonId: 'u1-open', height: STRIP_H, shot: shoot },
  { label: 'u1-peek: 5 of 12', lessonId: 'u1-peek', height: STRIP_H, start: qualification(0) },
  { label: 'u1-test: 0 misses', lessonId: 'u1-test', height: STRIP_H, start: qualification(0) },
  { label: 'u1-test: 1 miss', lessonId: 'u1-test', height: STRIP_H, start: qualification(1) },
  { label: 'u1-test: 2 misses', lessonId: 'u1-test', height: STRIP_H, start: qualification(2) },
  { label: 'u1-test: 3 misses', lessonId: 'u1-test', height: STRIP_H, start: qualification(3) },
  { label: 'u1-test: a miss every sixth shot', lessonId: 'u1-test', height: STRIP_H, shot: shoot },
  {
    label: 'coldbore: before the first shot',
    lessonId: 'coldbore',
    height: STRIP_H,
    start: coldBore(null),
  },
  {
    label: 'coldbore: first shot graded',
    lessonId: 'coldbore',
    height: STRIP_H,
    start: coldBore(true),
  },
  { label: 'match: stage 3, 1:36', lessonId: 'match', height: STRIP_H, start: stage(3, 4, 95.5) },
  { label: 'match: under 20 s', lessonId: 'match', height: STRIP_H, start: stage(12, 7, 17) },
  { label: 'match: clock at 8×', lessonId: 'match', height: STRIP_H, ...MATCH_LIVE },
  { label: 'u1-test at 480: bands', lessonId: 'u1-test', height: 480, shot: shoot },
  { label: 'match at 480: bands', lessonId: 'match', height: 480, ...MATCH_LIVE },
  { label: 'coldbore at 520: bands', lessonId: 'coldbore', height: 520, start: coldBore(null) },
  { label: 'u1-open at 400: overlay', lessonId: 'u1-open', height: 400, shot: shoot },
];

// The HUD alone over a plain field, with the section standing in for the director.
registerGallerySection('HUD', (root, g) => {
  root.append(
    el('p', {
      class: 'label',
      text: 'The top row over a plain field, with the section standing in for the director: a shot every 0.7 s. Strips show y 0–27 of a 400-high screen (the row overlays y 0–15); 480 and 520 have bands.',
    }),
  );
  const strips = el('div', { class: 'grid' });
  const screens = el('div', { class: 'grid' });
  for (const c of CASES) {
    const game = createGame({ seed: 'gallery', lessonId: c.lessonId, modules: [hudModule] });
    c.start?.(game);
    const strip = c.height < WORLD_H;
    const { canvas, ctx } = pixelCanvas(WORLD_W, c.height, Math.min(g.zoom, 2));
    const r = new CanvasRenderer(ctx);
    r.offsetY = strip ? 0 : Math.floor((c.height - WORLD_H) / 2);
    let acc = 0;
    let since = 0;
    let n = 0;
    g.animate((dt) => {
      acc = Math.min(acc + dt, 0.1);
      while (acc >= DT) {
        acc -= DT;
        since += DT;
        if (since >= SHOT_EVERY) {
          since = 0;
          c.shot?.(game, ++n);
        }
        c.tick?.(game);
        game.step(DT);
      }
      ctx.fillStyle = DUSK.base;
      ctx.fillRect(0, 0, WORLD_W, c.height);
      // Where the scope starts: everything the row draws at rest stays above it.
      if (!strip) r.rect(0, 16, WORLD_W, 1, DUSK.light);
      game.render(r, acc / DT);
    });
    (strip ? strips : screens).append(
      el('div', { class: 'card' }, canvas, el('div', { class: 'label', text: c.label })),
    );
  }
  root.append(strips, screens);
});
