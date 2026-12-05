# T10 — The number pad widget
Status: todo
Wave: 1 · Depends on: T00 · Blocks: T15, T22

## Goal
The pad as a reusable widget: its layout, its keys' states, the typed-entry editing rules, drawing and hit-testing. The in-run pad (T15) and the rifle screen's field editor (T22) are both built on it.

## Owns
`src/ui/pad.ts`, `src/ui/pad.test.ts`, `tools/sections/pad.ts`, an export line in `src/ui/index.ts`

Everything else is read-only. This ticket's file (`tickets/T10-pad-widget.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Controls", "The screen" (the pad's geometry and layout). `docs/art-direction.md` → "UI" (pad keys, the entry line), the `key_*` sprites. `src/sim/types.ts` (`Cmd`). `src/ui/draw.ts`, `src/gfx/renderer.ts`.

## Requirements
1. `PadKey { cmd: Cmd; x; y; w; h; label: string; sprite?: string; kind: 'digit' | 'named' | 'enter' | 'option' }` and `padLayout(mode, top = 278): PadKey[]` in playfield coordinates. `mode` is `{ type: 'number' }` (the 4×4 grid in the design: keys 58×29, 2 px gaps, x from 1) or `{ type: 'options', labels: string[] }` (up to four option keys `opt0`..`opt3`, each 178×29 across columns 1–3, one per row from the top; the right column keeps CARD in row 2 and ZOOM in row 3 and is empty in rows 1 and 4; there is no BACK and no ENTER). Where "The screen" in the design says 236 wide, this ticket's 178 is right: the right column stays.
2. `editEntry(text, cmd, opts): string` — the typing rules, pure: digits append; `dot` appends one `.` (and `0.` when empty) only if `opts.decimals > 0`; no more than `opts.decimals` digits after the point; at most `opts.maxLen` (default 5) characters; no leading zeros before another digit (`0` then `5` → `5`); `back` deletes one character. Anything else returns the text unchanged.
3. `padKeyAt(keys, x, y): PadKey | null`, with each key's hit area grown into the 2 px gaps so there are no dead strips.
4. `drawPad(r, keys, state)` where `state` gives `pressed: Cmd | null`, `disabled: ReadonlySet<Cmd>`, `side: -1 | 0 | 1` (what the L/R key shows: `L`, `R`, or dimmed `L/R`), `enterLabel: 'ENTER' | 'SEND'`. Keys per "UI": paper keys with ink glyphs, the rust ENTER, 2 px bottom edge, 1 px down when pressed, 40% when disabled. Named keys use the `key_*` sprites (T05 is making them in this wave: fall back to a text label if the sprite is missing, via `hasSprite`).
5. `drawEntryLine(r, y, label, value, opts)`: the strip at y 252–274: label left in `PAPER.dark`, value in `PAPER.hot` in the `'ui'` font at the right of centre, a blinking caret when `opts.caret`, an optional prefix (`L` / `R`) and suffix (`YD`, `MIL`).
6. No per-frame allocation in `drawPad` / `drawEntryLine`: layouts are built when the mode changes, not every frame.

## Tests
Unit tests: the number layout's 16 keys and their rects; the options layout for 2, 3 and 4 labels; every `editEntry` rule; `padKeyAt` across gaps and outside. Gallery section `Pad`: both modes, pressed and disabled states, the entry line with and without a side.

## Acceptance criteria
- [ ] Gallery → Pad shows both layouts; every key is at least 44 CSS px tall on a 375-px-wide phone (29 logical px × the scale: state the arithmetic in Notes)
- [ ] build, test, lint pass; committed

## Out of scope
Which keys are enabled when, and turning taps into `world.input` (T15). The rifle screen (T22).

## Contracts touched
None.

## Ports
Dev server `5110` (`npm run dev -- --port 5110`), always with `?mute` on the URL. E2E: `E2E_PORT=5160 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
