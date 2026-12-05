// Shape helpers for the art kit: sprites whose silhouette is easier to state as a rule
// (a disc, an octagon, block lettering) than to type as a grid.

/** Row-major: `m[y][x]`. */
export type Mask = boolean[][];

export function mask(w: number, h: number, inside: (x: number, y: number) => boolean): Mask {
  const m: Mask = [];
  for (let y = 0; y < h; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < w; x++) row.push(inside(x, y));
    m.push(row);
  }
  return m;
}

export function at(m: Mask, x: number, y: number): boolean {
  return m[y]?.[x] ?? false;
}

/** Drops every pixel that touches the outside on one of its four sides. */
export function erode(m: Mask): Mask {
  return m.map((row, y) =>
    row.map(
      (v, x) => v && at(m, x - 1, y) && at(m, x + 1, y) && at(m, x, y - 1) && at(m, x, y + 1),
    ),
  );
}

/** A grid the size of the mask; `fn` picks the char for each pixel inside it. */
export function render(m: Mask, fn: (x: number, y: number) => string): string {
  return m.map((row, y) => row.map((v, x) => (v ? fn(x, y) : '.')).join('')).join('\n');
}

/** Stretches a grid by whole factors. */
export function scale(grid: string, sx: number, sy: number): string {
  const out: string[] = [];
  for (const line of grid.split('\n')) {
    const row = line.trim();
    if (!row) continue;
    let wide = '';
    for (const ch of row) wide += ch.repeat(sx);
    for (let i = 0; i < sy; i++) out.push(wide);
  }
  return out.join('\n');
}

/** A repeatable 0..1 value per pixel, for speckle and dither. */
export function hash(x: number, y: number, seed = 0): number {
  let n =
    Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
