# Spotter School

A mobile-first arcade game: pixel art drawn in code, music and sound synthesised at run time, one thumb to play. This repository starts as a scaffold with a tiny placeholder game (catch the stars, dodge the rocks); `docs/design.md` says what it becomes.

## Run it

Needs Node 22.12 or newer.

```
npm ci
npm run dev        # http://localhost:5173, also reachable from a phone on the same network
```

Other commands:

```
npm run build      # type-check and build to dist/
npm run test       # unit and headless simulation tests (Vitest)
npm run lint       # eslint + prettier --check
npm run e2e        # Playwright smoke test
```

Dev pages: `/tools/gallery.html` (palettes, fonts, sprites, fx, menus) and `/tools/audio.html` (sound effects and songs).

## Controls

| | Move | Pause |
|---|---|---|
| Touch | Drag anywhere: a stick appears under your thumb | Pause button |
| Mouse | The player follows the pointer | Esc / P |
| Keys | Arrows or WASD | Esc / P |

## Project layout

See `docs/design.md` (the game), `docs/tech-stack.md` (architecture, contracts, dev URL flags and hooks), `docs/art-direction.md` and `docs/mobile.md` (PWA, Capacitor, store release). The tickets that build it are in `tickets/`. The game's name and ids live in `game.config.json`.

Pushing to `main` deploys the web build to GitHub Pages.
