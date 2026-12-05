import { flags } from '../debug/flags';
import { DUSK, GOLD as GOLD_RAMP } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import { drawBar } from '../gfx/ui';
import { dayNumber, getSave, type SaveData } from '../meta';
import {
  BANDS_GOLD,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  GOLD,
  MenuScene,
  sfx,
  TEXT,
  type MenuItem,
} from '../ui';
import { statsModel, type StatRow, type StatsModel } from './cardStats';
import { flow } from './flow';

const PANEL_X = 8;
const PAD_X = 8;
const ROW = 10;
const PANEL_PAD = 9;
const RANK_H = 40;
const BAR_X = 112;
const BAR_W = 76;
const BTN_W = 132;
const BTN_H = 24;
const TOP = 30;

function rowsHeight(n: number): number {
  return n * ROW + PANEL_PAD;
}

// Reused for every label: draw() runs each frame.
const textOpts: TextOpts = {};

function label(
  r: Renderer,
  str: string,
  x: number,
  y: number,
  color: string,
  align: TextOpts['align'] = 'left',
  font: TextOpts['font'] = 'ui',
): void {
  textOpts.color = color;
  textOpts.align = align;
  textOpts.font = font;
  textOpts.shadow = true;
  r.text(str, x, y, textOpts);
}

/** The numbers: rank, streak, cold bore, totals, hit rate by kind of item, the Match. */
export class StatsScene extends MenuScene {
  private readonly model: StatsModel;
  private readonly numbersH: number;
  private readonly kindsH: number;
  private readonly matchH: number;
  private rankY = 0;
  private numbersY = 0;
  private kindsY = 0;
  private matchY = 0;

  /** `save` and `today` are for the gallery; the game reads the live save and clock. */
  constructor(save: Readonly<SaveData> = getSave(), today: number = dayNumber() + flags.day) {
    super();
    this.model = statsModel(save, today);
    this.numbersH = rowsHeight(this.model.numbers.length);
    this.kindsH = rowsHeight(this.model.kinds.length + 1);
    this.matchH = rowsHeight(this.model.match.length + 1);
  }

  protected layout(w: number, h: number): void {
    const backY = h - 8 - BTN_H;
    const panels = RANK_H + this.numbersH + this.kindsH + this.matchH;
    // Extra height on a tall buffer only widens the gaps between the panels.
    const gap = Math.max(2, Math.min(12, Math.floor((backY - 4 - TOP - panels) / 4)));
    this.rankY = TOP + gap;
    this.numbersY = this.rankY + RANK_H + gap;
    this.kindsY = this.numbersY + this.numbersH + gap;
    this.matchY = this.kindsY + this.kindsH + gap;
    this.menu.setItems([this.button('back', (w - BTN_W) / 2, backY, BTN_W, BTN_H)]);
  }

  protected activate(_it: MenuItem): void {
    sfx('ui_back');
    this.later(() => flow.title());
  }

  protected override back(): void {
    this.later(() => flow.title());
  }

  protected draw(r: Renderer): void {
    const m = this.model;
    const w = r.width - PANEL_X * 2;
    const left = PANEL_X + PAD_X;
    const right = r.width - PANEL_X - PAD_X;
    drawBigText(r, 'STATS', r.width / 2, 10, 2, BANDS_GOLD);

    let y = this.rankY;
    drawPanel(r, PANEL_X, y, w, RANK_H);
    label(r, m.rank.name, left, y + 6, GOLD);
    label(r, m.xpText, right, y + 6, TEXT, 'right');
    drawBar(r, left, y + 18, right - left, 6, m.rank.frac, 1);
    label(r, m.rankNote, right, y + 28, DIM, 'right', 'small');

    y = this.numbersY;
    drawPanel(r, PANEL_X, y, w, this.numbersH);
    this.drawRows(r, m.numbers, left, right, y + 5);

    y = this.kindsY;
    drawPanel(r, PANEL_X, y, w, this.kindsH);
    label(r, 'HIT RATE BY KIND', left, y + 5, GOLD);
    for (let i = 0; i < m.kinds.length; i++) {
      const k = m.kinds[i]!;
      const ry = y + 5 + (i + 1) * ROW;
      label(r, k.label, left, ry, DIM);
      r.rect(BAR_X, ry + 1, BAR_W, 5, DUSK.outline);
      // Anything above zero shows at least a sliver.
      const fill = k.rate !== null && k.rate > 0 ? Math.max(1, Math.round(BAR_W * k.rate)) : 0;
      if (fill > 0) r.rect(BAR_X, ry + 1, fill, 5, GOLD_RAMP.base);
      label(r, k.text, right, ry, TEXT, 'right');
    }

    y = this.matchY;
    drawPanel(r, PANEL_X, y, w, this.matchH);
    label(r, 'THE MATCH', left, y + 5, GOLD);
    this.drawRows(r, m.match, left, right, y + 5 + ROW);

    const back = this.menu.items[0];
    if (back) {
      drawButton(r, back, 'BACK', {
        focused: this.focused(back.id),
        pressed: this.pressed(back.id),
        t: this.t,
      });
    }
  }

  private drawRows(
    r: Renderer,
    rows: readonly StatRow[],
    left: number,
    right: number,
    y: number,
  ): void {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      label(r, row[0], left, y + i * ROW, DIM);
      label(r, row[1], right, y + i * ROW, TEXT, 'right');
    }
  }
}
