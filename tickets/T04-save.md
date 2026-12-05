# T04 — Save data: profiles, memory, progress, streak
Status: done
Wave: 1 · Depends on: T00 · Blocks: T21, T22, T23

## Goal
Everything that persists: rifle profiles, the memory (with the per-rifle items shelved by profile), string completions and patches, XP, streak, Cold Bore and Match records, and the functions the screens use to read and change them.

## Owns
`src/meta/**`, `src/ui/debugSaves.ts`, `src/debug/flags.ts` (only to add the `mid` debug save id)

Everything else is read-only. This ticket's file (`tickets/T04-save.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "The rifle and the scope", "Spaced repetition" (the last paragraph), "Strings" (unlocks, Cold Bore, the Match), "Scoring and meta". `src/meta/` as it stands (the scaffold's save: `schema.ts`, `save.ts`, `index.ts`, with tests). `src/game/lesson/index.ts` (`LessonSummary`). `src/sim/world.ts` (`createMemory`, `copyMemory`, `copyRifle`). `src/content/loads.ts` (`MAX_PROFILES`, `FIELD_LIMITS`, the defaults), `src/content/items.ts` (`perRifle`). **Port from** `../book-smart-blackjack``/src/meta/` (`schema.ts`, `progress.ts`, `day.ts`, `index.ts` and their tests): the same shape of problem (memory arrays, lesson records, streak by day number, normalizing every field on load).

## Requirements
1. Schema version 1 as listed under "Scoring and meta". Every field normalized on load with a default, numbers clamped, arrays padded or cut to `ITEM_COUNT`, rifle fields clamped to `FIELD_LIMITS`, a scope whose pattern doesn't match its unit repaired to the unit's first pattern. A save with no profiles gets `DEFAULT_RIFLE` as profile 0 and `onboarded: false`.
2. Profiles: `profiles(): readonly (Rifle | null)[]` (length 3), `activeIndex()`, `activeRifle(): Rifle`, `setActive(i)`, `saveProfile(i, rifle)`, `deleteProfile(i)` (never the last one), `ballisticsChanged(a, b)` (mv, bc, drag, sight height, zero, temp, airBy, pressure, altitude, humidity: not the name, weight or scope), `convertRifle(rifle, system)` (unit conversion rounded to each field's decimals). `saveProfile` on the active profile with changed ballistics resets that profile's per-rifle items (strength, due, seen, wrong → 0). `setActive` shelves the old profile's per-rifle items and loads the new one's.
3. `getMemory(): Memory` (the active view, a copy) and `recordLesson(summary: LessonSummary, memory: Memory, today: number): LessonResult`: stores the memory, adds XP, marks the string finished (and its best hits), awards the patch for a passed Qualification (or a clean Match stage), updates streak, Cold Bore (`summary.coldBore`), Match records and totals, and returns what the results screen shows: `{ xp, totalXp, rankBefore, rankAfter, patch: string | null, streak, streakExtended, firstOfDay, unlocked: string[] }`. Keep the scaffold's `recordRun` only if something still calls it; otherwise remove it and fix the caller list in Notes.
4. Queries: `isUnlocked(lessonId)`, `isFinished(lessonId)`, `hasPatch(unit)`, `passedUnits(): number[]`, `coldBoreUnlocked()`, `streak()` (0 if a day was missed), `daysAway(today)`, `rank()`, `totals()`, `isOnboarded()`, `completeOnboarding()`, `resetProgress()` (keeps settings and profiles, per the design).
5. `dayNumber()` stays in `src/meta/day.ts` (local days since the epoch).
6. Debug saves in `src/ui/debugSaves.ts`: `fresh` (not onboarded), `mid` (onboarded, units 1 to 4 passed, a spread of strengths, a 5-day streak), `all` (everything passed, every item at 5). Add `mid` to the flag's accepted values.

## Tests
Port and adapt the sibling's tests: normalizing garbage, round-trip, profile save / switch / shelve / reset-on-ballistics-change (reading and clock memory untouched), conversion there and back within rounding, unlock chain across units and inside a unit, patch on a passed Qualification only, streak across days (same day, next day, a gap), Cold Bore record, Match records, `resetProgress`, each debug save loads and passes its own invariants.

## Acceptance criteria
- [x] A save written by this code loads back identical
- [x] `?save=mid` and `?save=all` boot without errors (the screens are still stubs: check the title)
- [x] build, test, lint pass; committed

## Out of scope
The screens that show any of this (T21, T22, T23). The scheduler (T03).

## Contracts touched
None to the sim contracts. `src/meta/index.ts`'s exports are the API later tickets use: list them in Notes.

## Ports
Dev server `5104` (`npm run dev -- --port 5104`), always with `?mute` on the URL. E2E: `E2E_PORT=5154 npm run e2e`.

## Contract changes
None to the sim contracts, and nothing outside the Owns paths was edited.

- `src/debug/flags.ts`: `DebugSaveId` is now `'fresh' | 'mid' | 'all'` and `?save=mid` is accepted (as the ticket asks).
- `debugSave(id, today = dayNumber())` gained an optional second argument, so tests and captures can pin the day.
- `resetSave()` changed meaning: it used to wipe settings too; it is now `resetProgress()` stored at once (settings and profiles kept, per the design). Its only caller is `SettingsOverlay`'s RESET PROGRESS, which wants exactly that.
- `SaveData.stats.runs` (scaffold placeholder) is gone; nothing outside `src/meta` read it.

## Notes

### The API (`src/meta/index.ts`)

Everything is synchronous and works before `loadSave()` (on an in-memory default save).

**Store** (unchanged from the scaffold): `loadSave()`, `useMemorySave(save?)`, `getSave()`, `onSaveChange(fn)`, `flushSave()`, `resetSaveForTests()`, `getSettings()`, `updateSettings(patch)`, `SaveStore`, `SAVE_KEY`, `CORRUPT_BACKUP_KEY`, `SAVE_DEBOUNCE_MS`, `dayNumber(now?)`.

**Profiles**
- `profiles(): readonly (Rifle | null)[]` (length 3), `activeIndex()`, `activeRifle(): Rifle` (a copy).
- `setActive(i)`: shelves the old profile's per-rifle items, loads the new one's. No effect on an empty slot.
- `saveProfile(i, rifle): boolean`: repairs the rifle to `FIELD_LIMITS` and writes it. Returns `true` when it replaced a profile whose ballistics changed, in which case that profile's per-rifle items were reset. Filling an empty slot does not make it active (call `setActive`).
- `deleteProfile(i): boolean`: `false` (and nothing happens) for the last profile or an empty slot. Deleting the active profile makes the first other one active.
- `profileHasMemory(i = active): boolean`: any per-rifle item of that profile has been seen. For T22's "ask first" confirm: `ballisticsChanged(old, draft) && profileHasMemory()`.
- `ballisticsChanged(a, b)`, `convertRifle(rifle, system)`, `normalizeRifle(v, fallbackName?)`, `normalizeScope(v)`, `clampField(system, field, v)`, `RIFLE_NUMBER_FIELDS`, `RifleNumberField`, `RIFLE_NAME_MAX` (24).

**Memory and strings**
- `getMemory(): Memory` (a copy of the active view).
- `recordLesson(summary, memory, today): LessonResult`, where `LessonResult` is `{ xp, bonus, totalXp, rankBefore, rankAfter, patch, streak, streakExtended, firstOfDay, unlocked, firstTimeDone, newBest }`.
  - `xp` is everything this string added to the save: `summary.xp` plus `bonus`. `bonus` is only `XP.firstOfDay` (10 or 0): T20 puts every other bonus into `run.score` itself.
  - `rankBefore` / `rankAfter` are indexes into `RANKS`. `patch` is a unit id (`'u3'`, `'u10'`) or null, so the sprite is `patch_${patch}`. `unlocked` is lesson ids in course order, and can include `coldbore` and `match`.
  - `firstTimeDone` and `newBest` are additions to the shape the ticket lists.
- `recordRun(score): RunResult`: **kept**, scaffold leftover. Callers: `src/scenes/GameScene.ts` (calls it on `runOver`), `src/scenes/flow.ts` (the `RunResult` type), and `src/scenes/TitleScene.ts` and `src/ui/ui.test.ts` read `progress.highScore`, which it writes. T21 replaces all of these with `recordLesson`; then delete `recordRun`, `RunResult` and `Progress.highScore` (and the two `highScore` lines in `src/meta/save.test.ts` need another field, e.g. `progress.xp`).

**Queries**: `isUnlocked(lessonId)`, `isFinished(lessonId)`, `bestHits(lessonId)`, `hasPatch(unit)`, `passedUnits(): number[]`, `coldBoreUnlocked()`, `streak(today = dayNumber())`, `coldBoreRun(today = dayNumber())`, `daysAway(today)`, `totalXp()`, `rank()` (index into `RANKS`), `totals()` (`{ shots, hits, strings }`), `isOnboarded()`, `completeOnboarding()`, `resetProgress()`, `resetSave()` (the same, stored at once).

**Pure versions** (a save in, a save or value out; in `progress.ts`, for models and tests that hold a save rather than the store): `applyLesson`, `lessonUnlocked`, `lessonFinished`, `currentStreak`, `currentColdBoreRun`, `daysSince`, `hasRifleMemory`, `withProfile`, `withActive`, `withoutProfile`, `withProgressReset`.

**Schema** (`schema.ts`): `SaveData`, `Settings`, `Progress`, `Streak`, `ColdBoreRecord`, `MatchRecord`, `SaveStats`, `createDefaultSave`, `normalize`, `normalizeSettings`, `normalizeMemory`, `normalizeShelf`, `normalizeProgress`, `parseSave`, `serializeSave`, `SaveFormatError`, `SAVE_VERSION`, `DEFAULT_SETTINGS`, `COURSE_LESSON_IDS`, `BEST_LESSON_IDS`, `TEST_UNITS`, `PATCH_UNITS`, `PER_RIFLE_ITEMS`.

### The shape of the save

```
version 1
settings   { musicVolume, sfxVolume, haptics, stickOpacity, stickRadiusScale }
profiles   (Rifle | null)[3]      active: index of a filled slot
memory     Memory (84)            the active profile's view
shelves    Memory[3]              inactive profiles' per-rifle items; zeros elsewhere
progress   { lessons: string[], best: { [lessonId]: hits }, patches: number[], xp, highScore }
streak     { current, best, lastDay }
coldBore   { lastDay, hit, run, best }
match      { stages, bestStage, bestStreak }
stats      { shots, hits, strings }
onboarded  boolean
```

Stats screen (T23) reads the records straight from `getSave()`: `streak.best`, `coldBore.best`, `match`, with `streak()` and `coldBoreRun()` for the current runs.

### Calls made (the user was away)

- **`streak()` and `coldBoreRun()` take an optional `today`.** They need a day to know whether one was missed; the default is the device's `dayNumber()`. Screens that honour `?day=` must pass `dayNumber() + flags.day` (meta does not import `src/debug`).
- **`daysAway(today)` is 0 for a player who has never finished a string**, so the title's guilt line (`≥ 2`) never fires for a new player.
- **`ballisticsChanged` also compares `system`.** The ticket's list doesn't name it, but 600 metres is not 600 yards, and a conversion changes the other numbers anyway. It compares both `pressure` and `altitude` whatever `airBy` says, as the ticket lists them, so editing the unused one still counts as a change. If that reset annoys in T22, compare only the one `airBy` points at.
- **A ballistics change on an inactive profile clears its shelf** (the ticket only speaks of the active one; the same reasoning applies).
- **`resetProgress()` keeps `onboarded` and the active index** along with settings and profiles: the rifle onboarding asks for is still there.
- **A string that was not completed** (cease-fire, quit) keeps its memory, XP, shot totals, cold-bore shot and Match records, but gets no completion, no best hits, no streak and no first-of-day bonus.
- **Unit 10's patch** is awarded when `summary.bestStage ≥ STAGE.shots` in the Match, even if the Match was then quit. The patch and `match.bestStage` are kept consistent on load, like a finished Qualification and its patch.
- **`passedUnits()` is the patch list**, so it includes 10 after a clean Match stage. Unit 10's items are unit 9's, so Cold Bore's pool is the same either way.
- **Cold Bore**: only the first string of the day with a non-null `summary.coldBore` counts; the run grows on consecutive days hit, a miss sets it to 0, a skipped day restarts it. It is never in `progress.lessons` but keeps a best in `progress.best.coldbore` and extends the streak when completed.
- **Best hits** are capped at the string's target on load (12 / 15); Cold Bore and the Match are not capped.
- **Settings still carry `stickOpacity` and `stickRadiusScale`**, although the design lists only music, sfx and haptics: `src/ui/settings.ts`, `SettingsOverlay` and `src/input` read them and are outside this ticket. T21's settings screen can drop the slider; then remove the two fields here.
- **A profile slot that is not an object loads as empty; a profile with no scope gets the default scope** (mil, first focal plane, MIL TREE); a scope whose pattern belongs to the other unit gets its unit's first pattern (MIL-DOT / MOA HASH).
- **Names** are trimmed and cut to 24 characters; an empty one becomes `RIFLE n`.
- **Conversion** uses 0.3048 m/ft, 0.9144 m/yd, 2.54 cm/in, 33.8639 hPa/inHg, rounds to the target field's decimals and clamps to its limits. BC, weight and humidity are unchanged. There and back is within one rounding step of each field, not exact (2710 fps → 826 m/s → 2710; 29.92 inHg → 1013 hPa → 29.91).
- Counts and day numbers are capped at 1e9 on load so a garbage value can't put `1e+308` in the JSON.

### Debug saves

`debugSave(id, today?)`: `fresh` is exactly `createDefaultSave()` (not onboarded). `mid`: onboarded, two profiles (the second with a little shelved memory), units 1 to 4 passed and `u5-open` finished, strengths 1 to 5 scattered over those units' items with some due today, 2600 XP (MARKSMAN), a 5-day streak whose last day is yesterday, a cold-bore run of 3. `all`: three profiles (the third metric, the second MOA / second focal plane), every string finished, all ten patches, every item at 5 and not due, 23000 XP, streak 12 today.

### Verified

- `npm run build`, `npm run test` (38 files, 352 tests), `npm run lint`: pass.
- `E2E_PORT=5154 npm run e2e`: 6 passed (the wave-0 smoke, which still goes through `recordRun`).
- In headless Chromium against the dev server on 5104: `/?mute&save=fresh`, `mid` and `all` each reach `TitleScene` with no console errors or warnings, the API reads back the crafted save, and `localStorage` stays empty.

### Not verified

- Nothing was looked at by eye: the title is still the scaffold's stub and shows none of this.
- Real numbers through a real solver: this ticket never asks the solver anything.

### Follow-ups

- Coordinator: `docs/tech-stack.md` still says `?save=fresh` / `?save=all` (add `mid`) and lists `recordRun` as the save API; `src/debug/flags.test.ts` has no case for `mid` (it is covered in `src/meta/index.test.ts`).
- T21: switch GameScene to `recordLesson`, then remove `recordRun`, `RunResult`, `Progress.highScore` and the stick settings (see above). Boot should send `!isOnboarded()` to onboarding; note `?save=fresh` is not onboarded.
- T22: `saveProfile` returns whether it reset; use `profileHasMemory()` for the confirm. A `+` tab is `saveProfile(i, activeRifle())` then `setActive(i)`: the copy starts with no per-rifle memory.
- T20 / T24: `summary.bestStage` must be the best stage's hits (8 for a clean one) for unit 10's patch to drop.
