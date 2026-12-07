import { playSfx } from '../audio';
import { unitOf } from '../content/course';
import { wrapLine } from '../content/mirage';
import { drawPatchDrop, PATCH_TIME } from '../game/juice';
import { drawBubble, lineLength, typedChars } from '../game/mirage';
import { measure } from '../gfx/font';
import { ALERT, GOLD as GOLD_RAMP, RUST } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { drawBar } from '../gfx/ui';
import {
  BANDS_GOLD,
  BANDS_PAPER,
  countUp,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  GOLD,
  MenuScene,
  missesThatFit,
  rampBands,
  resultsModel,
  sfx,
  TEXT,
  type MenuItem,
  type MissRow,
  type ResultsModel,
} from '../ui';
import { flow, type ResultsData } from './flow';

const LABELS: Readonly<Record<string, string>> = { continue: 'CONTINUE', retry: 'RETRY' };
const BANDS_ALERT = rampBands(ALERT);
const COUNT_TIME = 0.8;
/** Each bonus lands this long after the one before, once the XP has counted up. */
const BONUS_STEP = 0.2;
/** The patch starts to fall once the numbers are in. */
const PATCH_AT = 1.2;
const BOX_X = 10;
const PAD = 10;
const ROW = 11;
const MISS_ROW = 17;
const HEAD_H = 28;
const RANK_H = 22;
const PATCH_H = 26;
const MIRAGE_H = 42;
const BUTTONS_H = 36;
/** Narrower than at the line: Mirage sits inside the panel here. */
const MIRAGE_WRAP = 25;
const BLINK_EVERY = 3.1;

/**
 * The string is over and already saved: how it went, what it earned, what was missed,
 * and Mirage's last word. CONTINUE goes back to the course; RETRY shoots the string again.
 */
export class ResultsOverlay extends MenuScene {
  private data: ResultsData | null = null;
  private model: ResultsModel | null = null;
  private mirageRows: string[] = [];
  private mirageChars = 0;
  private misses = 0;
  private boxY = 0;
  private boxH = 0;
  private closing = false;
  private stamped = false;

  constructor() {
    super();
    this.backdrop = false;
  }

  override enter(data?: unknown): void {
    this.data = (data as ResultsData | undefined) ?? null;
    this.model = this.data ? resultsModel(this.data, (n) => Math.floor(Math.random() * n)) : null;
    this.mirageRows = this.model?.mirage ? wrapLine(this.model.mirage, MIRAGE_WRAP) : [];
    this.mirageChars = lineLength(this.mirageRows);
  }

  /** Height of everything except the list of misses. */
  private fixedHeight(m: ResultsModel): number {
    let h = HEAD_H + ROW * 2;
    h += Math.ceil(m.bonuses.length / 2) * ROW;
    if (m.promoted) h += ROW;
    h += RANK_H + ROW + 2;
    if (m.patch > 0) h += PATCH_H;
    h += m.unlocked.length * ROW;
    if (this.mirageRows.length > 0) h += MIRAGE_H + 4;
    return h + BUTTONS_H;
  }

  protected layout(w: number, h: number): void {
    const m = this.model;
    if (!m) return;
    const fixed = this.fixedHeight(m);
    // The list of misses is the first thing to go when the screen is short.
    const listHead = ROW + 3;
    this.misses = missesThatFit(m.misses.length, fixed + listHead, MISS_ROW, h - 4);
    this.boxH = fixed + (this.misses > 0 ? listHead + this.misses * MISS_ROW : 0);
    this.boxY = Math.max(2, Math.floor((h - this.boxH) / 2));
    const by = this.boxY + this.boxH - BUTTONS_H + 6;
    this.menu.setItems([
      this.button('continue', BOX_X + 16, by, 96, 22),
      this.button('retry', BOX_X + 122, by, 82, 22),
    ]);
  }

  protected override tick(): void {
    const m = this.model;
    if (!m || m.patch === 0 || this.stamped || this.t < PATCH_AT + PATCH_TIME) return;
    this.stamped = true;
    playSfx('patch');
  }

  protected activate(it: MenuItem): void {
    const d = this.data;
    if (!d || this.closing) return;
    this.closing = true;
    sfx('ui_select');
    if (it.id === 'retry') this.later(() => flow.launch(d.launch));
    else this.later(() => flow.home(d.summary.lessonId));
  }

  protected override back(): void {
    const it = this.menu.items.find((i) => i.id === 'continue');
    if (it) this.activate(it);
  }

  private drawMiss(r: Renderer, m: MissRow, left: number, right: number, y: number): void {
    const ty = y + 4;
    if (m.icon) r.sprite(m.icon, left + 8, y + 8);
    else r.sprite('icon_cross', left + 8, y + 8);
    r.text(m.label, left + 20, ty, { color: TEXT });
    if (m.said === '' && m.truth === '') {
      r.text('OUT OF TIME', right, ty, { align: 'right', color: DIM });
      return;
    }
    // "said > was". The small font when the three don't fit on one line.
    const room = right - (left + 20 + measure(m.label) + 8);
    const font = measure(m.said) + measure(m.truth) + 14 <= room ? 'ui' : 'small';
    const fy = font === 'ui' ? ty : ty + 2;
    const tw = measure(m.truth, font);
    r.text(m.truth, right, fy, { align: 'right', color: GOLD, font });
    r.text('>', right - tw - 4, fy, { align: 'right', color: DIM, font });
    r.text(m.said, right - tw - 4 - measure('>', font) - 4, fy, {
      align: 'right',
      color: RUST.hot,
      font,
    });
  }

  protected draw(r: Renderer): void {
    const m = this.model;
    if (!m) return;
    // Fades in, so the last moment of the string isn't cut off.
    dim(r, Math.min(0.65, this.t * 2));
    const w = r.width;
    const bw = w - BOX_X * 2;
    const left = BOX_X + PAD;
    const right = BOX_X + bw - PAD;
    const ceased = m.outcome === 'ceased';
    const passed = m.outcome === 'passed';
    drawPanel(r, BOX_X, this.boxY, bw, this.boxH, ceased ? ALERT : undefined);
    drawBigText(
      r,
      m.title,
      w / 2,
      this.boxY + 9,
      2,
      ceased ? BANDS_ALERT : passed ? BANDS_GOLD : BANDS_PAPER,
    );
    let y = this.boxY + HEAD_H + 2;
    const row = (label: string, value: string, color: string = TEXT): void => {
      r.text(label, left, y, { color: DIM });
      r.text(value, right, y, { align: 'right', color });
      y += ROW;
    };
    row('HITS', m.hits);
    row('XP', `+${countUp(m.xp, this.t, COUNT_TIME)}`, GOLD);
    for (let i = 0; i < m.bonuses.length; i++) {
      if (this.t >= COUNT_TIME + i * BONUS_STEP) {
        const x = i % 2 === 0 ? left + 6 : w / 2 + 4;
        r.text(m.bonuses[i] as string, x, y + Math.floor(i / 2) * ROW, { color: GOLD });
      }
    }
    y += Math.ceil(m.bonuses.length / 2) * ROW;
    if (m.promoted) {
      r.text(m.promoted, w / 2, y, { align: 'center', color: TEXT });
      y += ROW;
    }

    // The rank, and how far it is to the next. A new rank blinks: nothing here is rarer.
    const blink = m.rankUp && Math.floor(this.t * 3) % 2 === 0;
    r.text(m.rankUp ? `RANK UP: ${m.rank}` : m.rank, left, y, { color: blink ? GOLD : TEXT });
    r.text(m.rankXp, right, y + 2, { align: 'right', color: DIM, font: 'small' });
    if (m.rankSpan > 0) drawBar(r, left, y + 11, right - left, 6, m.rankInto, m.rankSpan);
    else drawBar(r, left, y + 11, right - left, 6, 1, 1);
    y += RANK_H;

    y += 2;
    const lit = m.streak > 0;
    r.sprite('icon_flame', left + 4, y + 3, {
      frame: lit ? Math.floor(this.t * 6) % 2 : 0,
      alpha: lit ? 1 : 0.35,
    });
    r.text(`${m.streak} DAY STREAK`, left + 13, y, { color: lit ? TEXT : DIM });
    if (m.streakGrew) r.text('+1', right, y, { align: 'right', color: GOLD });
    y += ROW;

    let patchY = 0;
    if (m.patch > 0) {
      patchY = y + 12;
      r.text('PATCH EARNED', left + 30, y + 3, { color: GOLD });
      r.text(unitOf(m.patch)?.title ?? '', left + 30, y + 13, { color: DIM, font: 'small' });
      y += PATCH_H;
    }
    for (const name of m.unlocked) row('UNLOCKED', name, GOLD);

    if (this.misses > 0) {
      y += 3;
      r.rect(left, y - 2, right - left, 1, GOLD_RAMP.dark);
      r.text('MISSED', left, y + 1, { color: DIM });
      const more = m.misses.length - this.misses;
      if (more > 0) r.text(`+${more} MORE`, right, y + 1, { align: 'right', color: DIM });
      y += ROW;
      for (let i = 0; i < this.misses; i++) {
        this.drawMiss(r, m.misses[i] as MissRow, left, right, y);
        y += MISS_ROW;
      }
    }

    if (this.mirageRows.length > 0) {
      y += 4;
      const frame = this.t % BLINK_EVERY > BLINK_EVERY - 0.12 ? 1 : 0;
      r.sprite('mirage_idle', BOX_X + 24, y + MIRAGE_H - 2, { frame });
      r.rect(BOX_X + 4, y + MIRAGE_H - 2, bw - 8, 1, GOLD_RAMP.dark);
      const typed = typedChars(this.mirageChars, this.t - COUNT_TIME);
      if (typed > 0) {
        drawBubble(r, this.mirageRows, BOX_X + 50, y + 2, bw - 58, MIRAGE_H - 8, typed, 20);
      }
    }
    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        tone: it.id === 'continue' ? 'gold' : 'rust',
        t: this.t,
      });
    }
    // Last, so it falls in over everything and lands in its slot.
    if (m.patch > 0) drawPatchDrop(r, m.patch, this.t - PATCH_AT, left + 13, patchY, 1);
  }
}
