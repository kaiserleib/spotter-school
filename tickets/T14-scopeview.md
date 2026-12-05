# T14 — The view through the scope
Status: done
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
- [x] Gallery → Scope view: the reticle and plate edges are sharp at device resolution while the mat and bezel are pixel art (say in Notes what you saw)
- [x] A 12 in round at 500 yd measures 0.67 mil against the reticle at high power in the gallery
- [x] `npm run dev -- --port 5114`, `/?mute&lesson=u1-open`: the scope shows on the string screen over the mat with no black gaps at any window size you try
- [x] build, test, lint pass; committed

## Out of scope
The pad and entry line (T15). Mirage (T16). Pixel-layer marks and sparks (T19).

## Contracts touched
None.

## Ports
Dev server `5114` (`npm run dev -- --port 5114`), always with `?mute` on the URL. E2E: `E2E_PORT=5164 npm run e2e`.

## Contract changes
None to the contracts. Additive, inside this folder: `src/game/scopeview/index.ts` also exports `imageScale(zoom)`, `layoutScene(shot, kick, out)`, `createLayout()` and `SceneLayout` (where the plate, the ground, the berm and the horizon sit on the playfield, for anything that has to line up with them, such as T19's sparks), and `fixtureQuestion` / `fixtureShot` (a question put straight on show; for tests and tools only, the app never calls them). `docs/tech-stack.md` lists this folder's exports as "—"; it was not mine to edit.

## Notes

**What was built.** `geometry.ts` (pure: the scene's layout, kick, swing, flag, trace, hills, labels), `state.ts` (the `WeakMap<World, …>`, fed by `questionAsked`, `shotFired`, `shotLanded`, `questionGraded`), `draw.ts` (the two layers), `fixtures.ts`, 37 unit tests, and the gallery section `Scope view` (17 cards on a real hi-res layer and one on the pixel fallback; drag to lay the reticle, double-click to flip the power).

**How it was looked at.** In headless Chromium through Playwright (the one in `node_modules`), not on a phone: the gallery at device pixel ratio 3 and 2, and the app at 14 window sizes from 250×420 @1 to 1920×1080 @1, including 390×844 @3, a landscape phone and fractional ratios.
- Gallery: the reticle's hairlines, hashes, dots and numbers and the plate's outline are crisp at device resolution (a 1-device-px plate edge, the round plate a smooth circle), while the mat's weave, the bezel ring and the `LOW` / `HIGH` and turret plaques are blocky pixel art at the buffer's scale. The trace, the kick, the swing with its splash dot, the dust, the miss line with `L 0.9` / `LOW 0.4`, and the green and orange brackets were each caught in a screenshot.
- 0.67 mil: on the `read · 12 in round at 500 yd · HIGH` card the plate stands on the horizontal hair and its top comes between the third and fourth 0.2 mil hashes of the MIL TREE (about 90 of the 136.5 device px a mil is there); the bracket card says `0.67`.
- Black gaps: a script read the display canvas back at each of the 14 sizes and counted pure-black pixels inside the buffer's rectangle. The first run found real ones: single device pixels at the lower right of the hole at scales 4 to 5. The hole is made of whole pixels, so its middle is the middle of pixel (120, 116), half a pixel off the point the picture was centred on. The picture is now centred on the hole (and moves in whole pixels with it under a shake); after that the only pure black left at any size is the stub HUD's text shadow.

**Not verified.**
- Nothing was looked at on a real phone or with a GPU. The 2 ms budget: the two layers cost 0.10 ms (low power) to 0.15 ms (high power, with shimmer) of script time a frame at 3× on this laptop, 2.4 ms at worst in 600 frames. That is the same measure `__perf` reports. The rasterising itself could only be timed in headless software rendering with a forced read-back (about 3.5 to 4 ms a frame over the empty harness), which says little about a GPU; T26 should look at `?perf` on a device.
- With the real shot module: T12 was a stub in this worktree, so in the app the scope shows the empty range (no question is ever asked). Every phase was exercised only through fixtures that set `world.shot` and emit the shot's events by hand.

**Calls made.**
- **The kick moves the image up** (the plate is drawn 0.3 mil higher at the instant of the shot and eases back with `(1 − t/0.25)²`), as the ticket words it. The reticle does not move.
- **Where the trace goes before the bullet lands.** `shotLanded` is the first time the shot module says where the bullet went, but the trace has to fly there. At `shotFired` the view works the impact out from `world.shot` with the design's rule (`x = hold − truth.wind`, `y = aimY + dialed − truth.elev`; the hold is `aimX` when the last step is `windHold`, else `said.wind`), and `shotLanded` sets it right. If T12's impact differs from that rule by more than rounding, the trace's end will jump when it lands: T24 should watch one shot of each kind.
- **Robust to missed events.** Each frame the state is also brought in line with `world.shot` (`syncState`): a world in `flight` or `feedback` whose events this module never heard still draws its trace, impact or bracket, timed from `phaseT`. This is what lets fixtures and the gallery work, and it assumes `feedback` begins at the moment of landing.
- **The flag is drawn only when a wind is called** (the ticket), not limp otherwise (art direction). It is `RUST.base` on a `RUST.dark` pole, and stands off its pole 4° for each mph (capped at 85°; m/s converted), leaning downwind by the crosswind share, with a sliver still showing for 12 and 6.
- **The scene's proportions** are in `SCENE` in `geometry.ts` (stand 0.6 of the plate's height, berm 0.3 mil and horizon 0.9 mil above the plate's top, and so on). They are how the picture looks, not balance, so they are here and not in `src/content/`.
- **The plate's swing is a rotation in the picture plane** about the middle of its top edge, at most 5.8°, gone by 0.8 s. The flash is two 60 Hz frames of `PLATE.hot`.
- **Gauge bars** have no shade strip (it would eat into a tolerance drawn 3 px tall); the `RUST.base` line runs down the long dimension.
- **Shimmer** is drawn by painting the range again inside four thin bands, each three device-snapped rows pushed 0.5, 1 and 0.5 of up to 0.02 mil, rising and leaning downwind. No copying of the canvas onto itself. Only at high power.
- **The vignette** is three flat rings of `INK` at 34%, 20% and 9% (no gradient, rule 5).
- **Labels inside the glass** (`L 0.4`, the bracket's reading) are the small bitmap font, drawn on the pixel buffer after the hole is punched, and kept inside the circle however far the miss. A bracket's reading is shown to 0.01 mil or 0.1 MOA (`0.67`), finer than `formatAngle`, because a reading is graded to 0.05 mil.
- **The dust** is thrown no higher than the berm or the horizon at the impact's x; the miss line still runs to the true impact.
- **Sand streaks** that would touch the berm are left out: they are the same colour and looked like notches in it.
- **The bezel is outside the hole**: rings at radius 97 to 99, so it reaches y 17 to 215 and its bottom two rows are under Mirage's row. The design's "y 20–212" is the hole.
- **The readouts** are two 25×11 plaques low on the bezel at x 120 ± 61, y 190: the power, and `shot.dialed` in the scope's unit with no unit letters (`3.4`, `10.00`). It reads `0.0` until a shot is dialed.

## Follow-ups
- T12 / T24: check the trace's predicted impact against the real one (above), and that `said.wind` is set before `shotFired` is emitted for typed holds.
- T15: `inScope` in the pad stub uses the same circle; nothing to change. Arrow-key nudges and drags reach the view only through `shot.aimX/aimY`.
- T19: marks and sparks at the scope's centre can use `layoutScene` for the plate's position.
- T26: time the frame on a real device at high power.
