# T29 — Pad and turret together; elevation below zero
Status: done
Wave: after 5 (features added to the shipped app) · Depends on: T28 · Blocks: —

## Goal
Two things about how an angle gets in.

**A. Both inputs at once.** The owner: "Let's add an option to allow either turret or numpad entry on the screen at the same time." INPUT gains a third value, BOTH: on an angle step the player sees a turret and the number keys together and may use either, or mix them, for the same answer.

**B. Elevation below zero.** A tester: "Using 77gr 223 I put in that I have a 200yd zero. That means my 100 dope is -1.75 but there's no way to do that with a turret." It was true of the pad too: the solver gave a negative come-up inside the zero range, the turret stopped at zero and the pad had no sign, so that question could not be answered right in any mode. Elevation is now signed wherever it is entered and written `D 0.5` wherever it is shown.

## Owns
`e2e/both.spec.ts`, `e2e/below-zero.spec.ts`, `src/game/shot/both.test.ts`, this ticket. Additive changes in `src/sim/types.ts`, `src/sim/world.ts`, `src/meta/schema.ts`, `src/debug/flags.ts`, `src/content/turret.ts`, `src/optics/index.ts`, `src/ui/pad.ts`, `src/ui/turret.ts`, `src/game/shot/**`, `src/game/pad/**`, `src/game/mirage/words.ts`, `src/game/scopeview/state.ts` and `draw.ts`, `src/gfx/dopecard.ts`, `src/scenes/GameScene.ts`, `SettingsOverlay.ts`, `OnboardingScene.ts`, `tools/sections/turret.ts`, `tests/sim/**`, `e2e/helpers.ts`, `e2e/turrets.spec.ts`, their tests, the docs and the README.

## Read first
`docs/design.md` → "Controls", "The screen"; `tickets/T27-turrets.md` (Notes and Contract changes).

## Requirements
### A. Both
1. `input: 'pad' | 'turrets' | 'both'` (label `BOTH`), stepping round the three in Settings (title and pause) and on onboarding's scope step. Default `pad`; an old save normalizes as before.
2. On `elev` and `windTyped`, a turret and the number keys together. Typing sets the value and the drum follows without a click; swiping sets the value and the entry line shows it, and a digit after that starts a fresh entry; the side works from the key or by dialing through zero; ENTER submits what is showing through the pad's code path; nothing entered at zero can be sent.
3. A layout that fits 240×400 with no bands and keeps every key at least a pad key tall (29 px). Mirage's row, the entry line and the scope do not move. Other steps look exactly as on the pad.
4. Keyboard: digits, `.`, Backspace type; arrows turn the drum (Shift = ten); `L` / `R` set the side; Enter submits.
5. Through `world.input`, deterministically; unit tests, a bot playthrough in mil and MOA, an e2e spec, the gallery.

### B. Below zero
6. Elevation is signed where it is entered: positive up, negative down. Shown as `D 0.5` (never a minus) on the entry line, the scope's plaque, Mirage's corrections, the miss list, the dope card, its strip and the printed card.
7. The elevation turret dials through zero, engraved `D2 D1 0 U1 U2`, to a stop below; ZERO returns it to 0.
8. On the pad (and in BOTH) the L/R key is a live U/D key on an `elev` step, default U; keyboard `U` / `D`.
9. Grading unchanged in rule. Down answered as up is wrong, and the correction names the direction.
10. The rest of the chain checked for "elevation ≥ 0"; tests for 200 and 300 zeros in all three modes, mil and MOA; an e2e case with the tester's rifle.

## Tests
- `src/meta/schema.test.ts`: `both` kept on load, anything else on the pad, the row's order both ways. `src/debug/flags.test.ts`: `?both`.
- `src/ui/turret.test.ts`: `bothLayout` (the pad's sixteen keys, no nudges, the strip 238×29, every key 29 tall and at least 38 wide, nothing overlapping, inside y 278–400, no dead strips, hit-testing of keys and of the whole strip, `top`); the strip's projection; the engraving `U12` / `D2`.
- `src/game/shot/both.test.ts`: which steps have both; typed → the drum follows (every key, the pad's typing rules, off-click and past-travel numbers, no turret sound or haptic); dialed → the entry shows it (clicks heard and felt, the stops); mixing (dial then type, type then dial, three times over, a key and a click in one tick, empty sent as zero); the side from the key, from the drum, and from both, for holds and for elevations; **the same `said`, `dialed` and grade in pad, turrets and both, four ways of entering it in both**, right and wrong, both sides, mil and MOA.
- `src/game/shot/dial.test.ts`, `shot.test.ts`: the elevation turret through zero and at its new stops (mil and MOA), `said.elev` negative, zero never `-0`; the side keys on a typed elevation; a new question starts up again.
- `src/game/pad/pad.test.ts`: the both mode (keys, live set, the strip, hit-testing, keyboard, caret, side letter, dimmed in flight, the pressed look); the U/D key on the pad; `U` / `D` / `L` / `R` per step and mode; the entry line's `D`, and `U … D …` after a miss dialed the wrong way.
- `src/optics/optics.test.ts` (`formatElev`), `src/gfx/dopecard.test.ts` (rows read `D`, the strip's closed-up form fits its column), `src/game/mirage/mirage.test.ts` (miss texts and every correction template for a crossed elevation), `src/ballistics/index.test.ts` (the tester's rifle: the solver's reference numbers).
- `tests/sim/playthrough.test.ts`: BOTH clears `u1-test`, `u2-open`, `u7-peek`, `u8-test`, `u9-open` with no misses in mil and MOA, even questions typed and odd ones dialed, the same questions, stats and memory as the pad; determinism; wrong bot and learner. **Zeros of 200 and 300 × mil and MOA × pad, turrets, both**: `u1-open`, `u1-peek`, `u1-test`, `u2-open` with no misses, the 100 yd answer below zero; the whole course for both zeros in yards and metres; the direction wrong is a miss in every mode and the miss list says `U …` / `D …`; wrong bot and learner; a 100 zero is untouched.
- `e2e/both.spec.ts`: BOTH chosen in Settings; one elevation typed, one swiped, one by both; a hold dialed to the wrong side and flipped with the key; the layout at 320×568, 375×667 and 390×844. `e2e/below-zero.spec.ts`: .223 77 gr, MOA, the zero set to 200 on the rifle screen by touch; the 100 yd question answered down on the pad, answered up (a miss, high, and Mirage's correction), and answered down on the turret.
- Gallery: "Turrets" gains the elevation drum below zero; "Turret and number keys together" (`tools/sections/turret.ts`) is the combined layout: both turrets, mil and MOA, typed, dialed, below zero, mid-spin, at the stop, dimmed, and one to swipe.

## Acceptance criteria
- [x] INPUT steps PAD → TURRETS → BOTH, is saved, defaults to PAD, and an old save loads on the pad
- [x] In BOTH, `dope`, `windDope` and `call` show the strip and the keys; ranges, readings, the clock and the reticle hold are the pad's, unchanged
- [x] Typing moves the drum silently; dialing writes the entry with clicks and haptics; a digit after dialing starts afresh
- [x] The same number entered any way, in any of the three modes, is the same `said` and the same grade
- [x] The combined layout fits 240×400 with every key 29 px tall; no overlap; the entry line has not moved
- [x] The bots clear the BOTH playthrough with no misses in mil and MOA, typing and dialing by turns
- [x] A range inside the zero is answered right on the pad, the turret and both, mil and MOA, zeros of 200 and 300; the direction wrong is a miss that says so
- [x] The card, its strip, the plaque, the entry line, Mirage and the miss list write `D 0.5`, never a minus
- [x] Looked at in headless Chromium at 390×844 @3, 375×667 @2 and 320×568 @2 (see Notes)
- [ ] Sound, haptics and thumb feel: **not verified** (see Notes)
- [x] format, build, test, lint, e2e pass; committed

## Out of scope
A taller drum when a phone has a bottom band; nudge keys in BOTH; a `whole` shot dialed by the player; store screenshots of the new layout; the rifle screen's readout (`UP 8.6 MIL` at 1000, which is never below zero).

## Contracts touched
`src/sim/types.ts` (`Shot`, the `Cmd` comment), `src/sim/world.ts` (`World`, `WorldOptions`), the dev hooks and the bot interface.

## Contract changes
All additive, except two meanings that widened (marked ★).

- `Shot.both: boolean` (the number keys are beside the turret; `shot.dial` is true too) and `Shot.typed: boolean` (the entry on show was typed, so a digit adds to it; a dialed one is replaced).
- ★ `Shot.side`: on an `elev` step it is now the elevation's direction, -1 down, 1 up (it was unused there, always 1). I reused it instead of adding a field: the pad's side key, the bots' side handling, `entryChanged`'s `side` and the turret's sign all already carry it.
- ★ `Shot.clicks`, `Shot.dialed`, `Said.elev` can be negative on an elevation (`Truth.elev` always could).
- ★ `Cmd` `left` / `right` on a pad `elev` step pick down / up (they did nothing there). With `shot.both` they are the side key, not nudges, and `back` edits instead of zeroing.
- `World.both: boolean`, `WorldOptions.both` (written like `turrets`; enough by itself to put the turret up).
- `Settings.input` gains `'both'`; `INPUT_STYLES` has three; `nextInputStyle(style, dir?)` (`src/meta/schema.ts`). The save version is still 1.
- `TURRET.elevDown { mil: 10, moa: 35 }`; `dialMin('elev', unit)` is `-elevDown` in clicks (it was 0).
- `src/optics`: `formatElev(mils, unit, up = false)`.
- `src/ui/turret.ts`: `bothLayout(top?)`, `BOTH_COLS`, `BOTH_KEY_W`, `BOTH_DRUM_W`, `BOTH_DRUM_H`, `drawTurretStrip`, `stripColumn`. ★ `turretNumber('elev', n)` is `U3` / `D3` (it was `3`).
- `src/ui/pad.ts`: `PadState.vertical?` (the side key shows `U` / `D`).
- `src/game/pad`: `PadMode.turret.strip`, `PadMode.vertical`; `buildMode(kind, card, dial?, both?)`; `entryDir`, `entryPrefix`, `entryCaret` in `mode.ts`; `cmdForKey` knows `KeyU` / `KeyD`. ★ `PadMode.sideLive` is true on a pad `elev` step.
- `src/gfx/dopecard.ts`: `CardRow.elevStrip` (`D0.5`, closed up for the strip's 21 px column). ★ `CardRow.elev` is `D 0.5` for a negative come-up (it was `-0.5`).
- Scope view: `ViewState.dialedW`; the plaque widens for `D 1.75`.
- Dev: the flag `?both`. `__game.keys()` in BOTH lists the pad's sixteen keys and no `right`.
- Bots: `dialsNow(shot)` exported; every bot types even questions and dials odd ones on a `both` step, and enters an elevation below zero. Harness: `SimOptions.both`.
- `e2e/helpers.ts`: `ShotProbe.both / typed`; `dialTo` finishes with short swipes where there are no nudge keys; `answerStep` types on a `both` step and enters a negative elevation down.
- `e2e/turrets.spec.ts` (an existing spec, two edits): INPUT back to PAD is now two taps from TURRETS; "a swipe below zero turns nothing" became "it dials down, and ZERO brings it back".

## Notes

### A. Both: how it works
- `GameScene` writes `world.both` from the setting each tick; `beginStep` sets `shot.both` (and `shot.dial`) when it asks an angle step, so a change under a pause takes effect with the next step.
- **One invariant: the drum stands at what the entry line says.** Typed, `followEntry` puts `shot.clicks` at the nearest click of the entry (an empty entry is zero), clamped to the travel; dialed, `turnDial` writes the entry as on a turret and clears `shot.typed`. ENTER calls the same `typedStep` the pad uses, which is why `said` and the grade cannot differ; the tests enter each number four ways and compare with the pad and the turret alone.
- `turnDial` is the only place a click is sounded, so typing can't make one.

### B. Below zero: how it works
- The solver already gave negative come-ups inside the zero range, and `truthOf`, the flight (`impact.y = aimY + dialed − truth.elev`), the gauge bar, a `whole` shot's `dialed`, the scope view's trace and impact, and the HUD never assumed a sign: they needed no change. What assumed it: `dialMin`, the pad's dimmed side key, `typedStep` (unsigned), every place that formatted an elevation, the bots (`formatAngle` of a negative gave `-0.5`, which they could not type; the learner clamped its guess at zero), and the e2e helpers.
- **What the solver says for the tester's rifle** (.223 77 gr, 2750 fps, G7 0.19, 2 in sight height, standard air, zeroed at 200 yd): −0.49 mil = −1.69 MOA at 100 yd, which to the click is **D 0.5 mil / D 1.75 MOA**, the tester's number. Zeroed at 300: D 1.3 mil (D 4.50 MOA) at 100 and D 0.8 (D 2.75) at 200.

### Calls I made (the owner was away)
1. **The combined layout is one layout for every phone**: a drum strip 238×29 across the top, then three rows of six keys 38×29, ENTER three keys wide at the bottom right. It fills the pad's 122 px exactly. I did not use the bottom band on tall phones: one layout keeps hit-testing, the bots and the e2e identical everywhere, and the strip reads well as it is.
2. **No ±1 nudge keys and no ZERO in BOTH** (the brief allowed dropping the nudges before shrinking digits). Typing is the fine control, the arrow keys still click, and BACK clears.
3. **Key order**: `7 8 9 BACK CARD ZOOM` / `4 5 6 0 . L/R` / `1 2 3 [ENTER]`. The digits keep the pad's block on the left; `0` sits beside `6`.
4. **The entry starts empty**, with a caret, and the drum at zero. After dialing there is no caret, which is the cue that a digit will replace the number.
5. **BACK on a dialed number clears it** (and the drum goes to zero) rather than deleting its last digit.
6. **An empty entry is zero.** Typed back to nothing, the drum returns to zero; ENTER then sends zero, the turret's rule.
7. **A typed number the drum cannot show** (MOA `1.3`, or more than the travel) is still what is said, exactly as the pad says it; the drum stands on the nearest click or at its stop. A dial from there goes on from where the drum stands.
8. **The side**: the key sends the drum across zero to the same amount; dialing through zero changes the key; a drum brought back to exactly zero keeps the side the key shows (on a turret alone it resets to right). In BOTH the entry line always shows the hold's side, as the pad does.
9. **Keyboard conflict, decided**: in BOTH `L` / `R` (a hold) and `U` / `D` (an elevation) set the side and never nudge; the arrows are the drum's. On a turret alone `L` / `R` stay its nudges, as T27 made them, and `U` / `D` nudge the elevation turret too.
10. **No sound when the drum follows typed digits**, not even the optional soft tick: the key already sounds.
11. **INPUT steps PAD → TURRETS → BOTH → PAD** on a tap; left / right step either way and wrap.
12. **`U` is written only where it is needed.** A come-up reads bare (`4.7`), as it always has, on the entry line, the card and the plaque; `D` is always written. Where a miss was dialed the wrong way, both carry their letter: `U 1.75  D 1.75` on the entry line and "100 YD IS D 1.75 MOA. YOU DIALED U 1.75 MOA." The U/D key itself always shows which is picked. The brief said "show it as U/D the way wind shows L/R"; I held back the `U` so that every ordinary come-up in the app does not grow a letter. If the owner wants `U 4.7` everywhere it is `formatElev`'s third argument and `entryDir`.
13. **The drum is engraved `D2 D1 0 U1 U2`** as asked, with zero in rust like the windage drum.
14. **The stop below zero is 10 mil / 35 MOA**, not the 5 / 15 suggested: the example loads zeroed at 300 want 1.3 mil, but a subsonic load zeroed at 200 wants about 5. The pad has no limit.
15. **On the card's strip a down elevation is closed up** (`D1.75`): with the space it is 20 px in a 21 px column and the highlight ring cut the `D`. The full table and the printed card keep the space.
16. **The learner bot** still never guesses a come-up below zero, so its balance numbers for a 100 zero are unchanged; for a truth below zero it may guess either way.
17. **Rule 4 (no come-up literals in tests)**: the tester's −1.75 MOA is asserted only in the solver's own test file; every other test asks the solver.

### Looked at (headless Chromium, `?mute`, screenshots read)
- **BOTH**, at 390×844 @3, 375×667 @2 and 320×568 @2: an elevation step empty, with `4.7` typed (the index between 4 and 5, the plaque `4.7`), a hold dialed to `L 1.3` and typed `R 1.2`, a miss in flight and feedback (strip and keys dimmed, ENTER reading NEXT), and a `clockValue` step (the ordinary option keys). Nothing overlaps or spills; the digits and glyphs sit centred in the 38 px keys; the strip's numbers stay on its face.
- **The smallest viewport (320×568 @2)**: the layout is the same, scaled 1.33 CSS px per logical px: keys 50.7 × 38.7 CSS px, the strip 317 × 38.7. That is under 44 CSS px tall, **exactly as the pad's own keys are there** (the known `test.fixme` case in `e2e/layout.spec.ts`); no key is shorter than a pad key on any screen. The keys are narrower than the pad's (50.7 against 77 CSS px wide). On the Pixel project at 320 wide (1.14 CSS px per logical px) they are 43.4 wide by 33.1 tall: a hair under 44 wide as well. On 375 @2 and 390 @3 they are 59 to 62 wide by 45 to 47 tall.
- **Below zero**: the tester's rifle at 100 yd on the pad (`ELEVATION  D 1.75|`, the key reading `D`), answered up (MISS, `HIGH 3.50`, "100 YD IS D 1.75 MOA. YOU DIALED U 1.75 MOA.", entry `U 1.75  D 1.75`), on the turret (`D6 D4 D2 0 U2`, the plaque `D 1.75`), and in BOTH on a mil scope zeroed at 300 (card strip `D1.3 D0.8 0.0 …`, plaque `D 1.3`).
- The gallery's two turret sections at 1600 wide.

### Not verified
- **Sound and haptics**: unchanged presets, but nobody heard or felt them here; in particular that silence while the drum follows typing feels right.
- **A thumb**: the 38 px keys, the 29 px strip as a swipe target (it is the shortest swipe surface in the app), and whether the strip is too easy to brush when reaching for `7 8 9`.
- The printed card with a `D` row was checked by its HTML path sharing `row.elev`, not by printing.
- Onboarding's INPUT row reading `BOTH` was exercised by unit-level cycling and by the Settings e2e, not looked at in a screenshot.
- The balance table was not rerun for BOTH or for a non-100 zero.

### Follow-ups
- On tall phones the bottom band could take a taller drum or the nudge keys.
- Store screenshots and ad clips still show the pad (`?both` is there).
- If `U` should be written on every come-up, see call 12.
