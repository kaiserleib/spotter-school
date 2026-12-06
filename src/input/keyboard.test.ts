import { describe, expect, it } from 'vitest';
import { arrowNav, keyAction } from './keyboard';

describe('key classification', () => {
  it('classifies actions', () => {
    expect(keyAction('ArrowLeft')).toBe('move');
    expect(keyAction('Escape')).toBe('pause');
    expect(keyAction('KeyP')).toBe('pause');
    expect(keyAction('Enter')).toBe('confirm');
    expect(keyAction('Space')).toBe('confirm');
    expect(keyAction('KeyQ')).toBeNull();
  });

  it('leaves the letters to the pad', () => {
    for (const code of ['KeyL', 'KeyR', 'KeyB', 'KeyZ', 'KeyW', 'KeyA', 'KeyS', 'KeyD']) {
      expect(keyAction(code), code).toBeNull();
    }
  });

  it('only arrows navigate menus', () => {
    const out = { x: 0, y: 0 };
    expect(arrowNav('ArrowDown', out)).toBe(true);
    expect(out).toEqual({ x: 0, y: 1 });
    expect(arrowNav('KeyS', out)).toBe(false);
  });
});
