import { PINK } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import {
  BANDS_PINK,
  countUp,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  formatScore,
  GOLD,
  MenuScene,
  sfx,
  TEXT,
  type MenuItem,
} from '../ui';
import { flow, type ResultsData } from './flow';

const LABELS: Readonly<Record<string, string>> = { retry: 'RETRY', menu: 'MENU' };
const ROW = 26;
const COUNT_TIME = 0.8;

/** The run is over: the score counts up, then retry or go back to the title. */
export class ResultsOverlay extends MenuScene {
  private data: ResultsData | null = null;
  private boxY = 0;
  private boxH = 0;
  private closing = false;

  constructor() {
    super();
    this.backdrop = false;
  }

  override enter(data?: unknown): void {
    this.data = (data as ResultsData | undefined) ?? null;
  }

  protected layout(w: number, h: number): void {
    const ids = Object.keys(LABELS);
    this.boxH = 84 + ids.length * ROW + 8;
    this.boxY = Math.floor((h - this.boxH) / 2);
    this.menu.setItems(
      ids.map((id, i) => this.button(id, 52, this.boxY + 84 + i * ROW, w - 104, 22)),
    );
  }

  protected activate(it: MenuItem): void {
    const d = this.data;
    if (!d || this.closing) return;
    this.closing = true;
    sfx('ui_confirm');
    if (it.id === 'retry') this.later(() => flow.launch(d.launch));
    else this.later(() => flow.title());
  }

  protected override back(): void {
    const it = this.menu.items.find((i) => i.id === 'menu');
    if (it) this.activate(it);
  }

  protected draw(r: Renderer): void {
    const d = this.data;
    if (!d) return;
    // Fades in, so the last moment of the run isn't cut off.
    dim(r, Math.min(0.65, this.t * 2));
    const w = r.width;
    const y = this.boxY;
    const res = d.result;
    drawPanel(r, 30, y, w - 60, this.boxH, PINK);
    drawBigText(r, 'GAME OVER', w / 2, y + 11, 2, BANDS_PINK);
    r.text('SCORE', 48, y + 38, { color: DIM });
    r.text(formatScore(countUp(res.score, this.t, COUNT_TIME)), w - 48, y + 38, {
      align: 'right',
      color: TEXT,
    });
    r.text('BEST', 48, y + 52, { color: DIM });
    r.text(formatScore(res.best), w - 48, y + 52, { align: 'right', color: GOLD });
    if (res.newBest && this.t > COUNT_TIME && Math.floor(this.t * 3) % 2 === 0) {
      r.text('NEW BEST!', w / 2, y + 67, { align: 'center', color: GOLD });
    }
    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
  }
}
