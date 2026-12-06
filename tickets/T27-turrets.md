# T27 — Turrets: dial elevation and windage instead of typing
Status: done
Wave: after 5 (a feature added to the shipped app) · Depends on: T26 · Blocks: —

## Goal
The player can choose how an angle gets in: typed on the number pad, as before, or dialed on a turret that stands in the pad's place and is swiped a click at a time, with a click that is heard and felt. The owner's words: "An older popular ballistic calculator had turrets on the scope that the user could use to dial windage and elevation. Let's allow the user to choose whether they want numpad input or swipable turrets. The turrets should have haptic and audible clicks."

## Owns
`src/ui/turret.ts`, `src/game/shot/dial.ts`, `src/content/turret.ts`, `tools/sections/turret.ts`, `e2e/turrets.spec.ts`, and their tests. Additive changes in `src/sim/types.ts`, `src/sim/world.ts`, `src/game/game.ts`, `src/game/shot/index.ts`, `src/game/pad/**`, `src/ui/pad.ts`, `src/scenes/GameScene.ts`, `src/scenes/SettingsOverlay.ts`, `src/scenes/OnboardingScene.ts`, `src/meta/schema.ts`, `src/audio/presets.ts`, `src/debug/flags.ts`, `src/main.ts`, `tests/sim/**`, `e2e/helpers.ts`, the docs and the README.

## Read first
`docs/design.md` → "Controls", "The screen", "Questions"; `docs/tech-stack.md` → "Contracts", "Dev hooks"; `docs/art-direction.md` → "UI"; `tickets/T24-integration.md` Notes.

## Requirements
1. A setting `input: 'pad' | 'turrets'`, default `'pad'`, normalized on load (an older save gets `'pad'`). A row `INPUT  PAD / TURRETS` in Settings, from the title and from a string's pause menu, taking effect with the next step asked; the same row on onboarding's scope step.
2. Turrets answer the steps that ask for an angle: `elev` and `windTyped` (question kinds `dope`, `windDope`, `call`). `range` and `reading` stay on the pad; choice steps and `windHold` are unchanged.
3. The turret is drawn in the pad's area in the app's own pixel style: a knurled drum, a fixed index, engraved numbers and click ticks that scroll as it turns. One click is `CLICK` (0.1 mil, 0.25 MOA). Elevation 0 to 30 mil / 100 MOA, never below zero. Windage through zero, showing `L` or `R` and the amount, zero marked. A swipe turns it at a fixed number of px per click, with a little inertia on a flick that stops on a click. Two nudge keys, CARD and ZOOM as on the pad, a rust ENTER. Keyboard: arrows one click, Shift ten, Enter sends.
4. A click you can hear (`turret`, and a heavier `turret_mark` on a whole-number mark) and feel (`haptic` `light`), at most one per about 25 ms.
5. Through the sim: a signed `clicks` on `Intent`, consumed by the shot module, which keeps `shot.entry` / `shot.side` in step with the dial, emits the clicks' events, and submits through the same code as typing. Pad mode behaves exactly as before.
6. Bots can play on the turrets; a playthrough case; unit tests; an e2e spec by real touch drags; a gallery section.
7. The docs, the README and this ticket.

## Tests
- `src/game/shot/dial.test.ts`: click math in mil and MOA; travel; which steps are dialed; elevation clamps at zero and at its travel; the nudges and ZERO; windage sign and side; dialing then sending equals typing the same number (same `said`, same `dialed`, same grade), right and wrong, both sides, mil and MOA; one sound and one haptic per click; the tenth (or fourth, in MOA) is the heavy one; a fast spin is held to one sound per `soundGap` with even gaps; whole-number marks are still sounded in a spin.
- `src/ui/turret.test.ts`: the layout (drum and keys, nothing overlapping, CARD / ZOOM / ENTER exactly where the pad has them, every key a pad key tall); hit-testing; swipe → clicks (a click per 4 px, direction, every pixel counted however moves fall between ticks, slow swipes stop, a rested finger leaves no spin, a flick coasts, slows and stops on a click, the cap, catching a spinning drum, repeatability, "ten mils in two or three swipes"); the engraving's projection.
- `src/game/pad/pad.test.ts`: the turret mode per step, its live keys, taps, keys, the dimmed turret in flight and feedback, the entry line, the pressed look.
- `src/meta/schema.test.ts`: the setting's normalization.
- `tests/sim/playthrough.test.ts`: `dopeBot` on the turrets clears `u1-test`, `u2-open`, `u7-peek`, `u8-test` and `u9-open` with no misses, in mil (imperial) and MOA (metric), asking the same questions and leaving the same stats and memory as the same seed typed; determinism; the wrong bot and a learner on the turrets.
- `e2e/turrets.spec.ts`: TURRETS switched on in Settings, then `u1-open` dialed by touch drags to its results (also: the layout parts, a swipe below zero, the arrow keys with and without Shift, the click and haptic events); TURRETS picked in onboarding with a MOA scope, a wind dialed left through zero, a flick, ZERO, and INPUT switched back to PAD under the pause menu.
- Gallery: "Turrets" (`tools/sections/turret.ts`): both turrets, mil and MOA, standing, mid-spin, at the stop, dimmed, and one to swipe.

## Acceptance criteria
- [x] INPUT is saved, defaults to PAD, and an old save loads on the pad
- [x] With TURRETS on, `dope`, `windDope` and `call` are dialed; ranges, readings, the clock and the reticle hold are as before
- [x] The entry line and the scope's readout follow the dial; sending grades exactly as typing the same number
- [x] The shot module emits `turret` / `turret_mark` and a light haptic per click, at most one per 25 ms
- [x] `dopeBot` clears the turret playthrough with no misses; the existing suite is green and unchanged on the pad
- [x] The e2e spec plays `u1-open` to its results by real touch drags, and dials a wind left
- [x] Looked at in headless Chromium at 390×844 @3 and 320×568 @2 (see Notes)
- [ ] The click's sound and the haptic: **not verified** (no ears or hands here); see Notes
- [x] format, build, test, lint, e2e pass; committed

## Out of scope
Holding elevation in the reticle; dialing the whole shot's come-up yourself (a `whole` shot still dials the card's come-up for the range said); a zero stop the player sets; turret travel per rifle profile; a turret for the rifle screen's fields.

## Contracts touched
`src/sim/types.ts` (`Intent`, `Shot`, the `Cmd` comment), `src/sim/world.ts` (`World`, `WorldOptions`), the dev hooks and the bot interface.

## Contract changes
All additive.

- `Intent.clicks: number` (`src/sim/types.ts`): clicks the turret was turned this tick, signed (+ = up; right on the windage turret). `game.step` clears it with `cmd`.
- `Shot.dial: boolean` and `Shot.clicks: number`: the step on show is answered on a turret, and where the turret stands. `Shot.entry` on a turret step is what the dial reads (so up to 6 characters, `100.00`), and `Shot.side` follows the dial's sign.
- `Cmd`: no new commands. On a turret step `left` / `right` are one click down / up and `back` is zero (the comment says so).
- `World.turrets: boolean` and `WorldOptions.turrets` (`src/sim/world.ts`): written like `input` (GameScene from the setting each tick; a harness; a test), read by the shot module when it asks a step.
- `GameEvents`: none added. `entryChanged`, `sfx` and `haptic` are emitted by the shot module on a turret step.
- `src/game/shot` exports `isDialStep`, `dialMin`, `dialMax`, `dialText`, `clicksPerWhole`, `crossesMark`, `clickPitch`.
- `src/game/pad` exports `turretAt(w, x, y)`, `turretLive(w)`; `PadMode.turret: { kind, drum } | null`; `buildMode(kind, card, dial?)`; `turretKindOf(shot)`, `entrySide(shot)` in `mode.ts`.
- `src/ui/pad.ts`: `PadKeyKind` gains `'nudge'` (a key that carries `left` / `right` and is not the side key). `src/ui/turret.ts` is new and exported from `src/ui`.
- `Settings.input: InputStyle` (`'pad' | 'turrets'`), `INPUT_STYLES`, `DEFAULT_SETTINGS.input = 'pad'` (`src/meta/schema.ts`). The save version is still 1: the field is normalized in.
- Sfx ids `turret`, `turret_mark` (`src/audio/presets.ts`, with their own `SFX_LIMITS`); in the design's table.
- `src/content/turret.ts`: `TURRET` (travel, `pxPerClick`, the flick, `keyBig`, `soundGap`, `pitchSpread`).
- Dev: the flag `?turrets`; the hook `__game.turret()`; a `turret` part in `__game.layout()`.
- Bots: every bot dials when `shot.dial`; `SPIN_CLICKS` exported. Harness: `SimOptions.turrets`.
- `e2e/helpers.ts`: `ShotProbe.side / dial / clicks`, `turretProbe`, `waitTicks`, `swipeTurret`, `dialTo`, `clicksFor`; `answerStep` dials `elev` on a turret and now answers `windTyped` (dialed or typed).
- `tests/sim/playthrough.test.ts`: its `play()` helper now passes a caller's `onTick` through (it dropped it for every string but the Match).

## Notes

### How it works
- `GameScene` sets `world.turrets` from the INPUT setting before every tick. When the shot module asks a step (`beginStep`) it sets `shot.dial = world.turrets && (elev | windTyped)`, zeroes `shot.clicks` and puts `0.0` (or `0.00`) in the entry. So a setting changed under a pause takes effect with the next step asked, never in the middle of one.
- While `shot.dial`, `ask()` adds `input.clicks` and the nudges (`right` +1, `left` −1; `back` = zero), clamps to the turret's travel, and rewrites `shot.entry` (`dialText`: the number exactly as the pad would hold it), `shot.side` (the sign) and, for elevation, `shot.dialed` (so the scope's readout plaque follows). `enter` then goes through `typedStep`, the same lines that take a typed entry, which is why what is said and how it is graded cannot differ. The tests compare the two for the same number, right and wrong.
- The pad module shows `turretLayout()` in place of the number keys when `shot.dial` and the step is an angle, and keeps it up, dimmed, through the flight and feedback. The drum is presentation: it eases to `shot.clicks` and never writes the world.
- A swipe is turned into clicks by `spinTick` (`src/ui/turret.ts`) once per tick in `GameScene`: plain arithmetic on the pointer's moves, so the same moves give the same clicks, and the sim only ever sees whole clicks in `world.input`. Replays, bots and the hash are as deterministic as before.

### Calls I made (the owner was away)
1. **Which way a swipe turns it.** The scale follows the finger, like the view through the scope already does: swipe left and higher numbers come under the index (windage: toward R); swipe right for lower (toward L). So a left hold is dialed by dragging to the right, the same motion that lays the reticle left in a hold step. The keys are the other way to read: Right / Up and `+1 CLICK` are up (toward R). If this feels backwards on a phone it is one sign in `spinTick` (`s.acc -= moved`).
2. **Both drums are drawn the same way up** (scale running left to right), though a real windage turret sits on its side. One swipe direction for both, and the numbers read level.
3. **A ZERO key**, where the pad has BACK (the `back` command, so Backspace too). Not asked for; it cost nothing and a turret left at 9 mils needs a way home.
4. **No new commands.** The nudge keys are `left` / `right`, which a turret step would otherwise never use; `L` / `R` on a keyboard nudge too. Only the swipe and the arrow keys use the new `Intent.clicks`.
5. **Travel**: elevation 30 mil / 100 MOA, windage 15 mil / 50 MOA to each side (`TURRET` in `src/content/turret.ts`). Every answer the course can ask for is far inside these.
6. **The heavier click is the whole-number mark**: every tenth click in mils, every fourth in MOA (one minute), not literally every tenth in MOA, where it would land on 2.5, 5, 7.5.
7. **The rate limit is in the shot module** (`TURRET.soundGap`, 25 ms): at 60 ticks a second that is one click sound every other tick, 30 a second at most, evenly spaced. The haptic is limited with it (one per click *heard*), since thirty buzzes a second is already a lot for a phone's motor. In a spin, the click heard after a whole-number mark went by is the heavy one, so the marks are not lost. `turret` and `turret_mark` have their own voice limits (12 ms apart) so the mixer's default 30 ms gap can't swallow one on a hitched frame.
8. **Pitch varies by where the dial stands** (±2.4%, five steps), not by `world.rng`: drawing from the sim's rng would have made a turret string ask different questions from the same seed typed. The playthrough test checks they ask the same.
9. **A turret can be sent at zero.** The pad refuses an empty entry; a dial is never empty, and zero is a real answer (the come-up at the zero range).
10. **The readout plaque follows the elevation turret only.** There is no windage plaque on the scope, so on a wind step the entry line is where the dialed hold shows.
11. **After the step is answered the turret stays, dimmed**, rather than flipping to a dimmed number pad for the flight and back. Before the first question of a string the dimmed number pad is still what shows.
12. **Inertia**: a finger lifted while moving faster than 7 px a tick (420 logical px a second) leaves the drum spinning from that speed (capped at 24 px a tick), losing a tenth a tick, and it stops on a click. A slower lift, or a finger that rests before lifting, leaves none. Measured through `spinTick`: 150 px swiped in a fifth of a second and lifted moving is 37 clicks under the finger and 66 in all, so 10 mils is two swipes; the same distance without the flick is 37, so three. These numbers are tuned by arithmetic and by Playwright drags, **not by a thumb**: see below.
13. **Onboarding's INPUT row** is saved as it is tapped (it is a setting, not part of the rifle profile), and reads the same in Settings afterwards.
14. `?turrets` (dev) plays strings on the turrets without touching the setting, for screenshots and jump-to-moment URLs.
15. MOA numbers are engraved every second minute (16 px a minute is too tight for `100`); mil numbers at every mil.

### Looked at (headless Chromium, `?mute`, screenshots read)
- 390×844 @3: `u1-open` with the elevation turret at zero (the stop shows as blank paper left of `0`) and at 4.7 (entry line `4.7`, the scope's plaque `4.7`, the index between 4 and 5); `u7-test` with the windage turret at L 1.3 (entry `L 1.3`, zero in rust to the right of the index) and at R 0.8.
- 390×844 @2: a wrong elevation in `u2-test`: the turret dimmed in flight and in the miss feedback, ENTER reading NEXT, the entry line `8.7  7.5`, Mirage's "YOU DIALED 8.7 MIL". The Settings overlay over a string with the INPUT row.
- 320×568 @2: both turrets; onboarding's scope step with the INPUT row (it fits with room to spare).
- The gallery's "Turrets" section at 1600 wide: mil and MOA, both turrets, mid-spin.
- Nothing overlapped or spilled; the drum's numbers stay inside the face; every key is as tall as a pad key (the e2e spec asserts ≥ 44 CSS px on both phones; at 320 wide they are 38.7 px, the same as the pad's keys there).

### Not verified
- **Sound and haptics.** I can't hear `turret` / `turret_mark` or feel the haptic. The presets are short (12 ms and 23 ms against a pad key's 25 ms), quieter than a pad key, and distinct from `key` on paper (a higher, narrower noise tick over a low square "tock" instead of a 1250 Hz triangle); whether they read as a crisp mechanical click, and whether thirty a second is pleasant, needs ears. `tools/audio.html` plays them. Whether a light haptic every 33 ms in a fast spin is good or too much needs a phone (and iOS Safari has no vibration at all on the web; it works in the native shell).
- **Feel on a real phone**: 4 px a click (6.5 CSS px on a 390-wide phone), the flick thresholds and the swipe direction (call 1) were not tried with a thumb.
- MOA in the running app was played by the e2e spec and the bots and looked at in the gallery, but I did not read a screenshot of it in a string.
- The pad path of `answerStep`'s new `windTyped` case in `e2e/helpers.ts` (typing a wind and flipping L/R) is not used by any spec.
- The gallery's swipeable card ticks the spin once per animation frame, not per 60 Hz tick, so its inertia is only like the app's on a 60 Hz display.

### Follow-ups
- A learner on turrets is not in the balance table: the bots dial at three clicks a tick with no thinking time between clicks, so string durations on turrets are not modelled.
- A `whole` shot could let the player dial its come-up on the elevation turret instead of having the card's value dialed for them (a design change, not this ticket).
- Store screenshots and ad clips still show the pad; `?turrets` is there if one should show a turret.
