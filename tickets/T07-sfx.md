# T07 — Sound effects
Status: done
Wave: 1 · Depends on: T00 · Blocks: T19, T24

## Goal
Every sound effect in the design, synthesized, plus delayed playback so the ring of steel can arrive late.

## Owns
`src/audio/presets.ts`, `src/audio/presets.test.ts`, `src/audio/sfx.ts`, `src/audio/index.ts` (only the `sfx` listener), `tools/audio.ts` if a control is needed

Everything else is read-only. This ticket's file (`tickets/T07-sfx.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Audio" (the sfx table), "Timings". `src/audio/presets.ts`, `src/audio/sfx.ts` (the voice format: read how `delay`, `arp`, `slide`, noise voices work), `src/engine/events.ts` (`sfx` has an optional `delay`). `../book-smart-blackjack``/src/audio/presets.ts` for 17 presets made the same way.

## Requirements
1. A preset for every id in the sfx table. Keep the scaffold's `ui_move`, `ui_select`, `ui_back`; remove presets nothing in the design names (and check nothing still emits them).
2. `shot`: a heavy low thump with a short noise crack on top, under 0.25 s, the loudest thing in the app but not harsh. `flight`: a thin falling noise hiss, 0.5 s. `steel`: a bright ring with two inharmonic partials and a 0.9 s tail: the reward. `dirt`: a soft filtered-noise puff. `key`: a tiny dry click (it is heard hundreds of times: quiet). `cease`: a low two-note fall. `pass`: a short rising figure. The rest in keeping.
3. Delayed playback: `playAt(id, x, pitch, delay)` schedules the whole preset `delay` seconds later on the audio clock (not `setTimeout`), and the `sfx` event's `delay` is passed through. A delayed sound still obeys the voice limiter.

## Tests
`presets.test.ts` (extend the existing one): every id in the design's table has a preset and no preset is unnamed in the design; every preset's voices are valid; `shot` is the loudest; delays add to voice start times (test the scheduling math through whatever seam the existing tests use).

## Acceptance criteria
- [ ] `/tools/audio.html` plays every preset; `steel` with a 1.5 s delay sounds 1.5 s late (say in Notes what you heard, or that you could not listen) — **not listened to**: checked headlessly only, see Notes
- [x] build, test, lint pass; committed

## Out of scope
Music and the wind bed (T08). Emitting the sounds (T12, T19, T20).

## Contracts touched
Uses the `delay` field already on the `sfx` event.

## Ports
Dev server `5107` (`npm run dev -- --port 5107`), always with `?mute` on the URL. E2E: `E2E_PORT=5157 npm run e2e`.

## Contract changes
None to the contract files. Additive changes inside `src/audio`:
- `playAt(id, x?, pitch?, delay?)` (exported as `playSfxAt`) takes a fourth argument; `PlayOpts` has `delay?: number`, so `playSfx(id, { delay })` works too.
- `presets.ts` exports `voiceStart(v, t0, rep?, delay?)`, `clampDelay(delay)` and `DELAY_MAX` (5 s).
- Removed the placeholder presets `catch`, `hit`, `game_over`. Nothing in `src`, `tools`, `tests` or `e2e` emitted them.

## Notes
- **Nobody has heard these.** No one was at the machine, so the presets are written by ear-less judgment from the sibling's presets and the design's descriptions. What was checked, in headless Chromium on `/tools/audio.html?mute`: all 24 preset buttons schedule without a console error or warning; `steel in 1.5 s` holds one voice for about 2.5 s (1.5 s of wait + the 0.95 s ring) and then frees it. That shows the scheduling, not the sound. Someone should listen, above all to `shot` (loud but not harsh?), `steel` (does it ring like a plate?) and `key` (quiet enough at the hundredth press?). The acceptance box is left unticked for that reason.
- **`ui_select` and `ui_confirm` both exist, as the same preset.** The design's table names `ui_select`; the scaffold's menus (`src/ui/menuScene.ts`, `src/scenes/*`, outside this ticket's Owns) play `ui_confirm`, and `tests/ids.test.ts` fails if a played id has no preset. So `ui_confirm` stays as an alias and `presets.test.ts` lists it as the one preset allowed outside the design table. Follow-up for T21 or T24: pick one name, rename the callers and the `sfx()` helper's type, delete the other key and the `ALIASES` entry in the test. With `BUILDING` off in `tests/ids.test.ts`, an unused one of the two will fail the "every preset is used" check, which is the reminder.
- **How a delayed sound meets the voice limiter.** `limiter.ts` is not in this ticket's Owns and works from a single `now`. A delayed sound is admitted at the moment it is requested and holds its slot for `delay + duration`. The alternative (admitting it at its future start time) would refuse any same-id sound asked for later but due earlier, such as a near plate's ring while a far plate's is still in the air, and the ring is the reward. The cost: `minGap` is measured between requests, not between the moments the sounds start, and `activeVoices()` counts a sound that is still waiting. Up to three `steel` can be pending or ringing at once.
- The delay is clamped to 0..5 s (`DELAY_MAX`); the design's most is 3 s. A negative or NaN delay plays now.
- `SFX_LIMITS`: `shot`, `flight` and `mirage` are one voice at a time; `key` and `zoom` two.
- "`shot` is the loudest" is tested as the largest sum of `vol` over voices sounding at the same moment (envelopes ignored), with every other preset under 60% of it. `shot`'s sum is 1.12, each voice within the existing 0.4 ceiling; whether that clips or pumps through the mixer was not heard.
- The design-table test reads `docs/design.md` directly, so a new row there fails the test until it has a preset.
- `tools/audio.ts`: a delay slider (0 to 3 s) applies to every sfx button, and a "Late steel" section has `steel now`, `steel in 1.5 s` and `shot, then steel 1.5 s late`.
- `npm run e2e` fails to start its server while a `vite` dev server is running from the same worktree (`vite:command-lock`). Stop the dev server first.
- Follow-ups for emitters: T12/T19 emit `steel` with `delay` = the travel time of sound; `pitch` on `steel` shifts all three partials together, so a small plate can ring higher. `flight` is 0.5 s whatever the time of flight; it is not stretched.
