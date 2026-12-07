# Tech Stack & Architecture — Spotter School

Unlike `design.md` and `art-direction.md`, this document describes what **already exists** in the scaffold. Keep it true: when a contract changes, change it here in the same commit.

## Decision summary

| Concern | Choice |
|---|---|
| Language | **TypeScript** (strict, `noUncheckedIndexedAccess`) |
| Build / dev server | **Vite**, Node ≥ 22.12 |
| Rendering | **Canvas 2D** at a fixed low logical resolution, nearest-neighbor upscaled, over a full-resolution layer used only for the view through the scope. No game framework. All drawing goes through the `Renderer` interface, so it can be swapped for WebGL if profiling ever calls for it. |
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
  ballistics/             the trajectory solver (pure)
  optics/                 angles, subtension, reticles (pure, plus drawReticle)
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
    lesson/ shot/ drill/ srs/ scopeview/ pad/ mirage/ cardview/ juice/   the features (see Contracts)
  gfx/                    renderer (CONTRACT: renderer.ts), sprites, sprite cache, fonts, palette, ui widgets
    fx/                   particles, popups, toasts, shake, hitstop: reacts to events only
  art/                    *.sprites.ts (sprite definitions), grid helpers
  audio/                  mixer, sfx presets, sequencer, songs/
  input/                  keyboard and pointer plumbing: key classes, pointer capture and coordinates (GameScene writes the Intent)
  meta/                   save schema, SaveStore, the app-wide save API
  ui/                     menu model, MenuScene base, drawing helpers, logo, settings model, the pad and turret widgets
  scenes/                 Boot, Onboarding, Title, Course, Rifle, Card, Stats, Game, Pause, Settings, Results, flow.ts (routing), the course and title models
  platform/               storage, haptics, lifecycle, orientation, store: web/ and capacitor/
  debug/                  URL flags, perf overlay
tools/                    gallery and audio dev pages, PWA plugin, release and ad tooling
tests/                    cross-module specs; sim/ = headless harness, bots, the course harness, balance and playthrough. Unit tests sit beside source.
e2e/                      Playwright
docs/, tickets/           design, contracts, the work
```

## Contracts

The contracts are `src/sim/types.ts`, `src/sim/world.ts`, `src/engine/events.ts` (`GameEvents`), `src/gfx/renderer.ts`, `src/game/module.ts`, and the exported shapes of the two pure libraries `src/ballistics` and `src/optics`. **Read them; they are short and commented.** Parallel tickets depend on these shapes.

- Change contracts only additively: new optional fields, new events at the end, new functions. Never change an existing payload or constant. Record every change in your ticket's "Contract changes" section.
- The coordinator may land a contracts-first commit before a wave, so that every ticket in the wave codes against the same shapes.

### Units (`sim/types.ts`, top of file)
Angles in the sim are **mils**; the scope's unit is only for typing and showing (`toUnit`, `toMils`, `formatAngle` in `src/optics`). Ranges are in the rifle's range unit (yards or metres) and plate sizes in its small unit (inches or cm). Through the scope +x is right and **+y is up**.

### `Intent` (`sim/types.ts`)
`world.input.cmd` is the one press this tick, a `Cmd` (`d0`..`d9`, `dot`, `back`, `left`, `right`, `enter`, `card`, `zoom`, `next`, `opt0`..`opt3`) or null. `world.input.dragX/dragY` is how far the scope was dragged this tick, logical px, +y down. `world.input.clicks` is how many clicks a turret was turned this tick, signed (+ = up, or right on the windage turret); only a step answered on a turret reads it. `left` / `right` are the side of a hold and, on an `elev` step, the elevation's direction (`left` down, `right` up); on a turret without number keys they are its nudges. Presses queue in `GameScene` (16 deep) and one is handed over per tick, so fast typing loses nothing. `GameScene` writes all four before each tick from taps (`cmdAt` in `game/pad`), keys (`cmdForKeyIn`, and the arrows on a turret step), pointer moves that began inside the scope (`inScope`) and swipes that began on a turret's drum (`turretAt`, turned into whole clicks by `spinTick` in `src/ui/turret.ts`); bots and tests write them directly; `game.step` clears them after the systems have run. On a turret step `left` / `right` are one click down / up and `back` is zero. A system that is not waiting for a command treats it as nothing. The scaffold's movement fields are still on the type and unused.

### `World` (`sim/world.ts`)
`tick`, `time`, `rng` (the only randomness in the sim), `events`, `input`, `phase` (`play` / `over`), `god` (misses don't count), `targetSize` (the TARGET SIZE setting, mils, which sizes the gauge bars: written like `turrets`, read by the director when it makes a question; a Qualification ignores it), `turrets` (angle steps are dialed, not typed: written like `input`, by `GameScene` from the INPUT setting every tick, and read by the shot module when it asks a step), `both` (INPUT is BOTH: an angle step has a turret and the number keys together; written and read like `turrets`, and enough by itself), `run` (`seed`, `score` = XP this string, `lives` = misses left, `time`), `nextId()`, `today` (the day number, injected so the sim never reads a clock), `rifle` and `solver` (read-only for the run), and three pieces of state, each with one writer:

| State | Type (`sim/types.ts`) | Writer |
|---|---|---|
| `world.shot` | `Shot`: phase, the question, its truth, the step, the typed entry, the aim, zoom, what was said, the grade; `dial` (this step is on a turret) and `clicks` (where it stands, signed: the elevation turret goes below zero); `both` (the number keys are beside the turret) and `typed` (the entry on show was typed, not dialed); `side` is the side of a hold and, on an `elev` step, the elevation's direction (-1 down); `said.elev`, `truth.elev` and `dialed` are signed | `game/shot` |
| `world.lesson` | `Lesson`: the spec, shots and hits, card open / peeked, streak, misses, the Match's stage, cold bore, `cleared` (Cold Bore items answered right once) | `game/lesson` |
| `world.memory` | `Memory`: strength, due day, seen, wrong for each of 95 items (84 of the course, then the Hunt's 11; a save from before the Hunt is padded on load) | `game/lesson` (through `game/srs` functions) |
| `world.run`, `world.phase` | | `game/lesson` |
| `world.input` | | `GameScene`, or the bot / test |

Everyone may read everything. `WorldOptions`: `seed`, `god`, `lessonId`, `spec` (overrides the table's spec; Cold Bore), `memory` (copied), `today`, `rifle` (copied; default `DEFAULT_RIFLE`), `turrets` (default false), `both` (default false).

### The Hunt's additions (T30)
All additive. `QuestionKind` `'hunt'`, `StepKind` `'hold'`, `MissCause` `'hold'`, `ItemKind` `'hunt'`. `Question.animal` (an `AnimalId` or null) and `Question.facing` (-1 / 1; 1 where there is no animal). `Truth.holdX` / `holdY`: where the reticle has to point for a hunt shot, mils from the middle of the vital zone, the solver's own numbers unrounded; 0 for every other kind. `Said.aimX` / `aimY`: where it pointed when a hunt shot was sent. `Grade.body`: struck the animal outside the vital zone. For a hunt question the scene's origin (`shot.aimX/aimY` = 0, the impact's 0) is the middle of the vital zone, not of a plate, and `plateH` is the chest's subtension. `ITEMS` has 11 hunt items after the course's 84 (`COURSE_ITEM_COUNT`); `ItemDef.animal`. In `content/course.ts` the Hunt is `HUNT` (unit `HUNT_UNIT` = 11, **not** in `UNITS`), with `HUNT_LESSON_IDS`, `isHuntLesson(id)`, and `unitOf(n)` for either; `LESSONS` and `LESSON_IDS` include its three strings, `COURSE_LESSON_IDS` does not. `coldBorePlan`, `coldBoreSpec` and `dueCount` in `game/srs` take an optional `extra` list of items (the hunt items, from `coldBoreExtras()` in `src/meta`, once a hunt string is finished). Sfx `thump`; sprite `patch_u11`; patch result `u11`.

### The pure libraries
- `src/ballistics`: `createSolver(rifle) → Solver { at(range), table(from, to, step), maxRange }`, `TrajectoryPoint`, `windHold(solver, range, speed, clock)` (signed mils, + = hold right), `clockFactor`, `clockSide`. No world, no DOM.
- `src/optics`: `toUnit`, `toMils`, `formatAngle`, `roundToClick`, `subtend`, `millRange`, `millConstant`, `reticleScale(scope, zoom)`, `buildReticle(pattern) → Mark[]`, `drawReticle(ctx, pattern, view)`. Only `drawReticle` touches a canvas.

### Modules (`game/module.ts`, `game/modules.ts`)
Every feature is a `GameModule` exported from its folder's `index.ts`: an optional `init(world)` to subscribe to events, `systems` that run each tick, and `layers` that draw. `SIM_MODULES` is the simulation in system order; headless runs use exactly these. `MODULES` adds presentation behind. `createGame()` (`game/game.ts`) is the only place the order is applied. Every module is already listed (wave 0 put a stub in each folder), so a ticket fills its folder and never edits `modules.ts`.

**System order** (= module order): `lesson` (the director: the card, pacing, the next question) → `shot` (the answer, the flight, the grade). Presentation after: `scopeview`, `mirage`, `cardview`, `pad`, `fx`, `juice`, `hud`.

**Draw z:** scope and mat 0, bezel and readout 10, Mirage and bubble 50, card strip 60, pad and entry line 65, fx 70, marks 75, cease-fire dim 90, fx overlay (toasts) 95, HUD 100.

### Feature folders

| Folder | Owns | Commands it exports (everything else goes through events) |
|---|---|---|
| `src/ballistics` | the solver | functions only |
| `src/optics` | angles, subtension, reticle marks and drawing | functions only |
| `game/srs` | pure scheduler: grading a memory, pools, drawing an item | functions only |
| `game/drill` | pure question maker: items + solver + rng → `Question` and `Truth`; the words for a question and an answer; which milling items are fair for a rifle (`fairShare`, `fairMillItems`); the Hunt's questions (`drill/hunt.ts`: `huntQuestion`, `huntRanges`, `isFairHunt`, `fairHuntItems`, `huntZoom`, `huntHoldLimit`) | functions only |
| `game/shot` | `world.shot` and the question's state machine | `askQuestion(w, q)`, `abandonQuestion(w)`, `truthOf(q, solver, rifle)`, `gradeQuestion(q, truth, said, impact, rifle)`, `impactHits(q, x, y)` (a hunt question: in the vital zone), `impactOnAnimal(q, x, y)`, `vitalMils(q)`, `clockValueOf(hour)`; the turrets' arithmetic: `isDialStep`, `dialMin` / `dialMax(step, unit)` (elevation's `dialMin` is below zero), `dialText(clicks, unit)` (unsigned), `clicksPerWhole(unit)`, `crossesMark`, `clickPitch` |
| `game/lesson` | the director: `world.lesson`, `world.memory`, `world.run`, `world.phase` | `startRun(w, startCounted)`, `cashOut(w)`, `summarize(w, completed)` (its `LessonSummary.bonuses` carries which bonuses the director paid, for the results screen) |
| `game/scopeview` | the view through the scope (hi-res) and the mat around it; for a hunt question the animal in the plate's place (`layoutScene` fills `SceneLayout.animal`, `chestX`, `chestY`, `chestPx`; `vitalsLook`, `chestBracketShown`, `animalExtent`) | — |
| `game/pad` | the keys and the entry line, and a turret in the pad's place on a dialed step: drawing and hit-testing | `cmdAt(w, x, y)`, `cmdForKey(code)`, `inScope(x, y)`, `turretAt(w, x, y)` (on the drum of a turret being asked), `turretLive(w)`; `padMode(w).turret` says which turret is on show, and `strip` that it is the strip over the number keys (INPUT set to BOTH); `padMode(w).sideLive` / `vertical` say the side key is live and that it is U / D. `ui/turret.ts` has `bothLayout()` and `drawTurretStrip()` beside `turretLayout()` and `drawTurret()`; `optics` has `formatElev(mils, unit, up?)`, the one way an elevation is written (`D 0.5`) |
| `game/mirage` | Mirage and his bubble; the one-line prompt strip while the card covers the bubble | — |
| `game/cardview` | the in-run card strip | `cardShown(w)`, `cardPage(w)` |
| `game/juice` | marks, the cease-fire dim, patch drop | — |
| `game/hud` | top row: progress, miss pips, stage clock, pause | `hudLayout()`, `hudPauseHit(x, y)` |

How a question flows between them: the director draws an item with `game/srs`, makes a `Question` with `game/drill` and calls `askQuestion` → the shot emits `questionAsked` and `stepAsked`, edits `shot.entry` from commands (`entryChanged`), and on `enter` (or an option) records the step (`stepAnswered`) (on a turret step, `shot.dial`, the entry and the side instead follow `world.input.clicks` and the nudges, each change an `entryChanged` with a `turret` or `turret_mark` sfx and a light `haptic`, rate-limited by the shot module; `enter` then takes the entry through the same code as a typed one) → after the last step it either flies the shot (`shotFired`, then `shotLanded` after the time of flight) or grades at once → `questionGraded` (the full grade is `world.shot.grade`) → the director updates memory, XP and misses and emits `itemGraded`, `scoreChanged`, `lifeLost`, `mirageSays` → after the feedback the shot emits `questionOver` and goes idle → the director asks the next question or ends the string with `runOver`.

### `GameEvents` (`engine/events.ts`)
Modules talk through `world.events`. Dispatch is **synchronous**. Read the file: every event has a comment. Run flow: `runStarted`, `scoreChanged`, `lifeLost`, `runOver`. Shot: `questionAsked`, `stepAsked`, `entryChanged`, `stepAnswered`, `zoomChanged`, `shotFired`, `shotLanded`, `questionGraded`, `questionOver`. Lesson: `itemGraded`, `cardToggled`, `lessonProgress`, `mirageSays`, `ceaseFire`, `stageOver`. Presentation: `songRequested`, `sfx` (with an optional `delay`), `shake`, `hitstop`, `haptic`, `toast`, `pauseRequested`.

`tests/ids.test.ts` audits ids across the source and `tests/sim/harness.ts` lists every event (`EVENT_TYPES`): add new events to both. The audit is exact: an event with no emitter or no listener must be in its `UNEMITTED` or `SILENT` list with the reason (today `hitstop`, `pauseRequested` and `lessonProgress`), every sfx preset must be played, and every sprite and song asked for must exist.

### `Renderer` (`gfx/renderer.ts`) and the hi-res layer
`sprite(id, x, y, opts?)`, `rect`, `text(str, x, y, { color, align, shadow, font })`, `circle`, plus `offsetY`, `shakeX/Y`, `width`, `height`, the raw `ctx`, and `hi`. Sprite positions are centers, rounded to whole pixels at draw time. A missing sprite id draws nothing.

**The hi-res layer** (`gfx/hires.ts`). The pixel buffer has an alpha channel and is drawn *over* the display canvas, which is cleared to black under it every frame (`Display.beginFrame`). `r.hi` is that display canvas: `{ ctx, scale, x, y }`. To draw something at full resolution, a layer calls `hiBegin(r)` (it returns the context with a transform set so that you draw in playfield coordinates, logical px, fractions allowed; or null when there is no hi-res layer), draws, calls `hiEnd(r)`, and punches a hole in the buffer with `punchCircle` or `punchRect` so it shows through. Pixel art drawn afterwards (the bezel, marks, popups, the pause dim) sits on top of it. The scope's layer runs at z 0 and paints the rest of the buffer itself, so `GameScene` does not clear it. In tests and anywhere `r.hi` is null, hi-res drawing is skipped: nothing in the sim may depend on it.

### Content as data
All tunables live in `src/content/*.ts` as typed `const` records, never inside system code: `items.ts` (the 84 items), `course.ts`, `plates.ts`, `reticles.ts`, `loads.ts`, `grading.ts` (tolerances, `SCOPE_VIEW`, `REF_WIND`, the clock values), `turret.ts` (travel, px per click, the flick, the click sound's gap), `srs.ts`, `timing.ts`, `xp.ts`, `mirage.ts`. A balance pass should only touch `content/`.

## Rules of the road

- Import only from `engine/`, `sim/`, `gfx/`, `content/`, `platform/`, and another folder's `index.ts`. Never another feature's internals.
- All sim randomness comes from `world.rng`. `Math.random()` is banned in `src/sim`, `src/game`, `src/content` by lint (`tests/lint-rules.test.ts` proves the rule fires). Presentation code uses its own rng (`createRng(seed + '#fx')`), so drawing can never change the sim.
- The sim runs without a DOM: nothing under `src/sim`, `src/content` or a module's systems may touch `window`, `document` or a canvas at import time or in `update`. Drawing code only runs from `layers`.
- Set `prevX/prevY` at the start of your system's tick for anything you move; draw with `lerp(prev, cur, alpha)`.
- Per-world module state goes in a `WeakMap<World, State>` (or on the world, as a contract change), never in module-level variables: tests build many worlds.
- Sounds: `world.events.emit('sfx', { id, x })`. Ids are the keys of `SFX` in `src/audio/presets.ts`; an unknown id warns once and is silent, so an id can be emitted before its preset lands.
- Songs: `world.events.emit('songRequested', { id })` (ids: `src/audio/songs/index.ts`). Song format: one step string per channel (`p1`, `p2`, `tri`, `noise`), notes like `C4`, `.` rest, `-` hold; see `src/audio/songs/theme.ts`.
- Saves: read and write through `src/meta` (`getSave`, `updateSettings`, `recordLesson`…), never storage directly. Every field is normalized on load, so add fields with defaults.
- Menus extend `MenuScene` (`src/ui/menuScene.ts`); scene changes go through `flow` (`src/scenes/flow.ts`) and `later()`.

## Dev URL flags

Parsed in `src/debug/flags.ts`. Dev builds only, except `?seed`.

| Flag | Effect |
|---|---|
| `?debug` | Hitboxes and the perf readout (FPS, ticks/s, sim / render / frame ms, entity and particle counts) |
| `?perf` | `window.__perf` without drawing anything extra (`?debug` implies it) |
| `?god` | Misses don't count (`world.god`) |
| `?seed=XXXX` | Seed for the run's RNG (works in production builds too) |
| `?lesson=ID` | Boot straight into this string (an id from `content/course.ts`: `u1-open` … `u9-test`, `match`, `coldbore`) |
| `?t=N` | **Jump to moment:** start the string with `N` shots already counted (`flow.launch({ lessonId, startT })` → `startRun(world, startT)`). Store screenshots and ad capture depend on it |
| `?day=N` | Shift today's day number by `N` days, to test streaks and due dates |
| `?sandbox` | Boot straight into the Match |
| `?save=fresh` / `?save=mid` / `?save=all` | A throwaway in-memory save: a new player (not onboarded, so it boots to onboarding), one four units in, or one who has everything (`src/ui/debugSaves.ts`). The stored save is untouched |
| `?mute` | Start with audio muted |
| `?turrets` | Strings are played on the turrets whatever the INPUT setting says (the setting itself is untouched) |
| `?both` | Strings are played with a turret and the number keys together, whatever the INPUT setting says |
| `?h=480` | Force the logical buffer height (400..520), for HUD layout checks |

## Dev hooks

On `window` in dev builds (`src/main.ts`). **This is a contract**: `e2e/helpers.ts`, `tools/release/screenshots.mjs`, `tools/ads/capture.mjs` and `tools/autopilot.mjs` rely on these names and shapes.

| Hook | Shape |
|---|---|
| `__scene.name()` | Class name of the top scene: `'BootScene'`, `'OnboardingScene'`, `'TitleScene'`, `'CourseScene'`, `'RifleScene'`, `'CardScene'`, `'StatsScene'`, `'HuntScene'`, `'GameScene'`, `'PauseOverlay'`, `'SettingsOverlay'`, `'ResultsOverlay'` |
| `__scene.depth()` | Scenes on the stack |
| `__scene.top()` | The top scene object, for a test to read what a screen shows and no other hook says (the rifle screen's `readout` and `draft`, the dope card's `rows` and `step`, onboarding's `draft`). A scene's fields are **not** a contract: read as little as will do |
| `__scene.items()` | The top menu's items: `{ id, x, y, w, h, cssX, cssY }[]` (buffer px, plus the CSS-px centre to click); `[]` outside menus. On the course a string scrolled out of the list sits at -1000: focus it with the arrow keys first |
| `__scene.flow` | The scene router: `flow.launch({ lessonId, seed, startT })`, `flow.title()`, `flow.course()`, `flow.rifle()`, `flow.card()`, `flow.stats()`, `flow.hunt()`, `flow.onboarding()`, `flow.settings()`; `flow.home(lessonId)` goes back to where that string was started from (the Hunt screen for a hunt string, else the course) |
| `__game.world` | The running `World`, also under a pause or results overlay; `null` in menus |
| `__game.pause()` | `{ cssX, cssY }`: centre of the HUD pause button |
| `__game.keys()` | The pad's keys as they stand: `{ cmd, live, cssX, cssY, cssW, cssH }[]` (the command each gives, whether it is live, where to tap, and its size on the page) |
| `__game.rifle()` | The active rifle profile as saved (a `Rifle`); works in menus too |
| `__game.mirage()` | `{ showing, text }`: what Mirage's bubble holds (`'none'`, `'prompt'`, `'line'`, `'correction'`) and its words; `null` in menus |
| `__game.layout()` | The string screen in CSS px: `hole { cssX, cssY, cssR }` (the circle punched in the pixel buffer, as the buffer is scaled to the page), `bezelR`, `hi` (the same circle as the hi-res layer is told to draw it; the two must agree), and `parts`: `{ id, left, top, width, height }[]` for `key-<cmd>`, `entry`, `bubble`, `card`, `pause`, `hud`, `turret` (the drum) while a turret is on show, and `prompt` while the question is in the strip at the top |
| `__game.turret()` | The turret standing in the pad's place, or `null`: `{ kind ('elev' / 'wind'), live, clicks, cssX, cssY, cssW, cssH, cssPerClick }` (whether it can be turned now, where it stands, the drum's centre and size on the page, and the CSS px of swipe per click; a swipe to the left turns it up). Its keys are in `__game.keys()`: `back` (ZERO), `card`, `zoom`, `left` (−1 click), `right` (+1 click), `enter`; with INPUT set to BOTH they are the pad's sixteen (`d0`..`d9`, `dot`, `back`, `card`, `zoom`, `left` = the side key, `enter`) and there is no `right` |
| `__game.scope()` | `{ cssX, cssY, cssPerMil }`: the scope's centre and scale on the page, for dragging a hold |
| `__game.hunt()` | The animal of the hunt question on show, or `null`: `{ animal, facing, range, sizeH, chestMils, chest { cssX, cssY, cssLen }, vital { cssX, cssY, cssR }, vitals }` (the chest line's middle and length and the vital zone's centre and radius on the page, and how the ring is drawn: `'none'`, `'faint'`, `'shown'`) |
| `__game.drive(fn \| null)` | Calls `fn(world)` after input is written each tick, so a bot can play in the browser (`tools/autopilot.mjs`); `null` stops it |
| `__perf()` | With `?perf` or `?debug`: the last one-second window (`fps`, `tps`, `sim`, `render`, `frame` ms and maxima), `entities`, `particles`, and `run` (totals since `__perf.reset()`) |

**Bot contract** (`tests/sim/bots.ts`, also loaded in the browser by `tools/autopilot.mjs` via `import('/tests/sim/bots.ts')`, so it must not import Node or Vitest): `Bot { name, god, start(w), decide(w) }`, `idleBot()`, `dopeBot()`, `wrongBot()`, `godBot()`, `learnerBot(skill, opts?)` (a `LearnerBot`: knowledge per item that grows with exposure and decays by the day, carried between strings with `exportState` / `importState`), `SKILLS { novice, typical, expert }` (`BotSkill`: `reactTicks`, `prior`, `learn`, `forget`, `slip`, `readNoise`). A bot writes `world.input` in `decide` and draws randomness only from its own rng. Every bot works a turret when the step is on one (`world.shot.dial`): it writes `input.clicks`, at most `SPIN_CLICKS` a tick, then `enter`. With the number keys beside the turret (`shot.both`) it types the even questions and dials the odd ones (`dialsNow(shot)`). An elevation below zero is the amount and `left` on the keys, or clicks below zero.

## Testing

- Pure logic gets Vitest unit tests beside the source.
- `createHeadlessGame()` (`src/game/game.ts`) builds a DOM-free game: write `game.world.input`, call `game.step(1/60)`, assert on state and events (`tests/sim/smoke.test.ts` is the pattern).
- `tests/sim/harness.ts`: `runSim(seed, bot, seconds, opts?)` plays a run and returns the event log, a determinism hash, the outcome and stats; `createSimWorld(seed)` builds the world as GameScene does. `SimOptions.spec` overrides the string (Cold Bore), `SimOptions.turrets` plays it on the turrets, `SimOptions.both` with a turret and the keys together, and `SimRun.world` is the world at the end.
- `tests/sim/course.ts`: `simulateCourse(skill, opts)` plays a learner through the course by the day against an in-memory save (`chooseLesson`, `playLesson`). `tests/sim/balance.test.ts` asserts the balance targets and writes the table to the file named by `BALANCE_TABLE`. `tests/sim/playthrough.test.ts` is `dopeBot` over every string × four loads × mil / MOA × FFP / SFP × imperial / metric, plus determinism. `tests/sim/hunt.test.ts` is the same for the Hunt's three strings with the rifle zeroed at 100 and at 200, the wrong bot's cease-fire, and the Hunt's rules (credit, silent help, where its items may be drawn). `tests/sim/prehunt.test.ts` replays runs and a save recorded before the Hunt existed (`tests/fixtures/pre-hunt-runs.json`, `save-pre-hunt.json`, `item-keys-pre-hunt.json`) and holds them to their hashes: a player who never opens the Hunt sees what they saw before.
- `tests/ids.test.ts` audits event, sfx, song and sprite ids across the source.
- `e2e/` (`npm run e2e`): the real app by touch in headless Chromium, as an iPhone 13 and a Pixel 7, against the dev server (the dev hooks only exist there). `smoke` is the spine; `onboarding` every load and the scope; `string` a string of each kind answered from `world.shot.truth` (typed, an option, the reticle dragged to a hold), a miss and its correction, a cease-fire, a peek; `menus` every screen, course locking, pause, the Match's END MATCH, the rifle pad, the dope card's STEP and PRINT; `turrets` the INPUT setting from the title, onboarding and the pause menu, u1-open dialed by real touch drags on the drum to its results, and a MOA wind dialed left; `both` INPUT set to BOTH from the title, an elevation typed, one swiped, one by both, a hold with its side from the key, and the combined layout on three small viewports; `below-zero` a .223 zeroed at 200 on the rifle screen, and the 100 yd come-up entered down on the pad and on the turret; `layout` five viewports; `hunt` a fresh install through onboarding to HUNT on the title, a hunt shot ranged and held right by touch, one held on the middle of the chest at long range with Mirage's correction, the Hunt screen afterwards, and the layout on three viewports; `perf` 20 s of the Match on autopilot, in its own project after the others, with loose bounds. `e2e/helpers.ts` has `probe` / `world` / `shot`, `tapKey`, `typeEntry`, `tapEntry`, `dragScope`, `aimAt`, `turretProbe`, `swipeTurret`, `dialTo`, `clicksFor`, `answerQuestion` (it dials when the step is on a turret alone, types when the keys are beside it, and enters an elevation below zero down), `waitForAsk`, `sceneField`, `stringLayout`, `huntProbe`. A save with history mixes review items into a string: use `save=fresh` when every question must be the unit's own kind.

## Tools

- `tools/gallery.html`: every palette, font and sprite, plus sections dropped into `tools/sections/` (each calls `registerGallerySection`). Sprites in any `src/**/*.sprites.ts` appear automatically. Any `tools/*.html` page is built and served without config.
- `tools/audio.html`: mixer, every sfx preset with a pitch slider, songs, a voice-limiter stress test.
- `tools/pwa/`: icons rendered from sprites, the service worker and the Vite plugin that emits both.
- `tools/release/`: store screenshots, feature graphic, App Store Connect scripts, `ios.sh`, `android.sh`. All read the game's identity from `game.config.json` (`config.mjs`).
- `tools/ads/`: `capture.mjs <clip>` films a clip from the dev server on a virtual clock (every frame exactly one 60 Hz frame; audio rendered through an `OfflineAudioContext` on the same clock), with the bot playing; clips are in `clips.mjs`. `edit.mjs` cuts clips to the beat of a music bed and exports 9:16, 1:1 and 16:9 (needs `ffmpeg`); `stills.mjs` composes image ads. Run against `npx vite --port 5141` (or set `SHOT_URL`).

## Deploy

Push to `main` → `.github/workflows/pages.yml` runs lint, test and build and publishes `dist/` to GitHub Pages. Vite's `base` is `'./'` and every URL in the manifest, service worker and HTML is relative, so the same build works at `https://<user>.github.io/spotter-school/`, on the LAN and inside the Capacitor shell.
