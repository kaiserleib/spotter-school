import type { Layout } from '../../engine/display';
import { mix, UI, VOID } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { WORLD_W } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';
import {
  computeHudLayout,
  defaultViewport,
  inRect,
  viewportFromLayout,
  type HudLayout,
  type Rect,
} from './layout';

export { computeHudLayout, type HudLayout, type HudViewport } from './layout';

const SCORE_DIGITS = 6;
const LIFE_STEP = 8;
const BAND_COLOR = mix(VOID.indigo, VOID.void, 0.6);
const SCORE_TEXT = { color: UI.text } as const;

/** Formats numbers into strings only when they change, so steady frames don't allocate. */
export class NumberText {
  private value = NaN;
  text = '';
  /** How many times the string was rebuilt (for tests). */
  builds = 0;
  constructor(private readonly format: (n: number) => string) {}

  get(n: number): string {
    if (n !== this.value) {
      this.value = n;
      this.text = this.format(n);
      this.builds++;
    }
    return this.text;
  }
}

export const formatHudScore = (n: number): string =>
  String(Math.max(0, Math.floor(n))).padStart(SCORE_DIGITS, '0');

const score = new NumberText(formatHudScore);
let layout: HudLayout = computeHudLayout(defaultViewport(WORLD_W, 400, 0));

/** main.ts forwards every display layout here (`display.onResize`). */
export function setHudViewport(l: Layout): void {
  layout = computeHudLayout(viewportFromLayout(l));
}

/** True when a tap at logical buffer (x, y) lands on the pause button's hit area. */
export function hudPauseHit(x: number, y: number): boolean {
  return inRect(layout.pauseHit, x, y);
}

/** The layout the HUD is drawing with (for tools, tests and the dev hooks). */
export function hudLayout(): HudLayout {
  return layout;
}

function drawBand(r: Renderer, b: Rect, edgeY: number): void {
  r.rect(b.x, b.y, b.w, b.h, BAND_COLOR);
  r.rect(b.x, edgeY, b.w, 1, VOID.grid);
}

function draw(w: World, r: Renderer): void {
  // A renderer the display layout doesn't describe (gallery, tests): overlay defaults.
  if (layout.height !== r.height || layout.pfTop !== r.offsetY || layout.width !== r.width) {
    layout = computeHudLayout(defaultViewport(r.width, r.height, r.offsetY));
  }
  const l = layout;

  // The HUD works in buffer coordinates and never shakes.
  const oy = r.offsetY;
  const sx = r.shakeX;
  const sy = r.shakeY;
  r.offsetY = 0;
  r.shakeX = 0;
  r.shakeY = 0;

  if (l.topBand) drawBand(r, l.topBandRect, l.pfTop - 1);
  if (l.bottomBand) drawBand(r, l.bottomBandRect, l.pfBottom);

  r.text(score.get(w.run.score), l.left, l.topRowY, SCORE_TEXT);
  // Lives sit left of the pause button, filling toward the centre.
  const lx = l.pauseIcon.x - 10;
  for (let i = 0; i < w.run.lives; i++) r.sprite('icon_life', lx - i * LIFE_STEP, l.topRowY + 4);
  r.sprite('icon_pause', l.pauseIcon.x + 4, l.pauseIcon.y + 4);

  r.offsetY = oy;
  r.shakeX = sx;
  r.shakeY = sy;
}

/** Presentation only: reads the world, never writes it. */
export const hudModule: GameModule = {
  name: 'hud',
  layers: [{ name: 'hud', z: 100, draw }],
};
