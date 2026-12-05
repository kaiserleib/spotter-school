// The rifle screen and onboarding, drawn by the real scenes over a stand-in for the
// hi-res layer, and the reticle preview for every pattern. Display only: each card is
// walked to its state by scripted taps, and nothing here takes input.
import '../../src/art';
import { PATTERNS } from '../../src/content/reticles';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK } from '../../src/gfx/palette';
import type { Renderer } from '../../src/gfx/renderer';
import { useMemorySave } from '../../src/meta';
import { OnboardingScene } from '../../src/scenes/OnboardingScene';
import { RifleScene } from '../../src/scenes/RifleScene';
import type { FocalPlane, Scope } from '../../src/sim/types';
import { debugSave, type MenuScene } from '../../src/ui';
import {
  drawPreviewChrome,
  drawReticlePreview,
  PREVIEW_H,
  PREVIEW_W,
  zoomButtonRect,
} from '../../src/ui/reticlePreview';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const W = 240;
/** CSS px per logical px: about what a phone gives the buffer. */
const VIEW = 1.5;

interface HiView {
  canvas: HTMLCanvasElement;
  r: CanvasRenderer;
  /** Draws one frame: `draw` paints the buffer (and the hi-res layer under it). */
  frame(draw: (r: Renderer) => void): void;
}

/** A display canvas at device resolution with a pixel buffer over it, as the app has. */
function hiView(h: number): HiView {
  const k = VIEW * (window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * k);
  canvas.height = Math.round(h * k);
  canvas.style.width = `${W * VIEW}px`;
  canvas.style.height = `${h * VIEW}px`;
  // The gallery's stylesheet makes every canvas pixelated; this one is already at device px.
  canvas.style.imageRendering = 'auto';
  const display = canvas.getContext('2d');
  if (!display) throw new Error('Canvas 2D unavailable');
  const buffer = pixelCanvas(W, h, 1);
  const r = new CanvasRenderer(buffer.ctx);
  r.hi = { ctx: display, scale: k, x: 0, y: 0 };
  return {
    canvas,
    r,
    frame(draw) {
      display.setTransform(1, 0, 0, 1, 0, 0);
      display.fillStyle = '#000';
      display.fillRect(0, 0, canvas.width, canvas.height);
      buffer.ctx.clearRect(0, 0, W, h);
      draw(r);
      display.imageSmoothingEnabled = false;
      display.drawImage(buffer.canvas, 0, 0, canvas.width, canvas.height);
    },
  };
}

type Step = (scene: MenuScene) => void;

/** A tap on the scene's item `id`, as a pointer would make it. */
const tap =
  (id: string): Step =>
  (scene) => {
    const it = scene.menuItems().find((i) => i.id === id);
    if (!it) return;
    const p = { id: 1, pointerType: 'touch', x: it.x + it.w / 2, y: it.y + it.h / 2 };
    scene.onPointer({ type: 'down', ...p });
    scene.onPointer({ type: 'up', ...p });
  };

const down: Step = (scene) => scene.onUi({ kind: 'nav', dx: 0, dy: 1 });
const times = (n: number, step: Step): Step[] => Array.from({ length: n }, () => step);

interface Screen {
  name: string;
  h: number;
  scene: MenuScene;
  /** One step a frame, after the first frame has laid the scene out. */
  steps: Step[];
}

registerGallerySection('Rifle', (root, g) => {
  // A player with two rifles and something learned about the first, so DELETE and the
  // reset question both show. In memory: the gallery never touches the stored save.
  useMemorySave(debugSave('mid'));

  const screens: Screen[] = [
    { name: 'Rifle: the field list', h: 400, scene: new RifleScene(), steps: [] },
    {
      name: 'Rifle: the end of the list, tall phone (520)',
      h: 520,
      scene: new RifleScene(),
      steps: [tap('f-load'), tap('f-airBy'), ...times(24, down)],
    },
    {
      name: 'Rifle: MOA, second focal plane, high power',
      h: 400,
      scene: new RifleScene(),
      steps: [...times(15, down), tap('f-unit'), tap('f-plane'), tap('f-pattern'), tap('zoom')],
    },
    {
      name: 'Rifle: the pad over muzzle velocity',
      h: 400,
      scene: new RifleScene(),
      steps: [tap('f-mv'), tap('pad-d2'), tap('pad-d6')],
    },
    {
      name: 'Rifle: the pad over temperature (signed)',
      h: 400,
      scene: new RifleScene(),
      steps: [tap('f-temp'), tap('pad-right'), tap('pad-d1'), tap('pad-d0')],
    },
    {
      name: 'Rifle: leaving with a changed trajectory',
      h: 400,
      scene: new RifleScene(),
      steps: [tap('f-drag'), tap('back')],
    },
    { name: 'Onboarding 1: hello', h: 400, scene: new OnboardingScene(), steps: [] },
    { name: 'Onboarding 2: the load', h: 400, scene: new OnboardingScene(), steps: [tap('next')] },
    {
      name: 'Onboarding 3: the scope',
      h: 400,
      scene: new OnboardingScene(),
      steps: [tap('next'), tap('load-308-175')],
    },
    {
      name: 'Onboarding 3: MOA, tall phone (520)',
      h: 520,
      scene: new OnboardingScene(),
      steps: [tap('next'), tap('custom'), tap('unit'), tap('pattern'), tap('zoom')],
    },
  ];

  const grid = el('div', { class: 'grid' });
  const views = screens.map((s) => {
    const v = hiView(s.h);
    s.scene.enter();
    grid.append(el('div', { class: 'card' }, el('h3', { text: s.name }), v.canvas));
    return { ...s, v, next: 0 };
  });
  root.append(grid);

  // The preview alone: every pattern in both planes at both powers.
  const previews = el('div', { class: 'grid' });
  const pv: { v: HiView; scope: Scope; zoom: 1 | 2 }[] = [];
  for (const p of PATTERNS) {
    for (const plane of ['ffp', 'sfp'] as FocalPlane[]) {
      for (const zoom of [1, 2] as const) {
        const v = hiView(PREVIEW_H + 4);
        const scope: Scope = { unit: p.unit, plane, pattern: p.id };
        pv.push({ v, scope, zoom });
        const name = `${p.name} · ${plane.toUpperCase()} · ${zoom === 1 ? 'LOW' : 'HIGH'}`;
        previews.append(el('div', { class: 'card' }, el('h3', { text: name }), v.canvas));
      }
    }
  }
  root.append(previews);

  // Where there is no hi-res layer, the preview is a pixel crosshair.
  const flat = pixelCanvas(W, PREVIEW_H + 4, Math.min(g.zoom, 2), DUSK.dark);
  const flatR = new CanvasRenderer(flat.ctx);
  root.append(
    el(
      'div',
      { class: 'grid' },
      el(
        'div',
        { class: 'card' },
        el('h3', { text: 'No hi-res layer: the fallback' }),
        flat.canvas,
      ),
    ),
  );

  const drawPreview = (r: Renderer, scope: Scope, zoom: 1 | 2): void => {
    r.rect(0, 0, W, PREVIEW_H + 4, DUSK.dark);
    drawReticlePreview(r, 2, 2, PREVIEW_W, PREVIEW_H, scope, zoom);
    const button = zoomButtonRect(2, 2, PREVIEW_W, PREVIEW_H);
    drawPreviewChrome(r, 2, 2, PREVIEW_W, PREVIEW_H, scope, zoom, button, false, false);
  };

  g.animate((dt) => {
    for (const s of views) {
      s.scene.update(dt);
      s.v.frame((r) => s.scene.render(r));
      const step = s.steps[s.next];
      if (step) {
        step(s.scene);
        s.next++;
      }
    }
    for (const p of pv) p.v.frame((r) => drawPreview(r, p.scope, p.zoom));
    drawPreview(flatR, { unit: 'mil', plane: 'ffp', pattern: 'miltree' }, 1);
  });

  return () => {
    for (const s of views) s.scene.exit();
  };
});
