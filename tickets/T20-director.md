# T20 — The director: strings
Status: done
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
- [x] `npm run dev` (port 5120), `/?mute&lesson=u1-open`: questions are asked and you can play a string to the results screen with the keyboard (say in Notes what you saw)
- [x] Every event in the lesson's section of `engine/events.ts` is emitted by this module
- [x] `npm run e2e` is expected to fail on its wave-0 expectations; say so, the coordinator fixes it after the merge (it does: see Notes)
- [x] build, test, lint pass; committed

## Out of scope
Recording the string to the save and passing the rifle and memory in (T21). Learner bots and balance (T24).

## Contracts touched
Reads everything; writes `world.lesson`, `world.memory`, `world.run`, `world.phase`.

## Ports
Dev server `5120` (`npm run dev -- --port 5120`), always with `?mute` on the URL. E2E: `E2E_PORT=5170 npm run e2e`.

## Contract changes
None to the contract files. Additions to this folder's exports (`src/game/lesson/index.ts`):

- `silentHelpLeft(w)`: shots of silent help still to come (for bots and tests; nothing shows it).
- Constants: `PRAISE_CHANCE` (0.25), `STAGE_PAUSE` (1.5 s), `READ_PAUSE` (0.6 s), `READ_MAX` (4 s), `FLAWLESS_SHOTS` (12), `XP_X` / `XP_Y` (120, 262).
- `tests/sim/bots.ts`: `wrongBot`, `DEFAULT_REACT_TICKS` (20), `AIM_CLOSE` (0.02). `dopeBot`, `godBot` and `wrongBot` take a number of ticks **or** an object with `reactTicks` (a `SKILLS` entry), because `tools/autopilot.mjs` calls `godBot(SKILLS[skill])`.

The director emits one event the ticket does not list: a `toast` at the end of each Match stage (see "The stage's score" below).

## Notes

### What was built
- `src/game/lesson/index.ts`: the director. State per world in a `WeakMap`; nothing happens before `startRun`.
- `src/game/lesson/lesson.test.ts`: 37 tests (every item in the ticket's "Tests").
- `tests/sim/bots.ts`: `dopeBot`, `godBot`, `wrongBot`, `idleBot`; `SKILLS` kept for T24's learner bots.
- `tests/sim/smoke.test.ts`: rewritten for the real game.

### What I saw in the browser
Headless Chromium (the repo's Playwright) against `http://127.0.0.1:5120/?mute&save=fresh&seed=t20&lesson=…`, driven with real key presses:

- `u1-open`: the card strip is up, the entry line reads ELEVATION, twelve questions are asked. Eleven answered right and the third deliberately wrong: MISS mark, "200 YD IS 0.5 MIL. YOU DIALED 1.5 MIL." in the bubble, ENTER reads NEXT, Space continues. After the twelfth the results overlay opens (still the scaffold's GAME OVER panel: T21). World at the end: 12 shots, 11 hits, 42 XP, one miss on file. No console errors.
- `u1-test`, three wrong: the three pips fill, CEASE FIRE with the dim, results after it. 3 shots, 0 hits, 0 XP.
- `u9-peek`: the first whole shot was ranged on the pad and held with the arrow keys, and hit. I did not play that string to its end in the browser (the arrow-key script was too slow); the headless bot does (below).
- Not looked at in the browser: the Match (stage clock, the toast, the stage line), Cold Bore, a peek with the card, the strike line. All are covered by tests, none by eye.

### Checked headless
`dopeBot` through **every** string in the table (27 unit strings, Cold Bore, and 400 s of the Match: 178 shots, 22 clean stages) on six rifles (the default, the same with a MOA second-focal-plane scope, and the four example loads) and three seeds each: no misses anywhere. That sweep was a throwaway script, not a committed test; the committed smoke test covers the five strings the ticket names.

### `npm run e2e`
Fails as expected: 4 of 6. The two "boots to the title" runs pass. "taps count" expects three taps on the pad to count three shots, and "?t=11 then one tap" expects one tap to finish the string; both were the stub's rule. T26 (or the coordinator after the merge) rewrites them.

### Calls made (the user was away)

- **The stage's score is a toast, not a Mirage line.** The ticket asks for `mirageSays stage { n: hits }` when a stage ends, but every `stage` line in `src/content/mirage.ts` is a stage *call* ("STAGE {n}. SHOOTER READY."), so six hits would have been read out as "STAGE 6. SHOOTER READY.". The director emits `stageOver`, then `toast { text: 'STAGE 2: 6 OF 8' }`, waits `STAGE_PAUSE`, starts the next stage and says `mirageSays stage { n: <the new stage's number> }`. **Follow-up:** if Mirage should read the score himself (the design's "STAGE 2. SIX OF EIGHT."), add a mood or lines for it and replace the toast in `endStage`.
- **Lines are given time to be read.** `open`, `stage`, the second strike's `strike` and the cold-bore line each hold the next question until `!mirageSpeaking(w)` for `READ_PAUSE`, at most `READ_MAX` (the wave-3 note, applied to every line that would otherwise be covered at once). In the Match the opening is read, then stage 1 is called, then the first question is asked: `stage.n` is 1 from `startRun`, but `mirageSays stage { n: 1 }` comes about 0.6 s later, not in `startRun`.
- **Cold Bore's cap is `spec.target`, as the ticket says.** The design and the comment on `coldBorePlan` say "at most 20 shots". They only differ when the plan has a miss in it: `coldBoreSpec` sets `target` to the item count, so with the ticket's rule a Cold Bore of 8 due items is 8 shots whatever happens, and a missed item is only asked again if its turn comes before the cap. To get the design's rule, change the one `capped` line in `onQuestionOver` to `LESSON_TARGETS.reviewMax` for the review kind; the HUD's bar (`shots / target`) would then need to know. **For T24 to decide.**
- **Cold Bore draws only from what is not yet right**, so no shot is spent repeating a finished item. The cold shot's line (`coldHit` / `coldMiss`) is said when that question is over (after the correction, on a miss), and a cold hit gets no `praise` roll. `lesson.coldBore` itself is set when the shot is graded.
- **A whole-shot miss is filed under the half that was wrong**: the call item for a `wind` / `windSide` cause, the milling item otherwise. (The ticket says "unique by first item".)
- **A fallback whole shot** (the fair plate at 300) grades only its call item, as the wave-3 note says: no `applyGrade`, no `itemGraded` and no requeue for the milling item.
- **The Match requeues nothing** and asks only `matchQuestion`; grades still go to memory. `cashOut` with no shot fired still ends the string (`runOver { victory: true }`) but awards no XP. **T21:** treat that as a quit rather than recording a finished string.
- **`flawless`** is `hits === shots` over 12 or more shots, counting the shots `?t=` started with (they are counted as hits). It also applies to the Match on END MATCH.
- **`?t=` is cut to `target − 1`**, so a string always has a shot left to fire.
- **Requeue clock.** A missed item comes back as the 3rd to 6th question after the one it was missed on. A requeued call or milling item in a `whole` string gets a freshly drawn partner.
- **Review shots** (unit 2 on) are drawn before the pool's own draw, with one rng roll only when the review pool is not empty; none in `whole` strings (`reviewPool` returns none there).
- **Tunables in the module, not in `src/content`**: `PRAISE_CHANCE`, `STAGE_PAUSE`, `READ_PAUSE`, `READ_MAX`. `src/content` is not this ticket's. **Follow-up (T24):** move them if a balance pass wants them.
- **Sounds the director plays**: `card_open`, `card_shut`, `strike`, `pass`. (`cease`, `promote`, `mastered` and `stage` are juice's.)

### Follow-ups for later tickets
- **T21:** `summarize(w, completed)` is real now (`stages`, `bestStage` count finished stages only). The results overlay is still the scaffold's.
- **T21 / T24: fast typing can drop keys.** `GameScene` keeps one press per tick ("a second press replaces it"). Headless Chromium ran at 14–26 fps here and keys typed 40 ms apart were lost; a slow phone would do the same. A small queue in `GameScene` would fix it.
- **T24:** in a card-open string the card strip covers Mirage's row, so his opening line and the question's words are never seen there (the ringed column is what says the range). The director still waits for the opening.
- **T24:** a hold wider than the view allows (5 mils at low power) cannot be laid; none came up on the four example loads, but a weak load in a strong wind at 1000 could ask for one.
- **T24:** `tools/autopilot.mjs` calls `bot.decide` from `input.writeIntent`, which this app's `GameScene` does not use (it writes `world.input` itself): the bot will need another way in for screenshots and ad capture.
