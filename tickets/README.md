# Tickets

Each ticket is a self-contained brief for one subagent. Tickets inside a wave run **in parallel**, each in its own git worktree; the coordinator merges a wave before starting the next. Write tickets from `TEMPLATE.md`.

## Waves

> Fill this in once `docs/design.md` is written. The shape below is the one that has worked: foundations with no gameplay dependencies first, then features that only need the foundations, then the things that need features, then integration. Rename, split and merge to fit the game.

```
Wave 0  T00 scaffold + contracts                    (done: this repo as stamped, plus the game's
                                                     contract types and events, by the coordinator)

Wave 1  input tuning    art kit + palette    sound effects    music
        save data       backgrounds          (anything with no gameplay dependency)

Wave 2  player    the core mechanic(s)    enemies / obstacles    pickups
        fx / juice    HUD

Wave 3  director + levels    menus + flow    bosses / set pieces

Wave 4  integration + bots + balance, then    PWA + deploy check  ∥  e2e + perf
```

**Wave 0 is the coordinator's**, not a ticket for a subagent: write the docs, then replace the placeholder's types in `src/sim/types.ts`, `src/sim/world.ts` and `src/engine/events.ts` with the real game's contracts, give every planned feature folder a stub `GameModule` already listed in `src/game/modules.ts`, and delete the placeholder game (search for `PLACEHOLDER`). After that, a ticket replaces its own stub and never edits the module list, so parallel tickets don't conflict.

| ID | Title | Depends on | Status |
|---|---|---|---|
| T00 | Scaffold, contracts, module stubs | — | todo |
| | | | |

## Rules for every ticket

1. Read `CLAUDE.md`, `docs/design.md`, `docs/tech-stack.md` (especially Contracts and Rules of the road), `docs/art-direction.md` if you draw anything, and your ticket.
2. Stay inside your ticket's **Owns** paths. Everything else is read-only. If you truly need a change elsewhere, make the smallest additive change and list it under "Contract changes" in your ticket file.
3. Code against the contracts as written. If a contract is wrong, say so in your ticket's notes rather than working around it silently.
4. Done means: `npm run build`, `npm run test` and `npm run lint` all pass; the acceptance boxes are ticked (and an unticked box says honestly what was not verified); the ticket's `Status:` says `done`; your work is **committed** on your branch (one or a few commits, message starting with the ticket id); and your final message lists what you built, any contract changes, and follow-ups for later tickets.
5. Don't push, don't touch other branches, don't install new dependencies.

## Running a ticket with a subagent

Suggested prompt:

> You are implementing ticket `tickets/TNN-*.md` in this repository. Read `CLAUDE.md`, the docs it lists, and the ticket. Stay inside the ticket's **Owns** paths. Code against the contracts in `docs/tech-stack.md`. When done, run build/test/lint, tick the acceptance checklist in the ticket, set `Status: done`, commit, and summarize any contract changes or follow-ups.

Use worktree isolation for parallel waves (the repo needs an initial commit). Merge each worktree after it finishes. With module stubs in place, expected conflicts are limited to append-only lists (`SPRITE_PREFIXES`, `EVENT_TYPES`, content and art indexes): resolve them by keeping both sides. After each wave, the coordinator runs the full suite and `npm run e2e` on the merged result and writes a short `WAVEn-NOTES.md` for the next wave if contracts moved.
