# T11 — The dope card: table, strip and the printed page
Status: todo
Wave: 1 · Depends on: T00 · Blocks: T17, T23

## Goal
The dope card as data and as drawings: the rows computed from a solver, the full table for the calculator screen, the compact strip shown during a string, and the HTML page that prints.

## Owns
`src/gfx/dopecard.ts`, `src/gfx/dopecard.test.ts`, `src/print/**`, `tools/sections/dopecard.ts`

Everything else is read-only. This ticket's file (`tickets/T11-dope-card.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Menus and flow" (Dope Card, the printed card), "Strings" (what the card shows), "Plates" (the formula constants), "Questions" (the clock). `docs/art-direction.md` → palette (`STRENGTH_TINTS`, `PAPER`), "UI" (the card strip). `src/ballistics/index.ts` (`Solver`, `TrajectoryPoint`: T01 is replacing the physics in this wave; code against the shapes and use the stub's numbers in tests only through the solver), `src/optics/index.ts` (`formatAngle`, `millConstant`), `src/content/items.ts` (`CARD_RANGES`), `src/content/grading.ts`. `../book-smart-blackjack``/src/gfx/chart.ts` for a table widget with strength tints.

## Requirements
1. `cardRows(solver, from, to, step): CardRow[]` — pure: `{ range, elev: string, wind: string, drop: string, vel: string, energy: string, tof: string, elevMils, windMils }`, angles formatted in the scope's unit with `formatAngle`, linear numbers rounded sensibly (drop to 0.1 in / 1 cm, velocity and energy to whole numbers, time to 0.01 s).
2. `drawCardTable(r, x, y, rows, opts)`: the full table in the small font on `PAPER`, `INK` text, a header row, columns RNG, UP, WIND, DROP, VEL, ENGY, TIME sized to fit 236 px; `opts.tints(range) → strength | null` tints a row with `STRENGTH_TINTS`; `opts.scroll` and `opts.rows` for a scrolled window; a ring on `opts.highlightRange`.
3. `drawCardStrip(r, page, data)`: the 236×36 strip at y 214–250 for the three pages. `dope`: ten columns (the card's hundreds: `1`..`10` as headers), two rows (UP, WIND), small font, `opts.highlightRange` ringed in `RUST.base`. `formula`: one line with the formula for this rifle's units (`YD = IN × 27.8 ÷ MIL`) and one line with the six plate sizes as icons (`plate_*` sprites) and heights. `clock`: `12 6: NONE · 1 5 7 11: HALF · 2 4 8 10: MOST · 3 9: FULL` and `HOLD INTO THE WIND`, laid out to fit.
4. `src/print/index.ts`: `dopeCardHtml(rifle, rows, dateText): string` — a complete, self-contained HTML document per "The printed card": black on white, system fonts, a 4 × 6 in card with a cut border, the rifle's name and inputs, the table (range, come-up, wind, notes), the air, the date, the confirm-on-a-range line; `@page` margins and `print-color-adjust` set. All text escaped. And `printHtml(html): void` — puts the document in a hidden iframe and calls its `print()`, removing the iframe afterwards. `printHtml` is the only function here that touches the DOM.

## Tests
Unit tests: `cardRows` formatting in mil and MOA, imperial and metric, with a hand-built fake `Solver`; `dopeCardHtml` contains every row, the rifle's numbers, escapes a `<` in the name, and has no external URLs; the strip pages don't throw with a recording fake renderer and draw the highlight. Gallery section `Dope card`: the table with a spread of tints, each strip page, and a button that opens the printable HTML in a new tab.

## Acceptance criteria
- [ ] Gallery → Dope card shows the table and all three strips legibly at 3× (say in Notes what you saw)
- [ ] The printable page, opened from the gallery, fits one page in the browser's print preview (say whether you could check)
- [ ] build, test, lint pass; committed

## Out of scope
The calculator screen and its PRINT button (T23). Showing the strip in a string (T17).

## Contracts touched
None.

## Ports
Dev server `5111` (`npm run dev -- --port 5111`), always with `?mute` on the URL. E2E: `E2E_PORT=5161 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
