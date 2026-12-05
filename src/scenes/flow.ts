// Scene routing. Scenes call these instead of importing each other, and main.ts hands
// over the SceneManager once at boot.
import { flags } from '../debug/flags';
import type { SceneManager } from '../engine/scene';
import { dayNumber } from '../meta';
import type { ResultsInput } from '../ui';
import { BootScene } from './BootScene';
import { CardScene } from './CardScene';
import { CourseScene } from './CourseScene';
import { GameScene, type GameSceneData } from './GameScene';
import { OnboardingScene } from './OnboardingScene';
import { PauseOverlay } from './PauseOverlay';
import { ResultsOverlay } from './ResultsOverlay';
import { SettingsOverlay, type SettingsData } from './SettingsOverlay';
import { RifleScene } from './RifleScene';
import { StatsScene } from './StatsScene';
import { TitleScene } from './TitleScene';

export interface ResultsData extends ResultsInput {
  /** What RETRY relaunches. */
  launch: GameSceneData;
}

let sm: SceneManager | null = null;

export function initFlow(scenes: SceneManager): void {
  sm = scenes;
}

function scenes(): SceneManager {
  if (!sm) throw new Error('initFlow() has not been called');
  return sm;
}

/** The day number every screen and string uses, so `?day=` shifts them all together. */
export function today(): number {
  return dayNumber() + flags.day;
}

export const flow = {
  boot: (): void => scenes().replace(new BootScene()),
  title: (): void => scenes().replace(new TitleScene()),
  /** The course path: where PLAY goes and where a lesson returns to. */
  course: (): void => scenes().replace(new CourseScene()),
  /** The calculator and the whole dope card, tinted by strength. */
  card: (): void => scenes().replace(new CardScene()),
  /** First launch: pick a load and a scope. */
  onboarding: (): void => scenes().replace(new OnboardingScene()),
  /** Rifle profiles, the load, the air and the scope. */
  rifle: (): void => scenes().replace(new RifleScene()),
  stats: (): void => scenes().replace(new StatsScene()),
  /** The scene on top of the stack. */
  top: () => scenes().top,
  /** A fresh lesson. `data.startT` is the "jump to moment" hook. */
  launch: (data: GameSceneData = {}): void => scenes().replace(new GameScene(), data),
  /** Overlays push over the current scene, which keeps rendering underneath, frozen. */
  pause: (game: GameScene): void => scenes().push(new PauseOverlay(), game),
  settings: (data?: SettingsData): void => scenes().push(new SettingsOverlay(), data),
  results: (data: ResultsData): void => scenes().push(new ResultsOverlay(), data),
  closeOverlay: (): void => scenes().pop(),
};
