# T28 — Target size: the player sets how big the gauge bars are
Status: done
Wave: after 5 (a feature added to the shipped app) · Depends on: T27 · Blocks: —

## Goal
A test user asked for "the ability to set a target size and be able thereby to decide how forgiving the drills are". The drills that fly a shot at a gauge bar (`dope`, `windDope`, `call`) are graded by the impact on the bar, and the bar is the tolerance; so a TARGET setting that makes the bar bigger makes them more forgiving, with no second grading rule.

## Owns
`e2e/target.spec.ts`, this ticket. Additive changes in `src/content/grading.ts`, `src/meta/schema.ts`, `src/sim/world.ts`, `src/game/drill/index.ts`, `src/game/lesson/index.ts`, `src/scenes/GameScene.ts`, `src/scenes/SettingsOverlay.ts`, `tests/sim/harness.ts`, their tests, the docs and the README.

## Requirements
1. A setting `target`, a level 0..3 of `TARGET_SIZES`, default 0 (the standard bar), normalized on load (an older save gets 0).
2. A row `TARGET  STANDARD / 0.4 MIL / 0.6 MIL / 1.0 MIL` (`1 / 2 / 3 MOA` on a MOA scope) in Settings, from the title and from a string's pause menu, taking effect with the next question asked.
3. A gauge bar's graded dimension is the target's size, or its standard size when that is bigger. Level 0 makes exactly the questions made before.
4. Nothing else changes: the same items, ranges and winds from the same seed; plates, `whole` shots, credit and XP as they were.

## Acceptance criteria
- [x] TARGET is saved, defaults to STANDARD, and an old save loads on the standard bar
- [x] `dope`, `windDope` and `call` bars are the size set; at STANDARD every question is identical to before
- [x] A string asks the same questions and leaves the same stats and memory at every size (`dopeBot`)
- [x] An answer two clicks out fails `u1-test` at STANDARD and passes it at every bigger size
- [x] e2e: set under a pause in the real app, the next bar is 0.6 mil and a come-up two clicks over hits it
- [x] Looked at in headless Chromium, iPhone 13 (see Notes)
- [x] format, build, test, lint, e2e pass; committed

## Contracts touched
`src/sim/world.ts` (`World`, `WorldOptions`).

## Contract changes
All additive.

- `World.target: number` and `WorldOptions.target` (`src/sim/world.ts`): the setting's level, written like `turrets` (GameScene from the setting each tick; a harness; a test), read by the director when it makes a question.
- `Settings.target: number`, `DEFAULT_SETTINGS.target = 0` (`src/meta/schema.ts`). The save version is still 1: the field is normalized in.
- `src/content/grading.ts`: `TARGET_SIZES`, `TARGET_LEVELS`, `targetLabel(level, unit)`.
- `src/game/drill`: `questionForItem(itemId, solver, rng, target = 0)`; `targetTolerance(tol, target, unit)`.
- Harness: `SimOptions.target`.

## Notes

### How it works
`GameScene` writes `world.target` from the setting before every tick; the director passes it to `questionForItem`, which makes the bar `max(standard tolerance, size / 2)` to each side. Grading is untouched: the shot is flown and tested against the bar as before. The rng is drawn from exactly as before, so a seed asks the same questions at every size.

### Calls I made (the owner was away)
1. **"Target size" is the gauge bar's size**, set once in Settings, not per string. The tester's words were about how forgiving the drills are, and the bar is the tolerance.
2. **Sizes are in the rifle's scope unit**, each a whole number of clicks a side: 0.4 / 0.6 / 1.0 mil, 1 / 2 / 3 MOA. One list in MOA for everyone would have given mil scopes sizes that fall between clicks (1 MOA is ±0.145 mil: no more forgiving than one click). The two lists are not conversions of each other (0.6 mil is 2.06 MOA; 1.0 mil is 3.4).
3. **Only bigger, never smaller.** STANDARD is what shipped. A tighter-than-one-click bar would be finer than the turret.
4. **Credit, XP, spaced repetition and the Qualification do not look at the size.** A player on a 1.0 mil target can master items and pass tests with answers five clicks out. That is what was asked for, but it does make patches mean less; if it matters, the size could be shown on the results, or tests held to STANDARD.
5. **Plates are not resized**, and a `whole` shot's call item is still graded on the standard call tolerance. Milling depends on the plate's real size.
6. **The bar starts at the standard bar's power**, so the bigger target is seen bigger. (As first written, a 0.6 mil bar started at low power and looked smaller than the standard one.)
7. **A tap on the row steps round the four sizes**; left / right step and stop at the ends.
8. No row on onboarding, no dev flag.

### Looked at (headless Chromium, iPhone 13, screenshots read)
The Settings overlay over a string with the TARGET row at `0.6 MIL` (seven rows fit); `u1-open` at 400 yd on the standard bar and on the 0.6 mil bar, both at high power.

### Not verified
- Not looked at on a MOA scope in the running app (the unit tests and the bots cover MOA), nor at 320×568, nor on a real phone.
- The wind and call bars at the bigger sizes were not looked at, only the elevation bar.
- The balance table was not rerun for a learner on a bigger target.
