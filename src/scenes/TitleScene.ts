import { playSong } from '../audio';
import { VOID } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { getSave } from '../meta';
import {
  DIM,
  drawButton,
  drawLogo,
  formatScore,
  GAME_VERSION,
  GOLD,
  MenuScene,
  sfx,
  type MenuItem,
} from '../ui';
import { flow } from './flow';

const LABELS: Readonly<Record<string, string>> = {
  play: 'PLAY',
  settings: 'SETTINGS',
};

export class TitleScene extends MenuScene {
  private logoY = 0;
  private leaving = false;

  override enter(): void {
    // Before the first gesture this is remembered and starts on unlock.
    playSong('theme');
  }

  protected layout(w: number, h: number): void {
    this.logoY = Math.round(h * 0.16);
    const y0 = Math.round(h * 0.56);
    const bw = 132;
    this.menu.setItems(
      Object.keys(LABELS).map((id, i) => this.button(id, (w - bw) / 2, y0 + i * 32, bw, 24)),
    );
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    sfx('ui_confirm');
    if (it.id === 'settings') {
      this.later(() => flow.settings());
      return;
    }
    this.leaving = true;
    this.later(() => flow.launch());
  }

  protected draw(r: Renderer): void {
    // The logo drops in over the first half second.
    const drop = Math.max(0, 1 - this.t / 0.5);
    drawLogo(r, r.width / 2, this.logoY - Math.round(drop * drop * 70));
    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
    const best = getSave().progress.highScore;
    const last = this.menu.items[this.menu.items.length - 1];
    if (best > 0 && last) {
      const y = last.y + last.h + 16;
      r.text('BEST', r.width / 2 - 4, y, { align: 'right', color: DIM });
      r.text(formatScore(best), r.width / 2 + 4, y, { color: GOLD });
    }
    r.text(`v${GAME_VERSION}`, 4, r.height - 9, { font: 'small', color: VOID.haze });
  }
}
