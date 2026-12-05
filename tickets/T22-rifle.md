# T22 — Rifle and scope setup, and onboarding
Status: done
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
- [x] `npm run dev` (port 5122), `/?mute&save=fresh`: onboarding runs to the title in three taps and the chosen load and scope are the active profile
- [x] `/?mute&save=mid` → RIFLE: editing muzzle velocity changes the 1000-yard readout; switching to MOA changes the reticle; leaving asks about the reset (say in Notes what you saw)
- [x] The reticle preview is sharp at device resolution
- [x] build, test, lint pass; committed

## Out of scope
The calculator table (T23). The save's logic (T04).

## Contracts touched
None to the sim contracts.

## Ports
Dev server `5122` (`npm run dev -- --port 5122`), always with `?mute` on the URL. E2E: `E2E_PORT=5172 npm run e2e`.

## Contract changes
None. No contract file, and no file outside this ticket's Owns list, was edited.

- The scenes import `src/ui/fields.ts` and `src/ui/reticlePreview.ts` by path, because `src/ui/index.ts` is not this ticket's to edit. The coordinator may add the two `export *` lines there.
- New menu item ids (for e2e, through `__scene.items()`). RifleScene: `back`, `tab-0`..`tab-2`, `zoom`, `f-<fieldId>` (`f-load`, `f-system`, `f-mv`, `f-bc`, `f-drag`, `f-weight`, `f-sightHeight`, `f-zero`, `f-temp`, `f-airBy`, `f-pressure` or `f-altitude`, `f-humidity`, `f-unit`, `f-plane`, `f-pattern`), `delete`; with the pad open only `pad-<cmd>` (`pad-d0`..`pad-d9`, `pad-dot`, `pad-back`, `pad-enter`, `pad-zoom`, `pad-right` = the sign key, `pad-card` = dead); in the reset question only `keep`, `save`, `discard`. OnboardingScene: `next`, `back`, `load-<id>`, `custom`, `done`, plus `zoom`, `unit`, `plane`, `pattern` on the scope step. Only the rows in view are items: a row scrolled out of the list is not in `__scene.items()` until it is scrolled or arrowed to.

## Notes

### What was built
- `src/ui/fields.ts` (pure): `FIELDS`, `fieldById`, `visibleFields(rifle)`, `fieldText`, `fieldLimits`, `fieldEntry` (decimals, longest entry, signed), `cycleChoice`, `validate(field, text, system)` (a number clamped and rounded, or null for an entry that is not a number), `loadOf`, `profileName(rifle, slot)`, `sameRifle`, `draftStatus(saved, draft, hasMemory)` → `clean` / `save` / `confirm`, `dopeReadout(solver)`. Setters return a new Rifle.
- `src/ui/reticlePreview.ts`: `drawReticlePreview(r, x, y, w, h, scope, zoom)` as specified (hi-res, clipped to the rectangle, punches its own hole; a pixel crosshair when `r.hi` is null), plus `drawPreviewChrome` (frame, captions, the ZOOM button) and `zoomButtonRect`.
- `RifleScene` and `OnboardingScene`, and the gallery section `Rifle` (the real scenes walked to ten states by scripted taps over a stand-in hi-res layer, the preview for every pattern × plane × power, and the fallback).

### Calls made (the user was away)
- **The readout reads `1000 YD: UP 8.9 MIL, WIND 2.0`**, with a comma: the font has no `·`. It drops to the small font if it would not fit.
- **Temperature's unit is `F` / `C`**: the font has no degree sign. BC's label is `BALLISTIC COEFF.`.
- **`validate` takes the system as a third argument** (limits differ by system) and returns null for an empty entry, which the scene treats as "no change".
- **LOAD is derived, not stored.** A rifle is a preset while its name and its four numbers (velocity converted for a metric rifle) match; editing any of them shows CUSTOM, and editing back shows the preset again. Picking CUSTOM keeps the numbers and drops the name. On save the name becomes the preset's or `RIFLE n` (`profileName`).
- **Switching units and straight back restores the exact numbers** (the scene remembers the rifle from before the switch until something else is edited). Without that, imperial → metric → imperial leaves 29.92 inHg at 29.91 and asks about a reset for nothing. A preset also stays that preset across the switch.
- **Changing tab counts as leaving the profile**: the draft is saved first, with the same reset question. DISCARD drops the draft and carries on to where the player was going.
- **Negative numbers** (temperature, altitude): the pad's L/R key is shown as `+/-` (the scene swaps that key's command for `right`, which the pad draws with its own label). Dimmed for fields that can't go below zero. On a keyboard, `-`.
- **The pad's ZOOM key flips the preview's power; CARD is dimmed.** A press above the pad puts it away, like BACK on an empty entry. ENTER on an empty entry changes nothing. Out-of-range entries are clamped without a message.
- **The pad sits at the bottom of the buffer** (not at `PAD_TOP`), so on a tall phone it is under the thumb; the list scrolls to keep the edited row in view above it and goes back afterwards.
- **DELETE asks by arming**: the first tap turns the row into `TAP AGAIN TO DELETE` for 3 s. Deleting drops any unsaved edits to that profile.
- **The list scrolls** by drag (4 px of slop before a press becomes a scroll), mouse wheel, and arrow keys (focus pulls the list along). BACK is a small button at the top left beside the tabs, so the list gets the whole lower screen.
- **Onboarding**: picking a load advances at once, so the three taps are NEXT, a load, DONE. ENTER MY OWN starts from the first preset's numbers under the name `RIFLE 1` and lands on the rifle screen. Esc and BACK step backwards; there is no way out of step 1. Onboarding plays the `theme` song, since it comes before the title on a first launch. It does not ask imperial or metric (the design doesn't list it): a metric shooter switches UNITS on the rifle screen.
- **The plate in the preview** is always the imperial IPSC at 500 yards (the function takes no unit system); 45 × 75 cm at 500 m would look the same to within a few percent.
- **Sounds**: `ui_confirm` / `ui_back` / `ui_move` through the menu helper (T21 may rename to `ui_select` along with the helper), `key`, `key_back`, `key_enter` for the pad and `zoom` for the ZOOM button, played directly: no world exists on these screens.
- An unsaved draft is lost if the app is closed on the rifle screen. Saving on every edit would have meant asking the reset question mid-edit.

### Verified
- `npm run build`, `npm run test` (57 files, 931 tests; 28 new in `src/ui/fields.test.ts`), `npm run lint`: pass. `E2E_PORT=5172 npm run e2e`: 6 passed.
- In headless Chromium against the dev server on 5122 (Playwright scripts, screenshots looked at), reaching the screens through `__scene.flow.onboarding()` / `.rifle()` because the title's buttons are T21's:
  - `/?mute&save=fresh`: NEXT, `.308 175 GR`, DONE → `TitleScene`; the active profile is the .308 with the default scope and `onboarded` is true. A second pass by keyboard and ENTER MY OWN with MOA / second plane / MOA TREE → `RifleScene` with `RIFLE 1` and that scope.
  - `/?mute&save=mid`: typing 2550 into MUZZLE VELOCITY moved the readout from `UP 8.9 MIL, WIND 2.0` to `UP 10.3 MIL, WIND 2.2`; SCOPE UNIT → MOA redrew the reticle as MOA HASH and the readout as `UP 35.25 MOA, WIND 7.50`; Esc showed the reset question over the dimmed screen; KEEP EDITING went back with the draft intact and nothing saved; BACK then SAVE went to the title, the profile was saved as `RIFLE 1` at 2550 and `profileHasMemory()` went false.
  - Also: units there and back leaves without asking; `-12` typed on the keyboard into temperature; 99999 clamps to 4500; Backspace on an empty entry and a press above the pad both close it; switching tab with a changed trajectory asks, and DISCARD switches; `+` makes slot 3 a copy and active; drag and wheel scroll; DELETE arms, then deletes and falls back to profile 1. No console errors or warnings.
  - The preview at device pixel ratio 2 and 3: hairlines are one device pixel, the tree's dots and numbers are crisp, and ZOOM visibly doubles a second-plane reticle's marks against the plate.
- The gallery's `Rifle` section renders every card with no console errors.

### Not verified
- Nothing was tried on a real phone or with a real finger: touch was a synthetic pointer in headless Chromium.
- Reaching either screen from the title, and boot sending a new player to onboarding: those are T21's.
- The metric path was checked in unit tests and by one units switch in the browser, not screen by screen.

### Follow-ups
- T21: boot → `flow.onboarding()` when `!isOnboarded()`; RIFLE on the title → `flow.rifle()`. Both scenes leave through `flow.title()` (onboarding's ENTER MY OWN through `flow.rifle()`).
- T24 / T26: e2e for onboarding in three taps and for an edit on the rifle screen, using the ids above.
- Coordinator: export `fields` and `reticlePreview` from `src/ui/index.ts` if the path imports bother; `docs/tech-stack.md` could list the new item ids under Dev hooks.
- The gallery section switches the gallery's in-memory save to `debugSave('mid')` (so DELETE and the reset question can be shown); other sections that read the save see that player.
