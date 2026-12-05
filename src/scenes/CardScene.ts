import { playSfx } from '../audio';
import { createSolver, type Solver } from '../ballistics';
import { DEFAULT_RIFLE } from '../content/loads';
import { flags } from '../debug/flags';
import type { ScenePointer } from '../engine/scene';
import {
  CARD_HEADER_H,
  CARD_ROW_H,
  CARD_TABLE_W,
  cardRows,
  cardTableHeight,
  drawCardTable,
  type CardRow,
  type CardTableOpts,
} from '../gfx/dopecard';
import { measure } from '../gfx/font';
import { DUSK, GOLD as GOLD_RAMP, STRENGTH_TINTS } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import { getSave, type SaveData } from '../meta';
import { platform } from '../platform';
import { dopeCardHtml, printHtml } from '../print';
import type { Rifle } from '../sim/types';
import { DIM, drawButton, drawPanel, GOLD, MenuScene, sfx, TEXT, type MenuItem } from '../ui';
import {
  canPrint,
  CARD_FROM,
  CARD_STEPS,
  CARD_TO,
  cardStrengths,
  changedRows,
  headerParts,
  nextStep,
  printDate,
  printStep,
  tintFor,
  WAVE_STEP,
  waveStrengths,
} from './cardStats';
import { flow } from './flow';

// The strengths this screen last showed, to find the rows that have risen since. Kept
// for the session only, and per profile: another rifle's card is not "the same rows, better".
let seenProfile = -1;
let seenStrengths: number[] | null = null;

const TABLE_X = (240 - CARD_TABLE_W) / 2;
const HEAD_Y = 2;
const HEAD_H = 28;
const TABLE_Y = HEAD_Y + HEAD_H + 2;
const FOOT_H = 25;
const BTN_H = 22;
const BTN_GAP = 4;
const BTN_X = 4;
/** The old tints stay up this long before the wave starts, so the change is seen. */
const WAVE_DELAY = 0.35;
const CAUTION = 'A STARTING POINT. CONFIRM ON A RANGE.';
const LEGEND_FROM = 'NEW';
const LEGEND_TO = 'MASTERED';
const SWATCH_W = 12;
const SWATCH_H = 6;
const DAY_MS = 86_400_000;

const STEP_LABELS: Readonly<Record<number, string>> = Object.fromEntries(
  CARD_STEPS.map((s) => [s, `STEP ${s}`]),
);
const LABELS: Readonly<Record<string, string>> = { print: 'PRINT', rifle: 'RIFLE', back: 'BACK' };

// Reused for every label: draw() runs each frame.
const textOpts: TextOpts = {};

function label(
  r: Renderer,
  str: string,
  x: number,
  y: number,
  color: string,
  align: TextOpts['align'] = 'left',
  font: TextOpts['font'] = 'small',
): void {
  textOpts.color = color;
  textOpts.align = align;
  textOpts.font = font;
  textOpts.shadow = true;
  r.text(str, x, y, textOpts);
}

/** The header's inputs line, laid out once: the small font has no "·" and no "°". */
interface InputsLine {
  texts: string[];
  xs: number[];
  /** x of each separator dot. */
  dots: number[];
  /** x of each degree mark. */
  degrees: number[];
  w: number;
}

function layoutInputs(parts: readonly string[]): InputsLine {
  const line: InputsLine = { texts: [], xs: [], dots: [], degrees: [], w: 0 };
  let x = 0;
  parts.forEach((part, p) => {
    if (p > 0) {
      line.dots.push(x + 3);
      x += 7;
    }
    part.split('°').forEach((run, i) => {
      if (i > 0) {
        line.degrees.push(x + 1);
        x += 4;
      }
      line.texts.push(run);
      line.xs.push(x);
      x += measure(run, 'small');
    });
  });
  line.w = x;
  return line;
}

/**
 * The calculator: the active rifle's whole table, the hundreds tinted by how well each
 * come-up is known, and PRINT.
 */
export class CardScene extends MenuScene {
  private readonly rifle: Rifle;
  private readonly solver: Solver;
  private readonly inputs: InputsLine;
  private readonly canPrint: boolean;
  private step = CARD_STEPS[0] as number;
  private rows: CardRow[];
  /** Index of the first row shown, and how far it can go. */
  private scroll = 0;
  private maxScroll = 0;
  private visible = 0;
  private footY = 0;
  private topRowY = 0;
  private dragId = -1;
  private dragY = 0;
  private dragFrom = 0;

  private readonly now: number[];
  private readonly prev: readonly number[] | null;
  private readonly changed: number[];
  /** The strengths on show: `prev` until the wave reaches a row. */
  private readonly shown: number[];
  private waveDone: boolean;
  private chimed = false;
  private readonly quiet: boolean;
  private readonly tableOpts: CardTableOpts;

  /**
   * `save` and `prev` are for the gallery. The game reads the live save and compares with
   * what this screen showed last time; passing `prev` (the strengths to rise from, or null
   * for none) leaves that memory alone and plays no sound.
   */
  constructor(save: Readonly<SaveData> = getSave(), prev?: readonly number[] | null) {
    super();
    this.rifle = save.profiles[save.active] ?? DEFAULT_RIFLE;
    this.solver = createSolver(this.rifle);
    this.rows = cardRows(this.solver, CARD_FROM, CARD_TO, this.step);
    this.inputs = layoutInputs(headerParts(this.rifle));
    this.canPrint = canPrint(
      typeof window !== 'undefined' && typeof window.print === 'function',
      platform.kind,
    );

    this.now = cardStrengths(save.memory);
    this.quiet = prev !== undefined;
    if (prev !== undefined) {
      this.prev = prev;
    } else {
      this.prev = seenProfile === save.active ? seenStrengths : null;
      seenProfile = save.active;
      seenStrengths = this.now.slice();
    }
    this.changed = changedRows(this.prev, this.now);
    this.shown = waveStrengths([], this.prev, this.now, this.changed, -1);
    this.waveDone = this.changed.length === 0;
    const shown = this.shown;
    this.tableOpts = { tints: (range) => tintFor(shown, range), scroll: 0, rows: 0 };
  }

  protected layout(w: number, h: number): void {
    const y2 = h - 8 - BTN_H;
    const y1 = y2 - BTN_H - BTN_GAP;
    this.topRowY = y1;
    const room = y1 - BTN_GAP - FOOT_H - 2 - TABLE_Y - CARD_HEADER_H;
    this.visible = Math.max(1, Math.min(this.rows.length, Math.floor(room / CARD_ROW_H)));
    this.maxScroll = this.rows.length - this.visible;
    this.scroll = Math.min(this.scroll, this.maxScroll);
    this.footY = TABLE_Y + cardTableHeight(this.visible) + 2;

    const half = (w - BTN_X * 2 - BTN_GAP) / 2;
    const right = BTN_X + half + BTN_GAP;
    const items: MenuItem[] = [];
    if (this.canPrint) {
      items.push(this.button('step', BTN_X, y1, half, BTN_H));
      items.push(this.button('print', right, y1, half, BTN_H));
    } else {
      items.push(this.button('step', BTN_X, y1, w - BTN_X * 2, BTN_H));
    }
    items.push(this.button('rifle', BTN_X, y2, half, BTN_H));
    items.push(this.button('back', right, y2, half, BTN_H));
    this.menu.setItems(items);
  }

  protected override tick(_dt: number): void {
    if (this.waveDone) return;
    const t = this.t - WAVE_DELAY;
    if (t < 0) return;
    if (!this.chimed) {
      this.chimed = true;
      if (!this.quiet) playSfx('promote');
    }
    waveStrengths(this.shown, this.prev, this.now, this.changed, t);
    this.waveDone = t >= this.changed.length * WAVE_STEP;
  }

  protected activate(it: MenuItem): void {
    if (it.id === 'back') {
      sfx('ui_back');
      this.later(() => flow.title());
      return;
    }
    sfx('ui_confirm');
    if (it.id === 'step') {
      this.step = nextStep(this.step);
      this.rows = cardRows(this.solver, CARD_FROM, CARD_TO, this.step);
      this.scroll = 0;
      this.relayout();
    } else if (it.id === 'print') {
      this.print();
    } else if (it.id === 'rifle') {
      this.later(() => flow.rifle());
    }
  }

  protected override back(): void {
    this.later(() => flow.title());
  }

  private print(): void {
    const step = printStep(this.step);
    const rows = step === this.step ? this.rows : cardRows(this.solver, CARD_FROM, CARD_TO, step);
    const today = new Date(Date.now() + flags.day * DAY_MS);
    printHtml(dopeCardHtml(this.rifle, rows, printDate(today)));
  }

  private scrollTo(row: number): boolean {
    const next = Math.max(0, Math.min(this.maxScroll, Math.round(row)));
    if (next === this.scroll) return false;
    this.scroll = next;
    return true;
  }

  // With no wheel and no focusable rows, the keys scroll the table from the button rows'
  // outer edges: up from the top row, down from the bottom one, before focus wraps.
  protected override nav(dx: number, dy: number): void {
    if (dy !== 0 && this.maxScroll > 0) {
      const onTop = (this.menu.focused?.y ?? 0) <= this.topRowY;
      if (dy < 0 === onTop && this.scrollTo(this.scroll + dy)) return;
    }
    super.nav(dx, dy);
  }

  override onPointer(e: ScenePointer): void {
    super.onPointer(e);
    if (e.type === 'down') {
      const inTable =
        this.maxScroll > 0 &&
        e.y >= TABLE_Y &&
        e.y < this.footY &&
        e.x >= TABLE_X &&
        e.x < TABLE_X + CARD_TABLE_W;
      if (inTable) {
        this.dragId = e.id;
        this.dragY = e.y;
        this.dragFrom = this.scroll;
      }
    } else if (e.id === this.dragId) {
      if (e.type === 'move') this.scrollTo(this.dragFrom + (this.dragY - e.y) / CARD_ROW_H);
      else this.dragId = -1;
    }
  }

  protected draw(r: Renderer): void {
    const cx = r.width / 2;
    drawPanel(r, TABLE_X, HEAD_Y, CARD_TABLE_W, HEAD_H);
    label(r, this.rifle.name, cx, HEAD_Y + 5, GOLD, 'center', 'ui');
    this.drawInputs(r, Math.round(cx - this.inputs.w / 2), HEAD_Y + 17);

    this.tableOpts.scroll = this.scroll;
    this.tableOpts.rows = this.visible;
    drawCardTable(r, TABLE_X, TABLE_Y, this.rows, this.tableOpts);
    if (this.maxScroll > 0) this.drawScrollbar(r);

    const fy = this.footY;
    drawPanel(r, TABLE_X, fy, CARD_TABLE_W, FOOT_H);
    label(r, CAUTION, cx, fy + 5, TEXT, 'center');
    this.drawLegend(r, cx, fy + 14);

    for (const it of this.menu.items) {
      const text = it.id === 'step' ? STEP_LABELS[this.step] : LABELS[it.id];
      drawButton(r, it, text ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
  }

  private drawInputs(r: Renderer, x: number, y: number): void {
    const line = this.inputs;
    for (let i = 0; i < line.texts.length; i++) {
      label(r, line.texts[i] as string, x + (line.xs[i] as number), y, TEXT);
    }
    for (let i = 0; i < line.dots.length; i++) {
      r.rect(x + (line.dots[i] as number), y + 2, 1, 1, DIM);
    }
    for (let i = 0; i < line.degrees.length; i++) {
      r.rect(x + (line.degrees[i] as number), y, 2, 2, TEXT);
    }
  }

  private drawScrollbar(r: Renderer): void {
    const x = TABLE_X + CARD_TABLE_W - 2;
    const y = TABLE_Y + CARD_HEADER_H;
    const h = this.visible * CARD_ROW_H;
    const thumb = Math.max(8, Math.round((h * this.visible) / this.rows.length));
    const ty = y + Math.round(((h - thumb) * this.scroll) / this.maxScroll);
    r.rect(x, y, 2, h, DUSK.dark);
    r.rect(x, ty, 2, thumb, GOLD_RAMP.base);
  }

  private drawLegend(r: Renderer, cx: number, y: number): void {
    const n = STRENGTH_TINTS.length;
    const w = n * (SWATCH_W + 1) - 1;
    const x = Math.round(cx - w / 2);
    label(r, LEGEND_FROM, x - 5, y, DIM, 'right');
    for (let s = 0; s < n; s++) {
      r.rect(x + s * (SWATCH_W + 1), y, SWATCH_W, SWATCH_H, STRENGTH_TINTS[s] as string);
    }
    label(r, LEGEND_TO, x + w + 5, y, DIM);
  }
}
