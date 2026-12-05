# T20 — The director: strings
Status: todo
Wave: 3 · Depends on: T03, T12, T13, T16 · Blocks: T24

## Goal
The string itself. The director draws each item through the scheduler, has the question made and asked, applies every grade to memory, hands out XP and misses, runs the card and the peek rule, the Qualification's cease-fire, Cold Bore and the Match's stages, speaks through Mirage, and ends the string.

## Owns
`src/game/lesson/**`, `tests/sim/bots.ts`, `tests/sim/smoke.test.ts`

Everything else is read-only. This ticket's file (`tickets/T20-director.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Spaced repetition", "Strings" (all of it), "The course", "Mirage" (the "when" column), "Bots and balance" (`dopeBot`). `docs/tech-stack.md` → Contracts (how a question flows). `src/game/lesson/index.ts` (the stub: keep `LessonSummary`, `startRun`, `cashOut`, `summarize`, `lessonModule`), `src/game/srs` (T03), `src/game/shot` (T12: `askQuestion`, `abandonQuestion`), `src/game/drill` (T13), `src/game/mirage` (T16: `missTexts`), `src/content/` (`course.ts`, `srs.ts`, `xp.ts`, `timing.ts`), `src/sim/types.ts` (`Lesson`, `Stage`, `Miss`), `src/engine/events.ts`. **Port from** `../book-smart-blackjack``/src/game/lesson/index.ts` and `lesson.test.ts`: the director there has the same skeleton (pool, draw, grade, XP, strikes, silent help, peek, finish, summarize). `tickets/WAVE3-NOTES.md`.

## Requirements
1. `startRun(w, startCounted = 0)`: sets `lesson.shots` (and `hits`) to `startCounted`; builds the pool (`lessonPool`) and review pool; for Cold Bore, when no `spec` override narrowed it, uses the spec's items as they are; emits `runStarted`, `songRequested` (`match` for the Match, `range` otherwise), `lessonProgress`, `mirageSays open`; in the Match starts stage 1 (`stage = { n: 1, shots: 0, hits: 0, timeLeft: STAGE.par }`, `mirageSays stage`).
2. The system `lesson` (first in the order), while `w.phase === 'play'`: `run.time += dt`. `card` command: in a `peek` string with the card shut and a question in `ask`, open it (`cardOpen = true`, `peeked = true`, `cardToggled { open: true, peek: true }`, `sfx card_open`, `mirageSays peek` the first time in a string). Ignored otherwise.
3. When the shot is `idle` (and `TIMING.askGap` has passed since the last question ended): pick and ask. A requeued item that is due comes first; else, from unit 2 on, with `SRS.reviewChance` an item from the review pool; else `drawItem` from the pool (with `help` while silent help is active). The question: `spec.ask === 'whole'` → `wholeQuestion` with the drawn item and a partner of the other kind drawn from the pool the same way (a milling item needs a call item and the reverse); the Match → `matchQuestion`; `byItem` or a review item in a unit string → `questionForItem`; otherwise `questionForItem` (the item's kind already matches the unit's `ask`). Then `askQuestion`.
4. `questionGraded`: `shots++`; `credit = !cardOpen && !peeked` (per item, and only for items graded right); for each `ItemGrade`: `applyGrade` → `itemGraded`, `promoted++` when it rose, requeue when wrong. The question right: `hits++`, streak, XP (`XP.hit[kind]`, or `XP.peeked` after a peek) → `run.score`, `scoreChanged` at the entry line (120, 262); `mirageSays praise` one time in four (from `w.rng`). Wrong: `streak = 0`; a `Miss` (unique by first item, at most `MISSES_KEPT`) with `missTexts`; then a strike (below) or `mirageSays correct`. In the Match also count the stage's shot and hit.
5. A strike (only when `maxStrikes > 0` and not `w.god`): `run.lives--`, `lifeLost`, `sfx strike`. First: `mirageSays correct`. Second: `mirageSays correct` now and `mirageSays strike { n: 2 }` on that question's `questionOver`, and silent help starts for `SRS.helpHands` shots. Third: `lesson.ceasedFire = true`, `w.phase = 'over'`, `ceaseFire`, `mirageSays cease`, `runOver { victory: false }`.
6. `questionOver`: `lessonProgress`; in a peek string shut the card (`cardOpen = false`, `peeked = false`, `cardToggled { open: false, peek: false }`, `sfx card_shut`); Cold Bore: the first graded question sets `lesson.coldBore` and `mirageSays coldHit` / `coldMiss`, and the string ends when every planned item has been right once or `spec.target` shots (the cap) are reached; other strings end when `target > 0 && shots >= target`.
7. The Match: the par clock runs down only while the shot is in `ask`. At 0: `abandonQuestion(w)`, the rest of the stage's shots count as misses. After the stage's eighth shot (or the clock): `stageOver { n, hits, shots, clean }`, `XP.cleanStage` for a clean one, `mirageSays stage { n: hits }`, then the next stage after a 1.5 s pause. `cashOut(w)` (END MATCH) ends the string as finished.
8. Finishing: bonuses per "Strings" that belong to the string itself (`XP.lessonDone`, `testPassed`, `flawless` for no misses over 12 or more shots, `coldBore`) added to `run.score` with one `scoreChanged`; `w.phase = 'over'`; `sfx pass` and `mirageSays pass` for a Qualification; `runOver { victory: true }`. (`firstOfDay` is the save's to add: T21.)
9. `summarize(w, completed)`: the real numbers, including `coldBore`, `stages` and `bestStage`.
10. All randomness from `w.rng`. Private state (queue, asked set, help counter, timers) in a `WeakMap<World, …>`. The director does nothing until `startRun` is called. Remove the stub's "every `next` counts a shot".
11. `tests/sim/bots.ts`: `dopeBot(reactTicks?)` — waits, then answers the current step with the truth: types the digits of the right number in the scope's unit one per tick (range: the true range rounded to a whole number; angles formatted with `formatAngle`), sets the side, presses `enter`; picks the right option on choice steps; on a `windHold` step drags the aim to `truth.wind` horizontally and 0 vertically (writing `dragX/dragY` over several ticks until within 0.02 mil), then `enter`; presses `next` when a wait can be skipped. `godBot()` the same with `god: true`. `wrongBot()` answers every step wrongly (a range 30% long, an angle 1 mil off, the other side, the wrong option). Keep the file free of Node and Vitest imports. Rewrite `tests/sim/smoke.test.ts`: `dopeBot` finishes `u1-open`, `u4-open`, `u6-open`, `u8-open` and `u9-open` with no misses; `wrongBot` is ceased-fire out of `u1-test` on its third question; an idle bot times out; `?t=` leaves the remainder; determinism.

## Tests
Port and adapt the sibling's lesson tests: credit rules for open, peek (with and without a peek) and Qualification; XP per kind and each bonus; a missed item comes back 3–6 shots later; unit 2 draws review items when unit 1's are due; three misses end a Qualification; silent help; `god` ignores misses; the card shuts after each peeked question; `whole` grades two items independently; Cold Bore ends when each planned item has been right once and records the first shot; the Match's clock, abandonment, stage rollover, clean stage and `cashOut`; `summarize`; the order of events at the start and around a miss; determinism.

## Acceptance criteria
- [ ] `npm run dev` (port 5120), `/?mute&lesson=u1-open`: questions are asked and you can play a string to the results screen with the keyboard (say in Notes what you saw)
- [ ] Every event in the lesson's section of `engine/events.ts` is emitted by this module
- [ ] `npm run e2e` is expected to fail on its wave-0 expectations; say so, the coordinator fixes it after the merge
- [ ] build, test, lint pass; committed

## Out of scope
Recording the string to the save and passing the rifle and memory in (T21). Learner bots and balance (T24).

## Contracts touched
Reads everything; writes `world.lesson`, `world.memory`, `world.run`, `world.phase`.

## Ports
Dev server `5120` (`npm run dev -- --port 5120`), always with `?mute` on the URL. E2E: `E2E_PORT=5170 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
