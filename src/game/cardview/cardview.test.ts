import { describe, expect, it } from 'vitest';
import { MATCH_ID, REVIEW_ID } from '../../content/course';
import { CARD_RANGES } from '../../content/items';
import { CARD_STRIP, cardRows, drawCardStrip, type CardStripPage } from '../../gfx/dopecard';
import type { Renderer, TextOpts } from '../../gfx/renderer';
import type { Grade, Question, QuestionKind, ShotPhase } from '../../sim/types';
import { createWorld, emptySaid, emptyTruth, type World } from '../../sim/world';
import {
  CARD_SLIDE_TIME,
  cardPage,
  cardRingRange,
  cardShown,
  cardviewModule,
  slideLift,
} from './index';

type Call =
  | { op: 'rect'; x: number; y: number; w: number; h: number; color: string }
  | { op: 'text'; str: string; x: number; y: number; align: string | undefined }
  | { op: 'sprite'; id: string; x: number; y: number };

function fake() {
  const calls: Call[] = [];
  const r = {
    hi: null,
    ctx: null as unknown as CanvasRenderingContext2D,
    width: 240,
    height: 400,
    offsetY: 0,
    shakeX: 0,
    shakeY: 0,
    circle() {},
    sprite(id: string, x: number, y: number) {
      calls.push({ op: 'sprite', id, x, y });
    },
    rect(x: number, y: number, w: number, h: number, color: string) {
      calls.push({ op: 'rect', x, y, w, h, color });
    },
    text(str: string, x: number, y: number, o?: TextOpts) {
      calls.push({ op: 'text', str, x, y, align: o?.align });
    },
  } satisfies Renderer;
  return { r, calls };
}

const layer = cardviewModule.layers![0]!;

/** A string with a question already behind it (`fresh`: before the first one). */
function world(lessonId: string, fresh = false): World {
  const w = createWorld({ lessonId });
  if (!fresh) w.shot.q = question('dope');
  cardviewModule.init?.(w);
  return w;
}

function question(kind: QuestionKind, range = 450, rangeShown = false): Question {
  return {
    kind,
    items: [0],
    steps: [],
    plate: null,
    shape: 'bar',
    sizeW: 0,
    sizeH: 0,
    plateW: 1,
    plateH: 1,
    range,
    rangeShown,
    wind: null,
    dim: 'h',
    zoom: 1,
    animal: null,
    facing: 1,
  } as Question;
}

function ask(w: World, q: Question, phase: ShotPhase = 'ask'): void {
  w.shot.q = q;
  w.shot.phase = phase;
}

function grade(w: World, right: boolean): void {
  const g: Grade = {
    right,
    items: [],
    cause: right ? null : 'elev',
    flown: true,
    impactX: 0,
    impactY: 0,
    hit: right,
    body: false,
    truth: emptyTruth(),
    said: emptySaid(),
  };
  w.shot.grade = g;
  w.shot.phase = 'feedback';
}

function drawn(w: World): Call[] {
  const f = fake();
  layer.draw(w, f.r, 0);
  return f.calls;
}

/** What the widget draws for a page, to compare the layer's output against. */
function strip(w: World, page: CardStripPage, highlightRange: number | null, y?: number): Call[] {
  const f = fake();
  drawCardStrip(f.r, page, {
    rows: cardRows(w.solver, 100, 1000, 100),
    system: w.rifle.system,
    unit: w.rifle.scope.unit,
    highlightRange,
    y,
  });
  return f.calls;
}

/** Top of the strip's paper: the first rect the widget draws. */
function stripY(calls: Call[]): number | null {
  const c = calls[0];
  return c && c.op === 'rect' ? c.y : null;
}

function toggle(w: World, open: boolean): void {
  w.lesson.cardOpen = open;
  w.events.emit('cardToggled', { open, peek: open });
}

describe('cardPage', () => {
  it('follows the unit', () => {
    const want: Record<number, CardStripPage> = {
      1: 'dope',
      2: 'dope',
      3: 'formula',
      4: 'formula',
      5: 'formula',
      6: 'clock',
      7: 'dope',
      8: 'dope',
      9: 'dope',
    };
    for (let n = 1; n <= 9; n++) {
      for (const kind of ['open', 'peek', 'test']) {
        expect(cardPage(world(`u${n}-${kind}`)), `u${n}-${kind}`).toBe(want[n]);
      }
    }
    expect(cardPage(world(MATCH_ID))).toBe('dope');
  });

  it('ignores the question kind outside Cold Bore', () => {
    const w = world('u1-open');
    ask(w, question('clock'));
    expect(cardPage(w)).toBe('dope');
  });

  it('follows the question in Cold Bore', () => {
    const w = world(REVIEW_ID);
    expect(w.lesson.spec.unit).toBe(0);
    expect(cardPage(w)).toBe('dope');
    const want: Record<QuestionKind, CardStripPage> = {
      dope: 'dope',
      windDope: 'dope',
      read: 'formula',
      mill: 'formula',
      clock: 'clock',
      call: 'dope',
      whole: 'dope',
      hunt: 'dope',
    };
    for (const kind of Object.keys(want) as QuestionKind[]) {
      ask(w, question(kind));
      expect(cardPage(w), kind).toBe(want[kind]);
    }
  });
});

describe('the ring', () => {
  it('is on the stated range when it is one of the hundreds', () => {
    const w = world('u1-open');
    expect(cardRingRange(w)).toBeNull();
    for (const range of CARD_RANGES) {
      ask(w, question('dope', range, true));
      expect(cardRingRange(w)).toBe(range);
    }
  });

  it('is absent for a range that is asked, off the card, or over', () => {
    const w = world('u1-open');
    ask(w, question('whole', 600, false));
    expect(cardRingRange(w)).toBeNull();
    ask(w, question('call', 450, true));
    expect(cardRingRange(w)).toBeNull();
    ask(w, question('dope', 600, true), 'idle');
    expect(cardRingRange(w)).toBeNull();
  });

  it('is drawn on the dope page', () => {
    const w = world('u1-open');
    ask(w, question('dope', 600, true));
    expect(drawn(w)).toEqual(strip(w, 'dope', 600));
    expect(drawn(w)).not.toEqual(strip(w, 'dope', null));
    ask(w, question('dope', 300, true));
    expect(drawn(w)).toEqual(strip(w, 'dope', 300));
  });

  it('is never drawn on another page', () => {
    const w = world(REVIEW_ID);
    toggle(w, true);
    w.time = 1;
    ask(w, question('clock', 600, true));
    expect(drawn(w)).toEqual(strip(w, 'clock', null));
  });
});

describe('the layer', () => {
  it('sits at z 60 and the module has no systems', () => {
    expect(layer.z).toBe(60);
    expect(cardviewModule.systems).toBeUndefined();
  });

  it('draws each page in place when the string starts with the card open', () => {
    expect(drawn(world('u1-open'))).toEqual(strip(world('u1-open'), 'dope', null));
    expect(drawn(world('u4-open'))).toEqual(strip(world('u4-open'), 'formula', null));
    expect(drawn(world('u6-open'))).toEqual(strip(world('u6-open'), 'clock', null));
    expect(stripY(drawn(world('u1-open')))).toBe(CARD_STRIP.y);
  });

  it('waits for the first question, then slides in: the opening line has the row', () => {
    const w = world('u1-open', true);
    expect(w.lesson.cardOpen).toBe(true);
    expect(cardShown(w)).toBe(false);
    w.time = 3;
    expect(drawn(w)).toEqual([]);
    ask(w, question('dope', 600, true));
    expect(cardShown(w)).toBe(true);
    expect(drawn(w)).toEqual([]);
    w.time = 3 + CARD_SLIDE_TIME;
    expect(stripY(drawn(w))).toBe(CARD_STRIP.y);
  });

  it('draws nothing when the card is shut', () => {
    for (const id of ['u1-peek', 'u1-test', REVIEW_ID, MATCH_ID]) {
      const w = world(id);
      expect(w.lesson.cardOpen).toBe(false);
      expect(drawn(w), id).toEqual([]);
      w.time = 5;
      expect(drawn(w), id).toEqual([]);
    }
  });

  it('hides during a wrong feedback and not during a right one', () => {
    const w = world('u1-open');
    ask(w, question('dope', 600, true));
    w.time = 3;
    grade(w, true);
    expect(cardShown(w)).toBe(true);
    expect(drawn(w)).toEqual(strip(w, 'dope', 600));

    grade(w, false);
    expect(cardShown(w)).toBe(false);
    drawn(w);
    w.time += CARD_SLIDE_TIME;
    expect(drawn(w)).toEqual([]);
    w.time += 2;
    expect(drawn(w)).toEqual([]);

    // The next question: it comes back down.
    w.shot.phase = 'ask';
    drawn(w);
    w.time += CARD_SLIDE_TIME;
    expect(drawn(w)).toEqual(strip(w, 'dope', 600));
  });

  it('stays away when the card is opened during a correction', () => {
    const w = world('u1-peek');
    w.time = 3;
    ask(w, question('dope', 600, true));
    grade(w, false);
    toggle(w, true);
    w.time += CARD_SLIDE_TIME / 2;
    expect(drawn(w)).toEqual([]);
  });

  it('does not allocate rows per frame', () => {
    const w = world('u1-open');
    let asked = 0;
    const at = w.solver.at;
    w.solver.at = (range) => {
      asked++;
      return at(range);
    };
    drawn(w);
    drawn(w);
    expect(asked).toBe(0);
  });
});

describe('the slide', () => {
  it('eases from fully away to rest when opening, and back when closing', () => {
    expect(slideLift(0, true)).toBe(CARD_STRIP.h);
    expect(slideLift(CARD_SLIDE_TIME, true)).toBe(0);
    expect(slideLift(99, true)).toBe(0);
    expect(slideLift(0, false)).toBe(0);
    expect(slideLift(CARD_SLIDE_TIME, false)).toBe(CARD_STRIP.h);
    let last: number = CARD_STRIP.h;
    for (let i = 1; i <= 10; i++) {
      const lift = slideLift((i / 10) * CARD_SLIDE_TIME, true);
      expect(lift).toBeLessThanOrEqual(last);
      last = lift;
    }
  });

  it('comes down from under the scope on cardToggled open', () => {
    const w = world('u1-peek');
    w.time = 2;
    toggle(w, true);
    // Fully away at the instant it opens: nothing of it is below the scope yet.
    expect(drawn(w)).toEqual([]);

    w.time = 2 + CARD_SLIDE_TIME / 2;
    const mid = stripY(drawn(w))!;
    expect(mid).toBe(CARD_STRIP.y - slideLift(CARD_SLIDE_TIME / 2, true));
    expect(mid).toBeLessThan(CARD_STRIP.y);
    expect(mid).toBeGreaterThan(CARD_STRIP.y - CARD_STRIP.h);
    expect(drawn(w)).toEqual(strip(w, 'dope', null, mid));

    w.time = 2 + CARD_SLIDE_TIME;
    expect(stripY(drawn(w))).toBe(CARD_STRIP.y);
    w.time = 9;
    expect(stripY(drawn(w))).toBe(CARD_STRIP.y);
  });

  it('times the slide from the event, not from the next frame', () => {
    const w = world('u1-peek');
    w.time = 2;
    toggle(w, true);
    w.time = 2 + CARD_SLIDE_TIME;
    expect(stripY(drawn(w))).toBe(CARD_STRIP.y);
  });

  it('goes back up on close, then draws nothing', () => {
    const w = world('u1-peek');
    toggle(w, true);
    w.time = 1;
    drawn(w);
    toggle(w, false);
    w.time = 1 + CARD_SLIDE_TIME / 2;
    expect(stripY(drawn(w))).toBe(CARD_STRIP.y - slideLift(CARD_SLIDE_TIME / 2, false));
    w.time = 1 + CARD_SLIDE_TIME;
    expect(drawn(w)).toEqual([]);
  });

  it('slides when the flag changes with no event', () => {
    const w = world('u1-peek');
    w.time = 4;
    drawn(w);
    w.lesson.cardOpen = true;
    expect(drawn(w)).toEqual([]);
    w.time = 4 + CARD_SLIDE_TIME / 2;
    expect(stripY(drawn(w))).toBe(CARD_STRIP.y - slideLift(CARD_SLIDE_TIME / 2, true));
  });

  it('turns round from where it is', () => {
    const w = world('u1-peek');
    w.time = 1;
    toggle(w, true);
    w.time = 1 + CARD_SLIDE_TIME * 0.75;
    const before = stripY(drawn(w))!;
    toggle(w, false);
    const after = stripY(drawn(w))!;
    expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
  });
});
