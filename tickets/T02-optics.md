# T02 — Reticles and plate geometry
Status: todo
Wave: 1 · Depends on: T00 · Blocks: T12, T14, T22

## Goal
The five reticle patterns as real marks, a crisp drawing routine for them, and the plate outlines as geometry (for hit-testing and for drawing). This is what the player measures with.

## Owns
`src/optics/**`, `tools/sections/reticles.ts`

Everything else is read-only. This ticket's file (`tickets/T02-optics.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "The screen" (scope scale, focal plane), "Reticles", "Plates". `docs/art-direction.md` → "Inside the scope" (the reticle), "Typography" (reticle numbers). `src/optics/index.ts` (the stub: the arithmetic is final, keep every export), `src/content/reticles.ts`, `src/content/plates.ts` (`IPSC_HEAD`), `src/gfx/hires.ts`.

## Requirements
1. `buildReticle(id): Mark[]` for all five patterns, generated from `PatternDef` (don't hand-list marks), cached per id. Every pattern: the two crosshair lines out to `reach` with a gap of 0.1 mil (0.35 MOA) radius at the centre and a centre dot of 0.05 mil (0.15 MOA) diameter; beyond `reach`, a `heavy` post on the left, right and bottom arms running to 3× `reach` (none on the top). Hashes: every `minor` along all four arms out to `reach`, perpendicular to the arm, length from `hash` (minor, mid, major). MIL-DOT: dots of diameter `dot` instead of hashes. Labels every `numberEvery` on the left, right and bottom arms (offset to the side of the arm so they don't cover hashes). Tree rows: at each drop in `treeRows`, dots of 0.06 mil (0.2 MOA) diameter every `treeStep` out to `min(reach, treeSpread × drop)` on both sides, skipping x = 0, with the drop's number at each end of the row.
2. `drawReticle(ctx, id, view)`: lines stroked at `view.line` (heavy posts at 4×), dots filled, labels in the system sans-serif at 0.28 mil (1 MOA) high, all clipped to a circle of `view.radius` round `(cx, cy)`. One `beginPath` per kind, no allocation per mark per frame. Marks smaller than 0.75 device px may be skipped: take an optional `view.minPx` (context units) below which labels and tree dots are dropped.
3. `reticleUnitScale(scope, zoom, pxPerMil)`: the context px per unit of the pattern's angle for a scope at a zoom, given the image's px per mil at that zoom (uses `reticleScale` and `toMils`). Export it; scopeview and the rifle screen use it for `view.pxPerUnit`.
4. Plate geometry, pure, in mils or any unit (the plate is `w` wide and `h` tall, centred on the origin, +y up): `plateContains(shape, w, h, x, y): boolean` and `platePath(ctx, shape, cx, cy, w, h)` (traces the outline as a path in context coordinates with +y DOWN, for filling and stroking). Shapes: `rect` and `bar` are rectangles; `round` is an ellipse inscribed in w × h; `diamond` is the rhombus with its corners at the middle of each side; `ipsc` is a body (full width, the lower `1 − IPSC_HEAD.heightFrac`) plus a head (centred, `widthFrac` wide, the top `heightFrac`).
5. Gallery section `Reticles` (`tools/sections/reticles.ts`, registered like the others in `tools/sections/`): each pattern at low and high power, first and second focal plane, on a canvas sized by `devicePixelRatio` (not the pixel-art zoom), with an 18×30 in plate at 500 yards behind it so the subtension can be checked by eye.

## Tests
Unit tests: mark counts and positions for each pattern (MIL HASH has a hash at every 0.5 from −6 to 6 on both axes except the centre; MIL TREE's row at 4 mils has dots from −2 to 2 every 0.5 without 0; MIL-DOT has 5 dots per arm); labels exist where `numberEvery` says; `reticleUnitScale` for FFP/SFP × zoom × mil/MOA; `plateContains` for each shape at centre, corners, just inside and just outside each edge, the IPSC's shoulders (a point beside the head is outside); `platePath` called with a recording fake context draws a closed path. `drawReticle` with a recording fake context doesn't throw for any pattern and skips marks wholly outside the clip circle.

## Acceptance criteria
- [ ] Gallery `Reticles` shows all five patterns sharp at device resolution, and an 18×30 in plate at 500 yd measures 1.67 mil tall against the MIL HASH (say in Notes what you saw)
- [ ] `buildReticle` returns the same array for the same id (cached)
- [ ] build, test, lint pass; committed

## Out of scope
The scope view (T14). Choosing a reticle (T22).

## Contracts touched
Extends `src/optics` additively (`reticleUnitScale`, `plateContains`, `platePath`, `view.minPx`).

## Ports
Dev server `5102` (`npm run dev -- --port 5102`), always with `?mute` on the URL. E2E: `E2E_PORT=5152 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
