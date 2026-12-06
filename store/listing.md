# Store listing: Spotter School

> **DRAFT.** Written at the web release; the user edits it at stage 7, and confirms the bundle id and price before anything is uploaded. Limits are in brackets. `tools/release/asc-listing.mjs` reads the `##` sections by title (Subtitle, Promotional text, Keywords, Description, What's new, Review notes), so keep those headings.

| | |
|---|---|
| Publisher | 302 Comedy LLC |
| Bundle id / application id | `com.comedy302.spotterschool` (permanent after the first upload: the user confirms it before that) |
| Price | Free. No in-app purchases in 1.0: the calculator, the dope card, every unit, Cold Bore and the Match are free. |
| Category | **Education** as the primary category, Sports as the secondary. See "Category" below. |
| Privacy policy URL | `https://kaiserleib.github.io/spotter-school/privacy.html` |
| Data collected | None. App Privacy: "Data Not Collected". Play Data safety: no data collected, no data shared. |
| Ads | No |
| Devices | iPhone and iPad (universal; iPad rotates freely and letterboxes); Android phones, portrait |

## Name [30]
Spotter School

## Subtitle (App Store) [30]
Know your dope. Call the wind.

## Short description (Play) [80]
A ballistic calculator that drills you on your own dope, ranging and wind calls.

## Promotional text (App Store) [170]
Enter your rifle and scope, get your dope, then learn it: range steel through your own reticle, call the wind, and see where the shot lands. Free, no ads, works offline.

## Keywords (App Store) [100]
ballistic,calculator,dope,PRS,NRL,long range,mil,MOA,reticle,wind,range estimation,trainer,steel

## Description [4000]
Spotter School is a ballistic calculator with a trainer built on top of it, for precision rifle competitors. Enter your own rifle, load and scope and it works out your dope. Then it drills you on it the way a language app drills vocabulary, until you stop reaching for the card.

YOUR RIFLE, YOUR NUMBERS
Muzzle velocity, ballistic coefficient (G1 or G7), bullet weight, sight height, zero and the air you are shooting in. Out comes drop and wind drift at every range, in mils or MOA and in inches or centimetres, with remaining velocity, energy and time of flight. Change an input and the table changes. Keep up to three rifle profiles. Yards or metres.

A DOPE CARD YOU CAN PRINT
The same numbers as a compact card, on screen during a string and printed on one sheet, sized to cut out for an arm board.

THROUGH YOUR OWN RETICLE
Mil or MOA, first or second focal plane, and five reticle patterns: mil-dot, mil hash, mil tree, MOA hash and MOA tree. A steel plate of known size stands downrange. Lay the reticle on it, read it, do the arithmetic and say how far away it is.

RANGE IT, CALL IT, SEND IT
Your spotter is Mirage, a desert tortoise in a boonie hat who has never been impressed. He gives you a wind call; you give the hold. Then the shot is flown, by the same solver that made your card, with the range you said and the wind you held. The steel rings late, by the real speed of sound, or dust jumps beside it and Mirage tells you why: "Low, two tenths. You said 520. It was 585."

WHAT YOU MISS COMES BACK
Every range, plate size, clock direction and wind call is tracked. Miss one and it returns a few shots later, then tomorrow, then in three days, a week and three weeks. Cold Bore is the daily review of whatever is due, and your first shot of each day is recorded on its own.

TEN UNITS, CARD OPEN TO CARD SHUT
Your dope from 100 to 1000, reading the reticle, milling the range, the wind clock, your own wind, wind calls and the whole shot. Each unit runs three strings: card open, card shut but there if you peek, and a Qualification with the card locked, where three misses get you sent off the line. Then the Match: an endless course of fire, eight shots a stage, against a par time.

PLAIN DEALING
- Free. No ads. No accounts. No tracking. Nothing leaves your device.
- Works offline.
- Portrait, one thumb, two or three minutes a string.
- A daily streak, ranks from Tourist to Wind Wizard, and a patch for every unit passed.
- Steel targets on a desert range at dawn. Nothing else is ever in the scope.

CONFIRM IT ON A RANGE
The calculator is a point-mass solver with the standard G1 and G7 drag curves. It does not model spin drift, Coriolis or aerodynamic jump, and it only knows what you tell it. Its numbers are a starting point: confirm your dope by shooting it before you rely on it.

## What's new
First release.

## Review notes (App Store)
Purpose and audience: Spotter School is a single-player educational tool for adults who shoot precision rifle competitions at steel targets (PRS and NRL style matches). It is a ballistic calculator, a printable dope card, and a spaced-repetition trainer for range estimation with a scope reticle and for wind holds. It depicts target shooting at steel plates on a range and nothing else: there are no people, animals or living targets, no combat and no injury. It does not sell, promote or enable the purchase of firearms or ammunition.

Access: No account or login. On first launch, tap NEXT, pick one of the four example loads, set the scope (or leave it as it is) and tap DONE. Then tap PLAY and the first string. Type the answer on the number pad and tap ENTER; the open dope card on screen shows the number asked for.

Purchases: none. The app sells nothing and has no in-app purchases.

External services: none. The app makes no network requests. There are no analytics or third-party SDKs. The only link out is Settings → PRIVACY POLICY, which opens our policy page in the browser.

Regions: the app works the same in every region.

Regulated or third-party material: none. All art, music and sound are original and generated in code. The reticle patterns are generic; no manufacturer's reticle, name or data is used. The four example loads are described by calibre and bullet weight only.

## Category
Recommendation: **Education** primary, **Sports** secondary on the App Store; an app (not a game) under Education on Play, with Sports as the alternative. It is a course with lessons, tests and spaced repetition, and it is not a game: listing it under Games would set the wrong expectation and put it among shooters. Utilities is a fair third choice if the calculator turns out to be what people use most.

`tools/release/asc-listing.mjs` still sets Games → Action / Casual from the scaffold: change it before running it.

## Age rating answers
**The app depicts target shooting at steel plates. That is the one answer that is not "none", and it bears on the rating on both stores.** There is no violence toward people or animals, realistic or cartoon: nothing living is ever in the scope, and nothing is hurt. A rifle is never shown; the player sees a reticle, a plate and a landscape. Answer the questionnaires truthfully as they stand at stage 7: on the App Store, the guns-or-other-weapons question (infrequent or mild is the honest reading: the subject is marksmanship, and no weapon is drawn) and every violence question "none"; on Play's IARC questionnaire, no violence, and say yes where it asks about depictions or references to weapons or shooting. Everything else is "none": no gambling, no user-generated content, no web access, no profanity, no contests, no medical information.

What is collected: nothing (see the table above).

`tools/release/asc-listing.mjs` declares everything `NONE`, including `gunsOrOtherWeapons`: set that one before running it, and check the questionnaire in App Store Connect afterwards, because Apple changes its fields.

## Screenshots
`node tools/release/screenshots.mjs` (against `npx vite --port 5141`) writes `store/screenshots/ios` (1290×2796, the 6.9" slot), `store/screenshots/ipad` (2048×2732) and `store/screenshots/android` (1080×1920). Its shot list is still the scaffold's: choose the moments at stage 7 (suggested: a plate in the reticle with the card open; a correction from Mirage; the dope card turning gold; the scope setup screen; the course; the title).

## Play feature graphic (1024×500)
`node tools/release/feature-graphic.mjs` composes `store/screenshots/feature-graphic.png` from the Android screenshots.
