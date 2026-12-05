# T13 — The question maker
Status: done
Wave: 2 · Depends on: T01, T02, T03 · Blocks: T20, T24

## Goal
Pure functions that turn a spaced-repetition item (or two) into a concrete `Question` for the player's rifle: which plate, how far, what wind, which steps.

## Owns
`src/game/drill/**`

Everything else is read-only. This ticket's file (`tickets/T13-drill.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Questions" (the table, gauge bars, bands, fair whole shots, wind calls, the clock), "Plates", "Spaced repetition" (the item list). `src/content/items.ts` (`ITEMS`, `ANGLE_BANDS`, `millSpan`, `CALL_BANDS`, `WIND_STRENGTHS`, `FULL_HOURS`, `PART_HOURS`, `QUESTION_OF_ITEM`), `src/content/plates.ts`, `src/content/grading.ts`, `src/content/reticles.ts` (`CLICK`), `src/sim/types.ts` (`Question`), `src/ballistics`, `src/optics` (`subtend`, `toMils`). `tickets/WAVE2-NOTES.md`.

## Requirements
1. `questionForItem(item, solver, rng): Question` — the question a lone item is asked as (`QUESTION_OF_ITEM`): `elev` → `dope` at the item's range; `wind` → `windDope` at its range with the reference wind from 3 or 9 (random); `clock` → `clock` with the item's hour, any plate at any range where it looks 1–2.5 mils tall, wind speed in the middle strength; `read` → `read` with the item's dimension and a plate and range that put that dimension in the item's band; `mill` → `mill` with the item's plate at a range inside the band's span; `call` → `call` at a range in the item's band (a multiple of 25), a whole speed in the strength's range, an hour from `FULL_HOURS` or `PART_HOURS`.
2. `wholeQuestion(millItem, callItem, solver, rng): Question` — steps `range`, `windHold`; plate and range from the milling item, wind from the call item (its strength and full / part; its range band is ignored: the milling item decides the range). Fairness per "Fair whole shots": up to 8 draws, then the full IPSC at 300.
3. Ranges: milling and reading ranges are drawn uniformly inside the span and rounded to the nearest 5 for metric and imperial alike (never a multiple of 100 for `mill` and `whole`, so the answer can't be guessed off the card: nudge by 5 if it lands on one). For metric rifles the span comes from the metric plate size and the same angle band, clipped to 100–1000 m.
4. Plate fields: `sizeW` / `sizeH` from the plate for the rifle's system; `plateW` / `plateH` = `subtend(size, range, system)`. Gauge bars (`dope`, `windDope`, `call`): `plate: null`, `shape: 'bar'`, sizes 0, and the bar's angular size from the tolerance: `dope` → `plateW = GRADING.barLong`, `plateH = 2 × dopeClicks × click (in mils)`; `windDope` → `plateH = barLong`, `plateW = 2 × dopeClicks × click`; `call` → `plateH = barLong`, `plateW = 2 × max(callMils, callFrac × |true hold|)`. Add `GRADING.eps` to each so a value exactly on the tolerance hits.
5. `zoom`: 2 when the measured dimension is under 1.3 mils or the question is a gauge bar under 0.5 mil; else 1. `rangeShown` true for `dope`, `windDope`, `call`. `dim`: the item's for `read`; `'h'` otherwise.
6. `matchQuestion(solver, rng): Question` — for the Match: a uniformly random milling item and call item through `wholeQuestion`.
7. Everything deterministic in the `rng` passed in; no world, no events.

## Tests
Unit tests with the real solver and a seeded rng, over a few hundred draws per item kind: every item id yields a valid question whose fields agree (the plate's angle matches size and range; a `read` item's dimension lands in its band; a `mill` item's range is inside its span and not a multiple of 100; a `call` item's speed and hour match its strength and full / part); gauge bars make an answer exactly one click off a hit and two clicks a miss when run through `plateContains`; fair whole shots: a 4% range error still hits vertically for the four example loads; metric rifles get metric sizes and ranges in metres; determinism.

## Acceptance criteria
- [x] Each of the 84 items can be asked for each of the four example loads without throwing (a test loops them)
- [x] build, test, lint pass; committed

## Out of scope
Asking and grading (T12). Words for a question (T16). The scheduler (T03).

## Contracts touched
None.

## Ports
Dev server `5113` (`npm run dev -- --port 5113`), always with `?mute` on the URL. E2E: `E2E_PORT=5163 npm run e2e`.

## Contract changes
None. `src/game/drill/index.ts` exports, all additive to an empty stub: `questionForItem(itemId, solver, rng)`, `wholeQuestion(millItemId, callItemId, solver, rng)`, `matchQuestion(solver, rng)`, plus `isFairWhole(plate, range, solver)`, `callTolerance(trueHold)` and the tunables `RANGE_STEP`, `CALL_RANGE_STEP`, `CLOCK_LOOKS`, `ZOOM_BELOW`, `BAR_ZOOM_BELOW`, `FAIR_TRIES`, `FAIR_FALLBACK`.

## Notes
**What landed**
- Items are passed by **id** (what `drawItem` returns). An unknown id throws, and `wholeQuestion` throws unless it is given a milling item and then a call item.
- The rifle's unit system and the scope's unit are read from `solver.rifle`.
- Every question owns fresh `items` and `steps` arrays. A `clock` question always carries both steps; skipping `clockHold` at NONE is the shot module's (T12).
- The stub's header and `docs/tech-stack.md` say this folder also makes the `Truth` and the words for a question. Per this ticket and T12 / T16 it does neither: `truthOf` is T12's, the words are T16's.

**Calls made**
- **Ranges are drawn on the grid, not rounded onto it.** A range is uniform over the multiples of 5 that lie inside the span, so it can never round out of its band (the tests require a `read` to land in its band and a `mill` inside its span). An angle band is `[from, to)`: the range where the dimension looks exactly the band's top is left to the band above (this matters for metric, where 20 cm at 100 m is exactly 2.0 mils).
- **Off the card:** a `mill` or `whole` range that lands on a hundred moves up 5, or down 5 at the far end of the span.
- **`read` picks its plate** uniformly from the plates that have at least one range in the band for the asked dimension, then the range.
- **`clock`** picks any of the six plates, a range where it looks 1 to 2.5 mils tall (inside 100–1000), and a whole speed in the middle strength.
- **`call` bars are cut round the truth to the click**: the width is `2 × max(callMils, callFrac × |hold|)` with the hold rounded to the scope's click, as T12's `truthOf` and `gradeQuestion` do (`callTolerance` is exported for that).
- **`GRADING.eps` is added once to each dimension** of a bar (so half of it each side), as the ticket words it.
- **Zoom for a bar** looks at the tolerance window (the short side): `dope` and `windDope` always start at high power; a `call` does when its window is under 0.5 mil (a hold under about 1.7 mils).
- **Fairness is checked as the shot is flown**: the come-up at the range said (4% long and 4% short) against the come-up at the true range, both rounded to the click, tested with `plateContains` on the plate's centre line. `isFairWhole` is exported.
- **The fallback (full IPSC at 300) is on a hundred**, as the design says; the off-the-card rule does not apply to it. The question keeps the two items it was asked for, so the milling item is then graded on a plate and band that are not its own.
- The tunables this ticket introduces (the list above) live in `src/game/drill/index.ts`, because `src/content/` is not this ticket's to edit. They could move to `src/content/grading.ts` later.

**Measured** (400 draws per milling item, 4000 Match shots, standard air):
- Share of Match shots that fall back: 6.5 mm 2.7%, .308 5.3%, 6 mm 2.0%, .223 5.8% (metric the same within a point).
- `mill:ipsc66:3` (the 66% IPSC at 695–1000 yd) is the one item that is mostly unfair: it falls back about half the time for the 6.5 and the 6 mm and **every time** for the .308 and the .223. `mill:ipsc:2` falls back up to 20% (.223). Everything else is under 1%.

**Follow-ups**
- T20 / T24: for the .308 and .223, `mill:ipsc66:3` can never be asked as a whole shot (it is always the IPSC at 300, which is easy and is not that item). Consider leaving it out of whole-shot pools for such rifles, or not grading the milling item on a fallback. A fallback can be told by `q.plate === FAIR_FALLBACK.plate && q.range === FAIR_FALLBACK.range`: a drawn whole shot is never on a hundred.
- T12 / T24: a light part-value call at short range has a true hold that rounds to 0 (about 3 mph from 1 o'clock at 200 yd). The bar is then ±0.2 mil round zero and there is no right side; the grade should not fail the side there.
- T14: a gauge bar's short side is as little as 0.145 mil (MOA scopes) and it starts at high power.

**Not verified**
- Nothing here draws, so no browser check was made and the dev server was not started. `npm run e2e` was not run (no app code path uses this module until T20).
