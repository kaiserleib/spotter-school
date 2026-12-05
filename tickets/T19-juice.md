# T19 — Juice: marks, the cease-fire, patch drop
Status: done
Wave: 2 · Depends on: T05, T07 · Blocks: T24

## Goal
The app's own effects on the pixel layer: IMPACT and MISS marks, sparks and ticks, the cease-fire dim, the mastered toast, and the patch that drops when a unit is passed.

## Owns
`src/game/juice/**`, `src/gfx/fx/fxSystem.ts` (only the two reactions wave 0 left there), `src/gfx/fx/fx.test.ts`, `tools/sections/juice.ts`, `tools/sections/fx.ts`

Everything else is read-only. This ticket's file (`tickets/T19-juice.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/art-direction.md` → "Motion and juice" (every row not owned by scopeview: marks, sparks, ticks, the cease-fire, the mastered toast, the patch), the `mark_*` and `icon_*` rows. `src/gfx/fx/` (the generic fx: particles, popups, toasts, shake; `fxSystem.ts` has a stand-in `onQuestionGraded`), `src/engine/events.ts`. `../book-smart-blackjack``/src/game/juice/juice.ts` and its tests: stamps scaling in, a spotlight dim, a cascade; port the techniques.

## Requirements
1. `juiceModule`: layers `marks` at z 75 and `cease` at z 90; a presentation-only system for timers; `init` subscribing. State in a `WeakMap`.
2. `shotLanded` hit → `mark_hit` pops in centred at (120, 196), holds 0.6 s; 6 `PLATE.hot` sparks from the scope's centre; `haptic light`. Miss → `mark_miss` scales from 2× to 1× over 0.12 s at the same spot and holds until the next `stepAsked`; `shake` 2 px / 0.2 s; `haptic heavy`. `shotFired` → `shake` 2 px / 0.15 s, `haptic medium`.
3. `questionGraded` with `flown: false` → `icon_tick` or `icon_cross` at the right end of the entry line for 0.5 s (and the shake when wrong). Replace the stand-in reaction in `fxSystem.ts` so nothing fires twice, and fix `fx.test.ts` and the gallery's fx section to match.
4. `ceaseFire` → everything except Mirage's row (y 214–250) dims to 25% over 0.6 s (a `DUSK.outline` rect at 75% alpha above and below the row, at z 90, which also covers the scope's hole: that is intended), then `mark_cease` lands at (120, 116) with `shake` 3 px / 0.3 s and `sfx cease`.
5. `itemGraded` with `to === 5 && from < 5` → `toast` `MASTERED` and `sfx mastered`; with `to > from` otherwise → `sfx promote` (at most one per question).
6. `stageOver` → `sfx stage`, and for a clean stage 20 gold sparks across the top of the scope.
7. A patch drop, exported for the results flow: `dropPatch(w, unit)` — the patch sprite falls to (120, 150) and stamps over 0.4 s with `sfx patch`. (T21 decides when to call it; if it turns out the results overlay draws its own, this stays unused and Notes should say so.)

## Tests
Port and adapt the sibling's juice tests: each event → the state it sets, timings, the mark's scale over time, the dim's alpha over time, nothing drawn when idle, no allocation per frame, the `fx` stand-in is gone (one reaction per event). Gallery section `Juice`: buttons that fire each event.

## Acceptance criteria
- [x] Gallery → Juice shows each effect (say in Notes what you saw)
- [x] build, test, lint pass; committed

## Out of scope
Anything inside the scope (T14). HUD pips (T18).

## Contracts touched
None.

## Ports
Dev server `5119` (`npm run dev -- --port 5119`), always with `?mute` on the URL. E2E: `E2E_PORT=5169 npm run e2e`.

## Contract changes
No change to the contract files. Two small changes outside Owns, both in `src/gfx/fx/`:
- `particles.ts`: `RAMP.gold` (11), appended after `white`, so sparks can be `GOLD` (the clean stage). Additive: no existing id moved.
- `toasts.ts`: the toast's three colours are now `DUSK.dark` with `GOLD.base` / `GOLD.dark` trim, as art-direction says ("`DUSK` bar, `GOLD` trim"). It was still the scaffold's violet, pink and cyan. Position and timing untouched.

## Notes
**What is there** (`src/game/juice`): `juiceModule` (layers `marks` z 75 and `cease` z 90, one system, `init` subscribing, state in a `WeakMap`, read with `juiceFor(w)`), `dropPatch(w, unit)`, `clearPatch(w)`, `drawPatchDrop(r, unit, t, x?, y?, scale?)`, `popScale`, `ceaseAlpha`, `patchFall`, and the places and timings as constants.

**Calls made**
- **The fx stand-in is gone entirely.** `Fx` no longer listens to `questionGraded` (both the right and the wrong reaction are removed), so nothing fires twice. `Fx.ring`, `Fx.sparks` and `Fx.shards` stay as the generic API; juice asks for its sparks through `fxFor(w)?.sparks(...)`, so with no fx module the sparks are skipped and the marks still work. The gallery's FX section now fires the generic effects directly.
- **Hit sparks use `RAMP.white`**, whose first colour is `PLATE.hot` (`#f8f8f8`).
- **The tick and cross sit at (204, 263)**: on the entry line, between the typed value (from x 124) and the unit, which is right-aligned at the edge. Right at the edge they would cover the unit.
- **IMPACT pops up from half size over 0.08 s; MISS and CEASE FIRE are slammed down from 2× over 0.12 s** with a 1 px settle.
- **A hit clears a held MISS and the reverse**: one mark at a time. MISS is cleared by `stepAsked` (and `runStarted`), not by `questionAsked`.
- **A no-shot answer has no haptic** (the art table gives it none). Easy to add if it feels dead on a phone.
- **`sfx cease` is emitted at `ceaseFire` with `delay: 0.6`**, so the sound lands with the mark even if the world stops ticking. The landing **shake** is emitted by the juice system 0.6 s later, so it does need the world to keep ticking.
- **Promote, once per question**: the flag is reset on `questionAsked`, so it works whether `itemGraded` arrives during or after `questionGraded`. A mastery counts as the question's one sound: if the mastered item comes first, later promotions in that question are silent; if a promotion came first, the mastery still toasts and sounds.
- **The toast says just `MASTERED`**, as the ticket says (one frozen payload, no item name).
- **`stageOver`**: `sfx stage` always; when clean, 20 `RAMP.gold` sparks, one per lane across the chord 10 px below the scope's top (x 78–162, y 30), heading down.
- **A string finished → 12 gold sparks** is T18's (its requirement 2); nothing here reacts to `runOver`.
- **The patch lands at 2× (36 px)**: the sprite is 18 px and reads as a speck in the middle of the screen at 1×. It falls from above the screen, gathering speed and shrinking from twice its landed size, and settles 1 px at 0.4 s; `sfx patch` is emitted at once with `delay: 0.4`. It then stays until `clearPatch(w)` or `runStarted`.
- **For T21:** `dropPatch(w, unit)` draws on the string's own `cease` layer (z 90), which is *under* anything a scene draws after `game.render`. If the results overlay covers the string, call `drawPatchDrop(r, unit, secondsSinceAwarded, x, y, scale)` from the overlay instead and emit `sfx patch` (with `delay: PATCH_TIME`) yourself; then `dropPatch` stays unused.

**For T20 / T21 / T24**
- Keep stepping the world for about a second after `ceaseFire` (the dim takes 0.6 s, then the mark lands and shakes). If the scene freezes the world at `runOver`, the dim freezes part-way.
- The cease-fire dim and the patch are only cleared by `runStarted`: a retry must go through `startRun` (it does today).
- Juice emits no sound for a hit, a miss or the shot itself (`steel`, `shot` and the like): those belong to whoever owns the event (T12 / T14).

**What I saw** (Gallery → Juice, headless Chromium through Playwright at `:5119/tools/gallery.html?mute`, screenshots of the section's canvas; no console errors):
- `hit`: the green IMPACT mark low in the scope, gone after 0.6 s; white spark pixels at the scope's centre for the first frames (counted by colour in the canvas: they are 1 px and last 0.12–0.24 s, so they are subtle).
- `miss`: the orange MISS mark at the same spot, still there seconds later, gone on `next step`.
- `no shot: right / wrong`: the tick, then the cross, on the entry line left of `MIL`.
- `mastered`: the `MASTERED` toast across the scope, dark bar with gold trim; the event line showed `toast MASTERED` and `sfx mastered`.
- `clean stage`: 20 gold pixels across the top of the scope (again counted by colour; they are brief).
- `cease fire` (after a miss): everything but Mirage's row dark, the row at full brightness, MISS dimmed under it, CEASE FIRE at full brightness over the scope; the event line showed `sfx cease +0.6s` and then `shake 3/0.3`.
- `patch`: the unit's patch falling in large and landing at (120, 150).
- Gallery → FX: the toast in its new colours, a `+2` popup, a shard.

**Not verified**
- Nothing was heard and no haptic was felt: sounds and haptics were checked only as emitted events.
- The shakes were not watched in motion (only that they are emitted, and the fx tests cover the shake itself).
- Not seen over the real scope (T14) or in the app's string screen: the gallery uses a stand-in screen, and no module emits `shotLanded`, `ceaseFire`, `itemGraded` or `stageOver` yet. The dim over the hi-res scope hole in particular is unseen.
- Not looked at on a phone.
