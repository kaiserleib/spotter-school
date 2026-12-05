# Tech Stack & Architecture — Spotter School

Unlike `design.md` and `art-direction.md`, this document describes what **already exists** in the scaffold. Keep it true: when a contract changes, change it here in the same commit.

## Decision summary

| Concern | Choice |
|---|---|
| Language | **TypeScript** (strict, `noUncheckedIndexedAccess`) |
| Build / dev server | **Vite**, Node ≥ 22.12 |
| Rendering | **Canvas 2D** at a fixed low logical resolution, nearest-neighbor upscaled. No game framework. All drawing goes through the `Renderer` interface, so it can be swapped for WebGL if profiling ever calls for it. |
| Art | **Procedural pixel art in code**: string-grid sprites → cached offscreen canvases. No image files. |
| Audio | **Web Audio**: sfxr-style layered presets and a 4-channel step sequencer (two pulses, triangle, noise drums). No audio files. |
| Simulation | Fixed 60 Hz timestep, seeded PRNG (mulberry32), pooled entities. Deterministic, and it runs headless in Vitest. |
| Tests | **Vitest** (unit and headless simulation), **Playwright** (browser smoke test) |
| Web | **PWA** on GitHub Pages: generated icons, hand-written service worker |
| Mobile | **Capacitor 8** wrapping the same `dist/` (see `docs/mobile.md`) |

**Why no framework:** the art pipeline is procedural, so an asset pipeline is dead weight; the sim must be deterministic and headless so subagents can verify their work with bot tests; and small plain modules behind written contracts are what parallel agents work best on.

## Commands

```
npm run dev        # vite --host (reachable from phones on the LAN)
npm run build      # tsc --noEmit && vite build
npm run test       # vitest run
npm run lint       # eslint + prettier --check
npm run format     # prettier --write
npm run e2e        # playwright smoke (starts its own dev server; E2E_PORT overrides the port)
```

In a fresh git worktree there is no `node_modules`: run `npm ci` there (or symlink the main checkout's). `npm ci`, not `npm install`: older npm versions fail to resolve this dependency set from scratch but install from the lockfile fine.

## Mobile-port requirements (built in from day one)

- **Input:** Pointer Events only (no separate mouse and touch paths). `touch-action: none` on the canvas. No hover-dependent UI. Tap targets ≥ 44 CSS px.
- **Viewport:** `viewport-fit=cover`, honor `env(safe-area-inset-*)`, no pinch-zoom, double-tap zoom or pull-to-refresh. Portrait.
- **Lifecycle:** auto-pause on `visibilitychange` / `pagehide` (and Capacitor `App.pause`). Never simulate a catch-up burst after resume.
- **Audio:** create or resume the `AudioContext` inside the first user gesture. Respect the mute and volume settings.
- **Frame rate:** fixed 60 Hz sim, decoupled from display refresh (60/90/120 Hz). Render with interpolation alpha. Catch-up capped at 5 steps.
- **Performance:** no allocations in per-tick hot paths (pools, scratch objects, no closures or arrays per entity per frame). Target: 60 fps on a 2021 mid-range Android phone.
- **Persistence:** only through `platform.storage` (localStorage on the web, Preferences in the native shell).
- **Platform services** (`src/platform/`): storage, haptics, lifecycle, orientation and the store sit behind small interfaces with web and Capacitor implementations.

## Display & resolution

- **Playfield:** fixed **240 × 400 logical px** (`WORLD_W`, `WORLD_H`). All gameplay happens in this space, so every device sees the same field.
- **HUD bands:** the logical buffer is 240 wide and **400..520** tall (`engine/display.ts`). Extra height on tall phones becomes bands above and below the playfield; with no room, the HUD overlays the playfield's top and bottom edges (`game/hud/layout.ts` decides).
- **Scaling:** the frame is drawn to an offscreen canvas at logical resolution, then blitted with smoothing off: an integer scale if it fills ≥ 85% of the width, otherwise fractional nearest-neighbor, letterboxed.
- **Coordinates:** origin at the playfield's top-left, +y down. `Renderer` primitives take playfield coordinates and add `offsetY` (the top band) and the shake; menus and the HUD zero both and draw in buffer coordinates.

## Layout

```
game.config.json          the game's identity: slug, name, bundle id, publisher, site
index.html                game entry (mobile meta tags)
src/
  main.ts                 boot: display, loop, scenes, platform, dev hooks
  config.ts               GAME_NAME, GAME_VERSION, PRIVACY_URL (from game.config.json, package.json)
  engine/                 loop, display, scene stack, rng, pool, math, events (EventBus + GameEvents)
  sim/
    types.ts              CONTRACT: constants, Intent, Body, entity types
    world.ts              CONTRACT: World, RunState, System, DrawLayer, createWorld
  content/                all tunables and data tables
  game/
    module.ts             CONTRACT: GameModule
    modules.ts            the ordered module list (SIM_MODULES, MODULES)
    game.ts               createGame / createHeadlessGame: wires modules, owns the tick
    hud/                  HUD layout and drawing
    placeholder/          PLACEHOLDER GAME (deleted by the first build wave)
  gfx/                    renderer (CONTRACT: renderer.ts), sprites, sprite cache, fonts, palette, ui widgets
    fx/                   particles, popups, toasts, shake, hitstop: reacts to events only
  art/                    *.sprites.ts (sprite definitions), grid helpers
  audio/                  mixer, sfx presets, sequencer, songs/
  input/                  keyboard, pointer, floating stick → Intent
  meta/                   save schema, SaveStore, the app-wide save API
  ui/                     menu model, MenuScene base, drawing helpers, logo, settings model
  scenes/                 Boot, Title, Game, Pause, Settings, Results, flow.ts (routing)
  platform/               storage, haptics, lifecycle, orientation, store: web/ and capacitor/
  debug/                  URL flags, perf overlay
tools/                    gallery and audio dev pages, PWA plugin, release and ad tooling
tests/                    cross-module specs; sim/ = headless harness and bots. Unit tests sit beside source.
e2e/                      Playwright
docs/, tickets/           design, contracts, the work
```

## Contracts

The contracts are `src/sim/types.ts`, `src/sim/world.ts`, `src/engine/events.ts` (`GameEvents`), `src/gfx/renderer.ts` and `src/game/module.ts`. **Read them; they are short and commented.** Parallel tickets depend on these shapes.

- Change contracts only additively: new optional fields, new events at the end, new functions. Never change an existing payload or constant. Record every change in your ticket's "Contract changes" section.
- The coordinator may land a contracts-first commit before a wave, so that every ticket in the wave codes against the same shapes.

### `Intent` (`sim/types.ts`)
One tick of player intent: `x`, `y` (stick/keys vector), `targetX`, `targetY` (mouse: the playfield point to move toward, or null) and `action` (true on the tick of a tap, click or confirm key). The input module writes it; bots and tests write it directly.

### `World` (`sim/world.ts`)
`tick`, `time`, `rng` (the only randomness in the sim), `events`, `input`, `phase`, `god`, `run` (`seed`, `score`, `lives`, `time`), `nextId()`, plus the game's entities (pools and singletons). `run.time` is the clock that pacing and scripts read, so that the "jump to moment" hook can set it.

### Modules (`game/module.ts`, `game/modules.ts`)
Every feature is a `GameModule` exported from its folder's `index.ts`: an optional `init(world)` to subscribe to events, `systems` that run each tick, and `layers` that draw. `SIM_MODULES` is the simulation in system order; headless runs use exactly these. `MODULES` adds input in front and presentation (fx, HUD) behind. `createGame()` (`game/game.ts`) is the only place the order is applied and pools are compacted.

**System order** (= module order), as it stands: input → *placeholder (player → spawn → fallers)* → fx → hud. Replace the middle with the real game's order and write it here.

**Draw z:** fx shake −1, background 0, entities 40, player 60, fx 70, stick 90, fx overlay (toasts) 95, HUD 100.

### Who owns which state
| State | Writer |
|---|---|
| `world.input` | input module (or the bot / test) |
| `world.run.time`, `world.phase` | *placeholder; the director in a real game* |
| `world.run.score`, `world.run.lives` | *placeholder; the rules module in a real game* |
| *each pool* | *its module; others spawn through an exported function* |

### `GameEvents` (`engine/events.ts`)
Modules talk through `world.events`. Generic events in the scaffold: `runStarted`, `scoreChanged`, `lifeLost`, `runOver`, `songRequested`, `sfx { id, x?, pitch? }`, `shake`, `hitstop`, `haptic`, `toast`, `pauseRequested`. The placeholder adds `fallerCaught` and `playerHit`. Dispatch is **synchronous**; release pooled objects with `pool.release()` (compaction happens at the end of the tick). `tests/ids.test.ts` checks every event has an emitter and a listener, and `tests/sim/harness.ts` lists them all (`EVENT_TYPES`): add new events to both.

### `Renderer` (`gfx/renderer.ts`)
`sprite(id, x, y, opts?)`, `rect`, `text(str, x, y, { color, align, shadow, font })`, `circle`, plus `offsetY`, `shakeX/Y`, `width`, `height` and the raw `ctx`. Sprite positions are centers, rounded to whole pixels at draw time. A missing sprite id draws nothing.

### Content as data
All tunables live in `src/content/*.ts` as typed `const` records, never inside system code. A balance pass should only touch `content/`.

## Rules of the road

- Import only from `engine/`, `sim/`, `gfx/`, `content/`, `platform/`, and another folder's `index.ts`. Never another feature's internals.
- All sim randomness comes from `world.rng`. `Math.random()` is banned in `src/sim`, `src/game`, `src/content` by lint (`tests/lint-rules.test.ts` proves the rule fires). Presentation code uses its own rng (`createRng(seed + '#fx')`), so drawing can never change the sim.
- The sim runs without a DOM: nothing under `src/sim`, `src/content` or a module's systems may touch `window`, `document` or a canvas at import time or in `update`. Drawing code only runs from `layers`.
- Set `prevX/prevY` at the start of your system's tick for anything you move; draw with `lerp(prev, cur, alpha)`.
- Per-world module state goes in a `WeakMap<World, State>` (or on the world, as a contract change), never in module-level variables: tests build many worlds.
- Sounds: `world.events.emit('sfx', { id, x })`. Ids are the keys of `SFX` in `src/audio/presets.ts`; an unknown id warns once and is silent, so an id can be emitted before its preset lands.
- Songs: `world.events.emit('songRequested', { id })` (ids: `src/audio/songs/index.ts`). Song format: one step string per channel (`p1`, `p2`, `tri`, `noise`), notes like `C4`, `.` rest, `-` hold; see `src/audio/songs/theme.ts`.
- Saves: read and write through `src/meta` (`getSave`, `updateSettings`, `recordRun`…), never storage directly. Every field is normalized on load, so add fields with defaults.
- Menus extend `MenuScene` (`src/ui/menuScene.ts`); scene changes go through `flow` (`src/scenes/flow.ts`) and `later()`.

## Dev URL flags

Parsed in `src/debug/flags.ts`. Dev builds only, except `?seed`.

| Flag | Effect |
|---|---|
| `?debug` | Hitboxes and the perf readout (FPS, ticks/s, sim / render / frame ms, entity and particle counts) |
| `?perf` | `window.__perf` without drawing anything extra (`?debug` implies it) |
| `?god` | The player can't be hurt (`world.god`) |
| `?seed=XXXX` | Seed for the run's RNG (works in production builds too) |
| `?t=N` | **Jump to moment:** boot straight into a run, `N` seconds in (`flow.launch({ startT })` → `startRun(world, startT)`). Store screenshots and ad capture depend on it; a game with levels adds `?level=` beside it and makes the skip restore whatever a level script would have done by then |
| `?sandbox` | Boot straight into a run with the feature tickets' test keys live (placeholder: `1` / `2` drop a faller on the player) |
| `?save=fresh` / `?save=all` | A throwaway in-memory save: a new player, or one who has everything (`src/ui/debugSaves.ts`). The stored save is untouched |
| `?mute` | Start with audio muted |
| `?h=480` | Force the logical buffer height (400..520), for HUD layout checks |

## Dev hooks

On `window` in dev builds (`src/main.ts`). **This is a contract**: `e2e/helpers.ts`, `tools/release/screenshots.mjs`, `tools/ads/capture.mjs` and `tools/autopilot.mjs` rely on these names and shapes.

| Hook | Shape |
|---|---|
| `__scene.name()` | Class name of the top scene: `'BootScene'`, `'TitleScene'`, `'GameScene'`, `'PauseOverlay'`, `'SettingsOverlay'`, `'ResultsOverlay'` |
| `__scene.depth()` | Scenes on the stack |
| `__scene.items()` | The top menu's items: `{ id, x, y, w, h, cssX, cssY }[]` (buffer px, plus the CSS-px centre to click); `[]` outside menus |
| `__scene.flow` | The scene router (`flow.launch({ seed, startT })`, `flow.title()`…) |
| `__game.world` | The running `World`, also under a pause or results overlay; `null` in menus |
| `__game.pause()` | `{ cssX, cssY }`: centre of the HUD pause button |
| `__perf()` | With `?perf` or `?debug`: the last one-second window (`fps`, `tps`, `sim`, `render`, `frame` ms and maxima), `entities`, `particles`, and `run` (totals since `__perf.reset()`) |

**Bot contract** (`tests/sim/bots.ts`, also loaded in the browser by `tools/autopilot.mjs` via `import('/tests/sim/bots.ts')`, so it must not import Node or Vitest): `Bot { name, god, start(w), decide(w) }`, `idleBot()`, `dodgerBot(skill?)`, `godBot(skill?)`, `SKILLS { novice, typical, expert }`. A bot writes `world.input` in `decide` and draws randomness only from its own rng. The autopilot replaces `input.writeIntent` with a function that calls `bot.decide(world)`.

## Testing

- Pure logic gets Vitest unit tests beside the source.
- `createHeadlessGame()` (`src/game/game.ts`) builds a DOM-free game: write `game.world.input`, call `game.step(1/60)`, assert on state and events (`src/game/placeholder/placeholder.test.ts` is the pattern).
- `tests/sim/harness.ts`: `runSim(seed, bot, seconds, opts?)` plays a run and returns the event log, a determinism hash, the outcome and stats; `createSimWorld(seed)` builds the world as GameScene does. Balance and playthrough tests build on these.
- `tests/ids.test.ts` audits event, sfx, song and sprite ids across the source.
- `e2e/smoke.spec.ts`: boots, reaches the title, starts a run by touch, pauses and resumes, reaches results, with no console errors.

## Tools

- `tools/gallery.html`: every palette, font and sprite, plus sections dropped into `tools/sections/` (each calls `registerGallerySection`). Sprites in any `src/**/*.sprites.ts` appear automatically. Any `tools/*.html` page is built and served without config.
- `tools/audio.html`: mixer, every sfx preset with a pitch slider, songs, a voice-limiter stress test.
- `tools/pwa/`: icons rendered from sprites, the service worker and the Vite plugin that emits both.
- `tools/release/`: store screenshots, feature graphic, App Store Connect scripts, `ios.sh`, `android.sh`. All read the game's identity from `game.config.json` (`config.mjs`).
- `tools/ads/`: `capture.mjs <clip>` films a clip from the dev server on a virtual clock (every frame exactly one 60 Hz frame; audio rendered through an `OfflineAudioContext` on the same clock), with the bot playing; clips are in `clips.mjs`. `edit.mjs` cuts clips to the beat of a music bed and exports 9:16, 1:1 and 16:9 (needs `ffmpeg`); `stills.mjs` composes image ads. Run against `npx vite --port 5141` (or set `SHOT_URL`).

## Deploy

Push to `main` → `.github/workflows/pages.yml` runs lint, test and build and publishes `dist/` to GitHub Pages. Vite's `base` is `'./'` and every URL in the manifest, service worker and HTML is relative, so the same build works at `https://<user>.github.io/spotter-school/`, on the LAN and inside the Capacitor shell.
