# Wave 4 notes: for the integration ticket

Waves 1 to 3 are merged. `npm run build`, `test` (1047) and `lint` pass on `main`. `npm run e2e` fails 4 of 6: `e2e/smoke.spec.ts` still expects the wave-0 stub (a fresh browser on the title, PLAY starting a string, every tap counting a shot). **Fix the smoke test first** so the suite is green again (a fresh save lands on `OnboardingScene`; with `?save=mid`, `play` opens `CourseScene`; a string is played by answering). T26 writes the full suite later.

Every earlier ticket's Notes and both earlier wave notes list follow-ups addressed to T24. Read them all. The ones the coordinator has seen in the running app or judged most important:

## Must fix
1. **The question can't be read while the card is open.** In every card-open string the card strip (y 214–250) covers Mirage's row for the whole string, so the plate's size, the wind call and Mirage's corrections are never seen: the string can't be played. The prompt must be readable at all times. Decide the layout and make it work at 240×400 with no bands and on tall phones with bands. One option: when the card is open, the strip keeps its place and the prompt (one line, `promptText`) is drawn in a `DUSK` strip across the top of the playfield (y 16–28, where the scope leaves the corners clear) or over the bezel's top; another: on screens with a bottom band the card strip lives in the band and Mirage keeps his row. Whatever you choose, a correction after a miss must also be readable (the strip already hides during a wrong feedback).
2. **Dropped keys.** `GameScene` keeps one command per tick, so fast typing loses digits at low frame rates. Queue commands (a small ring buffer, one consumed per tick).
3. **Cold Bore's cap.** The design says the string ends when each planned item has been right once, capped at 20 shots; the director caps at `spec.target` (the item count), so a missed item rarely gets its retry. Make it the design's rule and make the HUD bar show items cleared of items planned.
4. **Unfair whole shots.** `wholeQuestion` falls back to an easy IPSC at 300 for 46–100% of draws of the farthest 66%-IPSC band (numbers in `tickets/T13-drill.md`). The director already doesn't grade the milling item on a fallback. Better: keep items that are unfair for *this rifle* out of whole-shot pools altogether (compute once per string from the solver), so fallbacks become rare, and say what the fallback rate is afterwards.
5. **The stage score.** At the end of a Match stage the score is a toast. Fine; check it reads, and that Mirage's next "STAGE n" line follows it.
6. **Results bonuses.** Check the results screen's bonus lines against what the director actually awarded; if they can differ, carry the bonus parts in `LessonSummary`.
7. **`ui_select` / `ui_confirm`**: pick `ui_select`, rename callers, delete the alias.
8. **Dead scaffold code**: `src/input`'s stick and `InputSettings`, `icon_life`, the scaffold's neon ramps in `palette.ts` if nothing uses them, `tools/autopilot.mjs`'s bot path (it drives `input.writeIntent`, which this app doesn't use: make it drive `world.input` the way `tests/sim` does, since screenshots and ad capture at later stages need it).

## Look at
- Mirage faces left, away from his bubble, and is drawn side-on. If flipping the sprite (`flipX`) makes the row read better, do it.
- The light-wind edge: a call whose true hold rounds to 0 has no right side; check grading and Mirage's correction don't scold the side.
- A wind hold wider than the view (about 5 mils at low power) can't be laid: confirm none can be asked for any example load, or cap the call.
- The `MISS` mark sits over the bottom of the reticle; the miss callout in the scope ("HIGH 7.0") should not collide with it.
- The HUD's finish sparks and the cease-fire dim need the scene to keep stepping after `runOver` (T21 does this: check it).
- Onboarding doesn't ask imperial or metric. Add a units choice to its load step if it fits without a fourth step.
- `src/ui/fields.ts` and `src/ui/reticlePreview.ts` aren't exported from `src/ui/index.ts`; add them.
- `docs/tech-stack.md`'s module table: bring every row up to date.
- `·` and `°` aren't in the fonts, and the font must not change: the screens draw them as rects. Leave that.

## Process
- Use the repo's Playwright in headless Chromium against `http://127.0.0.1:5124` for looking (`?mute` always), screenshots into a `t24/` scratch subfolder, and look at the screenshots. Don't start Vite with `--host`. Stop the dev server before `npm run e2e`.
- You can't hear the sounds or feel the haptics: list them as human checks in Notes.
