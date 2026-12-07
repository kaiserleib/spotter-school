import { playSong } from '../audio';
import { wrapLine } from '../content/mirage';
import { drawBubble, lineLength, typedChars } from '../game/mirage';
import { DUSK, SAND } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { currentStreak, getSave, type SaveData } from '../meta';
import {
  DIM,
  drawButton,
  drawLogo,
  GAME_VERSION,
  GOLD,
  logoLayout,
  MenuScene,
  sfx,
  TEXT,
  type MenuItem,
} from '../ui';
import { flow, today } from './flow';
import { rankLine, streakLine, titleLine, titleLineKind, type TitleLineKind } from './titleModel';

const LABELS: Readonly<Record<string, string>> = {
  play: 'PLAY',
  hunt: 'HUNT',
  rifle: 'RIFLE',
  card: 'DOPE CARD',
  stats: 'STATS',
  settings: 'SETTINGS',
};

export interface TitleData {
  /** Draw this save instead of the player's (the gallery). */
  save?: SaveData;
  today?: number;
}

const MIRAGE_X = 42;
/** Mirage is 72 px tall; the bubble sits beside his head. */
const MIRAGE_H = 72;
const BUBBLE_X = 88;
const BUBBLE_W = 146;
const BUBBLE_H = 44;
/** Narrower than at the line: he takes up a third of the row here. */
const BUBBLE_WRAP = 22;
/** He starts talking once the logo has landed. */
const SPEAK_AT = 0.6;
const BLINK_EVERY = 3.7;
const BLINK_TIME = 0.12;

export class TitleScene extends MenuScene {
  private logoY = 0;
  /** The ground Mirage sits on. */
  private groundY = 0;
  private leaving = false;
  private preview: TitleData = {};
  private kind: TitleLineKind | null = null;
  private rows: string[] = [];
  private chars = 0;
  private spokeAt = SPEAK_AT;

  override enter(data?: unknown): void {
    this.preview = (data as TitleData | undefined) ?? {};
    // Before the first gesture this is remembered and starts on unlock. A preview is silent.
    if (!this.preview.save) playSong('theme');
    this.greet();
  }

  private save(): Readonly<SaveData> {
    return this.preview.save ?? getSave();
  }

  private day(): number {
    return this.preview.today ?? today();
  }

  /** Picks the line once per visit, and again only if the save changes under it (a reset). */
  private greet(): void {
    const kind = titleLineKind(this.save(), this.day());
    if (kind === this.kind) return;
    this.kind = kind;
    const line = titleLine(this.save(), this.day(), (n) => Math.floor(Math.random() * n));
    this.rows = wrapLine(line, BUBBLE_WRAP);
    this.chars = lineLength(this.rows);
    this.spokeAt = Math.max(SPEAK_AT, this.t);
  }

  protected override tick(): void {
    this.greet();
  }

  protected layout(w: number, h: number): void {
    // Taller screens open the layout up rather than leaving a band at the bottom.
    const extra = h - 400;
    this.logoY = 20 + Math.round(extra * 0.3);
    this.groundY = this.logoY + logoLayout().h + MIRAGE_H + 12 + Math.round(extra * 0.15);
    const y0 = this.groundY + 24 + Math.round(extra * 0.15);
    const wide = 208;
    const half = 100;
    const x0 = (w - wide) / 2;
    const x1 = x0 + wide - half;
    this.menu.setItems([
      // The course and the Hunt side by side: two ways in, each as big as any button below.
      this.button('play', x0, y0, half, 28),
      this.button('hunt', x1, y0, half, 28),
      this.button('rifle', x0, y0 + 36, half, 24),
      this.button('card', x1, y0 + 36, half, 24),
      this.button('stats', x0, y0 + 66, half, 24),
      this.button('settings', x1, y0 + 66, half, 24),
    ]);
  }

  protected activate(it: MenuItem): void {
    if (this.leaving) return;
    sfx('ui_select');
    if (it.id === 'settings') {
      this.later(() => flow.settings());
      return;
    }
    this.leaving = true;
    if (it.id === 'rifle') this.later(() => flow.rifle());
    else if (it.id === 'card') this.later(() => flow.card());
    else if (it.id === 'stats') this.later(() => flow.stats());
    else if (it.id === 'hunt') this.later(() => flow.hunt());
    else this.later(() => flow.course());
  }

  protected draw(r: Renderer): void {
    const w = r.width;
    // The logo drops in over the first half second.
    const drop = Math.max(0, 1 - this.t / 0.5);
    drawLogo(r, w / 2, this.logoY - Math.round(drop * drop * 110), this.t);

    // Mirage at his scope on a strip of the firing line, and what he has to say.
    const gy = this.groundY;
    r.rect(6, gy - 2, w - 12, 3, SAND.dark);
    r.rect(6, gy - 2, w - 12, 1, SAND.base);
    r.rect(6, gy + 1, w - 12, 1, DUSK.outline);
    const blink = this.t % BLINK_EVERY > BLINK_EVERY - BLINK_TIME ? 1 : 0;
    r.sprite('mirage_big', MIRAGE_X, gy - 1, { frame: blink });
    const typed = typedChars(this.chars, this.t - this.spokeAt);
    if (typed > 0) {
      drawBubble(r, this.rows, BUBBLE_X, gy - 14 - BUBBLE_H, BUBBLE_W, BUBBLE_H, typed);
    }

    const save = this.save();
    const streak = currentStreak(save, this.day());
    const sy = gy + 8;
    // The flame only burns while there is a streak to lose.
    r.sprite('icon_flame', 20, sy + 3, {
      frame: streak > 0 ? Math.floor(this.t * 6) % 2 : 0,
      alpha: streak > 0 ? 1 : 0.35,
    });
    r.text(streakLine(streak), 29, sy, { color: streak > 0 ? TEXT : DIM });
    r.text(rankLine(save.progress.xp), w - 16, sy, { align: 'right', color: GOLD });

    for (const it of this.menu.items) {
      drawButton(r, it, LABELS[it.id] ?? it.id, {
        focused: this.focused(it.id),
        pressed: this.pressed(it.id),
        tone: it.id === 'play' || it.id === 'hunt' ? 'gold' : 'rust',
        t: this.t,
      });
    }
    r.text(`v${GAME_VERSION}`, 4, r.height - 9, { font: 'small', color: DIM });
  }
}
