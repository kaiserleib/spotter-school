// Mirage at the line: his sprite, his speech bubble, the words of each question and his
// corrections. Presentation only: it listens to the shot's events and `mirageSays`, picks
// lines with its own rng stream, and never writes the world.
import { MIRAGE_LINE_WIDTH, MIRAGE_MAX_ROWS, wrapLine } from '../../content/mirage';
import type { Rng } from '../../engine/rng';
import { measure } from '../../gfx/font';
import { DUSK, GOLD, PAPER } from '../../gfx/palette';
import type { Renderer, SpriteOpts, TextOpts } from '../../gfx/renderer';
import { WORLD_W } from '../../sim/types';
import type { MirageMood } from '../../sim/types';
import type { World } from '../../sim/world';
import { cardShown } from '../cardview';
import { hudLayout } from '../hud';
import type { GameModule } from '../module';
import { drawBubble, holdTime, lineLength, typedChars, typeTime } from './bubble';
import { moodRows, usedFor, type UsedLines } from './lines';
import { correctionKey, correctionRows, promptText } from './words';

export {
  BUBBLE_PAD_X,
  BUBBLE_ROW_H,
  BUBBLE_TAIL_Y,
  drawBubble,
  holdTime,
  lineLength,
  TYPE_RATE,
  typedChars,
  typeTime,
} from './bubble';
export { fillable, moodRows, pickFresh, usedFor, type UsedLines } from './lines';
export {
  correctionKey,
  correctionRows,
  correctionText,
  correctionVars,
  missTexts,
  promptText,
  type MissTexts,
} from './words';

export type MiragePose = 'idle' | 'talk' | 'nod' | 'wince' | 'point';

/** Where the sprite is drawn: centre x, and the line its bottom edge sits on. */
export const MIRAGE_POS = { x: 20, y: 250 } as const;
export const BUBBLE_RECT = { x: 42, y: 214, w: 196, h: 36 } as const;

const SPRITE: Readonly<Record<MiragePose, string>> = {
  idle: 'mirage_idle',
  talk: 'mirage_talk',
  nod: 'mirage_nod',
  wince: 'mirage_wince',
  point: 'mirage_point',
};

// Seconds.
const REACT_TIME = 0.5;
const NOD_STEP = 0.125;
/** A wince holds the pulled-in head, then eases back for the rest of `REACT_TIME`. */
const WINCE_HOLD = 0.35;
const TALK_STEP = 0.1;
const BLINK_MIN = 2;
const BLINK_MAX = 5;
const BLINK_TIME = 0.12;
const GLANCE_TIME = 0.8;
const GLANCE_CHANCE = 0.2;

/** What the bubble holds: nothing yet, the question, a passing remark, or a correction. */
export type MirageShowing = 'none' | 'prompt' | 'line' | 'correction';

const NO_ROWS: readonly string[] = [];

interface MirageState {
  rng: Rng;
  used: UsedLines;
  showing: MirageShowing;
  rows: readonly string[];
  chars: number;
  /** When the line on show began typing; a prompt is not typed. */
  lineStart: number;
  /** A remark gives the bubble back to a live prompt at this time. */
  lineEnd: number;
  /** The question's words for the step being answered; live until the question is graded. */
  prompt: readonly string[];
  promptLive: boolean;
  react: 'nod' | 'wince';
  reactStart: number;
  reactEnd: number;
  pointing: boolean;
  /** Idle: the blink or glance under way and when the next one starts. */
  idleFrame: number;
  idleUntil: number;
  idleNext: number;
}

const states = new WeakMap<World, MirageState>();

function stateOf(w: World): MirageState {
  let s = states.get(w);
  if (!s) {
    // A fork takes nothing from the world's stream, so headless and drawn runs stay in step.
    const rng = w.rng.fork('mirage');
    s = {
      rng,
      used: new Map(),
      showing: 'none',
      rows: NO_ROWS,
      chars: 0,
      lineStart: 0,
      lineEnd: 0,
      prompt: NO_ROWS,
      promptLive: false,
      react: 'nod',
      reactStart: 0,
      reactEnd: -1,
      pointing: false,
      idleFrame: 0,
      idleUntil: 0,
      idleNext: w.time + rng.range(BLINK_MIN, BLINK_MAX),
    };
    states.set(w, s);
  }
  return s;
}

function clipRows(rows: string[]): string[] {
  if (rows.length > MIRAGE_MAX_ROWS) rows.length = MIRAGE_MAX_ROWS;
  return rows;
}

function showPrompt(s: MirageState): void {
  s.showing = 'prompt';
  s.rows = s.prompt;
  s.chars = lineLength(s.rows);
}

function say(w: World, s: MirageState, mood: MirageMood, n: number | undefined): void {
  const grade = w.shot.grade;
  const q = w.shot.q;
  if (mood === 'correct' && grade && q && !grade.right) {
    const used = usedFor(s.used, correctionKey(grade));
    s.rows = correctionRows(q, grade, w.rifle, s.rng, used);
  } else {
    s.rows = moodRows(mood, n, w.lesson.spec, s.rng, s.used, q?.kind === 'hunt');
  }
  s.showing = mood === 'correct' ? 'correction' : 'line';
  s.chars = lineLength(s.rows);
  s.lineStart = w.time;
  s.lineEnd = w.time + typeTime(s.chars) + holdTime(s.chars);
  w.events.emit('sfx', { id: 'mirage' });
}

function init(w: World): void {
  const s = stateOf(w);
  w.events.on('stepAsked', (p) => {
    const q = w.shot.q;
    if (!q) return;
    s.prompt = clipRows(wrapLine(promptText(q, p.index, w.rifle), MIRAGE_LINE_WIDTH));
    s.promptLive = true;
    showPrompt(s);
  });
  w.events.on('questionGraded', (p) => {
    s.promptLive = false;
    s.react = p.right ? 'nod' : 'wince';
    s.reactStart = w.time;
    s.reactEnd = w.time + REACT_TIME;
  });
  w.events.on('mirageSays', (p) => say(w, s, p.mood, p.n));
  w.events.on('ceaseFire', () => {
    s.pointing = true;
  });
}

function typing(s: MirageState, time: number): boolean {
  if (s.showing !== 'line' && s.showing !== 'correction') return false;
  return time - s.lineStart < typeTime(s.chars) - 1e-6;
}

function update(w: World): void {
  const s = stateOf(w);
  // A remark made over a question (a peek) steps aside once it has been read.
  if (s.showing === 'line' && s.promptLive && w.time >= s.lineEnd) showPrompt(s);
  while (w.time >= s.idleNext) {
    const glance = s.rng.chance(GLANCE_CHANCE);
    s.idleFrame = glance ? 2 : 1;
    s.idleUntil = s.idleNext + (glance ? GLANCE_TIME : BLINK_TIME);
    s.idleNext = s.idleUntil + s.rng.range(BLINK_MIN, BLINK_MAX);
  }
}

/**
 * True while a line is typing out or a correction is on show: the director should not
 * put the next question over it.
 */
export function mirageSpeaking(w: World): boolean {
  const s = stateOf(w);
  return s.showing === 'correction' || typing(s, w.time);
}

export interface MirageView {
  pose: MiragePose;
  frame: number;
  /** The wrapped words in the bubble; empty before anything has been asked or said. */
  rows: readonly string[];
  /** Characters of `rows` showing. */
  chars: number;
  /** What the words are: the question, a remark, a correction, or nothing yet. */
  showing: MirageShowing;
}

const view: MirageView = { pose: 'idle', frame: 0, rows: NO_ROWS, chars: 0, showing: 'none' };

/**
 * What Mirage is doing at `w.time`. The object is reused: read it, don't keep it.
 * A world the module was never attached to gets an idle Mirage and no bubble.
 */
export function mirageView(w: World): MirageView {
  const s = stateOf(w);
  const t = w.time;
  const talking = typing(s, t);
  if (s.pointing) {
    view.pose = 'point';
    view.frame = 0;
  } else if (t < s.reactEnd) {
    // The reaction comes first; he starts talking when it is done.
    const rt = t - s.reactStart;
    view.pose = s.react;
    view.frame =
      s.react === 'nod' ? (Math.floor(rt / NOD_STEP) % 2 === 0 ? 1 : 0) : rt < WINCE_HOLD ? 0 : 1;
  } else if (talking) {
    view.pose = 'talk';
    view.frame = Math.floor((t - s.lineStart) / TALK_STEP) % 2 === 0 ? 1 : 0;
  } else {
    view.pose = 'idle';
    view.frame = t < s.idleUntil ? s.idleFrame : 0;
  }
  view.rows = s.rows;
  view.showing = s.showing;
  view.chars = talking ? typedChars(s.chars, t - s.lineStart) : s.chars;
  return view;
}

const spriteOpts: SpriteOpts = { frame: 0 };

/** Mirage's row as it stands on the string screen: one pose and frame, and the bubble if it has words. */
export function drawMirageRow(
  r: Renderer,
  pose: MiragePose,
  frame: number,
  rows: readonly string[],
  chars = Infinity,
): void {
  spriteOpts.frame = frame;
  r.sprite(SPRITE[pose], MIRAGE_POS.x, MIRAGE_POS.y, spriteOpts);
  if (rows.length === 0) return;
  const b = BUBBLE_RECT;
  drawBubble(r, rows, b.x, b.y, b.w, b.h, chars);
}

/**
 * Where the words go while the card strip covers his row: one line across the top of the
 * playfield. With a HUD band above, that is the free rows over the scope; with the HUD
 * overlaid, just under it, across the scope's top cap (sky: nothing is read there).
 */
export const PROMPT_STRIP = { yBand: 3, yOverlay: 15, h: 13 } as const;
const STRIP_PAD = 4;

const stripText: TextOpts = { color: PAPER.hot, align: 'center', font: 'ui' };
// The line is joined and measured once per change, not once per frame.
let stripRows: readonly string[] = NO_ROWS;
let stripChars = -1;
let stripLine = '';

function stripLineOf(rows: readonly string[], chars: number): string {
  if (rows !== stripRows || chars !== stripChars) {
    stripRows = rows;
    stripChars = chars;
    const full = rows.join(' ');
    // A two-row remark that is too wide for the big font drops to the small one.
    stripText.font = measure(full, 'ui') <= WORLD_W - 2 * STRIP_PAD ? 'ui' : 'small';
    // Row breaks stand for spaces, which `chars` does not count.
    let n = chars;
    for (let i = 0; i + 1 < rows.length && n > (rows[i] as string).length; i++) {
      n -= (rows[i] as string).length - 1;
    }
    stripLine = chars >= lineLength(rows) ? full : full.slice(0, Math.max(0, n));
  }
  return stripLine;
}

/** The words as one line in the strip at the top (see `PROMPT_STRIP`); `banded`: the HUD has its own band. */
export function drawPromptStrip(
  r: Renderer,
  rows: readonly string[],
  chars: number,
  banded: boolean,
): void {
  const y = banded ? PROMPT_STRIP.yBand : PROMPT_STRIP.yOverlay;
  r.rect(0, y, WORLD_W, PROMPT_STRIP.h, GOLD.dark);
  r.rect(0, y + 1, WORLD_W, PROMPT_STRIP.h - 2, DUSK.dark);
  const line = stripLineOf(rows, chars);
  r.text(line, WORLD_W / 2, y + (stripText.font === 'ui' ? 3 : 4), stripText);
}

/** The card strip is over his row and the words have moved to the top. */
export function promptOnTop(w: World): boolean {
  const v = mirageView(w);
  return cardShown(w) && v.rows.length > 0 && v.showing !== 'correction';
}

function draw(w: World, r: Renderer): void {
  const v = mirageView(w);
  if (promptOnTop(w)) {
    drawMirageRow(r, v.pose, v.frame, NO_ROWS);
    drawPromptStrip(r, v.rows, v.chars, hudLayout().topBand);
  } else {
    drawMirageRow(r, v.pose, v.frame, v.rows, v.chars);
  }
}

export const mirageModule: GameModule = {
  name: 'mirage',
  init,
  systems: [{ name: 'mirage', update }],
  layers: [{ name: 'mirage', z: 50, draw }],
};
