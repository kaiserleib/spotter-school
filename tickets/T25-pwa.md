# T25 — PWA, icon, README and deploy check
Status: todo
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
- [ ] The icon reads at 48 px (say in Notes what you saw)
- [ ] A production build runs offline after one online load (say how you checked)
- [ ] build, test, lint pass; committed

## Out of scope
Native projects, store screenshots, anything at stage 7.

## Contracts touched
None.

## Ports
Dev server `5125` (`npm run dev -- --port 5125`), always with `?mute` on the URL. E2E: `E2E_PORT=5175 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
