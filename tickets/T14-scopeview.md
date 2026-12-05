# T14 — The view through the scope
Status: todo
Wave: 2 · Depends on: T02, T05 · Blocks: T24

## Goal
What the player looks at: the range, the plate, their reticle, the trace and the impact, drawn at full device resolution inside the scope's circle, with the pixel-art mat and bezel around it.

## Owns
`src/game/scopeview/**`, `tools/sections/scopeview.ts`

Everything else is read-only. This ticket's file (`tickets/T14-scopeview.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/art-direction.md` → rule 5, "Inside the scope" (all eight layers), "Backgrounds" (strings), "Motion and juice" (the `shotFired` and `shotLanded` rows: the plate's swing, the dust, the miss line, the measuring bracket). `docs/design.md` → "The screen" (scope scale, focal plane, aim). `docs/tech-stack.md` → "`Renderer` and the hi-res layer". `src/gfx/hires.ts`, `src/optics` (`drawReticle`, `reticleUnitScale`, `platePath`, `formatAngle`), `src/content/grading.ts` (`SCOPE_VIEW`), `src/sim/types.ts` (`Shot`, `Question`, `Grade`). `tickets/WAVE2-NOTES.md`.

## Requirements
1. `scopeviewModule` with layers: `scope` at z 0 (fills the buffer outside the scope with the mat, draws the hi-res view, punches the hole) and `bezel` at z 10 (the 3 px ring and the `LOW` / `HIGH` and elevation readouts in pixel art). No systems that write the world; animation state in a `WeakMap<World, …>` driven by events and `world.time`.
2. Geometry: the image's scale is `SCOPE_VIEW.pxPerMil × shot.zoom` logical px per mil. The plate's centre is drawn at `(cx − aimX × px, cy + aimY × px)`: the reticle stays at the centre and the world moves. Interpolate nothing: the aim only changes on input.
3. Draw order inside a clip circle of `SCOPE_VIEW.r + 1` on the hi-res context (`hiBegin` / `hiEnd`), all per "Inside the scope": sky, hills (profile from a small value-noise seeded per question from `shot.count`, panning with the aim), ground and berm, the stand and the plate (`platePath`, fill, shade strip, outline 1 device px), the wind flag when `q.wind` (angle by speed, pointing downwind: wind from 3 blows the flag to the left), shimmer at high power, the trace and impact during `flight` and `feedback`, the reticle (`drawReticle` with `pxPerUnit = reticleUnitScale(...)`, `line = max(0.03 mil × px, 1 / hiScale(r))`), the vignette.
4. The gauge bar is drawn as a plate like any other, painted `PLATE.light` with a centre line in `RUST.base`.
5. On `shotFired`: the kick (the whole view offset up 0.3 mil, easing back over 0.25 s). The trace: a faint arc from below the bottom of the scope up to an apex above the impact and down into it, its head at the flight's progress `phaseT / tof`. On `shotLanded`: hit → the plate swings (up to 6° about its top edge, damped over 0.8 s) with a 2-frame white flash and a splash dot left at the impact; miss → a dust puff at the impact (where it lands on the ground or berm) hanging 0.6 s, and during `feedback` a thin `ALERT.base` line from the plate's centre to the impact with the miss in the scope's unit beside it (`L 0.4`, `LOW 0.3`: the larger axis).
6. For unflown questions during `feedback`: a measuring bracket along the asked dimension of the plate (height for `mill`) with the true reading in the scope's unit; `OKAY.base` when right, `ALERT.base` when wrong.
7. When `r.hi` is null (tests, the gallery's plain canvases): draw a simple pixel fallback into the buffer (sky disc, a rect for the plate, a 1 px crosshair) so the layer is testable and the gallery shows something. The gallery section should give its renderer a real `hi` (a second canvas under the buffer, see how `main.ts` builds it) so the real thing can be seen.
8. Performance: no allocation per frame (reuse arrays for the hill profile, cache the reticle through `buildReticle`), and the whole layer under 2 ms a frame on a laptop at 3×.

## Tests
Unit tests with a recording fake renderer and a fake hi-res context: the plate's screen position for a given aim and zoom; the reticle's `pxPerUnit` for FFP and SFP at both powers; the hole is punched at the scope's circle; nothing throws in any shot phase and for every plate shape; the fallback path draws when `hi` is null. Gallery section `Scope view`: fixtures for each question kind in `ask`, a hit in `feedback`, a miss in `feedback`, a `read` bracket, both powers, mil and MOA reticles, with drag enabled on the canvas.

## Acceptance criteria
- [ ] Gallery → Scope view: the reticle and plate edges are sharp at device resolution while the mat and bezel are pixel art (say in Notes what you saw)
- [ ] A 12 in round at 500 yd measures 0.67 mil against the reticle at high power in the gallery
- [ ] `npm run dev -- --port 5114`, `/?mute&lesson=u1-open`: the scope shows on the string screen over the mat with no black gaps at any window size you try
- [ ] build, test, lint pass; committed

## Out of scope
The pad and entry line (T15). Mirage (T16). Pixel-layer marks and sparks (T19).

## Contracts touched
None.

## Ports
Dev server `5114` (`npm run dev -- --port 5114`), always with `?mute` on the URL. E2E: `E2E_PORT=5164 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
