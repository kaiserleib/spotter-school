// The in-run dope card strip: the page that fits what the string is teaching, sliding down
// from under the scope over Mirage's row while the card is open. Presentation only: it reads
// the world and never writes it.
import { CARD_RANGES } from '../../content/items';
import {
  CARD_STRIP,
  cardRows,
  drawCardStrip,
  type CardStripData,
  type CardStripPage,
} from '../../gfx/dopecard';
import type { Renderer } from '../../gfx/renderer';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

export const CARD_SLIDE_TIME = 0.15;

const COLD_BORE_UNIT = 0;

/**
 * The page for the string: by its unit, or in Cold Bore by the question on show. A whole
 * shot turns from the formula to the dope when the range has been said.
 */
export function cardPage(w: World): CardStripPage {
  const unit = w.lesson.spec.unit;
  if (unit === COLD_BORE_UNIT) {
    const kind = w.shot.q?.kind;
    if (kind === 'read' || kind === 'mill') return 'formula';
    return kind === 'clock' ? 'clock' : 'dope';
  }
  if (unit >= 3 && unit <= 5) return 'formula';
  if (unit === 6) return 'clock';
  // A whole shot is milled first, then held: each step gets the page it needs.
  const s = w.shot;
  // A hunt shot the same way: the formula to range the chest, the dope to hold over.
  const kind = s.q?.kind;
  if ((kind === 'whole' || kind === 'hunt') && s.q?.steps[s.step] === 'range' && s.phase === 'ask')
    return 'formula';
  return 'dope';
}

/** The range whose column is ringed on the dope page, or null. */
export function cardRingRange(w: World): number | null {
  const s = w.shot;
  const q = s.q;
  // An idle shot still holds the last question: its range is no longer being asked about.
  if (!q || s.phase === 'idle' || !q.rangeShown) return null;
  return CARD_RANGES.includes(q.range) ? q.range : null;
}

/** Mirage is correcting a miss: the row is his until the feedback ends. */
function correcting(w: World): boolean {
  const s = w.shot;
  return s.phase === 'feedback' && s.grade !== null && !s.grade.right;
}

/**
 * The strip is wanted on screen (it may still be sliding in). It waits for the first
 * question, so Mirage's opening line is read in his own row, and steps aside for a
 * correction; at every other time his words are drawn across the top instead.
 */
export function cardShown(w: World): boolean {
  return w.lesson.cardOpen && w.shot.q !== null && !correcting(w);
}

/**
 * Pixels the strip sits above its resting place, `elapsed` seconds after it was told to
 * open (`opening`) or shut. `CARD_STRIP.h` is fully away under the scope.
 */
export function slideLift(elapsed: number, opening: boolean): number {
  const p = elapsed <= 0 ? 0 : elapsed >= CARD_SLIDE_TIME ? 1 : elapsed / CARD_SLIDE_TIME;
  const away = opening ? (1 - p) * (1 - p) : p * p;
  return Math.round(away * CARD_STRIP.h);
}

interface ViewState {
  shown: boolean;
  /** `world.time` when the current slide began. */
  slideStart: number;
  data: CardStripData & { x: number; y: number };
}

const states = new WeakMap<World, ViewState>();

function stateOf(w: World): ViewState {
  let st = states.get(w);
  if (!st) {
    st = {
      // A string that starts with the card open shows it in place: only changes slide.
      shown: cardShown(w),
      slideStart: -Infinity,
      data: {
        rows: cardRows(w.solver, 100, 1000, 100),
        system: w.rifle.system,
        unit: w.rifle.scope.unit,
        highlightRange: null,
        x: CARD_STRIP.x,
        y: CARD_STRIP.y,
      },
    };
    states.set(w, st);
  }
  return st;
}

function sync(w: World, st: ViewState, shown: boolean): void {
  if (shown === st.shown) return;
  st.shown = shown;
  // Turned round mid-slide, it starts from where it is: the two curves mirror each other.
  const p = Math.min(1, Math.max(0, (w.time - st.slideStart) / CARD_SLIDE_TIME));
  st.slideStart = w.time - (1 - p) * CARD_SLIDE_TIME;
}

function draw(w: World, r: Renderer): void {
  const st = stateOf(w);
  sync(w, st, cardShown(w));
  const lift = slideLift(w.time - st.slideStart, st.shown);
  if (lift >= CARD_STRIP.h) return;

  const page = cardPage(w);
  const d = st.data;
  d.highlightRange = page === 'dope' ? cardRingRange(w) : null;
  d.y = CARD_STRIP.y - lift;

  // The strip is above the scope in z, so the part still "under" it is clipped away. A
  // renderer with no canvas (tests) gets no clip.
  const ctx = r.ctx as CanvasRenderingContext2D | null;
  if (ctx !== null && lift > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      Math.round(CARD_STRIP.x + r.shakeX),
      Math.round(CARD_STRIP.y + r.offsetY + r.shakeY),
      CARD_STRIP.w,
      CARD_STRIP.h,
    );
    ctx.clip();
    drawCardStrip(r, page, d);
    ctx.restore();
  } else {
    drawCardStrip(r, page, d);
  }
}

export const cardviewModule: GameModule = {
  name: 'cardview',
  init(w) {
    const st = stateOf(w);
    // Stamps the slide at the tick the card moved, not at the next frame drawn.
    w.events.on('cardToggled', (e) => sync(w, st, e.open && !correcting(w)));
  },
  layers: [{ name: 'card', z: 60, draw }],
};
