# T31 — The animals: four broadside outlines, drawn at full resolution
Status: done
Wave: after 5 · Depends on: T29 · Blocks: —  · Runs beside T30 (the Hunt's sim, screen and menus)

## Goal
The Hunt (see `tickets/T30-hunt.md`) puts a bull elk, a mule deer buck, a whitetail buck and a pronghorn buck in the scope, and the player measures them with the reticle. This ticket draws them: outlines that are right enough in proportion that ranging by the chest is honest, and good-looking enough to be the mode's showpiece ("you'd see what an elk would look like at 450 yds").

## Owns
`src/content/animalShapes.ts`, `src/gfx/animals.ts`, `src/gfx/animals.test.ts`, `src/content/animalShapes.test.ts`, `tools/sections/animals.ts` (and its one-line registration in the gallery), additive colours in `src/gfx/palette.ts`, this ticket. Nothing else: T30 is editing the game, the scenes, the sim and the docs at the same time.

## Read first
`CLAUDE.md`, `docs/art-direction.md` (the palette; how the plate is drawn at full resolution with a shade strip; "all art is code"), `src/game/scopeview/draw.ts` → `drawPlate` (the look to sit beside), `src/gfx/hires.ts`, `tickets/README.md`, and the wave-0 files: `src/content/animals.ts` (sizes: don't change them), `src/content/animalShapes.ts`, `src/optics/animal.ts`, `src/gfx/animals.ts`.

## The contract (do not change the signatures; T30 is coding against them)
- `ANIMAL_SHAPES[id]: AnimalShape` with `body` (one closed, non-self-intersecting polygon, chest units, authored facing right, +y up), `vitalX`, `vitalY`, `groundY`. You may **add** fields (antlers, horns, ears, tail, shade lines, markings, a second leg pair drawn behind) but not rename or remove these.
- **The outline crosses x = 0 at exactly y = +0.5 and y = −0.5**, and nowhere else on that line. That is what makes the chest read true through the reticle. The withers are the top of the shoulder, not the top of the neck or head; the brisket is the bottom of the chest just behind the front leg.
- `drawAnimal(ctx, id, cx, cy, look: AnimalLook)`: same signature, no allocations per call (it runs every frame), no closures, no arrays built per call. Precompute `Path2D`s or flat arrays at module load if it helps. `look.vitals`: `'none'`, `'faint'` (a thin ring a beginner can aim at without it shouting), `'shown'` (after the shot: clear, with a centre tick).
- The vital zone: a circle of radius `vitalRadius(id)` at (`vitalX`, `vitalY`), where the heart and lungs are on a broadside animal: low in the chest's front third, tight behind the shoulder, entirely inside `body`. Its top should sit below mid-chest height on the elk and near it on the smaller animals; check against published hunter-education diagrams from memory of anatomy, and say in Notes what you used.

## Requirements
1. Four animals, each plainly itself at a glance and at 12 device px of chest: the elk heavy-necked with a dark mane and tall swept antlers; the mule deer with big ears and forked antlers; the whitetail lighter, with forward-curving tines; the pronghorn short-bodied, long-legged, with the pronged horns and the white rump and throat bands. Adult males, standing broadside, head up, alert. All four legs visible (the far pair drawn behind, darker; only what a bullet could strike on the near outline needs to be in `body`, but the far legs may be too if that is simpler; say which in Notes).
2. Proportions from life, in chest units: body length (chest front to rump) about 2.2–2.5; leg below brisket about 1.0–1.2 for elk and deer, about 1.25 for the pronghorn; these are guides, get the look right. `groundY` is the hooves.
3. Drawn the way the plate is: flat shapes, a base tone and a lighter tone offset up-left for the lit side (or a darker belly/shade strip), a one-device-pixel outline, no gradients, no anti-aliasing tricks beyond what the canvas does. Colours from the palette, with at most two new ramps added (a warm hide and a pale buff), named and documented in `palette.ts` like the others. Each animal uses three to five colours.
4. It must hold up small. At 600 yards an elk's chest is about 1.2 mil; at low power that may be 10–14 device px. Details smaller than `look.u` must drop out cleanly (skip antler tines, markings and the far legs below a size you choose) rather than turn to mush. At 100 yards the chest may be 150+ px: it must not look like a polygon with eight corners. Use enough points and/or curves in drawing; the hit-test polygon may be coarser than the drawn curve as long as they agree to within 0.02 chest units.
5. `facing: -1` mirrors about the chest line.
6. No gore, ever: there is no wounded or fallen state to draw.

## Tests
- `animalShapes.test.ts`: for each animal, the polygon is closed-compatible (even length, ≥ 3 points), not self-intersecting, crosses x = 0 exactly twice at ±0.5 (to 1e-9), the vital circle lies wholly inside `body` (sample its rim), `groundY` is the polygon's lowest y, the head is at +x, body length and leg length are inside the guide ranges, and `animalContains` agrees with a few hand-picked points (mid-chest in, above the back out, between the legs out, antler tip out) for both facings.
- `animals.test.ts`: `drawAnimal` on a recording fake context for every animal, both facings, three sizes and three `vitals` states: no throw, at least one fill, the ring only when asked; and a call makes no new arrays or objects you can detect (e.g. the same `Path2D` instances are reused).
- Gallery `animals`: each animal, both facings, at the pixel sizes it has at 100, 200, 300, 450 and 600 yards on a 390×844 @3 phone at low and high power (take `px` per mil from `src/game/scopeview/geometry.ts`), on the range's sand and sky colours, with the vitals `none`, `faint` and `shown`; plus one large (chest 220 px) with the hit-test polygon and the chest line overlaid, so a reader can check the contract by eye.

## Acceptance criteria
- [x] Four animals, recognisable at 12 px of chest and clean at 220 px
- [x] Every outline crosses the chest line at ±0.5 exactly; the vital circle is inside the body
- [x] `drawAnimal` allocates nothing per call and mirrors correctly
- [x] Looked at in headless Chromium (the gallery section, screenshots at @2 and @3), and what was seen is described in Notes; say plainly what was not verified
- [x] format, build, test, lint pass; committed on branch `T31`

## Out of scope
Putting the animal in the scope scene, the Hunt's rules, menus, Mirage's words, sounds (all T30). Other species, females and young, quartering poses, animation.

## Contracts touched
`src/content/animalShapes.ts` and `src/gfx/animals.ts` (signatures fixed above).

## Contract changes
All additive; no signature, field or size was changed.
- `AnimalShape` gains `behind` (the far legs and far ear, closed polygons drawn behind the body, not hit-tested), `marks` (`AnimalMark`: a `dark` / `pale` / `line` patch, a polygon clipped to the body, and the chest size in device px below which it is dropped) and `rack` (`AnimalRack`: antlers or horns as centre lines for small sizes and tapered polygons for large, and the far side's offset). New exported types `AnimalMark`, `AnimalRack`.
- `src/gfx/animals.ts` also exports `SIZES`, the chest sizes (device px) at which the far legs, the tines, solid antlers and the shade strip come in.
- `src/gfx/palette.ts`: two ramps, `HIDE` (warm hide) and `BUFF` (pale buff), appended to `RAMPS`.
- The gallery needed no registration line: `tools/gallery.ts` globs `tools/sections/*.ts`.

## Notes
**How it is built.** Each animal is authored in `animalShapes.ts` as a ring of control points (corners flagged) in runs: neck and head, the near front leg, belly, the near hind leg, rump and back. The legs come from two shared generators (`foreLeg`, `hindLeg`) so all four animals stand on the same anatomy at their own lengths and thicknesses. The ring is smoothed once at module load (cubic Hermite, steps of at most 0.018 chest units) into `body`: 500 to 600 points. **The polygon that is hit-tested is the polygon that is drawn**, so they agree exactly, not to 0.02. `(0, +0.5)` and `(0, -0.5)` are control points, emitted as written, and the test checks they are the only crossings of x = 0.

**What is in `body`.** Body, neck, head, the near ear, the tail and the two near legs. The far legs, the far ear and the antlers or horns are not: a shot through the gap between the near legs that would strike a far leg is a miss off the animal.

**The vital zone.** Centre at x = -0.03 (just behind the chest line, which is itself just behind the front leg), y = -0.19 on the elk and -0.17 on the others: the heart low between the elbows with the lungs behind and above it, the "behind the shoulder, a third of the way up" hold of hunter-education broadside diagrams, from memory of the anatomy and not from any one chart. **The ticket asks for the elk's circle to have its top below mid-chest; that cannot be done with these sizes**: the radius is 0.28 chests and the brisket is at -0.5, so a circle wholly inside the body has its top at +0.06 or higher. Its centre is below mid-chest and its top is at +0.09 (about +0.095 on the others); the test holds it under +0.15. The coordinator may want to look at this with T30's grading.

**Proportions (chest units).** Leg below the brisket: elk 1.2, mule deer 1.12, whitetail 1.15, pronghorn 1.28. Chest front to rump: about 2.5 (elk), 2.3, 2.3, 2.2. The elk's leg is at the top of the guide on purpose (a real bull is leggier still for a 25 in chest).

**Drawing** (`gfx/animals.ts`). One transform into chest units, paths built once at module load (`Path2D` where the platform has it; flat arrays traced point by point where it does not, which is only under Vitest). Back to front: far antler, far legs and ear; the body in its hide tone; coat marks clipped to the body; the shade strip; the one-device-px outline; the near antlers; the vital ring. No allocation per call: no arrays, closures or objects, only context calls on prebuilt paths.
- **The shade strip is the plate's idea done the other way round**: instead of a light tone offset up-left over a base tone, a strip 0.04 chests wide on the side away from the light (the body less the body moved up-left, filled even-odd) is darkened with the animal's outline colour at 30% alpha, so the mane, the white belly and the hide are all shaded alike. That is one flat overlay, no gradient, but it does mean the shaded tones are mixes rather than palette entries. It follows the screen, not the animal: the light stays top-left when the animal faces left.
- **Colours**: each animal uses hide, dark, pale, an antler tone and the outline colour (five; the pronghorn four), all from `HIDE` and `BUFF`.
- **Sizes** (chest in device px, `chestPx / u`): under 14 only the main antler beams are drawn, as hairlines; from 14 every tine; from 22 the far legs, far ear and far antler; from 30 solid tapered antlers with an outline, and the shade strip; marks come in at 0, 20 to 30 (face, throat bands, tail tip, belly) and 40 (eye, nose, inner ear). The elk's mane and rump, the deer's rump patches and the pronghorn's white side and rump are drawn at every size, because they are what tells the animals apart far off.
- `vitals: 'faint'` is a hairline ring, pale over a wider dark one, both mostly transparent; `'shown'` is a pale ring with an ink edge and a centre cross.

**Looked at** in the repo's headless Chromium, gallery section "Animals", at device pixel ratios 1, 2 and 3 (screenshots, not committed).
- Large (chest 220 px), with the polygon overlaid: all four read at once and none looks like a polygon; the orange hit-test line sits on the drawn edge all the way round, the chest line's ends meet the withers and the brisket, the vital circle is inside. The elk has the dark mane and legs, pale rump and a tall six-point rack swept back; the mule deer the big ear, forked rack, white rump and muzzle, dark forehead; the whitetail a red-brown coat, white throat, belly and tail edge, and tines standing on a forward beam; the pronghorn the white side, rump and two throat bands, black cheek patch and pronged black horns. Weakest parts large: the far hind leg shows as a dark wedge under the flank, the fetlocks are a little wavy, and the elk's far antler is close enough to the near one to read as one heavy rack.
- Through the phone's scope at @3 and @2 (chests from 40 to 950 device px): clean at every range; at 100 yards on high power only the chest fills the glass and its edges are still smooth curves.
- Small (12, 16, 24, 36, 48 px at ratio 1, on sky, sage and sand): the elk and the pronghorn are plainly themselves at 12 px. **The mule deer and the whitetail at 12 px are told apart by coat colour (grey-brown against red-brown) and the mule deer's white rump more than by antlers or ears**; from 16 to 24 px the forked rack and the forward beam separate them. On sand the hides hold by their outline and their dark and white marks.

**Not verified.** Not seen on a real phone, nor inside the actual scope scene (reticle over it, shimmer bands, the pixel bezel): that is T30's. Not profiled; the claim of no allocation rests on the code and on the test that the same `Path2D` objects are reused. Whether an animal's rack clears the scope's top edge at close range is for T30's layout. `npm run e2e` was not run (nothing in the app uses the drawer until T30 merges).
