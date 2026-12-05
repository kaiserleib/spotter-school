function has(list: readonly string[], code: string): boolean {
  return list.includes(code);
}

// Arrows only: the letters are the pad's (L, R, B, Z).
export const KEYS_MOVE = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;
export const KEYS_PAUSE = ['Escape', 'KeyP'] as const;
export const KEYS_CONFIRM = ['Enter', 'NumpadEnter', 'Space'] as const;

export type KeyAction = 'move' | 'pause' | 'confirm' | null;

/** Classifies a `KeyboardEvent.code`. Codes, not keys, so it works on any layout. */
export function keyAction(code: string): KeyAction {
  if (has(KEYS_MOVE, code)) return 'move';
  if (has(KEYS_PAUSE, code)) return 'pause';
  if (has(KEYS_CONFIRM, code)) return 'confirm';
  return null;
}

/** -1, 0 or 1 for an arrow key (UI navigation). */
export function arrowNav(code: string, out: { x: number; y: number }): boolean {
  out.x = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0;
  out.y = code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0;
  return out.x !== 0 || out.y !== 0;
}
