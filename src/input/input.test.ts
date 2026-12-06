import { describe, expect, it } from 'vitest';
import type { ScenePointer } from '../engine/scene';
import { InputManager, type UiEvent } from './input';
import { cssLengthToLogical, type PointerMapper } from './pointer';

// 2 CSS px per logical px.
const mapper: PointerMapper = {
  toLogical: (x, y, out) => {
    out.x = x / 2;
    out.y = y / 2;
    return out;
  },
  playfieldOffsetY: () => 20,
  cssLength: (px) => px / 2,
};

function make(): InputManager {
  const im = new InputManager();
  im.setMapper(mapper);
  return im;
}

describe('InputManager pointers', () => {
  it('hands every pointer to the scene in logical buffer coordinates', () => {
    const im = make();
    const seen: ScenePointer[] = [];
    im.onPointer = (e) => seen.push({ ...e });
    im.handlePointer('down', 3, 'touch', 100, 240);
    im.handlePointer('move', 3, 'touch', 120, 260);
    im.handlePointer('up', 3, 'touch', 120, 260);
    expect(seen).toEqual([
      { type: 'down', id: 3, pointerType: 'touch', x: 50, y: 120 },
      { type: 'move', id: 3, pointerType: 'touch', x: 60, y: 130 },
      { type: 'up', id: 3, pointerType: 'touch', x: 60, y: 130 },
    ]);
  });

  it('captures a press, touch or mouse, so its drag keeps arriving off the canvas', () => {
    const im = make();
    expect(im.handlePointer('down', 1, 'touch', 10, 10)).toBe(true);
    expect(im.handlePointer('down', 1, 'mouse', 10, 10)).toBe(true);
    expect(im.handlePointer('move', 1, 'mouse', 12, 10)).toBe(false);
    expect(im.handlePointer('up', 1, 'mouse', 12, 10)).toBe(false);
  });
});

describe('InputManager UI keys', () => {
  it('pause is edge-triggered and consumed once', () => {
    const im = make();
    expect(im.handleKey('Escape', true, false)).toBe(true);
    im.handleKey('Escape', true, true);
    expect(im.consumePause()).toBe(true);
    expect(im.consumePause()).toBe(false);
  });

  it('drops a pause no game tick consumed', () => {
    const im = make();
    im.handleKey('KeyP', true, false);
    im.endTick();
    expect(im.consumePause()).toBe(false);
    im.handleKey('Escape', true, false);
    im.clear();
    expect(im.consumePause()).toBe(false);
  });

  it('reports confirm and arrow navigation', () => {
    const im = make();
    const seen: string[] = [];
    im.onUi = (e: UiEvent) => seen.push(e.kind === 'nav' ? `nav${e.dx},${e.dy}` : e.kind);
    im.handleKey('Enter', true, false);
    im.handleKey('Space', true, true);
    im.handleKey('ArrowUp', true, false);
    im.handleKey('ArrowUp', true, true);
    im.handleKey('KeyW', true, false);
    im.handleKey('Escape', true, false);
    expect(seen).toEqual(['confirm', 'nav0,-1', 'nav0,-1', 'pause']);
  });

  it('ignores unrelated keys so the page keeps them', () => {
    const im = make();
    expect(im.handleKey('KeyQ', true, false)).toBe(false);
  });
});

describe('cssLengthToLogical', () => {
  it('converts via dpr and the buffer scale', () => {
    // 390 CSS px wide phone at dpr 3, buffer drawn 1170 device px wide.
    expect(cssLengthToLogical({ dpr: 3, logicalW: 240, destW: 1170 }, 40)).toBeCloseTo(24.6, 1);
  });
});
