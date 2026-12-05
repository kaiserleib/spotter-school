# T21 — Menus and flow: title, course, results, pause
Status: done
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
- [x] `npm run dev` (port 5121), `/?mute&save=mid`: title → course → a string → results → course works by touch and by keyboard; a finished string shows as finished; a passed Qualification unlocks the next unit (say in Notes what you saw)
- [x] `/?mute&save=fresh` goes to onboarding (still a stub: its BACK goes to the title)
- [x] `npm run e2e`'s smoke expectations may need the coordinator's update; say what fails and why (4 of 6 fail, as expected: see Notes)
- [x] build, test, lint pass; committed

## Out of scope
The rifle and onboarding screens (T22). The dope card and stats screens (T23).

## Contracts touched
None to the sim contracts.

## Ports
Dev server `5121` (`npm run dev -- --port 5121`), always with `?mute` on the URL. E2E: `E2E_PORT=5171 npm run e2e`.

## Contract changes
None to the sim contracts (`sim/types.ts`, `sim/world.ts`, `engine/events.ts`, `gfx/renderer.ts`, `game/module.ts`). Outside this ticket's Owns paths, all of it asked for by `WAVE3-NOTES.md` or additive:

- **`src/meta`** (the scaffold leftovers the wave notes hand to T21): removed `recordRun`, `RunResult`, `Progress.highScore`, `Settings.stickOpacity`, `Settings.stickRadiusScale`, `STICK_RADIUS_SCALE_MIN/MAX`. An old save that still has those fields loads fine: `normalize` drops them. Tests in `index.test.ts`, `save.test.ts`, `schema.test.ts` changed to match (`save.test.ts` uses `progress.xp` where it used `highScore`).
- **`src/ui/draw.ts`**: removed `SCAFFOLD_ACCENTS`, `SCAFFOLD_TEXT`, `BANDS_CYAN`, `BANDS_PINK` (nothing passes neon any more). `drawPanel` with `CYAN` / `PINK` / `VIOLET` would now border in that colour. `ui.test.ts` changed to match.
- **`src/ui/menuScene.ts`**: `sfx()` also accepts `'ui_select'` (additive).
- **`src/ui/settings.ts`**: the `stickOpacity` slider is gone (`SliderKey` is `musicVolume | sfxVolume`).
- **`src/ui/debugSaves.ts`**: the `highScore` line removed.
- **`src/content/mirage.ts`**: new export `TITLE_LINES` (`fresh`, `back`): Mirage's greeting on the title when there is nothing to scold. Additive; checked for width and characters in `src/scenes/titleModel.test.ts`, not in the content file's own test.
- **`src/main.ts`**: `setInputSettingsProvider(getSettings)` removed (the settings no longer carry the stick fields; `src/input` keeps its own defaults, and this app draws no stick).
- **`docs/tech-stack.md`**: `?save=mid`, `recordLesson`, `cmdForKeyIn`, the scene list, the `flow` routes on `__scene.flow`, and a note that course items scrolled out of view report y = -1000.
- **`flow`**: `flow.settings(data?)` takes `{ inRun }`; `flow.results(data)` takes `ResultsData` = `ResultsInput` (`summary`, `result`, `misses`, `system`) + `launch`. New export `today()` (`dayNumber() + flags.day`): T22 and T23 should use it for `streak(today())` and friends.
- **New files**: `src/scenes/courseModel.ts`, `src/scenes/titleModel.ts` (the pure models and their tests), `src/ui/results.test.ts`.

## Notes

### What was built
- **Boot**: `?lesson=` / `?t=` / `?sandbox` launch a string; otherwise `flow.onboarding()` when `!isOnboarded()`, else the title. `?save=` saves are built for `today()`, so `?day=` shifts them too.
- **Title**: backdrop, logo, `mirage_big` on a strip of ground with a typed bubble, the streak with `icon_flame` (dim at 0) and the rank with XP, PLAY (gold, full width) over RIFLE / DOPE CARD and STATS / SETTINGS. The line is picked once per visit and again only if its kind changes (a reset).
- **Course**: the active rifle's name as a row at the top (`rifle` → `flow.rifle()`), Cold Bore (`coldbore`, with `N DUE`, gold while anything is due) once unit 1's patch is earned, ten unit cards (patch grey until earned, title dimmed while the unit is locked, `OPEN` / `PEEK` / `QUAL`; unit 10 is one `THE MATCH` button, id `match`), BACK. Locked strings are in the menu (dimmed, `icon_lock`); tapping one shakes its card. Drag to scroll with a short coast; arrows move by card and scroll it into view. Focus on entry is the first string that can be started and never was finished (Cold Bore once the whole course is finished).
- **GameScene**: `rifle: activeRifle()`, `memory: getMemory()`, `today()`, and `coldBoreSpec(memory, passedUnits(), today)` for Cold Bore. Keys go through `cmdForKeyIn`. `runOver` records with `recordLesson(summarize(w, victory), w.memory, today)` at once; the sim keeps stepping for `TIMING.overVictory` / `overCeaseFire` and then the results open. `quit()`, `restart()`, `endMatch()` for the pause menu.
- **Results**: title by outcome (STRING DONE, QUALIFIED, CEASE FIRE with an orange border, MATCH OVER, COLD BORE), hits of shots, XP counting up with its bonus lines, items promoted, the rank with a bar toward the next (RANK UP blinks), the streak (+1 when it grew), the patch falling into its row (`drawPatchDrop`, `sfx patch` as it stamps), what was unlocked by name, each miss (plate icon or a cross, what was asked, said > was, or OUT OF TIME), `mirage_idle` with a closing line, CONTINUE (→ course) and RETRY.
- **Pause**: RESUME, RESTART, SETTINGS, QUIT; in the Match END MATCH (`end`) sits above QUIT. **Settings**: music, sfx, haptics, PRIVACY POLICY, RESET PROGRESS with a confirm, the version.
- **Gallery → Menus**: title (new player, mid, five days away, tall phone), course (fresh, mid, all), results (a pass with a patch, a cease-fire with misses; both restart every 8 s so the drop can be watched), pause, pause in the Match, settings.

### Calls made (the user was away)
- **Mirage's greeting needed lines.** The content had `guilt` but nothing for a player who is not being scolded, so `TITLE_LINES` was added to `src/content/mirage.ts`: three for a player who has never finished a string, four for one who was here today or yesterday.
- **The title's buttons are one wide and two rows of two**, not five in a column: five 24 px rows under the logo, Mirage and the streak did not leave the range in view at 400 px.
- **QUIT with nothing shot records nothing.** With at least one shot it is `recordLesson(summarize(w, false), …)` as the ticket says. RESTART does the same before relaunching.
- **END MATCH with nothing shot quits instead** (a Match "finished" at 0 shots would extend the streak for nothing). Otherwise it calls `cashOut` and the results follow. In the Match both END MATCH and QUIT are offered: QUIT keeps what was learned without counting the string as finished.
- **No RESET PROGRESS from a string's pause menu.** The string's working memory would be written straight back over the reset when it ended. It is offered from the title's settings only.
- **Bonus lines are worked out on the results screen, not reported by the director.** `LessonResult.bonus` is only the first-of-day 10; the director folds the others into `summary.xp`. The screen derives DONE 20, QUALIFIED 50, NO MISSES 30 (12 shots or more) and COLD BORE HIT 15 from the summary and `content/xp.ts`, and shows them only if they fit inside `summary.xp`; otherwise only FIRST TODAY. Under the wave-0 stub (0 XP) that is what shows. **The Match's clean-stage bonus (40 each) is not listed**: the summary does not say how many stages were clean. T24: if the director's bonuses differ from the design's rules, add the parts to `LessonSummary` and read them here (`bonusLines` in `src/ui/results.ts`).
- **A plain finished string closes on one of Mirage's `praise` lines** (not "IMPACT."): every `pass` line is about qualifying. Cold Bore closes on `coldHit` / `coldMiss`.
- **Miss rows are 17 px**, so the 16 px plate icon fits; when the screen is short the list is cut first and its heading says `+N MORE`. Said and was drop to the small font when the three don't fit on a line.
- **`QUAL`** is the Qualification's label on the course: three buttons share 228 px.

### What I saw (headless Chromium, 390×780 touch, dev server on 5121)
- `/?mute&save=mid` by touch: title (items `play,rifle,card,stats,settings`) → PLAY → course with `u5-peek` focused → tap it → 12 taps on the pad (the stub director counts each) → STRING DONE results → CONTINUE → course: `u5-peek` ticked, `u5-test` open; the save had `isFinished('u5-peek')`, streak 5 → 6, XP +10 (first of the day).
- The same by keyboard: Enter, Enter, Space ×12, Enter, then Enter on `u5-test` (focused by itself), Escape → pause → Escape, Space ×15 → QUALIFIED with unit 5's patch dropping in and "UNLOCKED UNIT 6: THE CLOCK" → Enter → course: patch 5 earned, `u6-open` open.
- `/?mute&save=fresh` → `OnboardingScene`; BACK → title with a `fresh` greeting.
- Settings from the title: RESET PROGRESS → confirm → YES: XP 0, patches gone, still onboarded, rifles kept; the title's line changed to a new player's.
- The Match (`?save=all`): pause has `resume,restart,settings,end,quit`; END MATCH after 3 shots → MATCH OVER, 3 shots and one more string in the totals; RETRY relaunches the Match at 0. QUIT after 2 shots: +2 shots, no string counted.
- Cold Bore from the course (`mid`): spec `coldbore`, 8 items, target 8, the active rifle. RESTART from pause relaunches it.
- A tap on a locked string stays on the course; a touch drag scrolls the list; the rifle row opens `RifleScene`.
- No console errors or warnings in any of it, or on the gallery page.

### e2e
`E2E_PORT=5171 npm run e2e`: **2 passed, 4 failed** (two tests × two devices), all from the new flow, none from a fault:
- `boots to the title without errors` (`/?mute`): a browser with no stored save is not onboarded, so boot goes to `OnboardingScene`. Expect that scene, or use `?save=mid`.
- `title to a lesson: taps count, pause and resume` (`?save=fresh`): the same, and PLAY now opens the course, not a string. With `?save=mid`: `tapItem('TitleScene', 'play')`, `tapItem('CourseScene', 'u5-peek')` (focused and on screen on entry), and expect `lesson` `u5-peek`.
- `?lesson= and ?t= jump into a lesson; …RETRY starts over` passes on both devices.

### Not verified
- Anything with the real director (T20): real XP and bonus lines, real misses with the mirage module's texts in the list, a real cease-fire reaching the results (the gallery shows a crafted one), the Match's stages. The flow was driven with the stub, where every press is a hit.
- Sound: every run was muted. The patch stamp's timing against the drop was not heard.
- Real devices, and buffer heights between 400 and 520 other than the gallery's 400 and 520 title.
- The onboarding, rifle, card and stats screens are still stubs on this branch: only that the routes reach them.

### Follow-ups
- **Coordinator / T26**: update `e2e/smoke.spec.ts` as above. Course items scrolled out of the list report y = -1000 in `__scene.items()`: press ArrowDown to focus one (the list scrolls to it) before `tapItem`.
- **T22**: onboarding's DONE should call `completeOnboarding()` and then `flow.title()`. Use `today()` from `flow.ts`.
- **T24**: check the bonus lines against the real director; the clean-stage bonus is not itemised. `summary.bestStage` must be 8 for unit 10's patch to drop on the results.
- **T24**: `src/input`'s stick code and `InputSettings` are now unreachable from the save; they can go with the rest of the scaffold's stick.
