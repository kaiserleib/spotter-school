import { resumeAudio, suspendAudio } from '../audio';
import type { Renderer } from '../gfx/renderer';
import {
  BANDS_PAPER,
  dim,
  drawBigText,
  drawButton,
  drawPanel,
  MenuScene,
  sfx,
  type MenuItem,
} from '../ui';
import { flow } from './flow';
import type { GameScene } from './GameScene';

const LABELS: Readonly<Record<string, string>> = {
  resume: 'RESUME',
  restart: 'RESTART',
  settings: 'SETTINGS',
  end: 'END MATCH',
  quit: 'QUIT',
};
const ROW = 28;

/** The pause menu's items, top to bottom; `endless` is the Match, which adds END MATCH. */
export function pauseItems(endless: boolean): string[] {
  return Object.keys(LABELS).filter((id) => endless || id !== 'end');
}

export interface PauseData {
  /** Draw the Match's menu with no string under it (the gallery). */
  endless?: boolean;
}

/**
 * Over a frozen GameScene: resume, restart the string, settings, or quit to the course.
 * The Match has no end of its own, so there END MATCH finishes it and the results follow.
 */
export class PauseOverlay extends MenuScene {
  private game: GameScene | null = null;
  private endless = false;
  private boxY = 0;
  private boxH = 0;
  private closing = false;
  private held = false;

  constructor() {
    super();
    this.backdrop = false;
  }

  override enter(data?: unknown): void {
    const d = data as GameScene | PauseData | undefined;
    if (d && 'quit' in d) {
      this.game = d;
      this.endless = d.endless;
      // Holds the song in place and mutes it; menu sounds keep playing.
      suspendAudio();
      this.held = true;
    } else {
      this.endless = d?.endless ?? false;
    }
  }

  override exit(): void {
    if (this.held) resumeAudio();
  }

  protected layout(w: number, h: number): void {
    const ids = pauseItems(this.endless);
    this.boxH = 34 + ids.length * ROW + 8;
    this.boxY = Math.floor((h - this.boxH) / 2);
    this.menu.setItems(
      ids.map((id, i) => this.button(id, 52, this.boxY + 34 + i * ROW, w - 104, 22)),
    );
  }

  protected activate(it: MenuItem): void {
    if (this.closing) return;
    if (it.id === 'resume') {
      this.back();
      return;
    }
    sfx('ui_select');
    const game = this.game;
    if (it.id === 'settings') {
      // No RESET PROGRESS from inside a string: its memory would be written straight back.
      this.later(() => flow.settings({ inRun: game !== null }));
      return;
    }
    this.closing = true;
    if (!game) this.later(() => flow.course());
    else if (it.id === 'restart') this.later(() => game.restart());
    else if (it.id === 'end') {
      this.later(() => {
        // Nothing shot: there is no match to end, so it leaves like any other string.
        if (game.endMatch()) flow.closeOverlay();
        else game.quit();
      });
    } else this.later(() => game.quit());
  }

  protected override back(): void {
    if (this.closing) return;
    this.closing = true;
    sfx('ui_back');
    this.later(() => flow.closeOverlay());
  }

  protected draw(r: Renderer): void {
    dim(r, 0.55);
    const w = r.width;
    drawPanel(r, 38, this.boxY, w - 76, this.boxH);
    drawBigText(r, 'PAUSED', w / 2, this.boxY + 11, 2, BANDS_PAPER);
    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
  }
}
