import { playSfx } from '../audio';
import { createSolver } from '../ballistics';
import { MAX_PROFILES } from '../content/loads';
import type { ScenePointer } from '../engine/scene';
import { measure } from '../gfx/font';
import { DUSK, GOLD, PAPER } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import type { UiEvent } from '../input';
import {
  activeIndex,
  activeRifle,
  deleteProfile,
  profileHasMemory,
  profiles,
  saveProfile,
  setActive,
} from '../meta';
import type { Cmd, Rifle } from '../sim/types';
import {
  dim,
  drawButton,
  drawEntryLine,
  drawPad,
  drawPanel,
  drawValueRow,
  editEntry,
  ENTRY_LINE_H,
  MenuScene,
  PAD_GAP,
  PAD_KEY_H,
  PAD_SIDE_CMD,
  padLayout,
  sfx,
  type ButtonOpts,
  type EntryLineOpts,
  type MenuItem,
  type PadKey,
  type PadState,
} from '../ui';
import {
  cycleChoice,
  dopeReadout,
  draftStatus,
  fieldEntry,
  fieldText,
  profileName,
  sameRifle,
  validate,
  visibleFields,
  type Field,
  type FieldEntry,
  type NumberField,
} from '../ui/fields';
import {
  drawPreviewChrome,
  drawReticlePreview,
  PREVIEW_H,
  PREVIEW_W,
  zoomButtonRect,
} from '../ui/reticlePreview';
import { flow } from './flow';

type Mode = 'list' | 'pad' | 'confirm';

const HEAD_Y = 2;
const HEAD_H = 22;
const BACK_W = 42;
const PREVIEW_X = 2;
const PREVIEW_Y = 28;
const READOUT_Y = PREVIEW_Y + PREVIEW_H + 4;
const LIST_X = 2;
const LIST_W = 233;
const LIST_TOP = READOUT_Y + 12;
const ROW_H = 22;
const ROW_PITCH = 24;
const PAD_H = 4 * PAD_KEY_H + 3 * PAD_GAP;
/** A press has to travel this far before it scrolls the list instead of tapping a row. */
const DRAG_SLOP = 4;
/** How long DELETE stays armed after the first tap, seconds. */
const DELETE_ARM = 3;

/** The pad's L/R key, standing in for a sign key: `right` is a command the pad gives no label of its own. */
const SIGN_CMD: Cmd = 'right';

const CONFIRM_LINES = ['THIS RESETS YOUR DOPE AND', 'WIND PROGRESS FOR THIS RIFLE.'] as const;
const CONFIRM_LABELS: Readonly<Record<string, string>> = {
  keep: 'KEEP EDITING',
  save: 'SAVE',
  discard: 'DISCARD',
};

const KEY_CMDS: Readonly<Record<string, Cmd>> = {
  Period: 'dot',
  NumpadDecimal: 'dot',
  Backspace: 'back',
  Minus: SIGN_CMD,
  NumpadSubtract: SIGN_CMD,
};

function cmdForCode(code: string): Cmd | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (digit) return `d${digit[1]}` as Cmd;
  return KEY_CMDS[code] ?? null;
}

function tabRect(i: number, w: number): MenuItem {
  const tabW = Math.floor((w - BACK_W - 4 - 2 * MAX_PROFILES) / MAX_PROFILES);
  return { id: `tab-${i}`, x: BACK_W + 4 + i * (tabW + 2), y: HEAD_Y, w: tabW, h: HEAD_H };
}

const BACK_RECT: MenuItem = { id: 'back', x: 2, y: HEAD_Y, w: BACK_W, h: HEAD_H };

const READOUT: TextOpts = { align: 'center', color: PAPER.light };
const READOUT_SMALL: TextOpts = { align: 'center', color: PAPER.light, font: 'small' };
const CONFIRM_TEXT: TextOpts = { align: 'center', color: PAPER.light };

/**
 * Rifle profiles: three slots across the top, the active one's reticle, and its load, air
 * and scope as a scrolling list. Edits go to a draft; leaving the screen or the profile
 * saves it, asking first when that would erase what was learned about the rifle.
 */
export class RifleScene extends MenuScene {
  private mode: Mode = 'list';
  private slot = 0;
  private saved: Rifle = activeRifle();
  private draft: Rifle = activeRifle();
  private rows: Field[] = [];
  private readout = '';
  private zoom: 1 | 2 = 1;
  private scroll = 0;
  private leaving = false;
  /** What to do once a changed draft has been saved or dropped. */
  private pending: (() => void) | null = null;
  /** A units switch that can be taken back exactly, as long as nothing was edited after it. */
  private unitsUndo: { from: Rifle; to: Rifle } | null = null;
  private deleteT = 0;
  /** The item the next layout should put the focus on. */
  private focusNext: string | null = null;

  // The pad
  private editing: NumberField | null = null;
  private entry = '';
  private negative = false;
  private entryOpts: FieldEntry = { decimals: 0, maxLen: 5, signed: false };
  private keys: PadKey[] = [];
  private entryY = 0;
  private scrollBefore = 0;
  private readonly padOff = new Set<Cmd>();
  private readonly padState: PadState = {
    pressed: null,
    disabled: this.padOff,
    side: 0,
    enterLabel: 'ENTER',
  };
  private readonly entryLine: EntryLineOpts = { caret: true };

  // A drag on the list
  private dragId = -1;
  private dragFrom = 0;
  private dragScroll = 0;
  private dragging = false;

  private detach: (() => void) | null = null;
  private readonly rowItem: MenuItem = { id: '', x: LIST_X, y: 0, w: LIST_W, h: ROW_H };
  private readonly rowOpts: ButtonOpts = { focused: false, t: 0 };
  private readonly cancelEvent: ScenePointer = {
    type: 'cancel',
    id: 0,
    pointerType: '',
    x: 0,
    y: 0,
  };

  override enter(): void {
    this.load();
    const onKey = (e: KeyboardEvent): void => {
      if (this.mode !== 'pad' || e.ctrlKey || e.metaKey || e.altKey) return;
      const c = cmdForCode(e.code);
      if (!c) return;
      // Backspace must not take the browser back a page.
      e.preventDefault();
      this.padCmd(c);
    };
    const onWheel = (e: WheelEvent): void => {
      if (this.mode === 'list') this.setScroll(this.scroll + Math.sign(e.deltaY) * ROW_PITCH);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: true });
    this.detach = () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
  }

  override exit(): void {
    this.detach?.();
    this.detach = null;
  }

  // --- The draft ---

  /** Starts over from the active profile as it is saved. */
  private load(): void {
    this.slot = activeIndex();
    this.saved = activeRifle();
    this.draft = activeRifle();
    this.unitsUndo = null;
    this.deleteT = 0;
    this.scroll = 0;
    this.changed();
  }

  /** After any change to the draft: the rows it shows and what it does at 1000. */
  private changed(): void {
    this.rows = visibleFields(this.draft);
    // One trajectory per edit, never per frame.
    this.readout = dopeReadout(createSolver(this.draft));
    this.layoutNow();
  }

  private named(): Rifle {
    return { ...this.draft, name: profileName(this.draft, this.slot) };
  }

  private commit(): void {
    saveProfile(this.slot, this.named());
    this.load();
  }

  /** Runs `action` once the draft is out of the way: at once, after saving, or after asking. */
  private attempt(action: () => void): void {
    const status = draftStatus(this.saved, this.named(), profileHasMemory(this.slot));
    if (status === 'confirm') {
      this.pending = action;
      this.setMode('confirm');
      return;
    }
    if (status === 'save') this.commit();
    action();
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.later(() => flow.title());
  }

  private openSlot(i: number): void {
    if (!profiles()[i]) {
      // A new profile starts as a copy of the one in use, with nothing learned about it.
      const copy = activeRifle();
      saveProfile(i, { ...copy, name: profileName(copy, i) });
    }
    setActive(i);
    this.load();
  }

  private setField(f: Field, next: Rifle): void {
    const before = this.draft;
    const undo = this.unitsUndo;
    if (
      f.id === 'system' &&
      undo &&
      sameRifle(before, undo.to) &&
      next.system === undo.from.system
    ) {
      // Imperial → metric → imperial rounds twice; going straight back restores the numbers.
      this.draft = { ...undo.from, scope: { ...before.scope } };
      this.unitsUndo = null;
    } else {
      this.draft = next;
      this.unitsUndo = f.id === 'system' ? { from: before, to: next } : undo;
    }
    this.changed();
  }

  // --- Modes ---

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.dragId = -1;
    this.dragging = false;
    this.layoutNow();
  }

  /** Lays out at once, so the items never lag a frame behind the mode they belong to. */
  private layoutNow(): void {
    if (this.height > 0) this.layout(this.width, this.height);
    else this.relayout();
  }

  private openPad(f: NumberField): void {
    this.editing = f;
    this.entry = '';
    this.negative = false;
    this.entryOpts = fieldEntry(f, this.draft.system);
    const off = this.padOff;
    off.clear();
    off.add('card');
    if (this.entryOpts.decimals === 0) off.add('dot');
    if (!this.entryOpts.signed) off.add(SIGN_CMD);
    this.scrollBefore = this.scroll;
    this.setMode('pad');
  }

  private closePad(): void {
    // Back to the row that was being edited.
    if (this.editing) this.focusNext = `f-${this.editing.id}`;
    this.editing = null;
    // The pad may have pushed the list up to show the row: put it back.
    this.scroll = this.scrollBefore;
    this.setMode('list');
  }

  private padCmd(c: Cmd): void {
    const f = this.editing;
    if (!f || this.padOff.has(c)) return;
    if (c === 'zoom') {
      this.flipZoom();
      return;
    }
    if (c === 'enter') {
      playSfx('key_enter');
      const v = validate(f, (this.negative ? '-' : '') + this.entry, this.draft.system);
      // Nothing typed: nothing changes.
      if (v !== null) this.setField(f, f.set(this.draft, v));
      this.closePad();
      return;
    }
    if (c === 'back') {
      playSfx('key_back');
      if (this.entry === '' && !this.negative) this.closePad();
      else if (this.entry === '') this.negative = false;
      else this.entry = editEntry(this.entry, c, this.entryOpts);
      return;
    }
    playSfx('key');
    if (c === SIGN_CMD) this.negative = !this.negative;
    else this.entry = editEntry(this.entry, c, this.entryOpts);
  }

  private flipZoom(): void {
    playSfx('zoom');
    this.zoom = this.zoom === 1 ? 2 : 1;
  }

  // --- Layout ---

  private listBottom(): number {
    return this.mode === 'pad' ? this.entryY - 2 : this.height - 2;
  }

  private canDelete(): boolean {
    return profiles().filter((p) => p !== null).length > 1;
  }

  /** The fields, and DELETE after them when there is another profile to fall back on. */
  private rowCount(): number {
    return this.rows.length + (this.canDelete() ? 1 : 0);
  }

  private maxScroll(): number {
    const all = this.rowCount() * ROW_PITCH - (ROW_PITCH - ROW_H);
    return Math.max(0, all - (this.listBottom() - LIST_TOP));
  }

  private setScroll(v: number): void {
    const next = Math.round(Math.min(this.maxScroll(), Math.max(0, v)));
    if (next === this.scroll) return;
    this.scroll = next;
    this.layoutNow();
  }

  private rowId(i: number): string {
    const f = this.rows[i];
    return f ? `f-${f.id}` : 'delete';
  }

  private rowIndex(id: string | undefined): number {
    if (id === 'delete') return this.canDelete() ? this.rows.length : -1;
    if (!id?.startsWith('f-')) return -1;
    return this.rows.findIndex((f) => `f-${f.id}` === id);
  }

  private rowY(i: number): number {
    return LIST_TOP + i * ROW_PITCH - this.scroll;
  }

  /** Scrolls just far enough to show row `i` whole. */
  private reveal(i: number): void {
    const top = i * ROW_PITCH;
    const view = this.listBottom() - LIST_TOP;
    if (top < this.scroll) this.scroll = top;
    else if (top + ROW_H > this.scroll + view) this.scroll = top + ROW_H - view;
    this.scroll = Math.max(0, Math.min(this.maxScroll(), this.scroll));
  }

  protected layout(w: number, h: number): void {
    const padTop = h - PAD_H - 1;
    this.entryY = padTop - ENTRY_LINE_H - 2;
    const items: MenuItem[] = [];

    if (this.mode === 'confirm') {
      const y = Math.floor(h / 2) - 20;
      items.push(this.button('keep', 40, y, w - 80, 22));
      items.push(this.button('save', 40, y + 26, w - 80, 22));
      items.push(this.button('discard', 40, y + 52, w - 80, 22));
      this.menu.setItems(items, 'keep');
      return;
    }

    if (this.mode === 'pad') {
      const f = this.editing;
      if (f) this.reveal(this.rows.indexOf(f));
      this.keys = padLayout({ type: 'number' }, padTop).map((k) =>
        k.cmd === PAD_SIDE_CMD ? { ...k, cmd: SIGN_CMD, label: '+/-' } : k,
      );
      for (const k of this.keys) items.push(this.button(`pad-${k.cmd}`, k.x, k.y, k.w, k.h));
      this.menu.setItems(items, 'pad-enter');
      return;
    }

    this.scroll = Math.min(this.maxScroll(), this.scroll);
    items.push({ ...BACK_RECT });
    for (let i = 0; i < MAX_PROFILES; i++) items.push(tabRect(i, w));
    items.push(zoomButtonRect(PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H));
    // Only the rows in view take taps and focus, each cut to the part that shows.
    const bottom = this.listBottom();
    const n = this.rowCount();
    for (let i = 0; i < n; i++) {
      const top = Math.max(LIST_TOP, this.rowY(i));
      const end = Math.min(bottom, this.rowY(i) + ROW_H);
      if (end - top < 8) continue;
      const it = this.button(this.rowId(i), LIST_X, top, LIST_W, end - top);
      if (this.rows[i]?.kind === 'choice') it.adjustable = true;
      items.push(it);
    }
    const focus = this.focusNext ?? undefined;
    this.focusNext = null;
    this.menu.setItems(items, focus);
  }

  // --- Input ---

  override onPointer(e: ScenePointer): void {
    if (this.mode === 'pad') {
      // A press above the pad puts it away.
      if (e.type === 'down' && e.y < this.entryY) {
        sfx('ui_back');
        this.closePad();
        return;
      }
    } else if (this.mode === 'list' && this.scrollDrag(e)) {
      return;
    }
    super.onPointer(e);
  }

  /** Follows a press that started on the list; true once it has become a scroll. */
  private scrollDrag(e: ScenePointer): boolean {
    if (e.type === 'down') {
      this.dragging = false;
      this.dragId = e.y >= LIST_TOP && e.y < this.listBottom() ? e.id : -1;
      this.dragFrom = e.y;
      this.dragScroll = this.scroll;
      return false;
    }
    if (e.id !== this.dragId) return false;
    if (e.type === 'move') {
      if (!this.dragging && Math.abs(e.y - this.dragFrom) > DRAG_SLOP) {
        this.dragging = true;
        // The row under the finger was pressed, not tapped: let it go.
        this.cancelEvent.id = e.id;
        this.menu.pointer(this.cancelEvent);
      }
      if (this.dragging) this.setScroll(this.dragScroll - (e.y - this.dragFrom));
      return this.dragging;
    }
    const was = this.dragging;
    this.dragId = -1;
    this.dragging = false;
    return was;
  }

  override onUi(e: UiEvent): void {
    if (this.mode === 'pad' && e.kind === 'confirm') this.padCmd('enter');
    else super.onUi(e);
  }

  protected override nav(dx: number, dy: number): void {
    if (this.mode === 'pad') return;
    if (this.mode === 'list' && dy !== 0) {
      const i = this.rowIndex(this.menu.focused?.id);
      const j = i + dy;
      if (i >= 0 && j >= 0 && j < this.rowCount()) {
        // The next row may be off screen, where spatial navigation can't see it.
        this.reveal(j);
        this.focusNext = this.rowId(j);
        this.layoutNow();
        sfx('ui_move');
        return;
      }
    }
    super.nav(dx, dy);
  }

  protected override adjust(it: MenuItem, dx: number): void {
    const f = this.rows[this.rowIndex(it.id)];
    if (f?.kind !== 'choice') return;
    sfx('ui_confirm');
    this.setField(f, cycleChoice(f, this.draft, dx));
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    const id = it.id;
    if (id.startsWith('pad-')) {
      this.padCmd(id.slice(4) as Cmd);
    } else if (id === 'keep' || id === 'back') {
      this.back();
    } else if (id === 'save' || id === 'discard') {
      sfx('ui_confirm');
      const then = this.pending;
      this.pending = null;
      this.setMode('list');
      if (id === 'save') this.commit();
      else this.load();
      then?.();
    } else if (id === 'zoom') {
      this.flipZoom();
    } else if (id.startsWith('tab-')) {
      const i = Number(id.slice(4));
      if (i === this.slot) return;
      sfx('ui_confirm');
      this.attempt(() => this.openSlot(i));
    } else if (id === 'delete') {
      sfx('ui_confirm');
      if (this.deleteT <= 0) this.deleteT = DELETE_ARM;
      else if (deleteProfile(this.slot)) this.load();
    } else {
      const f = this.rows[this.rowIndex(id)];
      if (!f) return;
      sfx('ui_confirm');
      if (f.kind === 'choice') this.setField(f, cycleChoice(f, this.draft));
      else this.openPad(f);
    }
  }

  protected override back(): void {
    if (this.leaving) return;
    sfx('ui_back');
    if (this.mode === 'pad') {
      this.closePad();
    } else if (this.mode === 'confirm') {
      this.pending = null;
      this.setMode('list');
    } else {
      this.attempt(() => this.leave());
    }
  }

  protected override tick(dt: number): void {
    this.deleteT = Math.max(0, this.deleteT - dt);
  }

  // --- Drawing ---

  private drawRow(r: Renderer, i: number): void {
    const it = this.rowItem;
    const id = this.rowId(i);
    it.id = id;
    it.y = this.rowY(i);
    const o = this.rowOpts;
    const f = this.rows[i];
    o.focused = this.mode === 'pad' ? f === this.editing : this.mode === 'list' && this.focused(id);
    o.pressed = this.pressed(id);
    o.t = this.t;
    o.color = undefined;
    if (f) {
      drawValueRow(r, it, f.label, fieldText(f, this.draft), o);
    } else {
      o.color = o.focused ? undefined : PAPER.dark;
      o.tone = 'dusk';
      drawButton(r, it, this.deleteT > 0 ? 'TAP AGAIN TO DELETE' : 'DELETE THIS RIFLE', o);
      o.tone = undefined;
    }
  }

  protected draw(r: Renderer): void {
    const w = r.width;
    // The list is text on the backdrop: quieten it.
    dim(r, 0.45);
    const list = this.mode === 'list';
    const slots = profiles();
    const o = this.rowOpts;
    o.t = this.t;
    o.color = undefined;

    o.focused = list && this.focused('back');
    o.pressed = this.pressed('back');
    o.tone = 'dusk';
    drawButton(r, BACK_RECT, 'BACK', o);
    for (let i = 0; i < MAX_PROFILES; i++) {
      const tab = tabRect(i, w);
      o.focused = list && this.focused(tab.id);
      o.pressed = this.pressed(tab.id);
      o.tone = i === this.slot ? 'gold' : 'dusk';
      drawButton(r, tab, slots[i] ? String(i + 1) : '+', o);
    }
    o.tone = undefined;

    const scope = this.draft.scope;
    drawReticlePreview(r, PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H, scope, this.zoom);
    drawPreviewChrome(
      r,
      PREVIEW_X,
      PREVIEW_Y,
      PREVIEW_W,
      PREVIEW_H,
      scope,
      this.zoom,
      zoomButtonRect(PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H),
      list && this.focused('zoom'),
      this.pressed('zoom'),
    );
    const small = measure(this.readout) > w - 8;
    r.text(this.readout, w / 2, READOUT_Y + (small ? 1 : 0), small ? READOUT_SMALL : READOUT);

    const bottom = this.listBottom();
    const ctx = r.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, LIST_TOP, w, bottom - LIST_TOP);
    ctx.clip();
    const n = this.rowCount();
    for (let i = 0; i < n; i++) {
      const y = this.rowY(i);
      if (y + ROW_H > LIST_TOP && y < bottom) this.drawRow(r, i);
    }
    ctx.restore();
    const max = this.maxScroll();
    if (max > 0) {
      const track = bottom - LIST_TOP;
      const thumb = Math.max(12, Math.round((track * track) / (track + max)));
      r.rect(w - 3, LIST_TOP, 2, track, DUSK.outline);
      const ty = LIST_TOP + Math.round(((track - thumb) * this.scroll) / max);
      r.rect(w - 3, ty, 2, thumb, GOLD.dark);
    }

    if (this.mode === 'pad') this.drawPadOverlay(r);
    else if (this.mode === 'confirm') this.drawConfirm(r);
  }

  private drawPadOverlay(r: Renderer): void {
    const f = this.editing;
    if (!f) return;
    r.rect(0, this.entryY - 2, r.width, r.height - this.entryY + 2, DUSK.dark);
    const line = this.entryLine;
    line.t = this.t;
    line.prefix = this.negative ? '-' : undefined;
    line.suffix = f.suffix[this.draft.system];
    drawEntryLine(r, this.entryY, f.label, this.entry, line);
    const s = this.padState;
    s.pressed = null;
    for (const k of this.keys) if (this.pressed(`pad-${k.cmd}`)) s.pressed = k.cmd;
    drawPad(r, this.keys, s);
  }

  private drawConfirm(r: Renderer): void {
    dim(r, 0.6);
    const first = this.menu.items[0];
    if (!first) return;
    const y = first.y - 40;
    drawPanel(r, 8, y, r.width - 16, 40 + 3 * 26 + 6);
    CONFIRM_LINES.forEach((line, i) => r.text(line, r.width / 2, y + 10 + i * 11, CONFIRM_TEXT));
    for (const it of this.menu.items) {
      drawButton(r, it, CONFIRM_LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
      });
    }
  }
}
