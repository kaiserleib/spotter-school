import { attachAudio } from '../audio';
import { REVIEW_ID } from '../content/course';
import { TIMING } from '../content/timing';
import { flags } from '../debug/flags';
import { randomSeedString } from '../engine/rng';
import type { Scene, ScenePointer } from '../engine/scene';
import { createGame, type Game } from '../game/game';
import { hudLayout, hudPauseHit } from '../game/hud';
import { cashOut, startRun, summarize } from '../game/lesson';
import { cmdAt, cmdForKeyIn, inScope, turretAt, turretLive } from '../game/pad';
import { coldBoreSpec } from '../game/srs';
import type { Renderer } from '../gfx/renderer';
import { input } from '../input';
import {
  activeRifle,
  coldBoreExtras,
  getMemory,
  getSettings,
  passedUnits,
  recordLesson,
} from '../meta';
import { SCOPE_VIEW } from '../content/grading';
import { TURRET } from '../content/turret';
import { createSpin, spinDown, spinMove, spinReset, spinTick, spinUp } from '../ui/turret';
import type { Cmd } from '../sim/types';
import type { World } from '../sim/world';
import { flow, today, type ResultsData } from './flow';

export interface GameSceneData {
  /** Lesson id from `content/course.ts`; default the first lesson. */
  lessonId?: string;
  /** Default: `?seed=`, else a fresh random seed, so no two lessons deal alike. */
  seed?: string;
  /** Start with this many shots already counted ("jump to moment", `?t=`). */
  startT?: number;
}

/** Arrow keys nudge the view: the drag they stand for, in steps of `SCOPE_VIEW.nudge`. */
/** Presses kept for the ticks to come: more than anyone types between two frames. */
const CMD_QUEUE = 16;

/** The INPUT setting (or `?turrets`): angles are dialed, not typed. */
const turretsOn = (): boolean => flags.turrets || getSettings().input === 'turrets';
/** INPUT is BOTH (or `?both`): a turret and the number keys together. */
const bothOn = (): boolean => flags.both || getSettings().input === 'both';

const NUDGES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Owns one string: a `Game` from launch until the string ends or the player leaves, built
 * with the player's rifle and memory, and recorded into the save when it is over. Pause
 * and results are overlays pushed over this scene; it doesn't update while one is up,
 * which is what pauses the sim.
 */
export class GameScene implements Scene {
  /** The lesson in progress, also while an overlay is on top of it (dev hooks, lifecycle). */
  static current: GameScene | null = null;
  /**
   * Dev tools put a bot on the controls with this (`__game.drive`): called before every
   * tick in place of the player's presses, to write `world.input` the way a sim bot does.
   * It outlives the scene, so a retry is driven too.
   */
  static driver: ((w: World) => void) | null = null;
  private game: Game | null = null;
  private data: GameSceneData = {};
  private detachAudio: (() => void) | null = null;
  private detachKeys: (() => void) | null = null;
  // Requests are acted on after the tick's systems, never mid-tick.
  private pauseWanted = false;
  /**
   * Presses waiting for the sim, which takes one per tick: a ring, so fast typing at a low
   * frame rate loses nothing. A press that finds it full is dropped.
   */
  private readonly cmds: (Cmd | null)[] = new Array<Cmd | null>(CMD_QUEUE).fill(null);
  private cmdHead = 0;
  private cmdCount = 0;
  /** A drag on the scope: the pointer's last position, and what has moved since the last tick. */
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private dragX = 0;
  private dragY = 0;
  /** A swipe on a turret's drum, and the clicks the arrow keys have asked for since the last tick. */
  private readonly spin = createSpin();
  private keyClicks = 0;
  private today = 0;
  /** The string has been written to the save, finished or not: it is never written twice. */
  private recorded = false;
  /** Set when the string ends by itself; the overlay opens once the ending has played out. */
  private results: ResultsData | null = null;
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
    this.today = today();
    const memory = getMemory();
    this.game = createGame({
      seed: this.data.seed ?? flags.seed ?? randomSeedString(),
      god: flags.god,
      lessonId: this.data.lessonId,
      // Cold Bore's pool and length come from what is due in the save today.
      spec:
        this.data.lessonId === REVIEW_ID
          ? coldBoreSpec(memory, passedUnits(), this.today, coldBoreExtras())
          : undefined,
      memory,
      today: this.today,
      rifle: activeRifle(),
      turrets: turretsOn(),
      both: bothOn(),
      targetSize: getSettings().targetSize,
    });
    const w = this.game.world;
    GameScene.current = this;
    this.detachAudio = attachAudio(w.events);
    this.pauseWanted = false;
    this.cmdHead = 0;
    this.cmdCount = 0;
    this.dragging = false;
    this.dragX = 0;
    this.dragY = 0;
    spinReset(this.spin);
    this.keyClicks = 0;
    this.recorded = false;
    this.results = null;
    w.events.on('pauseRequested', () => {
      this.pauseWanted = true;
    });
    w.events.on('runOver', (e) => {
      if (this.recorded) return;
      this.recorded = true;
      // Saved right away: a closed tab mustn't lose the string.
      const summary = summarize(w, e.victory);
      this.results = {
        launch: this.relaunch,
        summary,
        result: recordLesson(summary, w.memory, this.today),
        misses: w.lesson.misses.map((m) => ({ ...m })),
        system: w.rifle.system,
      };
      // The cease-fire dim, the mark and the HUD's sparks play out before the overlay.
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

  /** The Match has no end of its own: the pause menu offers END MATCH. */
  get endless(): boolean {
    return this.world?.lesson.spec.kind === 'match';
  }

  /** Banks an unfinished string: memory, XP and shot counts are kept, completion is not. */
  private abandon(): void {
    const w = this.world;
    if (!w || this.recorded) return;
    this.recorded = true;
    // Nothing shot, nothing learned: the save is left alone.
    if (w.lesson.shots > 0) recordLesson(summarize(w, false), w.memory, this.today);
  }

  /** Leaves the string for the course (a hunt string: for the Hunt's screen). What was learned so far is kept. */
  quit(): void {
    this.abandon();
    flow.home(this.world?.lesson.spec.id);
  }

  /** Starts the same string afresh. What was learned so far is kept. */
  restart(): void {
    const again = this.relaunch;
    this.abandon();
    flow.launch(again);
  }

  /**
   * END MATCH: ends the string as finished, and the results follow. False with nothing
   * shot yet (there is no match to end: the caller should `quit()` instead) or once it
   * is over.
   */
  endMatch(): boolean {
    const w = this.world;
    if (!w || this.recorded || w.lesson.shots <= 0) return false;
    cashOut(w);
    return this.recorded;
  }

  /** Opens the pause overlay now (page hidden: no tick will run until it is back). */
  pauseNow(): void {
    this.pauseWanted = false;
    if (!this.game || this.recorded) return;
    flow.pause(this);
  }

  onPointer(e: ScenePointer): void {
    const w = this.world;
    if (this.recorded || !w) return;
    // Keys are laid out in playfield coordinates; the pointer arrives in buffer ones.
    const y = e.y - hudLayout().pfTop;
    if (e.type === 'move') {
      spinMove(this.spin, e.x);
      if (!this.dragging) return;
      this.dragX += e.x - this.lastX;
      this.dragY += y - this.lastY;
      this.lastX = e.x;
      this.lastY = y;
      return;
    }
    if (e.type !== 'down') {
      this.dragging = false;
      spinUp(this.spin);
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
    if (turretAt(w, e.x, y)) {
      spinDown(this.spin, e.x);
      return;
    }
    const c = cmdAt(w, e.x, y);
    if (c) this.push(c);
  }

  private push(c: Cmd): void {
    if (this.cmdCount >= CMD_QUEUE) return;
    this.cmds[(this.cmdHead + this.cmdCount) % CMD_QUEUE] = c;
    this.cmdCount++;
  }

  private shift(): Cmd | null {
    if (this.cmdCount === 0) return null;
    const c = this.cmds[this.cmdHead] ?? null;
    this.cmdHead = (this.cmdHead + 1) % CMD_QUEUE;
    this.cmdCount--;
    return c;
  }

  private bindKeys(): () => void {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.repeat && !NUDGES[e.code]) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Only while this scene is on top: the pause menu has its own keys.
      if (flow.top() !== this) return;
      const nudge = NUDGES[e.code];
      const world = this.world;
      if (nudge && world && turretLive(world)) {
        // On a turret step the arrows are the turret's: right and up are clicks up.
        this.keyClicks += (nudge[0] - nudge[1]) * (e.shiftKey ? TURRET.keyBig : 1);
        return;
      }
      if (nudge) {
        this.dragX += nudge[0] * SCOPE_VIEW.nudge;
        this.dragY += nudge[1] * SCOPE_VIEW.nudge;
        return;
      }
      const w = this.world;
      const c = w && !this.recorded ? cmdForKeyIn(w, e.code) : null;
      if (c) this.push(c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }

  update(dt: number): void {
    const game = this.game;
    if (!game) return;
    // There is no input module in this game: the scene hands the press to the sim.
    const inp = game.world.input;
    inp.cmd = this.shift();
    inp.dragX = this.dragX;
    inp.dragY = this.dragY;
    // The setting can change under a pause: the shot reads it when it asks the next step.
    game.world.turrets = turretsOn();
    game.world.both = bothOn();
    // So can this one: the next gauge bar asked is the size it says.
    game.world.targetSize = getSettings().targetSize;
    // A drum left spinning does not carry into the next question.
    if (!turretLive(game.world)) spinReset(this.spin);
    inp.clicks = this.keyClicks + spinTick(this.spin);
    if (GameScene.driver && !this.recorded) GameScene.driver(game.world);
    this.dragX = 0;
    this.dragY = 0;
    this.keyClicks = 0;
    if (input.consumePause()) this.pauseWanted = true;
    game.step(dt);
    if (this.recorded) {
      this.pauseWanted = false;
      if (!this.results || this.overT <= 0) return;
      this.overT -= dt;
      if (this.overT <= 0) flow.results(this.results);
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
