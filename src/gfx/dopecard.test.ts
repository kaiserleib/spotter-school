import { describe, expect, it } from 'vitest';
import { clockFactor, createSolver, type Solver, type TrajectoryPoint } from '../ballistics';
import { CLOCK_VALUES, REF_WIND } from '../content/grading';
import { CARD_RANGES } from '../content/items';
import { DEFAULT_RIFLE } from '../content/loads';
import { PLATES } from '../content/plates';
import { formatAngle, formatElev, millConstant, roundToClick } from '../optics';
import { CONFIRM_LINE, dopeCardHtml, escapeHtml } from '../print';
import type { AngleUnit, Rifle, UnitSystem } from '../sim/types';
import {
  CARD_HEADER_H,
  CARD_ROW_H,
  CARD_STRIP,
  CARD_TABLE_W,
  CLOCK_HOUR_GROUPS,
  cardRows,
  cardTableHeight,
  drawCardStrip,
  drawCardTable,
  formulaText,
  type CardStripPage,
} from './dopecard';
import { measure } from './font';
import { PAPER, RUST, STRENGTH_TINTS } from './palette';
import type { Renderer } from './renderer';

function rifle(system: UnitSystem, unit: AngleUnit, patch: Partial<Rifle> = {}): Rifle {
  return {
    ...DEFAULT_RIFLE,
    system,
    scope: { unit, plane: 'ffp', pattern: unit === 'mil' ? 'miltree' : 'moatree' },
    ...patch,
  };
}

/** A made-up bullet: simple functions of the range, so expectations come from the fake itself. */
function fakePoint(range: number): TrajectoryPoint {
  return {
    range,
    drop: -(range * range) / 2500 + 0.04,
    elev: range / 100 - 1.03,
    windRef: range / 480,
    windRefLinear: range / 100,
    vel: 2710.4 - range * 1.26,
    energy: 2283.6 - range * 1.51,
    tof: range / 1900 + 0.004,
  };
}

function fakeSolver(r: Rifle): Solver {
  return {
    rifle: r,
    at: fakePoint,
    table: (from, to, step) => {
      const out: TrajectoryPoint[] = [];
      for (let x = from; x <= to; x += step) out.push(fakePoint(x));
      return out;
    },
    maxRange: 1200,
  };
}

interface Call {
  op: 'rect' | 'text' | 'sprite' | 'circle';
  x: number;
  y: number;
  w?: number;
  h?: number;
  color?: string;
  str?: string;
  id?: string;
}

function recorder(): { r: Renderer; calls: Call[] } {
  const calls: Call[] = [];
  const r: Renderer = {
    hi: null,
    ctx: null as unknown as CanvasRenderingContext2D,
    width: 240,
    height: 400,
    offsetY: 0,
    shakeX: 0,
    shakeY: 0,
    sprite: (id, x, y) => void calls.push({ op: 'sprite', id, x, y }),
    rect: (x, y, w, h, color) => void calls.push({ op: 'rect', x, y, w, h, color }),
    text: (str, x, y, opts) => void calls.push({ op: 'text', str, x, y, color: opts?.color }),
    circle: (x, y, _r, color) => void calls.push({ op: 'circle', x, y, color }),
  };
  return { r, calls };
}

const texts = (calls: Call[]): string[] => calls.filter((c) => c.op === 'text').map((c) => c.str!);

describe('cardRows', () => {
  it('lists every step from `from` to `to` inclusive', () => {
    const rows = cardRows(fakeSolver(rifle('imperial', 'mil')), 100, 1000, 100);
    expect(rows.map((r) => r.range)).toEqual(CARD_RANGES);
    expect(cardRows(fakeSolver(rifle('imperial', 'mil')), 100, 1000, 25)).toHaveLength(37);
    expect(cardRows(fakeSolver(rifle('imperial', 'mil')), 100, 1000, 0)).toEqual([]);
  });

  it('a range inside the zero range reads `D`, never a minus or a zero', () => {
    for (const unit of ['mil', 'moa'] as const) {
      const r = rifle('imperial', unit);
      r.zero = 300;
      const solver = createSolver(r);
      const rows = cardRows(solver, 100, 1000, 100);
      for (const row of rows) {
        expect(row.elev, `${unit} ${row.range}`).not.toContain('-');
        const down = row.elevMils < -1e-9;
        expect(row.elev.startsWith('D '), `${unit} ${row.range}`).toBe(down);
        expect(row.elev).toBe(formatElev(solver.at(row.range).elev, unit));
        expect(row.elevMils).toBeCloseTo(roundToClick(solver.at(row.range).elev, unit), 9);
      }
      expect(rows.filter((row) => row.elev.startsWith('D ')).map((row) => row.range)).toEqual([
        100, 200,
      ]);
      expect(rows[2]!.elev).toBe(unit === 'mil' ? '0.0' : '0.00');
      // The strip's column is 21 px with a 1 px ring round the one asked: closed up, it fits.
      for (const row of rows) {
        expect(row.elevStrip).toBe(row.elev.replace(' ', ''));
        expect(measure(row.elevStrip, 'small')).toBeLessThanOrEqual(18);
      }
    }
  });

  it('formats mils to the tenth and imperial numbers to their precision', () => {
    const rows = cardRows(fakeSolver(rifle('imperial', 'mil')), 100, 1000, 100);
    for (const row of rows) {
      const p = fakePoint(row.range);
      expect(row.elev).toMatch(/^-?\d+\.\d$/);
      expect(row.wind).toMatch(/^\d+\.\d$/);
      expect(row.elevMils).toBeCloseTo(roundToClick(p.elev, 'mil'), 9);
      expect(row.windMils).toBeCloseTo(roundToClick(p.windRef, 'mil'), 9);
      expect(Math.abs(Number(row.elev) - p.elev)).toBeLessThanOrEqual(0.05 + 1e-9);
      expect(row.drop).toMatch(/^-?\d+\.\d$/);
      expect(Math.abs(Number(row.drop) - p.drop)).toBeLessThanOrEqual(0.05 + 1e-9);
      expect(row.vel).toBe(String(Math.round(p.vel)));
      expect(row.energy).toBe(String(Math.round(p.energy)));
      expect(row.tof).toMatch(/^\d\.\d\d$/);
      expect(Math.abs(Number(row.tof) - p.tof)).toBeLessThanOrEqual(0.005 + 1e-9);
    }
  });

  it('formats MOA to the quarter minute', () => {
    const rows = cardRows(fakeSolver(rifle('imperial', 'moa')), 100, 1000, 100);
    for (const row of rows) {
      const p = fakePoint(row.range);
      expect(row.elev).toMatch(/^-?\d+\.(00|25|50|75)$/);
      expect(row.wind).toMatch(/^\d+\.(00|25|50|75)$/);
      expect(row.elevMils).toBeCloseTo(roundToClick(p.elev, 'moa'), 9);
      // The string and the number are the same click.
      expect(row.elev === formatAngle(row.elevMils, 'moa') || Number(row.elev) === 0).toBe(true);
      expect(row.wind).toBe(formatAngle(row.windMils, 'moa'));
    }
  });

  it('rounds metric drop to whole centimetres', () => {
    const rows = cardRows(fakeSolver(rifle('metric', 'mil')), 100, 1000, 100);
    for (const row of rows) {
      expect(row.drop).toMatch(/^-?\d+$/);
      expect(Math.abs(Number(row.drop) - fakePoint(row.range).drop)).toBeLessThanOrEqual(0.5);
    }
  });

  it('never shows a negative zero', () => {
    // At 100 the fake's come-up is -0.03 mil and its drop is +0.04: both round to zero.
    const mil = cardRows(fakeSolver(rifle('imperial', 'mil')), 100, 100, 100)[0]!;
    expect(mil.elev).toBe('0.0');
    const moa = cardRows(fakeSolver(rifle('imperial', 'moa')), 100, 100, 100)[0]!;
    expect(moa.elev).toBe('0.00');
    const s = fakeSolver(rifle('metric', 'mil'));
    const low: Solver = { ...s, at: (x) => ({ ...fakePoint(x), drop: -0.2 }) };
    expect(cardRows(low, 100, 100, 100)[0]!.drop).toBe('0');
  });
});

describe('drawCardTable', () => {
  const rows = cardRows(fakeSolver(rifle('imperial', 'mil')), 100, 1000, 100);

  it('draws the header and every cell of every row', () => {
    const { r, calls } = recorder();
    drawCardTable(r, 2, 10, rows);
    const t = texts(calls);
    expect(t.slice(0, 7)).toEqual(['RNG', 'UP', 'WIND', 'DROP', 'VEL', 'ENGY', 'TIME']);
    expect(t).toHaveLength(7 + rows.length * 7);
    for (const row of rows) expect(t).toContain(row.tof);
    expect(calls[0]).toMatchObject({ op: 'rect', x: 2, y: 10, w: CARD_TABLE_W, color: PAPER.base });
    expect(calls[0]!.h).toBe(cardTableHeight(rows.length));
    for (const c of calls) {
      expect(c.x).toBeGreaterThanOrEqual(2);
      expect(c.x).toBeLessThanOrEqual(2 + CARD_TABLE_W);
    }
  });

  it('tints rows by strength and leaves null rows plain', () => {
    const { r, calls } = recorder();
    drawCardTable(r, 0, 0, rows, {
      tints: (range) => (range === 300 ? 4 : range === 500 ? 5 : null),
    });
    const tinted = calls.filter((c) => c.op === 'rect' && c.h === CARD_ROW_H - 1);
    expect(tinted.map((c) => c.color)).toEqual([STRENGTH_TINTS[4], STRENGTH_TINTS[5]]);
    expect(tinted[0]!.y).toBe(CARD_HEADER_H + 2 * CARD_ROW_H);
  });

  it('shows a scrolled window', () => {
    const { r, calls } = recorder();
    drawCardTable(r, 0, 0, rows, { scroll: 3, rows: 4 });
    const ranges = texts(calls).filter((_, i) => i >= 7 && (i - 7) % 7 === 0);
    expect(ranges).toEqual(['400', '500', '600', '700']);
    expect(calls[0]!.h).toBe(cardTableHeight(4));
  });

  it('rings the highlighted range only when it is in the window', () => {
    const ringRects = (calls: Call[]): Call[] =>
      calls.filter((c) => c.op === 'rect' && c.color === RUST.base);
    const a = recorder();
    drawCardTable(a.r, 0, 0, rows, { highlightRange: 600 });
    expect(ringRects(a.calls)).toHaveLength(4);
    const b = recorder();
    drawCardTable(b.r, 0, 0, rows, { highlightRange: 600, scroll: 0, rows: 3 });
    expect(ringRects(b.calls)).toHaveLength(0);
  });
});

describe('drawCardStrip', () => {
  const r0 = rifle('imperial', 'mil');
  const rows = cardRows(fakeSolver(r0), 100, 1000, 100);
  const data = { rows, system: r0.system, unit: r0.scope.unit } as const;

  it('draws every page inside the strip', () => {
    for (const page of ['dope', 'formula', 'clock'] as CardStripPage[]) {
      const { r, calls } = recorder();
      expect(() => drawCardStrip(r, page, data)).not.toThrow();
      expect(calls[0]).toMatchObject({ op: 'rect', ...CARD_STRIP, color: PAPER.base });
      for (const c of calls) {
        expect(c.x).toBeGreaterThanOrEqual(CARD_STRIP.x);
        expect(c.x).toBeLessThanOrEqual(CARD_STRIP.x + CARD_STRIP.w);
        expect(c.y).toBeGreaterThanOrEqual(CARD_STRIP.y);
        expect(c.y).toBeLessThan(CARD_STRIP.y + CARD_STRIP.h);
      }
    }
  });

  it('dope: ten headed columns of come-up and wind, with the asked range ringed', () => {
    const { r, calls } = recorder();
    drawCardStrip(r, 'dope', { ...data, highlightRange: 700 });
    const t = texts(calls);
    for (let i = 1; i <= 10; i++) expect(t).toContain(String(i));
    for (const row of rows) {
      expect(t).toContain(row.elev);
      expect(t).toContain(row.wind);
    }
    const rust = calls.filter((c) => c.op === 'rect' && c.color === RUST.base);
    expect(rust).toHaveLength(4);
    const head7 = calls.find((c) => c.op === 'text' && c.str === '7')!;
    const left = Math.min(...rust.map((c) => c.x));
    const right = Math.max(...rust.map((c) => c.x + c.w!));
    expect(head7.x).toBeGreaterThan(left);
    expect(head7.x).toBeLessThan(right);

    const plain = recorder();
    drawCardStrip(plain.r, 'dope', data);
    expect(plain.calls.some((c) => c.color === RUST.base)).toBe(false);
  });

  it('dope: survives a card with rows missing', () => {
    const { r } = recorder();
    expect(() => drawCardStrip(r, 'dope', { ...data, rows: rows.slice(0, 3) })).not.toThrow();
  });

  it('formula: the constant for the rifle and the six plates with their heights', () => {
    for (const system of ['imperial', 'metric'] as UnitSystem[]) {
      for (const unit of ['mil', 'moa'] as AngleUnit[]) {
        const { r, calls } = recorder();
        drawCardStrip(r, 'formula', { rows, system, unit });
        const k = millConstant(system, unit);
        const text = formulaText(system, unit);
        expect(Number(/× ([\d.]+) ÷/.exec(text)![1])).toBeCloseTo(k, 1);
        expect(text.startsWith(system === 'imperial' ? 'YD = IN' : 'M = CM')).toBe(true);
        expect(text.endsWith(unit === 'mil' ? 'MIL' : 'MOA')).toBe(true);
        const t = texts(calls);
        expect(text.startsWith(t[0]!)).toBe(true);
        expect(calls.filter((c) => c.op === 'sprite').map((c) => c.id)).toEqual(
          PLATES.map((p) => `plate_${p.id}`),
        );
        for (const p of PLATES) expect(t).toContain(String(p.h[system]));
      }
    }
    expect(formulaText('imperial', 'mil')).toBe('YD = IN × 27.8 ÷ MIL');
    expect(formulaText('metric', 'mil')).toBe('M = CM × 10 ÷ MIL');
  });

  it('clock: the hour groups agree with the clock values', () => {
    const seen: number[] = [];
    CLOCK_HOUR_GROUPS.forEach((hours, i) => {
      for (const h of hours) {
        seen.push(h);
        expect(Math.abs(clockFactor(h) - CLOCK_VALUES[i]!)).toBeLessThan(0.01);
      }
    });
    expect(seen.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const { r, calls } = recorder();
    drawCardStrip(r, 'clock', data);
    const t = texts(calls);
    for (const s of ['12 6', '1 5 7 11', '2 4 8 10', '3 9', 'NONE', 'HALF', 'MOST', 'FULL']) {
      expect(t).toContain(s);
    }
    expect(t).toContain('HOLD INTO THE WIND');
  });

  it('can be drawn somewhere else', () => {
    const { r, calls } = recorder();
    drawCardStrip(r, 'clock', { ...data, x: 0, y: 0 });
    expect(calls[0]).toMatchObject({ x: 0, y: 0 });
  });
});

describe('dopeCardHtml', () => {
  const r0 = rifle('imperial', 'mil', { name: 'Match <6.5> & "Co"' });
  const rows = cardRows(fakeSolver(r0), 100, 1000, 100);
  const html = dopeCardHtml(r0, rows, 'December 5, 2026');

  it('is a whole document with every row', () => {
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('</html>');
    for (const row of rows) {
      expect(html).toContain(
        `<tr><td>${row.range}</td><td>${row.elev}</td><td>${row.wind}</td><td class="notes"></td></tr>`,
      );
    }
    expect(html.match(/<tr><td>/g)).toHaveLength(rows.length);
  });

  it("carries the rifle's numbers, the air, the wind, the date and the confirm line", () => {
    for (const n of [r0.mv, r0.bc, r0.weight, r0.sightHeight, r0.zero, r0.temp, r0.pressure]) {
      expect(html).toContain(String(n));
    }
    expect(html).toContain(r0.drag);
    expect(html).toContain(`${r0.humidity}% humidity`);
    expect(html).toContain(`${REF_WIND.imperial} mph, full value`);
    expect(html).toContain('December 5, 2026');
    expect(html).toContain(CONFIRM_LINE);
    expect(html).toContain('<small>mil</small>');
    expect(html).toContain('<small>yd</small>');
  });

  it('uses the metric units and the altitude when the air is given that way', () => {
    const m = rifle('metric', 'moa', { airBy: 'altitude', altitude: 1234, mv: 823 });
    const out = dopeCardHtml(m, cardRows(fakeSolver(m), 100, 300, 100), 'today');
    expect(out).toContain('823 m/s');
    expect(out).toContain('1234 m altitude');
    expect(out).toContain(`${REF_WIND.metric} m/s, full value`);
    expect(out).toContain('<small>MOA</small>');
    expect(out).not.toContain('inHg');
  });

  it('escapes everything it is given', () => {
    expect(html).toContain('Match &lt;6.5&gt; &amp; &quot;Co&quot;');
    expect(html).not.toContain('<6.5>');
    const out = dopeCardHtml(r0, [{ range: 100, elev: '<b>', wind: '&' }], '<script>x</script>');
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<b>');
    expect(out).toContain('<td>&lt;b&gt;</td><td>&amp;</td>');
    expect(escapeHtml(`a'b`)).toBe('a&#39;b');
  });

  it('has no external URLs and is set up for print', () => {
    expect(html).not.toMatch(/https?:|\/\/|url\(|@import|<link|<script|<img|src=/i);
    expect(html).toContain('@page');
    expect(html).toContain('print-color-adjust: exact');
    expect(html).toContain('width: 4in');
    expect(html).toContain('height: 6in');
    expect(html).toContain('dashed');
  });

  it('shrinks the rows so a fine step still fits the card', () => {
    const fine = dopeCardHtml(r0, cardRows(fakeSolver(r0), 100, 1000, 25), 'today');
    const rowIn = Number(/height: ([\d.]+)in;\n {2}padding/.exec(fine)![1]);
    expect(rowIn * 38).toBeLessThanOrEqual(4.21);
  });
});
