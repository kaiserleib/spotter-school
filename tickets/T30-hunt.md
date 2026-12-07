# T30 — The Hunt: range an animal by its chest, hold over, send it
Status: todo
Wave: after 5 (a feature added to the shipped app) · Depends on: T29 · Blocks: —  · Runs beside T31 (the animals' art)

## Goal
A friend of the owner's: "What if you could put in your caliber and scope and then play big game Hunter and you'd see what an elk would look like at 450 yds and eventually just know how to range it and hold over." The owner: "let's build the hunting mode."

The Hunt is a second, small course beside the ten units, open from the first launch. A game animal stands broadside in the scope at an unknown range. The player ranges it by its chest depth (stated, like a plate's size), types the range, then **holds over** with the reticle (no dialing: the turret stays on the zero), holds off for a light called wind in the same drag, and sends it. The shot is flown by the solver. It is right only if it lands in the vital zone.

## Owns
`src/game/**` (shot, drill, lesson, scopeview, mirage, pad, hud, juice, srs as needed), `src/scenes/**`, `src/ui/**` as needed, `src/content/` (course, items, grading, mirage, xp; **not** `animals.ts`' sizes without a note, and **not** `animalShapes.ts`), `src/meta/**`, `src/sim/types.ts` and `world.ts` (additive), `src/audio/presets.ts` / `sfx.ts` (one new effect), `src/art/patches.sprites.ts` (one patch), `tests/sim/**`, `e2e/hunt.spec.ts`, `e2e/helpers.ts`, `tools/sections/` (a `hunt.ts` section), the docs, the README, this ticket.

**Not yours (T31 is editing them right now):** `src/content/animalShapes.ts`, `src/gfx/animals.ts`, `src/gfx/palette.ts`, `tools/sections/animals.ts`. Code against their exported signatures only; the shapes there today are boxes with legs and will be replaced.

## Read first
`CLAUDE.md`, `docs/design.md` (all of it: "Grading", "The screen", "The course", "Spaced repetition", "Mirage"), `docs/tech-stack.md` (contracts, dev hooks, the bot interface), `tickets/README.md` (rules for every ticket), `tickets/T24*` and `WAVE5-NOTES.md` for how a `whole` shot is asked, graded and drawn, `tickets/T29-both-inputs.md` Notes (signed elevation). Then the wave-0 files for this ticket, written by the coordinator: `src/content/animals.ts`, `src/content/animalShapes.ts`, `src/optics/animal.ts`, `src/gfx/animals.ts`.

## The coordinate contract (already in the code)
An animal is described in **chest units**: 1 = its chest depth, origin at the middle of the chest line, +x toward the head, +y up. `Question.plateH` for an animal is what its chest subtends, mils; so 1 chest unit on screen is `plateH` mils. `animalContains` / `vitalContains` / `vitalCentreX|Y` / `vitalRadius` (`src/optics`) answer in chest units. `drawAnimal(ctx, id, cx, cy, look)` (`src/gfx/animals`) draws it with the chest line's middle at `(cx, cy)` and `look.chestPx` px per chest unit. `ANIMAL_SHAPES[id].groundY` is where the hooves stand.

## Requirements
### The question
1. A new `QuestionKind` `'hunt'` with steps `['range', 'hold']`. `Question` gains `animal: AnimalId | null` and `facing: -1 | 1` (additive; null / 1 everywhere else). For a hunt question `sizeH` is the chest depth in the rifle's small unit, `plateH` what it subtends, and the plate fields that mean nothing are 0 or a sensible value you document.
2. A new `StepKind` `'hold'`: the view is dragged in both axes (as `windHold` drags it), ENTER/SEND flies the shot. Nothing is dialed: the rifle is on its zero, so the bullet lands at the aim point, less the solver's drop at the **true** range relative to the zero, plus the true wind's drift. (Inside the zero range that is a hold-under; signed elevation already exists.) `Truth` gains what the right hold is (to the click is not needed: a hold is not clicked); `Said` records the hold given (`aimX`, `aimY` at send, relative to the vital centre, mils).
3. The range step is graded the way a `whole` shot's is used today: it is recorded and reported, but the grade is the impact. **Right = the impact is inside the vital zone.** `Grade` gains `body: boolean` (it struck the animal outside the vitals). `MissCause`: decide and document how range, elevation hold and wind are told apart (the said range and the hold are both known, so Mirage can say "You ranged it right and held low" or "You said 380. It was 450."). Add causes additively if needed.
4. The aim point the player should use is the vital centre, which is **not** the middle of the animal. In a card-open string the vital ring is drawn faintly before the shot (`vitals: 'faint'`); in peek and test strings it is not. After every shot it is drawn (`'shown'`) with the impact mark.
5. **Fair questions for this rifle.** Ranges are multiples of 5 from `HUNT_MIN_RANGE` to the animal's `maxRange`, further cut so that (a) the chest reads at least 0.5 mil, (b) the hold-over at the true range fits inside what the reticle can be dragged to at the power the question starts at, with room to see the animal, and (c) a range error of `GRADING.fairRangeFrac` with a perfect hold still lands in the vitals, when any range for that animal and band allows it. Winds are light: strength 0 or 1 of `WIND_STRENGTHS`, any hour that has value, and never a hold-off wider than half the hold limit. One hunt question in four has no wind at all ("No wind. Lucky you.").
6. The animal faces left or right at random (`world.rng`), stands on the sand where a plate's post would meet it (no post, no swing), and does not move. A hunt question is deterministic from the seed like every other.

### No gore (a rule, not a preference)
7. No blood, no wound, no falling or dying animal, no carcass. A shot leaves the same small dark impact mark a plate gets, and the vital ring. On a miss off the animal, dust jumps as it does beside a plate. The animal stands as it stood. Mirage's words carry the result.

### Items and memory
8. Spaced-repetition items, **appended** to `ITEMS` (ids are saved: never reorder): one per animal per range band, key `hunt:<animal>:<band>`, bands `[100, 250)`, `[250, 400)`, `[400, 600]`, only where the animal's `maxRange` leaves at least 50 of the band. `perRifle: true` (the hold is the rifle's). `ItemKind` gains `'hunt'`; `QUESTION_OF_ITEM.hunt = 'hunt'`.
9. A save written before this loads cleanly: `Memory` arrays are padded to the new `ITEM_COUNT`, nothing else in the save moves, and the save version is bumped only if normalizing in place cannot do it. Test it with a save fixture from `main`.
10. Hunt items are never drawn into the ten units' strings or the Match. They join Cold Bore only once the player has finished a hunt string, and then only the ones already seen.

### The strings
11. Three strings, using the existing kinds and lengths: `hunt-open` (card open, vitals shown faintly, can't be failed), `hunt-peek` (card shut, opening it costs the shot its credit), `hunt-test` (fifteen shots, card locked, three misses and Mirage calls it). They unlock in order; **`hunt-open` is open from the first launch**, whatever the player has or hasn't done in the ten units. Passing `hunt-test` awards a patch (one new 16-colour-ramp patch sprite in the style of the others: an antler or a track; your call) and is recorded like a unit's patch.
12. How they hang off the course model is your call (a unit outside `UNITS`, a unit 11 with its own unlock rule, …); whichever it is, the ten units' unlocking, the Match, XP, ranks, streak and stats must behave exactly as before for a player who never opens the Hunt, and `tests/sim` must prove a pre-Hunt playthrough hashes the same.
13. Finishing a hunt string extends the streak and awards XP on the same scale as a unit's string.

### Menus
14. The title screen gains **HUNT** between the course and Cold Bore entries (or wherever it fits the existing list without shrinking a touch target below what the others have). It opens a small Hunt screen in the course screen's style: the three strings with their state (locked / open / done), the patch, the four animals with their chest sizes in the rifle's units, and the line "TYPICAL ADULTS. REAL ANIMALS VARY." Back returns to the title. Keyboard and touch like the course screen.
15. The results screen, pause, settings and the card all work in a hunt string as in any other. The miss list reads sensibly for a hunt miss (e.g. said `380` / truth `450`, or said `HELD 1.2` / truth `1.9`).

### The screen during a hunt shot
16. Prompt strip: the animal and its chest, e.g. `BULL ELK. CHEST 25 IN.`; after the range is typed, the wind call as on a `whole` shot. The measuring bracket in a card-open string spans the chest line (withers to brisket), not the whole animal.
17. On the `hold` step the pad shows SEND as it does on `windHold`; ZOOM and CARD work as before. INPUT (pad / turrets / both) changes nothing on this step. Keyboard: arrows nudge the view, Enter/Space sends.
18. After the shot: the impact mark, the vital ring, and where a `whole` shot shows the miss label, the same label measured from the vital centre.
19. Sound: the shot and the flight as now; a hit is a dull, low thump arriving late by the real speed of sound (a new sfx id, `thump`, made in the presets like the others), never the steel ring. A miss is the existing puff.

### Mirage
20. New lines in `src/content/mirage.ts`, in his voice (slow, dry, never impressed, always with the real numbers), at least: three openers for hunt strings; four for a vital hit, about the shot and never about dying ("Vitals. That's the only kind that counts."); four for a hit outside the vitals, which he treats as worse than a clean miss ("On the animal, not in the vitals. That is the one you don't take. Low, 0.4."); corrections for range, hold and wind with `{said}` `{truth}` `{off}` as the existing templates use; two for the cease-fire; two for the pass. Every template is covered by `src/content/mirage.test.ts` as the others are. No jokes about killing.

### Silent help
21. In `hunt-test`, after two misses, the scheduler leans toward the best-known items, as it does in a Qualification. Nothing is shown.

### Bots, tests, hooks
22. `tests/sim/bots.ts`: the perfect bot ranges by the chest and holds on the vital centre for the true dope; the wrong bot and the learner do what they do elsewhere. A playthrough of the three hunt strings with no misses for all four example loads, mil and MOA, FFP and SFP, yards and metres, zeros of 100 and 200; determinism; the wrong bot ends `hunt-test` in a cease-fire.
23. The dev hooks and deep links work for the hunt (`?lesson=hunt-open` and whatever the e2e helpers use). `e2e/hunt.spec.ts`: from a fresh install, through onboarding, HUNT from the title, one shot ranged and held right by touch (a hit), one held on the centre of the chest with no hold-over at long range (a miss, with Mirage's correction on screen), the Hunt screen showing the string's state afterwards; the layout at 320×568, 375×667 and 390×844.
24. The gallery gets a `hunt` section: a hunt shot at each step (ask range, hold, in flight, vital hit, body hit, clean miss), card open and shut, mil and MOA, low and high power.

## Tests
Unit tests beside each thing changed (question maker: every item makes a fair, deterministic question for each example load; grading: vital / body / miss, hold-under inside the zero, wind only, range only; items: appended, ids of the first 84 unchanged; schema: old save pads; lesson: unlock order, strikes, credit rules; Mirage: every new template). The sim playthroughs in 22. The e2e in 23.

## Acceptance criteria
- [ ] HUNT is on the title from the first launch and opens the Hunt screen; `hunt-open` is playable at once
- [ ] An animal is drawn broadside at the right angular size: its chest line subtends exactly `sizeH` at `range` (tested through the layout, not by eye)
- [ ] Range typed, then a 2-D hold, then the shot flown from the zero with the true drop and drift; right only in the vitals
- [ ] A hit on the animal outside the vitals is a miss with its own words; a miss off the animal is dust
- [ ] No blood, wound, fall or carcass anywhere
- [ ] Hunt items are appended; the first 84 ids and keys are byte-for-byte what they were; an old save loads
- [ ] A player who never opens the Hunt gets the same course, hashes and stats as before
- [ ] The three strings unlock in order, the patch is awarded, streak and XP count
- [ ] Bots clear the hunt for all four loads, both units, both planes, both systems, zeros 100 and 200
- [ ] Looked at in headless Chromium at 390×844 @3, 375×667 @2 and 320×568 @2, and the screenshots described in Notes
- [ ] Sound and thumb feel: say plainly what was not verified
- [ ] format, build, test, lint, e2e pass; committed on branch `T30`

## Out of scope
The animals' real outlines and colours (T31). Quartering or moving animals, uphill and downhill shots, dialing instead of holding, a hunting backdrop (the animal stands on the desert range for now), more species, any purchase or paywall, store listing text and age rating (the owner's, at stage 7).

## Contracts touched
`src/sim/types.ts` (`QuestionKind`, `StepKind`, `Question`, `Truth`, `Said`, `Grade`, `MissCause`, `MirageMood` if needed), `src/sim/world.ts` if needed, the dev hooks. All additive.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
