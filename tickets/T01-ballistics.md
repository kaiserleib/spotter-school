# T01 — The solver
Status: todo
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
- [ ] The stub's physics is gone and nothing else in the repo had to change to compile
- [ ] The reference tests pass, and Notes says where the reference numbers came from and how far off the solver is
- [ ] Notes lists the come-up and wind for all four loads at 100-yard steps (the table a later ticket will eyeball)
- [ ] build, test, lint pass; committed

## Out of scope
Spin drift, Coriolis, range wind, truing. The calculator screen (T23).

## Contracts touched
Implements the `src/ballistics` contract; changes none.

## Ports
Dev server `5101` (`npm run dev -- --port 5101`), always with `?mute` on the URL. E2E: `E2E_PORT=5151 npm run e2e`.

## Contract changes
*(Filled in by the implementer.)*

## Notes
*(Filled in by the implementer.)*
