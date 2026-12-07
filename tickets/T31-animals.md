# T31 — The animals: four broadside outlines, drawn at full resolution
Status: todo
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
- [ ] Four animals, recognisable at 12 px of chest and clean at 220 px
- [ ] Every outline crosses the chest line at ±0.5 exactly; the vital circle is inside the body
- [ ] `drawAnimal` allocates nothing per call and mirrors correctly
- [ ] Looked at in headless Chromium (the gallery section, screenshots at @2 and @3), and what was seen is described in Notes; say plainly what was not verified
- [ ] format, build, test, lint pass; committed on branch `T31`

## Out of scope
Putting the animal in the scope scene, the Hunt's rules, menus, Mirage's words, sounds (all T30). Other species, females and young, quartering poses, animation.

## Contracts touched
`src/content/animalShapes.ts` and `src/gfx/animals.ts` (signatures fixed above).

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
