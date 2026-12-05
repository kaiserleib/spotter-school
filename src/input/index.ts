import type { Display } from '../engine/display';
import { InputManager } from './input';
import { bindDom, displayMapper } from './pointer';

export { InputManager, type UiEvent } from './input';

/** The app's single input manager. */
export const input = new InputManager();

/** Called once from main.ts. Returns a detach function. */
export function attachInput(display: Display): () => void {
  input.setMapper(displayMapper(display));
  return bindDom(display.canvas, input);
}
