# TNN — Title
Status: todo | in-progress | done
Wave: N · Depends on: TNN, TNN · Blocks: TNN

## Goal
One or two sentences: what exists when this is done, and why it matters to the game.

## Owns
The paths this ticket creates and edits (`src/game/<feature>/**`, `src/content/<feature>.ts`, `tools/sections/<feature>.ts`…). Everything else is read-only, apart from any one-line registrations listed here.

## Read first
The sections of `docs/design.md` and `docs/art-direction.md` this ticket implements, and any existing code worth reading before starting.

## Requirements
1. Numbered and specific, with the numbers from the design doc (sizes in px, speeds in px/s, times in s).
2. Name the module export (`export const <feature>Module: GameModule`), its systems and their place in the order, its draw layers and their z.
3. Name every event it emits and listens to, and every sfx and sprite id it uses.
4. Where its tunables live in `src/content/`.

## Tests
The behaviors that must have Vitest coverage (pure logic beside the source; behavior through `createHeadlessGame()`), and what the gallery or sandbox must show for visual work.

## Acceptance criteria
- [ ] Observable outcomes, one per box, each checkable by a test, the gallery, or the running game
- [ ] …
- [ ] build, test, lint pass; committed

## Out of scope
What a reader might expect here that belongs to another ticket (name it).

## Contracts touched
Which of `src/sim/types.ts`, `src/sim/world.ts`, `src/engine/events.ts`, `src/gfx/renderer.ts`, `src/game/module.ts` this ticket reads or extends, as planned by the coordinator.

## Contract changes
*(Filled in by the implementer.)* Every change made to a contract file or outside **Owns**, or "None".

## Notes
*(Filled in by the implementer.)* The API later tickets will use (exports, layers, events), decisions made where the brief was open, what was not verified, and follow-ups.
