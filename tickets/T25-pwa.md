# T25 — PWA, icon, README and deploy check
Status: done
Wave: 5 · Depends on: T24 · Blocks: —

## Goal
Everything the public web build needs besides the app: the real icon, the manifest and page text, offline play, the README, the store listing draft and a privacy page that is true.

## Owns
`tools/pwa/**`, `public/**`, `index.html`, `README.md`, `store/listing.md`, `tests/pwa.test.ts`, `tools/sections/appicon.ts`, `docs/mobile.md`, `.github/workflows/**`

Everything else is read-only. This ticket's file (`tickets/T25-pwa.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/art-direction.md` → "App icon". `docs/mobile.md`. `docs/brief.md` (the pitch, for the listing). `tools/pwa/icons.ts` (the stand-in `renderScene`), `tests/pwa.test.ts`. `../book-smart-blackjack``/tickets/T22-pwa-deploy.md`, `/tools/pwa/`, `/README.md`, `/store/listing.md`, `/public/privacy.html`: the same job on the sibling. `tickets/WAVE5-NOTES.md`.

## Requirements
1. The icon per "App icon", composed in `renderScene()` from the app's sprites and simple pixel shapes (the reticle here is pixel art: it is an icon), with the maskable variant. A gallery section showing it at 512, 192, 64 and 48 px.
2. `public/manifest.webmanifest`, `index.html`: name, short name (12 characters or fewer), a description that says what the app is (a ballistic calculator and trainer; not "arcade", not "game"), categories `education`, `sports`, `utilities`; theme and background colours from `game.config.json`.
3. Offline: the service worker precaches everything the app needs; verify with the scaffold's offline check if it has one (`tools/pwa/offline-check.mjs` in the sibling: port it if missing).
4. `public/privacy.html`: true for this app: no accounts, no ads, no tracking, the rifle profiles and progress stored only on the device. Keep the contact address that stamping wrote.
5. `README.md`: what it is, the live URL, a screenshot-free feature list, how to run and test, the layout, a plain statement that the ballistic numbers are a starting point to confirm on a range. `store/listing.md`: a DRAFT listing (name, subtitle, description, keywords, category Education or Sports, age-rating notes: no violence toward people or animals, depicts target shooting at steel; what is collected: nothing).
6. `tests/pwa.test.ts`: update the expectations (names, description wording, icon pixel variety) so they pass for this app; add a check that the tracked files hold no private values (no email-shaped strings outside `public/privacy.html`, no team id).
7. Confirm `.github/workflows/pages.yml` builds and publishes as it stands; add the sibling's browser-test workflow (`e2e.yml`) so the Playwright suite runs on pushes.

## Tests
`tests/pwa.test.ts` passes. The offline check passes against a production build (`npm run build && npm run preview`).

## Acceptance criteria
- [x] The icon reads at 48 px (say in Notes what you saw)
- [x] A production build runs offline after one online load (say how you checked)
- [x] build, test, lint pass; committed

## Out of scope
Native projects, store screenshots, anything at stage 7.

## Contracts touched
None.

## Ports
Dev server `5125` (`npm run dev -- --port 5125`), always with `?mute` on the URL. E2E: `E2E_PORT=5175 npm run e2e`.

## Contract changes
No contract file changed. Outside **Owns** as the ticket lists it:

- `tools/audio.ts` (named as T25's in `WAVE5-NOTES.md`): honours `?mute`. Two lines after `installAudio()`, and the Mute button shows the state it starts in.
- New file `tools/pwa/offline-check.mjs` (inside `tools/pwa/**`).

## Notes

### What was built
- **The icon** (`tools/pwa/icons.ts` → `renderScene`): the scope's picture as a disc on the theme colour, with a two-pixel tube wall. Inside it: six flat bands of dawn sky (`SKY.dark` down to `GOLD.hot` at the horizon), `SAGE` hills, `SAND` ground, and `plate_ipsc` on a post at two art pixels per sprite pixel (20 × 32). Over that a pixel mil-tree reticle in `INK`: a full cross, a mark every 4 px (alternately long and short), and three rows of wind dots widening below the centre. In front of the scope's bottom edge, Mirage front-on: the boonie hat's crown and brim in the `SAND` ramp, his face in the `SHELL` ramp down to the bottom edge, two half-lidded eyes. Exports `ICON_BACKDROP_AT` and `ICON_ART_AT` (scene pixels the tests sample).
- **Maskable:** the same scene inset 8 art pixels a side. The corners are the theme colour. Mirage's face runs on through the bottom margin and widens into the shell's rim, so a mask cuts him off instead of the scene's edge leaving a floating head.
- **Gallery:** `tools/sections/appicon.ts`, "App icon": square at 512, 192, 64 and 48 px at real size; maskable whole, and under a circular mask at 192 and 48 px.
- **Manifest and page:** short name `Spotter` (7 characters), one description shared by the manifest and `index.html`'s new `<meta name="description">`, categories `education`, `sports`, `utilities`; `apple-mobile-web-app-title` is the short name. Colours were already `themeColor`.
- **`tools/pwa/offline-check.mjs`**, ported from the sibling (`node tools/pwa/offline-check.mjs [--shots dir]`, after a build; `PORT` defaults to 5125). It copies `dist/` under a temp folder named for the slug, serves the parent, and in headless Chromium checks: the app draws from `/spotter-school/`; no request leaves the sub-path; the worker's scope is the sub-path and there is one cache; all 12 precached files exist in `dist/` and are in the cache; every asset `index.html` links is precached; with `context.setOffline(true)` a reload and a `?seed=` navigation both draw and the server sees nothing but the browser's own `sw.js` update check; the manifest and an icon are served offline; five presses of Enter each change the picture (a new player's onboarding, the title, the course, into the first string); after one more offline reload the save is in local storage; no console error, warning, failed request or 4xx.
- **`public/privacy.html`:** says what is stored (rifle, load and scope profiles, each item's strength and due date, course progress, patches, XP, streak, the cold-bore record, settings), that printing goes to the device's own dialog, that nothing can be bought, and that the web version keeps a copy of its own files for offline use. In the app's colours. The contact line is untouched. The effective date is today's.
- **`README.md`**, **`store/listing.md`** (DRAFT), **`docs/mobile.md`** (the icon line and an "Offline check" bullet), **`.github/workflows/e2e.yml`**.
- **`tests/pwa.test.ts`:** short name length; the description says "ballistic calculator" and "trainer" and not "arcade", "game" or "template", and matches the page; the categories; pixel variety at 64 and 48 px and the palette colours that must appear; every square corner is the theme colour; the maskable scene equals the square scene pixel for pixel inside the margin; the privacy page and README say what they must. **Private values:** every file in `git ls-files` except `package-lock.json` is read; an address-shaped string anywhere but `public/privacy.html` fails, a ten-character id beside "team id", `DEVELOPMENT_TEAM`, `APPLE_TEAM_ID` or `teamID` fails anywhere, and the privacy page must hold exactly one distinct address. The two patterns are first checked against samples assembled in the test, so the test file itself stays clean.

### Decisions
- **Mirage is drawn from shapes, not blitted.** His sprites are a side view of the whole tortoise behind his spotting scope; "hat and eyes peering over the bottom edge" needs him front-on, and two eyes are what read at 48 px. He is in his own ramps (`SAND` hat, `SHELL` skin, `PAPER.hot` and `INK` eyes). The plate is the real `plate_ipsc` sprite.
- **The scope is a disc on the theme colour** rather than the sky running to the icon's edges: it says "through a scope", it gives every icon the theme colour at its corners (so the maskable variant needs no special backdrop), and the dark surround is what the app itself shows around the scope.
- **The sky's darkest band is at the top** so the white plate has contrast against it; a pale sky behind the plate lost its head at 48 px.
- **Short name `Spotter`.** "Spotter School" is 14 characters. The test keeps the sibling's rule that the name starts with the short name.
- **The e2e workflow runs `npm run e2e` whole**, every project and spec in `e2e/playwright.config.ts`, so it is T26's suite whatever T26 names its projects. If T26 adds a perf project whose limits are a guess on a hosted runner, split it out as the sibling does (a `continue-on-error` step). It is a separate workflow from `pages.yml`, which does not wait for it.
- **Pages workflow unchanged.** It runs `npm ci`, lint, test and build, and uploads `dist/`; `node-version: 22` satisfies `engines` (`>=22.12`). The file is byte-identical to the sibling's, whose deploys with it are succeeding today (checked with `gh run list` on the sibling).
- **Category recommendation: Education, secondary Sports** (reasons in the listing).
- **Age rating:** the listing says what is depicted (steel plates; no people, animals or rifle shown) and which questions it bears on; it does not quote a rating, because the questionnaires decide that at stage 7.
- **The offline check plays by Enter and judges by the picture changing.** Production builds have no dev hooks. The screenshots are the evidence of where it got to.

### Verified
- `npm run build`, `npm run test` (63 files, 1088 passed), `npm run lint`, `E2E_PORT=5175 npm run e2e` (6 passed: the wave-4 smoke suite; T26's is not on this branch).
- `node tools/pwa/offline-check.mjs` against a fresh production build: every check passes. I read its screenshots: after the fifth Enter, offline, the first string is up ("200 YD. YOUR ELEVATION?", the scope, the card strip, the pad); after the last offline reload, the title screen with Mirage's line, so onboarding had been saved.
- **The icon at 48 px** (headless Chromium, the gallery's "App icon" section on port 5125 with `?mute`, and the 192 px icon scaled to 48 CSS px, read enlarged): a white plate with a head and shoulders in a round window, a black cross through it, blue sky above and sand below, a tan hat and a green face with two eyes at the bottom. The hash marks and wind dots survive as texture on the cross, not as countable marks. At 192 and 512 px everything is distinct. The maskable icon under a circular mask keeps the whole scope, the hat and both eyes.
- `/tools/audio.html?mute` starts muted (the Mute button is lit); without the flag it does not. No console errors on either page or the gallery.
- `git grep` over the tree: the only address is the contact line in `public/privacy.html`; no team id. No added line in `git log --all -p` puts a ten-character id beside the word "team", and `game.config.json` never had an `appleTeamId` key.

### Not verified
- Nothing was installed as a PWA and nothing ran on a phone or in Safari. Offline was checked in headless Chromium only, against a local static server, not GitHub Pages.
- The two workflows were read, not run: this branch is not pushed. `e2e.yml` has never run against this repository.
- The native launcher icons and splashes (`CAP_ASSETS=1`) were not generated or looked at: there is no `ios/` or `android/` folder.
- The store rules in the listing (categories, how each store treats depictions of target shooting) are from general knowledge, not checked against the stores' current pages.
- Printing was not exercised; the privacy page's sentence about it follows `src/print` (it builds a page and calls the browser's print).

### Follow-ups
- **Coordinator, before the repository is public:** `tickets/README.md` rule 11 holds this machine's home-directory path (the Node path), which names the local user. It is outside this ticket's files, and the private-values test does not look for paths. Commit metadata also carries the author's name and address, as any public repository's does.
- **Stage 7:** `tools/release/asc-listing.mjs` still sets Games → Action / Casual and declares `gunsOrOtherWeapons: 'NONE'`; both need changing before it is run. `tools/release/screenshots.mjs` still has the scaffold's shot list.
- **T26 / coordinator:** once T26's suite is merged, check its project names against `e2e.yml` (it runs them all) and that the whole run fits the job's 30-minute timeout with room to spare.
- `docs/mobile.md` → "Device QA checklist" still has the scaffold's "stick near the edges" line; this app has no stick. Left for stage 6 or 7 along with the checklist itself.
- `package.json` is still version `0.1.0`.
- **Factory:** `tools/audio.ts` in the template ignores `?mute`; the two-line fix here is worth taking back. The template's privacy page says "game" throughout and has a Purchases section that is untrue for a free app.
