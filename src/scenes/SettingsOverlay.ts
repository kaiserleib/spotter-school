import { stepTargetSize, targetSizeLabel } from '../content/grading';
import { RUST } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { activeRifle, getSettings, nextInputStyle, resetSave, updateSettings } from '../meta';
import { openExternal, platform } from '../platform';
import {
  BANDS_PAPER,
  BANDS_RUST,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  drawPipRow,
  drawToggleRow,
  drawValueRow,
  GAME_VERSION,
  MenuScene,
  pipCount,
  pipRect,
  pipTotal,
  PRIVACY_URL,
  sfx,
  sliderDef,
  SLIDERS,
  snapSetting,
  stepSetting,
  type MenuItem,
  type SliderDef,
} from '../ui';
import { flow } from './flow';

const ROW = 26;
/** How angles are answered in a string, as the INPUT row says it. */
export const INPUT_NAMES = { pad: 'PAD', turrets: 'TURRETS', both: 'BOTH' } as const;

export interface SettingsData {
  /** Opened from a string's pause menu: RESET PROGRESS is not offered there. */
  inRun?: boolean;
}

/** The rows of the settings list, top to bottom. */
export function settingsRows(inRun: boolean): string[] {
  const rows = [
    ...SLIDERS.map((d) => d.key as string),
    'haptics',
    'input',
    'targetSize',
    'privacy',
  ];
  if (!inRun) rows.push('reset');
  return rows;
}

/** Every change is written immediately (`updateSettings`); main.ts applies them on save change. */
export class SettingsOverlay extends MenuScene {
  private inRun = false;
  private boxY = 0;
  private boxH = 0;
  private closing = false;
  private confirming = false;
  /** Shown in place of the title for a moment after a reset. */
  private noteT = 0;

  constructor() {
    super();
    this.backdrop = false;
  }

  override enter(data?: unknown): void {
    this.inRun = (data as SettingsData | undefined)?.inRun ?? false;
  }

  protected layout(w: number, h: number): void {
    const items: MenuItem[] = [];
    if (this.confirming) {
      this.boxH = 136;
      this.boxY = Math.floor((h - this.boxH) / 2);
      items.push(this.button('cancel', 40, this.boxY + 74, w - 80, 22));
      items.push(this.button('wipe', 40, this.boxY + 102, w - 80, 22));
      this.menu.setItems(items, 'cancel');
      return;
    }
    const rows = settingsRows(this.inRun);
    this.boxH = 34 + rows.length * ROW + 48;
    this.boxY = Math.max(2, Math.floor((h - this.boxH) / 2));
    let y = this.boxY + 34;
    for (const id of rows) {
      const it = this.button(id, 16, y, w - 32, 22);
      if (sliderDef(id)) it.slider = true;
      else if (id === 'haptics' || id === 'input' || id === 'targetSize') it.adjustable = true;
      items.push(it);
      y += ROW;
    }
    items.push(this.button('done', 62, y + 6, w - 124, 22));
    this.menu.setItems(items);
  }

  protected override tick(dt: number): void {
    this.noteT = Math.max(0, this.noteT - dt);
  }

  private setSlider(def: SliderDef, v: number): void {
    const next = snapSetting(def, v);
    if (next === getSettings()[def.key]) return;
    updateSettings({ [def.key]: next });
    // SFX gets an audible preview at the new level; music is already audible.
    sfx('ui_move');
  }

  protected override adjust(it: MenuItem, dx: number): void {
    const def = sliderDef(it.id);
    if (def) this.setSlider(def, stepSetting(def, getSettings()[def.key], dx));
    else if (it.id === 'targetSize') this.stepTarget(dx, false);
    else this.toggle(it.id, dx);
  }

  protected override drag(it: MenuItem, x: number, _first: boolean): void {
    const def = sliderDef(it.id);
    if (!def) return;
    const total = pipTotal(def);
    const s = pipRect(it, total);
    // Left of the pips is the label: a press there only focuses the row.
    if (x < s.x - 10) return;
    const pips = Math.min(total, Math.max(0, Math.ceil(((x - s.x) / s.w) * total)));
    this.setSlider(def, def.min + pips * def.step);
  }

  /**
   * The next size in the active rifle's scope unit. Read by the string when it makes its
   * next question: the bar on screen stays as it is.
   */
  private stepTarget(dir: number, wrap: boolean): void {
    const now = getSettings().targetSize;
    const next = stepTargetSize(now, activeRifle().scope.unit, dir, wrap);
    if (next === now) return;
    updateSettings({ targetSize: next });
    sfx('ui_select');
  }

  private toggle(id: string, dir = 1): void {
    if (id === 'targetSize') {
      // A tap steps through the sizes and comes round to the smallest again.
      this.stepTarget(1, true);
      return;
    }
    if (id === 'input') {
      // Read by the string when it asks its next step: a question on screen keeps its keys.
      updateSettings({ input: nextInputStyle(getSettings().input, dir) });
      sfx('ui_select');
      return;
    }
    if (id !== 'haptics') return;
    const on = !getSettings().haptics;
    updateSettings({ haptics: on });
    if (on) platform.haptics.impact('light');
    sfx('ui_select');
  }

  protected activate(it: MenuItem): void {
    if (this.closing) return;
    switch (it.id) {
      case 'done':
      case 'cancel':
        this.back();
        break;
      case 'reset':
        sfx('ui_select');
        this.confirming = true;
        this.relayout();
        break;
      case 'privacy':
        sfx('ui_select');
        openExternal(PRIVACY_URL);
        break;
      case 'wipe':
        sfx('ui_select');
        // Erases everything except the settings and the rifle profiles, stored at once.
        void resetSave();
        this.confirming = false;
        this.noteT = 2.5;
        this.relayout();
        break;
      default:
        this.toggle(it.id);
    }
  }

  protected override back(): void {
    if (this.closing) return;
    sfx('ui_back');
    if (this.confirming) {
      this.confirming = false;
      this.relayout();
      return;
    }
    this.closing = true;
    this.later(() => flow.closeOverlay());
  }

  protected draw(r: Renderer): void {
    dim(r, 0.6);
    const s = getSettings();
    const w = r.width;
    if (this.confirming) {
      drawPanel(r, 24, this.boxY, w - 48, this.boxH, RUST);
      drawBigText(r, 'RESET?', w / 2, this.boxY + 11, 2, BANDS_RUST);
      const line = (str: string, i: number): void =>
        r.text(str, w / 2, this.boxY + 32 + i * 11, { align: 'center', color: DIM });
      line('STRINGS, PATCHES, XP AND', 0);
      line('MEMORY WILL BE ERASED.', 1);
      line('YOUR RIFLES ARE KEPT.', 2);
    } else {
      drawPanel(r, 8, this.boxY, w - 16, this.boxH);
      if (this.noteT > 0) drawBigText(r, 'PROGRESS RESET', w / 2, this.boxY + 11, 1, BANDS_RUST);
      else drawBigText(r, 'SETTINGS', w / 2, this.boxY + 9, 2, BANDS_PAPER);
      r.text(`VERSION ${GAME_VERSION}`, w / 2, this.boxY + this.boxH - 13, {
        align: 'center',
        font: 'small',
        color: DIM,
      });
    }
    for (const it of this.menu.items) {
      const o = { focused: this.focused(it.id), pressed: this.pressed(it.id), t: this.t };
      const def = sliderDef(it.id);
      if (def) {
        drawPipRow(r, it, def.label, pipCount(def, s[def.key]), pipTotal(def), o);
      } else if (it.id === 'haptics') {
        drawToggleRow(r, it, 'HAPTICS', s.haptics, o);
      } else if (it.id === 'input') {
        drawValueRow(r, it, 'INPUT', INPUT_NAMES[s.input], o);
      } else if (it.id === 'targetSize') {
        const size = targetSizeLabel(s.targetSize, activeRifle().scope.unit);
        drawValueRow(r, it, 'TARGET SIZE', size, o);
      } else if (it.id === 'privacy') {
        drawButton(r, it, 'PRIVACY POLICY', { ...o, tone: 'dusk' });
      } else if (it.id === 'reset') {
        drawButton(r, it, 'RESET PROGRESS', {
          ...o,
          tone: 'dusk',
          color: o.focused ? undefined : RUST.hot,
        });
      } else if (it.id === 'wipe') {
        drawButton(r, it, 'YES, RESET', o);
      } else if (it.id === 'cancel') {
        drawButton(r, it, 'KEEP MY PROGRESS', { ...o, tone: 'dusk' });
      } else {
        drawButton(r, it, 'DONE', o);
      }
    }
  }
}
