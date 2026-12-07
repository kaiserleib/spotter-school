# Design — Spotter School

A ballistic calculator with a trainer built on top of it, for precision rifle competitors. The player enters their own rifle, load and scope; the app works out their dope and prints it as a card; then it drills them on it with spaced repetition, the way a language app drills vocabulary. Phones first, developed in the browser. `docs/brief.md` is the pitch; this document is the numbers. Where they differ, this document wins.

**Pillars**
1. **Your own equipment.** Every number asked for comes from the player's rifle profile and is shown through their reticle.
2. **The impact is the grade.** Wherever a shot can be flown, it is, with the same solver that made the card. A hit is right.
3. **One thumb.** The scope is dragged; everything else is the pad in the bottom third.
4. **The card goes away.** Open, then peek, then shut. Mirage notices.
5. **It is also just a calculator.** The table and the printed card are useful without ever starting a string.

**Words.** A *string* is one lesson (a run). A *shot* is one question, whether or not a bullet flies. The *card* is the dope card. *Dope* is the elevation and wind for each range. A *Qualification* is a unit's test.

---

## Units and conventions

- Angles in the sim are always **mils**. The scope's unit (mil or MOA) is only how they are typed and shown. 1 MOA = 0.29089 mil.
- A rifle profile is **imperial** (yards, inches, fps, °F, inHg, feet, mph) or **metric** (metres, cm, m/s, °C, hPa, metres, m/s). Bullet weight is grains in both. Ranges in the sim are in the profile's range unit; plate sizes in its small unit.
- Through the scope, **+x is right and +y is up**.
- A wind "from 3 o'clock" comes from the shooter's right, pushes the bullet left, and is held **right** (into the wind). 12 is a headwind.
- Turrets and typed angles use the scope's click: **0.1 mil** or **0.25 MOA**.

## Controls

| Input | Behavior |
|---|---|
| Drag on the scope | Moves the view with the finger (the scene follows the finger, so the reticle's aim moves the other way). |
| Pad keys | Digits, `.`, backspace, L / R (the wind side; on an elevation step the same key is U / D, the elevation's direction), CARD, ZOOM, ENTER (SEND on a hold step). Choice steps replace the digits with up to four options. |
| Turret (INPUT set to TURRETS) | On an `elev` or `windTyped` step a turret stands in the pad's place. A swipe across its drum turns it, 4 logical px to the click; the scale follows the finger, so a swipe to the **left** turns it up (windage: to the right). A finger lifted in mid-swipe leaves it spinning; it slows and stops on a click. `-1 CLICK` and `+1 CLICK` nudge it, ZERO returns it to zero, CARD and ZOOM are where the pad has them, ENTER sends what is dialed. |
| Turret and keys (INPUT set to BOTH) | On an `elev` or `windTyped` step the drum is a strip across the top of the pad's area, swiped anywhere along it, over a compact number pad. Either enters the answer and they can be mixed: typing moves the drum to what is typed; a swipe writes what is dialed on the entry line, and the next digit starts a fresh number. No nudge keys and no ZERO: BACK clears. |
| Keyboard | `0`–`9`, `.`, Backspace, `L` / `R`, Enter (submit / send), Space (skip a wait), `B` (card), `Z` (zoom), arrows (nudge the view 2 px, repeats while held), Esc / `P` (pause). Space, Enter or a tap below the scope also skips Mirage's line between shots. On a choice step `1`–`4` pick an option. On a turret step the arrows are the turret's: Right or Up one click up, Left or Down one click down, with Shift ten; `L` / `R` are the nudge keys and Backspace is ZERO. On an elevation step `U` / `D` pick up or down (`L` / `R` do nothing there on the pad; on the elevation turret both pairs are its nudges). With INPUT set to BOTH the digits, `.` and Backspace type, the arrows turn the drum (Shift for ten), and `L` / `R` on a hold or `U` / `D` on an elevation are the side key: they never nudge the drum. |
| Pause | Top-right of the HUD, 44 CSS px. Auto-pause when the app is hidden. |

One press reaches the sim per tick as `world.input.cmd`; presses that arrive faster wait in a queue of 16, so none is dropped; drags arrive as `world.input.dragX/Y` in logical px, and a turret's turning as `world.input.clicks`, whole clicks per tick.

**Pad, turrets or both.** INPUT in Settings (and on onboarding's scope step) is `PAD` (the default), `TURRETS` or `BOTH`; a tap steps round the three. It decides how the two angle steps are answered: `elev` (the `dope` question) and `windTyped` (`windDope` and `call`). Ranges, reticle readings, the clock's options and the hold in the reticle are the same either way. Changed under a pause, it takes effect with the next step asked; the question on screen keeps its keys.

**Both.** With INPUT set to `BOTH` an angle step shows a turret and the number keys together, for one answer. The entry starts empty with the drum at zero. A digit, the point or BACK edits the entry by the pad's rules and the drum turns to the nearest click of what is typed (to its stop, if more is typed than it travels), with the pad's key sound and no click. A swipe, a flick or an arrow key turns the drum from wherever it stands; the entry becomes what the drum reads, with the turret's clicks and haptics, and the caret goes: the next digit replaces a dialed number rather than adding to it, and BACK clears it. The side key (L / R on a hold, U / D on an elevation) and the drum's sign are one thing: the key sends the drum across zero to the same amount, and dialing through zero changes the key. A drum back at zero keeps the side the key shows. ENTER submits whatever is on the entry line through the same code as the pad, so what is said and how it is graded are the same in all three modes; with nothing typed or dialed it says zero, as a turret at zero does.

**Elevation below zero.** A rifle zeroed past 100 (the rifle screen takes 25 to 300) has ranges inside its zero where the bullet is above the line of sight and the turret comes *down*: a .223 77 gr zeroed at 200 yd wants about half a mil, 1.75 MOA, down at 100. Elevation is signed everywhere: positive is up, negative is down. It is written `D 0.5`, never with a minus; a come-up is written bare as before, except where the two are being told apart (a miss dialed the wrong way reads `U 0.5` against `D 0.5`, on the entry line and in Mirage's correction). `shot.side` carries the direction on an elevation step as it carries the side of a hold: -1 down, 1 up. On the pad and in BOTH the L/R key is a live `U` / `D` key on an elevation step (it starts on `U`); the elevation turret dials through zero. Grading is unchanged: the shot is flown with what was said and must land on the bar, so the right amount the wrong way is a miss, high.

**The turrets** (`src/content/turret.ts`). One click is the scope's: 0.1 mil or 0.25 MOA. The elevation turret dials up to 30 mil or 100 MOA and down through zero to 10 mil or 35 MOA below it (a range inside the zero range); its sign is the direction. The windage turret dials through zero, 15 mil or 50 MOA to each side; its sign is the side. Whatever is dialed is kept as the same entry and side the pad would hold (`5.3`, `D 0.5`, `L 1.3`), so the entry line shows it live, the scope's readout follows the elevation turret, and ENTER grades it exactly as if it had been typed. A turret can be sent at zero. Each click is heard (`turret`) and felt (a light haptic), at most one per 25 ms however fast it spins; the click that reaches or passes a whole-number mark is the heavier `turret_mark`.

## The screen

Playfield 240 × 400 logical px; taller phones add HUD bands above and below.

| Region | y | What |
|---|---|---|
| HUD row | 0–15 | progress bar, miss pips (Qualification), stage clock (Match), pause |
| Scope | 20–212 | a circle, centre (120, 116), radius 96, with a 3 px bezel. Drawn at full device resolution |
| Mirage and his bubble | 214–250 | Mirage 36×36 at the left (x 2–38); the bubble x 42–238 holds the question, then his reply |
| Card strip | 214–250 | covers Mirage's row while the card is open (from the first question on; not during a correction) |
| Prompt strip | 3–15 (in the top band), or 15–27 over the scope's top cap when there is no band | the question on one line while the card strip covers the bubble |
| Entry line | 252–274 | what is being asked for and what is typed: `RANGE  585 YD`, `HOLD  R 0.8 MIL`, `ELEVATION  D 0.5 MIL` |
| Pad, a turret, or both | 276–400 | 4 columns × 4 rows; keys 58×29 with 2 px gaps, starting at x 1, y 278 |

Pad layout:

```
 7     8     9    BACK
 4     5     6    CARD
 1     2     3    ZOOM
L/R    0     .    ENTER
```

`L/R` is one key that flips the wind side (it shows the side picked) and is dimmed when the step has no side. On an elevation step it is live as `U` / `D`: up (the default) or down, for a range inside the zero range. ENTER reads SEND on a `windHold` step. On a choice step the top three rows show the options as wide keys (up to three; a fourth takes the fourth row; all are 178×29, across the first three columns) and CARD and ZOOM stay in the right column.

Turret layout (INPUT set to TURRETS, on an `elev` or `windTyped` step):

```
┌───────────────────┐  ZERO
│       drum        │  CARD
│  178×91 at (1,278)│  ZOOM
└───────────────────┘
 -1 CLICK   +1 CLICK   ENTER
```

The drum covers the pad's first three columns and rows; ZERO, CARD, ZOOM and ENTER are the pad's right column (ZERO where BACK is); the two nudges are 88×29 under the drum. Every key is as tall as a pad key. Elevation is engraved `… D2 D1 0 U1 U2 …`, windage `… L2 L1 0 R1 R2 …`, each with zero in rust; in MOA every second whole number is engraved. After the step is answered the turret stays, dimmed, through the flight and the feedback, and turns back to zero when the next one is asked.

Both together (INPUT set to BOTH, on an `elev` or `windTyped` step):

```
┌──────────────────────────────────┐
│   drum strip 238×29 at (1,278)   │
└──────────────────────────────────┘
 7     8     9    BACK  CARD  ZOOM
 4     5     6     0     .    L/R
 1     2     3    [    ENTER     ]
```

Six columns of keys 38×29 with 2 px gaps under the strip, so every key is as tall as a pad key; ENTER is three keys wide (118×29). It fills the pad's 122 px exactly and uses no band, so it is the same on every phone. The strip is the same scale at the same 4 px a click, a knurled edge over the engraving with the rust index in the middle. The L/R key reads `L` or `R` on a hold and `U` or `D` on an elevation. Mirage's row, the entry line and the scope are where they always are, and a step a turret does not answer shows the ordinary pad.

**Scope scale.** At low power 1 mil of the target image is 14 logical px, so the circle shows ±6.9 mils; at high power 28 px (±3.4 mils). ZOOM flips between them. On a 3× phone a tenth of a mil is 4 to 9 device px.

**Focal plane.** First focal plane: the reticle scales with the image, so its marks are always true. Second focal plane: the reticle is drawn at one size, true at high power; at low power every mark covers twice the angle it says. (The brief's "power at which the reticle is true" is fixed at high power.)

**Aim.** `shot.aimX/aimY` is where the reticle's centre points relative to the plate's centre, in mils. Each question starts it at a random offset of up to 0.8 mil in each axis so the player has to lay the reticle. It can be dragged to ±5 mils at low power, ±2.5 at high.

## The rifle and the scope

A profile (`Rifle` in `src/sim/types.ts`):

| Field | Imperial | Metric | Limits (imperial / metric) |
|---|---|---|---|
| Muzzle velocity | fps | m/s | 500–4500 / 150–1400 |
| Ballistic coefficient | — | — | 0.050–1.200 |
| Drag model | G1 or G7 | | |
| Bullet weight | gr | gr | 15–800 |
| Sight height | in | cm | 0.5–5 / 1–13 |
| Zero range | yd | m | 25–300 |
| Temperature | °F | °C | −40–130 / −40–55 |
| Air by | station pressure, or altitude (standard air at that height) | | |
| Pressure | inHg | hPa | 15–32 / 500–1090 |
| Altitude | ft | m | −1000–15000 / −300–4600 |
| Humidity | % | % | 0–100 |
| Scope unit | mil or MOA | | |
| Focal plane | first or second | | |
| Reticle | one of the unit's patterns | | |

Up to **three profiles**; one is active. A profile's name is its load's name, or `RIFLE 1`…`3` (no free text in 1.0). Four example loads to start from, generic numbers for a class of load, imperial: 6.5 MM 140 GR (2710 fps, G7 .315), .308 175 GR (2600, G7 .243), 6 MM 105 GR (2850, G7 .275), .223 77 GR (2750, G7 .190). Defaults: sight height 2 in, zero 100 yd, 59 °F, 29.92 inHg, 50%, mil, first focal plane, MIL TREE.

Switching a profile between imperial and metric converts its numbers, rounded to the field's precision.

### The solver (`src/ballistics`)

A point-mass (three degrees of freedom) trajectory integrated in SI units with the standard **G1** and **G7** drag curves (drag coefficient against Mach number), air density from temperature, pressure and humidity, and the speed of sound from temperature. Altitude mode uses the ICAO standard pressure for that altitude with the entered temperature. No spin drift, Coriolis, aerodynamic jump or range wind in 1.0.

`createSolver(rifle)` precomputes the trajectory every 5 range units to 1200 and interpolates. For a range it gives: drop below the line of sight (in or cm), the come-up (mils), the drift in the **reference wind** at full value (mils and linear), remaining velocity, energy (ft·lb or J) and time of flight.

The reference wind is **10 mph** (imperial) or **4 m/s** (metric). A called wind's hold is taken as proportional: `windRef × speed / reference × clock factor`, signed by side (`windHold` in `src/ballistics`). That function is the right answer everywhere, so the card and the grading cannot disagree.

Accuracy bar (T01's tests): against published trajectories for the four example loads at standard conditions, the come-up is within 0.1 mil to 600 yards and 0.3 mil at 1000.

The calculator screen says, in one line, that the numbers are a starting point to confirm on a range.

### Reticles (`src/content/reticles.ts`, `src/optics`)

Five generic patterns, no brand reticles. All have a full crosshair with a small open centre.

| Pattern | Unit | Marks |
|---|---|---|
| MIL-DOT | mil | round dots 0.2 mil across at every whole mil, out to 5 on each arm; heavy posts beyond |
| MIL HASH | mil | hashes every 0.5 mil out to 6 (whole mils longer), numbered every 2 |
| MIL TREE | mil | hashes every 0.2 mil out to 6 (wholes longer), numbered every 2; below centre a row of wind dots every 0.5 mil at each whole mil of drop, row *n* reaching ±*n*/2 mils |
| MOA HASH | MOA | hashes every 1 MOA out to 20 (every 5 longer), numbered every 10 |
| MOA TREE | MOA | as MOA HASH, plus rows of dots every 2 MOA at 4, 8, 12, 16 and 20 MOA of drop |

Reticle lines are ink-dark with a hairline about 0.03 mil wide and never thinner than 1 device px.

### Plates (`src/content/plates.ts`)

| Id | Imperial | Metric | Shape |
|---|---|---|---|
| `ipsc` | 18 × 30 in | 45 × 75 cm | body with a head (the head is the top fifth, a third as wide) |
| `ipsc66` | 12 × 20 in | 30 × 50 cm | the same, smaller |
| `round12` | 12 in | 30 cm | circle |
| `square10` | 10 in | 25 cm | square |
| `round8` | 8 in | 20 cm | circle |
| `diamond6` | 6 in | 15 cm | square on its corner; 6 in is corner to corner |

Milling measures a plate's **height**. The formula the player is learning: range = size × K ÷ reading, where K is 27.8 (inches, yards, mils), 95.5 (inches, yards, MOA), 10 (cm, metres, mils) or 34.4 (cm, metres, MOA).

## Questions

A question (`Question`) has a kind, one or two spaced-repetition items, and one or more steps.

| Kind | Shown | Steps | Flown? | Graded by |
|---|---|---|---|---|
| `dope` | a gauge bar at a stated range | `elev` | yes | within 1 click of the card's value, signed: down (`D`) inside the zero range |
| `windDope` | a gauge bar at a stated range; the reference wind from 3 or 9 | `windTyped` | yes | within 1 click, and the right side |
| `read` | a plate; "HOW TALL?" or "HOW WIDE?" | `reading` | no | ±0.05 mil under 1 mil, ±0.1 mil from 1 mil (typed in MOA: the same windows, converted) |
| `mill` | a plate and its size; "HOW FAR?" | `range` | no | within 5% of the true range |
| `clock` | the plate, and "WIND FROM 4 O'CLOCK" | `clockValue`, then `clockHold` (skipped when the value is NONE) | no | both right |
| `call` | a gauge bar at a stated range, and a called wind | `windTyped` | yes | within the larger of 0.2 mil and 15% of the true hold, and the right side |
| `whole` | a plate and its size, then a called wind | `range`, then `windHold` | yes | the impact |
| `hunt` | an animal and its chest size, then a light wind or none (see "The Hunt") | `range`, then `hold` | yes | the impact, in the vital zone only |

**Gauge bars.** Drills graded on a tolerance still fly the shot, at a plate that *is* the tolerance: for `dope` a bar 1.2 mils wide and exactly the tolerance tall (±1 click), for `windDope` and `call` a bar 1.2 mils tall and exactly the tolerance wide. So a hit is right and a miss is wrong, with no second rule.

**Target size** (`TARGET_SIZES` in `src/content/grading.ts`). TARGET SIZE in Settings asks how big the player wants a gauge bar to be across its graded dimension, and so how forgiving `dope`, `windDope` and `call` are. The sizes offered are in the active rifle's scope unit: `0.2`, `0.4`, `0.6` and `1.0 MIL` (one, two, three and five clicks to each side), or `0.5`, `1`, `2` and `3 MOA` (one, two, four and six clicks). The smallest is the **standard** size and the default: the one-click bar above, exactly the tolerance in the table. The setting is kept in mils; a size picked on a mil scope is the size in the same place on a MOA scope, and the reverse. The bar is the size set or its own tolerance, whichever is bigger, so a call bar (never under 0.4 mil) is wider than the two smallest sizes say, and nothing is ever tighter than standard. The bar starts at the power the standard one would, so a bigger target looks bigger. The impact is still the grade. **A Qualification is always shot at the standard size**, whatever is set, so a patch means the same for everyone; every other string, Cold Bore included, uses the size set, with the same credit and XP. Plates are real steel at a real range and are not resized: `read`, `mill`, `clock` and `whole` questions are unchanged, and a `whole` shot's call item is still graded on the call tolerance. Changed under a pause, it takes effect with the next question asked.

**Flying a shot.** Elevation: `dope` uses what was typed; `whole` dials the card's come-up for the range the player *said*; `windDope` and `call` use the true come-up. Wind: typed holds are used as typed; a `windHold` step uses the aim. Impact relative to the plate's centre, in mils:

- `x = holdX − trueWindHold` (hold further right than the wind needs and the bullet lands right)
- `y = aimY + dialed − trueElev`

where `holdX` is the typed hold or `aimX`, and `aimY` is 0 for typed steps. The impact is tested against the plate's real outline. Flight lasts the real time of flight, kept between 0.3 and 2 s.

**Truths** are worked out when the question is asked: the come-up and the wind hold rounded to the click, the reading exact.

**Reading and milling bands.** The measured dimension looks one of four sizes: 2.0–3.2, 1.3–2.0, 0.8–1.3 or 0.5–0.8 mils. A milling item exists for a plate and a band only where that band covers at least 30 yards inside 100–1000 (decided on the imperial sizes): 20 items.

**Fair whole shots.** A plate and range are used for a `whole` question only if a 4% range error would still land on the plate vertically for this rifle; otherwise the generator draws again, and after 8 tries uses the full IPSC at 300. The pools that feed whole shots (unit 9 and the Match) leave out a milling item when fewer than half of its plate-and-range draws are fair for this rifle (`GRADING.fairShareMin`; 18 or 19 of the 20 stay for the example loads), so the fallback is drawn about once in several thousand shots. The called wind's speed is lowered until the hold is at most 4.5 mils (`GRADING.holdMax`), so the hold is always inside the view at low power.

**A whole shot on screen.** With the card open, the strip shows the milling formula during the range step and the dope rows during the hold. Once the range is entered the turret readout shows the come-up dialed for it.

**Wind calls.** Range band (200–400, 400–600, 600–800, 800–1000) × strength (3–6, 7–12, 13–20 mph; metric 1–2, 3–5, 6–9 m/s) × full value (3 or 9 o'clock) or part value (1, 2, 4, 5, 7, 8, 10, 11): 24 items. Speeds are whole numbers. 12 and 6 are asked only by the clock unit.

**The clock.** Hours 12 and 6 are worth NONE; 1, 5, 7 and 11 HALF; 2, 4, 8 and 10 MOST (0.87); 3 and 9 FULL. Winds from 1 to 5 are held RIGHT, from 7 to 11 LEFT.

## The Hunt

A second way in from the title, beside the course and open from the first launch. It puts ranging and holding together on something that is not a plate: a game animal standing broadside at a range nobody states. The player ranges it by the depth of its chest, types the range, holds over for it with the reticle (and off for the wind), and sends it. Nothing is dialed: the turrets stay on the zero, whatever INPUT says.

### The animals (`src/content/animals.ts`, `src/content/animalShapes.ts`)

| Id | Name | Chest, withers to brisket | Vital zone, across | Asked out to |
|---|---|---|---|---|
| `elk` | BULL ELK | 25 in / 64 cm | 14 in / 36 cm | 600 |
| `muledeer` | MULE DEER | 19 in / 48 cm | 10 in / 25 cm | 500 |
| `whitetail` | WHITETAIL | 17 in / 43 cm | 9 in / 23 cm | 400 |
| `pronghorn` | PRONGHORN | 15 in / 38 cm | 8 in / 20 cm | 500 |

Typical adults; the Hunt screen says real animals vary. An animal's outline is in **chest units**: 1 is the chest line, the origin is the middle of it, and the vital zone is a circle with its own centre somewhere inside the chest. It is drawn so that the chest line subtends exactly what the stated size does at the true range, facing left or right.

### A hunt question

Kind `hunt`, steps `range` then `hold`, one item. `sizeH` is the chest in the rifle's units and `plateH` what it subtends; `sizeW` and `plateW` are the vital zone's diameter; `animal` and `facing` say what stands there. The scene's origin is the middle of the vital zone.

- **Range.** Mirage: `BULL ELK. CHEST 25 IN. HOW FAR?` The player measures withers to brisket against the reticle and types the range. In a card-open string the chest line is bracketed and the card strip shows the milling formula.
- **Hold.** Mirage gives the wind (`6 MPH FROM 9. HOLD OVER. SEND.`) or says there is none. The player drags the view in two dimensions until the reticle is held over and off, and sends with the SEND key or Space. In a card-open string the strip shows the dope rows. The reticle starts near the middle of the chest line, never already on the vitals.

**Flying it.** The shot is flown from the zero with the solver's own come-up and wind hold for the true range, **not rounded to a click** (`Truth.holdX`, `Truth.holdY`). The impact, in mils from the middle of the vital zone:

- `x = aimX − holdX`
- `y = aimY − holdY`

Inside the zero range `holdY` is negative: a hold-under.

**Grading.** Right only when the impact is in the vital zone (the edge counts). The range typed is never graded by itself: say it wrong and hold right anyway and the shot is right. A hit on the animal outside the vital zone is a **miss** (`Grade.body`), and Mirage treats it as worse than a clean one. A miss off the animal throws dust like any other.

**What is blamed** (`MissCause`): if the height alone would have missed, `range` when the range typed was outside the milling tolerance (5%) and `hold` (new) when it was inside; otherwise `wind`, or `windSide` when the hold-off was to the wrong side. When neither axis alone would have missed, the larger one. Mirage's correction says the two ranges for `range`, the hold laid and the hold wanted for `hold`, and the hold-off for the wind.

**No gore.** The animal stands as it stood whatever happened. After the shot the vital ring is drawn and a strike on the animal leaves the same small dark mark a plate gets. There is no blood, no wound, no fall and no carcass, in the picture or in the words. A strike is a dull, low `thump`, heard late by the travel time of sound; never the ring of steel.

### Items and fairness (`src/content/items.ts`, `src/content/hunt.ts`, `src/game/drill/hunt.ts`)

A hunt item is an animal in a range band: 100–250, 250–400 or 400–600 (yards and metres alike), where the animal's furthest range leaves at least 50 of the band. 11 items, per rifle, **appended** after the course's 84 so that every older item keeps its id.

Ranges are multiples of 5. A range is asked for a rifle only if:

- the chest reads between 0.5 and 4.5 mils (it has to be measured against the reticle, so an elk is asked from about 155 yards out);
- the hold-over can be laid at low power with half a mil to spare (at most 4.5 mils);
- a range said 4% wrong (`GRADING.fairRangeFrac`) and held perfectly for would still land in the vital zone.

A band with no such range for this rifle falls back to the nearest range that has one, and its item is left out of the hunt strings' pool while any other is left. The four example loads can be asked every item, in yards or metres, zeroed at 100 or 200.

The scope starts at high power when the chest reads under 1.3 mils and the hold still fits there, otherwise at low. One question in four has no wind; the rest draw a light one (the two lower strengths of the wind calls, from any hour that is worth something), eased until its hold-off is at most half of what the reticle can be laid to.

### Strings, credit and the save

Three strings, `hunt-open`, `hunt-peek` and `hunt-test`, with the same lengths, strikes, card rules, credit, XP and silent help as a unit's three. `hunt-open` is open from the first launch; the others unlock in order, and the Qualification awards a patch (number 11, a hoof track). The Hunt is unit 11 in the data and is **not** one of the ten: it opens nothing in the course and nothing in the course opens it. A finished hunt string extends the streak and counts in the stats like any other.

Hunt items are never drawn into the ten units' strings or the Match. They join Cold Bore once any hunt string has been finished, and then only the ones the player has met. A player who never opens the Hunt gets the same course, the same questions for the same seed and the same stats as before it existed (`tests/sim/prehunt.test.ts` holds runs recorded before it to their hashes).

The **Hunt screen** (HUNT on the title): the three strings with their states and the patch, and the four animals drawn to scale with their chest sizes in the active rifle's units.

## Spaced repetition

84 items (`src/content/items.ts`): elevation at each hundred from 100 to 1000 (10), the reference wind at each (10), each clock hour (12), reading by dimension and band (8), milling by plate and band (20), wind calls (24). Elevation, wind and call items **belong to the rifle profile**; the rest are the player's.

Each item has a strength 0 (new) to 5 (mastered), a due day, and counts of times seen and missed.

- **Right with credit** (card shut, not peeked): strength +1, due in 0, 0, 1, 3, 7, 21 days for the strength reached (index 0 to 5). From strength 2 on, the promotion is only given on or after the due day: right before it is due leaves the strength and the due day as they are, so an item cannot be mastered in one sitting (mastery takes at least 11 days).
- **Right without credit** (card open, or peeked): strength becomes 1 if it was 0; otherwise unchanged. Due today.
- **Wrong**: strength becomes 1, due today, and the item is queued to come back 3 to 6 shots later in the same string.
- **Drawing the next item**: weighted over the string's pool: new 8, seen and due 6 (10 if it has been missed), not due 1; × 0.15 if already asked in this string. From unit 2 on, a quarter of shots draw from earlier units' due items instead (when there are any).
- **Silent help**: in a Qualification, after two misses, for the next 4 shots the weight of items at strength 3 or more is × 6. Never shown.
- A `whole` shot grades two items: its milling item by whether the said range was within 5%, and its call item by whether the hold was within the call tolerance. The shot itself is right if it hit.

Changing a profile's muzzle velocity, BC, drag model, sight height, zero or air resets that profile's elevation, wind and call items to new, after a confirmation. Switching profiles swaps those items' memory in and out; reading, milling and clock memory is shared.

## Strings

| Kind | Shots | Card | Fails? | XP per right answer |
|---|---|---|---|---|
| Card open | 12 | on screen | no | 2 |
| Peek | 12 | shut; CARD opens it for this shot, which then earns no credit | no | 5 (1 if peeked) |
| Qualification | 15 | locked | third miss ends it | 10 |
| Cold Bore | 6–20 | locked | no | 10 |
| The Match | endless, stages of 8 | locked | no | 10 |

Bonuses: finishing a string 20; passing a Qualification 50; no misses in a string of 12 or more 30; first string of the day 10; Cold Bore's first shot a hit 15; a clean Match stage 40.

**What the card shows** depends on the string: units 1, 2, 7, 8, 9 the dope rows; units 3, 4 and 5 the milling formula and the plate sizes; unit 6 the clock.

**Qualification.** Three miss pips in the HUD. The third miss: Mirage calls a cease-fire, the screen dims around him, the string ends failed. Passing awards the unit's patch and unlocks the next unit.

**Cold Bore** (daily review, unlocked by unit 1's Qualification): built from the due items in passed units, at most 20 of them (the longest overdue first, then the weakest), at least 6 (padded with the weakest items); ends when each has been answered right once, or at 20 shots. Its bar fills with items answered right. The very first shot is recorded as the day's cold-bore shot: hit or miss, and a running record of consecutive days hit.

**The Match** (unit 10, unlocked by unit 9's Qualification): `whole` questions drawn fairly at random. A stage is 8 shots with a 150 s par clock that runs while a question is waiting for an answer; when it runs out the question in progress and the rest of the stage are misses. Between stages a toast shows the score (`STAGE 1: 7 OF 8`) and Mirage calls the next stage. END MATCH on the pause menu finishes the string. A clean stage (8 of 8) earns unit 10's patch.

**Unlocks.** A unit opens when the previous unit's Qualification is passed. Inside a unit, peek needs card-open finished and the Qualification needs peek finished.

### The course

| Unit | Title | Asks | Items |
|---|---|---|---|
| 1 | YOUR DOPE I | `dope` | elevation 100–600 |
| 2 | YOUR DOPE II | `dope` | elevation 700–1000 |
| 3 | READING THE RETICLE | `read` | 8 reading items |
| 4 | MILLING I | `mill` | the two IPSC plates (7 items) |
| 5 | MILLING II | `mill` | the other plates (13 items) |
| 6 | THE CLOCK | `clock` | 12 hours |
| 7 | YOUR WIND | `windDope` | wind 100–1000 |
| 8 | WIND CALLS | `call` | 24 call items |
| 9 | THE WHOLE SHOT | `whole` | milling and call items |
| 10 | THE MATCH | `whole` | the same, endless |

### Timings (`src/content/timing.ts`)

Gap before a question 0.35 s. Flight: the time of flight, 0.3–2 s. Feedback after a right answer 0.9 s. After a wrong one at least 1 s, then any press continues, and it ends by itself at 6 s. The ring of steel is heard after the hit by the real travel time of sound (about 2.7 ms per yard), at most 3 s late; it does not hold up the next question.

## Mirage

A desert tortoise in a boonie hat behind a spotting scope. Slow, dry, never impressed. He speaks in the bubble beside him; the question's own words use the same bubble.

| Mood | When | Example |
|---|---|---|
| `open` | a string starts | "YOUR DOPE, 100 TO 600. CARD'S OPEN. ENJOY IT." |
| `correct` | a miss: always with the real numbers, built from the grade | "LOW, 0.3. YOU SAID 520. IT WAS 585." · "WIND WAS FROM 3. YOU HELD FOR 9." · "0.6 LEFT. YOUR 10 MPH AT 700 IS 1.4." |
| `praise` | a hit, about one in four | "IMPACT." · "ADEQUATE." |
| `peek` | the card is opened in a peek string | "LOOKING IT UP. NOTED." |
| `strike` | a miss in a Qualification | "THAT IS TWO." |
| `cease` | the third | "CEASE FIRE. OFF THE LINE." |
| `pass` | a Qualification passed | "QUALIFIED. DON'T LET IT GO TO YOUR HEAD." |
| `guilt` | the title screen after missed days | "THREE DAYS. THE WIND DIDN'T TAKE THREE DAYS OFF." |
| `coldHit` / `coldMiss` | Cold Bore's first shot | "COLD BORE, ON STEEL." |
| `stage` | a Match stage starts or ends | "STAGE 2. SIX OF EIGHT." |

About 60 lines in `src/content/mirage.ts`, at most two lines of 30 characters each. Corrections are built by code from templates so the numbers are always real: range misses give what was said and what it was; elevation misses give low or high and by how much; wind misses give the side and amount, or that the side was wrong.

## Scoring and meta

The HUD shows progress, not a score. XP accumulates across strings into a rank: TOURIST 0, PLINKER 500, MARKSMAN 2000, SHARPSHOOTER 5000, SPOTTER 10000, WIND WIZARD 20000.

**The save** (`src/meta`), schema version 1:

- settings (music, sfx, haptics, input: `pad`, `turrets` or `both`; a save without it is on the pad);
- up to three rifle profiles and which is active;
- memory for all 84 items (the active profile's view), plus each inactive profile's shelved elevation, wind and call items;
- per string: finished, best hits; per unit: Qualification passed (the patch);
- XP; the streak (days in a row with a finished string), its record and the last day played;
- Cold Bore: last day shot, whether it hit, the current and best run of days hit;
- the Match: stages shot, best stage, longest run of hits;
- totals: shots, hits, strings;
- whether onboarding is done.

RESET PROGRESS erases everything except settings and the rifle profiles.

## Menus and flow

Boot → (first launch: Onboarding) → Title → Course → a string → Results → Course. Or Title → Hunt → a hunt string → Results → Hunt.

- **Onboarding** (once): Mirage says one line, then PICK YOUR LOAD (the four examples or ENTER MY OWN, and a UNITS row: imperial or metric), then the scope (unit, focal plane, pattern, shown live, and INPUT: pad or turrets), then DONE. Everything can be changed later.
- **Title**: the logo over the dawn range, Mirage with his greeting or guilt line, the streak, and PLAY (the course) and HUNT side by side, then RIFLE, DOPE CARD, STATS, SETTINGS.
- **Course**: a vertical path of ten units, each with its three strings (card open, peek, Qualification) and its patch; Cold Bore at the top when unlocked, with how many items are due; locked units dimmed.
- **Hunt**: the Hunt's three strings and its patch over the four animals, drawn to scale with their chest sizes; see "The Hunt".
- **Rifle**: the three profile slots; for the active one, the load, the air and the scope as a list of fields. Tapping a number opens the pad over it; tapping a choice cycles it. The reticle is shown live at the top.
- **Dope Card**: the calculator. A table for the active rifle every 100 (or 50, or 25: a STEP button) from 100 to 1000: range, come-up, reference-wind hold, drop, velocity, energy, time of flight; rows at the card's hundreds tinted by the item's strength, from paper to gold. PRINT makes a one-page card through the browser.
- **Stats**: rank and XP, streak, cold-bore record, totals, hit rate by item kind, the Match records.
- **Settings** (music, sfx, haptics, INPUT, TARGET SIZE, the privacy policy, RESET PROGRESS; from the title and from a string's pause menu), **Pause** (RESUME, RESTART, SETTINGS, QUIT; END MATCH in the Match), **Results** (hits of shots, XP, items promoted, each miss with what was said and what was right, the streak, a line from Mirage; RETRY, CONTINUE).

**The printed card**: black on white, one page, the rifle's name and inputs across the top, then range, come-up, wind (reference wind, full value), and a blank notes column; the air it was computed for; the date; the line about confirming on a range. Sized to cut out at 4 × 6 in.

## Audio

No music during a string: a low wind bed, and the shot. One menu song.

| Song id | Where | Style |
|---|---|---|
| `theme` | menus | slow, sparse desert guitar on the pulses, 80 bpm |
| `range` | strings | wind: filtered noise swells, no notes |
| `match` | the Match | the wind bed with a slow heartbeat kick, 60 bpm |

| Sfx id | When |
|---|---|
| `shot` | the trigger breaks: a short heavy thump |
| `flight` | during the flight: a thin falling hiss |
| `steel` | a hit, delayed by the travel time of sound: a bright ring |
| `dirt` | a miss: a dull puff |
| `thump` | the Hunt: a strike on the animal, vitals or not, delayed like the steel: dull and low, nothing that rings |
| `key`, `key_back`, `key_enter` | pad presses |
| `zoom` | the power ring |
| `turret`, `turret_mark` | one click of a turret; the heavier one as a whole-number mark goes by |
| `card_open`, `card_shut` | the card |
| `right`, `wrong` | a no-shot question graded |
| `strike` | a Qualification miss |
| `cease` | the cease-fire |
| `pass` | a Qualification passed |
| `promote` | an item moves up |
| `mastered` | an item reaches 5 |
| `patch` | a patch awarded |
| `stage` | a Match stage ends |
| `mirage` | Mirage starts a line |
| `ui_move`, `ui_select`, `ui_back` | menus (in the scaffold) |

## Bots and balance

Bots answer through `world.input` like a player. When a step is on a turret (`shot.dial`) they spin it to the clicks that read their answer, three clicks a tick, and send it: the same answers, so the same grades. With the number keys beside the turret (`shot.both`) they take turns: even questions typed, odd ones dialed. An elevation below zero is typed as its amount and the side key pressed to `D`, or dialed below zero.

- `dopeBot`: knows everything; types the true values and holds the true wind. Must clear every string with no misses.
- `learnerBot(skill)`: knows an item with a probability that grows with exposure and decays by the day; when it doesn't know, it answers with an error drawn from a spread (range ±12%, angles ±0.4 mil, wrong side one time in five). Even when it knows, it reads the reticle only to a few hundredths of a mil and slips now and then. Its rates (`SKILLS` and `LEARNER` in `tests/sim/bots.ts`) are a model calibrated by hand, not measured from people.
- `godBot`: `dopeBot` with misses off, for filming.

`tests/sim/course.ts` plays a learner through the course by the day (three strings a day, Cold Bore first, the real save rules). `tests/sim/balance.test.ts` asserts and prints the table; `tests/sim/playthrough.test.ts` is `dopeBot` over every string for every load, unit, focal plane and unit system, and again on the turrets for the dope, wind and call units in mil and MOA.

Measured for the typical learner over 10 seeds (the table is in `tickets/T24-integration.md`): card-open strings always finish; a first-try Qualification passes two times in three (69%) and nearly always by the third try (99%); Cold Bore takes 6 to 20 shots (15 on average); unit 9 is passed on day 14 to 16 and 51 of 84 items are mastered by day 30. A string takes from under a minute (recall: a come-up, a wind, the clock) through about two minutes (milling, wind calls) to three or four (whole shots). The test holds these as ranges: first try 40–75%, by the third at least 85%, 45 s to 255 s a string.

## Dev moments

`?lesson=<id>` picks the string and `?t=<n>` starts it with *n* shots counted. Worth jumping to: `?lesson=u9-test&t=6` (a whole shot through the reticle), `?lesson=u1-open` (the card open), `?lesson=match` (the stage clock), `?lesson=hunt-open` (an animal, the chest bracketed), the Dope Card screen with `?save=all` (the card gold), the Rifle screen (the reticle changing).

## Out of scope for the first release

Spin drift, Coriolis, aerodynamic jump, range wind; truing against real impacts; uphill and downhill shots; density-altitude drills; moving targets; reading wind from mirage and flags without a call; holding elevation in the reticle on steel (the Hunt holds over; the course dials); animals that move, stand quartering or are anything but broadside; custom drag curves; brand reticles; free-text profile names; sharing profiles; notifications; accounts or sync; printing from the native apps (decided at stage 7).
