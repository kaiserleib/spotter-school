# T17 — The card strip in a string
Status: done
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
- [x] Gallery shows all three pages over a mock of Mirage's row (say in Notes what you saw)
- [x] build, test, lint pass; committed

## Out of scope
The widget (T11). Opening the card and the peek rule (T20).

## Contracts touched
None.

## Ports
Dev server `5117` (`npm run dev -- --port 5117`), always with `?mute` on the URL. E2E: `E2E_PORT=5167 npm run e2e`.

## Contract changes
None. No file outside `src/game/cardview/**`, `tools/sections/cardview.ts` and this ticket was touched.

## Notes
**What was built.** `src/game/cardview/index.ts`: `cardviewModule` (one layer `card` at z 60, no systems, an `init` that listens to `cardToggled`), and the exports `cardPage(w)`, `cardRingRange(w)`, `cardShown(w)`, `slideLift(elapsed, opening)` and `CARD_SLIDE_TIME` (0.15). The rows come from `cardRows(world.solver, 100, 1000, 100)` once per world (in `init`, kept in a `WeakMap` with one reused `CardStripData`); the draw allocates nothing. 19 unit tests in `cardview.test.ts`; gallery section `Card strip`.

**Calls made (the user was away).**
- **The slide is clipped to the row.** The layer is above the scope in z, so "from under the scope" is done by drawing the strip `lift` px higher and clipping to `CARD_STRIP` (shake and `offsetY` included). The lift eases out on the way down (`(1 − p)²`) and in on the way up (`p²`). A renderer with no `ctx` (tests) is not clipped.
- **The layer follows the flag as well as the event.** `cardToggled` stamps the start of the slide at the tick it happens; each draw also compares `lesson.cardOpen` with what it last saw, so a change with no event still slides rather than popping. A string that *starts* with the card open (the `open` kind) shows it in place, with no slide.
- **Turning round mid-slide** starts from where the strip is (the two curves mirror each other), so a quick shut during the opening does not jump.
- **A wrong feedback slides the strip away** with the same 0.15 s, and it comes back down when the feedback ends if the card is still open. A `cardToggled { open: true }` that arrives during a wrong feedback leaves it hidden.
- **The ring** needs `q.rangeShown`, a range in `CARD_RANGES`, a `dope` page, and a shot that is not `idle`: an idle shot may still hold the last question, whose range is no longer being asked about. It stays through flight and a right feedback.
- **Cold Bore with no question yet** shows `dope`. Unit 10 (the Match) shows `dope`, as required; its card is locked anyway.
- **No sound here.** T20's ticket has the director emit `card_open` / `card_shut`, so the layer emits nothing (the sibling's bookview did emit one).
- **`CARD_SLIDE_TIME` lives in the module**, not in `src/content/timing.ts`: that file is outside Owns and holds the waits of a string, not presentation easings. Move it in T24 if wanted.

**What I saw.** The browser tool could not reach `localhost` / `127.0.0.1`, and starting Vite with `--host` (the LAN address the wave notes suggest) was refused by the permission system, so I did not use the browser tool. Instead I ran Vite on `127.0.0.1:5117` and took screenshots of `/tools/gallery.html?mute` with the project's own Playwright (headless Chromium), and looked at those: no console errors and no section error. All three pages sit exactly over the mock row (Mirage and his bubble fully covered, the mock bezel above untouched): `dope` with the rust ring on 600, on 300 and with none; `formula` with the six plate icons and heights; `clock` with the four hour groups. Cold Bore shows `formula` for `read`, `clock` for `clock`, and `dope` ringed at 800 for a `call`. Mid-slide frames show the bottom of the strip coming down from the top of the row, cut off cleanly at y 214 with Mirage's row visible beneath; shut and wrong-feedback frames show only the mock. I looked at a still of the live (animated) row, not at the motion itself: the slide's timing is covered by the unit tests only.

**Not verified.** The strip in a real string in the app (nothing opens the card until T20; the `open` kind does start with it drawn, and `npm run e2e` passes with it there, but I did not look at an app screenshot). Motion on a device.

**Follow-ups.**
- T20: set `lesson.cardOpen` before (or in the same tick as) emitting `cardToggled`; either order works, and so does no event at all.
- T16: while the card is open the strip covers Mirage's whole row (x 2–238), so a line said then (`peek`, `praise`) is not readable until the card shuts or the feedback is a wrong one. T24 should decide whether `mirageSays peek` wants a toast or a delay.
- T24: with the real solver the strip shows `0.0` for the come-up at 100 on the default rifle (its zero); that is the widget's and the solver's business, noted only because it is the first column people will see.
