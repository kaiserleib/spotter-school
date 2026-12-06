# Mobile: PWA, devices, Capacitor, store release

The same `dist/` runs in three places: a browser tab, an installed PWA, and the Capacitor shell for iOS and Android. Platform services (storage, haptics, lifecycle, orientation, store) sit behind `src/platform/platform.ts`.

- **Web/PWA:** `createWebPlatform()` uses localStorage, `navigator.vibrate`, `visibilitychange`/`pagehide`, and the Screen Orientation API.
- **Native:** `createCapacitorPlatform()` in `src/platform/capacitor/` uses Preferences, Haptics, `App.pause`/`resume`, ScreenOrientation and SystemBars.
- **Selection:** `main.ts` awaits `selectPlatform()` (`src/platform/select.ts`) before anything subscribes to the platform. It checks `window.Capacitor?.isNativePlatform()`, which the native shell injects before any page script runs, and only then `import()`s the Capacitor code. The web entry chunk never contains Capacitor; it lives in lazy chunks that are not precached.

**The game's identity lives in one place:** `game.config.json` (slug, name, bundle id, publisher, site, theme color). `src/config.ts` and `tools/release/config.mjs` read it. `package.json`, `capacitor.config.ts`, `index.html` and `public/manifest.webmanifest` repeat the values because their loaders can't import it; `tests/pwa.test.ts` fails if they drift.

## Testing on a phone over the LAN (fastest loop)

```sh
npm run dev            # vite --host: prints a http://192.168.x.y:5173 "Network" URL
```

1. Open the Network URL on the phone (same Wi-Fi). All dev flags work: `?mute`, `?debug`, `?god`, `?t=90`, `?sandbox`.
2. Debugging:
   - **iOS:** Settings → Safari → Advanced → Web Inspector, then on the Mac use Safari → Develop → *your iPhone*.
   - **Android:** enable USB debugging and open `chrome://inspect` on the desktop. This also gives you DevTools' Performance panel *on the real device*.
3. The dev server has no service worker (on purpose: HMR). To test the PWA, use a production build:

```sh
npm run build && npm run preview   # vite preview --host, port 4173
```

**Gotcha:** service workers and "Add to Home Screen" need a secure context. `localhost` counts; `http://192.168.x.y` does **not**. For a real install test on a phone, use one of:
- an HTTPS tunnel (`npx cloudflared tunnel --url http://localhost:4173`), or
- any static host (`dist/` is fully relative, `base: './'`, so it works from a sub-path such as GitHub Pages).
- **Android only:** USB port-forwarding in `chrome://inspect` → Port forwarding `4173 → localhost:4173`, then open `http://localhost:4173` on the phone.

## PWA

- **Manifest:** `public/manifest.webmanifest`. Display is `fullscreen` (falling back to `standalone`), orientation `portrait`, and the background and theme colors are `themeColor`.
- **iOS meta** in `index.html`: `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`, an opaque 180 px `apple-touch-icon`, `viewport-fit=cover` with zoom disabled. The game sits inside `env(safe-area-inset-*)` (`engine/display.ts` measures them with a probe element and letterboxes inside them).
- **Icons are rendered from the game's sprites in code** (`tools/pwa/icons.ts`, the PNG encoder in `tools/pwa/png.ts`). No image files are committed. Web set: 192 and 512 "any", 512 maskable (art inside the 80% safe zone), the 180 apple-touch-icon and a 32 px favicon. The dev server serves them from memory, and the build emits them. The scene (`renderScene()`) is the scope's view of a white IPSC plate under a pixel mil-tree reticle at dawn, with Mirage's hat and eyes over the bottom edge; the gallery's "App icon" section shows it at 512, 192, 64 and 48 px.
- **Service worker:** hand-written, about 50 lines (`tools/pwa/sw.js`); the build plugin (`tools/pwa/plugin.ts`) prepends the precache list.
  - **Precache list:** the `main` entry chunk, its static imports and CSS, `index.html`, the manifest and the icons. The dev tool pages and the lazy Capacitor chunks are left out.
  - **Versioning:** the cache name is a hash of the file list, the unhashed files' contents and the worker source. A new deploy installs a new worker, which calls `skipWaiting` and `clients.claim`, then deletes the old caches. The *next* launch runs the new version.
  - **Navigations** with any query string (`?seed=…`) are served from the cached `index.html`.
  - Lookups use `ignoreVary`: module scripts are CORS requests carrying an `Origin` header, so a server that sends `Vary: Origin` would otherwise never match and the game would boot to a black screen offline.
  - Registration is skipped in dev and inside the native shell (`registerServiceWorker()` in `select.ts`).
- **Offline check:** `npm run build && node tools/pwa/offline-check.mjs [--shots <dir>]` serves `dist/` from a `/spotter-school/` sub-path as GitHub Pages does, loads it in headless Chromium, waits for the worker, turns the network off, reloads, and walks a new player through onboarding into the first string by keyboard. `PORT` picks the port (default 5125). It is not part of `npm run test` or the Pages workflow: it needs a build and a browser.

### Save durability on the web
The browser build keeps the save in `localStorage` (`spotter-school.save`, JSON, versioned by `SAVE_VERSION` in `src/meta/schema.ts`). It survives reloads, new tabs and new deploys. Things that can still lose it:
- **Safari / iOS (ITP):** script-writable storage is deleted after **7 days of Safari use without a visit** to the site. **Home-screen installs are exempt.** Tell iPhone players to install it.
- **Eviction under storage pressure** (all browsers). At boot the web build calls `navigator.storage.persist()` (`src/platform/web/persist.ts`, guarded, failures ignored).
- **Clearing site data / private windows.** Private windows fall back to an in-memory save for the session.

If the game has progress worth protecting on the web, port the export/import code screen: `../captain-blastroid/src/meta/transfer.ts` and `../captain-blastroid/src/ui/saveTransfer.ts`.

### Install
- **iOS Safari:** Share → Add to Home Screen. It launches without browser chrome.
- **Android Chrome:** ⋮ → Install app (or the install prompt). It launches fullscreen in portrait.

## Capacitor (iOS + Android)

`capacitor.config.ts`: `appId` (**permanent once a build is uploaded to a store**), `appName`, `webDir: dist`, SystemBars `hidden: true` with `insetsHandling: 'css'`, iOS `contentInset: 'never'`.

**The native projects are not in the scaffold.** `ios/` and `android/` are generated at store time and then committed:

```sh
npm run build
npx cap add ios && npx cap add android
CAP_ASSETS=1 npm run build              # re-renders every launcher icon + splash PNG in place
npx cap sync
```

Then make both portrait-only on phones:
- **iOS** (`ios/App/App/Info.plist`): `UISupportedInterfaceOrientations` portrait only, `UIStatusBarHidden`. For a universal app, leave `UISupportedInterfaceOrientations~ipad` with all four and do not set `UIRequiresFullScreen`: iPad rotates freely and the game letterboxes (App Review asks for it). Set the display name, version and build number.
- **Android** (`AndroidManifest.xml`): `android:screenOrientation="portrait"` on the activity. Set `versionCode` / `versionName` in `android/app/build.gradle`, and add the release `signingConfig` reading `RELEASE_*` from `android/local.properties` (see "Store release").

iOS uses Swift Package Manager (Capacitor 8 default; no CocoaPods needed). `CAP_ASSETS=1` rewrites the PNGs `cap add` created at their existing sizes (iOS AppIcon and splash imageset; Android mipmaps, adaptive foreground and `drawable*/splash.png`); the output is deterministic, so re-running it doesn't churn git.

### Everyday workflow
```sh
npm run build && npx cap sync          # copy dist/ + plugin config into both projects
npx cap run ios                         # pick a simulator/device
npx cap run android                     # pick an emulator/device
npx cap open ios | android              # open Xcode / Android Studio
```

### Native platform behaviour (`src/platform/capacitor/`)
| Service | Implementation |
|---|---|
| Storage | `@capacitor/preferences` (UserDefaults / SharedPreferences), because iOS can evict WKWebView localStorage. On first native launch, every `spotter-school.*` localStorage key is copied in once. Values already in Preferences win, and the marker key `spotter-school.migratedFromLocalStorage` records that it ran. |
| Haptics | `@capacitor/haptics` `impact({style: LIGHT/MEDIUM/HEAVY})`, rejections swallowed. Callers still check `settings.haptics`. |
| Lifecycle | `App` `pause`/`resume`. `pause` opens the pause menu in a run (`main.ts` → `GameScene.pauseNow`), pauses the loop, and flushes the save. `resume` resumes the loop without catch-up, and the pause menu stays up. |
| Orientation | `@capacitor/screen-orientation` `lock({orientation:'portrait'})`, with the native manifests as the real guarantee. |
| System bars | `SystemBars` (core in Capacitor 8) hidden at launch by config and again on every resume. |
| Android back | `App` `backButton` is mapped to a synthetic Esc: it pauses in a run and goes back in menus, instead of closing the app. |
| Store | `@capgo/native-purchases` behind `Platform.store` (`src/platform/capacitor/store.ts`): products, purchase, restore. Null on the web; `src/platform/web/devStore.ts` is a fake for dev. Nothing in the scaffold calls it yet (see "In-app purchases"). |

### Toolchain
| | Needs |
|---|---|
| Xcode | A current Xcode with an iOS simulator. Simulator build: `xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphonesimulator -destination 'platform=iOS Simulator,name=<device>' -derivedDataPath ios/DerivedData build`. |
| Android SDK | Android Studio, or the command-line tools with `sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"`. Set `ANDROID_HOME`, or put `sdk.dir=…` in `android/local.properties` (gitignored). |
| JDK | Capacitor 8 / AGP 8.13 need **JDK 21**, and Gradle 8.14 can't run on a JDK newer than 24 (Homebrew's `openjdk` is 27: "Unsupported class file major version 71"). `tools/release/android.sh` defaults to Homebrew's `openjdk@21` (`brew install openjdk@21`); set `JAVA_HOME` to override. |

Record what was actually built and run, and on what, in this file as you go: "builds" and "ran on a device" are different claims.

## Device QA checklist (needs real phones)
Fill in per game. Mark what was checked on a real device, what only in an emulator, and what not at all.

- ☐ No scroll/zoom/selection (`touch-action:none` on the canvas; `overscroll-behavior:none` and `user-select:none` on the body).
- ☐ Stick near the edges: the base is clamped 16 CSS px in (`STICK_EDGE_INSET_CSS`), clear of Android's back-swipe zone.
- ☐ Auto-pause on app switch; no catch-up burst on return.
- ☐ Notch / Dynamic Island / home indicator: HUD and stick clear of them.
- ☐ Audio unlocks on the first tap (iOS silent switch: Web Audio follows the ringer).
- ☐ Save survives an app kill.
- ☐ 10-minute battery/thermal session (`?debug` FPS after 10 min).
- ☐ PWA install and offline launch on iOS Safari and Android Chrome.
- ☐ iPad: rotates, letterboxes, tap targets still ≥ 44 pt.

## Performance

Budget: 60 fps on a 2021 mid-range Android phone. Measure with `?debug` (overlay) or `?perf` (`window.__perf()` only, see `docs/tech-stack.md` → "Dev hooks"). To add an automated check, port `../captain-blastroid/e2e/perf.spec.ts`: it launches the heaviest moments with `?t=…&god&perf&mute`, applies Chromium's CPU throttle (4× is DevTools' "mid-tier mobile") and asserts on `window.__perf().run`.

| Scenario | Entities | Sim avg / max | Render avg / max | FPS |
|---|---|---|---|---|
| *(fill in: the heaviest moments, on what hardware, at what throttle)* | | | | |

If frame time exceeds 16 ms on a device, in order: cap the particle budget, cache static HUD drawing to an offscreen canvas, and only then consider a WebGL `Renderer` behind `gfx/renderer.ts`.

## Store release

Publisher: 302 Comedy LLC (Apple team id in `.env.local`, never in a tracked file). Bundle id / application id: `com.comedy302.spotterschool`, permanent once a build is uploaded.

**Secrets stay out of the repo.** `.env.local` (gitignored) holds `ASC_KEY_ID`, `ASC_ISSUER_ID` and `APPLE_TEAM_ID` (stamping writes the team id there); the App Store Connect API key is `~/.appstoreconnect/private_keys/AuthKey_<id>.p8`; the Android upload keystore lives outside the repo and its passwords are in `android/local.properties` (gitignored) as `RELEASE_*`. **Back up the keystore and its passwords**, and enrol in Play App Signing so a lost upload key can be reset.

**Builds**
- Android: `tools/release/android.sh` → `android/app/build/outputs/bundle/release/app-release.aab`.
- iOS: `set -a; . ./.env.local; set +a; tools/release/ios.sh` archives, signs and uploads to TestFlight (`--no-upload` stops after the export). The app record has to exist in App Store Connect first.
- Bump `versionCode` (Android) and `CURRENT_PROJECT_VERSION` (iOS) for every upload; the marketing version comes from `package.json`.

**Listing**
- Copy, category, rating answers and review notes: `store/listing.md`. `node tools/release/asc-listing.mjs` pushes them to App Store Connect (safe to re-run; submits nothing).
- Screenshots: `npx vite --port 5141`, then `node tools/release/screenshots.mjs` writes `store/screenshots/{ios,ipad,android}` (gitignored). Edit its `SHOTS` list: each is a URL using the "jump to moment" flags, flown by the sim bot. `node tools/release/asc-screenshot-set.mjs ios APP_IPHONE_67` (and `ipad APP_IPAD_PRO_3GEN_129`) uploads a set; `asc-screenshot.mjs <file>` replaces one.
- Play feature graphic (1024×500): `node tools/release/feature-graphic.mjs`.
- Privacy policy: `public/privacy.html`, served at `privacy.html` on GitHub Pages and linked from Settings in the app (App Review requires the in-app link).

**Store-side steps (need the accounts)**
- App Store Connect: New App with the bundle id, App Privacy as in `store/listing.md`, age rating, upload, TestFlight, submit. Answer the review notes' questions up front (purpose, access, purchases, external services): it avoids a 2.1 information request.
- Play Console: create the app, Data safety, content rating, target audience, upload the `.aab` to internal testing, then promote.

**Ad creative:** `tools/ads/` (see `docs/tech-stack.md` → "Tools"). `capture.mjs` films clips frame-exactly from the dev server, `edit.mjs` cuts them to the music bed's beat in 9:16, 1:1 and 16:9, `stills.mjs` makes image ads. Output goes to `store/ads/` (gitignored).

## In-app purchases

The scaffold carries only the generic plumbing: `Platform.store` (`src/platform/platform.ts`), the native implementation (`src/platform/capacitor/store.ts`) and the dev fake (`src/platform/web/devStore.ts`). A game that sells or gates content ports these from `../captain-blastroid`:

| What | Port from |
|---|---|
| Which content a pack holds | `../captain-blastroid/src/content/packs.ts` (+ `packs.test.ts`) |
| Ownership: cached, refreshed from the store, never part of the save | `../captain-blastroid/src/meta/entitlements.ts` (+ `entitlements.test.ts`, `entitlements.paid.test.ts`) |
| Boot order (save → entitlements → enforce ownership) | `../captain-blastroid/src/scenes/BootScene.ts` |
| The store screen (get, buy, restore) | `../captain-blastroid/src/scenes/ExpansionScene.ts` |
| Dev flags `?dlc=0` (locked web build) and `?dlc=store` (fake store) | `../captain-blastroid/src/debug/flags.ts` |
| Web build without the paid content (`VITE_WEB_DLC=locked` in the Pages workflow) | `../captain-blastroid/.github/workflows/pages.yml` |
| Anonymous once-per-install milestone counts (optional) | `../captain-blastroid/src/meta/telemetry.ts`, `../captain-blastroid/tools/telemetry/supabase.sql` |

For a paid product: create a non-consumable with its `productId` on both stores, sign the Paid Apps agreement, and test buy / cancel / restore / refund with sandbox accounts.

## Known issues / follow-ups
- **iOS PWA:** Safari has no Screen Orientation lock, so landscape shows the letterboxed game; no `navigator.vibrate`, so haptics need the native app.
- **Android Back on the title screen does nothing** (Esc has no title action). Consider `App.exitApp()` there.
- **`@types/node`** used by `tools/pwa/*.ts` and `vite.config.ts` is a transitive dev dependency (via `@capacitor/cli`). Add it explicitly if that ever changes.
- **The native `public/` folders** are gitignored build output. Always `npx cap sync` after `npm run build`.
