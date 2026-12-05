# T23 — The Dope Card and Stats screens
Status: done
Wave: 3 · Depends on: T01, T04, T09, T11 · Blocks: T24, T26

## Goal
The calculator screen: the active rifle's full table, tinted by how well each row is known, with PRINT; and the Stats screen.

## Owns
`src/scenes/CardScene.ts`, `src/scenes/StatsScene.ts`, `src/scenes/cardStats.ts` (new: the pure models), `src/scenes/cardStats.test.ts`, `tools/sections/cardscene.ts`

Everything else is read-only. This ticket's file (`tickets/T23-card-stats.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Menus and flow" (Dope Card, Stats, the printed card), "The solver" (the one-line caution), "Scoring and meta". `docs/art-direction.md` → "UI", palette (`STRENGTH_TINTS`). `src/gfx/dopecard.ts` (T11: `cardRows`, `drawCardTable`), `src/print` (T11: `dopeCardHtml`, `printHtml`), `src/meta/index.ts` (T04), `src/ui/` (T09), `src/ballistics`, `src/content/items.ts` (`itemByKey`), `src/content/xp.ts`. `../book-smart-blackjack``/src/scenes/BookScene.ts`, `StatsScene.ts`, `bookStats.ts` for the sibling's versions. `tickets/WAVE3-NOTES.md`.

## Requirements
1. **CardScene**: header with the rifle's name and one line of its inputs (`2710 FPS · G7 .315 · ZERO 100 · 59°F 29.92`); the table from `cardRows(createSolver(activeRifle()), 100, 1000, step)` with `drawCardTable`, scrolling when it doesn't fit; rows at the card's hundreds tinted by the strength of that range's elevation item (`elev:<range>`); a legend of the six tints; buttons STEP (cycles 100 / 50 / 25), PRINT, RIFLE (→ `flow.rifle()`), BACK. Under the table, in the small font: `A STARTING POINT. CONFIRM ON A RANGE.` Menu ids `step`, `print`, `rifle`, `back`.
2. PRINT: `printHtml(dopeCardHtml(rifle, rows at step 100 (or the current step if it fits one page: at most 37 rows), today's date as text))`. On a platform where printing isn't available (`window.print` missing, or the native shell: `platform.kind === 'native'`), the button is hidden.
3. A wave when rows turn gold: when the screen opens and any tinted row's strength is higher than the last time this screen was opened (keep the last-seen strengths in the scene's module scope, not the save), those rows flip from their old tint to the new one, top to bottom, 60 ms apart, with `sfx promote` once.
4. **StatsScene**: rank and XP with a bar to the next rank; streak and record; cold-bore record (current and best run of days hit); totals (strings, shots, hit rate); hit rate by item kind (dope, wind, reading, milling, clock, calls: from `seen` and `wrong` in memory, as six bars); the Match (stages, best stage, longest run). BACK.
5. The models (`cardStats.ts`), pure: the header line, tints per row, the changed-rows list, the stats rows.

## Tests
Unit tests for the models: header formatting in both systems; tints from memory; changed rows; hit rates with zero seen (shows a dash, not NaN); stats rows from each debug save. Gallery section `Card screen`: fresh, mid and all saves.

## Acceptance criteria
- [x] `npm run dev` (port 5123), `/?mute&save=all` → DOPE CARD: the hundreds are gold, STEP changes the table, PRINT opens the browser's print dialog with a one-page card (say in Notes what you saw; if you can't open a print dialog, say so)
- [x] `/?mute&save=fresh` → STATS shows zeros and dashes, no NaN
- [x] build, test, lint pass; committed

## Out of scope
Editing the rifle (T22). The widget and the printed page's HTML (T11).

## Contracts touched
None.

## Ports
Dev server `5123` (`npm run dev -- --port 5123`), always with `?mute` on the URL. E2E: `E2E_PORT=5173 npm run e2e`.

## Contract changes
None. Nothing outside the Owns paths was edited.

## Notes

### What is there
- `src/scenes/cardStats.ts` (pure): `headerParts` / `headerLine`, `CARD_STEPS` / `nextStep` / `rowCount`, `cardStrengths(memory)` (the ten `elev:<range>` strengths), `tintFor` / `rowTints`, `changedRows(prev, now)`, `waveStrengths(out, prev, now, changed, t)` with `WAVE_STEP` 0.06, `printStep`, `canPrint`, `printDate`, `rankProgress`, `hitRate` / `rateText`, `kindRates(memory)`, `statsModel(save, today)`.
- `CardScene(save = getSave(), prev?)` and `StatsScene(save = getSave(), today = dayNumber() + flags.day)`: the arguments are for the gallery. Passing `prev` to `CardScene` (an array of ten strengths, or null) leaves the session's last-seen strengths alone and plays no sound.
- Gallery section `Card screen` (`tools/sections/cardscene.ts`): the card for fresh / mid / all, step 50, step 25 scrolling at 400 and fitting at 520, the wave on a loop, and Stats for the three saves plus a tall one.

### Calls made (the user was away)
- **PRINT prints the screen's step at 100 and 50, and the hundreds at 25** (`PRINT_MAX_ROWS` 19). The ticket says "at most 37 rows"; `WAVE3-NOTES.md` says 25-yard steps print too small, and the notes win.
- **The date on the printed card** is written as `5 December 2026` (local date, shifted by `?day=`), built in the model rather than by `toLocaleDateString`, so it is the same on every device.
- **The fonts have no `·` and no `°`** (and `src/gfx/font.ts` is not this ticket's). `headerLine` returns the text exactly as the ticket shows it; the scene draws the line from `headerParts`, with the separator dots and the degree mark as small rects. If the glyphs are ever added to the small font, `CardScene.drawInputs` can become one `r.text(headerLine(rifle))`.
- **With the air set by altitude** the last part reads `59°F 5000 FT` (`M` for metric). Metric pressure is shown whole (`15°C 1013`).
- **The wave needs a previous look in the same session and the same profile.** The first time the screen opens, and the first time after switching to another rifle, nothing flips. Rows that fell show their new, lower tint at once. The wave starts 0.35 s after the screen opens so the old tints are seen first.
- **Scrolling** is by whole rows: drag on the table, or from the keyboard press up while a top-row button is focused / down while a bottom-row button is focused (the table scrolls until it runs out, then focus wraps as usual). There is no wheel input in the scaffold. A 2 px bar on the table's right edge shows the position. At 400 px tall, step 25 shows 30 of 37 rows; at 520 it all fits.
- **Buttons are a 2 × 2 grid** (STEP n, PRINT / RIFLE, BACK). Without PRINT, STEP takes the full top row. The STEP button's label is its value (`STEP 50`).
- **The legend** is the six swatches between the words NEW and MASTERED, on a panel with the caution line, directly under the table.
- **Stats**: streak and cold-bore values read `5 DAYS` / `1 DAY`; BEST STAGE reads `8 OF 8`, and a dash until a stage has been shot; the overall hit rate and each kind's rate are a dash at zero seen. A kind's bar is `(seen − wrong) / seen` summed over the kind's items in the active profile's memory view.
- The stub's comment said T20 fills `StatsScene`; it was this ticket's all along.

### Verified
- `npm run build`, `npm run test` (all files pass; 33 new tests in `cardStats.test.ts`), `npm run lint`: pass. `E2E_PORT=5173 npm run e2e`: 6 passed.
- In headless Chromium (Playwright, iPhone 13 and Pixel 7 emulation) against the dev server on 5123, reaching the screens through `__scene.flow.card()` / `.stats()`, with screenshots looked at:
  - `/?mute&save=all` → card: all ten hundreds gold; items `step, print, rifle, back`; STEP goes 100 → 50 → 25 and the table changes (19 rows, then 37 with only the hundreds tinted); a drag scrolls the step-25 table; RIFLE lands on `RifleScene`, BACK on `TitleScene`.
  - PRINT: the document handed to `printHtml` was captured and rendered to PDF by Chromium: **one page** at step 100 (10 rows), at step 50 (19 rows), and at step 25 (prints the 10 hundreds), dated `5 December 2026`.
  - `/?mute&save=fresh` → stats: TOURIST, 0 XP, `0 DAYS`, zeros, dashes for every rate, no NaN.
  - `/?mute&save=mid`, then swapping in the `all` save and reopening the card: the rows flip top to bottom (caught mid-wave in a screenshot).
  - The gallery section renders with no console errors.

### Not verified
- **The browser's print dialog itself was not seen**: headless Chromium has none. What was checked is the HTML passed to `printHtml` and that it lays out on one page. `printHtml` is T11's and unchanged.
- The `promote` sound was not heard (everything ran with `?mute`).
- The native shell (PRINT hidden) is covered only by the `canPrint` unit test.
- The screens were reached by dev hook, not from the title's buttons (T21 is in this wave).
- Keyboard scrolling was exercised only loosely (two key presses in the script); not checked by eye key by key.

### Follow-ups
- T21: the title's DOPE CARD and STATS buttons go to `flow.card()` / `flow.stats()`; both screens return to `flow.title()`.
- T26 (e2e): menu ids are `step`, `print` (absent when printing is unavailable), `rifle`, `back` on `CardScene`, and `back` on `StatsScene`.
- Coordinator: if `·` and `°` are wanted elsewhere (the Rifle screen shows the same units), add them to the small font once rather than drawing rects per screen.
