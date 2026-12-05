// STUB (T15 fills this): the pad. Draws the number keys, the option keys and the entry
// line, and says which `Cmd` a tap or a key means. Presentation only: GameScene writes
// the command into `world.input`.
import { SCOPE_VIEW } from '../../content/grading';
import type { Cmd } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

/** The command a press at playfield (x, y) means right now, or null. */
export function cmdAt(_w: World, _x: number, y: number): Cmd | null {
  return y > SCOPE_VIEW.cy + SCOPE_VIEW.r ? 'next' : null;
}

/** True when playfield (x, y) is inside the scope: a drag that starts here moves the view. */
export function inScope(x: number, y: number): boolean {
  const dx = x - SCOPE_VIEW.cx;
  const dy = y - SCOPE_VIEW.cy;
  return dx * dx + dy * dy <= SCOPE_VIEW.r * SCOPE_VIEW.r;
}

const KEYS: Readonly<Record<string, Cmd>> = {
  Period: 'dot',
  NumpadDecimal: 'dot',
  Backspace: 'back',
  KeyL: 'left',
  KeyR: 'right',
  Enter: 'enter',
  NumpadEnter: 'enter',
  Space: 'next',
  KeyB: 'card',
  KeyZ: 'zoom',
};

/** The command a `KeyboardEvent.code` means, or null. Digits and numpad digits are `d0`..`d9`. */
export function cmdForKey(code: string): Cmd | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (digit) return `d${digit[1]}` as Cmd;
  return KEYS[code] ?? null;
}

export const padModule: GameModule = { name: 'pad' };
