# Art Direction — Spotter School

> **This is a fill-in template.** Replace the *italic prompts* and the placeholder tables, keep the rules that apply, and delete this note. Sprite ids listed here are a contract: gameplay tickets draw by id before the art exists.

*Two or three sentences: the look, its references, and what must always be readable.* Everything is drawn in code at 240×400 logical px: string-grid pixel maps compiled by `src/gfx/sprite.ts`. **No image files.**

## Rules
1. **15-bit color.** Every palette color is representable in SNES BGR555 (each channel a multiple of 8). `gfx/palette.ts` provides `snes()` to quantize, and a test asserts every palette entry is quantized.
2. **Ramps, not colors.** Each material is a ramp (`outline → dark → base → light → hot`), shaded with a consistent **light source from the top-left**. Re-skin a sprite by swapping its ramp (`rampPal()` in `src/art/grid.ts`).
3. **Outlines.** 1 px, the darkest step of the sprite's own ramp, never pure black.
4. **No anti-aliasing, no sub-pixel drawing.** Integer coordinates only. Rotation is pre-baked at 16 angles by the sprite cache.
5. **Hit flash.** Every damageable sprite gets an auto-generated all-white variant (`r.sprite(id, x, y, { flash: true })`), shown for 2 frames on a hit.
6. **Readability hierarchy** (most to least contrasting): *fill in for this game, e.g. threats > player > targets > pickups > background.* Backgrounds stay dark and desaturated (value ≤ 35%).
7. *Anything this game adds or breaks on purpose.*

## Palette

*The starting kit in `src/gfx/palette.ts` is a placeholder. List the real colors (pre-quantize) and what each is for.*

| Role | Hex (pre-quantize) |
|---|---|
| Background base (also `themeColor` in `game.config.json`, `index.html`, the manifest and `capacitor.config.ts`) | `#0d0221` |
| *…* | |

## Sprite list (ids are a contract)

*One row per sprite id. Prefix ids by family (`player_`, `enemy_`, `icon_`…) and add each new prefix to `SPRITE_PREFIXES` in `tests/ids.test.ts`, which checks that every id named in the source is defined.*

| Id | Size | Frames | Notes |
|---|---|---|---|
| `icon_life`, `icon_pause` | 7×7 | 1 | HUD (in the scaffold) |
| `ui_cursor` | 7×7 | 1 | menu arrow (in the scaffold) |
| *…* | | | |

## Sprite sizes
| Thing | Size (px) | Notes |
|---|---|---|
| *Player* | | *hitbox smaller than the sprite: say by how much* |
| *…* | | |

## Backgrounds
*Layers, parallax rates, what changes per level. Procedural and seeded from a presentation rng, never `world.rng`.*

## Motion and juice
*What shakes, flashes, pops and how hard. Shake is capped at 3 px (`SHAKE_MAX`); hitstop at 0.12 s. List each event → reaction pair the fx ticket implements.*

## Typography
An **8 px bitmap font** (`'ui'`) and a **small HUD font** (`'small'`), both glyph grids in code (`src/gfx/font.ts`): uppercase, digits, punctuation. Text gets a 1 px drop shadow by default. No web fonts render inside the canvas.

## UI
*Window style, the selection highlight, button states, HUD layout (what sits in the top row, the bottom row, and what overlays the playfield when there are no bands).* Tap targets are at least 44 CSS px.

## App icon
*What the icon shows.* It is composed in code from the game's sprites (`tools/pwa/icons.ts` → `renderScene()`), 64×64 art pixels, with a maskable variant inside the 80% safe zone.
