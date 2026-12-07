import { playSong } from '../audio';
import { HUNT, HUNT_UNIT } from '../content/course';
import { animalExtent } from '../game/scopeview';
import { drawAnimal, type AnimalLook } from '../gfx/animals';
import { hiBegin, hiEnd, hiScale, punchRect } from '../gfx/hires';
import { DUSK, INK, SAND, SKY } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import { drawCursor } from '../gfx/ui';
import { getSave, type SaveData } from '../meta';
import { drawButton, drawPanel, GOLD, MenuScene, sfx, TEXT, type MenuItem } from '../ui';
import { CARD_H, CARD_W, CARD_X } from './courseModel';
import { flow } from './flow';
import {
  HUNT_NOTE,
  huntAnimals,
  huntFocus,
  huntPatch,
  huntStrings,
  type HuntAnimal,
  type HuntString,
} from './huntModel';

export interface HuntData {
  /** Draw this save instead of the player's (the gallery). */
  save?: SaveData;
}

const CARD_Y = 6;
/** The note sits between the card and the window, on the backdrop's night sky. */
const NOTE_Y = CARD_Y + CARD_H + 5;
const WINDOW_Y = NOTE_Y + 11;
const FOOTER_H = 38;
const BTN_W = 62;
const BTN_H = 20;
const SHAKE_TIME = 0.3;
/** Two rows of two animals; each cell keeps this much at its foot for the two lines of words. */
const COLS = 2;
const CAPTION_H = 21;
/** Room left over an animal's back for antlers and horns, which are not in its outline, chest units. */
const HEADROOM = 0.9;
/** The sand under the hooves, and the margin round an animal, px. */
const FLOOR = 5;
const MARGIN = 6;

const NAME: TextOpts = { align: 'center', color: INK, shadow: false };
const CHEST: TextOpts = { align: 'center', color: INK, shadow: false, font: 'small' };
const look: AnimalLook = { chestPx: 1, facing: 1, u: 1, vitals: 'none' };

/**
 * The Hunt: its three strings with their state, its patch, and the four animals with the
 * chest sizes they are ranged by. BACK returns to the title.
 */
export class HuntScene extends MenuScene {
  private preview: HuntData = {};
  private strings: HuntString[] = [];
  private animals: HuntAnimal[] = [];
  private patch = false;
  private items: MenuItem[] = [];
  private backItem: MenuItem = { id: 'back', x: 0, y: 0, w: 0, h: 0 };
  private windowH = 0;
  private placed = false;
  private leaving = false;
  private shakeT = 0;

  override enter(data?: unknown): void {
    this.preview = (data as HuntData | undefined) ?? {};
    if (!this.preview.save) playSong('theme');
  }

  private save(): Readonly<SaveData> {
    return this.preview.save ?? getSave();
  }

  protected layout(w: number, h: number): void {
    const save = this.save();
    this.strings = huntStrings(save);
    this.animals = huntAnimals(save);
    this.patch = huntPatch(save);
    this.windowH = h - WINDOW_Y - FOOTER_H;
    this.items = this.strings.map((s, i) =>
      this.button(s.id, CARD_X + 11 + i * (BTN_W + 10), CARD_Y + 27, BTN_W, BTN_H),
    );
    this.backItem = this.button('back', (w - 104) / 2, h - FOOTER_H + 9, 104, 22);
    const first = !this.placed;
    this.placed = true;
    this.menu.setItems([...this.items, this.backItem], first ? huntFocus(save) : undefined);
  }

  protected override tick(dt: number): void {
    this.shakeT = Math.max(0, this.shakeT - dt);
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    if (it.id === 'back') {
      this.back();
      return;
    }
    const s = this.strings.find((x) => x.id === it.id);
    if (!s) return;
    if (s.state === 'locked') {
      sfx('ui_back');
      this.shakeT = SHAKE_TIME;
      return;
    }
    sfx('ui_select');
    this.leaving = true;
    this.later(() => flow.launch({ lessonId: s.id }));
  }

  protected override back(): void {
    if (this.leaving) return;
    this.leaving = true;
    sfx('ui_back');
    this.later(() => flow.title());
  }

  private drawCard(r: Renderer): void {
    const dx = this.shakeT > 0 ? Math.round(Math.sin(this.shakeT * 70) * 2) : 0;
    const x = CARD_X + dx;
    drawPanel(r, x, CARD_Y, CARD_W, CARD_H);
    r.sprite(`patch_u${HUNT_UNIT}`, x + 15, CARD_Y + 14, { frame: this.patch ? 0 : 1 });
    r.text('RANGE IT. HOLD OVER. SEND IT.', x + 28, CARD_Y + 5, { font: 'small', color: GOLD });
    r.text(HUNT.title, x + 28, CARD_Y + 13, { color: TEXT });
    this.strings.forEach((s, i) => {
      const it = this.items[i];
      if (!it) return;
      const o = { focused: this.focused(s.id), pressed: this.pressed(s.id), t: this.t };
      const box = dx === 0 ? it : { ...it, x: it.x + dx };
      const mid = box.y + Math.floor(box.h / 2);
      if (s.state === 'locked') {
        drawButton(r, box, s.label, { ...o, locked: true, align: 'left' });
        // A locked button draws no cursor of its own, and focus still has to show.
        if (o.focused) drawCursor(r, box.x, mid, this.t);
      } else if (s.state === 'done') {
        drawButton(r, box, s.label, { ...o, align: 'left' });
        r.sprite('icon_tick', box.x + box.w - 12, mid + (o.pressed ? 1 : 0));
      } else {
        drawButton(r, box, s.label, { ...o, tone: 'gold' });
      }
    });
  }

  /** The four animals to one scale, standing on the sand, at the device's full resolution. */
  private drawAnimals(r: Renderer, x: number, y: number, w: number, h: number): void {
    const rows = Math.ceil(this.animals.length / COLS);
    const cw = w / COLS;
    const ch = h / rows;
    const ctx = hiBegin(r);
    if (!ctx) {
      r.rect(x, y, w, h, SAND.base);
      return;
    }
    // One scale for all four, so an elk stands bigger than a pronghorn: the largest that
    // lets every one of them fit its cell.
    let perInch = Infinity;
    for (const a of this.animals) {
      const e = animalExtent(a.id);
      const wide = e.maxX - e.minX;
      const tall = e.maxY + HEADROOM - e.groundY;
      const fit = Math.min((cw - 2 * MARGIN) / wide, (ch - CAPTION_H - FLOOR - MARGIN) / tall);
      perInch = Math.min(perInch, fit / a.size);
    }
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    look.u = 1 / hiScale(r);
    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i] as HuntAnimal;
      const e = animalExtent(a.id);
      const cx = x + (i % COLS) * cw;
      const cy = y + Math.floor(i / COLS) * ch;
      const ground = cy + ch - CAPTION_H - FLOOR;
      ctx.fillStyle = SKY.light;
      ctx.fillRect(cx, cy, cw, ch);
      ctx.fillStyle = SKY.hot;
      ctx.fillRect(cx, ground - ch * 0.3, cw, ch * 0.3);
      ctx.fillStyle = SAND.base;
      ctx.fillRect(cx, ground - 2, cw, ch);
      ctx.fillStyle = SAND.dark;
      ctx.fillRect(cx, ground - 2, cw, look.u);
      look.chestPx = perInch * a.size;
      // Alternate rows face each other across the page.
      look.facing = i % COLS === 0 ? 1 : -1;
      // Centred on its outline, hooves on the ground line.
      const mid = ((e.minX + e.maxX) / 2) * look.facing * look.chestPx;
      drawAnimal(ctx, a.id, cx + cw / 2 - mid, ground + e.groundY * look.chestPx, look);
    }
    hiEnd(r);
    punchRect(r, x, y, w, h);
  }

  protected draw(r: Renderer): void {
    const w = r.width;
    this.drawCard(r);
    const x = CARD_X;
    const y = WINDOW_Y;
    const h = this.windowH;
    this.drawAnimals(r, x, y, CARD_W, h);
    // Pixel art over the window: its frame, and each animal's name and chest.
    r.rect(x - 1, y - 1, CARD_W + 2, 1, DUSK.outline);
    r.rect(x - 1, y + h, CARD_W + 2, 1, DUSK.outline);
    r.rect(x - 1, y, 1, h, DUSK.outline);
    r.rect(x + CARD_W, y, 1, h, DUSK.outline);
    const rows = Math.ceil(this.animals.length / COLS);
    const cw = CARD_W / COLS;
    const ch = h / rows;
    this.animals.forEach((a, i) => {
      const cx = Math.round(x + (i % COLS) * cw + cw / 2);
      const foot = Math.round(y + (Math.floor(i / COLS) + 1) * ch);
      r.text(a.name, cx, foot - CAPTION_H + 2, NAME);
      r.text(a.chest, cx, foot - CAPTION_H + 12, CHEST);
    });
    r.text(HUNT_NOTE, w / 2, NOTE_Y, { align: 'center', font: 'small', color: TEXT });
    drawButton(r, this.backItem, 'BACK', {
      focused: this.focused('back'),
      pressed: this.pressed('back'),
      t: this.t,
    });
  }
}
