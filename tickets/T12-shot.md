# T12 — The shot: asking, flying, grading
Status: todo
Wave: 2 · Depends on: T01, T02 · Blocks: T20, T24

## Goal
The question's state machine: it asks each step, takes the typed entry, the options and the aim, flies the shot with the solver, grades it and shows the feedback. With this the sim can ask and grade every kind of question.

## Owns
`src/game/shot/**`

Everything else is read-only. This ticket's file (`tickets/T12-shot.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Units and conventions", "Controls", "The screen" (aim, scope scale, focal plane), "Questions" (all of it), "Timings". `docs/tech-stack.md` → Contracts (how a question flows). `src/sim/types.ts` (`Question`, `Truth`, `Said`, `Grade`, `Shot`, `Cmd`), `src/engine/events.ts` (the shot's events), `src/content/grading.ts`, `src/content/timing.ts`, `src/content/reticles.ts` (`CLICK`), `src/ballistics`, `src/optics` (`toMils`, `roundToClick`, `plateContains`), `src/ui/pad.ts` (`editEntry`). `tickets/WAVE2-NOTES.md`.

## Requirements
1. `askQuestion(w, q)`: only while `shot.phase === 'idle'`. Sets `q`, `truth = truthOf(q, w.solver, w.rifle)`, `step = 0`, empty entry, `side = 1`, `said` all NaN, `zoom = q.zoom`, and the aim at a random offset within `SCOPE_VIEW.startOff` in each axis (from `w.rng`); phase `ask`; emits `questionAsked`, `zoomChanged`, `stepAsked`.
2. `truthOf(q, solver, rifle): Truth` (exported, pure): `range`; `elev` = the solver's come-up at the true range rounded to the click; `wind` = `windHold(...)` rounded to the click (0 with no wind); `reading` = the asked dimension's angle (`q.plateH` or `q.plateW`); `clockValue` from the clock hour (0 none, 1 half, 2 most, 3 full: hours 12/6, 1/5/7/11, 2/4/8/10, 3/9); `clockHold` = `clockSide`.
3. In `ask`, each tick: drags move the aim (`aimX −= dragX / px`, `aimY += dragY / px`, with `px = SCOPE_VIEW.pxPerMil × zoom`; clamped to `aimLimit / zoom`). `zoom` flips the power and emits `zoomChanged` (the aim is kept, re-clamped). On typed steps (`elev`, `windTyped`, `reading`, `range`): digit, `dot` and `back` commands edit `shot.entry` through `editEntry` (range: 0 decimals, max 4 characters; angles: 1 decimal for mil, 2 for MOA, max 5) and emit `entryChanged` when it changes; `left` / `right` set `side` on a `windTyped` step (also `entryChanged`). `enter` with a non-empty, non-zero-length entry submits: the number is converted (angles from the scope's unit to mils; a wind is signed by `side`) into `said`, `stepAnswered` is emitted, and the next step begins (`stepAsked`, entry cleared). On choice steps, `opt0`..`opt3` submit the option (`clockValue`: the index; `clockHold`: `opt0` = left (−1), `opt1` = right (1)); a `clockHold` step is skipped, with `said.clockHold = 0`, when the truth's value is NONE *and* the player said NONE; if the player said NONE but it isn't, the question is graded wrong at once (`clockValue`). On a `windHold` step, `enter` sends: `said.wind = aimX` and the vertical aim is used.
4. After the last step: kinds `read`, `mill`, `clock` are graded at once. The others fly: `dialed` per "Flying a shot" (`dope`: `said.elev`; `whole`: the solver's come-up at `said.range`, rounded to the click; `windDope`, `call`: `truth.elev`), `tof` = the solver's time of flight at the true range clamped to `TIMING.flightMin..flightMax`, phase `flight`, `shotFired { tof, range }`. For typed steps the aim is set to the hold for the flight (`aimX = said.wind`, or 0; `aimY = 0`) so the view shows it. When `phaseT ≥ tof`: the impact per the design (`x = holdX − truth.wind`, `y = aimY + dialed − truth.elev`), `hit = plateContains(q.shape, q.plateW, q.plateH, x, y)`, `shotLanded`, then the grade.
5. `gradeQuestion(q, truth, said, impact, rifle): Grade` (exported, pure, in `grade.ts`). `right`: the impact for flown kinds; the tolerances in `GRADING` for `read` (compare in mils with `readSmall` / `readLarge`), `mill` (`rangeFrac`), `clock` (both). `items`: one `ItemGrade` per `q.items`; for `whole`, item 0 (the milling item) is right if the said range is within `rangeFrac`, item 1 (the call item) if the hold is within `max(callMils, callFrac × |truth.wind|)` of `truth.wind` and on the right side; for single-item kinds the item's result is `right`. `cause` when wrong: `whole` → `range` if the range item is wrong, else `windSide` if the hold is on the wrong side, else `wind`; `dope` → `elev`; `windDope` / `call` → `windSide` or `wind`; `read` → `reading`; `mill` → `range`; `clock` → `clockValue` or `clockHold`.
6. After grading: `shot.grade` is set, `questionGraded` emitted, phase `feedback`. It ends after `TIMING.feedbackRight` when right; when wrong, `next` or `enter` ends it once `feedbackWrongMin` has passed, and it ends by itself at `feedbackWrongMax`. Then `count++`, phase `idle`, `q` stays for drawing until the next question, `questionOver { right }`.
7. `abandonQuestion(w)`: from `ask` only: grades the question wrong with cause `time` (every item wrong, nothing flown), emits `questionGraded`, and goes through feedback as a wrong answer.
8. Sounds and haptics the shot owns: `sfx key` / `key_back` on entry edits, `key_enter` on a submit, `zoom`, `shot` on `shotFired`, `flight` with it, and on landing `steel` (with `delay` = range × `TIMING.soundPerYard` or `soundPerMetre`, capped at `soundMax`) or `dirt`; `right` / `wrong` for unflown questions. Nothing here touches memory, XP or lives: that is the director's.
9. Does nothing while `w.phase !== 'play'`. Private state in a `WeakMap<World, …>` if any is needed beyond `world.shot`.

## Tests
Headless tests in `src/game/shot/` (`createHeadlessGame`, hand-built `Question`s from a small test kit you write in `testkit.ts`, scripted `world.input`): every kind end to end, right and wrong; typing rules reach the entry; MOA scopes convert what is typed; one click off is right and two is wrong for `dope`; the wrong side is wrong for `call` even with the right amount; a `whole` shot with a 3% range error hits a full IPSC at 400 and a 12% error misses, with cause `range`; a perfect range with the wind held on the wrong side gives `windSide`; the impact's sign conventions (hold too far right → impact right; too little elevation → impact low); `clock` at 12 skips the hold step; drag moves the aim the right way and clamps; zoom re-clamps; flight lasts the time of flight within the clamps; feedback timing and skipping; `abandonQuestion`; the event sequence for one question; determinism. `gradeQuestion` and `truthOf` get direct unit tests.

## Acceptance criteria
- [ ] Every event in the shot's section of `engine/events.ts` is emitted by this module
- [ ] The module never reads a clock or `Math.random`
- [ ] build, test, lint pass; committed

## Out of scope
Choosing questions (T13, T20). Memory, XP, strikes (T20). Drawing anything (T14, T15).

## Contracts touched
Reads the contracts; writes `world.shot`. Exports `truthOf` and `gradeQuestion` additively.

## Ports
Dev server `5112` (`npm run dev -- --port 5112`), always with `?mute` on the URL. E2E: `E2E_PORT=5162 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
