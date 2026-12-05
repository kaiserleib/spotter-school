# T08 — Music: the menu song and the wind
Status: done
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
- [ ] `/tools/audio.html` plays all three (say in Notes what you heard, or that you could not listen): **not ticked. Nobody has heard these.** All three are listed on the page and were rendered through the real mixer and sequencer with no errors, but offline; see Notes
- [x] build, test, lint pass; committed (e2e too: 6 passed on `E2E_PORT=5158`)

## Out of scope
Sound effects (T07). Requesting songs (T20, T21).

## Contracts touched
None.

## Ports
Dev server `5108` (`npm run dev -- --port 5108`), always with `?mute` on the URL. E2E: `E2E_PORT=5158 npm run e2e`.

## Contract changes
Both additive, both outside `src/audio/songs/**`:

- `src/audio/notes.ts`: two new drum tokens, `w` (code 6) and `W` (code 7), added to `DRUMS` and to the `parseDrums` doc comment. The existing six keep their codes. This file is not in Owns; the token table lives there and nowhere else, so this is the smallest change that lets a song ask for wind.
- `src/audio/music.ts`: `Playback.drum` handles the two new codes by calling a new private `wind()` voice. Nothing existing changed.

## Notes
**What was built**

- `songs/theme.ts`: E minor, 80 bpm, 16 bars, 48 s a loop. Pulse 1 plucks two notes a beat apart and stops; pulse 2 repeats the line three steps (a dotted eighth) late and quieter, as an echo; every phrase has at least one empty bar; a triangle drone (E, E, C, then D to B) fades in under each phrase and lets go before the next. Two breaths of wind in the empty bars.
- `songs/range.ts`: 60 bpm grid, 32 bars, 128 s a loop. Wind only on the noise channel, 24 swells at uneven gaps, with lulls of real silence between some of them (2.5 s in the stretch that was rendered; a test caps any lull at 6 s); a two-bar triangle pedal (E2 or D2) three times a loop. Both pulses are unused and set to volume 0.
- `songs/match.ts`: built from `range`'s patterns and voices, with `k k . .` laid on every beat (lub, dub, wait: 60 a minute). It is generated, not copied, and a test holds it to "range plus kicks only".
- `songs/wind.ts`: the two swell definitions, their loudness curve, and the authoring helpers (`gusts`, `overlay`, `bars`, `tacet`).
- `songs/songs.test.ts`: 32 tests. Ids, tempo, bar count and loop against the design; whole 16-step bars in every channel; nothing held across a seam; the theme's sparseness, two-note figures, echo and drone; range has no melody, only wind tokens, no silence longer than 6 s, irregular gaps; match is range plus a heartbeat on every beat; the wind tokens parse; the swell curve is 0 → 1 → 0 with one top and no corner at either end.

**Calls made**

- **The sequencer could not do slow swells**, as the ticket guessed. Every drum is a hit that decays in at most 1.1 s. Rather than a general envelope option on the drum line I added two tokens that are a different kind of voice: band-passed noise, 4.5 s (`w`) and 9 s (`W`), rising and falling on a raised-cosine curve while the band opens from about 200 to about 550 Hz and closes again. They overlap freely because each is its own one-shot.
- **Each swell is randomized a little** (noise playback rate, how far the band opens) with `Math.random`, as the drum hiss already does. The shared noise buffer is 1 s long, and a 9 s swell looping it at constant speed would repeat audibly; slowing it by a different, drifting amount each time avoids that. It also means two passes of the loop are never identical. Audio is outside the seeded sim, so this breaks no rule.
- **`range` is at 60 bpm** though the design gives it no tempo (it has no pulse to hear). Sharing the Match's grid is what lets the Match be the same bars.
- **Swells start on the third step of a beat**, never the first two, so the heartbeat always has its steps free. `overlay` throws if that is ever violated.
- **A paused swell is not cut.** `rebase` silences the melodic voices on resume but drum one-shots, including a swell, run on. The music bus is muted while paused, so the only effect is that a swell in flight at the pause may be gone at the resume. Left alone.
- **Levels were set by measurement, not by ear** (below), then the theme was rebalanced once more: guitar up to 0.2, drone down to 0.16.

**What was verified, and how**

I could not listen. The Chrome I could reach has no working audio clock: on `/tools/audio.html` the context reports `running` and `currentTime` stays at 0.005 s, so nothing plays in real time. Instead I swapped the page's `AudioContext` for an `OfflineAudioContext` from the console and rendered each song through the unmodified mixer and sequencer, then measured the result (after the master gain and compressor, at default volumes):

| What | Loudest RMS | Peak |
|---|---|---|
| scaffold sfx (`hit`, `ui_confirm`, `game_over`, ...) | −14 to −26 dBFS | −5 to −10 dBFS |
| `range` wind, top of a swell (final levels, read between the kicks of `match`) | −38 to −42 dBFS | about −30 dBFS |
| `match` kick | −40 dBFS over the quarter second | −24 dBFS |
| `theme`, before the rebalance | −33 dBFS (the drone) | −24 dBFS |

So the wind sits 15 to 30 dB under the effects. No render threw, and none produced a NaN sample. As first written the swells topped out at −31 dBFS, which was louder than the menu song; the peaks came down by 11 dB.

**Not verified**

- How any of it sounds. Whether the theme is pleasant, whether the echo reads as an echo, whether the wind reads as wind and not as hiss, whether the heartbeat is audible on a phone speaker (a kick sweeping 170 to 42 Hz mostly is not): all unheard. T24 should listen to all three on a phone before balancing.
- The theme after its rebalance was not re-rendered; only the tests ran on it.
- `range` was rendered for 70 of its 128 s and `match` for 24 s. The loop seam of each was checked only by test, not rendered.
- T07's real sound effects are not merged; the comparison is against the scaffold's placeholder presets.

**Follow-ups**

- `tools/audio.html` ignores `?mute`: it loads unmuted (`isMuted()` is false). Anyone told to "always use `?mute`" on that page is not muted. I muted from the console before starting anything. Not my file; worth a line in `tools/audio.ts` (T24, or the template).
- That same Chrome could not reach `localhost:<port>` at all (connection refused); the LAN address vite prints worked. Other tickets' browser checks may hit the same thing.
- `docs/tech-stack.md` → Audio does not list drum tokens today; if it gains a list, add `w` and `W`.
- T20 and T21 request songs by id: `theme`, `range`, `match`. Crossfading into `range` with `fadeTo` works like any song; a swell already in flight when a song is faded out fades with it.
