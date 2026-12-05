# T23 — The Dope Card and Stats screens
Status: todo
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
- [ ] `npm run dev` (port 5123), `/?mute&save=all` → DOPE CARD: the hundreds are gold, STEP changes the table, PRINT opens the browser's print dialog with a one-page card (say in Notes what you saw; if you can't open a print dialog, say so)
- [ ] `/?mute&save=fresh` → STATS shows zeros and dashes, no NaN
- [ ] build, test, lint pass; committed

## Out of scope
Editing the rifle (T22). The widget and the printed page's HTML (T11).

## Contracts touched
None.

## Ports
Dev server `5123` (`npm run dev -- --port 5123`), always with `?mute` on the URL. E2E: `E2E_PORT=5173 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
