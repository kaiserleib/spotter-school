# Wave 3 notes: how waves 1 and 2 landed

Read your ticket and `tickets/WAVE2-NOTES.md` (still true) first. Where a ticket and these notes disagree about an API, the notes are right: they describe `main`.

## Process
- Check your work with the repo's Playwright in headless Chromium (`npx playwright` scripts, screenshots into your own `tNN/` scratch subfolder) against `http://127.0.0.1:<port>`. Don't start Vite with `--host`.
- Stop your dev server before `npm run e2e`.
- Don't commit the `node_modules` symlink.

## The shot (`src/game/shot`)
`askQuestion(w, q)`, `abandonQuestion(w)`, `truthOf(q, solver, rifle)`, `gradeQuestion(q, truth, said, impact | null, rifle)`, `impactHits(q, x, y)`, `clockValueOf(hour)`. `testkit.ts` has question builders and a scripted player.
- The shot plays `key`, `key_back`, `key_enter`, `zoom`, `shot`, `flight`, `steel` / `dirt`, `right` / `wrong`. Nobody else should.
- A `whole` shot can be **right with one item wrong** (the plate is tall): grade items independently, as `grade.items` says.
- `shot.q` stays the graded question until the next `askQuestion`. `shot.step` stays on the last answered step during flight and feedback. `shot.dialed` is the come-up used.
- The director's system runs before the shot's in a tick.
- The wrong-answer feedback's minimum time is enforced by the shot; the pad sends `next` freely.

## The question maker (`src/game/drill`)
`questionForItem(itemId, solver, rng)`, `wholeQuestion(millItemId, callItemId, solver, rng)`, `matchQuestion(solver, rng)`, `isFairWhole`, `FAIR_FALLBACK`. Wrong-kind ids throw.
- **Fallbacks (T20).** When no fair shot is found, `wholeQuestion` returns the full IPSC at 300 while keeping the two item ids. Detect it (`q.plate === FAIR_FALLBACK.plate && q.range === FAIR_FALLBACK.range`) and **do not apply the milling item's grade to memory** on a fallback (grade only the call item; the question still counts as a shot). The 66% IPSC in its farthest band falls back 46–100% of the time depending on the load, so this matters.

## Mirage (`src/game/mirage`)
`promptText`, `correctionText`, `correctionRows`, `missTexts(q, grade, rifle)` (values with units; empty strings for cause `time`), `mirageSpeaking(w)`, `drawMirageRow`, `drawBubble`, `moodRows(mood, n, …)` (for the title's line), `MIRAGE_POS`, `BUBBLE_RECT`.
- `stepAsked` replaces the bubble. **T20:** after `mirageSays open` (and `stage`), wait until `!mirageSpeaking(w)` plus 0.6 s (cap the wait at 4 s) before the first `askQuestion`, or the opening is never read. After a miss, emit `mirageSays correct` right after `questionGraded`; `mirageSpeaking` stays true through a correction, so don't gate on it there.
- For the `open` mood the module picks by lesson kind itself (`OPEN_LINES`).

## The pad (`src/game/pad`)
`cmdAt(w, x, y)`, `cmdForKey(code)`, **`cmdForKeyIn(w, code)`** (T21: `GameScene` must call this one), `inScope`, `padMode`, `padEntry`. While `shot.q` is null a tap below the scope still gives `next` (a stand-in for the old e2e).

## The card strip, HUD, juice
- Card strip: follows `lesson.cardOpen`; hides itself during a wrong feedback. While open it covers Mirage's row.
- HUD reads `lesson.shots`, `lesson.stage`, `run.lives`, `lesson.coldBore`; listens to `runStarted`, `lifeLost`, `runOver`. **T20:** emit `runStarted` after setting shots, stage (`n: 1`) and the target.
- Juice: `dropPatch(w, unit)`, `drawPatchDrop(r, unit, t, x?, y?, scale?)` and `PATCH_TIME` (T21: the results overlay should call `drawPatchDrop` itself and emit `sfx patch`).
- **T21:** keep calling `game.step` for about 1.2 s after `runOver` before showing results, so the cease-fire dim, the mark and the HUD's sparks play out.

## The scope view (`src/game/scopeview`)
`imageScale`, `layoutScene`. T22's reticle preview can copy its drawing approach (`draw.ts`) but must not import private pieces.

## Save (`src/meta`), for T21–T23
The API is in `tickets/T04-save.md` → Notes. Points that matter:
- `recordLesson(summary, memory, today)` returns `LessonResult` (`xp` includes `bonus`, the first-of-day 10; plus `firstTimeDone`, `newBest`). `patch` is a unit id like `'u3'` → sprite `patch_u3`.
- `streak(today?)` and `coldBoreRun(today?)`: pass the `today` the scene uses so `?day=` works.
- T21: switch `GameScene` to `recordLesson`, then delete `recordRun`, `RunResult`, `Progress.highScore` and the stick settings (and fix `src/meta/save.test.ts`). Remove the scaffold's neon (`SCAFFOLD_ACCENTS`, `VOID`, `CYAN`, `PINK`, `VIOLET` uses) from the scenes you own.
- T22: `saveProfile(i, rifle)` returns whether it reset memory; ask first when `ballisticsChanged(old, draft) && profileHasMemory()`. A `+` tab is `saveProfile(i, activeRifle())` then `setActive(i)`.
- T20: `summary.bestStage` is the best stage's hits (8 when clean).
- T23: records are on `getSave()` (`streak.best`, `coldBore`, `match`). Print the hundreds (or the 50s) only: 25-yard steps print too small.
- `ui_select` and `ui_confirm` are the same preset. T21: use `ui_select` in the scenes you own.
- The solver has no "out of reach" flag; a load that can't reach 1000 repeats its last entry. T22 may show nothing special.
