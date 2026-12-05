# T17 — The card strip in a string
Status: todo
Wave: 2 · Depends on: T11 · Blocks: T24

## Goal
The dope card as it appears during a string: the strip that slides over Mirage's row when the card is open, showing the page that fits what the string is teaching.

## Owns
`src/game/cardview/**`, `tools/sections/cardview.ts`

Everything else is read-only. This ticket's file (`tickets/T17-cardview.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Strings" (what the card shows, peek), "The screen". `docs/art-direction.md` → "UI" (the card strip). `src/gfx/dopecard.ts` (T11: `cardRows`, `drawCardStrip`), `src/sim/types.ts` (`Lesson`, `Question`), `src/engine/events.ts` (`cardToggled`), `src/content/course.ts`. `../book-smart-blackjack``/src/game/bookview/index.ts` for the same panel in the sibling (slide, ring on the pending cell). `tickets/WAVE2-NOTES.md`.

## Requirements
1. `cardviewModule`: one layer at z 60, no systems that write the world. While `world.lesson.cardOpen`, the strip is drawn at y 214–250; it slides down from under the scope over 0.15 s on `cardToggled { open: true }` and back on close.
2. The page by the string's unit: 1, 2, 7, 8, 9, 10 and Cold Bore → `dope`; 3, 4, 5 → `formula`; 6 → `clock`. In Cold Bore the page follows the current question's kind instead (`read` / `mill` → `formula`, `clock` → `clock`, else `dope`). Export `cardPage(w): 'dope' | 'formula' | 'clock'`.
3. The `dope` page rings the column for the question's range when `q.rangeShown` and the range is one of the card's hundreds. The rows come from `cardRows(world.solver, 100, 1000, 100)`, computed once per world.
4. Draw nothing when the card is shut: the row is Mirage's, and the pad's CARD key is the affordance.
5. Hide the strip while Mirage is giving a correction: whenever `shot.phase === 'feedback'` and `shot.grade` is wrong. (T16 is written in this same wave: don't import from it.)

## Tests
Unit tests with a recording fake renderer: the page for every unit and for Cold Bore by question kind; the ring's range; hidden when shut and during a wrong feedback; the slide's position over time. Gallery section `Card strip`: each page, open and mid-slide.

## Acceptance criteria
- [ ] Gallery shows all three pages over a mock of Mirage's row (say in Notes what you saw)
- [ ] build, test, lint pass; committed

## Out of scope
The widget (T11). Opening the card and the peek rule (T20).

## Contracts touched
None.

## Ports
Dev server `5117` (`npm run dev -- --port 5117`), always with `?mute` on the URL. E2E: `E2E_PORT=5167 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
