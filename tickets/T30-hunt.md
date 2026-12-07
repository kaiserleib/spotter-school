# T30 — The Hunt: range an animal by its chest, hold over, send it
Status: done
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
- [x] HUNT is on the title from the first launch and opens the Hunt screen; `hunt-open` is playable at once
- [x] An animal is drawn broadside at the right angular size: its chest line subtends exactly `sizeH` at `range` (tested through the layout, not by eye)
- [x] Range typed, then a 2-D hold, then the shot flown from the zero with the true drop and drift; right only in the vitals
- [x] A hit on the animal outside the vitals is a miss with its own words; a miss off the animal is dust
- [x] No blood, wound, fall or carcass anywhere
- [x] Hunt items are appended; the first 84 ids and keys are byte-for-byte what they were; an old save loads
- [x] A player who never opens the Hunt gets the same course, hashes and stats as before
- [x] The three strings unlock in order, the patch is awarded, streak and XP count
- [x] Bots clear the hunt for all four loads, both units, both planes, both systems, zeros 100 and 200
- [x] Looked at in headless Chromium at 390×844 @3, 375×667 @2 and 320×568 @2, and the screenshots described in Notes
- [x] Sound and thumb feel: say plainly what was not verified
- [x] format, build, test, lint, e2e pass; committed on branch `T30`

## Out of scope
The animals' real outlines and colours (T31). Quartering or moving animals, uphill and downhill shots, dialing instead of holding, a hunting backdrop (the animal stands on the desert range for now), more species, any purchase or paywall, store listing text and age rating (the owner's, at stage 7).

## Contracts touched
`src/sim/types.ts` (`QuestionKind`, `StepKind`, `Question`, `Truth`, `Said`, `Grade`, `MissCause`, `MirageMood` if needed), `src/sim/world.ts` if needed, the dev hooks. All additive.

## Contract changes
All additive; nothing existing changed shape or value.

- `src/sim/types.ts`: `QuestionKind` + `'hunt'`; `StepKind` + `'hold'`; `MissCause` + `'hold'`; `ItemKind` + `'hunt'`; `Question.animal: AnimalId | null` and `Question.facing: -1 | 1` (null and 1 on every other kind); `Truth.holdX`, `Truth.holdY` (0 on every other kind); `Said.aimX`, `Said.aimY`; `Grade.body`.
- For a hunt question the scene's origin (`shot.aimX/aimY` = 0, and the impact's 0) is the **middle of the vital zone**; `plateH` is the chest's subtension and `plateW` the vital zone's diameter; `plate` is null. `shot.dialed` stays 0.
- `src/content/items.ts`: 11 `hunt:<animal>:<band>` items appended (ids 84–94); `COURSE_ITEM_COUNT` (84), `HUNT_BANDS`, `HUNT_MIN_SPAN`, `ItemDef.animal`. `ITEM_COUNT` is now 95; a save's four memory arrays (and each shelf's) are padded with zeros on load.
- `src/content/course.ts`: `HUNT` (a `UnitDef` with `n` = `HUNT_UNIT` = 11, **not** in `UNITS`), `HUNT_LESSON_IDS`, `isHuntLesson`, `unitOf(n)`; `LESSONS` / `LESSON_IDS` gain `hunt-open`, `hunt-peek`, `hunt-test` at the end. `src/meta`: `COURSE_LESSON_IDS` is still the course's own; `FINISHED_LESSON_IDS`, `PATCH_UNITS` include the Hunt; `coldBoreExtrasOf(save)` / `coldBoreExtras()`.
- `src/content/hunt.ts` (`HUNT_RULES`), `src/content/mirage.ts` (`HUNT_INTROS`, `HUNT_LINES`, `HUNT_CORRECTIONS`, `CORRECTIONS.hold`).
- `game/shot`: `impactOnAnimal`, `vitalMils` exported; `impactHits` and `truthOf` know a hunt question. `game/drill`: `huntQuestion`, `huntRanges`, `isFairHunt`, `fairHuntItems`, `huntZoom`, `huntHoldLimit`. `game/srs`: `coldBorePlan`, `coldBoreSpec`, `dueCount` take an optional fourth argument `extra`. `game/scopeview`: `SceneLayout.animal`, `chestX`, `chestY`, `chestPx`; `animalExtent`, `vitalsLook`, `chestBracketShown`; `FixtureOpts.animal` / `facing`.
- Events: none new. Sfx id `thump`. Sprite `patch_u11`. `LessonResult.patch` can be `'u11'`.
- Dev hooks: `__game.hunt()`, `__scene.flow.hunt()`, `__scene.flow.home(lessonId)`; scene name `'HuntScene'`. `e2e/helpers.ts`: `huntProbe`, `ShotProbe.truth.holdX/holdY`, `ShotProbe.grade.body`, `answerStep` answers a `hold`.
- Bots (`tests/sim/bots.ts`): every bot lays a `hold`; `wrongBot` says the range 30% long and holds nothing over.

## Notes
### What was built
The Hunt as specified: HUNT beside PLAY on the title, a Hunt screen (three strings, the patch, the four animals to scale), the `hunt` question (range typed, a 2-D hold, the shot flown from the zero with the solver's unrounded come-up and wind hold), grading by the vital zone with a body hit as a miss of its own, Mirage's prompts and corrections, the pad's hold step, the animal in the scope with a chest bracket and a faint ring in card-open strings, the `thump`, patch 11, Cold Bore taking hunt items once a hunt string is finished, the gallery's `Hunt` section, and the tests and e2e.

### Judgment calls
1. **The Hunt is unit 11 in the data and not one of `UNITS`.** Its strings live in `LESSONS` so the director, the save and the results screen treat them like any string, while everything that walks the ten units (the course screen, unlock chain, the Match's pool, balance sims) never sees it.
2. **The scene's origin for a hunt shot is the middle of the vital zone**, not the chest. Impact = aim − hold, and "right" is a circle about 0, so grading needed no second geometry. The chest line is placed from the shape's own `vitalX/vitalY`.
3. **The reticle starts near the middle of the chest line** (plus the usual small random offset), so the player never opens already on the vitals and the chest is where the eye goes to range it.
4. **What is blamed**: up-and-down first. `range` when the range typed was outside the 5% milling tolerance, else the new cause `hold`; then `wind` / `windSide`; when neither axis alone misses, the larger. A body hit is told by the body lines whatever its cause.
5. **The range is reported, never graded alone**: wrong range, right hold, in the vitals is a right answer (the ticket says right only in the vitals; it follows).
6. **`thump` for any strike on the animal**, vitals or body, late by the travel time of sound. A clean miss is `dirt`. No sparks, no dust on the body, and the hit mark is the plate's small dark dot with a light rim so it reads on the brown placeholder.
7. **Fairness has an upper bound I added: the chest must read at most 4.5 mils** (`HUNT_RULES.maxChestMils`). Without it an elk at 100–150 yards was 5–7 mils tall, more than the reticle's marks reach and nearly the whole glass at low power. An elk is now asked from 155 yards out; the other three from 100. The other rules: chest at least 0.5 mil; the hold-over at most 4.5 mils (laid at low power with half a mil to spare); a 4% range error held perfectly still lands in the vitals. Every example load, in yards and metres, zeroed at 100 and 200, has ranges for all 11 items.
8. **A rifle that cannot be asked an item** (a band with no fair range) is asked at the nearest fair range to the band, and the item is left out of the hunt strings' pool while others are left.
9. **Winds**: one question in four has none; otherwise the two lower call strengths from any hour worth something, eased until the hold-off is at most half the aim limit at the starting power.
10. **Starting power**: high when the chest reads under 1.3 mils and the hold fits there, else low.
11. **PLAY and HUNT share the title's first row** as two gold buttons of the same size; the four rust buttons moved nowhere. `e2e/menus.spec.ts` lists the title's items exactly, so its list gained `hunt` and a leg to the Hunt screen and back: the one edit to an existing e2e spec.
12. **The Hunt screen's note** ("TYPICAL ADULTS. REAL ANIMALS VARY.") sits between the card and the animals' window; at the foot it ran over the backdrop's rocks and could not be read.
13. **The card strip on the range step shows the course's milling formula page**, plates and all: the formula is the thing wanted, and a hunt-only page would have been a new card layout. The animal's chest size is in Mirage's prompt and on the Hunt screen.
14. **Marks on the animal are drawn in white (`PAPER.hot` / `PAPER.light`)**: the miss line and label, the chest bracket, the ring. Orange on the placeholder's rust could not be read. T31's colours may want this looked at again.
15. **Cold Bore**: hunt items join through an optional `extra` list, only once a hunt string is finished and only those met. Cold Bore still opens with unit 1's patch; the Hunt does not open it. A cold-bore first shot that is a hunt shot gets the Hunt's own two lines.
16. **Results**: a hunt miss is listed under the animal's name; a hunt Qualification closes with the Hunt's lines; CONTINUE and QUIT go back to the Hunt screen (`flow.home`), not the course.
17. **Two existing tests used patch `11` as "a patch that does not exist"** (schema and juice); they now use 12. No other existing test changed its meaning.
18. **`wrongBot`** in a hunt says the range 30% long and holds off as far to the wrong side as the view goes with no hold-over; it always misses, which is what the cease-fire test needs.
19. **Nothing in a test depends on the placeholder outline's coordinates**: body and clean-miss points are found by probing `animalContains` through `impactOnAnimal`, and layouts are checked against `vitalCentreX/Y`, `vitalRadius` and `ANIMAL_SHAPES[id].groundY`. `src/content/animalShapes.ts`, `src/gfx/animals.ts`, `src/gfx/palette.ts` and `tools/sections/animals.ts` were not edited.

### The proof for a player who never opens the Hunt
Before any change, runs of the existing strings were recorded (`tests/fixtures/pre-hunt-runs.json`: hashes, scores and stats per seed, lesson and bot), with a save (`save-pre-hunt.json`) and the 84 item keys (`item-keys-pre-hunt.json`). `tests/sim/prehunt.test.ts` replays them against the present code and holds them equal: every string of the course for the perfect, the wrong and the learning bot, Cold Bore from a part-way save, the turrets, and eight days of a student (strings chosen, progress, streak, stats, memory). `src/meta/schema.test.ts` loads the old save and checks it is padded with zeros and otherwise what was written; `src/content/items.test.ts` checks the first 84 ids and keys against the recorded list.

### Looked at (headless Chromium, `?mute`, screenshots read)
At 390×844 @3, 375×667 @2 and 320×568 @2, `save=mid`:
- **Title**: PLAY and HUNT side by side in gold under the streak row, the four rust buttons under them; nothing clipped.
- **Hunt screen**: the card with the grey patch outline, OPEN in gold with the focus arrow, PEEK and QUAL dimmed with padlocks; the note; four animals in a two-by-two window, the elk plainly the biggest, each with its name and `CHEST nn IN`; BACK. With `save=all` the patch is in colour and all three strings are open.
- **`hunt-open`, range step**: `BULL ELK. CHEST 25 IN. HOW FAR?` in the strip, the elk broadside on open sand under the hills with no berm or post, a white bracket on the chest line, a faint ring, the flag standing clear, the card showing the milling formula, the pad with `.` and L/R dimmed.
- **Hold step**: `9 MPH FROM 7. HOLD OVER. SEND.`, the card on the dope rows, every digit dimmed, zoom live, SEND in orange; the entry line reads `HOLD AND SEND`.
- **A vital hit**: the ring drawn plainly with a small dark dot at its middle, `HOLD OVER 0.9 MIL` on the entry line. The animal unchanged.
- **A body hit** (elk, 215 yd, 1.2 mil low): the dot on the animal below the ring, `LOW 1.2`, MISS, "HIT, AND WRONG. LOW OF THE VITALS BY 1.2.", the entry line showing the range said and the true one.
- **A clean miss** (mule deer, 4 mils high): the line from the ring up to the impact and `HIGH 4.0` in white, "YOU RANGED IT. THEN HIGH BY 4.0. HOLD 1.0 MIL.", `HOLD OVER 5.0 1.0`, two strike pips lit in the Qualification.
- **The gallery's Hunt section** at 1300 wide: all thirteen cards draw (ask range open and shut, high power facing left, MOA, hold, in flight, vital hits, body hit, clean miss, held on the chest).
- No blood, wound, fall or carcass in any of them: after every shot the animal is the same drawing in the same place.

At 320×568 the MISS stamp sits over the animal's legs when the animal is low in the glass; it clears as it always does.

### Not verified
- **Sound**: `thump` was written by ear from its numbers only. Nobody heard it, nor that it reads as "not steel" on a phone speaker, nor its delay at long range.
- **A thumb**: the 2-D drag to a hold of four mils and more at low power, whether the half-mil of room is enough, and whether starting on the chest line feels right. Playwright's touch drags are exact; a thumb is not.
- **Haptics** on a hunt shot (unchanged code paths, not felt).
- **The real outlines (T31)**: everything here was looked at with the placeholder shapes. The white marks, the flag's clearance and the Hunt screen's headroom for antlers were sized for them from the brief, not seen.
- **Balance**: no learner-bot balance table was run for the Hunt; the learner bot plays it (determinism test) but its pass rate was not tuned or measured.
- **Metric and MOA on screen**: covered by unit and sim tests and the gallery's MOA cards, not by a string screenshot in metres.
- Store screenshots and ad clips do not show the Hunt.

### Follow-ups
- A hunt page for the card strip (the animal's chest in place of the plates).
- Once T31 lands, look again at call 14 and at the Hunt screen's window.
- A balance pass for the Hunt's bands and the 4.5 mil hold limit with real players.
