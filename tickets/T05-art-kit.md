# T05 — Art kit: plates, patches, range, keys, marks, icons
Status: todo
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
- [ ] Gallery (`npm run dev -- --port 5105`, `/tools/gallery.html?mute`): every sprite is there and reads at 1× and 3× (say in Notes what you saw, or that you had no browser)
- [ ] build, test, lint pass; committed

## Out of scope
Mirage (T06). Anything inside the scope (T14, hi-res).

## Contracts touched
None.

## Ports
Dev server `5105` (`npm run dev -- --port 5105`), always with `?mute` on the URL. E2E: `E2E_PORT=5155 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
