# T03 — The scheduler
Status: done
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
- [x] Every number comes from `src/content/srs.ts` or `course.ts`: no literals for weights or intervals in the logic
- [x] build, test, lint pass; committed

## Out of scope
Applying grades during a string (T20). Per-profile memory swapping (T04).

## Contracts touched
None.

## Ports
Dev server `5103` (`npm run dev -- --port 5103`), always with `?mute` on the URL. E2E: `E2E_PORT=5153 npm run e2e`.

## Contract changes
None. Only `src/game/srs/index.ts` and its test changed.

## Notes

**The API as it landed** (`src/game/srs/index.ts`; `m` is a `Memory`, units are unit numbers 1..10):

- `applyGrade(m, item, right, credit, today): { from, to }`
- `isNew(m, item)`, `isDue(m, item, today)`, `countDue(m, items, today)`
- `lessonPool(spec): number[]` (a copy of `spec.items`), `reviewPool(m, spec, today): number[]`
- `drawItem(m, pool, asked, today, rng, help): number` — `asked` is a count array indexed by item id (`createAsked()` makes a `Uint8Array(ITEM_COUNT)`; the director does `asked[item]++` itself). Returns `-1` for an empty pool. Spends exactly one rng value and allocates nothing.
- `createQueue()`, `requeue(queue, item, atShot, rng)`, `dueRequeue(queue, shot): number | null`, `clearQueue(queue)`
- `coldBorePlan(m, passedUnits, today): { items, target }`, `coldBoreSpec(m, passedUnits, today): LessonSpec` (the shipped Cold Bore spec with the plan's `items` and `target`: what T21 hands to the game)
- `dueCount(m, passedUnits, today)`, `masteredCount(m)`, `strengthHistogram(m)` (the last two ported for the Stats screen)

**Calls made**

- `requeue` takes the rng as a fourth argument. The ticket's signature listed three but says the delay is "drawn with the rng passed in"; there is nowhere else for it to come from.
- **Right with credit always promotes**, as the ticket and the design say. The sibling only promoted an item that was due (or at strength 1), so an item could not be walked from new to mastered inside one string. Here it can, in principle: five right answers on the same item. The repeat factor (× 0.15) and the not-due weight (1) make that rare in a 12 to 15 shot string, but T24's balance pass should look at how fast strengths climb, and if it is too fast the sibling's guard is one condition in `applyGrade`.
- **Right without credit sets due to today at every strength**, as written. So peeking at a mastered item makes it due again today without lowering it.
- "New" means `seen === 0`, and "due" needs `seen > 0`, as the ticket says (the sibling used strength). T04's profile reset must zero `seen` and `wrong` along with `strength` and `due`, or reset items will not count as new.
- Draw weights: new → `weightNew`; not due → `weightNotDue`; due → `weightSeen` if `wrong > 0` (ever missed, not just this string), else `weightDue`. `wrong` is never cleared, so an item missed once keeps the higher due weight for good.
- `reviewPool` is empty for unit 1, for Cold Bore (unit 0), and for any spec whose `ask` is `'whole'`. That is how "units 9 and 10 have no review pool" is decided, rather than by unit number. It also leaves out any item the string already owns.
- The requeue keeps an item's first slot if it is missed again while queued, and spends no rng then (as in the sibling).
- `coldBorePlan` returns every due item even when there are more than `reviewMax`; only `target` is capped. The director's cap ends the string. "Longest unseen" is the earlier due day among equal strengths: `Memory` has no last-seen day, and for equal strength the earlier due day is the one answered longer ago. Never-answered items of passed units (strength 0) pad first. If the passed units hold fewer than `reviewMin` items in all, `items` is shorter than `target` (not possible with the shipped course: unit 1 has 6).
- The one literal in the logic is `SEEN = 1`, the strength a wrong or uncredited answer lands on. It is a state, not a tunable, and `content/srs.ts` (read-only here) has no name for it. Weights, factors, intervals, the requeue gap and the review bounds all come from content.

**Not verified:** nothing here is visual, so no browser check and no dev server or e2e run. The functions are not called by anything yet (T20, T21).
