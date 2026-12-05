# T22 — Rifle and scope setup, and onboarding
Status: todo
Wave: 3 · Depends on: T01, T02, T04, T09, T10 · Blocks: T24, T26

## Goal
Where the player's own equipment goes in: the three profile slots, the load, the air and the scope as editable fields with the pad, the reticle shown live, and the first-launch onboarding that gets a new player to a working profile in three taps.

## Owns
`src/scenes/RifleScene.ts`, `src/scenes/OnboardingScene.ts`, `src/ui/fields.ts` (new: the field list model), `src/ui/fields.test.ts`, `src/ui/reticlePreview.ts` (new), `tools/sections/rifle.ts`

Everything else is read-only. This ticket's file (`tickets/T22-rifle.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "The rifle and the scope" (the field table, profiles, loads, conversion), "Reticles", "Menus and flow" (Onboarding, Rifle), "Spaced repetition" (the reset on a ballistics change). `docs/art-direction.md` → "UI". `src/meta/index.ts` (T04: profiles API, `ballisticsChanged`, `convertRifle`, `completeOnboarding`), `src/ui/pad.ts` (T10), `src/ui/` (T09: value rows, toggles, panels, `drawBackdrop`), `src/optics` (`drawReticle`, `reticleUnitScale`, `platePath`), `src/gfx/hires.ts`, `src/content/loads.ts` (`LOADS`, `FIELD_LIMITS`), `src/content/reticles.ts` (`patternsFor`), `src/ballistics` (`createSolver`). `tickets/WAVE3-NOTES.md`.

## Requirements
1. `src/ui/fields.ts`, pure: the list of fields for a rifle in display order with label, unit suffix by system, kind (`number` with decimals and limits from `FIELD_LIMITS`; `choice` with its options), getter and setter on a draft `Rifle`. Choices: system (IMPERIAL / METRIC: converting through `convertRifle`), drag (G1 / G7), air by (PRESSURE / ALTITUDE: the other field is hidden), scope unit (MIL / MOA: switching repairs the pattern to the new unit's first), focal plane (FIRST / SECOND), reticle (the unit's patterns), and LOAD (a choice that overwrites mv, bc, drag, weight and the name from a preset, or CUSTOM). `validate(field, text)` clamps and rounds.
2. **RifleScene**: three profile tabs across the top (`1`, `2`, `3`; an empty slot shows `+` and creates a copy of the active profile when tapped; the active one is marked; a DELETE row at the bottom when more than one exists). Below, the reticle preview (see below) 236×72, then the scrolling field list as value rows. Tapping a number row opens the pad (T10's number layout) as an overlay over the lower half with the entry line showing the field's label and unit; ENTER validates and writes the draft; BACK on an empty entry cancels. Tapping a choice row cycles it. A one-line readout under the preview shows what the draft gives right now: `1000 YD: UP 8.6 MIL · WIND 1.9` (from `createSolver(draft)`, recomputed when a field changes, not per frame).
3. Saving: changes apply to the draft; leaving the screen (BACK / Esc → title) saves through `saveProfile`. If the active profile's ballistics changed and it has any per-rifle memory, ask first: `THIS RESETS YOUR DOPE AND WIND PROGRESS FOR THIS RIFLE.` with KEEP EDITING / SAVE / DISCARD.
4. `drawReticlePreview(r, x, y, w, h, scope, zoom)` in `src/ui/reticlePreview.ts`: on the hi-res layer (`hiBegin`, `punchRect`), a sky-and-sand backdrop, a full IPSC at 500 behind the reticle, the reticle through `drawReticle` clipped to the rect; a pixel fallback (a crosshair) when `r.hi` is null. A ZOOM button on the preview flips its power so a second-focal-plane reticle can be seen changing against the plate.
5. **OnboardingScene**: three steps with NEXT / BACK. 1: `mirage_big` and one line ("I SPOT. YOU SHOOT. FIRST, WHAT ARE YOU SHOOTING?"). 2: PICK YOUR LOAD: the four presets and ENTER MY OWN (which goes to RifleScene after finishing). 3: the scope: unit, focal plane, pattern, with the live preview. DONE saves profile 0, calls `completeOnboarding()` and goes to the title (or the rifle screen for ENTER MY OWN). Menu ids: `next`, `back`, `load-<id>`, `custom`, `done`.
6. Keyboard: arrows move, Enter activates, digits type when the pad is open, Esc backs out. Everything reachable by touch with 44 CSS px targets.

## Tests
Unit tests for `fields.ts`: every field reads and writes; limits and rounding; switching system converts and back within rounding; switching unit repairs the pattern; a preset overwrites exactly its fields; hidden fields by `airBy`. Scene logic that is pure (draft → needs-confirm) gets tests. Gallery section `Rifle`: the field list, the pad overlay, the preview for each pattern.

## Acceptance criteria
- [ ] `npm run dev` (port 5122), `/?mute&save=fresh`: onboarding runs to the title in three taps and the chosen load and scope are the active profile
- [ ] `/?mute&save=mid` → RIFLE: editing muzzle velocity changes the 1000-yard readout; switching to MOA changes the reticle; leaving asks about the reset (say in Notes what you saw)
- [ ] The reticle preview is sharp at device resolution
- [ ] build, test, lint pass; committed

## Out of scope
The calculator table (T23). The save's logic (T04).

## Contracts touched
None to the sim contracts.

## Ports
Dev server `5122` (`npm run dev -- --port 5122`), always with `?mute` on the URL. E2E: `E2E_PORT=5172 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
