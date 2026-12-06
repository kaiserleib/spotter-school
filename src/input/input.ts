import type { Point } from '../engine/display';
import type { ScenePointer } from '../engine/scene';
import { arrowNav, keyAction } from './keyboard';
import type { InputSink, PointerMapper, PointerPhase } from './pointer';

export type UiEvent =
  { kind: 'pause' } | { kind: 'confirm' } | { kind: 'nav'; dx: number; dy: number };

const UI_PAUSE: UiEvent = { kind: 'pause' };
const UI_CONFIRM: UiEvent = { kind: 'confirm' };

/** Used until `attachInput()` provides the display mapping: identity, no HUD band. */
const IDENTITY_MAPPER: PointerMapper = {
  toLogical: (x, y, out) => {
    out.x = x;
    out.y = y;
    return out;
  },
  playfieldOffsetY: () => 0,
  cssLength: (px) => px,
};

/**
 * Pointer and menu-key plumbing: every pointer goes to the top scene in logical buffer
 * coordinates, and Esc / P, Enter / Space and the arrows become `UiEvent`s. What a press
 * means in a string is the scene's business (`GameScene` writes `world.input` itself).
 * DOM-free: `bindDom` (pointer.ts) feeds it, and tests call the handlers directly.
 */
export class InputManager implements InputSink {
  /** Every pointer, in logical buffer coords. The object is reused: copy what you keep. */
  onPointer: ((e: ScenePointer) => void) | null = null;
  /** Menu keys: pause (Esc/P), confirm (Enter/Space), nav (arrows, repeats while held). */
  onUi: ((e: UiEvent) => void) | null = null;

  private mapper: PointerMapper = IDENTITY_MAPPER;
  private pausePending = false;
  private readonly pt: Point = { x: 0, y: 0 };
  private readonly scenePt: ScenePointer = {
    type: 'move',
    id: 0,
    pointerType: '',
    x: 0,
    y: 0,
  };
  private readonly navDir = { x: 0, y: 0 };
  private readonly nav = { kind: 'nav' as const, dx: 0, dy: 0 };

  setMapper(mapper: PointerMapper): void {
    this.mapper = mapper;
  }

  /** True on a press: the pointer is captured, so a drag off the canvas keeps arriving. */
  handlePointer(
    type: PointerPhase,
    id: number,
    pointerType: string,
    clientX: number,
    clientY: number,
  ): boolean {
    const p = this.mapper.toLogical(clientX, clientY, this.pt);
    if (this.onPointer) {
      const e = this.scenePt;
      e.type = type;
      e.id = id;
      e.pointerType = pointerType;
      e.x = p.x;
      e.y = p.y;
      this.onPointer(e);
    }
    return type === 'down';
  }

  handleMouseLeave(): void {}

  handleKey(code: string, down: boolean, repeat: boolean): boolean {
    const action = keyAction(code);
    if (action === null) return false;
    if (action === 'move') {
      if (down && this.onUi && arrowNav(code, this.navDir)) {
        this.nav.dx = this.navDir.x;
        this.nav.dy = this.navDir.y;
        this.onUi(this.nav);
      }
      return true;
    }
    if (down && !repeat) {
      if (action === 'pause') {
        this.pausePending = true;
        this.onUi?.(UI_PAUSE);
      } else {
        this.onUi?.(UI_CONFIRM);
      }
    }
    return true;
  }

  /** Drops a pending pause, so nothing sticks after blur or backgrounding. */
  clear(): void {
    this.pausePending = false;
  }

  /** True once per Esc/P press, if a tick consumes it before `endTick()`. */
  consumePause(): boolean {
    const p = this.pausePending;
    this.pausePending = false;
    return p;
  }

  /**
   * Call after every loop update, whether or not the game ticked. Drops an unconsumed
   * pause so a press made while a menu was on top doesn't pause the string the moment it
   * resumes.
   */
  endTick(): void {
    this.pausePending = false;
  }
}
