// Scene routing. Scenes call these instead of importing each other, and main.ts hands
// over the SceneManager once at boot.
import type { SceneManager } from '../engine/scene';
import type { RunResult } from '../meta';
import { BootScene } from './BootScene';
import { GameScene, type GameSceneData } from './GameScene';
import { PauseOverlay } from './PauseOverlay';
import { ResultsOverlay } from './ResultsOverlay';
import { SettingsOverlay } from './SettingsOverlay';
import { TitleScene } from './TitleScene';

export interface ResultsData {
  /** What RETRY relaunches. */
  launch: GameSceneData;
  result: RunResult;
}

let sm: SceneManager | null = null;

export function initFlow(scenes: SceneManager): void {
  sm = scenes;
}

function scenes(): SceneManager {
  if (!sm) throw new Error('initFlow() has not been called');
  return sm;
}

export const flow = {
  boot: (): void => scenes().replace(new BootScene()),
  title: (): void => scenes().replace(new TitleScene()),
  /** A fresh run. `data.startT` is the "jump to moment" hook. */
  launch: (data: GameSceneData = {}): void => scenes().replace(new GameScene(), data),
  /** Overlays push over the current scene, which keeps rendering underneath, frozen. */
  pause: (game: GameScene): void => scenes().push(new PauseOverlay(), game),
  settings: (): void => scenes().push(new SettingsOverlay()),
  results: (data: ResultsData): void => scenes().push(new ResultsOverlay(), data),
  closeOverlay: (): void => scenes().pop(),
};
