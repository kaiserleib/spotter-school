# T02 — Reticles and plate geometry
Status: done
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
- [x] Gallery `Reticles` shows all five patterns sharp at device resolution, and an 18×30 in plate at 500 yd measures 1.67 mil tall against the MIL HASH (say in Notes what you saw)
- [x] `buildReticle` returns the same array for the same id (cached)
- [x] build, test, lint pass; committed

## Out of scope
The scope view (T14). Choosing a reticle (T22).

## Contracts touched
Extends `src/optics` additively (`reticleUnitScale`, `plateContains`, `platePath`, `view.minPx`).

## Ports
Dev server `5102` (`npm run dev -- --port 5102`), always with `?mute` on the URL. E2E: `E2E_PORT=5152 npm run e2e`.

## Contract changes
All in `src/optics`, all additive; no other contract file was touched.
- New exports: `reticleUnitScale(scope, zoom, pxPerMil)`, `plateContains(shape, w, h, x, y)`, `platePath(ctx, shape, cx, cy, w, h)` (both in `src/optics/plate.ts`, re-exported from the index), and `reticleLabelHeight(unit)` (0.28 mil / 1 MOA, in the pattern's unit).
- `ReticleView.minPx?: number` (optional).
- `Mark`'s dot variant gained an optional `tree?: boolean`, so `minPx` can drop wind dots without dropping the centre dot or a MIL-DOT's dots. A label's `(x, y)` is the middle of its text.

## Notes
**Calls made (the user was away):**
- **Bottom-arm numbers on tree patterns.** A tree row already carries its drop at each end, and the arm's own number would sit on the row's first dots. So the bottom arm's number is left out wherever a tree row exists at that drop. MIL TREE therefore has no numbers beside its bottom arm (rows 1 to 6 are all numbered at their ends); MOA TREE keeps its 10 and drops its 20. Left and right arms are numbered as specified on every pattern.
- **Where numbers sit.** Left and right arms: above the arm (clear of any tree). Bottom arm: to the right. Tree rows: 1.2 label heights beyond the last dot on each side.
- **`minPx` is one number for two kinds of mark.** A wind dot is dropped when its diameter is under `minPx`; a number is dropped when its height is under 4 × `minPx`, because a digit as small as a dot is a smudge. With the intended `minPx` of 0.75 device px, numbers go under 3 device px. Hashes, the centre dot and MIL-DOT's dots are never dropped.
- **`hash[1]` (mid) is unused by today's tables.** MIL TREE has `mid: 1, major: 1`, and major wins, so its wholes are 0.4 mil and nothing is drawn at the 0.25 mil mid length. If half mils were meant to be longer, the 0.2 mil spacing never lands on them. The table is content (read-only here); the generator handles mid correctly if it is changed.
- **Hairline width in the second focal plane** is the caller's: the gallery multiplies 0.03 mil by `reticleScale` so the lines are the same width on the glass at both powers, as the marks are. T14 should do the same.
- **Label font size** is the wanted digit height divided by 0.72 (roughly a system sans-serif's cap height), so the digits themselves, not the em box, stand 0.28 mil.
- `drawReticle` loops with `for…of` over the cached array (one iterator per pass, nothing per mark); the project's `noUncheckedIndexedAccess` makes indexed loops noisier for no gain.
- `platePath` calls `beginPath` itself and always ends with `closePath`; the caller fills and strokes. `plateContains` counts the edge as on the plate and returns false for a plate with no width or height.

**What I saw in the gallery** (Chrome, devicePixelRatio 2, the dev server on port 5102): all twenty scopes drew with no error card, lines and digits crisp with no pixel-art scaling. Against MIL HASH in FFP at high power the 18×30 in plate at 500 yd stands on the horizontal hair with its top about a third of the way from the 1.5 hash to the 2 hash, which is 1.67. FFP at low power reads the same; SFP at high reads the same; SFP at low reads half (the top sits between the 0.5 and 1 hashes). MIL TREE's rows widen by half a mil per mil with their numbers at the ends, and MOA TREE's by 2 MOA per 4.

**Not verified:** nothing was looked at on a phone or at devicePixelRatio 3, and I did not measure how the system sans-serif renders on iOS or Android (the 0.72 cap-height figure is a desktop estimate). The browser could not reach `localhost` (it is not on this machine's loopback), so I used the dev server's LAN address on the same port.

**For later tickets:**
- T14 / T22: `view.pxPerUnit = reticleUnitScale(scope, zoom, pxPerMil)`; `view.line = max(0.03 × pxPerMil × reticleScale(scope, zoom), 1 / hiScale(r))`; `view.minPx = 0.75 / hiScale(r)`. The plate: `platePath(ctx, shape, cx, cy, plateW × pxPerMil, plateH × pxPerMil)`.
- T12: `plateContains(shape, plateW, plateH, impactX, impactY)` with everything in mils, +y up.
- The gallery's stylesheet makes every canvas `image-rendering: pixelated`; a hi-res canvas in a section has to set `imageRendering = 'auto'` on itself, as `tools/sections/reticles.ts` does.
