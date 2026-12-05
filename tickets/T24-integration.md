# T24 — Integration, bots and balance
Status: todo
Wave: 4 · Depends on: all before · Blocks: T25, T26

## Goal
The whole app working together: fix what only shows when everything runs at once, write the learning bots, measure the balance, and turn the audits on.

## Owns
Anything that needs fixing (say what and why in Notes), plus `tests/sim/**`, `tests/ids.test.ts`, `src/content/**` for tuning, `docs/` to keep them true

Everything else is read-only. This ticket's file (`tickets/T24-integration.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: Everything in `docs/`. Every ticket's Notes. `docs/design.md` → "Bots and balance". `../book-smart-blackjack``/tickets/T21-integration.md`, `/tests/sim/balance.test.ts`, `/tests/sim/course.ts`, `/tests/sim/playthrough.test.ts`: the same job on the sibling. `tickets/WAVE4-NOTES.md`.

## Requirements
1. Play every unit's three strings, Cold Bore and the Match in the browser (`?save=mid`, `?save=all`, `?lesson=`), on a phone-sized viewport and a desktop one, with touch and with keys. Fix what is wrong: overlaps, text that doesn't fit, a key that is live when it shouldn't be, the strip and the bubble fighting, the scope's hole misaligned at fractional scales, sounds firing twice, anything that reads badly through the scope.
2. Check the solver's numbers on the Dope Card screen for the four loads against T01's Notes table; check a `whole` shot by hand: mill the plate with the reticle, do the arithmetic, hold the wind, and confirm the app agrees.
3. `tests/sim/bots.ts`: `learnerBot(skill)` per "Bots and balance" (knowledge per item that grows with exposure and decays by the day; errors drawn from the spreads in the design). `tests/sim/course.ts`: a harness that plays a bot through the whole course over simulated days (memory carried, unlocks respected, Cold Bore daily).
4. `tests/sim/balance.test.ts` (in `npm run test:sim` if the scaffold has that script, otherwise the default suite with a time budget): the balance table from the design's targets for novice, typical and expert learners over 10 seeds; assert the targets with honest tolerances; print the table. Tune only `src/content/` to meet them, and record what changed.
5. `tests/sim/playthrough.test.ts`: `dopeBot` clears every string in the course with no misses for all four example loads, in mil and MOA, FFP and SFP, imperial and metric (a matrix, sampled if the full one is slow).
6. Turn `BUILDING` off in `tests/ids.test.ts` and fill its two exact lists; every event has an emitter and a listener or is listed with a reason; every sfx is played; every song requested exists.
7. Performance: `?perf` on the string screen at a 3× phone viewport: the frame stays under 8 ms with the scope drawing; fix what doesn't.
8. Update `docs/design.md`, `docs/tech-stack.md` and `docs/art-direction.md` wherever the app now differs, in the same commits.

## Tests
As above: the bots, the course harness, the balance table, the playthrough matrix, the audits. Everything in the default suite stays fast (under 60 s).

## Acceptance criteria
- [ ] The balance table is in Notes, with what was tuned
- [ ] A list in Notes of every fix made outside the tests, with the file and the reason
- [ ] `npm run build`, `test`, `lint` and `e2e` pass (update the smoke test's wave-0 expectations if the coordinator hasn't)
- [ ] Notes says plainly what was looked at in a browser and what was not
- [ ] build, test, lint pass; committed

## Out of scope
PWA, icon, listing (T25). The full e2e suite (T26).

## Contracts touched
Any contract change made while fixing, listed.

## Ports
Dev server `5124` (`npm run dev -- --port 5124`), always with `?mute` on the URL. E2E: `E2E_PORT=5174 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
