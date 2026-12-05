# T16 — Mirage at the line
Status: done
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
- [x] Gallery shows prompts and corrections fitting the bubble in two lines (say in Notes what you saw)
- [x] No text in this module is hard-coded that `src/content/mirage.ts` should own, except the prompt templates, which live in `words.ts`
- [x] build, test, lint pass; committed

## Out of scope
The lines and sprites themselves (T06). Deciding when he speaks (T20 emits `mirageSays`).

## Contracts touched
None. Exports `promptText`, `correctionText`, `missTexts`, `mirageSpeaking` for later tickets.

## Ports
Dev server `5116` (`npm run dev -- --port 5116`), always with `?mute` on the URL. E2E: `E2E_PORT=5166 npm run e2e`.

## Contract changes
None. No file outside `src/game/mirage/**`, `tools/sections/mirage.ts` and this ticket was touched.

## Notes

**What is in the folder.** `words.ts` (prompts, corrections, miss texts), `lines.ts` (line picking), `bubble.ts` (typing clock and the drawing), `index.ts` (the module and its state machine). Everything below is exported from `src/game/mirage` (`index.ts`):

- `promptText(q, stepIndex, rifle)`, `correctionText(q, grade, rifle, rng)`, `missTexts(q, grade, rifle)`, `mirageSpeaking(w)`: as the ticket asks.
- `correctionRows(q, grade, rifle, rng, used)`: the correction already wrapped for the bubble. Prefer it to wrapping `correctionText` yourself: it keeps a value on one row with its unit and side (`R 1.3 MIL` never breaks). `correctionVars`, `correctionKey` are its parts.
- `mirageView(w)` → `{ pose, frame, rows, chars, showing }` (`showing`: `none | prompt | line | correction`), a reused object; `drawMirageRow(r, pose, frame, rows, chars?)` and `drawBubble(...)` for anyone who wants him on another screen (T21's title could use them with `moodRows('guilt', n, …)`); `MIRAGE_POS`, `BUBBLE_RECT`; `typeTime`, `holdTime`, `typedChars`, `TYPE_RATE`.
- `moodRows(mood, n, spec, rng, used)`, `pickFresh(pool, used, rng)`, `usedFor`.

**Calls I made (the user was away).**

- **A prompt is not typed and makes no sound.** It appears whole on `stepAsked`, with Mirage idle; only `mirageSays` lines type out at 40 characters a second with `mirage_talk` and one `sfx mirage`.
- **A remark over a live question steps aside.** A `mirageSays` that is not a correction and arrives while a step is waiting (a `peek`) holds for 1.2 s + 0.04 s a character (at most 3 s) after it has typed, then the bubble goes back to the step's prompt. With no question waiting (after `questionGraded`, at the open, at the cease-fire) a remark simply stays until something replaces it. Nothing ever empties the bubble.
- **The reaction comes before the talking.** `questionGraded` sets `mirage_nod` / `mirage_wince` for 0.5 s; a line that starts in that half second types underneath it and the mouth takes over when the reaction ends. `ceaseFire` puts him in `mirage_point` for the rest of the world.
- **`mirageSpeaking` is exactly the ticket's definition:** typing, or a correction on show. It is false while a finished remark is being held, and a correction keeps it true until the next `stepAsked` (so it cannot be used alone as "wait until he is done" after a miss: the shot's feedback timing owns that).
- **His own rng stream:** `w.rng.fork('mirage')`. Nothing is drawn from `world.rng`, so a headless run and a drawn run stay in step. The system only reverts a remark to its prompt and schedules blinks; it writes nothing outside the module's `WeakMap`.
- **Line picking** is stricter than the sibling's "not one of the last three": a mood's whole list (per cause for corrections, per lesson kind for `open`) is used up before any line returns, and a new round never opens with the line the last one closed on.
- **Formats.** Ranges `585 YD` / `585 M` (rounded to a whole unit). Angles through `formatAngle` + `MIL` / `MOA`. Wind holds carry the side as the entry line does: `L 0.8 MIL`, `R 1.4 MIL`; a hold that shows as zero has no side (`0.0 MIL`). Readings are shown finer than a click, because they are graded finer: 2 decimals in mils, 1 in MOA (`1.42 MIL`, `4.9 MOA`). Clock values by `CLOCK_VALUE_NAMES`; clock holds `LEFT` / `RIGHT` (`NONE` for 0). A step never answered is `--`. `{off}` is bare, as `CORRECTION_VARS` documents.
- **`{off}` and `{dir}`** come from the impact when a shot flew (y for `elev` and a flown `range`, x for `wind` and `windSide`), otherwise from said − truth. A flown `range` miss uses `RANGE_FLOWN_CORRECTIONS`; an unflown one has no `{dir}`.
- **Templates are filtered per miss:** one whose placeholder this miss cannot fill (no called wind → no `{from}`) is left out, and so is one that would not fit two rows with these numbers once values are kept whole. If nothing is left, he says one of `MIRAGE_LINES.correct`. `mirageSays correct` with no wrong grade in `world.shot.grade` also falls back to those.
- **`missTexts` carries units** (`520 YD` / `585 YD`, `L 0.8 MIL`), the same strings as `{said}` / `{was}`. The comment on `Miss` in `src/sim/types.ts` shows bare numbers (`"520"` / `"585"`); I chose units because the results list mixes ranges, angles and clock names. For `time` (and a right grade) both are empty strings. **T20/T21: say if the list wants them bare.**
- **Bubble:** 196×36 at (42, 214), `GOLD.dark` border, `DUSK.dark` fill, `PAPER.hot` text with the default shadow, 6 px inset, rows 10 px apart and centred top to bottom, a 3 px tail at his head height.
- **Words that live here and not in `src/content/mirage.ts`:** the prompt templates (as the ticket allows), the unit labels (`YD`, `M`, `MPH`, `M/S`, `MIL`, `MOA`, `IN`/`CM` via `plateSizeLabel`), the direction words `LOW` / `HIGH` / `LEFT` / `RIGHT` and the `--` for an unanswered step. `CORRECTION_VARS` documents the direction words but exports no constants for them.
- A question with no wind or no plate still gets a prompt (`600 YD. YOUR WIND HOLD?`, `HOW FAR?`, `WHAT IS THE WIND WORTH?`, `HOLD AND SEND.`): the drill should never make one, these only keep a brace or `null` off the screen.

**What I saw in the gallery** (`http://<LAN address>:5116/tools/gallery.html?mute`, section "Mirage at the line", Chrome at 2×; `localhost` was not reachable from the browser tool, the LAN address was). Every prompt sits on one row, including the longest (`66% IPSC, 12×20 IN. HOW FAR?`, `1000 YD. 20 MPH FROM 11. HOLD?`). Corrections for every cause wrap to two rows inside the border with room to spare (the widest rows end about three quarters of the way across), at ordinary values and at the longest (`HELD L 27.50 MOA AT 1000 YD. / IT NEEDED L 13.75 MOA.`). Before I glued values, the wrap split `520 / YD.` and `R / 1.3 MIL.`; after, it does not. Each mood shows its line; the opening is two rows (intro, then the kind's line). The live card types a correction out character by character with the wince first. I looked at the sprite poses only as stills in those cards (point at `cease`, nod, wince, glance); I did not study the talk or blink animation frame by frame. No console errors.

**Not verified.** Nothing here has run inside a real string: T12 (events) and T20 (`mirageSays`) are still stubs, so the state machine is tested only with events emitted by hand (unit tests and the gallery's live card). The row was not looked at under the card strip (T17) or on a phone.

**Follow-ups.**

- **T20:** `stepAsked` replaces whatever is in the bubble, so the opening (`mirageSays open`, about 1.3 s to type) is wiped if the first question is asked at once. Wait on `!mirageSpeaking(w)` (plus a beat to read it) before the first `askQuestion`. The same goes for `stage` lines in the Match.
- **T20:** emit `mirageSays { mood: 'correct' }` after `questionGraded` (inside its listener is fine: dispatch is synchronous and `world.shot.grade` is already set). `praise` after a hit is replaced by the next prompt 0.35 s + later, which cuts longer praise lines short while typing; that reads fine in the gallery but is worth a look in play.
- **T20:** `Lesson.misses` can take `missTexts(q, grade, rifle)` as is.
- **T12:** the correction reads `grade.impactX/impactY`, `grade.flown`, `grade.said`, `grade.truth` and `shot.q` at the time of `mirageSays`; `shot.q` must still be the graded question then.
- **Content (T06's file, not mine):** `CORRECTIONS.wind` has `GOOD SIDE, BAD NUMBER…`, which is also picked when the player held 0.0 (no side at all). Rare and harmless; a wording change there would fix it.
- **T24:** the tail is small (3 px) because Mirage ends at x 38 and the bubble starts at x 42; he also faces left, away from the bubble. Fine at 2×, worth a glance on a phone.
