# Wave 5 notes

Waves 1 to 4 are merged; build, test (1084), lint and e2e pass on `main`. Read `tickets/T24-integration.md` → Notes and Contract changes: it lists the dev hooks (`__game.keys()`, `__game.scope()`, `__game.drive()`), the e2e helpers (`tapKey`, `tapEntry`, `waitForAsk`) and the follow-ups addressed to T25 and T26.

- T25 and T26 run at the same time. T25 owns `tools/pwa/**`, `public/**`, `index.html`, `README.md`, `store/listing.md`, `tests/pwa.test.ts`, `.github/workflows/**`, `tools/audio.ts`; T26 owns `e2e/**`. Don't cross.
- T25: `tools/audio.ts` ignores `?mute`; make it honour it. The icon stand-in in `tools/pwa/icons.ts` uses `plate_ipsc`.
- T25: the repo will be public at `github.com/kaiserleib/spotter-school`, live at `https://kaiserleib.github.io/spotter-school/`. Nothing private may be tracked: no team id, and the contact address only where stamping put it (`public/privacy.html`).
- T25: if you add an e2e workflow, T26's suite must be what it runs; keep it non-blocking for the Pages deploy (a separate workflow).
- T26: the suite must pass with the production base path too if the config supports it; keep the whole suite under 4 minutes.
- Look with the repo's Playwright in headless Chromium against `http://127.0.0.1:<port>`, `?mute` always; no `--host`; stop the dev server before `npm run e2e`.
