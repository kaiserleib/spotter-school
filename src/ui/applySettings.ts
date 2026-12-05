import { setVolume } from '../audio';
import { setHapticsEnabled } from '../gfx/fx';
import type { Settings } from '../meta';

/** Pushes saved settings into the mixer and fx; main.ts calls it on every save change. */
export function applySettings(s: Readonly<Settings>): void {
  setVolume('music', s.musicVolume);
  setVolume('sfx', s.sfxVolume);
  setHapticsEnabled(s.haptics);
}
