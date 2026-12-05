# T06 — Mirage: his sprites and everything he says
Status: todo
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
- [ ] Gallery shows Mirage in every pose; he reads as a tortoise in a hat at 1× (say in Notes what you saw)
- [ ] build, test, lint pass; committed

## Out of scope
Showing him or his bubble (T16). Building a correction from a grade (T16).

## Contracts touched
None.

## Ports
Dev server `5106` (`npm run dev -- --port 5106`), always with `?mute` on the URL. E2E: `E2E_PORT=5156 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
