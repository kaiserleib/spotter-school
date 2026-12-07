# Tickets

Each ticket is a self-contained brief for one subagent. Tickets inside a wave run **in parallel**, each in its own git worktree; the coordinator merges a wave before starting the next. Write tickets from `TEMPLATE.md`.

## Waves

```
Wave 0  T00 contracts + stubs                                   (done, by the coordinator)

Wave 1  T01 solver     T02 optics     T03 srs        T04 save       T05 art kit   T06 mirage art
        T07 sfx        T08 music      T09 menu theme T10 pad widget T11 dope card

Wave 2  T12 shot       T13 drill      T14 scope view T15 pad        T16 mirage
        T17 card strip T18 hud        T19 juice

Wave 3  T20 director   T21 menus + flow   T22 rifle + onboarding   T23 card + stats screens

Wave 4  T24 integration, bots, balance

Wave 5  T25 pwa, icon, readme, deploy check   ∥   T26 e2e + perf

After   T27 turrets, T28 target size, T29 both inputs + elevation below zero   (features added to the shipped app)
        T30 the Hunt  ∥  T31 the animals
        T30 the Hunt  ∥  T31 the animals
```

**Wave 0 was the coordinator's:** the docs, the contracts (`src/sim/types.ts`, `src/sim/world.ts`, `src/engine/events.ts`, the shapes of `src/ballistics` and `src/optics`), the hi-res layer (`src/gfx/hires.ts`), the content tables everything is built from (`src/content/`: the 84 items, the course, plates, reticle patterns, loads, tolerances, timings, XP), the palette, and a stub in every feature folder, already listed in `src/game/modules.ts`. A ticket replaces its own stub and never edits the module list, so parallel tickets don't conflict.

| ID | Title | Depends on | Status |
|---|---|---|---|
| T00 | Scaffold, contracts, module stubs | — | done |
| T01 | The solver | T00 | done |
| T02 | Reticles and plate geometry | T00 | done |
| T03 | The scheduler | T00 | done |
| T04 | Save data: profiles, memory, progress, streak | T00 | done |
| T05 | Art kit: plates, patches, range, keys, marks, icons | T00 | done |
| T06 | Mirage: his sprites and everything he says | T00 | done |
| T07 | Sound effects | T00 | done |
| T08 | Music: the menu song and the wind | T00 | done |
| T09 | Menu theme: panels, buttons, logo, the dawn range | T00 | done |
| T10 | The number pad widget | T00 | done |
| T11 | The dope card: table, strip and the printed page | T00 | done |
| T12 | The shot: asking, flying, grading | T01, T02 | done |
| T13 | The question maker | T01, T02, T03 | done |
| T14 | The view through the scope | T02, T05 | done |
| T15 | The pad in a string | T10 | done |
| T16 | Mirage at the line | T06 | done |
| T17 | The card strip in a string | T11 | done |
| T18 | HUD: progress, misses, the stage clock, pause | T05 | done |
| T19 | Juice: marks, the cease-fire, patch drop | T05, T07 | done |
| T20 | The director: strings | T03, T12, T13, T16 | done |
| T21 | Menus and flow: title, course, results, pause | T03, T04, T09, T16 | done |
| T22 | Rifle and scope setup, and onboarding | T01, T02, T04, T09, T10 | done |
| T23 | The Dope Card and Stats screens | T01, T04, T09, T11 | done |
| T24 | Integration, bots and balance | all before | done |
| T25 | PWA, icon, README and deploy check | T24 | done |
| T26 | End-to-end tests and performance | T24 | done |
| T27 | Turrets: dial elevation and windage instead of typing | T26 | done |
| T28 | Target size: the player sets how big the gauge bars are | T27 | done |
| T29 | Pad and turret together; elevation below zero | T28 | done |
| T30 | The Hunt: range an animal, hold over, send it | T29 | todo |
| T31 | The animals: four broadside outlines | T29 | todo |

## Rules for every ticket

1. Read `CLAUDE.md`, `docs/design.md`, `docs/tech-stack.md` (especially Contracts and Rules of the road), `docs/art-direction.md` if you draw anything, and your ticket. If there is a `tickets/WAVE<N>-NOTES.md` for your wave, read it: it says how the earlier waves' APIs actually landed.
2. Stay inside your ticket's **Owns** paths. Everything else is read-only. If you truly need a change elsewhere, make the smallest additive change and list it under "Contract changes" in your ticket file.
3. Code against the contracts as written. If a contract is wrong, say so in your ticket's notes rather than working around it silently.
4. **The solver is the only source of ballistic truth** (`src/ballistics`). Never write a come-up or a drift as a literal in code or in a test's expectations, except in the solver's own reference tests. Ask the solver.
5. **Angles are mils in the sim; +y is up through the scope.** Convert only where something is typed or shown (`src/optics`).
6. A stub (`STUB` in a comment) names the ticket that fills it. Code against its exported signatures, not its behavior. `src/ballistics` is a stub until T01 merges: its numbers are plausible and wrong.
7. `../book-smart-blackjack` is a finished sibling on the same scaffold. Where a ticket says "port from", copy the code and adapt it; never import from it.
8. Done means: `npm run build`, `npm run test` and `npm run lint` all pass; the acceptance boxes are ticked (and an unticked box says honestly what was not verified); the ticket's `Status:` says `done`; your work is **committed** on your branch (one or a few commits, message starting with the ticket id); and your final message lists what you built, any contract changes, and follow-ups for later tickets.
9. Run `npm run format` before committing: lint checks formatting.
10. Don't push, don't touch other branches, don't install new dependencies.
11. If `node` or `npm` is not found, run `export PATH=/Users/kaiser/actions-runner/externals/node24/bin:$PATH` first.
12. Looking at your work in a browser: `npm run dev -- --port <your port>` and open `http://localhost:<port>/tools/gallery.html?mute` (or `/?mute&…` for the app). Use your own port and your own browser tab, and stop the server when you are done. If no browser tool is available to you, say so in Notes and tick no "looked at it" box.

## Running a ticket with a subagent

See `~/git/game-factory/pipeline/4-build.md`. Each agent makes its own worktree: `git worktree add .claude/worktrees/TNN -b TNN main`, then links `node_modules` from the main checkout. Ticket TNN uses dev-server port 51NN and `E2E_PORT` 51NN+50.

After each wave, the coordinator merges, runs the full suite and `npm run e2e` on the result, updates the table above, and writes `WAVE<N>-NOTES.md` for the next wave.
