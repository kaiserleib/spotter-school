# T09 — Menu theme: panels, buttons, logo, the dawn range
Status: done
Wave: 1 · Depends on: T00 · Blocks: T21, T22, T23

## Goal
The look of every menu: the `UI` ramp re-pointed at the desert palette, panels, buttons, the SPOTTER SCHOOL logo, and the dawn-range backdrop menus sit on.

## Owns
`src/ui/draw.ts`, `src/ui/logo.ts`, `src/ui/backdrop.ts` (new), `src/gfx/ui.ts`, the `UI` ramp in `src/gfx/palette.ts`, `src/ui/ui.test.ts`, `tools/sections/menus.ts`, `src/ui/index.ts` (exports)

Everything else is read-only. This ticket's file (`tickets/T09-menu-theme.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/art-direction.md` → palette, "Backgrounds" (menus), "UI", the `range_*` sprite rows. `src/ui/` as it stands (`draw.ts`: `drawPanel`, `drawButton`…; `logo.ts`; `menuScene.ts`), `tools/sections/menus.ts`. `../book-smart-blackjack``/src/ui/draw.ts`, `/src/ui/logo.ts` and the T09 ticket there: the same job on the same scaffold.

## Requirements
1. Re-point the `UI` ramp and every menu drawing helper at `DUSK`, `GOLD`, `RUST`, `PAPER` per "UI". Panels, buttons (normal, focused, pressed, disabled, locked with `icon_lock`), list rows, a value row (label left, value right) and a toggle row, since the rifle screen is mostly those. Keep every existing helper's signature; add new ones additively.
2. `drawLogo(r, cx, y, t)`: "SPOTTER" in big banded gold letters over "SCHOOL" in paper, a small crosshair between, built from rects like the scaffold's logo (not a sprite).
3. `drawBackdrop(r, t, dim?)` in `src/ui/backdrop.ts`: the dawn range per "Backgrounds": sky bands, then the `range_hills_far`, `range_hills_near`, `range_berm` sprites and a few `range_cactus` / `range_rock` / `range_stand` (drawn by id: T05 is making them in this same wave, so check against a missing sprite drawing nothing), drifting dust motes from a presentation rng seeded once. `dim` darkens it 40% for use under panels.
4. Tap targets at least 44 CSS px stay as the scaffold has them (`setMinHitSize`).

## Tests
Update `src/ui/ui.test.ts` for anything whose behavior changed; add tests for new pure layout helpers. The gallery's Menus section shows every widget state and the backdrop.

## Acceptance criteria
- [x] Gallery → Menus shows panels, every button state, value and toggle rows, the logo and the backdrop in the new palette (say in Notes what you saw)
- [x] The title screen (`/?mute`) uses the new look with no other change to it
- [x] build, test, lint pass; committed

## Out of scope
The screens themselves (T21, T22, T23). The pad (T10).

## Contracts touched
None to the sim contracts; `src/ui/index.ts` gains exports.

## Ports
Dev server `5109` (`npm run dev -- --port 5109`), always with `?mute` on the URL. E2E: `E2E_PORT=5159 npm run e2e`.

## Contract changes
- **`tests/ids.test.ts` (not in Owns; smallest additive change).** The sprite-id audit fails on any quoted sprite id nothing defines, and this ticket draws seven that T05 defines in the same wave. Added `SPRITES_PENDING` (`range_hills_far`, `range_hills_near`, `range_berm`, `range_cactus`, `range_rock`, `range_stand`, `icon_lock`), excused only while `BUILDING` is true. **Coordinator: empty the list once T05 is merged** (T24 turns `BUILDING` off, which empties it anyway). If another wave-1 ticket made the same kind of edit, the merge conflict is in that one block.
- `src/ui/index.ts` gains: `drawListRow`, `drawValueRow`, `drawToggleRow`, `toggleRect`, `lockPos`, `ROW_PAD`, `TOGGLE_W`, `TOGGLE_H`, `ButtonTone`, `BANDS_PAPER`, `BANDS_RUST` (all through `export * from './draw'`), `logoWidth`, `logoLayout`, `logoDotLit`, `LogoLayout`, `backdropLayout`, `RANGE_H`.
- `ButtonOpts` gains optional `locked`, `tone`, `align`. `drawPanel`'s `accent` is now optional with no default ramp (was `= VIOLET`). `drawLogo` gains an optional 4th argument `t`. `drawBackdrop` gains an optional 3rd argument `dim`; it lives in `src/ui/backdrop.ts` and is re-exported from `draw.ts`, so `menuScene.ts`'s import is untouched. `drawWindow` (`gfx/ui.ts`) gains an optional `border` colour.
- No sim contract touched.

## Notes
**API for later tickets** (all from `src/ui`):
- `drawButton(r, item, label, { focused, pressed, disabled, locked, tone, align, t, value, valueColor, color, bare })`. Tones: `rust` (default: `RUST.dark`, `PAPER.light` text), `dusk` (a quiet row on a panel), `gold` (one call to action per screen; `INK` label, no shadow). The cursor sits in the ~7 px left of the plate, so leave that margin free.
- `drawListRow(r, item, label, o)`: dusk plate, label left. `drawValueRow(r, item, label, value, o)`: label left, value right in gold. `drawToggleRow(r, item, label, on, o)`: label left, an 18×9 switch right (`toggleRect(item)` says where). `drawPipRow` as before. Text starts `ROW_PAD` (8 px) in from each side.
- `locked: true` dims the item 50%, drops the cursor and the focus border, and draws `icon_lock` at `lockPos(item)` (right edge). `disabled` is the same without the icon.
- `drawPanel(r, x, y, w, h, accent?)`: `GOLD.dark` border by default; pass a game ramp (`RUST`, `OKAY`…) to border it in that ramp's `base`.
- `drawSelectBar` is now the focus frame for `bare` items; plated buttons don't use it.
- Headings: `drawBigText(..., BANDS_GOLD | BANDS_PAPER | BANDS_RUST)` or `rampBands(ramp)` (now `hot, light, base, dark`). Default outline `DUSK.outline`.
- `drawBackdrop(r, t, dim?)`: the scenery is an 88 px strip (`RANGE_H`) hanging off the **bottom** edge of the buffer; a taller buffer only gets more sky. `backdropLayout(h)` gives each layer's top. Full-screen menus should keep content above `h - 88` where they can. `MenuScene` still calls it undimmed; **T21/T22/T23: a screen that lays a panel over it should draw `drawBackdrop(r, t, true)`** (that needs `MenuScene` to pass the flag, which is T21's file).
- `drawLogo(r, cx, y, t?)`: 170×73 for this title (`logoLayout()`); pass `t` to blink the crosshair's dot. `TitleScene` passes no `t` today, so the dot is still there. `logoCanvas()` still returns one static canvas for the ad tools.

**Decisions where the brief was open**
- **Sky brightness.** art-direction says both "SKY bands" for menus and "menu backgrounds stay dark (value ≤ 35%)"; `SKY.base` and up are far brighter than that. I made it first light: `SKY.outline` at the top stepping to `SKY.dark`, then a dusty mauve and a thin gold glow in the last 38 px above the horizon, mostly behind the far hills. Everything a menu sits on stays dark. A few stars are left in the top band.
- **Ground behind the layers** is `SAGE.dark`, guessed as the far hills' body colour, so a gap in a sprite shows earth and not sky. If T05's hills are another colour and it shows through, change `GROUND` in `backdrop.ts`.
- **Sprite anchors.** The backdrop and the lock place sprites by their top-left or bottom edge whatever anchor T05 gives them, and skip a sprite that isn't defined (`r.sprite` would draw a magenta box).
- The scaffold scenes pass neon values I can't remove (`drawPanel(..., CYAN | PINK | VIOLET)`, `color: PINK.light`, `BANDS_CYAN` / `BANDS_PINK`). `draw.ts` reads those three ramps as the default gold border and `PINK.light` as `RUST.hot` (`SCAFFOLD_ACCENTS`, `SCAFFOLD_TEXT`); `BANDS_CYAN` / `BANDS_PINK` alias paper / rust. **T21: delete these once the scenes stop passing them.**
- An item drawn with a `value` (and the pip, value and toggle rows) defaults to the `dusk` face, so settings rows read as rows and only actions are rust.
- Focus is a `GOLD.light` ring with a dark ring inside it (so it reads on the gold face), plus `ui_cursor`. Pressed keeps the plate still, darkens the face one step and drops the label 1 px (the scaffold moved the whole item). A disabled or locked item ignores `pressed` and `focused`.
- `logoLines()` is unchanged (one word per line). The logo's top line is at scale 4 with a 2 px dark side under it; the crosshair is an 11×11 grid drawn from rects in `logo.ts`.
- `UI` keys the brief didn't name: `windowBottom` halfway from `DUSK.dark` to `DUSK.outline` (3 bands), `textDebug` `OKAY.light`, `textPink` `RUST.hot`, `textCyan` `SKY.light`, `cursor` `PAPER.hot`, `barBack` `DUSK.outline`, `barFill` `GOLD.base`, `barWarn` `ALERT.base`, `shadow` `INK`. `dim()` uses `DUSK.outline`. `drawBar`'s default border is now `UI.borderOuter`.
- No `alert` button tone: orange means miss.

**Verified**: build, test (313), lint, `E2E_PORT=5159 npm run e2e` (6 passed). Looked at Playwright screenshots from the dev server on 5109 (no browser tool was used): the gallery's Menus cards and the real title at `/?mute`, no console errors. What I saw: the gold SPOTTER over a crosshair between two gold rules over paper SCHOOL; a navy sky stepping down to a mauve and gold strip; rust buttons with a gold focus ring and cursor; dusk rows with gold values, switches and pips; the dimmed backdrop under a gold-bordered dusk panel; settings and results in the new palette. With T05's sprites absent the scenery is a flat sage band. I also ran once with throwaway stand-in sprites (not committed) to check the layering and the bottom anchoring at 400 and 520 px.

**Not verified**
- The backdrop with T05's real sprites, and `icon_lock` in a locked row: T05 is not merged. **Look at Gallery → Menus after the wave-1 merge.**
- The last change (rows with a `value` default to dusk) was made after the screenshots; it has a unit test but I did not look at it again.
- Motion (dust drift, the dot's blink, the focus breath): stills only. Nothing on a real phone.

**Follow-ups**
- T21: `TitleScene` draws the version in `VOID.haze` (purple); pause, results and HUD bands are still the scaffold's; settings still has the scaffold's STICK row; pass `t` to `drawLogo`; pass `dim` to the backdrop under panels. All in files outside this ticket.
- The scaffold's neon ramps (`PINK`, `CYAN`, `VOID`…) stay in `palette.ts` because scenes and other modules import them; remove them when nothing does.
- `src/gfx/font.ts`'s default text shadow is pure `#000000` (not touched: the font stays as it is).
