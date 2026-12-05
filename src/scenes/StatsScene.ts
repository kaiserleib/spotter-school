import type { Renderer } from '../gfx/renderer';
import { drawButton, MenuScene, sfx, type MenuItem } from '../ui';
import { flow } from './flow';

/** STUB (T20 fills this): rank, streak, accuracy and the weakest cells. */
export class StatsScene extends MenuScene {
  protected layout(w: number, h: number): void {
    this.menu.setItems([this.button('back', (w - 132) / 2, h - 40, 132, 24)]);
  }

  protected activate(_it: MenuItem): void {
    sfx('ui_back');
    this.later(() => flow.title());
  }

  protected override back(): void {
    this.later(() => flow.title());
  }

  protected draw(r: Renderer): void {
    r.text('STATS', r.width / 2, 40, { align: 'center' });
    for (const it of this.menu.items) {
      drawButton(r, it, 'BACK', {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
  }
}
