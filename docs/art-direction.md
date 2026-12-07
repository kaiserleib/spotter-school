# Art Direction — Spotter School

A desert rifle range just after dawn: sand, sage, rust-coloured rock, a pale sky, white-painted steel. Patient and dry, never tactical-black or military. Menus, the pad, Mirage and the landscape are chunky pixel art at 240×400 logical px, drawn in code as string-grid pixel maps compiled by `src/gfx/sprite.ts`. **No image files.** The one exception to the pixel look is deliberate: **inside the scope, the reticle and the plate are drawn at the device's full resolution**, because the player measures with them.

## Rules
1. **15-bit color.** Every palette color is representable in SNES BGR555 (each channel a multiple of 8). `gfx/palette.ts` provides `snes()`, and a test asserts every palette entry is quantized.
2. **Ramps, not colors.** Each material is a ramp (`outline → dark → base → light → hot`), lit from the **top-left**.
3. **Outlines.** 1 px, the darkest step of the sprite's own ramp, never pure black.
4. **No anti-aliasing and no sub-pixel drawing in pixel art.** Integer coordinates only.
5. **The scope is the exception.** Everything inside the scope's circle is drawn on the hi-res layer (`src/gfx/hires.ts`) with flat colours from the same palette, crisp vector edges and no gradients or textures: it should look like the pixel art's world seen through good glass, not like a photograph. Line widths are in mils and never thinner than 1 device px.
6. **Readability hierarchy** (most to least contrasting): the reticle and the plate > the entry line and pad keys > hit and miss marks > Mirage and his bubble > the card strip > landscape. Menu backgrounds stay dark (value ≤ 35%).
7. **Orange means miss.** The hi-vis `ALERT` ramp is used only for misses (the mark, miss pips, the miss line). Hits are `OKAY` green and the steel's own flash.

## Palette

In `src/gfx/palette.ts` (wave 0 added these beside the scaffold's kit; the menu theme ticket re-points the scaffold's `UI` ramp at them).

| Ramp | outline → dark → base → light → hot | Used for |
|---|---|---|
| `SAND` | `#3c2810` `#906838` `#d0a868` `#e8cc98` `#f8ecc8` | desert floor, berms, dust |
| `SAGE` | `#182818` `#385030` `#688058` `#98b080` `#c8dca8` | brush, far hills |
| `RUST` | `#381008` `#782810` `#b84820` `#e07840` `#f8b888` | rock, target stands, buttons |
| `SKY` | `#102840` `#305878` `#68a0c0` `#a0cce0` `#d8f0f8` | dawn sky |
| `PLATE` | `#303840` `#788088` `#c0c8d0` `#e8eef0` `#f8f8f8` | painted steel |
| `GOLD` | `#402800` `#906000` `#d8a020` `#f8d058` `#fff4b8` | trim, mastered rows, patches |
| `ALERT` | `#582000` `#b84800` `#ff7010` `#ffa860` `#ffe0c0` | misses only |
| `OKAY` | `#084018` `#108830` `#30d058` `#88f098` `#d8ffd8` | hits |
| `PAPER` | `#403828` `#a09070` `#e8dcc0` `#f8f0d8` `#fffff0` | the card, keys, text |
| `SHELL` | `#202810` `#405020` `#708838` `#a0b860` `#d0e098` | Mirage |
| `DUSK` | `#180c10` `#30181c` `#583028` `#885040` `#c08868` | panels, menu backgrounds |

Single colours: `INK` `#181410` (text on paper, reticle lines), `SHADE` `#201408` (shadows on sand). Background base and `themeColor`: `#201018`.

Strength tints for the card, 0 to 5: `PAPER.base`, `#e0b8a0`, `#e0b878`, `#e0c050`, `#f0d058`, `GOLD.light` (`STRENGTH_TINTS`).

## Sprite list (ids are a contract)

Prefixes are registered in `tests/ids.test.ts`: `mirage`, `plate`, `patch`, `range`, `key`, `mark`, `icon`, `ui`, `fx`.

| Id | Size | Frames | Notes |
|---|---|---|---|
| `mirage_idle` | 36×36 | 3 | rest, blink, a slow glance up from the spotting scope |
| `mirage_talk` | 36×36 | 2 | mouth shut, mouth open |
| `mirage_wince` | 36×36 | 2 | a miss: head pulls a little into the shell, then back |
| `mirage_nod` | 36×36 | 2 | a hit |
| `mirage_point` | 36×36 | 1 | one foreleg out, for the cease-fire |
| `mirage_big` | 72×72 | 2 | the title and onboarding: the whole tortoise at his scope, blink |
| `plate_ipsc`, `plate_ipsc66`, `plate_round12`, `plate_square10`, `plate_round8`, `plate_diamond6` | 16×16 | 1 | small icons of each plate for the card strip, the course and results; drawn to relative scale |
| `plate_bar_h`, `plate_bar_v` | 16×16 | 1 | the gauge bars' icons |
| `patch_u1` … `patch_u10` | 18×18 | 2 | unit patches: frame 0 earned (each its own shape and colours), frame 1 grey outline (not earned) |
| `patch_u11` | 18×18 | 2 | the Hunt's patch, a hoof track; frames as the others |
| `range_flag` | 9×14 | 4 | a wind flag: limp, quarter, half, full out. Drawn flipped for wind from the left |
| `range_hills_far`, `range_hills_near` | 240×40 | 1 | menu background layers |
| `range_berm` | 240×24 | 1 | menu foreground |
| `range_cactus`, `range_rock`, `range_stand` | 16×24, 16×12, 12×20 | 1 | menu set dressing |
| `key_back`, `key_enter`, `key_send`, `key_card`, `key_zoom` | 11×9 | 1 | glyphs for the pad's named keys |
| `mark_hit`, `mark_miss` | 64×20 | 1 | "IMPACT" in green and "MISS" in orange, block letters with a 1 px outline |
| `mark_cease` | 84×26 | 1 | "CEASE FIRE" |
| `icon_tick`, `icon_cross` | 9×9 | 1 | right / wrong |
| `icon_strike` | 9×9 | 2 | frame 0 empty pip, frame 1 filled orange |
| `icon_flame` | 9×11 | 2 | streak flame |
| `icon_lock` | 7×9 | 1 | locked string |
| `icon_card` | 12×10 | 1 | the dope card, small |
| `icon_snow` | 9×9 | 1 | cold bore |
| `icon_pause` | 7×7 | 1 | in the scaffold |
| `ui_cursor` | 7×7 | 1 | in the scaffold |

## Inside the scope (hi-res, not sprites)

Drawn by `src/game/scopeview` in playfield coordinates on the hi-res layer, back to front:

1. **Sky**: three flat bands of `SKY` (light at the horizon).
2. **Far hills**: two flat silhouettes in `SAGE.dark` and `SAGE.base`, their profile from a seeded noise so each question's backdrop differs a little. They sit behind the plate and pan with the aim at the image's scale.
3. **Ground**: `SAND.base` below the horizon with a few `SAND.dark` streaks; a `SAND.dark` berm behind the plate.
4. **The plate**: `PLATE.light` with a 1-device-px `PLATE.outline` edge and a `PLATE.base` shade strip on its right and bottom, on a `RUST.dark` stand (a post one tenth of the plate's width). It swings on a hit: rotates up to 6° about its top and settles over 0.8 s.
5. **A wind flag** beside the stand, 1.2 mils to the side: a pole and a triangular flag in `RUST.base`, hanging at an angle that follows the called wind's speed and pointing downwind. Limp when no wind is called.
6. **Mirage shimmer**: thin horizontal bands of the image displaced sideways by up to 0.02 mil, drifting with the wind. Subtle; off at low power.
7. **The trace and the impact**: the bullet's trace is a faint `PAPER.hot` arc rising and dropping into the impact point over the flight; a hit leaves a grey splash dot and a short white flash on the plate; a miss throws a `SAND.light` dust puff that hangs for 0.6 s.
8. **The reticle**: `INK`, drawn last and never panned (it is the centre of the scope). Then a soft dark vignette ring just inside the edge.

Around the hole, in pixel art on the buffer: a 3 px bezel of `DUSK.outline`, `DUSK.base`, `DUSK.outline`, and a small readout over the circle's lower edge: the power (`LOW` / `HIGH`) at the left and the turret's elevation at the right.

## Backgrounds
- **Strings**: outside the scope the playfield is `DUSK.dark` with a faint `DUSK.base` weave (1 px dots every 4 px, offset by row), like a shooting mat.
- **Menus**: the dawn range in pixel art: `SKY` bands, `range_hills_far`, `range_hills_near`, `range_berm`, a few cacti and a target stand, with a slow drift of dust motes (seeded from a presentation rng, never `world.rng`). Darkened 40% under menu panels.

## Motion and juice
Shake is capped at 3 px (`SHAKE_MAX`); hitstop at 0.12 s.

| Event | Reaction |
|---|---|
| `shotFired` | the scope kicks: the view jumps up 0.3 mil and settles in 0.25 s; shake 2 px / 0.15 s; medium haptic |
| `shotLanded`, hit | the plate swings and flashes white for 2 frames; `mark_hit` pops in under the scope's centre for 0.6 s; 6 `PLATE.hot` sparks on the pixel layer at the scope's centre; light haptic |
| `shotLanded`, miss | the dust puff; `mark_miss` scales in from 2× to 1× over 0.12 s and holds; a line from the plate's centre to the impact point with the miss distance in the scope's unit ("L 0.4"); heavy haptic |
| a no-shot question, right | `icon_tick` beside the entry line for 0.5 s; for `read` and `mill` a bracket is drawn on the plate along the measured dimension with the true reading |
| a no-shot question, wrong | `icon_cross`, the same bracket in `ALERT`, shake 2 px / 0.2 s |
| XP | a `+N` popup rises from the entry line |
| `lifeLost` | the pip fills with a white flash |
| `ceaseFire` | everything but Mirage's row dims to 25% over 0.6 s; `mark_cease` lands over the scope |
| a string finished | 12 `GOLD` sparks from the progress bar |
| an item mastered | a toast (`DUSK` bar, `GOLD` trim) over the top of the scope |
| a patch awarded | the patch drops into the middle of the screen and stamps, 0.4 s |

## Typography
An **8 px bitmap font** (`'ui'`) and a **small HUD font** (`'small'`), both glyph grids in code (`src/gfx/font.ts`): uppercase, digits, punctuation. Text gets a 1 px drop shadow by default; text on paper (keys, the card) is `INK` with no shadow. Do not change the font. Reticle numbers inside the scope are the one place a canvas font is used: the system sans-serif at 0.28 mil high, `INK`.

## UI
Menu windows are `DUSK.dark` panels with a 1 px `GOLD.dark` border and a 1 px `DUSK.outline` outer edge. The focused item has a `GOLD.light` border and a `ui_cursor`. Buttons are `RUST.dark` with `PAPER.light` text; pressed, they darken one step. Locked items are 50% dimmed with `icon_lock`. The logo is "SPOTTER" in big banded gold letters over "SCHOOL" in paper, with a small crosshair between.

**Pad keys** are `PAPER.base` with `INK` glyphs, a 2 px `PAPER.dark` bottom edge, and move down 1 px when pressed. ENTER / SEND is `RUST.base` with `PAPER.hot` text. A key that does nothing in the current step is dimmed to 40%.

**A turret** (`src/ui/turret.ts`, drawn with rects, not sprites, because it turns) stands in the pad's place when an angle is dialed: a drum seen side-on in a `DUSK` housing, 178×91. Top to bottom: a knurled cap in `PLATE` (a groove over half of every click, so the knurling turns with the drum); the scale band in `PAPER` with `INK` ticks (6 px a click, 10 at the halves, 14 at the whole numbers) and 8 px numbers over the whole-number marks; a fixed `DUSK.base` skirt that names the turret and its click in the small font. The drum is shaded as a cylinder lit from the top-left in three flat steps (a lit strip left of centre, the face, a dark strip at each edge), and the scale is projected round it: 4 px to the click at the index, closing up toward the edges, where only the longer marks are kept. The fixed index is `RUST`: a triangle above and below the band at the drum's middle and a 1 px hairline between them, clear of the numbers. Windage numbers carry their side (`L2`, `R1`) and its zero is a 3 px `RUST.base` mark with a `RUST.dark` `0`. Past its travel the scale is blank paper. Dimmed to 40% with its keys when there is nothing to dial. The nudge keys and ZERO are ordinary pad keys with words on them.

**The entry line** is a `DUSK.outline` strip with the label in `PAPER.dark` and the typed value in `PAPER.hot`, with a blinking 1 px caret (no caret while a turret is dialing it).

**The card strip** is `PAPER.base` with `INK` small-font text and a 1 px `PAPER.dark` rule between its two rows; the column for the range the question is about is ringed in `RUST.base`.

While the card strip covers Mirage's bubble, the question is one centred line in a `DUSK.dark` strip with `GOLD.dark` rules above and below: in the top band when there is one, otherwise over the scope's top cap.

HUD, top row: a progress bar (`GOLD.base` fill on `DUSK.outline`, 1 px `GOLD.dark` frame), three `icon_strike` pips in a Qualification, the stage clock in the Match, `icon_pause` at the right.

## App icon
A white IPSC plate seen through a mil-tree reticle on a dawn sky, with Mirage's hat and eyes peering over the bottom edge. Composed in code from the game's sprites (`tools/pwa/icons.ts` → `renderScene()`), 64×64 art pixels, with a maskable variant inside the 80% safe zone.
