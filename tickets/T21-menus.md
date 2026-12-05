# T21 — Menus and flow: title, course, results, pause
Status: todo
Wave: 3 · Depends on: T03, T04, T09, T16 · Blocks: T24, T25, T26

## Goal
Everything around a string: the title with Mirage's greeting, the course path, launching a string with the player's rifle and memory, recording it when it ends, the results, pause and settings.

## Owns
`src/scenes/TitleScene.ts`, `CourseScene.ts`, `GameScene.ts`, `ResultsOverlay.ts`, `PauseOverlay.ts`, `SettingsOverlay.ts`, `BootScene.ts`, `flow.ts`, `src/ui/results.ts`, `src/ui/settings.ts`, `src/main.ts` (dev hooks only), `tools/sections/menus.ts` (add your screens)

Everything else is read-only. This ticket's file (`tickets/T21-menus.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Menus and flow" (Title, Course, Settings, Pause, Results), "Strings" (unlocks, Cold Bore, the Match), "Mirage" (`guilt`), "Scoring and meta". `docs/art-direction.md` → "UI", "Backgrounds". `docs/tech-stack.md` → Dev hooks. `src/meta/index.ts` (T04's API: Notes in `tickets/T04-save.md`), `src/ui/` (T09: `drawBackdrop`, `drawLogo`, panels, rows), `src/game/lesson` (`summarize`, `cashOut`, `LessonSummary`), `src/game/srs` (`coldBorePlan`, `dueCount`), `src/game/pad` (`cmdForKeyIn`), `src/game/juice` (`dropPatch`), `src/content/course.ts`, `src/content/xp.ts`. **Port from** `../book-smart-blackjack``/src/scenes/` (`TitleScene`, `CourseScene`, `GameScene`, `ResultsOverlay`, `PauseOverlay`, `SettingsOverlay`, `BootScene`): the same screens for the sibling. `tickets/WAVE3-NOTES.md`.

## Requirements
1. **Boot**: after the save loads, `flow.onboarding()` if `!isOnboarded()` (unless a `?lesson=` / `?t=` / `?sandbox` flag is launching a string), else the title.
2. **Title**: `drawBackdrop`, the logo, `mirage_big` with a line in a bubble (a `guilt` line with the days away when `daysAway ≥ 2`, else an `open`-style greeting), the streak with `icon_flame`, and PLAY (→ course), RIFLE (→ `flow.rifle()`), DOPE CARD (→ `flow.card()`), STATS, SETTINGS. Song `theme`. Menu ids `play`, `rifle`, `card`, `stats`, `settings` (e2e uses them).
3. **Course**: a scrolling vertical path of the ten units: title, patch (`patch_uN`, grey until earned), and three string buttons (card open, peek, Qualification) with their state: locked (`icon_lock`), open, finished (`icon_tick`). Cold Bore at the top once unlocked, with the number of items due. The Match as unit 10's single button. The active rifle's name at the top (tapping it → `flow.rifle()`). Item ids are the lesson ids (`u1-open`, `coldbore`, `match`). Keyboard and touch scrolling; the first unfinished string is focused on entry.
4. **GameScene**: build the game with `rifle: activeRifle()`, `memory: getMemory()`, `today`, and for Cold Bore a `spec` from `coldBorePlan`. Switch key handling to `cmdForKeyIn(world, code)`. On `runOver`: `recordLesson(summarize(w, victory), w.memory, today)` at once; keep the result for the overlay. QUIT from pause keeps what was learned but is not a completion: call `recordLesson(summarize(w, false), …)`. RESTART relaunches the same string. In the Match the pause menu's END MATCH calls `cashOut`.
5. **Results**: hits of shots, XP earned (with the bonuses and first-of-day), the rank and a bar toward the next, items promoted, each miss (`Lesson.misses`: the item's plate icon or kind, what was said, what was right), the streak (and whether it grew), a `pass` / `cease` line from Mirage (`mirage_big` is too large here: use `mirage_idle`), the patch dropping in when one was earned, newly unlocked strings named. Buttons `retry`, `continue` (→ course).
6. **Pause**: RESUME, RESTART, SETTINGS, QUIT (ids `resume`, `restart`, `settings`, `quit`; `end` for END MATCH). **Settings**: music, sfx, haptics, RESET PROGRESS (with a confirm), the privacy link, the version.
7. Dev hooks stay as documented; add `__scene.flow.card()`, `.rifle()`, `.course()`, `.stats()` (they exist on `flow`) to what the docs list if missing.

## Tests
Unit tests for the pure parts: the course model (unit and string states from a save, focus on entry, Cold Bore's count), the results model (rows from a summary and a `LessonResult`), the title's line choice. Gallery → Menus: title, course (fresh, mid, all), results (a pass with a patch, a cease-fire with misses), pause.

## Acceptance criteria
- [ ] `npm run dev` (port 5121), `/?mute&save=mid`: title → course → a string → results → course works by touch and by keyboard; a finished string shows as finished; a passed Qualification unlocks the next unit (say in Notes what you saw)
- [ ] `/?mute&save=fresh` goes to onboarding (still a stub: its BACK goes to the title)
- [ ] `npm run e2e`'s smoke expectations may need the coordinator's update; say what fails and why
- [ ] build, test, lint pass; committed

## Out of scope
The rifle and onboarding screens (T22). The dope card and stats screens (T23).

## Contracts touched
None to the sim contracts.

## Ports
Dev server `5121` (`npm run dev -- --port 5121`), always with `?mute` on the URL. E2E: `E2E_PORT=5171 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
