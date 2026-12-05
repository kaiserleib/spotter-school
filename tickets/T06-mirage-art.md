# T06 — Mirage: his sprites and everything he says
Status: done
Wave: 1 · Depends on: T00 · Blocks: T16, T21, T22

## Goal
Mirage the tortoise as pixel art, and every line he speaks, including the templates his corrections are built from.

## Owns
`src/art/mirage.sprites.ts` (and its import line in `src/art/index.ts`), `src/content/mirage.ts`, `src/content/mirage.test.ts`

Everything else is read-only. This ticket's file (`tickets/T06-mirage-art.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Mirage". `docs/art-direction.md` → rules, palette (`SHELL`, `SAND`, `PAPER`), the `mirage_*` rows. `src/content/mirage.ts` (the stub: keep `MIRAGE_LINES`' shape). `../book-smart-blackjack``/src/art/vig.sprites.ts` and `/src/content/vig.ts` (+ test) for how a mascot and his lines were done.

## Requirements
1. Sprites `mirage_idle`, `mirage_talk`, `mirage_wince`, `mirage_nod`, `mirage_point` (36×36) and `mirage_big` (72×72) with the listed frames. A desert tortoise in a faded boonie hat, lying behind a small spotting scope on a tripod, seen three-quarter from the front-left. Heavy-lidded, unimpressed. Original: not any existing character.
2. `MIRAGE_LINES`: at least 6 lines for `open`, 8 `praise`, 4 `peek`, 3 `strike`, 4 `cease`, 6 `pass`, 6 `guilt`, 4 `coldHit`, 4 `coldMiss`, 4 `stage`; `correct` keeps a few generic fallbacks. Voice: slow, dry, short sentences, never cruel, never cheerful. Uppercase, only characters the `'ui'` font has (check `src/gfx/font.ts`), each line at most 60 characters and breakable into two lines of 30. `{n}` where a number goes.
3. `CORRECTIONS`: templates keyed by `MissCause` (`range`, `elev`, `wind`, `windSide`, `reading`, `clockValue`, `clockHold`, `time`), at least 3 each, with placeholders the mascot module fills: `{said}`, `{was}` (what was said and what was right, already formatted with units), `{off}` (the miss distance, e.g. `0.3`), `{dir}` (`LOW`, `HIGH`, `LEFT`, `RIGHT`), `{from}` (the wind's clock hour), `{range}`. Examples: `{dir}, {off}. YOU SAID {said}. IT WAS {was}.` · `WIND WAS FROM {from}. YOU HELD THE WRONG SIDE.` Every template must make sense with every placeholder it uses filled.
4. `STRING_INTROS`: one opening line per unit (1..10) and one for Cold Bore, naming what the string is ("YOUR DOPE, 100 TO 600.").

## Tests
`src/content/mirage.test.ts`: counts per mood; length and character-set limits for every line and every template with its placeholders filled by worst-case values (`1000 YD`, `28.75 MOA`); every template only uses known placeholders; every `MissCause` and every unit has an entry.

## Acceptance criteria
- [x] Gallery shows Mirage in every pose; he reads as a tortoise in a hat at 1× (say in Notes what you saw)
- [x] build, test, lint pass; committed

## Out of scope
Showing him or his bubble (T16). Building a correction from a grade (T16).

## Contracts touched
None.

## Ports
Dev server `5106` (`npm run dev -- --port 5106`), always with `?mute` on the URL. E2E: `E2E_PORT=5156 npm run e2e`.

## Contract changes
None. No contract file and nothing outside **Owns** was edited (`src/art/index.ts` gained only the import line). `src/content/mirage.ts` grew additively: `MIRAGE_LINES` keeps its shape.

## Notes

**Sprites** (`src/art/mirage.sprites.ts`). All six ids, at the sizes and frame counts in the art direction, anchored `'bottom'` (he lies on a ground line; draw him with y at the ground).

- He is painted from shapes (ellipses and capsules with a 1 px outline per part) rather than typed as grids, so one scene function makes every pose: only the head (with hat and eye), the mouth and the near foreleg move. The shell, tripod and feet are pixel-identical across the 36 px poses (a test holds this), so swapping poses never jumps.
- Frames: `mirage_idle` 0 rest, 1 blink, 2 head up with the eye turned to the viewer. `mirage_talk` 0 shut, 1 jaw dropped. `mirage_wince` 0 head pulled 3 px back toward the shell with the eye squeezed, 1 most of the way back, eye shut. `mirage_nod` 0 head up 1 px, 1 head down 1 px with the eye shut. `mirage_point` near foreleg out along the ground toward the range, looking at the viewer. `mirage_big` 0 rest, 1 blink.
- `mirage_big` is the same scene painted at two pixels a unit, so the shell's curve and scute seams are finer than a doubled sprite; the eye and mouth are still 2×2 blocks.
- Ramps: `SHELL` for shell and skin, `SAND` for the hat and the plastron, `PLATE` for the scope and tripod, `INK` and `PAPER.hot` for the eye.

**What I saw** (the gallery's Sprites section at `:5106/tools/gallery.html?mute`, captured with headless Chromium through Playwright, composed at 1×, 2× and 6× on `DUSK.dark`; no interactive browser tool was used). At 1× he reads as a green domed tortoise in a tan brimmed hat with his face at a small grey scope on a dark tripod. The blink, the wince and the pointing leg are clear at 1×; the open mouth and the nod are small (2 px) and read mainly in motion. Not seen in his real setting: beside a bubble on the string screen (T16) or on the title (T21).

**Where the art falls short of the brief.** He is drawn in near side view facing left, not a true three-quarter from the front-left: only the far foreleg behind the near one hints at depth. "Lying" is a tortoise's ordinary posture, belly on the ground. The hat reads as a brimmed sun hat; whether it says "boonie" is a matter of taste. If the user wants more character, the shapes in `paintMirage` are the place to change it.

**Lines** (`src/content/mirage.ts`). 59 lines in `MIRAGE_LINES`, 29 correction templates plus 3 for flown range misses, 11 intros.

- `MIRAGE_LINE_WIDTH = 30`, `MIRAGE_MAX_ROWS = 2`, `fillLine(text, vars)` and `wrapLine(text, width?)` (ported from the sibling's `vig.ts`) are exported for T16.
- `STRING_INTROS[unit]`, with index 0 for Cold Bore (the same as `LessonSpec.unit`). Every intro is one row (30 characters at most).
- `OPEN_LINES` groups the `open` lines by `LessonKind`; `MIRAGE_LINES.open` is their concatenation. Every open line is also one row, so an opening can be `STRING_INTROS[unit] + ' ' + pick(OPEN_LINES[kind])` and always fits the bubble (tested). Picking from `MIRAGE_LINES.open` blindly would say "CARD'S OPEN" in a Qualification: pick by kind.
- `CORRECTIONS[cause]`: 3 or 4 templates each. `CORRECTION_VARS[cause]` lists the placeholders that cause's templates may use, so T16 must be able to fill all of them for any miss of that cause: `range` said, was · `elev` said, was, off, dir, range · `wind` said, was, off, dir, from, range · `windSide` said, was, off, dir, from · `reading` said, was · `clockValue` and `clockHold` said, was, from · `time` none.
- `RANGE_FLOWN_CORRECTIONS`: a range miss on a `whole` shot has an impact too, so these add `{dir}` and `{off}` (the design's "LOW, 0.3. YOU SAID 520. IT WAS 585."). `CORRECTIONS.range` itself never uses them, because a `mill` question flies no shot. T16 picks from this list when `grade.flown`.
- What the fills are assumed to be (written on `CORRECTION_VARS`): `{said}` and `{was}` carry their unit ("585 YD", "1.4 MIL"); for `clockValue` they are the value's name (NONE, HALF, MOST, FULL) and for `clockHold` the side (LEFT, RIGHT); `{off}` is bare; `{range}` carries its unit. Lengths are tested with `1000 YD` and `28.75 MOA` for said and was, `28.75` for off, `RIGHT`, `12`, `1000 YD` and `999` for `{n}`.
- `{n}` appears in every `strike`, `guilt` and `stage` line and in no other mood (tested).

**Judgment calls and follow-ups.**

- Guilt lines say "{n} DAYS": they are written for 2 or more. T21 should not use them after a single missed day (or should show nothing).
- `stage` lines all open a stage ("STAGE {n}. SHOOTER READY."). The design's example for the end of a stage, "STAGE 2. SIX OF EIGHT.", needs two more numbers than `{n}`; reading the score between stages is left to T20 or T16 to build in code, or to a later additive template.
- The design's wind example "YOUR 10 MPH AT 700 IS 1.4." names the wind's speed, which is not one of the ticket's placeholders, so no template uses it.
- The `windSide` template "WRONG SIDE. WIND FROM {from} PUSHED IT {dir}." assumes `{dir}` is where the shot landed, which for a wrong-side hold is downwind.
- Strike lines take a digit ("THAT IS 2."), not the design's spelled-out "TWO".

**Checks.** `npm run build`, `npm run test` (307 tests), `npm run lint` and `E2E_PORT=5156 npm run e2e` (6 tests) pass. The e2e run has to be started with the dev server stopped: with it running, Vite refused to start a second server from this worktree.
