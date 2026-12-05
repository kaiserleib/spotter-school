import { playSong } from '../audio';
import type { ScenePointer } from '../engine/scene';
import { DUSK, GOLD as GOLD_RAMP } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { drawCursor } from '../gfx/ui';
import { getSave, type SaveData } from '../meta';
import {
  DIM,
  drawButton,
  drawPanel,
  drawValueRow,
  GOLD,
  MenuScene,
  sfx,
  TEXT,
  type MenuItem,
} from '../ui';
import {
  CARD_GAP,
  CARD_W,
  CARD_X,
  courseCards,
  courseFocus,
  courseNav,
  HEADER_ROW,
  scrollToShow,
  type CourseButton,
  type CourseCard,
} from './courseModel';
import { flow, today } from './flow';

export interface CourseData {
  /** Draw this save instead of the player's (the gallery). */
  save?: SaveData;
  today?: number;
}

const HEADER_Y = 5;
const HEADER_H = 22;
const VIEW_TOP = 32;
const FOOTER_H = 38;
/** A press that travels less than this is a tap; further and it scrolls the list. */
const TAP_SLOP = 6;
const SHAKE_TIME = 0.3;
const OFFSCREEN = -1000;

interface Slot {
  item: MenuItem;
  card: CourseCard;
  btn: CourseButton;
  row: number;
  col: number;
}

/**
 * The course path: the active rifle, Cold Bore once it is unlocked, the ten unit cards
 * with their strings and patches, and BACK.
 */
export class CourseScene extends MenuScene {
  private preview: CourseData = {};
  private cards: CourseCard[] = [];
  private slots: Slot[] = [];
  private rifleItem: MenuItem = { id: 'rifle', x: 0, y: 0, w: 0, h: 0 };
  private backItem: MenuItem = { id: 'back', x: 0, y: 0, w: 0, h: 0 };
  private rifleName = '';
  private viewH = 0;
  private maxScroll = 0;
  private scroll = 0;
  /** Where a keyboard move is scrolling to; null when the list is at rest or under a finger. */
  private scrollTarget: number | null = null;
  private placed = false;
  private leaving = false;
  // The press that may turn into a drag.
  private dragId = -1;
  private dragY0 = 0;
  private dragScroll0 = 0;
  private dragging = false;
  private inList = false;
  /** px / s, carried for a moment after a drag lets go. */
  private vel = 0;
  private shakeUnit = -1;
  private shakeT = 0;
  private readonly box: MenuItem = { id: '', x: 0, y: 0, w: 0, h: 0 };

  override enter(data?: unknown): void {
    this.preview = (data as CourseData | undefined) ?? {};
    if (!this.preview.save) playSong('theme');
  }

  private save(): Readonly<SaveData> {
    return this.preview.save ?? getSave();
  }

  protected layout(w: number, h: number): void {
    const save = this.save();
    this.rifleName = save.profiles[save.active]?.name ?? '';
    this.cards = courseCards(save, this.preview.today ?? today());
    this.slots = [];
    this.cards.forEach((card, row) => {
      card.buttons.forEach((btn, col) => {
        const item = this.button(btn.id, 0, 0, btn.w, btn.h);
        this.slots.push({ item, card, btn, row, col });
      });
    });
    const last = this.cards[this.cards.length - 1];
    this.viewH = h - VIEW_TOP - FOOTER_H;
    this.maxScroll = Math.max(0, (last ? last.y + last.h + CARD_GAP : 0) - this.viewH);
    this.rifleItem = this.button('rifle', CARD_X, HEADER_Y, CARD_W, HEADER_H);
    this.backItem = this.button('back', (w - 104) / 2, h - FOOTER_H + 9, 104, 22);
    const first = !this.placed;
    this.menu.setItems(
      [this.rifleItem, ...this.slots.map((s) => s.item), this.backItem],
      first ? courseFocus(save) : undefined,
    );
    if (first) {
      this.placed = true;
      // Open as near the top as still shows the next string: Cold Bore stays in sight.
      const at = this.slots.find((s) => s.item.id === this.menu.focused?.id)?.card;
      if (at) this.scroll = scrollToShow(0, at, this.viewH);
    }
    this.scroll = Math.min(this.maxScroll, Math.max(0, Math.round(this.scroll)));
    this.place();
  }

  /**
   * Puts each string's menu item where its button is on screen. An item is cut to the
   * part of it inside the list's window, so a tap on the header or the footer can't
   * reach a button scrolled under them; one that is wholly outside is moved away.
   */
  private place(): void {
    const top = VIEW_TOP;
    const bottom = VIEW_TOP + this.viewH;
    const s0 = Math.round(this.scroll);
    for (const s of this.slots) {
      const y = top + s.card.y + s.btn.y - s0;
      const y0 = Math.max(top, y);
      const y1 = Math.min(bottom, y + s.btn.h);
      const it = s.item;
      it.w = s.btn.w;
      if (y1 - y0 < 4) {
        it.x = OFFSCREEN;
        it.y = OFFSCREEN;
        it.h = s.btn.h;
      } else {
        it.x = CARD_X + s.btn.x;
        it.y = y0;
        it.h = y1 - y0;
      }
    }
  }

  protected override tick(dt: number): void {
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.dragging) return;
    let next = this.scroll;
    if (this.scrollTarget !== null) {
      next += (this.scrollTarget - next) * Math.min(1, dt * 14);
      if (Math.abs(this.scrollTarget - next) < 0.5) {
        next = this.scrollTarget;
        this.scrollTarget = null;
      }
    } else if (Math.abs(this.vel) > 4) {
      next += this.vel * dt;
      this.vel *= Math.exp(-dt * 5);
    } else {
      this.vel = 0;
      return;
    }
    this.setScroll(next);
  }

  private setScroll(v: number): void {
    const c = Math.min(this.maxScroll, Math.max(0, v));
    if (c !== v) this.vel = 0;
    this.scroll = c;
    this.place();
  }

  override onPointer(e: ScenePointer): void {
    if (e.type === 'down') {
      this.dragId = e.id;
      this.dragY0 = e.y;
      this.dragScroll0 = this.scroll;
      this.dragging = false;
      this.inList = e.y >= VIEW_TOP && e.y < VIEW_TOP + this.viewH;
      this.vel = 0;
      this.scrollTarget = null;
    } else if (e.id === this.dragId) {
      if (e.type === 'move') {
        if (this.inList && !this.dragging && Math.abs(e.y - this.dragY0) >= TAP_SLOP) {
          this.dragging = true;
          // The press is a scroll now: whatever button it started on lets go.
          this.menu.pointer({ ...e, type: 'cancel' });
        }
        if (this.dragging) {
          const before = this.scroll;
          this.setScroll(this.dragScroll0 - (e.y - this.dragY0));
          // Per 60 Hz frame, smoothed: enough for a short coast after the finger lifts.
          this.vel = this.vel * 0.5 + (this.scroll - before) * 60 * 0.5;
          return;
        }
      } else {
        this.dragId = -1;
        if (this.dragging) {
          this.dragging = false;
          return;
        }
      }
    }
    super.onPointer(e);
  }

  // Focus moves by card, not by where the (clipped, scrolled) item rects happen to be.
  protected override nav(dx: number, dy: number): void {
    const id = this.menu.focused?.id;
    const cur = this.slots.find((s) => s.item.id === id);
    const row = cur?.row ?? (id === 'rifle' ? HEADER_ROW : this.cards.length);
    const to = courseNav(this.cards, row, cur?.col ?? 0, dx, dy);
    const slot = this.slots.find((s) => s.row === to.row && s.col === to.col);
    this.menu.focusId(slot?.item.id ?? (to.row === HEADER_ROW ? 'rifle' : 'back'), true);
    if (slot) {
      const target = scrollToShow(this.scrollTarget ?? this.scroll, slot.card, this.viewH);
      this.scrollTarget = Math.min(this.maxScroll, Math.max(0, target));
      this.vel = 0;
    }
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    if (it.id === 'back') {
      this.back();
      return;
    }
    if (it.id === 'rifle') {
      sfx('ui_select');
      this.leaving = true;
      this.later(() => flow.rifle());
      return;
    }
    const slot = this.slots.find((s) => s.item === it);
    if (!slot) return;
    if (slot.btn.state === 'locked') {
      sfx('ui_back');
      this.shakeUnit = slot.card.unit;
      this.shakeT = SHAKE_TIME;
      return;
    }
    sfx('ui_select');
    this.leaving = true;
    this.later(() => flow.launch({ lessonId: it.id }));
  }

  protected override back(): void {
    if (this.leaving) return;
    this.leaving = true;
    sfx('ui_back');
    this.later(() => flow.title());
  }

  private drawCard(r: Renderer, card: CourseCard, y: number): void {
    const shaking = this.shakeT > 0 && this.shakeUnit === card.unit;
    const x = CARD_X + (shaking ? Math.round(Math.sin(this.shakeT * 70) * 2) : 0);
    drawPanel(r, x, y, CARD_W, card.h);
    if (card.unit > 0) {
      const open = card.buttons.some((b) => b.state !== 'locked');
      r.sprite(`patch_u${card.unit}`, x + 15, y + 14, { frame: card.patch ? 0 : 1 });
      r.text(`UNIT ${card.unit}`, x + 28, y + 5, { font: 'small', color: open ? GOLD : DIM });
      r.text(card.title, x + 28, y + 13, { color: open ? TEXT : DIM });
    } else {
      r.sprite('icon_snow', x + 16, y + Math.floor(card.h / 2));
    }
    const box = this.box;
    for (const b of card.buttons) {
      box.x = x + b.x;
      box.y = y + b.y;
      box.w = b.w;
      box.h = b.h;
      const o = { focused: this.focused(b.id), pressed: this.pressed(b.id), t: this.t };
      const mid = box.y + Math.floor(b.h / 2);
      if (card.unit === 0) {
        // Gold while something is due: this is the string to shoot today.
        drawButton(r, box, b.label, {
          ...o,
          tone: card.due > 0 ? 'gold' : 'rust',
          value: `${card.due} DUE`,
        });
      } else if (b.state === 'locked') {
        drawButton(r, box, b.label, { ...o, locked: true, align: 'left' });
        // A locked button draws no cursor of its own, and focus still has to show.
        if (o.focused) drawCursor(r, box.x, mid, this.t);
      } else if (b.state === 'done') {
        drawButton(r, box, b.label, { ...o, align: 'left' });
        r.sprite('icon_tick', box.x + b.w - 12, mid + (o.pressed ? 1 : 0));
      } else {
        drawButton(r, box, b.label, { ...o, tone: 'gold' });
      }
    }
  }

  protected draw(r: Renderer): void {
    const w = r.width;
    drawValueRow(r, this.rifleItem, 'RIFLE', this.rifleName, {
      focused: this.focused('rifle'),
      pressed: this.pressed('rifle'),
      t: this.t,
    });
    const top = VIEW_TOP;
    const s0 = Math.round(this.scroll);
    const ctx = r.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, w, this.viewH);
    ctx.clip();
    for (const card of this.cards) {
      const y = top + card.y - s0;
      if (y + card.h < top || y > top + this.viewH) continue;
      this.drawCard(r, card, y);
    }
    ctx.restore();
    // The list slides under these two edges.
    r.rect(0, top - 1, w, 1, DUSK.outline);
    r.rect(0, top + this.viewH, w, 1, DUSK.outline);
    if (this.maxScroll > 0) {
      const total = this.maxScroll + this.viewH;
      const bh = Math.max(12, Math.round((this.viewH * this.viewH) / total));
      const by = top + Math.round(((this.viewH - bh) * s0) / this.maxScroll);
      r.rect(w - 3, by, 2, bh, GOLD_RAMP.dark);
    }
    drawButton(r, this.backItem, 'BACK', {
      focused: this.focused('back'),
      pressed: this.pressed('back'),
      t: this.t,
    });
  }
}
