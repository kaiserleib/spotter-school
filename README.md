# Spotter School

Spotter School is a ballistic calculator with a trainer built on top of it, for precision rifle competitors. You enter your own rifle, load and scope, and it works out your drop and wind drift at every range: your dope, which you can use as a normal calculator or print as a dope card. Then it drills you on it the way a language app drills vocabulary. You look through your own reticle at a steel plate of known size and say how far away it is. Your spotter, a deadpan desert tortoise called Mirage, gives you a wind call and you give the hold. Then the shot is flown with your answers, by the same solver that made the card, and it hits or it misses.

A spaced-repetition scheduler keeps bringing back the ranges, plate sizes and wind calls you get wrong, today and on later days. Early strings leave the dope card open; later ones expect you to have it memorized. It is free, with no ads, no accounts and no tracking, and everything you enter stays on your device.

**Use it:** https://kaiserleib.github.io/spotter-school/

**The numbers are a starting point.** The solver is a point-mass model with the standard G1 and G7 drag curves. It leaves out spin drift, Coriolis and aerodynamic jump, and it only knows what you typed in. Confirm your dope by shooting it on a range before you rely on it.

It is a web app first (it installs as a PWA and works offline) and is wrapped for iOS and Android with Capacitor. All the art is pixel maps written in code, and the music and sound are synthesised at run time: the repository has no image or audio files.

## What is in it

- **The calculator.** Muzzle velocity, ballistic coefficient (G1 or G7), bullet weight, sight height, zero range and the air (temperature, pressure or altitude, humidity) in; drop and 10 mph wind drift in the scope's unit and in inches or centimetres, remaining velocity, energy and time of flight out, for every range step. Imperial or metric.
- **The dope card.** The same table, compact, on screen and printed through the browser on one sheet sized to cut out for an arm board.
- **Your scope.** Mil or MOA, first or second focal plane, and five generic reticle patterns: mil-dot, mil hash, mil tree, MOA hash and MOA tree. The view through it is drawn at the screen's full resolution, because you measure with it.
- **Your target size.** TARGET SIZE in Settings sets how big the bars you shoot at in the dope and wind drills are, from the standard one-click bar (0.2 mil, 0.5 MOA) up to 1.0 mil or 3 MOA, so you decide how forgiving they are. Qualifications are always shot at the standard size.
- **Pad, turrets or both.** Type an elevation or a wind hold on the number pad, or set INPUT to TURRETS in Settings and dial it: a drum in the pad's place that you swipe, a click at a time (0.1 mil or 0.25 MOA), with a click you can hear and feel. Or set it to BOTH and have a turret and the number keys on screen together: type it, dial it, or type the whole number and dial the rest.
- **Any zero.** Zero at 200 or 300 and the ranges inside your zero are dialed down: the card reads `D 0.5`, the pad's L/R key becomes U/D for an elevation, and the elevation turret turns through zero.
- **Up to three rifle profiles**, started from one of four example loads or typed from scratch.
- **Ten units**, three strings each: your dope near and far, reading the reticle, milling the range to a plate, the wind clock, your own wind, wind calls, the whole shot, and the Match, an endless course of fire against a par time.
- **The Hunt.** Beside the course, open from the first launch: an elk, a mule deer, a whitetail or a pronghorn standing broadside at a range nobody tells you. Range it by the depth of its chest, type the range, hold over for it with the reticle (and off for the wind) and send it. Only the vital zone counts. No turrets, and no gore: the animal stands as it stood.
- **Three kinds of string**: card open, card shut but peekable, and a Qualification with the card locked, where three misses end it.
- **Cold Bore**, the daily review built from whatever is due, with the first shot of each day tracked on its own.
- **Graded by impact.** Where a shot can be flown, it is: a hit is right, a miss is wrong, and Mirage calls the correction with the real numbers.
- **Six steel plates** of stated size, from a full IPSC to a 6 in diamond, at 100 to 1000 yards or metres.
- A streak, XP, ranks from Tourist to Wind Wizard, and a patch for each unit and one for the Hunt.

## Run it

Needs Node 22.12 or newer.

```
npm ci
npm run dev        # http://localhost:5173, also reachable from a phone on the same network
```

The checks:

```
npm run build      # type-check and build to dist/
npm run test       # unit and headless simulation tests (Vitest)
npm run lint       # eslint + prettier --check
npm run e2e        # Playwright suite (not while a dev server is running here)
node tools/pwa/offline-check.mjs   # after a build: serves dist/ from a sub-path, reloads it offline
```

Dev pages: `/tools/gallery.html` (palettes, fonts, sprites, reticles, the scope view, the pad and the turrets, Mirage, the dope card, menus, the app icon) and `/tools/audio.html` (sound effects and songs).

## Controls

| | Aim | Answer | Wind side | Card | Zoom | Pause |
|---|---|---|---|---|---|---|
| Touch / mouse | Drag the scope | The number pad, then ENTER or SEND | The L/R key (U/D on an elevation) | CARD | ZOOM | Pause button |
| Keys | Arrows | `0` to `9`, `.`, `Backspace`, then `Enter` | `L` / `R` (`U` / `D` on an elevation) | `B` | `Z` | `Esc` / `P` |

On a choice step, `1` to `4` pick an option. `Space` skips a wait, and sends a hunt shot once the hold is laid.

With INPUT set to TURRETS, elevations and typed wind holds are dialed instead: swipe the drum (to the left turns it up, or to the right on the windage turret), tap `-1 CLICK` / `+1 CLICK` for the last click, ZERO to come back to zero, ENTER to send. On the keys the arrows turn it one click (`Shift` for ten), `L` / `R` are the nudges, and `Backspace` is ZERO. Ranges and reticle readings are still typed. The elevation turret turns down through zero for a range inside your zero.

With INPUT set to BOTH, the drum is a strip above a compact number pad and either works: what you type turns the drum, what you dial shows on the entry line, and a digit after dialing starts a new number. The arrows turn the drum (`Shift` for ten); `L` / `R` and `U` / `D` set the side and never nudge.

## URL flags

These work on the dev server (`npm run dev`), not in the published build, except `?seed`. Combine them with `&`.

| Flag | What it does |
|---|---|
| `?lesson=ID` | Boot straight into a string: `u1-open`, `u1-peek`, `u1-test` … `u9-test`, `match`, `coldbore`, `hunt-open`, `hunt-peek`, `hunt-test` (ids in `src/content/course.ts`) |
| `?t=N` | Start that string with `N` shots already counted |
| `?save=fresh` / `mid` / `all` | A throwaway in-memory save: a new player, one four units in, or one who has everything. The stored save is untouched |
| `?day=N` | Shift today by `N` days, to see streaks break and reviews come due |
| `?seed=XXXX` | Seed the string's random numbers (works in the published build too) |
| `?mute`, `?debug` | Start muted; show the perf readout |

The rest, and the `window.__game` hooks the tests and tools drive the app with, are in `docs/tech-stack.md` → "Dev hooks".

## Where things are

```
src/ballistics/   the solver: the only place a drop or a drift comes from
src/optics/       reticle patterns, units, plate geometry
src/content/      the tunables: drill items, the course, plates, loads, tolerances, timings
src/sim/          the world and its types (the contracts)
src/game/         one folder per feature of a string: shot, drill, scheduler, scope view, pad, card, HUD
src/scenes/       title, course, the Hunt, rifle setup, dope card, stats, settings, results
src/gfx/          the canvas renderer, sprites, the full-resolution scope layer
src/art/          every sprite, as string grids
src/audio/        synthesised effects and songs
src/meta/         the save: profiles, memory, progress, streak
src/platform/     web and Capacitor behind one interface
src/print/        the printed dope card
tests/            headless playthroughs, balance, art and PWA checks
e2e/              the Playwright suite
tools/            the gallery, the audio page, the PWA plugin, release and ad scripts
docs/             design, tech stack and contracts, art direction, mobile and release
tickets/          the tickets that built it, each with notes on what was and was not verified
```

- `docs/design.md`: the app in numbers: the solver, the items, the scheduler, the course.
- `docs/tech-stack.md`: architecture, contracts, dev flags and hooks.
- `docs/art-direction.md`: the pixel art rules, the palette, every sprite.
- `docs/mobile.md`: the PWA, Capacitor and store release.
- `docs/brief.md`: the one-page brief it was built from.
- `game.config.json`: the app's name and ids.

Pushing to `main` deploys the web build to GitHub Pages (`.github/workflows/pages.yml`). The browser tests run beside it (`.github/workflows/e2e.yml`) and do not hold the deploy back.
