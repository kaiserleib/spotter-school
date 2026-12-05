# T07 — Sound effects
Status: todo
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
- [ ] `/tools/audio.html` plays every preset; `steel` with a 1.5 s delay sounds 1.5 s late (say in Notes what you heard, or that you could not listen)
- [ ] build, test, lint pass; committed

## Out of scope
Music and the wind bed (T08). Emitting the sounds (T12, T19, T20).

## Contracts touched
Uses the `delay` field already on the `sfx` event.

## Ports
Dev server `5107` (`npm run dev -- --port 5107`), always with `?mute` on the URL. E2E: `E2E_PORT=5157 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
