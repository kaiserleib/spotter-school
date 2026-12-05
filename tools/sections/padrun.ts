import '../../src/art';
import { DEFAULT_RIFLE } from '../../src/content/loads';
import { TIMING } from '../../src/content/timing';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { DUSK } from '../../src/gfx/palette';
import { cmdAt, padModule } from '../../src/game/pad';
import { stageShot, type Fixture } from '../../src/game/pad/fixtures';
import type { AngleUnit, LessonKind, UnitSystem } from '../../src/sim/types';
import { createWorld, type DrawLayer, type World } from '../../src/sim/world';
import { editEntry, ENTRY_LINE_Y } from '../../src/ui/pad';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

// The pad and entry line as the pad module draws them, for every step and wait. The shot
// states are set by hand (`src/game/pad/fixtures.ts`); the numbers come from the solver.

const TOP = ENTRY_LINE_Y - 2;
const H = 400 - TOP;
const PAST = TIMING.feedbackWrongMin + 0.5;

interface Card {
  name: string;
  f: Fixture;
  lesson?: LessonKind;
  unit?: AngleUnit;
  system?: UnitSystem;
  /** Taps are run through `cmdAt`, and digits edit the entry, so the pressed look shows. */
  live?: boolean;
}

/** The truth of the same question, to say something a little off. */
function truthOf(c: Card): World['shot']['truth'] {
  const w = make(c);
  stageShot(w, { ...c.f, phase: 'ask' });
  return w.shot.truth;
}

function make(c: Card): World {
  const unit = c.unit ?? 'mil';
  const system = c.system ?? 'imperial';
  const w = createWorld({
    lessonId: `u1-${c.lesson ?? 'test'}`,
    rifle: {
      ...DEFAULT_RIFLE,
      system,
      ...(system === 'metric' ? { mv: 826, sightHeight: 5, temp: 15, pressure: 1013 } : {}),
      scope: { unit, plane: 'ffp', pattern: unit === 'mil' ? 'miltree' : 'moatree' },
    },
  });
  padModule.init?.(w);
  return w;
}

const CALL = { speed: 10, clock: 3 };
const CARDS: Card[] = [
  { name: 'elev: typing (tap the keys)', f: { kind: 'dope', entry: '4.' }, live: true },
  { name: 'windTyped: side L (tap L/R)', f: { kind: 'call', entry: '0.8', side: -1 }, live: true },
  { name: 'reading: empty', f: { kind: 'read' } },
  { name: 'range: no point', f: { kind: 'mill', entry: '585' } },
  { name: 'clockValue', f: { kind: 'clock' }, live: true },
  { name: 'clockHold', f: { kind: 'clock', step: 1 } },
  { name: 'windHold: SEND', f: { kind: 'whole', step: 1 } },
  { name: 'elev in a peek string: CARD live', f: { kind: 'dope', entry: '12' }, lesson: 'peek' },
  { name: 'elev in an open string: CARD dead', f: { kind: 'dope', entry: '12' }, lesson: 'open' },
  { name: 'elev, MOA', f: { kind: 'dope', entry: '14.25' }, unit: 'moa' },
  { name: 'range, metres', f: { kind: 'mill', entry: '540' }, system: 'metric' },
  { name: 'idle', f: { kind: 'dope', phase: 'idle' } },
  { name: 'flight: what was said', f: { kind: 'dope', phase: 'flight' } },
  { name: 'feedback, right', f: { kind: 'dope', phase: 'feedback', phaseT: 0.5 } },
  {
    name: 'feedback, wrong range, before the minimum',
    f: { kind: 'mill', range: 585, phase: 'feedback', cause: 'range', said: { range: 520 } },
  },
  {
    name: 'feedback, wrong range: NEXT',
    f: {
      kind: 'mill',
      range: 585,
      phase: 'feedback',
      cause: 'range',
      said: { range: 520 },
      phaseT: PAST,
    },
    live: true,
  },
  {
    name: 'feedback, wrong side: NEXT',
    f: { kind: 'call', wind: CALL, phase: 'feedback', cause: 'windSide', phaseT: PAST },
  },
  {
    name: 'feedback, wrong hold, MOA (the unit gives way)',
    f: {
      kind: 'call',
      range: 900,
      wind: { speed: 18, clock: 9 },
      phase: 'feedback',
      cause: 'wind',
      phaseT: PAST,
    },
    unit: 'moa',
  },
  {
    name: 'feedback, wrong elevation, MOA',
    f: { kind: 'dope', range: 900, phase: 'feedback', cause: 'elev', phaseT: PAST },
    unit: 'moa',
  },
  {
    name: 'feedback, wrong reading',
    f: { kind: 'read', phase: 'feedback', cause: 'reading', phaseT: PAST },
  },
  {
    name: 'feedback, wrong clock value',
    f: {
      kind: 'clock',
      wind: { speed: 8, clock: 4 },
      phase: 'feedback',
      cause: 'clockValue',
      said: { clockValue: 1 },
      phaseT: PAST,
    },
  },
  {
    name: 'feedback, wrong clock hold',
    f: {
      kind: 'clock',
      wind: { speed: 8, clock: 4 },
      phase: 'feedback',
      step: 1,
      cause: 'clockHold',
      said: { clockValue: 2, clockHold: -1 },
      phaseT: PAST,
    },
  },
  {
    name: 'feedback, whole shot, ranged wrong',
    f: {
      kind: 'whole',
      range: 585,
      phase: 'feedback',
      step: 1,
      cause: 'range',
      said: { range: 520, wind: 0.5 },
      phaseT: PAST,
    },
  },
  {
    name: 'feedback, whole shot, wrong hold',
    f: {
      kind: 'whole',
      range: 585,
      phase: 'feedback',
      step: 1,
      cause: 'wind',
      said: { range: 585, wind: -0.3 },
      phaseT: PAST,
    },
  },
];

/** Fills in what was said where a card leaves it out: right, or off by a plain amount. */
function fill(c: Card): Fixture {
  const f = c.f;
  if (f.said || (f.phase !== 'flight' && f.phase !== 'feedback')) return f;
  const t = truthOf(c);
  const off = f.cause ? 1 : 0;
  return {
    ...f,
    said: {
      elev: t.elev + off * 0.6,
      wind: f.cause === 'windSide' ? -t.wind : t.wind * (1 + off * 0.5),
      reading: t.reading * (1 + off * 0.25),
      range: t.range,
    },
  };
}

registerGallerySection('Pad (in a string)', (root, g) => {
  const layer = (padModule.layers as readonly DrawLayer[])[0] as DrawLayer;
  const grid = el('div', { class: 'grid' });
  const views = CARDS.map((card) => {
    const w = make(card);
    stageShot(w, fill(card));
    const c = pixelCanvas(240, H, Math.min(g.zoom, 2), DUSK.dark);
    const r = new CanvasRenderer(c.ctx);
    r.offsetY = -TOP;
    const said = el('p', { text: card.live ? 'cmdAt: tap a key' : '' });
    if (card.live) {
      c.canvas.addEventListener('pointerdown', (e) => {
        const b = c.canvas.getBoundingClientRect();
        const x = ((e.clientX - b.left) / b.width) * 240;
        const y = ((e.clientY - b.top) / b.height) * H + TOP;
        const cmd = cmdAt(w, x, y);
        said.textContent = `cmdAt: ${cmd ?? 'null'}`;
        if (!cmd) return;
        // A stand-in for the shot module: just enough to see the keys answer.
        const shot = w.shot;
        const step = shot.q?.steps[shot.step];
        if (cmd === 'left' || cmd === 'right') {
          shot.side = cmd === 'left' ? -1 : 1;
          w.events.emit('entryChanged', { text: shot.entry, side: shot.side });
        } else if (cmd === 'enter' && step) {
          w.events.emit('stepAnswered', { step, value: Number(shot.entry) });
        } else if (cmd.startsWith('opt') && step) {
          w.events.emit('stepAnswered', { step, value: Number(cmd.charAt(3)) });
        } else if (cmd === 'zoom') {
          w.input.cmd = 'zoom';
          shot.zoom = shot.zoom === 1 ? 2 : 1;
          w.events.emit('zoomChanged', { zoom: shot.zoom });
          w.input.cmd = null;
        } else {
          const text = editEntry(shot.entry, cmd, { decimals: step === 'range' ? 0 : 2 });
          if (text !== shot.entry) {
            shot.entry = text;
            w.events.emit('entryChanged', { text, side: shot.side });
          }
        }
      });
    }
    grid.append(el('div', { class: 'card' }, el('h3', { text: card.name }), c.canvas, said));
    return { w, c, r };
  });
  root.append(grid);

  g.animate((dt) => {
    for (const v of views) {
      v.w.time += dt;
      v.c.ctx.fillStyle = DUSK.dark;
      v.c.ctx.fillRect(0, 0, 240, H);
      layer.draw(v.w, v.r, 0);
    }
  });
});
