import { describe, expect, it } from 'vitest';
import '../art/mirage.sprites';
import { FONT_UI } from '../gfx/font';
import { getSpriteEntry } from '../gfx/sprite';
import type { GridSpriteEntry } from '../gfx/sprite';
import type { LessonKind, MirageMood, MissCause } from '../sim/types';
import { UNITS } from './course';
import {
  CORRECTION_VARS,
  CORRECTIONS,
  fillLine,
  HUNT_CORRECTIONS,
  HUNT_INTROS,
  HUNT_LINES,
  MIRAGE_LINE_WIDTH,
  MIRAGE_LINES,
  MIRAGE_MAX_ROWS,
  OPEN_LINES,
  RANGE_FLOWN_CORRECTIONS,
  STRING_INTROS,
  wrapLine,
} from './mirage';

const MIN_COUNT: Record<MirageMood, number> = {
  open: 6,
  correct: 3,
  praise: 8,
  peek: 4,
  strike: 3,
  cease: 4,
  pass: 6,
  guilt: 6,
  coldHit: 4,
  coldMiss: 4,
  stage: 4,
};

/** Moods whose event carries a number. */
const NUMBERED: readonly MirageMood[] = ['strike', 'guilt', 'stage'];

const CAUSES: readonly MissCause[] = [
  'range',
  'elev',
  'wind',
  'windSide',
  'reading',
  'clockValue',
  'clockHold',
  'time',
  'hold',
];

// The longest value each placeholder can take: a range and an angle for {said} and {was}.
const WORST: readonly Record<string, string>[] = ['1000 YD', '28.75 MOA'].map((value) => ({
  said: value,
  was: value,
  off: '28.75',
  dir: 'RIGHT',
  from: '12',
  range: '1000 YD',
  n: '999',
}));

const MOODS = Object.keys(MIRAGE_LINES) as MirageMood[];
const SPOKEN = MOODS.flatMap((mood) => MIRAGE_LINES[mood].map((line) => ({ where: mood, line })));
const TEMPLATES = [
  ...CAUSES.flatMap((cause) => CORRECTIONS[cause].map((line) => ({ where: cause, line }))),
  ...RANGE_FLOWN_CORRECTIONS.map((line) => ({ where: 'range (flown)', line })),
];
const INTROS = [
  ...STRING_INTROS.map((line, unit) => ({ where: `intro ${unit}`, line })),
  ...Object.entries(HUNT_INTROS).map(([kind, line]) => ({ where: `hunt intro ${kind}`, line })),
];
// The Hunt's own words: lines said as they are, and templates with their numbers.
const HUNT_SPOKEN = (['vital', 'cease', 'pass', 'coldHit', 'coldMiss'] as const).flatMap((k) =>
  HUNT_LINES[k].map((line) => ({ where: `hunt ${k}`, line })),
);
const HUNT_TEMPLATES = [
  ...HUNT_LINES.body.map((line) => ({ where: 'hunt body', line })),
  ...(['range', 'wind', 'calm'] as const).flatMap((k) =>
    HUNT_CORRECTIONS[k].map((line) => ({ where: `hunt ${k}`, line })),
  ),
];
const ALL: readonly { where: string; line: string }[] = [
  ...SPOKEN,
  ...TEMPLATES,
  ...INTROS,
  ...HUNT_SPOKEN,
  ...HUNT_TEMPLATES,
];

function placeholders(line: string): string[] {
  return [...line.matchAll(/\{(\w*)\}/g)].map((m) => m[1] as string);
}

describe('MIRAGE_LINES', () => {
  it('has every mood, each with at least its count', () => {
    expect([...MOODS].sort()).toEqual(Object.keys(MIN_COUNT).sort());
    for (const mood of MOODS) {
      expect(MIRAGE_LINES[mood].length, mood).toBeGreaterThanOrEqual(MIN_COUNT[mood]);
    }
  });

  it('uses {n} only where an event carries a number, and always there', () => {
    for (const { where, line } of SPOKEN) {
      const used = placeholders(line);
      if (NUMBERED.includes(where as MirageMood)) {
        expect(used, line).toContain('n');
        expect(new Set(used), line).toEqual(new Set(['n']));
      } else {
        expect(used, line).toEqual([]);
      }
    }
  });

  it('open is grouped by string kind, at least 2 each, and concatenated', () => {
    const order: readonly LessonKind[] = ['open', 'peek', 'test', 'review', 'match'];
    expect(Object.keys(OPEN_LINES)).toEqual([...order]);
    for (const k of order) expect(OPEN_LINES[k].length, k).toBeGreaterThanOrEqual(2);
    expect(MIRAGE_LINES.open).toEqual(order.flatMap((k) => OPEN_LINES[k]));
  });
});

describe('CORRECTIONS', () => {
  it('has at least 3 templates for every cause', () => {
    expect(Object.keys(CORRECTIONS).sort()).toEqual([...CAUSES].sort());
    expect(Object.keys(CORRECTION_VARS).sort()).toEqual([...CAUSES].sort());
    for (const cause of CAUSES) {
      expect(CORRECTIONS[cause].length, cause).toBeGreaterThanOrEqual(3);
    }
    expect(RANGE_FLOWN_CORRECTIONS.length).toBeGreaterThanOrEqual(3);
  });

  it('uses only the placeholders its cause is given', () => {
    for (const cause of CAUSES) {
      for (const line of CORRECTIONS[cause]) {
        for (const p of placeholders(line)) {
          expect(CORRECTION_VARS[cause], `${cause}: ${line}`).toContain(p);
        }
      }
    }
    const flown = [...CORRECTION_VARS.range, 'dir', 'off'];
    for (const line of RANGE_FLOWN_CORRECTIONS) {
      for (const p of placeholders(line)) expect(flown, line).toContain(p);
      expect(placeholders(line), line).toContain('dir');
    }
  });

  it('gives the numbers wherever the cause has them', () => {
    for (const cause of CAUSES) {
      if (CORRECTION_VARS[cause].length === 0) continue;
      for (const line of CORRECTIONS[cause]) {
        expect(placeholders(line).length, `${cause}: ${line}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('STRING_INTROS', () => {
  it('has one for Cold Bore and one for every unit', () => {
    expect(STRING_INTROS.length).toBe(UNITS.length + 1);
    expect(UNITS.map((u) => u.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const line of STRING_INTROS) expect(line.length).toBeGreaterThan(0);
    expect(STRING_INTROS[0]).toContain('COLD BORE');
  });

  it('fits a bubble together with any open line', () => {
    for (const intro of STRING_INTROS) {
      expect(intro.length, intro).toBeLessThanOrEqual(MIRAGE_LINE_WIDTH);
      for (const open of MIRAGE_LINES.open) {
        expect(open.length, open).toBeLessThanOrEqual(MIRAGE_LINE_WIDTH);
        expect(wrapLine(`${intro} ${open}`).length, `${intro} ${open}`).toBe(MIRAGE_MAX_ROWS);
      }
    }
  });
});

describe('every line and template', () => {
  it('fits the bubble with the longest fills', () => {
    expect(MIRAGE_LINE_WIDTH).toBe(30);
    expect(MIRAGE_MAX_ROWS).toBe(2);
    for (const worst of WORST) {
      for (const { where, line } of ALL) {
        const text = fillLine(line, worst);
        expect(text, `${where}: ${line}`).not.toMatch(/[{}]/);
        expect(text.length, `${where}: ${text}`).toBeLessThanOrEqual(60);
        const rows = wrapLine(text);
        expect(rows.length, `${where}: ${text}`).toBeLessThanOrEqual(MIRAGE_MAX_ROWS);
        for (const row of rows) {
          expect(row.length, `${where}: ${text}`).toBeLessThanOrEqual(MIRAGE_LINE_WIDTH);
        }
      }
    }
  });

  it('is upper case, in characters the ui font has', () => {
    const fills = WORST.flatMap((w) => Object.values(w)).map((v) => ({ where: 'fill', line: v }));
    for (const { where, line } of [...ALL, ...fills]) {
      const text = line.replace(/\{\w+\}/g, '');
      expect(text, where).toBe(text.toUpperCase());
      for (const ch of text) {
        const code = ch.charCodeAt(0);
        const has = ch === ' ' || (code < 128 ? !!FONT_UI.ascii[code] : FONT_UI.extra.has(code));
        expect(has, `"${ch}" in ${where}: ${line}`).toBe(true);
      }
    }
  });

  it('uses only known placeholders', () => {
    const known = Object.keys(WORST[0] as object);
    for (const { where, line } of ALL) {
      for (const p of placeholders(line)) expect(known, `${where}: ${line}`).toContain(p);
    }
  });

  it('is never said twice', () => {
    const lines = [...SPOKEN, ...INTROS, ...HUNT_SPOKEN, ...HUNT_TEMPLATES].map((l) => l.line);
    expect(new Set(lines).size).toBe(lines.length);
    for (const cause of CAUSES) {
      expect(new Set(CORRECTIONS[cause]).size, cause).toBe(CORRECTIONS[cause].length);
    }
  });
});

describe('the Hunt', () => {
  it('has its openers, its hits, its body hits, its corrections, its cease-fires and its passes', () => {
    expect(Object.keys(HUNT_INTROS)).toEqual(['open', 'peek', 'test']);
    expect(HUNT_LINES.vital.length).toBeGreaterThanOrEqual(4);
    expect(HUNT_LINES.body.length).toBeGreaterThanOrEqual(4);
    expect(HUNT_LINES.cease.length).toBeGreaterThanOrEqual(2);
    expect(HUNT_LINES.pass.length).toBeGreaterThanOrEqual(2);
    expect(HUNT_CORRECTIONS.range.length).toBeGreaterThanOrEqual(3);
    expect(HUNT_CORRECTIONS.wind.length).toBeGreaterThanOrEqual(3);
    expect(HUNT_CORRECTIONS.calm.length).toBeGreaterThanOrEqual(2);
    expect(CORRECTIONS.hold.length).toBeGreaterThanOrEqual(3);
  });

  it('opens a hunt string with a full bubble, whatever line follows', () => {
    for (const kind of ['open', 'peek', 'test'] as const) {
      const intro = HUNT_INTROS[kind];
      expect(intro.length, intro).toBeLessThanOrEqual(MIRAGE_LINE_WIDTH);
      for (const open of OPEN_LINES[kind]) {
        expect(wrapLine(`${intro} ${open}`).length, `${intro} ${open}`).toBe(MIRAGE_MAX_ROWS);
      }
    }
  });

  it('says what it says plainly, and gives the numbers where a miss has them', () => {
    for (const { where, line } of HUNT_SPOKEN) expect(placeholders(line), where).toEqual([]);
    // A body hit is told by where it struck from the vital zone.
    for (const line of HUNT_LINES.body) {
      expect(new Set(placeholders(line)), line).toEqual(new Set(['dir', 'off']));
    }
    const vars = ['said', 'was', 'dir', 'off'];
    for (const { where, line } of HUNT_TEMPLATES) {
      const used = placeholders(line);
      expect(used.length, `${where}: ${line}`).toBeGreaterThan(0);
      for (const p of used) expect(vars, `${where}: ${line}`).toContain(p);
    }
    for (const line of HUNT_CORRECTIONS.range) {
      expect(placeholders(line), line).toEqual(expect.arrayContaining(['said', 'was']));
    }
  });

  it('never talks about killing, blood or steel', () => {
    const banned = /KILL|DEAD|DIE|DYING|BLOOD|BLEED|WOUND|GUT|MEAT|CARCASS|DROP(PED|S)? IT|STEEL/;
    const hunt = [...HUNT_SPOKEN, ...HUNT_TEMPLATES, ...CORRECTIONS.hold.map((line) => ({ line }))];
    for (const { line } of hunt) expect(line).not.toMatch(banned);
    for (const line of Object.values(HUNT_INTROS)) expect(line).not.toMatch(banned);
  });
});

describe('fillLine', () => {
  it('fills known placeholders, repeated ones too, and leaves the rest', () => {
    expect(fillLine('{n} DAYS. {n}. {dir}', { n: 3 })).toBe('3 DAYS. 3. {dir}');
    expect(fillLine('{dir}, {off}.', { dir: 'LOW', off: '0.3' })).toBe('LOW, 0.3.');
    expect(fillLine('{toString}', {})).toBe('{toString}');
  });
});

describe('wrapLine', () => {
  it('wraps greedily at word breaks', () => {
    expect(wrapLine('AAA BBB CCC', 7)).toEqual(['AAA BBB', 'CCC']);
    expect(wrapLine('AAA BBB CCC', 6)).toEqual(['AAA', 'BBB', 'CCC']);
    expect(wrapLine('SHORT')).toEqual(['SHORT']);
    expect(wrapLine('')).toEqual([]);
    expect(wrapLine('  A   B  ', 3)).toEqual(['A B']);
  });

  it('defaults to the bubble width and breaks a word that cannot fit', () => {
    expect(wrapLine('X'.repeat(30) + ' Y')).toEqual(['X'.repeat(30), 'Y']);
    expect(wrapLine('ABCDEFG HI', 3)).toEqual(['ABC', 'DEF', 'G', 'HI']);
  });
});

describe('mirage sprites', () => {
  const SPRITES: Record<string, { size: number; frames: number }> = {
    mirage_idle: { size: 36, frames: 3 },
    mirage_talk: { size: 36, frames: 2 },
    mirage_wince: { size: 36, frames: 2 },
    mirage_nod: { size: 36, frames: 2 },
    mirage_point: { size: 36, frames: 1 },
    mirage_big: { size: 72, frames: 2 },
  };

  function entry(id: string): GridSpriteEntry {
    const e = getSpriteEntry(id);
    expect(e?.kind, id).toBe('grid');
    return e as GridSpriteEntry;
  }

  it('has every pose at its size, bottom-anchored, with the right frame counts', () => {
    for (const [id, want] of Object.entries(SPRITES)) {
      const e = entry(id);
      expect(e.frameCount, id).toBe(want.frames);
      expect([e.w, e.h], id).toEqual([want.size, want.size]);
      expect(e.anchor, id).toBe('bottom');
    }
  });

  it('keeps the shell and the tripod still, so poses swap without jumping', () => {
    const rest = entry('mirage_idle').pixels[0]!;
    for (const id of Object.keys(SPRITES)) {
      if (id === 'mirage_big') continue;
      for (const px of entry(id).pixels) {
        // Right of the neck nothing moves; the bottom row is feet and tripod in every pose.
        for (let y = 0; y < 36; y++) {
          for (let x = 24; x < 36; x++) {
            const at = (y * 36 + x) * 4;
            expect(px.data[at + 3], `${id} (${x},${y})`).toBe(rest.data[at + 3]);
          }
        }
        let feet = 0;
        for (let x = 0; x < 36; x++) if (px.data[(35 * 36 + x) * 4 + 3]) feet++;
        expect(feet, id).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('changes between the frames of every animated pose', () => {
    for (const id of Object.keys(SPRITES)) {
      const frames = entry(id).pixels.map((px) => px.data.join(','));
      expect(new Set(frames).size, id).toBe(frames.length);
    }
  });
});
