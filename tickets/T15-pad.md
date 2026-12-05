# T15 — The pad in a string
Status: done
Wave: 2 · Depends on: T10 · Blocks: T24

## Goal
The pad and entry line during a string: which keys show and which are live for the step being asked, what the entry line says, and what a tap or a key means.

## Owns
`src/game/pad/**`, `tools/sections/padrun.ts`

Everything else is read-only. This ticket's file (`tickets/T15-pad.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Controls", "The screen", "Questions" (the steps). `docs/art-direction.md` → "UI". `src/ui/pad.ts` (T10: `padLayout`, `padKeyAt`, `drawPad`, `drawEntryLine`), `src/game/pad/index.ts` (the stub: keep `cmdAt`, `cmdForKey`, `inScope`, `padModule`), `src/sim/types.ts` (`Shot`, `StepKind`, `Cmd`), `src/optics` (`formatAngle`, `toUnit`), `src/content/grading.ts` (`CLOCK_VALUE_NAMES`). `tickets/WAVE2-NOTES.md`.

## Requirements
1. `padModule` with one layer, `pad`, at z 65: the keys and the entry line. No systems.
2. The mode by `shot.phase` and step: typed steps → the number layout; `clockValue` → options `NONE`, `HALF`, `MOST`, `FULL`; `clockHold` → options `HOLD LEFT`, `HOLD RIGHT`; `windHold` → the number layout with every digit, `.`, BACK and L/R disabled and ENTER reading SEND; `flight`, `feedback`, `idle` → the number layout with everything disabled except (in a wrong `feedback` past its minimum) ENTER reading `NEXT`. Layouts are rebuilt on `stepAsked` / phase change, not per frame.
3. Disabled keys: `dot` on a `range` step; L/R except on `windTyped`; CARD unless the string is a `peek` (or the card is already open in an `open` string, where it does nothing); ZOOM never (except outside `ask`).
4. The entry line: label by step (`ELEVATION`, `HOLD`, `READING`, `RANGE`, `WIND VALUE`, `HOLD WHICH WAY`, `HOLD AND SEND`), the typed text with the unit suffix (`MIL` / `MOA`, `YD` / `M`), the side prefix on `windTyped`, a caret while typing. During `flight` and `feedback` it shows what was said; on a wrong answer, after it, the right value in `OKAY.light` (`585 YD`, `R 0.8`).
5. `cmdAt(w, x, y)`: the key under a tap, or null; a disabled key gives null. In a wrong `feedback` a tap anywhere below the scope that isn't on a live key is `next`. `cmdForKey(code)` stays as the stub (digits are `d0`..`d9`). Add `cmdForKeyIn(w, code)`: the same, except that on a choice step `Digit1`–`Digit4` (and the numpad's) mean `opt0`–`opt3`, and a key whose pad key is disabled gives null. `GameScene` is not yours: say in Notes that T21 must switch its call to `cmdForKeyIn`.
6. A pressed look: the key under the last accepted tap or key press draws pressed for 0.1 s (listen to `entryChanged`, `stepAnswered`, `zoomChanged`, `cardToggled`).

## Tests
Unit tests with a headless world driven through fixtures you set on `world.shot` (the shot module from T12 is being written in this same wave: don't depend on its behavior, set the state by hand): the mode for every phase and step; disabled sets; `cmdAt` for live, disabled and empty spots; `cmdForKeyIn` on typed and choice steps; the entry line's text for each step in mil and MOA, yards and metres. Gallery section `Pad (in a string)`: every step's pad and entry line.

## Acceptance criteria
- [x] Gallery shows the right keys for every step (say in Notes what you saw)
- [x] build, test, lint pass; committed

## Out of scope
The widget itself (T10). Editing the entry (T12).

## Contracts touched
None. `cmdForKeyIn` is an additive export for T21.

## Ports
Dev server `5115` (`npm run dev -- --port 5115`), always with `?mute` on the URL. E2E: `E2E_PORT=5165 npm run e2e`.

## Contract changes
- `src/ui/pad.ts` (T10's widget, outside Owns; additive): `PadState.enterLabel` also takes `'NEXT'`, which has no glyph and is drawn as the word on the rust key. The ticket asks for ENTER to read `NEXT` and the widget could only say ENTER or SEND.
- New exports from `src/game/pad`: `cmdForKeyIn(w, code)`, `padMode(w)`, `padEntry(w)`, `padPressed(w)` (the last three for tools and tests), `CLOCK_HOLD_OPTIONS`, `STEP_LABELS`.
- No change to the core contracts.

## Notes

**Files.** `src/game/pad/mode.ts` (pure: the mode and the entry line's text), `index.ts` (per-world state, hit-testing, keys, drawing), `fixtures.ts` (shot states set by hand, for the tests and the gallery; nothing in the app imports it), `pad.test.ts`, `tools/sections/padrun.ts`.

**For T21 (GameScene).** Switch the keyboard call from `cmdForKey(e.code)` to `cmdForKeyIn(w, e.code)`. Until then `1`–`4` on a choice step send `d1`–`d4`, and dimmed keys still send their command.

**For T12 (the shot), things this module assumes:**
- Option order on `clockHold`: `opt0` is HOLD LEFT (−1), `opt1` is HOLD RIGHT (+1). On `clockValue`, `opt0`..`opt3` are NONE, HALF, MOST, FULL.
- A tap on the L/R key arrives as `left` or `right`: whichever side is not `shot.side`.
- In a wrong feedback every tap below the scope is `next`, also before `TIMING.feedbackWrongMin`: holding it to the minimum is the shot module's. The ENTER key reads NEXT (and Enter means `next`) only past the minimum.
- In flight and feedback the entry line reads `shot.said` (in feedback, `grade.said` and `grade.truth`), so `said.wind` must be set on a `windHold` step too (the aim's hold), or the line shows no value.
- The pressed look comes from events only: `entryChanged` (which key is worked out from how the text or side changed), `stepAnswered` (ENTER, or the option: for `clockHold` both an index and a ±1 sign are understood), `zoomChanged` (only when `world.input.cmd` is `zoom` that tick, so a new question setting the power does not flash the key), `cardToggled` (with `peek`, or when `input.cmd` is `card`).

**Calls made.**
- The layout is rebuilt when any of `shot.phase`, `shot.q`, `shot.step`, `shot.grade`, "a wrong feedback is past its minimum" or "CARD is live" changes, checked by comparison each frame, rather than on the `stepAsked` event: it then also works on a shot state set by hand, and does not depend on T12's event order.
- While a key is drawn pressed (0.1 s) the keys on screen stay as they were, so the press of ENTER or an option is seen before the pad changes. `cmdAt` and `cmdForKeyIn` use the new mode at once.
- CARD is live only in a `peek` string during `ask`. In `open` and every other string it is dimmed.
- ZOOM is live during `ask` on every step and dimmed outside it (requirement 3 read as: never disabled while asking).
- `windHold` shows `HOLD AND SEND` with no value and no unit: the hold is read off the reticle, not off the line.
- After a miss the line shows the step the miss was about (`grade.cause`), which on a `whole` shot may be the range rather than the last step. An elevation miss on a question with no `elev` step shows the range.
- The right value is drawn after what was said, in `OKAY.light`, with the unit staying at the right edge (`RANGE 520 585 YD`, `HOLD L 1.0 R 1.0 MIL`). If the two values and the unit don't fit, the unit is dropped.
- Readings are shown to two places in both units (they are graded finer than the click, so `formatAngle` would round them away).
- `idle`: the entry line is blank.
- **Stand-in kept for the wave-0 director:** while `shot.q` is null (no question has ever been asked) a tap below the scope is still `next`, as the stub's was. The stub director and `e2e/smoke.spec.ts` count shots that way, and with the real director it only skips the first 0.35 s gap. T24 / T26 can remove it once the e2e is rewritten.
- `cmdForKeyIn`: Space (`next`) always passes; a key with no pad key on the current layout (a digit above the option count, Enter on a choice step) gives null.

**What I saw** (headless Chromium via Playwright, `http://localhost:5115/tools/gallery.html?mute`, section `Pad (in a string)`, 24 cards, no console errors): typed steps show the number pad with CARD and L/R dimmed, `.` also dimmed on RANGE, L/R lit and reading `L` on a typed hold; `clockValue` shows four wide keys NONE / HALF / MOST / FULL with CARD and ZOOM at the right; `clockHold` shows HOLD LEFT / HOLD RIGHT; `windHold` dims everything but ZOOM and a rust key with the send glyph; CARD is lit in a peek string; idle, flight and a right feedback dim all sixteen keys; a wrong feedback before the minimum is all dim with the right value in green, and past it the rust key reads NEXT. Entry lines read as specified in mil, MOA, yards and metres. Taps on the live cards gave `d7`, `enter`, `right` (side L), `opt2`, `zoom`, null on dimmed CARD, and `next` on both a dimmed digit and the NEXT key in a wrong feedback.

**Not verified.** The 0.1 s pressed look was not caught in a screenshot (the capture is slower than the press); it is covered by unit tests of `padPressed` and by T10's drawing of a pressed key. Not seen on a phone or inside the running app with a real shot module (T12 is being written in this wave). `E2E_PORT=5165 npm run e2e` passed (6 of 6).
