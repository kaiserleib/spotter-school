import { attachAudio } from '../audio';
import { TIMING } from '../content/timing';
import { flags } from '../debug/flags';
import { randomSeedString } from '../engine/rng';
import type { Scene, ScenePointer } from '../engine/scene';
import { createGame, type Game } from '../game/game';
import { hudLayout, hudPauseHit } from '../game/hud';
import { startRun } from '../game/lesson';
import { cmdAt, cmdForKey, inScope } from '../game/pad';
import type { Renderer } from '../gfx/renderer';
import { input } from '../input';
import { dayNumber, recordRun, type RunResult } from '../meta';
import { SCOPE_VIEW } from '../content/grading';
import type { Cmd } from '../sim/types';
import type { World } from '../sim/world';
import { flow } from './flow';

export interface GameSceneData {
  /** Lesson id from `content/course.ts`; default the first lesson. */
  lessonId?: string;
  /** Default: `?seed=`, else a fresh random seed, so no two lessons deal alike. */
  seed?: string;
  /** Start with this many hands already counted ("jump to moment", `?t=`). */
  startT?: number;
}

/** Arrow keys nudge the view: the drag they stand for, in steps of `SCOPE_VIEW.nudge`. */
const NUDGES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Owns one lesson: a `Game` from launch until the lesson ends or the player leaves.
 * Pause and results are overlays pushed over this scene; it doesn't update while one
 * is up, which is what pauses the sim.
 */
export class GameScene implements Scene {
  /** The lesson in progress, also while an overlay is on top of it (dev hooks, lifecycle). */
  static current: GameScene | null = null;
  private game: Game | null = null;
  private data: GameSceneData = {};
  private detachAudio: (() => void) | null = null;
  private detachKeys: (() => void) | null = null;
  // Requests are acted on after the tick's systems, never mid-tick.
  private pauseWanted = false;
  /** The press waiting for the next tick. One per tick: a second press replaces it. */
  private cmd: Cmd | null = null;
  /** A drag on the scope: the pointer's last position, and what has moved since the last tick. */
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private dragX = 0;
  private dragY = 0;
  private result: RunResult | null = null;
  private overT = 0;

  get world(): World | null {
    return this.game?.world ?? null;
  }

  /** What RESTART and RETRY relaunch: the same lesson, dealt afresh. */
  get relaunch(): GameSceneData {
    return { lessonId: this.data.lessonId };
  }

  enter(data?: unknown): void {
    this.data = (data ?? {}) as GameSceneData;
    this.game = createGame({
      seed: this.data.seed ?? flags.seed ?? randomSeedString(),
      god: flags.god,
      lessonId: this.data.lessonId,
      today: dayNumber() + flags.day,
    });
    const w = this.game.world;
    GameScene.current = this;
    this.detachAudio = attachAudio(w.events);
    this.pauseWanted = false;
    this.cmd = null;
    this.dragging = false;
    this.dragX = 0;
    this.dragY = 0;
    this.result = null;
    w.events.on('pauseRequested', () => {
      this.pauseWanted = true;
    });
    w.events.on('runOver', (e) => {
      if (this.result) return;
      // Saved right away: a closed tab mustn't lose the lesson.
      this.result = recordRun(w.run.score);
      this.overT = e.victory ? TIMING.overVictory : TIMING.overCeaseFire;
    });
    startRun(w, this.data.startT ?? 0);
    this.detachKeys = this.bindKeys();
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
    const w = this.world;
    if (this.result || !w) return;
    // Keys are laid out in playfield coordinates; the pointer arrives in buffer ones.
    const y = e.y - hudLayout().pfTop;
    if (e.type === 'move') {
      if (!this.dragging) return;
      this.dragX += e.x - this.lastX;
      this.dragY += y - this.lastY;
      this.lastX = e.x;
      this.lastY = y;
      return;
    }
    if (e.type !== 'down') {
      this.dragging = false;
      return;
    }
    if (hudPauseHit(e.x, e.y)) {
      this.pauseWanted = true;
      return;
    }
    if (inScope(e.x, y)) {
      this.dragging = true;
      this.lastX = e.x;
      this.lastY = y;
      return;
    }
    const c = cmdAt(w, e.x, y);
    if (c) this.cmd = c;
  }

  private bindKeys(): () => void {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.repeat && !NUDGES[e.code]) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Only while this scene is on top: the pause menu has its own keys.
      if (flow.top() !== this) return;
      const nudge = NUDGES[e.code];
      if (nudge) {
        this.dragX += nudge[0] * SCOPE_VIEW.nudge;
        this.dragY += nudge[1] * SCOPE_VIEW.nudge;
        return;
      }
      const c = cmdForKey(e.code);
      if (c) this.cmd = c;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }

  update(dt: number): void {
    const game = this.game;
    if (!game) return;
    // There is no input module in this game: the scene hands the press to the sim.
    const inp = game.world.input;
    inp.cmd = this.cmd;
    inp.dragX = this.dragX;
    inp.dragY = this.dragY;
    this.cmd = null;
    this.dragX = 0;
    this.dragY = 0;
    if (input.consumePause()) this.pauseWanted = true;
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
    // No fill: the scope's layer paints the whole buffer and punches its own hole.
    game.render(r, alpha);
  }
}
