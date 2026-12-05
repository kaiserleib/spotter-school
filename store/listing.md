# Store listing: Spotter School

> **Fill-in template.** Copy for App Store Connect and the Play Console; limits are in brackets. `tools/release/asc-listing.mjs` reads the `##` sections by title (Subtitle, Promotional text, Keywords, Description, What's new, Review notes), so keep those headings.

| | |
|---|---|
| Publisher | 302 Comedy LLC |
| Bundle id / application id | `com.comedy302.spotterschool` |
| Price | *free / paid up front / free with in-app purchases* |
| Category | Games → *Action, secondary Casual* (also set in `tools/release/asc-listing.mjs`) |
| Privacy policy URL | `https://kaiserleib.github.io/spotter-school/privacy.html` |
| Data collected | *None. App Privacy: "Data Not Collected". Play Data safety: no data collected, no data shared.* |
| Ads | No |
| Devices | iPhone and iPad (universal; iPad rotates freely and letterboxes); Android phones, portrait |

## Name [30]
Spotter School

## Subtitle (App Store) [30]
*…*

## Short description (Play) [80]
*…*

## Promotional text (App Store) [170]
*…*

## Keywords (App Store) [100]
*comma,separated,no,spaces*

## Description [4000]
*Lead with what the player does. Short paragraphs under CAPS headings read well on both stores.*

## What's new
First release.

## Review notes (App Store)
*Answer these up front; it avoids an information request.*

Purpose and audience: *…*

Access: No account, login or setup. Launch the app and tap PLAY. *How to play in two sentences.*

Purchases: *…*

External services: none. The app makes no network requests. There are no analytics or third-party SDKs. The only link out is Settings → PRIVACY POLICY, which opens our policy page in the browser.

Regions: the app works the same in every region.

Regulated or third-party material: none. All art, music and sound are original and generated in code.

## Age rating answers
*Everything "none", or list the exceptions (and match them in `tools/release/asc-listing.mjs`).*

## Screenshots
`node tools/release/screenshots.mjs` (against `npx vite --port 5141`) writes `store/screenshots/ios` (1290×2796, the 6.9" slot), `store/screenshots/ipad` (2048×2732) and `store/screenshots/android` (1080×1920). The sim bot plays each shot's moment.

## Play feature graphic (1024×500)
`node tools/release/feature-graphic.mjs` composes `store/screenshots/feature-graphic.png` from the Android screenshots.
