# T11 — The dope card: table, strip and the printed page
Status: done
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
- [x] Gallery → Dope card shows the table and all three strips legibly at 3× (say in Notes what you saw)
- [x] The printable page, opened from the gallery, fits one page in the browser's print preview (say whether you could check) — checked as a headless-Chromium PDF, not in the print dialog itself: see Notes
- [x] build, test, lint pass; committed

## Out of scope
The calculator screen and its PRINT button (T23). Showing the strip in a string (T17).

## Contracts touched
None.

## Ports
Dev server `5111` (`npm run dev -- --port 5111`), always with `?mute` on the URL. E2E: `E2E_PORT=5161 npm run e2e`.

## Contract changes
None. Nothing outside the Owns paths was edited.

## Notes

**What landed (the API later tickets code against)**

- `src/gfx/dopecard.ts`
  - `cardRows(solver, from, to, step): CardRow[]`. Ranges are `from + i × step` (no float drift); a step ≤ 0 gives `[]`.
  - `drawCardTable(r, x, y, rows, opts?)`, `CardTableOpts { tints?, scroll?, rows?, highlightRange? }`. `scroll` is the **index of the first row shown** and `rows` the **number of rows shown** (whole rows, not pixels). Sizes: `CARD_TABLE_W` 236, `CARD_HEADER_H` 10, `CARD_ROW_H` 9, `cardTableHeight(rowCount)`. So 100–1000 by 100 is 100 px tall; by 25 (37 rows) needs a window.
  - `drawCardStrip(r, page, data)`, `CardStripPage = 'dope' | 'formula' | 'clock'`, `CardStripData { rows, system, unit, highlightRange?, x?, y? }`. It draws at `CARD_STRIP` (`{ x: 2, y: 214, w: 236, h: 36 }`) unless `x`/`y` are given. The dope page looks rows up by range, so pass it any card that contains the hundreds.
  - `formulaText(system, unit)` (`"YD = IN × 27.8 ÷ MIL"`) and `CLOCK_HOUR_GROUPS`, exported mainly for tests and for anyone who wants the same words.
- `src/print/index.ts`: `dopeCardHtml(rifle, rows, dateText)`, `printHtml(html)`, plus `escapeHtml`, `CONFIRM_LINE` and the `PrintRow` shape (`{ range, elev, wind }`; a `CardRow` fits). `src/print` does not import `src/gfx`.

**Calls I made**

- `elevMils` and `windMils` are the values **rounded to the scope's click**, i.e. exactly what the strings say, not the solver's raw numbers. The design says a truth is the come-up rounded to the click and that dope is graded against "the card's value", so the card's number and its text can't disagree. Anyone who wants the raw angle asks the solver.
- A value that rounds to zero is shown as `0.0` / `0.00` / `0`, never `-0.0`.
- Strength 0 and `null` from `opts.tints` both leave the row plain `PAPER.base` (strength 0's tint *is* `PAPER.base`). The header band is `PAPER.light` with a `PAPER.dark` rule.
- The highlight in the table is a 1 px `RUST.base` ring around the whole row; in the strip it rings the whole column, header included.
- **The small font has no `÷` and no `·`** and the font is not to be changed, so the strip draws `÷` itself as three rects between two runs of text, and the clock page is laid out as four cells (hours over `NONE` / `HALF` / `MOST` / `FULL`, thin rules between) instead of one `·`-separated line. Under it: `HOLD INTO THE WIND` and, my addition, `1-5 RIGHT   7-11 LEFT`, since unit 6 also asks which way to hold.
- The formula page puts each plate's icon with the height that is milled beside it as a bare number; the unit is the one in the formula above (IN or CM). The metric card shows the metric plate heights and `M = CM × 10 ÷ MIL`.
- Hour groups on the clock page are literals (`CLOCK_HOUR_GROUPS`), with a test that checks each against `clockFactor` and `CLOCK_VALUES`.
- The printed card is portrait 4 × 6 in with a dashed cut border, `@page { margin: 0.5in }`, no page size forced (so it prints on Letter, A4 or anything larger than the card). Row height and font shrink with the number of rows so any step fits the same card: step 100 and 50 read comfortably; **step 25 (37 rows) fits but the type is about 6 pt**. T23 may want PRINT to always print the hundreds (or 50s) whatever the STEP button says.
- The printed page has no app name on it: `game.config.json` owns the name and nothing asked for it. Easy to add as an argument later.
- `printHtml` removes its iframe on the frame's `afterprint`, and after 60 s regardless for browsers that never fire it.

**What I saw** (Chrome, `tools/gallery.html?mute` → Dope card, at 2× and judged from there; the gallery's zooms are 1×, 2× and 4×, there is no 3×)

- The table, imperial/mil and metric/MOA: seven columns centred, every number readable, the six tints distinguishable from gold down to paper, the 600 row ringed in rust; the scrolled window (step 25, from 350, 8 rows) shows the right rows with the hundreds tinted.
- Dope strip: headers 1–10, UP and WIND rows with the rule between, column 7 ringed. In MOA the widest values (`14.00`, `19.25`) sit 4 px apart: tight but readable.
- Formula strip: the formula centred with the drawn `÷`, the rule, six heights. **The six `plate_*` icons show as magenta placeholder squares** because those sprites are T05's and don't exist on this branch; the positions (16×16, centred, number to the right) are right, the look with real art is unverified.
- Clock strip: four cells and the hold line, all inside the strip.
- The numbers on screen are the stub solver's (T01 not merged), so they are plausible, not right.

**The printed page**

- Rendered in iframes at screen size for steps 100, 50 and 25: the card is 384 × 576 CSS px (4 × 6 in), nothing overflows it, the foot sits inside the border, and a name with `<` and `&` in it shows as text.
- Rendered to PDF with headless Chromium (Playwright's, the one e2e uses) on Letter, A4 and A5 for steps 100, 50 and 25: **one page every time**.
- **Not verified:** the real print dialog/preview in a desktop browser, `printHtml()` end to end (the dialog would have blocked the automated browser, so the iframe-print-remove path has only been read, not run), Safari, iOS, Android, and an actual sheet of paper. The gallery's "Open … in a new tab" buttons were not clicked either (the same HTML was loaded through iframes instead).

**Follow-ups**

- T17: `drawCardStrip(r, page, { rows, system, unit, highlightRange })`; page by unit per design → "What the card shows". Build `rows` once per string (`cardRows(solver, 100, 1000, 100)`), not per frame: `cardRows` allocates, the draw functions don't.
- T23: `drawCardTable` with `tints` from the elevation item's strength at the hundreds; scrolling is by whole rows. For PRINT: `printHtml(dopeCardHtml(rifle, rows, dateText))`, with the date formatted by the caller. See the note on step 25 above.
- After T05 merges, look at the formula strip once with the real plate icons.
- `npm run e2e` was not run: this ticket adds no app-facing code path (nothing imports these modules yet except the gallery).
