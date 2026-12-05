import { describe, expect, it } from 'vitest';
import { FALLERS, PLACEHOLDER, rampAt } from '../../content/placeholder';
import { WORLD_W } from '../../sim/types';
import { createHeadlessGame } from '../game';
import { spawnFaller, startRun } from './index';

// PLACEHOLDER GAME tests: deleted with the folder. They show the pattern: build a
// headless game, write `world.input`, step, assert on world state and events.
const DT = 1 / 60;

function setup(seed = 'ph') {
  const game = createHeadlessGame({ seed });
  startRun(game.world);
  return game;
}

describe('placeholder game', () => {
  it('moves the player with the stick and keeps it on the playfield', () => {
    const g = setup();
    g.world.input.x = 1;
    for (let i = 0; i < 600; i++) g.step(DT);
    expect(g.world.player.x).toBe(WORLD_W - PLACEHOLDER.player.margin);
  });

  it('eases onto a mouse target without overshooting', () => {
    const g = setup();
    g.world.input.targetX = 40;
    g.world.input.targetY = 300;
    let minX = Infinity;
    for (let i = 0; i < 240; i++) {
      g.step(DT);
      minX = Math.min(minX, g.world.player.x);
    }
    expect(g.world.player.x).toBeCloseTo(40, 0);
    expect(minX).toBeGreaterThanOrEqual(39.5);
  });

  it('catching a good faller scores and says so', () => {
    const g = setup();
    const w = g.world;
    const seen: string[] = [];
    w.events.on('fallerCaught', () => seen.push('caught'));
    w.events.on('scoreChanged', (e) => seen.push(`score ${e.score}`));
    const f = spawnFaller(w, 'good', w.player.x)!;
    f.y = w.player.y - 2;
    g.step(DT);
    expect(w.run.score).toBe(FALLERS.good.score);
    expect(seen).toEqual(['caught', `score ${FALLERS.good.score}`]);
    expect(f.active).toBe(false);
  });

  it('a bad faller costs a life, then the player is invulnerable for a moment', () => {
    const g = setup();
    const w = g.world;
    for (let i = 0; i < 2; i++) spawnFaller(w, 'bad', w.player.x)!.y = w.player.y - 2;
    g.step(DT);
    expect(w.run.lives).toBe(PLACEHOLDER.startLives - 1);
    expect(w.player.invulnT).toBeGreaterThan(0);
  });

  it('god mode ignores bad fallers', () => {
    const g = setup();
    g.world.god = true;
    spawnFaller(g.world, 'bad', g.world.player.x)!.y = g.world.player.y;
    g.step(DT);
    expect(g.world.run.lives).toBe(PLACEHOLDER.startLives);
  });

  it('the last life ends the run exactly once', () => {
    const g = setup();
    const w = g.world;
    let overs = 0;
    w.events.on('runOver', () => overs++);
    w.run.lives = 1;
    spawnFaller(w, 'bad', w.player.x)!.y = w.player.y;
    for (let i = 0; i < 120; i++) g.step(DT);
    expect(w.phase).toBe('over');
    expect(overs).toBe(1);
  });

  it('startRun can jump into the run: later means harder', () => {
    const g = setup();
    startRun(g.world, 90);
    expect(g.world.run.time).toBe(90);
    expect(rampAt(90)).toBeGreaterThan(rampAt(10));
    expect(rampAt(1e6)).toBe(1);
  });

  it('never fills the faller pool, even at full difficulty', () => {
    const g = setup();
    startRun(g.world, 600);
    g.world.god = true;
    for (let i = 0; i < 60 * 60; i++) g.step(DT);
    expect(g.world.fallers.droppedSpawns).toBe(0);
  });
});
