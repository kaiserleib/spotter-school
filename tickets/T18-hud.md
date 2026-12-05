# T18 — HUD: progress, misses, the stage clock, pause
Status: todo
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
- [ ] Gallery shows the HUD for open, Qualification (0, 1, 2 misses), Cold Bore and Match states (say in Notes what you saw)
- [ ] `e2e` still finds the pause button (`__game.pause()` unchanged)
- [ ] build, test, lint pass; committed

## Out of scope
Anything below y 16. Counting misses (T20).

## Contracts touched
None.

## Ports
Dev server `5118` (`npm run dev -- --port 5118`), always with `?mute` on the URL. E2E: `E2E_PORT=5168 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
