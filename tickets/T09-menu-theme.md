# T09 — Menu theme: panels, buttons, logo, the dawn range
Status: todo
Wave: 1 · Depends on: T00 · Blocks: T21, T22, T23

## Goal
The look of every menu: the `UI` ramp re-pointed at the desert palette, panels, buttons, the SPOTTER SCHOOL logo, and the dawn-range backdrop menus sit on.

## Owns
`src/ui/draw.ts`, `src/ui/logo.ts`, `src/ui/backdrop.ts` (new), `src/gfx/ui.ts`, the `UI` ramp in `src/gfx/palette.ts`, `src/ui/ui.test.ts`, `tools/sections/menus.ts`, `src/ui/index.ts` (exports)

Everything else is read-only. This ticket's file (`tickets/T09-menu-theme.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/art-direction.md` → palette, "Backgrounds" (menus), "UI", the `range_*` sprite rows. `src/ui/` as it stands (`draw.ts`: `drawPanel`, `drawButton`…; `logo.ts`; `menuScene.ts`), `tools/sections/menus.ts`. `../book-smart-blackjack``/src/ui/draw.ts`, `/src/ui/logo.ts` and the T09 ticket there: the same job on the same scaffold.

## Requirements
1. Re-point the `UI` ramp and every menu drawing helper at `DUSK`, `GOLD`, `RUST`, `PAPER` per "UI". Panels, buttons (normal, focused, pressed, disabled, locked with `icon_lock`), list rows, a value row (label left, value right) and a toggle row, since the rifle screen is mostly those. Keep every existing helper's signature; add new ones additively.
2. `drawLogo(r, cx, y, t)`: "SPOTTER" in big banded gold letters over "SCHOOL" in paper, a small crosshair between, built from rects like the scaffold's logo (not a sprite).
3. `drawBackdrop(r, t, dim?)` in `src/ui/backdrop.ts`: the dawn range per "Backgrounds": sky bands, then the `range_hills_far`, `range_hills_near`, `range_berm` sprites and a few `range_cactus` / `range_rock` / `range_stand` (drawn by id: T05 is making them in this same wave, so check against a missing sprite drawing nothing), drifting dust motes from a presentation rng seeded once. `dim` darkens it 40% for use under panels.
4. Tap targets at least 44 CSS px stay as the scaffold has them (`setMinHitSize`).

## Tests
Update `src/ui/ui.test.ts` for anything whose behavior changed; add tests for new pure layout helpers. The gallery's Menus section shows every widget state and the backdrop.

## Acceptance criteria
- [ ] Gallery → Menus shows panels, every button state, value and toggle rows, the logo and the backdrop in the new palette (say in Notes what you saw)
- [ ] The title screen (`/?mute`) uses the new look with no other change to it
- [ ] build, test, lint pass; committed

## Out of scope
The screens themselves (T21, T22, T23). The pad (T10).

## Contracts touched
None to the sim contracts; `src/ui/index.ts` gains exports.

## Ports
Dev server `5109` (`npm run dev -- --port 5109`), always with `?mute` on the URL. E2E: `E2E_PORT=5159 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
