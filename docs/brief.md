# Spotter School

Slug: `spotter-school` · Bundle id: `com.comedy302.spotterschool` · Written: 2026-12-05

## The game in one paragraph

Spotter School is a ballistic calculator with a trainer built on top of it. You enter your own rifle, load and scope, and it works out your drop and wind drift at every range: your dope, which you can use as a normal calculator or print as a dope card. Then it drills you on it the way a language app drills vocabulary. You look through your own reticle at a steel target of known size and say how far away it is. Your spotter, a deadpan desert tortoise called Mirage, gives you a wind call and you give the hold. Then the shot is actually flown with your answers, and it hits or it misses. A spaced-repetition scheduler keeps bringing back the ranges, target sizes and wind calls you get wrong, today and on later days. Early lessons leave the dope card open; later ones expect you to have it memorized.

## The user's description

> this is not a game per se: it uses the same sort of gamification and spaced repetition as book smart blackjack but instead of memorizing the book we are memorizing range estimation and wind calls for precision rifle competition on the customer's own equipment. we need a traditional ballistic calculator which takes a shooter's own ewuipment as inputs to figure out the drop at various rsnges, and they can use that as normal, or print out a dope card, but the real value is in showing a view throigh their reticle (configurable, mil, moa, whatever reticle pattern) and asking how far an object is, then providing a wind call and asking the hold off or adjustment.

## The core mechanic

**Range it, call it, send it.** The top two thirds of the screen is the view through the player's scope: their reticle, drawn crisply at the device's full resolution, over a steel target standing in a desert range. The bottom third is a number pad.

1. **Range.** The target's size is stated ("IPSC, 18 × 30 in"). The player drags the view to lay the reticle's marks along the target, reads its height or width in mils or MOA, does the arithmetic, and types the range.
2. **Wind.** Mirage calls the wind ("8 mph from 3 o'clock"). The player types the hold in their reticle's unit and picks left or right. In later units they don't type: they drag the reticle to the hold and press SEND.
3. **Send.** The shot is flown by the same solver that made the dope card, using the elevation their dope gives for the range *they* said and the wind hold *they* gave. A trace arcs out, the bullet arrives after its real time of flight, and the plate rings or dust jumps beside it. Mirage calls the correction: "Low, two tenths. You said 520. It was 585."

The grade is the impact, never the arithmetic: a hit is right, a miss is wrong. Lessons that drill one skill alone (dope recall, reading the reticle, clock values) are graded on a tolerance instead: 0.1 mil or 0.25 MOA for dope, 5% for range.

Controls (my call): drag to move the view; the on-screen pad for numbers; keys `0`–`9`, `.`, `Backspace`, `L`/`R` for hold direction, arrows to nudge the view, `Enter`/`Space` to confirm or send, `B` to open the dope card.

A beginner opens the card for every shot and counts hash marks one by one. An expert reads the target in a glance, knows their own elevation and their 10 mph wind for every hundred yards, and clears a twelve-shot string in under two minutes.

**The calculator.** A point-mass trajectory solver with the standard G1 and G7 drag curves. Inputs: muzzle velocity, ballistic coefficient and its drag model, bullet weight, sight height, zero range, and the air (temperature, station pressure or altitude, humidity). Outputs for every range step: drop and 10 mph full-value wind drift in the scope's unit and in inches or centimetres, remaining velocity, energy and time of flight. It is a normal calculator: change an input and the table changes. The **dope card** is a compact table of the same numbers that prints on one sheet, sized to fold into an arm board (my call: the web build prints through the browser).

**The scope.** Unit (mil or MOA), focal plane (first, or second with the power at which the reticle is true), and one of five generic patterns (my call; no brand reticles): mil-dot, mil hash (half-mil marks), mil tree (0.2 mil marks with wind dots below centre), MOA hash (1 MOA marks) and MOA tree. Turrets click in the reticle's unit.

**Spaced repetition.** About ninety items, each with a strength from 0 (new) to 5 (mastered): the elevation at each hundred yards from 100 to 1000 (10), the 10 mph wind at each (10), the value and hold direction of each clock direction (12), each target size in each of four range bands (24), reading the reticle at each precision (8), and wind calls by range band and wind strength (about 24). A correct answer with the card shut moves an item up and schedules it later in the lesson, then at 1, 3, 7 and 21 days. A miss drops it to 1 and brings it back within three to six shots. An answer given with the card open never lifts an item above 1. Dope and wind items belong to a rifle profile: change the load and they start again.

## A run, minute by minute

A run is one **string**: twelve shots, two to three minutes.

- **0:00** Mirage names the string ("Your dope, 100 to 600. Card's open. Enjoy it.") and the first target comes up.
- **0:05–2:30** Shot after shot, ten to fifteen seconds each: the target appears, the player ranges, gets the wind, answers, and the shot flies. Missed items come back a few shots later. A bar along the top fills with each hit.
- **End** The results: hits out of shots, XP, items that moved up, each miss with its correction, the streak, and a closing line from Mirage.

Three kinds of string per unit: **card open** (the dope card is on screen; can't be failed), **peek** (the card is shut; opening it costs that shot its credit), and the **Qualification**: fifteen shots, card locked, three misses and Mirage calls a cease-fire and sends you off the line. Passing awards the unit's patch and unlocks the next unit.

**Cold Bore** is the daily review, available once unit 1 is passed: card shut, built from whatever is due, ending when each due item has been hit once (capped at 20 shots). The first shot each day is tracked on its own as the cold-bore record. Finishing any string on a calendar day extends the streak.

## What is in the world

- **Mirage**, the spotter: a desert tortoise in a boonie hat behind a spotting scope. Slow, dry, never impressed. About 60 lines: corrections (always with the real numbers), cold praise, and guilt on the title screen after missed days ("Three days. The wind didn't take three days off.").
- **Targets**: six steel plates with stated sizes: full IPSC (18 × 30 in), 66% IPSC (12 × 20), 12 in round, 10 in square, 8 in round, 6 in diamond. Metric players see the centimetre sizes.
- **The range**: layered desert hills, a berm, wind flags and mirage shimmer that agree with the called wind.
- **The dope card**: the player's own table, shown as a strip during lessons and whole on its own screen, each row tinted by how well it is known, from bare paper to gold.
- **Patches**: one per unit, on the course path.

## Structure and progression

Ten units on a path, three strings each:

1. **Your dope I**: elevation for 100 to 600.
2. **Your dope II**: elevation for 700 to 1000.
3. **Reading the reticle**: how many mils (or MOA) tall or wide is this plate?
4. **Milling I**: range from the reading, the two IPSC plates.
5. **Milling II**: every plate, every band.
6. **The clock**: wind direction to value (full, most, half, none) and which way to hold.
7. **Your wind**: the 10 mph full-value drift for each hundred yards.
8. **Wind calls**: speed, direction and range into a typed hold.
9. **The whole shot**: range it, hold the wind in the reticle, send it.
10. **The Match**: an endless course of fire, eight shots a stage with a par time, scored by hits, tracking the best stage and the longest run of hits.

From unit 2 on, about a quarter of each string is due items from earlier units. Carried between sessions: the rifle profiles (up to three), every item's strength and due date, completions, patches, XP and rank (Tourist, Plinker, Marksman, Sharpshooter, Spotter, Wind Wizard), the streak, the cold-bore record and settings. Menus: title, the course, rifle and scope setup, the calculator and dope card, stats, settings, pause and results.

The first launch asks for the rifle (my call): pick one of four generic example loads (6.5 mm 140 gr, .308 175 gr, 6 mm 105 gr, .223 77 gr) and edit the numbers, or type everything.

Silent help (my call): in a Qualification, once the player has two misses, the scheduler leans toward the items they know best for the next few shots. Grading doesn't change and nothing is shown.

## Look and sound

A desert range just after dawn. Menus, the pad, Mirage and the landscape are chunky pixel art at 240 px wide; the reticle and the target inside the scope are drawn at the screen's full resolution, because the player is measuring with them. Palette: sand, sage, rust and pale sky, steel-white plates, a hi-vis orange kept for misses. The mood is patient and dry.

No music during a string (my call): wind, and the shot. A slow, sparse desert-guitar chiptune on the menus, near 80 bpm. Effects: the thump of the shot, a long hiss of flight, the ring of steel arriving late by the real speed of sound, a dull puff for a miss, clicks for the turret and the pad.

## Showpiece moments

1. **The late ding.** The shot goes, the trace arcs, the plate swings in silence, and the ring arrives a second and a half later.
2. **The correction.** Dust jumps off the left edge of the plate and Mirage, not looking up: "Wind was from three. You held for nine."
3. **Your card turning gold.** The player's own dope card, rows flipping from paper to gold as a unit is mastered.
4. **Your reticle.** Switching pattern and unit on the scope screen, the view redrawing each time.

## First release

In 1.0: the calculator and printable dope card, three rifle profiles, five reticle patterns in two units and both focal planes, all ten units, the scheduler, Cold Bore, streak, XP and ranks, Mirage's lines, offline play, saves in local storage. Yards or metres. The web build is the whole thing.

Left for later: spin drift, Coriolis and aerodynamic jump, truing against real impacts, shooting uphill and downhill, density-altitude drills, moving targets, reading wind from mirage and flags without a call, custom drag curves, importing brand reticles, sharing profiles, accounts or sync.

## Business

Free, with no ads, no accounts and no tracking. Later packs (movers, angles, wind reading) are the candidates for paid content. The calculator says plainly that its numbers are a starting point to be confirmed on a range. It depicts target shooting at steel only, which still bears on the stores' age rating at stage 7.

## Calls I made

- Name "Spotter School", slug `spotter-school`.
- The mascot is Mirage, an original tortoise spotter, and he gives the corrections.
- It keeps the factory's pixel-art recipe, except the reticle and target, which are drawn at full resolution.
- Answers are typed on a number pad, not picked from choices; from unit 9 the wind is held in the reticle.
- A full shot is graded by flying it: a hit is right. Single-skill drills use a tolerance.
- Elevation is taken from the player's dope for the range they said; they don't dial it by hand in 1.0.
- Wind is always given as a call (speed and clock direction); reading it yourself is for later.
- About ninety spaced-repetition items, strengths 0 to 5, intervals of same string, 1, 3, 7 and 21 days; dope and wind items are per rifle profile.
- Three string kinds per unit: card open, peek, and a three-miss Qualification.
- Ten units in the order listed; a string is twelve shots, a Qualification fifteen, Cold Bore at most twenty.
- The solver is point-mass with G1 and G7; no spin drift or Coriolis in 1.0.
- Five generic reticle patterns; no brand reticles. Turrets match the reticle's unit.
- Six steel plates; ranges from 100 to 1000 yards (or metres).
- Four example loads to start from; up to three profiles.
- Printing the dope card goes through the browser; the apps' print path is decided at stage 7.
- No music during a string; silent help after two misses in a Qualification.
- The web build is the full app, and everything in 1.0 is free.
