# T04 — Save data: profiles, memory, progress, streak
Status: todo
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
- [ ] A save written by this code loads back identical
- [ ] `?save=mid` and `?save=all` boot without errors (the screens are still stubs: check the title)
- [ ] build, test, lint pass; committed

## Out of scope
The screens that show any of this (T21, T22, T23). The scheduler (T03).

## Contracts touched
None to the sim contracts. `src/meta/index.ts`'s exports are the API later tickets use: list them in Notes.

## Ports
Dev server `5104` (`npm run dev -- --port 5104`), always with `?mute` on the URL. E2E: `E2E_PORT=5154 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
