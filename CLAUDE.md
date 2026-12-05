# Spotter School

A ballistic calculator and spaced-repetition trainer for precision rifle shooters (range estimation through the player's own reticle, wind calls, their own dope), built on the game scaffold: mobile-first, developed in the browser, wrapped for iOS and Android with Capacitor. Built docs first, contracts before features, then self-contained tickets run in dependency waves by parallel subagents.

**Read before working:**
- `docs/design.md`: game design, numbers, content roster
- `docs/tech-stack.md`: stack, layout, **contracts**, rules of the road, dev flags and hooks
- `docs/art-direction.md`: pixel art rules, palette, sprite id list
- `tickets/README.md`: ticket index, dependency waves, rules for every ticket

Code marked `STUB` is a wave-0 stand-in that names the ticket that fills it. `../book-smart-blackjack` is a finished sibling built the same way (a lesson-based trainer on this scaffold): port from it freely, by copying, never by importing.

## Conventions
- TypeScript strict. Vite. Vitest. No game framework. Canvas 2D at 240×400 logical px.
- **All art is code.** Sprites are string-grid pixel maps compiled by `src/gfx/sprite.ts`. Don't add image or audio files. The view through the scope is the one thing drawn at full device resolution (`src/gfx/hires.ts`).
- **Angles are mils in the sim**, ranges are in the rifle's unit, +y is up through the scope (top of `src/sim/types.ts`).
- **The solver is the only source of ballistic truth.** Never write a drop or a drift as a literal outside `src/ballistics` and its tests; ask the solver.
- **All sim randomness goes through `world.rng`.** Never call `Math.random()` inside `src/sim`, `src/game` or `src/content` (lint enforces this).
- **No allocations in per-tick hot paths.** Use pools and scratch variables, and don't create closures, arrays or option objects per entity per frame.
- **Tunables live in `src/content/`.** Systems read numbers from content definitions.
- **Cross-module communication uses `world.events`.** Don't import another feature folder's internals. Import only from `engine/`, `sim/`, `gfx/`, `content/`, `platform/`, and a folder's `index.ts` exports.
- **Contracts** (`src/sim/types.ts`, `src/sim/world.ts`, `src/engine/events.ts`, `src/gfx/renderer.ts`, `src/game/module.ts`) change only additively. Note any change in your ticket's "Contract changes" section.
- **The dev hooks and the bot interface are contracts too** (`docs/tech-stack.md` → "Dev hooks"): e2e, store screenshots and ad capture depend on them.
- Pointer Events only for input, and mobile constraints always apply (see tech-stack.md, "Mobile-port requirements").
- The game's name, slug and bundle id come from `game.config.json`. Don't hardcode them elsewhere.
- Match the existing code style. Keep comments sparse and explain *why*, not what.

## Commands

```
npm run dev        # vite --host (reachable from phones on the LAN)
npm run build      # tsc --noEmit && vite build
npm run test       # vitest run
npm run lint       # eslint + prettier --check
npm run format     # prettier --write
npm run e2e        # playwright smoke
```

In a new worktree, run `npm ci` first.

## Definition of done (every ticket)
`npm run build`, `npm run test` and `npm run lint` pass. New logic has Vitest coverage where it is pure. Visual work appears in `tools/gallery.html` (a file in `tools/sections/`) or its own tools page. The ticket's acceptance boxes are ticked, its `Status:` is `done`, and the work is committed. Say plainly what was not verified.
