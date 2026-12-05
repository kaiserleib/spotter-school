# T10 — The number pad widget
Status: done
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
- [x] Gallery → Pad shows both layouts; every key is at least 44 CSS px tall on a 375-px-wide phone (29 logical px × the scale: state the arithmetic in Notes)
- [ ] build, test, lint pass; committed — build and lint pass and all 25 pad tests pass, but `tests/ids.test.ts` → "every sprite id named in the source is defined" fails on this branch until T05's `key_*` sprites are merged (see Notes)

## Out of scope
Which keys are enabled when, and turning taps into `world.input` (T15). The rifle screen (T22).

## Contracts touched
None.

## Ports
Dev server `5110` (`npm run dev -- --port 5110`), always with `?mute` on the URL. E2E: `E2E_PORT=5160 npm run e2e`.

## Contract changes
None. `src/ui/index.ts` gained `export * from './pad';`.

## Notes
**Key height.** A 375-CSS-px-wide phone shows the 240-px playfield at 375 / 240 = 1.5625 CSS px per logical px, so a 29-px key is 29 × 1.5625 = 45.3 CSS px tall (and 58 × 1.5625 = 90.6 wide): over 44. With the gap it owns for hit-testing, a key's tap area is 31 × 1.5625 = 48.4 CSS px tall.

**Not passing here: the sprite id audit.** `tests/ids.test.ts` fails on this branch with `key_back`, `key_card`, `key_zoom`, `key_enter`, `key_send` undefined. Those are the ids in `docs/art-direction.md` that T05 is drawing in this wave; `pad.ts` names them and falls back to text through `hasSprite` until they exist. I left the audit alone (it is outside this ticket and it is right to complain) and did not hide the ids from it. It should go green when T05 merges; if T05 names any of them differently, change the ids in `padLayout` / `keySprite` in `src/ui/pad.ts`. Every other test passes (313 of 314).

**Calls I made**
- **The L/R key carries `left`.** `Cmd` has `left` and `right` and no toggle, and a `PadKey` has one `cmd`. The key's `cmd` is `left` (exported as `PAD_SIDE_CMD`); T15 should turn a tap on it into whichever side is not the one picked. The key is dimmed when `state.side` is 0 or when `disabled` has `left`. `right` in `disabled` does nothing to the pad.
- **`.` is kind `'digit'`**; `'named'` is BACK, CARD, ZOOM and L/R. L/R has no sprite (the art list has none): it is always text (`L`, `R`, `L/R`).
- **ENTER / SEND** uses `key_enter` or `key_send` by `state.enterLabel`, else the label in `PAPER.hot`. A sprite is drawn centred on the key face at its default (centre) anchor, as is: on the rust key T05's `key_enter` / `key_send` need to be drawn light.
- **The key face** is 27 px with the 2 px edge below it (`RUST.dark` under ENTER). Pressed, the face moves down 1 px and the edge is 1 px, so the key's footprint stays put. A dimmed key does not show as pressed. No highlight or corner cuts: the art direction asks for none.
- **Dimming** is `globalAlpha` 0.4 over whatever is behind the pad, so the background shows through a disabled key.
- **Options:** more than four labels are cut to four. A label wider than its key drops to the `'small'` font instead of spilling (about 28 characters fit in `'ui'`). The test labels are in the gallery.
- **`editEntry`:** `opts` is `{ decimals: number; maxLen?: number }`. A lone `0` followed by a digit becomes that digit (so `0`, `0` stays `0`). The point counts toward `maxLen`. A point is refused when the entry is already `maxLen` long. Back on `0.` gives `0`.
- **`padKeyAt`** grows each key by 1 px on every side, half-open, so the pad answers for x 0–240 and y `top − 1` to `top + 124`: with the default top, y 277 to 401 (the pad region in the design starts at 276; that one row belongs to nobody). Empty cells in the options layout return null.
- **`drawEntryLine`:** `opts` is `{ caret?, t?, prefix?, suffix? }`. `t` (seconds) drives the blink at 2 Hz; without it the caret stays lit. The strip is 22 px tall from `y` (pass `ENTRY_LINE_Y`, 252) and the renderer's full width. The label is at x 6; the prefix and value start at x 124 and grow right, so typed digits do not shift; the suffix is right-aligned at the right edge in `PAPER.dark` rather than following the value. The ticket did not say where the suffix goes: this keeps `YD` / `MIL` still while typing.
- **No allocation per frame:** text options are module constants, `drawPad` is one indexed loop, `disabled` is the caller's set. The caller should keep its `PadState` and `EntryLineOpts` objects and its key array (from `padLayout`, on a mode change) rather than build them per frame.

**Looked at in a browser:** Gallery → Pad at 2× in Chrome (through the LAN address; the browser tool could not reach `localhost`). Both layouts, pressed, disabled, the dimmed L/R, `L` / `R`, ENTER and SEND, the entry line with and without a side all look right, with no console errors.

**Not verified**
- Named keys drawn from sprites: the `key_*` sprites do not exist on this branch, so only the text fallback has been seen.
- The hover / press feel of the two live gallery cards (I looked at still frames only), and the caret's blink in motion.
- A real phone. `npm run e2e` was not run: nothing in the app uses the pad yet.

**For T15 / T22:** import from `src/ui` (`padLayout`, `padKeyAt`, `drawPad`, `drawEntryLine`, `editEntry`, `PAD_SIDE_CMD`, `PAD_TOP`, `ENTRY_LINE_Y`). `padLayout` takes a `top`, so T22 can put the pad anywhere.
