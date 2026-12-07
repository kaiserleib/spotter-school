import './art';
import { installAudio, setMuted } from './audio';
import { flags } from './debug/flags';
import { DebugOverlay } from './debug/overlay';
import { Display } from './engine/display';
import { Loop } from './engine/loop';
import { SceneManager } from './engine/scene';
import { SCOPE_VIEW } from './content/grading';
import { hudLayout, setHudViewport } from './game/hud';
import { BUBBLE_RECT, mirageView, PROMPT_STRIP, promptOnTop } from './game/mirage';
import { padMode, turretLive } from './game/pad';
import { createLayout, layoutScene, viewState, vitalsLook } from './game/scopeview';
import { TURRET } from './content/turret';
import { CanvasRenderer } from './gfx/canvasRenderer';
import { CARD_STRIP } from './gfx/dopecard';
import { setHitstopSink } from './gfx/fx';
import { attachInput, input } from './input';
import { activeRifle, getSettings, onSaveChange } from './meta';
import { platform, requestPersistentStorage } from './platform';
import { registerServiceWorker, selectPlatform } from './platform/select';
import { flow, initFlow } from './scenes/flow';
import { GameScene } from './scenes/GameScene';
import type { World } from './sim/world';
import {
  applySettings,
  bindWasdNav,
  ENTRY_LINE_H,
  ENTRY_LINE_Y,
  isUiScene,
  MenuScene,
  setMinHitSize,
} from './ui';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#game canvas missing');

const display = new Display(canvas, flags.h);
const renderer = new CanvasRenderer(display.ctx);
display.onResize((l) => {
  renderer.offsetY = l.playfieldOffsetY;
  renderer.hi = { ctx: display.displayCtx, scale: l.scale, x: l.destX, y: l.destY };
  setHudViewport(l);
  // Menu tap targets stay at least 44 CSS px on every display.
  setMinHitSize((44 * l.dpr * l.logicalW) / l.destW);
});

const scenes = new SceneManager();
attachInput(display);
input.onPointer = (e) => scenes.pointer(e);
initFlow(scenes);
// Menu keys go to whichever scene is on top; GameScene takes pause via `pauseRequested`.
input.onUi = (e) => {
  const top = scenes.top;
  if (isUiScene(top)) top.onUi(e);
};
bindWasdNav((dx, dy) => {
  const top = scenes.top;
  if (isUiScene(top)) top.onUi({ kind: 'nav', dx, dy });
});

const perf = new DebugOverlay();
/** Scratch for the `__game.hunt()` hook. */
const huntLayout = createLayout();
const currentWorld = () => GameScene.current?.world ?? null;

// The dev hooks contract (docs/tech-stack.md → "Dev hooks"): e2e, store screenshots
// and ad capture drive the game through these, so keep their names and shapes.
if (import.meta.env.DEV) {
  const hooks = window as unknown as { __scene: unknown; __game: unknown };
  /** Logical buffer px → the CSS px to click. */
  const css = (v: number, dest: number): number => {
    const l = display.layout;
    return (dest + v * l.scale) / l.dpr;
  };
  hooks.__scene = {
    name: (): string => scenes.top?.constructor.name ?? '',
    /** The top scene itself, for a test to read what a screen shows. Its fields are not a contract. */
    top: () => scenes.top ?? null,
    depth: (): number => scenes.depth,
    items: () => {
      const top = scenes.top;
      if (!(top instanceof MenuScene)) return [];
      const l = display.layout;
      return top.menuItems().map(({ id, x, y, w, h }) => ({
        id,
        x,
        y,
        w,
        h,
        cssX: css(x + w / 2, l.destX),
        cssY: css(y + h / 2, l.destY),
      }));
    },
    flow,
  };
  hooks.__game = {
    /** The run's world, also while a pause or results overlay is on top of it; null in menus. */
    get world() {
      return currentWorld();
    },
    /** CSS-px centre of the HUD's pause button. */
    pause: () => {
      const l = display.layout;
      const hit = hudLayout().pauseHit;
      return { cssX: css(hit.x + hit.w / 2, l.destX), cssY: css(hit.y + hit.h / 2, l.destY) };
    },
    /** The pad's keys as they stand: the command each gives, whether it is live, and where to tap. */
    keys: () => {
      const w = currentWorld();
      if (!w) return [];
      const l = display.layout;
      const top = hudLayout().pfTop;
      const m = padMode(w);
      const perCss = l.scale / l.dpr;
      return m.keys.map((k) => ({
        cmd: k.cmd,
        live: m.live.has(k.cmd),
        cssX: css(k.x + k.w / 2, l.destX),
        cssY: css(top + k.y + k.h / 2, l.destY),
        cssW: k.w * perCss,
        cssH: k.h * perCss,
      }));
    },
    /**
     * The turret standing in the pad's place, or null: which one, whether it can be turned
     * now, where it stands, its drum on the page, and how many CSS px of swipe make a click.
     * A swipe to the left turns it up (windage: to the right).
     */
    turret: () => {
      const w = currentWorld();
      const t = w ? padMode(w).turret : null;
      if (!w || !t) return null;
      const l = display.layout;
      const perCss = l.scale / l.dpr;
      return {
        kind: t.kind,
        live: turretLive(w),
        clicks: w.shot.clicks,
        cssX: css(t.drum.x + t.drum.w / 2, l.destX),
        cssY: css(hudLayout().pfTop + t.drum.y + t.drum.h / 2, l.destY),
        cssW: t.drum.w * perCss,
        cssH: t.drum.h * perCss,
        cssPerClick: TURRET.pxPerClick * perCss,
      };
    },
    /** The rifle profile in use, as saved. */
    rifle: () => activeRifle(),
    /** What Mirage's bubble holds: the question, a remark or a correction, and its words. */
    mirage: () => {
      const w = currentWorld();
      if (!w) return null;
      const v = mirageView(w);
      return { showing: v.showing, text: v.rows.join(' ') };
    },
    /**
     * Where a string's screen puts things, CSS px. `hole` is the circle punched in the pixel
     * buffer as the buffer is scaled to the page, `bezelR` the ring's outer radius, and `hi`
     * the same circle as the hi-res layer under it is told to draw it: the two must agree.
     * `parts` are the rects of everything else on a string's screen.
     */
    layout: () => {
      const l = display.layout;
      const hud = hudLayout();
      const top = hud.pfTop;
      const perCss = l.scale / l.dpr;
      const { cx, cy, r } = SCOPE_VIEW;
      const rect = (id: string, x: number, y: number, w: number, h: number) => ({
        id,
        left: css(x, l.destX),
        top: css(y, l.destY),
        width: w * perCss,
        height: h * perCss,
      });
      const hi = renderer.hi;
      const w = currentWorld();
      return {
        // The hole is whole pixels about pixel (cx, cy), so its middle is that pixel's middle.
        hole: {
          cssX: (l.destX + ((cx + 0.5) * l.destW) / l.logicalW) / l.dpr,
          cssY: (l.destY + ((top + cy + 0.5) * l.destH) / l.logicalH) / l.dpr,
          cssR: ((r + 0.5) * l.destW) / l.logicalW / l.dpr,
        },
        bezelR: ((r + 3.5) * l.destW) / l.logicalW / l.dpr,
        hi: hi
          ? {
              cssX: (hi.x + (cx + 0.5) * hi.scale) / l.dpr,
              cssY: (hi.y + (renderer.offsetY + cy + 0.5) * hi.scale) / l.dpr,
              cssR: ((r + 0.5) * hi.scale) / l.dpr,
            }
          : null,
        parts: [
          ...(w ? padMode(w).keys : []).map((k) => rect(`key-${k.cmd}`, k.x, top + k.y, k.w, k.h)),
          ...(w && padMode(w).turret
            ? [padMode(w).turret!.drum].map((d) => rect('turret', d.x, top + d.y, d.w, d.h))
            : []),
          rect('entry', 0, top + ENTRY_LINE_Y, l.logicalW, ENTRY_LINE_H),
          rect('bubble', BUBBLE_RECT.x, top + BUBBLE_RECT.y, BUBBLE_RECT.w, BUBBLE_RECT.h),
          rect('card', CARD_STRIP.x, top + CARD_STRIP.y, CARD_STRIP.w, CARD_STRIP.h),
          rect('pause', hud.pauseIcon.x, hud.pauseIcon.y, hud.pauseIcon.w, hud.pauseIcon.h),
          rect('hud', hud.left, hud.topRowY, hud.right - hud.left, hud.pauseIcon.h),
          // The question's words move to a strip at the top while the card covers Mirage's row.
          ...(w && promptOnTop(w)
            ? [
                rect(
                  'prompt',
                  0,
                  top + (hud.topBand ? PROMPT_STRIP.yBand : PROMPT_STRIP.yOverlay),
                  l.logicalW,
                  PROMPT_STRIP.h,
                ),
              ]
            : []),
        ],
      };
    },
    /** The scope's centre, and how many CSS px a mil of the image is at the present power. */
    scope: () => {
      const l = display.layout;
      const zoom = currentWorld()?.shot.zoom ?? 1;
      return {
        cssX: css(SCOPE_VIEW.cx, l.destX),
        cssY: css(hudLayout().pfTop + SCOPE_VIEW.cy, l.destY),
        cssPerMil: (SCOPE_VIEW.pxPerMil * zoom * l.scale) / l.dpr,
      };
    },
    /**
     * The animal of a hunt question as the scope shows it now, CSS px: its chest line (the
     * middle, and the length, which is what the chest subtends), its vital zone, and whether
     * the ring is drawn. null when the question on show is not a hunt shot.
     */
    hunt: () => {
      const w = currentWorld();
      const q = w?.shot.q;
      if (!w || !q || !q.animal) return null;
      const l = display.layout;
      const perCss = l.scale / l.dpr;
      const top = hudLayout().pfTop;
      const s = layoutScene(w.shot, 0, huntLayout);
      return {
        animal: q.animal,
        facing: q.facing,
        range: q.range,
        sizeH: q.sizeH,
        chestMils: q.plateH,
        chest: {
          cssX: css(s.chestX, l.destX),
          cssY: css(top + s.chestY, l.destY),
          cssLen: s.chestPx * perCss,
        },
        vital: {
          cssX: css(s.plateX, l.destX),
          cssY: css(top + s.plateY, l.destY),
          cssR: (s.plateW / 2) * perCss,
        },
        vitals: vitalsLook(w, viewState(w)),
      };
    },
    /** Puts `fn` on the controls (it writes `world.input` before every tick); null takes it off. */
    drive: (fn: ((w: World) => void) | null) => {
      GameScene.driver = fn;
    },
  };
}
if (flags.perf) {
  (window as unknown as { __perf: unknown }).__perf = Object.assign(
    () => perf.stats(currentWorld()),
    { reset: () => perf.reset() },
  );
}

const loop = new Loop({
  update(dt) {
    const t0 = performance.now();
    scenes.update(dt);
    input.endTick();
    perf.recordTick(performance.now() - t0);
  },
  render(alpha) {
    const t0 = performance.now();
    display.beginFrame();
    scenes.render(renderer, alpha);
    if (flags.debug) perf.draw(renderer, currentWorld());
    display.present();
    const now = performance.now();
    perf.recordFrame(now - t0, now);
  },
});

setHitstopSink((s) => loop.hitstop(s));

// Native shell: swap in Capacitor services before anything subscribes to the platform.
await selectPlatform();
// Fires on load and on every change, so saved volumes reach the mixer before any sound.
onSaveChange((save) => applySettings(save.settings));
applySettings(getSettings());

// Page hidden on the web, App.pause in the native shell: a run in progress gets the pause menu.
platform.lifecycle.onPause(() => {
  const top = scenes.top;
  if (top instanceof GameScene) top.pauseNow();
});
if (platform.kind === 'native') {
  platform.lifecycle.onPause(() => loop.pause());
  platform.lifecycle.onResume(() => syncLifecycle());
} else {
  // localStorage is best-effort storage; this lowers the odds of the save being evicted.
  void requestPersistentStorage();
}

// Pause whenever the page is hidden; resume() discards the elapsed time.
function syncLifecycle(): void {
  if (document.visibilityState === 'hidden') loop.pause();
  else if (loop.paused) loop.resume();
}
document.addEventListener('visibilitychange', syncLifecycle);
window.addEventListener('pagehide', () => loop.pause());
window.addEventListener('pageshow', syncLifecycle);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// Unlocks audio on the first gesture and suspends it with the page lifecycle.
installAudio();
if (flags.mute) setMuted(true);

// BootScene loads the save, then goes to onboarding or the title (or straight into a string: `?lesson=`, `?t=`, `?sandbox`).
flow.boot();
loop.start();
registerServiceWorker();
