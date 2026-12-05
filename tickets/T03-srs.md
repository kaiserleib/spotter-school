# T03 — The scheduler
Status: todo
Wave: 1 · Depends on: T00 · Blocks: T20, T21

## Goal
The spaced-repetition scheduler as pure functions over `Memory`: applying a grade, building a string's pool, drawing the next item, and planning Cold Bore.

## Owns
`src/game/srs/**`

Everything else is read-only. This ticket's file (`tickets/T03-srs.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Spaced repetition", "Strings" (Cold Bore), "The course". `src/content/srs.ts`, `src/content/items.ts`, `src/content/course.ts`, `src/sim/types.ts` (`Memory`, `LessonSpec`). **Port from** `../book-smart-blackjack``/src/game/srs/index.ts` and its tests: the grading and weighted-draw logic is the same; drop everything about cells, ranks and shoes.

## Requirements
1. `applyGrade(memory, item, right, credit, today): { from, to }` per "Spaced repetition": right with credit → strength +1 (max 5), due `today + SRS.intervalDays[to]`; right without credit → strength `max(strength, 1)`, due today; wrong → strength 1, due today, `wrong++`. Always `seen++`.
2. `isDue(memory, item, today)`: seen and `due ≤ today`. `isNew`: never seen.
3. `lessonPool(spec): number[]` (the spec's items). `reviewPool(memory, spec, today): number[]`: for a unit string from unit 2 on, the due items of every earlier unit (units 9 and 10 have no review pool of their own: their items are already everything).
4. `drawItem(memory, pool, asked, today, rng, help): number`: weighted per the design (`SRS.weightNew`, `weightSeen` for due items that have been missed, `weightDue`, `weightNotDue`, × `repeatFactor` if in `asked`, × `helpFactor` for strength ≥ `helpMinStrength` while `help`). `asked` is a `Set<number>` or a count array; no allocation per call beyond what the port has.
5. A requeue helper: `createQueue()`, `requeue(queue, item, atShot)`, `dueRequeue(queue, shot): number | null` (a missed item comes back `SRS.requeueMin..requeueMax` shots later, drawn with the rng passed in).
6. `coldBorePlan(memory, passedUnits, today): { items: number[]; target: number }`: every due item of the passed units; if fewer than `LESSON_TARGETS.reviewMin`, padded with the weakest (lowest strength, then longest unseen) items of those units; `target` = the number of items clamped to `reviewMin..reviewMax` (the string ends when each has been right once or the cap is reached: the director enforces that, this returns the plan).
7. `dueCount(memory, passedUnits, today)` for the course screen.

## Tests
Port the sibling's tests and adapt: every branch of `applyGrade`; intervals; the draw's weights measured over 10 000 draws with a seeded rng (new items about 8× a not-due one, repeat factor, help factor); `reviewPool` empty for unit 1 and for a new player; requeue timing 3–6; `coldBorePlan` padding and cap; determinism.

## Acceptance criteria
- [ ] Every number comes from `src/content/srs.ts` or `course.ts`: no literals for weights or intervals in the logic
- [ ] build, test, lint pass; committed

## Out of scope
Applying grades during a string (T20). Per-profile memory swapping (T04).

## Contracts touched
None.

## Ports
Dev server `5103` (`npm run dev -- --port 5103`), always with `?mute` on the URL. E2E: `E2E_PORT=5153 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
