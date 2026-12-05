# T01 — The solver
Status: done
Wave: 1 · Depends on: T00 · Blocks: T12, T13, T22, T23

## Goal
The real trajectory solver behind `src/ballistics`: a point-mass integration with the G1 and G7 drag curves and a proper air model. Every number the app teaches comes out of this, so it has to be right and it has to be proven right.

## Owns
`src/ballistics/**`

Everything else is read-only. This ticket's file (`tickets/T01-ballistics.md`) is yours to update.

## Read first
`CLAUDE.md`, then `tickets/README.md` → "Rules for every ticket". Then: `docs/design.md` → "Units and conventions", "The rifle and the scope" (the field table, "The solver"). `src/ballistics/index.ts` (the stub: **keep every exported name and shape**), `src/sim/types.ts` (`Rifle`), `src/content/grading.ts` (`REF_WIND`), `src/content/loads.ts`.

## Requirements
1. Keep the API exactly: `TrajectoryPoint`, `Solver`, `SOLVER_MAX_RANGE`, `createSolver(rifle)`, `clockFactor`, `clockSide`, `windHold`. Split the implementation into files as you like (`drag.ts`, `air.ts`, `units.ts`, `solve.ts`); `index.ts` re-exports. Pure: no world, no DOM, no `Math.random`.
2. **Drag curves.** The standard G1 and G7 drag functions as tables of drag coefficient against Mach number (the published BRL / Ingalls-derived tables every ballistics program uses), linearly interpolated. If you have web access, take the tables from a public source and say which in a comment; if not, write them from knowledge and say so in Notes. Check them: G1 Cd is about 0.2629 at Mach 0, peaks near 0.66 around Mach 1.4 and is about 0.52 at Mach 2.5; G7 is about 0.1198 at Mach 0, peaks near 0.40 just over Mach 1 and is about 0.27 at Mach 2.5.
3. **Air.** Density from temperature, station pressure and humidity (dry-air and water-vapour partial pressures; a standard saturation-pressure formula). Speed of sound from temperature. `airBy: 'altitude'` uses the ICAO standard pressure for that altitude with the entered temperature. Ballistic coefficients are referenced to ICAO sea-level air (1.225 kg/m³, 15 °C).
4. **Integration.** SI units inside. Deceleration = ρ · v² · Cd(M) · π / (8 · BC · 703.0696) m/s² along the velocity relative to the air (703.0696 converts lb/in² to kg/m²). Gravity 9.80665. RK4 (or better), step small enough that halving it moves the 1000-yard come-up by less than 0.005 mil. Find the bore angle that zeroes the rifle at `rifle.zero` by iteration (sight height above the bore, line of sight level).
5. **Wind.** Integrate a second trajectory (or the same one in 3-D) with the reference crosswind (`REF_WIND`: 10 mph or 4 m/s) as air velocity; `windRef` is the sideways displacement over range, in mils, ≥ 0. `windHold` stays the proportional formula in the stub.
6. **The table.** `createSolver` computes every 5 range units from 0 to 1200 once and `at(range)` interpolates linearly between entries (clamped to 0..1200). `elev` at range 0 is 0. `table(from, to, step)` as the stub. Building a solver takes under 20 ms (measure it in a test with a generous bound).
7. Unit handling for both systems, in and out, exactly as the stub's fields say (drop and wind in inches or cm, velocity fps or m/s, energy ft·lb or J).

## Tests
Unit tests beside the source. **Physics checks:** with a huge BC (no drag) the drop matches the vacuum parabola to 0.1%; a 100-yard zero gives `elev` 0 ± 0.02 mil at 100; colder or denser air gives more drop; higher altitude less; humidity changes the 1000-yard come-up by less than 0.1 mil; the same rifle entered in imperial and in metric agrees to 0.02 mil at matching ranges; `windRef` rises with range; velocity falls monotonically; halving the step changes nothing material. **Reference checks:** the four example loads (`LOADS`, defaults: 2 in sight height, 100 yd zero, 59 °F, 29.92 inHg, 50%) against an independent source. If you have web access, get come-ups at 300, 500, 800 and 1000 yards for at least two of the loads from a published calculator or table, record source and numbers in the test, and assert within 0.1 mil to 600 and 0.3 mil at 1000. Whether or not you do, these brackets must hold: `.308 175 GR` come-up 3.1–3.6 mil at 500 and 11.0–12.2 at 1000, 10 mph wind 2.4–3.1 mil at 1000; `6.5 MM 140 GR` 2.5–2.95 at 500 and 8.2–9.2 at 1000, wind 1.7–2.3 at 1000, time of flight 1.45–1.75 s at 1000, velocity 1300–1520 fps at 1000. If a bracket fails, suspect the solver before the bracket, and say in Notes what you concluded.

## Acceptance criteria
- [x] The stub's physics is gone and nothing else in the repo had to change to compile
- [x] The reference tests pass, and Notes says where the reference numbers came from and how far off the solver is
- [x] Notes lists the come-up and wind for all four loads at 100-yard steps (the table a later ticket will eyeball)
- [x] build, test, lint pass; committed

## Out of scope
Spin drift, Coriolis, range wind, truing. The calculator screen (T23).

## Contracts touched
Implements the `src/ballistics` contract; changes none.

## Ports
Dev server `5101` (`npm run dev -- --port 5101`), always with `?mute` on the URL. E2E: `E2E_PORT=5151 npm run e2e`.

## Contract changes
None. `src/ballistics/index.ts` exports exactly what the stub did (`TrajectoryPoint`, `Solver`, `SOLVER_MAX_RANGE`, `createSolver`, `clockFactor`, `clockSide`, `windHold`), and no file outside `src/ballistics/` changed. `drag.ts`, `air.ts`, `units.ts` and `solve.ts` are internals: other folders import only from `index.ts`.

## Notes

**What is here.** `drag.ts` (the G1 and G7 tables and the lookup), `air.ts` (density, speed of sound, ICAO pressure), `units.ts`, `solve.ts` (RK4, the zero, the two flights), `index.ts` (the table, `at`, the wind functions, unchanged from the stub). Tests beside each.

**Web access: yes, and it was used for both the tables and the references.**

- **Drag tables.** Downloaded from the open-source py-ballisticcalc project (`github.com/o-murphy/py-ballisticcalc`, `py_ballisticcalc/drag_tables.py`) and turned into `drag.ts` by a script, so no number was retyped. 79 points for G1 and 84 for G7, Mach 0 to 5: the standard BRL tables, the same values JBM publishes. The ticket's landmarks hold: G1 0.2629 at Mach 0, peak 0.6625 at Mach 1.4, 0.5397 at 2.5; G7 0.1198 at Mach 0, peak 0.4043 at Mach 1.05, 0.2697 at 2.5. JBM's own site no longer serves its calculators or drag files (every old URL is a 404 and the home page is now an app landing page), so the tables could not be compared against a second download.
- **Reference trajectories.** The Berger Bullets online calculator (`bergerbullets.com/ballistics-calculator/`), run on 2026-12-05 for all four loads: G7, 100 yd zero, 2.00 in sight height, 59 °F, altitude 0, 10 mph from 9 o'clock, output in mils. The rows at 300, 500, 600, 800, 1000 and 1200 yards are in `index.test.ts` with velocity, come-up, wind and time of flight. That calculator has no pressure or humidity field; altitude 0 is standard sea-level air. It is one source. A second independent one would be worth having and was not found in the time (JBM is gone, and the other public calculators are apps or scripted pages).

**How far off the solver is** (solver minus Berger, worst over the four loads):

| | to 600 yd | 800 to 1000 yd | 1200 yd | Ticket's bar |
|---|---|---|---|---|
| Come-up | 0.02 mil | 0.05 mil | 0.07 mil | 0.1 to 600, 0.3 at 1000 |
| 10 mph wind | 0.04 mil | 0.04 mil | 0.05 mil | — |
| Velocity | 3 fps | 3 fps | 4 fps | — |
| Time of flight | within Berger's 0.01 s rounding | | | — |

The worst come-up is the .223 at 1000 and 1200, where the bullet is transonic. Most of the come-up gap is humidity: the app's default is 50% and Berger's air looks dry. With humidity 0 the .308 at 1000 goes from 11.84 to 11.87 (Berger 11.86) and the .223 from 13.16 to 13.20 (Berger 13.21). The test asserts 0.03 mil to 600, 0.07 to 1000 and 0.1 at 1200, tighter than the ticket asked, so a regression shows.

**Wind runs 0.01 to 0.04 mil under Berger at every range,** a nearly constant angle (about 0.05 in per 100 yd). The solver's drift equals the classical lag rule, crosswind × (time of flight − range / muzzle velocity), to 0.1% (a test checks this), which is what a point-mass model must give. I could not tell what Berger adds; it is under half a click and I left the solver alone.

**The brackets all hold, one of them barely.** The .308's 10 mph wind at 1000 is 3.0995 mil against an upper bound of 3.1, and Berger says 3.13. The solver is right by the lag rule (1.788 s − 1.154 s = 0.634 s × 14.67 ft/s = 111.6 in). The bracket's top is tight: any denser air than the default would step over it. Nothing else is near an edge (.308: 3.46 at 500, 11.84 at 1000; 6.5: 2.87 at 500, 8.90 at 1000, wind 1.98, 1.513 s, 1452 fps).

**Come-up / 10 mph wind, mils, the four loads at their defaults** (2 in, 100 yd zero, 59 °F, 29.92 inHg, 50%):

| yd | 6.5 MM 140 GR | .308 175 GR | 6 MM 105 GR | .223 77 GR |
|---|---|---|---|---|
| 100 | 0.00 / 0.15 | 0.00 / 0.21 | 0.00 / 0.16 | 0.00 / 0.25 |
| 200 | 0.46 / 0.31 | 0.55 / 0.43 | 0.40 / 0.33 | 0.49 / 0.52 |
| 300 | 1.16 / 0.48 | 1.37 / 0.68 | 1.04 / 0.51 | 1.27 / 0.82 |
| 400 | 1.97 / 0.66 | 2.35 / 0.94 | 1.79 / 0.71 | 2.23 / 1.15 |
| 500 | 2.87 / 0.84 | 3.46 / 1.22 | 2.64 / 0.91 | 3.37 / 1.51 |
| 600 | 3.86 / 1.04 | 4.72 / 1.53 | 3.59 / 1.14 | 4.70 / 1.92 |
| 700 | 4.95 / 1.25 | 6.16 / 1.86 | 4.65 / 1.37 | 6.28 / 2.39 |
| 800 | 6.14 / 1.48 | 7.79 / 2.23 | 5.82 / 1.63 | 8.17 / 2.91 |
| 900 | 7.46 / 1.72 | 9.67 / 2.65 | 7.13 / 1.90 | 10.45 / 3.50 |
| 1000 | 8.90 / 1.98 | 11.84 / 3.10 | 8.59 / 2.21 | 13.16 / 4.05 |
| 1100 | 10.51 / 2.27 | 14.35 / 3.57 | 10.24 / 2.54 | 16.26 / 4.57 |
| 1200 | 12.28 / 2.57 | 17.19 / 4.01 | 12.11 / 2.90 | 19.74 / 5.06 |

**Calls I made.**

- **Range is the independent variable** of the integration (RK4 over x, two steps per 5-unit table entry, about 2.3 m a step), so every table entry lands exactly on a step. The 1000-yard come-up is the same to 0.00001 mil at 1, 2, 4, 8 and 16 steps per entry. Building a solver takes about 0.3 ms.
- **Two flights, not one:** still air for drop, velocity and time; the reference crosswind for drift. The come-up is therefore independent of the wind.
- **`elev` and `windRef` are the ratio × 1000** (drop over range), as in the stub, not the arctangent, so `drop = −elev × range × 0.036` holds exactly at table entries. The difference is 0.003 mil at 20 mils.
- **Speed of sound is from temperature only** (331.3 × √(1 + T/273.15)), as the ticket says. Saturation pressure is Buck's 1981 formula. Standard air at the defaults is 1.2210 kg/m³ (50% humidity), 1.2249 dry.
- **Humidity at high temperature moves more than the ticket's 0.1 mil.** At 59 °F, 0% to 100% is well under 0.1 mil at 1000. At 100 °F it is 0.11 mil, because hot air holds several times the water. That is physics, and the test says so.
- **A bullet that cannot get there.** The setup screen's limits allow profiles that never reach 1200 (500 fps with a BC of 0.05 stops near 500 yards). Stepping in range fails when forward speed vanishes, so the flight ends when the bullet is under 5 m/s forward or falling steeper than 45°, and the rest of the table repeats the last real entry. Every number stays finite. The contract has no way to say "out of reach".

**Follow-ups for later tickets.**

- T22 / T23: nothing tells the player that a range is beyond what the bullet reaches (see above). If that matters, add a `reach` field to `Solver` (additive); `solveTable` already computes it.
- T13: `at()` interpolates `elev` linearly between 5-unit entries. Below about 15 yards the true curve is steep (the bullet is still climbing to the line of sight) and the interpolation is off by up to a mil, and `elev` at 0 is 0 by contract. Don't ask questions inside 25 yards.
- T23: `at()` returns a new object per call, as the stub did. Fine for a card; don't call it per frame per entity.
- The .308 wind bracket (≤ 3.1 at 1000) has no margin. If `LOADS` or the default air changes, expect that assertion to need a look before the solver does.

**Not verified.** No browser check: nothing here draws. Only one external reference source. The G1 curve has no external reference trajectory (all four loads are G7); it is covered by the table landmarks and the physics tests only. Metric profiles are checked against the imperial solve, not against an outside source.
