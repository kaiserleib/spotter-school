# T05 — Art kit: plates, patches, range, keys, marks, icons
Status: done
Wave: 1 · Depends on: T00 · Blocks: T14, T15, T17, T18, T19, T21

## Goal
Every pixel sprite except Mirage: plate icons, the ten unit patches, the menu's range scenery, pad key glyphs, the IMPACT / MISS / CEASE FIRE marks and the small icons.

## Owns
`src/art/plates.sprites.ts`, `src/art/patches.sprites.ts`, `src/art/range.sprites.ts`, `src/art/keys.sprites.ts`, `src/art/marks.sprites.ts`, `src/art/icons.sprites.ts`, and one import line each in `src/art/index.ts`

Everything else is read-only. This ticket's file (`tickets/T05-art-kit.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/art-direction.md`, all of it (rules, palette, the sprite list). `src/art/icons.sprites.ts` and `src/art/grid.ts` (how sprites are defined), `src/gfx/sprite.ts`, `src/gfx/palette.ts`. `../book-smart-blackjack``/src/art/*.sprites.ts` for technique (stamps with lettering, chips with two frames, icons).

## Requirements
1. Every id in the sprite list except the `mirage_*` rows, at the listed sizes and frame counts. Keep `icon_pause`, `ui_cursor` and any id the scaffold already uses (`icon_life` may go only if nothing references it: `grep` first; the app icon stand-in in `tools/pwa/icons.ts` uses it and is another ticket's file, so leave it).
2. Patches: ten distinct shapes and colour pairs from the palette, each with a 2–3 letter or symbol mark that says what the unit is (a turret, a ruler, a clock face, a wind flag, a crosshair…). Frame 1 is the same outline in grey with no fill.
3. The plate icons keep their relative sizes (the IPSC fills the 16×16 cell's height; the 6 in diamond is small in the middle).
4. Menu scenery tiles horizontally without seams (`range_hills_far`, `range_hills_near`, `range_berm` are 240 wide).
5. Marks use block capitals drawn in the grid, legible at 1×: `mark_hit` in `OKAY`, `mark_miss` and `mark_cease` in `ALERT`, each with the ramp's outline.

## Tests
The sprites appear in the gallery automatically. Extend `tests/ids.test.ts`'s expectations only if you add a prefix (you shouldn't need to). Add a small test that every id in the list is defined with the right size and frame count.

## Acceptance criteria
- [x] Gallery (`npm run dev -- --port 5105`, `/tools/gallery.html?mute`): every sprite is there and reads at 1× and 3× (say in Notes what you saw, or that you had no browser)
- [x] build, test, lint pass; committed

## Out of scope
Mirage (T06). Anything inside the scope (T14, hi-res).

## Contracts touched
None.

## Ports
Dev server `5105` (`npm run dev -- --port 5105`), always with `?mute` on the URL. E2E: `E2E_PORT=5155 npm run e2e`.

## Contract changes
None to the contracts. Two files outside Owns, both new, neither edits anything shared:
- `src/art/kit.ts`: shape helpers the sprite files share (`mask`, `erode`, `render`, `scale`, `hash`). It is a new file rather than an addition to `src/art/grid.ts` so it can't collide with T06, which may edit `grid.ts` in the same wave.
- `tests/art.test.ts`: the test this ticket asks for.

## Notes
**Looked at.** Headless Chromium (Playwright from `node_modules`) against the dev server on 5105 with `?mute`. I composed every sprite onto one sheet with the app's own renderer and read it at 1× and 3×, and loaded `/tools/gallery.html?mute`: no console errors, and a card for every id in the list. At 3× everything reads. At 1× the three marks read as words, the plates are told apart by size and shape, the patches by outline and colour (their marks are 9 px and only hint at 1×), and the key glyphs are clear. The scenery was checked tiled twice side by side with no visible seam. I did not look at any of it on a phone, and nothing draws these in the app yet.

**Calls made.**
- **Plate scale** is about half a pixel to the inch. Rounded honestly the 8 in round and the 6 in diamond would be 4 and 3 px, which is too small for a shape, so they are 5 px each (the diamond has less than half the round's area and reads smaller). Sizes: IPSC 10×16, 66% 7×11, 12 in round 7, 10 in square 6. A test pins the order of sizes.
- **Gauge bars** are a 14×4 and a 4×14 bar: they stand for a tolerance, not a size.
- **Patches**, in order: circle (turret), shield (turret dialled up), rounded square (crosshair), hexagon (IPSC and ruler), diamond (round, diamond and ruler), octagon (clock at 3), arch (flag), house (wind arrow), oval (plate under a crosshair), rosette (star). No patch uses `ALERT`. Frame 1 is the outer outline only, in `PLATE.dark`.
- **`range_flag` is `RUST`, not `ALERT`.** The art doc draws the scope's hi-res flag in `ALERT.base` but rule 7 keeps that ramp for misses. I followed the rule for the sprite; T14 or the coordinator should settle the hi-res one. Its cloth flies to +x.
- **`key_enter` and `key_send` are `PAPER.hot`**, because they sit on the rust key; the other three are `INK` for paper keys. T10/T15: if a glyph ends up on the other colour of key, say so and it is a one-word palette change. `key_send` is a cartridge.
- **Scenery is kept dark** (the `dark` step of each ramp for the body, `base` for the lit rim) for the menu's value limit. All three layers and the set dressing are anchored `bottom`, so `sprite(id, x, groundY)` stands them on a line; the layers' x is their centre, so tile at `x = 120 + 240·n`.
- **`mark_cease`** fits nine letters in 84 px by being tall and condensed (2 px strokes, 1 px between letters). It reads, but it is tight.
- **`icon_life` stays**: the scaffold HUD and `tools/pwa/icons.ts` still draw it. `icon_pause` is unchanged.
- `icon_cross` is `ALERT` (wrong is a miss); `icon_flame` is `GOLD` on `RUST`, not `ALERT`.

**Seen, not mine.** `ui_cursor` (defined in `src/gfx/ui.ts`) has no card in the gallery's Sprites section, because the gallery doesn't import that module. It is defined and the app draws it.

**Follow-ups.** T18 can drop `icon_life` from the HUD, and T25 from the app icon; then it can be deleted here.
