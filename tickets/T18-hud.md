# T18 — HUD: progress, misses, the stage clock, pause
Status: done
Wave: 2 · Depends on: T05 · Blocks: T24

## Goal
The top row during a string: the progress bar, the three miss pips in a Qualification, the stage and par clock in the Match, and the pause button.

## Owns
`src/game/hud/**`, `tools/sections/hud.ts`

Everything else is read-only. This ticket's file (`tickets/T18-hud.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/art-direction.md` → "UI" (HUD), "Motion and juice" (`lifeLost`, a string finished). `docs/design.md` → "The screen", "Strings". `src/game/hud/` as it stands (layout with bands, `hudPauseHit`, `hudLayout`: keep these exports and the pause button's 44 CSS px hit area), `src/sim/types.ts` (`Lesson`, `Stage`). `../book-smart-blackjack``/src/game/hud/` (index, layout, tests): the same HUD with strikes and a progress bar; port it.

## Requirements
1. Replace the scaffold's score and lives with: a progress bar filling as `lesson.shots / spec.target` (in the Match: the stage's shots of 8); three `icon_strike` pips when `lesson.maxStrikes > 0`, filled from the left as `run.lives` drops, the newly filled pip flashing white for 2 frames on `lifeLost`; in the Match, `STAGE n` and the par clock `m:ss` (turning `ALERT.light` under 20 s); `icon_snow` in Cold Bore until the first shot is graded; `icon_pause` at the right.
2. On `runOver { victory: true }`, 12 gold sparks along the bar (emit nothing; draw them here from a presentation rng, or ask the fx module through an existing event if one fits).
3. Bands: with HUD bands the row sits in the top band; without, it overlays y 0–15 of the playfield, which the scope leaves clear. Draw in buffer coordinates with the offset and shake zeroed, as the scaffold's HUD does.
4. Numbers formatted only when they change (`NumberText` is already there).

## Tests
Port and adapt the sibling's HUD tests: layout with and without bands, the pause hit area, bar fill, pips by lives, the clock's text, no allocation in steady frames. Gallery section `HUD`: each string kind, with and without bands (`?h=480`).

## Acceptance criteria
- [x] Gallery shows the HUD for open, Qualification (0, 1, 2 misses), Cold Bore and Match states (say in Notes what you saw)
- [x] `e2e` still finds the pause button (`__game.pause()` unchanged)
- [x] build, test, lint pass; committed

## Out of scope
Anything below y 16. Counting misses (T20).

## Contracts touched
None.

## Ports
Dev server `5118` (`npm run dev -- --port 5118`), always with `?mute` on the URL. E2E: `E2E_PORT=5168 npm run e2e`.

## Contract changes
None. `src/game/hud/index.ts` keeps `hudModule`, `setHudViewport`, `hudPauseHit`, `hudLayout`, `computeHudLayout`, `NumberText` and the layout types; `layout.ts` is untouched. `formatHudScore` (the scaffold's score formatter) is gone: nothing outside the HUD used it.

## Notes
**What is there.** `src/game/hud/index.ts` (ported from the sibling), `hud.test.ts` (26 tests), `tools/sections/hud.ts` (gallery section `HUD`).

**The row** (buffer px, 9 px high at `hudLayout().topRowY`):
- Every string but the Match: the bar x 6–170, the pips at x 180, 192, 204, pause at the right. The bar is `lesson.shots / spec.target` (`barFraction(w)`), eased over 0.3 s with the new part flashing `GOLD.hot` for 0.15 s.
- Cold Bore: `icon_snow` in the first pip slot while `lesson.spec.kind === 'review'` and `lesson.coldBore === null`.
- The Match: `STAGE n` at x 6, the bar between it and the clock (`stage.shots / STAGE.shots`), the clock right-aligned at x 214. The clock shows `ceil(stage.timeLeft)` as `m:ss`, so it reads 0:00 only when the time is gone; it is `ALERT.light` while `timeLeft < 20`.

**Calls I made**
- The HUD reads the world and listens to `runStarted`, `lifeLost` and `runOver` only. It does **not** need `lessonProgress`: the bar's ease and flash start when the fraction it reads goes up, so the director (T20) only has to keep `lesson.shots`, `lesson.stage` and `run.lives` right. When the fraction goes down (a new stage, a restart) the bar empties at once instead of sweeping back.
- `runStarted` snaps the bar to where the string is (`?t=`), and clears the flash and the sparks. T20 should emit it after setting `lesson.shots`, `lesson.stage` and (Cold Bore) the spec's `target`.
- The pip flash is counted in ticks (`world.tick`), not seconds, so it is two drawn frames wherever the HUD's system falls in the order. The pip that flashes is `maxStrikes - livesLeft - 1`.
- The sparks are drawn here (no existing event fits): 12 in a pool, spread along the bar, from a presentation rng seeded `hud:<run seed>`, never `world.rng`. They last up to 0.9 s, pop up from the bar and fall, so for a few frames some are below y 16, over the scope's top edge. They only move while `game.step` runs: if the scene stops stepping the moment `runOver` fires, they freeze in place. T21/T24: keep stepping for about a second after `runOver`, or they will not be seen.
- A spec with `target` 0 outside the Match (Cold Bore before the director sizes it) draws an empty bar rather than dividing by zero.
- `STAGE 0` is drawn as it stands if the director has not set `stage.n`: T20 sets it to 1 when the Match starts.
- Bands are `DUSK.dark` with a 1 px `GOLD.dark` edge against the playfield, top and bottom. The bottom band is empty: the sibling's lesson name there was not asked for, and below y 16 is out of scope.
- A safe-area inset at the right squeezes the bar and slides the pips and the clock left, as the sibling does.
- Steady frames build no strings and allocate nothing: `STAGE n` and the clock go through `NumberText` (the clock is keyed on whole seconds), text and sprite options are constants.

**What I saw** (gallery `HUD` at 2×, Chrome, over the LAN address): open and peek with the gold bar on its dark track; the Qualification with 0, 1, 2 and 3 orange pips filled from the left; Cold Bore with the snowflake in the first pip slot before the first shot and without it after; the Match with `STAGE 3` and `1:36` in paper, `STAGE 12` and `0:17` in orange with the bar still clear of both, and a live clock counting down; at 480 the row in the top band with the gold edge under it, both for a Qualification and the Match; the bar's bright leading flash; the 12 sparks along the bar on a finished string (captured frame by frame from the canvas).

**Not verified**
- The two-frame white pip flash by eye: it is covered by a unit test, but I did not catch it in a screenshot.
- The HUD over the real scope, pad and Mirage (those modules are other wave-2 tickets), and on a device with a notch.
- The 520 case and the 400 overlay case in the gallery were rendered but I only looked closely at the 480 ones.
