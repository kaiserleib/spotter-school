# T15 — The pad in a string
Status: todo
Wave: 2 · Depends on: T10 · Blocks: T24

## Goal
The pad and entry line during a string: which keys show and which are live for the step being asked, what the entry line says, and what a tap or a key means.

## Owns
`src/game/pad/**`, `tools/sections/padrun.ts`

Everything else is read-only. This ticket's file (`tickets/T15-pad.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Controls", "The screen", "Questions" (the steps). `docs/art-direction.md` → "UI". `src/ui/pad.ts` (T10: `padLayout`, `padKeyAt`, `drawPad`, `drawEntryLine`), `src/game/pad/index.ts` (the stub: keep `cmdAt`, `cmdForKey`, `inScope`, `padModule`), `src/sim/types.ts` (`Shot`, `StepKind`, `Cmd`), `src/optics` (`formatAngle`, `toUnit`), `src/content/grading.ts` (`CLOCK_VALUE_NAMES`). `tickets/WAVE2-NOTES.md`.

## Requirements
1. `padModule` with one layer, `pad`, at z 65: the keys and the entry line. No systems.
2. The mode by `shot.phase` and step: typed steps → the number layout; `clockValue` → options `NONE`, `HALF`, `MOST`, `FULL`; `clockHold` → options `HOLD LEFT`, `HOLD RIGHT`; `windHold` → the number layout with every digit, `.`, BACK and L/R disabled and ENTER reading SEND; `flight`, `feedback`, `idle` → the number layout with everything disabled except (in a wrong `feedback` past its minimum) ENTER reading `NEXT`. Layouts are rebuilt on `stepAsked` / phase change, not per frame.
3. Disabled keys: `dot` on a `range` step; L/R except on `windTyped`; CARD unless the string is a `peek` (or the card is already open in an `open` string, where it does nothing); ZOOM never (except outside `ask`).
4. The entry line: label by step (`ELEVATION`, `HOLD`, `READING`, `RANGE`, `WIND VALUE`, `HOLD WHICH WAY`, `HOLD AND SEND`), the typed text with the unit suffix (`MIL` / `MOA`, `YD` / `M`), the side prefix on `windTyped`, a caret while typing. During `flight` and `feedback` it shows what was said; on a wrong answer, after it, the right value in `OKAY.light` (`585 YD`, `R 0.8`).
5. `cmdAt(w, x, y)`: the key under a tap, or null; a disabled key gives null. In a wrong `feedback` a tap anywhere below the scope that isn't on a live key is `next`. `cmdForKey(code)` stays as the stub (digits are `d0`..`d9`). Add `cmdForKeyIn(w, code)`: the same, except that on a choice step `Digit1`–`Digit4` (and the numpad's) mean `opt0`–`opt3`, and a key whose pad key is disabled gives null. `GameScene` is not yours: say in Notes that T21 must switch its call to `cmdForKeyIn`.
6. A pressed look: the key under the last accepted tap or key press draws pressed for 0.1 s (listen to `entryChanged`, `stepAnswered`, `zoomChanged`, `cardToggled`).

## Tests
Unit tests with a headless world driven through fixtures you set on `world.shot` (the shot module from T12 is being written in this same wave: don't depend on its behavior, set the state by hand): the mode for every phase and step; disabled sets; `cmdAt` for live, disabled and empty spots; `cmdForKeyIn` on typed and choice steps; the entry line's text for each step in mil and MOA, yards and metres. Gallery section `Pad (in a string)`: every step's pad and entry line.

## Acceptance criteria
- [ ] Gallery shows the right keys for every step (say in Notes what you saw)
- [ ] build, test, lint pass; committed

## Out of scope
The widget itself (T10). Editing the entry (T12).

## Contracts touched
None. `cmdForKeyIn` is an additive export for T21.

## Ports
Dev server `5115` (`npm run dev -- --port 5115`), always with `?mute` on the URL. E2E: `E2E_PORT=5165 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
