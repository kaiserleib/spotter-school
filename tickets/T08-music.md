# T08 — Music: the menu song and the wind
Status: todo
Wave: 1 · Depends on: T00 · Blocks: T24

## Goal
Three sequencer songs: the sparse menu theme, the wind bed that plays under a string, and the Match's variation.

## Owns
`src/audio/songs/**`, and `src/audio/music.ts` only if a song needs something the sequencer lacks

Everything else is read-only. This ticket's file (`tickets/T08-music.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Audio" (the song table). `src/audio/songs/theme.ts` (the format), `src/audio/song.ts`, `src/audio/music.ts`. `../book-smart-blackjack``/src/audio/songs/` for three finished songs and their test.

## Requirements
1. `theme`: 80 bpm, slow and sparse: a plucked two-note guitar figure on the pulses, long rests, a low triangle drone; 16 bars; should be tolerable on loop for minutes.
2. `range`: no melody. The noise channel swelling and fading irregularly like wind, a very low triangle pedal now and then. Must sit far under the sound effects (it plays while the player is thinking).
3. `match`: `range` plus a slow heartbeat on the noise kick at 60 bpm.
4. Register all three in `src/audio/songs/index.ts`. If the sequencer can't do slow noise swells with its current envelope options, add the smallest option that does, additively, and test it.

## Tests
A songs test like the sibling's: every song parses, channels are the same length, loops cleanly, ids match the design.

## Acceptance criteria
- [ ] `/tools/audio.html` plays all three (say in Notes what you heard, or that you could not listen)
- [ ] build, test, lint pass; committed

## Out of scope
Sound effects (T07). Requesting songs (T20, T21).

## Contracts touched
None.

## Ports
Dev server `5108` (`npm run dev -- --port 5108`), always with `?mute` on the URL. E2E: `E2E_PORT=5158 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
