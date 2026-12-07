import { playSfx, playSong } from '../audio';
import { LOADS, rifleFromLoad, type LoadPreset } from '../content/loads';
import { PAPER } from '../gfx/palette';
import type { Renderer, TextOpts } from '../gfx/renderer';
import {
  completeOnboarding,
  convertRifle,
  getSettings,
  nextInputStyle,
  saveProfile,
  updateSettings,
} from '../meta';
import type { Rifle } from '../sim/types';
import {
  BANDS_GOLD,
  dim,
  DIM,
  drawBigText,
  drawButton,
  drawPanel,
  drawValueRow,
  MenuScene,
  sfx,
  type MenuItem,
} from '../ui';
import {
  CUSTOM_LOAD,
  cycleChoice,
  fieldById,
  fieldText,
  profileName,
  type ChoiceField,
} from '../ui/fields';
import {
  drawPreviewChrome,
  drawReticlePreview,
  PREVIEW_H,
  PREVIEW_W,
  zoomButtonRect,
} from '../ui/reticlePreview';
import { flow } from './flow';
import { INPUT_NAMES } from './SettingsOverlay';

const HELLO = ['I SPOT. YOU SHOOT.', 'FIRST, WHAT ARE YOU SHOOTING?'] as const;

/** The scope step's rows; their ids are the field ids. */
const SCOPE_FIELDS = (['unit', 'plane', 'pattern'] as const).map(
  (id) => fieldById(id) as ChoiceField,
);

/** Yards or metres: chosen with the load, so the first card is in the player's units. */
const SYSTEM_FIELD = fieldById('system') as ChoiceField;
const CHOICES: readonly ChoiceField[] = [...SCOPE_FIELDS, SYSTEM_FIELD];
const FPS_PER_MPS = 3.28084;

const PREVIEW_X = 2;
const PREVIEW_Y = 40;
const ROW_H = 24;
const ROW_PITCH = 28;

const CENTER: TextOpts = { align: 'center', color: PAPER.light };
const NOTE: TextOpts = { align: 'center', color: DIM };
const STEP: TextOpts = { align: 'right', color: DIM, font: 'small' };

/** `2710 FPS, G7 0.315`: what a preset is, beside its name. */
function loadDetail(l: LoadPreset, metric: boolean): string {
  const mv = metric ? `${Math.round(l.mv / FPS_PER_MPS)} M/S` : `${l.mv} FPS`;
  return `${mv}, ${l.drag} ${l.bc.toFixed(3)}`;
}

/**
 * First launch, three steps: Mirage's hello, the load (and yards or metres), the scope. DONE writes profile 1
 * and goes to the title, or to the rifle screen when the player's load is their own.
 */
export class OnboardingScene extends MenuScene {
  private step = 0;
  /** A preset's id, `custom`, or nothing picked yet. */
  private load: string | null = null;
  /** Only its scope is edited here; the rest comes from the load at DONE. */
  private draft: Rifle = rifleFromLoad(LOADS[0] as LoadPreset);
  private zoom: 1 | 2 = 1;
  private leaving = false;
  private mirageY = 0;

  override enter(): void {
    // The title's song starts here on a first launch, and carries on into the title.
    playSong('theme');
  }

  private go(step: number): void {
    this.step = step;
    // At once: the items must never lag a frame behind the step they belong to.
    if (this.height > 0) this.layout(this.width, this.height);
    else this.relayout();
  }

  protected layout(w: number, h: number): void {
    const items: MenuItem[] = [];
    const bw = 132;
    const bx = (w - bw) / 2;
    const foot = h - 36;
    let focus: string;
    if (this.step === 0) {
      this.mirageY = Math.round(h * 0.52);
      items.push(this.button('next', bx, foot, bw, 24));
      focus = 'next';
    } else if (this.step === 1) {
      let y = 56;
      for (const l of LOADS) {
        items.push(this.button(`load-${l.id}`, 8, y, w - 16, ROW_H));
        y += ROW_PITCH;
      }
      items.push(this.button('custom', 8, y + 6, w - 16, ROW_H));
      const units = this.button(SYSTEM_FIELD.id, 8, y + 6 + ROW_H + 26, w - 16, ROW_H);
      units.adjustable = true;
      items.push(units);
      items.push(this.button('back', bx, foot, bw, 24));
      focus = this.load === null ? `load-${(LOADS[0] as LoadPreset).id}` : this.loadItem();
    } else {
      items.push(zoomButtonRect(PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H));
      let y = PREVIEW_Y + PREVIEW_H + 12;
      for (const f of SCOPE_FIELDS) {
        const it = this.button(f.id, 8, y, w - 16, ROW_H);
        it.adjustable = true;
        items.push(it);
        y += ROW_PITCH;
      }
      // Not the scope's, but how its turrets are worked: the pad, or the turrets themselves.
      const style = this.button('input', 8, y, w - 16, ROW_H);
      style.adjustable = true;
      items.push(style);
      items.push(this.button('back', 8, foot, 100, 24));
      items.push(this.button('done', w - 8 - 116, foot, 116, 24));
      focus = 'done';
    }
    this.menu.setItems(items, focus);
  }

  private loadItem(): string {
    return this.load === CUSTOM_LOAD ? 'custom' : `load-${this.load}`;
  }

  private cycle(id: string, dir: number): void {
    if (id === 'input') {
      // A setting, not part of the profile: saved as it is picked, and in Settings later.
      sfx('ui_select');
      updateSettings({ input: nextInputStyle(getSettings().input, dir) });
      return;
    }
    const f = CHOICES.find((s) => s.id === id);
    if (!f) return;
    sfx('ui_select');
    this.draft = cycleChoice(f, this.draft, dir);
  }

  /** The profile the three steps add up to. */
  private rifle(): Rifle {
    const preset = LOADS.find((l) => l.id === this.load);
    const rifle = rifleFromLoad(preset ?? (LOADS[0] as LoadPreset));
    rifle.scope = { ...this.draft.scope };
    // Their own load starts from the first preset's numbers, under the slot's name.
    if (!preset) rifle.name = '';
    rifle.name = profileName(rifle, 0);
    return convertRifle(rifle, this.draft.system);
  }

  private finish(): void {
    if (this.leaving) return;
    this.leaving = true;
    saveProfile(0, this.rifle());
    completeOnboarding();
    const own = this.load === CUSTOM_LOAD;
    this.later(() => (own ? flow.rifle() : flow.title()));
  }

  protected override adjust(it: MenuItem, dx: number): void {
    this.cycle(it.id, dx);
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    const id = it.id;
    if (id === 'next') {
      sfx('ui_select');
      this.go(1);
    } else if (id === 'back') {
      this.back();
    } else if (id === 'custom' || id.startsWith('load-')) {
      sfx('ui_select');
      this.load = id === 'custom' ? CUSTOM_LOAD : id.slice(5);
      this.go(2);
    } else if (id === 'zoom') {
      playSfx('zoom');
      this.zoom = this.zoom === 1 ? 2 : 1;
    } else if (id === 'done') {
      sfx('ui_select');
      this.finish();
    } else {
      this.cycle(id, 1);
    }
  }

  protected override back(): void {
    if (this.leaving || this.step === 0) return;
    sfx('ui_back');
    this.go(this.step - 1);
  }

  protected draw(r: Renderer): void {
    const w = r.width;
    dim(r, 0.45);
    if (this.step === 0) this.drawHello(r);
    else if (this.step === 1) this.drawLoads(r);
    else this.drawScope(r);
    for (const it of this.menu.items) {
      const label = it.id === 'next' ? 'NEXT' : it.id === 'back' ? 'BACK' : null;
      if (!label) continue;
      drawButton(r, it, label, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        t: this.t,
        tone: it.id === 'next' ? 'gold' : 'dusk',
      });
    }
    r.text(`${this.step + 1} / 3`, w - 4, 4, STEP);
  }

  private drawHello(r: Renderer): void {
    const w = r.width;
    const y = this.mirageY;
    // He blinks now and then.
    r.sprite('mirage_big', w / 2, y, { frame: this.t % 3.4 > 3.25 ? 1 : 0 });
    drawPanel(r, 12, y + 10, w - 24, 38);
    HELLO.forEach((line, i) => r.text(line, w / 2, y + 19 + i * 12, CENTER));
  }

  private drawLoads(r: Renderer): void {
    const w = r.width;
    drawBigText(r, 'PICK YOUR LOAD', w / 2, 18, 2, BANDS_GOLD);
    for (const it of this.menu.items) {
      const o = { focused: this.focused(it.id), pressed: this.pressed(it.id), t: this.t };
      const picked = it.id === this.loadItem();
      if (it.id === SYSTEM_FIELD.id) {
        drawValueRow(r, it, SYSTEM_FIELD.label, fieldText(SYSTEM_FIELD, this.draft), o);
        continue;
      }
      if (it.id === 'custom') {
        drawButton(r, it, 'ENTER MY OWN', { ...o, tone: picked ? 'gold' : 'rust' });
        r.text('YOU CAN CHANGE ALL OF THIS LATER.', w / 2, it.y + it.h + 10, NOTE);
        continue;
      }
      const l = LOADS.find((p) => `load-${p.id}` === it.id);
      if (l) {
        const detail = loadDetail(l, this.draft.system === 'metric');
        drawValueRow(r, it, l.name, detail, { ...o, tone: picked ? 'gold' : 'dusk' });
      }
    }
  }

  private drawScope(r: Renderer): void {
    const w = r.width;
    drawBigText(r, 'YOUR SCOPE', w / 2, 12, 2, BANDS_GOLD);
    const scope = this.draft.scope;
    drawReticlePreview(r, PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H, scope, this.zoom);
    for (const it of this.menu.items) {
      const o = { focused: this.focused(it.id), pressed: this.pressed(it.id), t: this.t };
      if (it.id === 'zoom') {
        drawPreviewChrome(
          r,
          PREVIEW_X,
          PREVIEW_Y,
          PREVIEW_W,
          PREVIEW_H,
          scope,
          this.zoom,
          it,
          o.focused,
          o.pressed,
        );
      } else if (it.id === 'done') {
        drawButton(r, it, 'DONE', { ...o, tone: 'gold' });
      } else if (it.id === 'input') {
        drawValueRow(r, it, 'INPUT', INPUT_NAMES[getSettings().input], o);
      } else {
        const f = SCOPE_FIELDS.find((s) => s.id === it.id);
        if (f) drawValueRow(r, it, f.label, fieldText(f, this.draft), o);
      }
    }
  }
}
