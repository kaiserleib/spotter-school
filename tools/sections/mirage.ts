import '../../src/art';
import { createSolver, windHold } from '../../src/ballistics';
import { DEFAULT_RIFLE } from '../../src/content/loads';
import { MIRAGE_LINES, wrapLine } from '../../src/content/mirage';
import { createRng } from '../../src/engine/rng';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK } from '../../src/gfx/palette';
import {
  BUBBLE_RECT,
  correctionRows,
  drawMirageRow,
  mirageModule,
  mirageView,
  moodRows,
  promptText,
  type MiragePose,
} from '../../src/game/mirage';
import { roundToClick } from '../../src/optics';
import type {
  AngleUnit,
  Grade,
  MirageMood,
  MissCause,
  Question,
  QuestionKind,
  Rifle,
  Said,
  StepKind,
  Truth,
  UnitSystem,
} from '../../src/sim/types';
import { createWorld, emptySaid, emptyTruth } from '../../src/sim/world';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

// His row of the string screen (y 214–250), with a pixel of margin above and below.
const TOP = BUBBLE_RECT.y - 2;
const W = 240;
const H = BUBBLE_RECT.h + 4;

const rifle = (system: UnitSystem, unit: AngleUnit): Rifle => ({
  ...DEFAULT_RIFLE,
  system,
  scope: { unit, plane: 'ffp', pattern: unit === 'mil' ? 'miltree' : 'moatree' },
});
const MIL = rifle('imperial', 'mil');
const MOA = rifle('imperial', 'moa');
const METRIC = rifle('metric', 'mil');
const METRIC_MOA = rifle('metric', 'moa');

const STEPS: Readonly<Record<QuestionKind, StepKind[]>> = {
  dope: ['elev'],
  windDope: ['windTyped'],
  read: ['reading'],
  mill: ['range'],
  clock: ['clockValue', 'clockHold'],
  call: ['windTyped'],
  whole: ['range', 'windHold'],
  hunt: ['range', 'hold'],
};

function question(kind: QuestionKind, over: Partial<Question> = {}): Question {
  const gauge = kind === 'dope' || kind === 'windDope' || kind === 'call';
  return {
    kind,
    items: [0],
    steps: STEPS[kind],
    plate: gauge ? null : 'ipsc',
    shape: gauge ? 'bar' : 'ipsc',
    sizeW: 0,
    sizeH: 0,
    plateW: 1,
    plateH: 1,
    range: 600,
    rangeShown: gauge,
    wind: null,
    dim: 'h',
    zoom: 1,
    animal: null,
    facing: 1,
    ...over,
  };
}

function miss(
  cause: MissCause,
  truth: Partial<Truth>,
  said: Partial<Said>,
  impact?: { x?: number; y?: number },
): Grade {
  return {
    right: false,
    items: [{ item: 0, right: false }],
    cause,
    flown: impact !== undefined,
    impactX: impact?.x ?? 0,
    impactY: impact?.y ?? 0,
    hit: false,
    body: false,
    truth: { ...emptyTruth(), ...truth },
    said: { ...emptySaid(), ...said },
  };
}

function cell(name: string, zoom: number): { card: HTMLElement; r: CanvasRenderer } {
  const { canvas, ctx } = pixelCanvas(W, H, zoom);
  const r = new CanvasRenderer(ctx);
  r.offsetY = -TOP;
  r.rect(0, TOP, W, H, DUSK.outline);
  return { card: el('div', { class: 'card' }, el('h3', { text: name }), canvas), r };
}

function still(
  grid: HTMLElement,
  zoom: number,
  name: string,
  text: string | readonly string[],
  pose: MiragePose = 'idle',
  frame = 0,
): void {
  const { card, r } = cell(name, zoom);
  drawMirageRow(r, pose, frame, typeof text === 'string' ? wrapLine(text) : text);
  grid.append(card);
}

registerGallerySection('Mirage at the line', (root, g) => {
  root.append(
    el('p', {
      class: 'label',
      text: "Mirage's row of the string screen (y 214–250). First a live run of the events a string sends; then every prompt, corrections at ordinary and at the longest values, and a line for each mood.",
    }),
  );

  // --- Live: the module on a world, with the shot's and the director's events sent by hand.
  const solver = createSolver(DEFAULT_RIFLE);
  const elev = (range: number): number => roundToClick(solver.at(range).elev, 'mil');
  const hold = (range: number, speed: number, clock: number): number =>
    roundToClick(windHold(solver, range, speed, clock), 'mil');

  {
    const w = createWorld({ seed: 'gallery' });
    mirageModule.init?.(w);
    const system = mirageModule.systems?.[0];
    const layer = mirageModule.layers?.[0];
    const whole = question('whole', { range: 585, wind: { speed: 8, clock: 9 } });
    const dope = question('dope', { range: 600 });
    const ask = (q: Question, index: number): void => {
      w.shot.q = q;
      w.events.emit('stepAsked', { step: q.steps[index] as StepKind, index });
    };
    const graded = (grade: Grade): void => {
      w.shot.grade = grade;
      w.events.emit('questionGraded', {
        kind: (w.shot.q as Question).kind,
        right: grade.right,
        cause: grade.cause,
        items: grade.items,
        flown: grade.flown,
      });
    };
    const lowBy = elev(520) - elev(585);
    const script: readonly (readonly [number, string, () => void])[] = [
      [3.5, 'mirageSays open', () => w.events.emit('mirageSays', { mood: 'open' })],
      [2.5, 'stepAsked: dope', () => ask(dope, 0)],
      [
        1.5,
        'questionGraded right + praise',
        () => {
          graded({ ...miss('elev', {}, {}, {}), right: true, cause: null, hit: true });
          w.events.emit('mirageSays', { mood: 'praise' });
        },
      ],
      [2.5, 'stepAsked: whole, range', () => ask(whole, 0)],
      [
        3,
        'mirageSays peek (over the question)',
        () => w.events.emit('mirageSays', { mood: 'peek' }),
      ],
      [2.5, 'stepAsked: whole, hold', () => ask(whole, 1)],
      [
        4.5,
        'questionGraded wrong + correct',
        () => {
          graded(miss('range', { range: 585 }, { range: 520 }, { y: lowBy }));
          w.events.emit('mirageSays', { mood: 'correct' });
        },
      ],
      [3, 'mirageSays strike 2', () => w.events.emit('mirageSays', { mood: 'strike', n: 2 })],
    ];
    const { card, r } = cell('live', g.zoom);
    const caption = el('p', { class: 'label' });
    card.append(caption);
    root.append(el('div', { class: 'grid' }, card));
    let at = -1;
    let left = 0;
    g.animate((dt) => {
      const step = Math.min(dt, 0.1);
      left -= step;
      if (left <= 0) {
        at = (at + 1) % script.length;
        const [wait, name, run] = script[at] as (typeof script)[number];
        left = wait;
        caption.textContent = name;
        run();
      }
      w.tick++;
      w.time += step;
      system?.update(w, step);
      r.rect(0, TOP, W, H, DUSK.outline);
      layer?.draw(w, r, 0);
      void mirageView(w);
    });
  }

  // --- Prompts.
  root.append(el('h3', { text: 'Prompts: every kind and step' }));
  const prompts = el('div', { class: 'grid' });
  const ask: readonly (readonly [string, Question, number, Rifle])[] = [
    ['dope', question('dope'), 0, MIL],
    ['windDope', question('windDope', { range: 700, wind: { speed: 10, clock: 3 } }), 0, MIL],
    ['read, tall', question('read'), 0, MIL],
    ['read, wide', question('read', { dim: 'w' }), 0, MIL],
    ['mill', question('mill'), 0, MIL],
    ['mill, longest', question('mill', { plate: 'ipsc66' }), 0, MIL],
    ['mill, metric', question('mill', { plate: 'diamond6', shape: 'diamond' }), 0, METRIC],
    ['clock, value', question('clock', { wind: { speed: 10, clock: 4 } }), 0, MIL],
    ['clock, hold', question('clock', { wind: { speed: 10, clock: 4 } }), 1, MIL],
    ['call', question('call', { wind: { speed: 8, clock: 4 } }), 0, MIL],
    ['call, longest', question('call', { range: 1000, wind: { speed: 20, clock: 11 } }), 0, MIL],
    ['call, metric', question('call', { range: 1000, wind: { speed: 9, clock: 11 } }), 0, METRIC],
    ['whole, range', question('whole', { wind: { speed: 8, clock: 9 } }), 0, MIL],
    ['whole, hold', question('whole', { wind: { speed: 8, clock: 9 } }), 1, MIL],
    ['whole, hold, metric', question('whole', { wind: { speed: 9, clock: 11 } }), 1, METRIC],
  ];
  for (const [name, q, step, rf] of ask) still(prompts, g.zoom, name, promptText(q, step, rf));
  root.append(prompts);

  // --- Corrections.
  root.append(el('h3', { text: 'Corrections: ordinary misses, then the longest numbers' }));
  const corrections = el('div', { class: 'grid' });
  const e6 = elev(600);
  const e10 = elev(1000);
  const h7 = hold(700, 10, 3);
  const h10 = hold(1000, 20, 9);
  const far = { speed: 20, clock: 9 };
  const cases: readonly (readonly [string, Question, Grade, Rifle])[] = [
    ['range', question('mill', { range: 585 }), miss('range', { range: 585 }, { range: 520 }), MIL],
    [
      'range, flown',
      question('whole', { range: 585, wind: { speed: 8, clock: 9 } }),
      miss('range', { range: 585 }, { range: 520 }, { y: elev(520) - elev(585) }),
      MIL,
    ],
    ['elev', question('dope'), miss('elev', { elev: e6 }, { elev: e6 - 0.3 }, { y: -0.3 }), MIL],
    [
      'wind',
      question('call', { range: 700, wind: { speed: 10, clock: 3 } }),
      miss('wind', { wind: h7 }, { wind: h7 / 2 }, { x: -h7 / 2 }),
      MIL,
    ],
    [
      'windSide',
      question('call', { range: 700, wind: { speed: 10, clock: 3 } }),
      miss('windSide', { wind: h7 }, { wind: -h7 }, { x: -2 * h7 }),
      MIL,
    ],
    ['reading', question('read'), miss('reading', { reading: 1.42 }, { reading: 1.2 }), MIL],
    [
      'clockValue',
      question('clock', { wind: { speed: 10, clock: 4 } }),
      miss('clockValue', { clockValue: 2 }, { clockValue: 3 }),
      MIL,
    ],
    [
      'clockHold',
      question('clock', { wind: { speed: 10, clock: 4 } }),
      miss('clockHold', { clockHold: 1 }, { clockHold: -1 }),
      MIL,
    ],
    ['time', question('call'), miss('time', {}, {}), MIL],
    [
      'longest: range',
      question('mill', { range: 1000 }),
      miss('range', { range: 1000 }, { range: 1250 }),
      MIL,
    ],
    [
      'longest: range, flown, MOA',
      question('whole', { range: 1000, wind: far }),
      miss('range', { range: 1000 }, { range: 1150 }, { y: -e10 }),
      MOA,
    ],
    [
      'longest: elev, MOA',
      question('dope', { range: 1000 }),
      miss('elev', { elev: e10 }, { elev: e10 * 2 }, { y: e10 }),
      MOA,
    ],
    [
      'longest: wind, MOA',
      question('call', { range: 1000, wind: far }),
      miss('wind', { wind: h10 }, { wind: h10 * 2 }, { x: h10 }),
      MOA,
    ],
    [
      'longest: windSide, metric MOA',
      question('call', { range: 1000, wind: { speed: 9, clock: 11 } }),
      miss('windSide', { wind: h10 }, { wind: -h10 }, { x: -2 * h10 }),
      METRIC_MOA,
    ],
    [
      'longest: reading, MOA',
      question('read'),
      miss('reading', { reading: 3.19 }, { reading: 12.25 }),
      MOA,
    ],
  ];
  for (const [name, q, grade, rf] of cases) {
    // Three seeds: three of the cause's templates, most of the time.
    for (const seed of [1, 2, 3]) {
      still(
        corrections,
        g.zoom,
        `${name} #${seed}`,
        correctionRows(q, grade, rf, createRng(`${name}${seed}`), []),
        'talk',
        1,
      );
    }
  }
  root.append(corrections);

  // --- Moods.
  root.append(el('h3', { text: 'Moods: the first line of each, and the pose that goes with it' }));
  const moods = el('div', { class: 'grid' });
  const posed: Readonly<Partial<Record<MirageMood, MiragePose>>> = { cease: 'point' };
  for (const mood of Object.keys(MIRAGE_LINES) as MirageMood[]) {
    const rows = moodRows(mood, 2, { unit: 9, kind: 'test' }, createRng(mood), new Map());
    still(moods, g.zoom, mood, rows, posed[mood] ?? 'talk', 1);
  }
  still(moods, g.zoom, 'a hit: nod', 'IPSC, 18×30 IN. HOW FAR?', 'nod', 1);
  still(moods, g.zoom, 'a miss: wince', 'IPSC, 18×30 IN. HOW FAR?', 'wince', 0);
  still(moods, g.zoom, 'idle: glance', '600 YD. YOUR ELEVATION?', 'idle', 2);
  still(moods, g.zoom, 'nothing said yet', [], 'idle', 0);
  root.append(moods);
});
