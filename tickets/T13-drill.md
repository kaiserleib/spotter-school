# T13 — The question maker
Status: todo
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
- [ ] Each of the 84 items can be asked for each of the four example loads without throwing (a test loops them)
- [ ] build, test, lint pass; committed

## Out of scope
Asking and grading (T12). Words for a question (T16). The scheduler (T03).

## Contracts touched
None.

## Ports
Dev server `5113` (`npm run dev -- --port 5113`), always with `?mute` on the URL. E2E: `E2E_PORT=5163 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
