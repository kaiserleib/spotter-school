# Wave 2 notes: how wave 1 landed

Read your ticket first; where it and this file disagree about an API, this file is right (it describes the code on `main`).

## Process
- The browser tool may not reach `localhost`: use the LAN address Vite prints (`npm run dev -- --port <port> --host`).
- Stop your dev server before `npm run e2e` (Vite refuses a second server from one worktree).
- The scratchpad is shared between agents: work in a subfolder named after your ticket.
- The `node_modules` symlink shows as untracked in a worktree. Don't commit it.
- A hi-res canvas in the gallery must set `style.imageRendering = 'auto'` (the stylesheet pixelates every canvas).

## The solver (`src/ballistics`)
Real now; checked against a published calculator to 0.07 mil at 1200 yd. `at()` allocates: never call it per frame. `elev` below about 25 range units is not meaningful (0 at range 0, linear between table entries): don't ask questions there.

## Optics (`src/optics`)
- `reticleUnitScale(scope, zoom, pxPerMil)` → `view.pxPerUnit`.
- `view.line = max(0.03 × pxPerMil × reticleScale(scope, zoom), 1 / hiScale(r))`; `view.minPx = 0.75 / hiScale(r)`.
- `platePath(ctx, shape, cx, cy, w, h)` (context px, +y down) calls `beginPath` and `closePath` itself; the caller fills and strokes.
- `plateContains(shape, w, h, x, y)` in any one unit, centred on the origin, +y up; the edge is a hit.
- `reticleLabelHeight(unit)`.

## Scheduler (`src/game/srs`)
`applyGrade`, `isNew`, `isDue`, `countDue`, `lessonPool`, `reviewPool`, `drawItem(m, pool, asked, today, rng, help)` (returns −1 for an empty pool; `asked` is a count array from `createAsked()`, the caller increments it), `createQueue`, `requeue(queue, item, atShot, rng)`, `dueRequeue`, `clearQueue`, `coldBorePlan`, `coldBoreSpec`, `dueCount`, `masteredCount`, `strengthHistogram`.

## Sprites
All ids in `docs/art-direction.md` exist. Scenery and Mirage are anchored `bottom` (`sprite(id, x, groundY)`, x is the centre). `key_enter` / `key_send` are light glyphs (for the rust key); the other key glyphs are `INK`. `range_flag` is drawn in `RUST`. **The hi-res wind flag in the scope is `RUST.base` too, not `ALERT`** (orange means miss: rule 7 wins over the "Inside the scope" line).

## Mirage's words (`src/content/mirage.ts`)
`MIRAGE_LINES`, `OPEN_LINES[kind]` (use this for the `open` mood, by `LessonKind`), `CORRECTIONS[cause]`, `CORRECTION_VARS[cause]` (the placeholders each cause may use, with the fill formats documented on it), `RANGE_FLOWN_CORRECTIONS` (a range miss on a flown `whole` shot: adds `{dir}`, `{off}`), `STRING_INTROS[unit]` (0 is Cold Bore), `MIRAGE_LINE_WIDTH` 30, `MIRAGE_MAX_ROWS` 2, `fillLine`, `wrapLine`. Strike lines take a digit in `{n}`.

## Sound
Every sfx id in the design has a preset. `sfx` events carry an optional `delay` (seconds, clamped 0–5) and it works. `pitch` on `steel` shifts the whole ring. Songs: `theme`, `range`, `match`.

## Menu theme (`src/ui`)
`drawPanel`, `drawButton` (opts `locked`, `tone: 'rust' | 'dusk' | 'gold'`, `align`), `drawListRow`, `drawValueRow`, `drawToggleRow`, `drawLogo(r, cx, y, t?)`, `drawBackdrop(r, t, dim?)`.

## The pad widget (`src/ui/pad.ts`)
`padLayout(mode, top = PAD_TOP)`, `editEntry(text, cmd, { decimals, maxLen? })`, `padKeyAt(keys, x, y)`, `drawPad(r, keys, state)`, `drawEntryLine(r, y, label, value, { caret?, t?, prefix?, suffix? })`, `PAD_SIDE_CMD` (the L/R key carries `left`: T15 turns a tap on it into whichever side is not picked), `PAD_TOP`, `ENTRY_LINE_Y`. Keep the `PadState`, the opts object and the key array between frames.

## The dope card (`src/gfx/dopecard.ts`)
`cardRows(solver, from, to, step)` (allocates: once per string), `drawCardTable`, `drawCardStrip(r, page, { rows, system, unit, highlightRange? })` at `CARD_STRIP` (2, 214, 236×36), `formulaText`, `CLOCK_HOUR_GROUPS`.

## Save (`src/meta`)
Not needed in wave 2. The API is listed in `tickets/T04-save.md` → Notes.
