# T16 — Mirage at the line
Status: todo
Wave: 2 · Depends on: T06 · Blocks: T20, T21, T24

## Goal
Mirage on the string screen: his sprite and moods, his speech bubble, the words of each question, and his corrections built from the grade with the real numbers.

## Owns
`src/game/mirage/**`, `tools/sections/mirage.ts`

Everything else is read-only. This ticket's file (`tickets/T16-mirage.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Mirage", "Questions", "The screen". `docs/art-direction.md` → the `mirage_*` rows, "UI". `src/content/mirage.ts` (T06: `MIRAGE_LINES`, `CORRECTIONS`, `STRING_INTROS`), `src/content/plates.ts` (`plateSizeLabel`), `src/sim/types.ts` (`Question`, `Grade`, `MissCause`, `MirageMood`), `src/engine/events.ts` (`mirageSays`, the shot's events), `src/optics` (`formatAngle`, `toUnit`). `../book-smart-blackjack``/src/game/vig/` (`index.ts`, `bubble.ts`, `lines.ts`): the same module for another mascot; port the bubble's wrapping and the line-picking without repeats. `tickets/WAVE2-NOTES.md`.

## Requirements
1. `mirageModule`: one layer at z 50 (Mirage at x 2–38, y 214–250; the bubble x 42–238), one presentation-only system for timers (it must not write anything other modules read), `init` subscribing to events. State per world in a `WeakMap`. The card strip (T17, z 60) covers this row while the card is open, and hides itself during the feedback after a wrong answer so the correction can be read: draw as normal in every state. Export `mirageSpeaking(w): boolean` (true while a line is typing or a correction is on show) for later tickets.
2. **Question words** (`words.ts`, pure, exported): `promptText(q, stepIndex, rifle): string` for every kind and step, at most two lines of 30 characters: `dope` → `600 YD. YOUR ELEVATION?`; `windDope` → `700 YD. 10 MPH FROM 3. HOLD?`; `read` → `HOW TALL IS IT?` / `HOW WIDE IS IT?`; `mill` and `whole`'s first step → `IPSC, 18×30 IN. HOW FAR?`; `clock` → `WIND FROM 4 O'CLOCK. WORTH?` then `HOLD WHICH WAY?`; `call` → `600 YD. 8 MPH FROM 4. HOLD?`; `whole`'s second step → `8 MPH FROM 9. HOLD AND SEND.` Units from the rifle (YD / M, IN / CM, MPH / M/S).
3. **Corrections** (`words.ts`): `correctionText(q, grade, rifle, rng): string` picks a `CORRECTIONS` template for `grade.cause` and fills it: `{said}` / `{was}` with units (`520 YD` / `585 YD`; angles through `formatAngle` with `L` / `R` for winds; readings; clock value names), `{off}` the absolute miss in the scope's unit (impact offset for flown shots, the difference for others), `{dir}` (`LOW` / `HIGH` from the impact's y for elevation and range causes; `LEFT` / `RIGHT` from its x for wind), `{from}` the wind's hour, `{range}`. Also `missTexts(q, grade, rifle): { said: string; truth: string }` for the results screen's list (T20 stores them in `Lesson.misses`).
4. What shows when: `stepAsked` → the prompt for that step (replacing whatever was there), sprite `mirage_idle` with occasional blinks and glances; `mirageSays` → the line for the mood (`correct` → `correctionText`; others from `MIRAGE_LINES` with `{n}` filled, no line repeated until the mood's list is used up; `open` → the unit's `STRING_INTROS` line followed by the mood line when it fits), `mirage_talk` animating while the text types out at 40 characters a second, `sfx mirage` once per line. A correction stays until the next `stepAsked`. `questionGraded` right → `mirage_nod` for 0.5 s; wrong → `mirage_wince`. `ceaseFire` → `mirage_point`.
5. Text in the bubble: `'ui'` font, `PAPER.hot` on a `DUSK.dark` bubble with a 1 px `GOLD.dark` border and a small tail toward Mirage; wrapped at word boundaries to two lines.

## Tests
Unit tests: `promptText` for every kind and step in both unit systems and both scope units, all within the length limit (loop over real questions from fixtures you build by hand); `correctionText` for every cause with hand-built grades, numbers and directions right (a low impact says LOW; wind held left of the need says LEFT), within the limit for worst-case values; `missTexts`; line picking never repeats until exhausted and is deterministic; the event → sprite and text state machine through a headless world with events emitted by hand. Gallery section `Mirage at the line`: each prompt, a few corrections, each mood.

## Acceptance criteria
- [ ] Gallery shows prompts and corrections fitting the bubble in two lines (say in Notes what you saw)
- [ ] No text in this module is hard-coded that `src/content/mirage.ts` should own, except the prompt templates, which live in `words.ts`
- [ ] build, test, lint pass; committed

## Out of scope
The lines and sprites themselves (T06). Deciding when he speaks (T20 emits `mirageSays`).

## Contracts touched
None. Exports `promptText`, `correctionText`, `missTexts`, `mirageSpeaking` for later tickets.

## Ports
Dev server `5116` (`npm run dev -- --port 5116`), always with `?mute` on the URL. E2E: `E2E_PORT=5166 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
