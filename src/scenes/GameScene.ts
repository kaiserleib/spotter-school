import { attachAudio } from '../audio';
import { flags } from '../debug/flags';
import type { Scene, ScenePointer } from '../engine/scene';
import { createGame, type Game } from '../game/game';
import { hudPauseHit } from '../game/hud';
import { spawnFaller, startRun } from '../game/placeholder';
import type { Renderer } from '../gfx/renderer';
import { input } from '../input';
import { recordRun, type RunResult } from '../meta';
import { DEFAULT_SEED, type World } from '../sim/world';
import { flow } from './flow';

export interface GameSceneData {
  seed?: string;
  /** Start this many seconds into the run ("jump to moment", `?t=`). */
  startT?: number;
}

/** Seconds between the run ending and the results overlay. */
export const OVER_DELAY = 1.0;

/**
 * Owns one run: a `Game` from launch until the run ends or the player leaves. Pause
 * and results are overlays pushed over this scene; it doesn't update while one is
 * up, which is what pauses the sim.
 */
export class GameScene implements Scene {
  /** The run in progress, also while an overlay is on top of it (dev hooks, lifecycle). */
  static current: GameScene | null = null;
  private game: Game | null = null;
  private data: GameSceneData = {};
  private detachAudio: (() => void) | null = null;
  private detachKeys: (() => void) | null = null;
  // Requests are acted on after the tick's systems, never mid-tick.
  private pauseWanted = false;
  private result: RunResult | null = null;
  private overT = 0;

  get world(): World | null {
    return this.game?.world ?? null;
  }

  /** What RESTART and RETRY relaunch: the same seed, from the start. */
  get relaunch(): GameSceneData {
    return { seed: this.data.seed };
  }

  enter(data?: unknown): void {
    this.data = (data ?? {}) as GameSceneData;
    this.game = createGame({
      seed: this.data.seed ?? flags.seed ?? DEFAULT_SEED,
      god: flags.god,
    });
    const w = this.game.world;
    GameScene.current = this;
    this.detachAudio = attachAudio(w.events);
    this.pauseWanted = false;
    this.result = null;
    w.events.on('pauseRequested', () => {
      this.pauseWanted = true;
    });
    w.events.on('runOver', () => {
      if (this.result) return;
      // Saved right away: a closed tab mustn't lose the score.
      this.result = recordRun(w.run.score);
      this.overT = OVER_DELAY;
    });
    startRun(w, this.data.startT ?? 0);
    if (flags.sandbox) this.detachKeys = bindSandboxKeys(w);
  }

  exit(): void {
    if (GameScene.current === this) GameScene.current = null;
    this.detachKeys?.();
    this.detachKeys = null;
    this.detachAudio?.();
    this.detachAudio = null;
    this.game?.world.events.clear();
    this.game = null;
  }

  /** Opens the pause overlay now (page hidden: no tick will run until it is back). */
  pauseNow(): void {
    this.pauseWanted = false;
    if (!this.game || this.result) return;
    flow.pause(this);
  }

  onPointer(e: ScenePointer): void {
    if (e.type !== 'down' || this.result || !hudPauseHit(e.x, e.y)) return;
    // The same press also started the stick.
    input.releaseStick();
    this.pauseWanted = true;
  }

  update(dt: number): void {
    const game = this.game;
    if (!game) return;
    game.step(dt);
    if (this.result) {
      this.pauseWanted = false;
      if (this.overT <= 0) return;
      this.overT -= dt;
      if (this.overT <= 0) flow.results({ launch: this.relaunch, result: this.result });
    } else if (this.pauseWanted) {
      this.pauseNow();
    }
  }

  render(r: Renderer, alpha: number): void {
    const game = this.game;
    if (!game) return;
    r.ctx.fillStyle = '#000';
    r.ctx.fillRect(0, 0, r.width, r.height);
    game.render(r, alpha);
    if (flags.debug) drawHitboxes(game.world, r);
  }
}

/** `?debug`: collision shapes straight from the sim, so a module can be seen before its art exists. */
function drawHitboxes(w: World, r: Renderer): void {
  r.circle(w.player.x, w.player.y, w.player.r, '#0ff');
  w.fallers.each((f) => r.circle(f.x, f.y, f.r, f.kind === 'good' ? '#0f0' : '#f0f'));
}

/** `?sandbox` test keys (PLACEHOLDER): 1 drops a good faller on the player, 2 a bad one. */
function bindSandboxKeys(w: World): () => void {
  const onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Digit1') spawnFaller(w, 'good', w.player.x);
    else if (e.code === 'Digit2') spawnFaller(w, 'bad', w.player.x);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
