# T19 — Juice: marks, the cease-fire, patch drop
Status: todo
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
- [ ] Gallery → Juice shows each effect (say in Notes what you saw)
- [ ] build, test, lint pass; committed

## Out of scope
Anything inside the scope (T14). HUD pips (T18).

## Contracts touched
None.

## Ports
Dev server `5119` (`npm run dev -- --port 5119`), always with `?mute` on the URL. E2E: `E2E_PORT=5169 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
