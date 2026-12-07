# T28 — Target size: the player sets how big the gauge bars are
Status: done
Wave: after 5 (a feature added to the shipped app) · Depends on: T27 · Blocks: —

## Goal
A test user asked for "the ability to set a target size and be able thereby to decide how forgiving the drills are". The drills that fly a shot at a gauge bar (`dope`, `windDope`, `call`) are graded by the impact on the bar, and the bar is the tolerance; so a TARGET setting that makes the bar bigger makes them more forgiving, with no second grading rule.

## Owns
`e2e/target.spec.ts`, this ticket. Additive changes in `src/content/grading.ts`, `src/meta/schema.ts`, `src/sim/world.ts`, `src/game/drill/index.ts`, `src/game/lesson/index.ts`, `src/scenes/GameScene.ts`, `src/scenes/SettingsOverlay.ts`, `tests/sim/harness.ts`, their tests, the docs and the README.

## Requirements
1. A setting `targetSize`, a size in mils, default the standard bar (0.2 mil: one click to each side), normalized on load (an older save gets the standard bar). The owner's words: "we want to ask them what size they want the target to be".
2. A row `TARGET SIZE  0.2 MIL / 0.4 MIL / 0.6 MIL / 1.0 MIL` (`0.5 / 1 / 2 / 3 MOA` on a MOA scope) in Settings, from the title and from a string's pause menu, taking effect with the next question asked.
3. A gauge bar's graded dimension is the size set, or its own tolerance when that is bigger. The standard size makes exactly the questions made before.
4. **A Qualification is always shot at the standard size**, whatever is set (the owner: "it's fair to require that qualifications only apply for the standard size").
5. Nothing else changes: the same items, ranges and winds from the same seed; plates, `whole` shots, credit and XP as they were.

## Acceptance criteria
- [x] TARGET SIZE is saved, defaults to the standard size, and an old save loads on the standard bar
- [x] `dope`, `windDope` and `call` bars are the size set; at the standard size every question is identical to before
- [x] A string asks the same questions and leaves the same stats and memory at every size (`dopeBot`)
- [x] An answer two clicks out misses every shot of `u1-peek` at the standard size and hits every one at each bigger size
- [x] A Qualification plays identically (same hash) at every size set, and two clicks out still ends it in a cease-fire
- [x] e2e: set under a pause in the real app, the next bar is 0.6 mil and a come-up two clicks over hits it; `u1-test` after it is on the 0.2 mil bar and the same answer misses
- [x] Looked at in headless Chromium, iPhone 13 (see Notes)
- [x] format, build, test, lint, e2e pass; committed

## Contracts touched
`src/sim/world.ts` (`World`, `WorldOptions`).

## Contract changes
All additive.

- `World.targetSize: number` and `WorldOptions.targetSize` (`src/sim/world.ts`): the setting, mils, written like `turrets` (GameScene from the setting each tick; a harness; a test), read by the director when it makes a question.
- `Settings.targetSize: number`, `DEFAULT_SETTINGS.targetSize = STANDARD_TARGET_SIZE` (`src/meta/schema.ts`). The save version is still 1: the field is normalized in. (For a day it was `Settings.target`, a place in the list; such a save is read as that place's size.)
- `src/content/grading.ts`: `TARGET_SIZES`, `STANDARD_TARGET_SIZE`, `TARGET_SIZE_MIN` / `MAX`, `targetSizeIn(mils, unit)`, `targetSizeLabel(mils, unit)`, `stepTargetSize(mils, unit, dir, wrap?)`.
- `src/game/drill`: `questionForItem(itemId, solver, rng, targetSize = STANDARD_TARGET_SIZE)`; `targetTolerance(tol, targetSize, unit)`.
- Harness: `SimOptions.targetSize`.

## Notes

### How it works
`GameScene` writes `world.targetSize` from the setting before every tick; the director passes it to `questionForItem` (or the standard size, in a Qualification), which makes the bar `max(its own tolerance, size / 2)` to each side. Grading is untouched: the shot is flown and tested against the bar as before. The rng is drawn from exactly as before, so a seed asks the same questions at every size.

### Calls I made (the owner was away)
1. **"Target size" is the gauge bar's size**, set once in Settings, not per string. The tester's words were about how forgiving the drills are, and the bar is the tolerance.
2. **The standard size is the one-click bar that shipped: 0.2 mil (0.69 MOA) on a mil scope, 0.5 MOA on a MOA scope.** The owner wrote "standard (1moa?)"; it is smaller than 1 MOA, and I left it, since making it 1 MOA would loosen every Qualification on a MOA scope to two clicks and change nothing on a mil one. `1 MOA` is the next size up.
3. **Sizes are offered in the rifle's scope unit**, each a whole number of clicks a side. One list in MOA for everyone would have given mil scopes sizes that fall between clicks (1 MOA is ±0.145 mil: no more forgiving than one click). The setting is kept in mils and read as the nearest of the unit's sizes by ratio, which pairs the two lists in order (0.6 mil with 2 MOA, 1.0 mil with 3 MOA), though they are not conversions of each other.
4. **Only bigger, never smaller than standard.** A tighter bar would be finer than the turret.
5. **Only Qualifications are held to the standard size.** Cold Bore and peek strings give spaced-repetition credit at the size set, so an item can still be mastered on a big target; the patches cannot be earned that way. Nothing on screen says a Qualification ignores the setting: the bar is simply the standard one.
6. **A call bar is wider than the two smallest sizes say** (its tolerance is at least 0.4 mil across), so `0.2` and `0.4 MIL` are the same for wind calls.
7. **Plates are not resized**, and a `whole` shot's call item is still graded on the standard call tolerance. Milling depends on the plate's real size.
8. **The bar starts at the standard bar's power**, so the bigger target is seen bigger.
9. **A tap on the row steps round the four sizes**; left / right step and stop at the ends.
10. No row on onboarding, no dev flag.

### Looked at (headless Chromium, iPhone 13, screenshots read)
The Settings overlay over a string with the TARGET SIZE row at `0.6 MIL` (seven rows fit); `u1-open` at 400 yd on the standard bar and on the 0.6 mil bar, both at high power.

### Not verified
- Not looked at on a MOA scope in the running app (the unit tests and the bots cover MOA), nor at 320×568, nor on a real phone.
- The wind and call bars at the bigger sizes were not looked at, only the elevation bar.
- The balance table was not rerun for a learner on a bigger target.
