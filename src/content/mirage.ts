// Everything Mirage says (docs/design.md → "Mirage"). Slow, dry, short sentences; never
// cruel, never cheerful. Upper case, only characters the 'ui' font has. A line is at most
// two bubble rows of MIRAGE_LINE_WIDTH with its placeholders filled by their longest values.
import type { LessonKind, MirageMood, MissCause } from '../sim/types';

/** Characters in one row of his bubble. */
export const MIRAGE_LINE_WIDTH = 30;
/** Most rows a line may wrap to. */
export const MIRAGE_MAX_ROWS = 2;

/**
 * What a string is, by unit; 0 is Cold Bore (`LessonSpec.unit`). Each fits one bubble row,
 * and so does every OPEN_LINES entry, so "intro + open line" is always a full bubble.
 */
export const STRING_INTROS: readonly string[] = [
  'COLD BORE. ONE SHOT COUNTS.',
  'YOUR DOPE, 100 TO 600.',
  'YOUR DOPE, 700 TO 1000.',
  'THE RETICLE. READ IT.',
  'MILLING. THE BIG PLATES.',
  'MILLING. THE SMALL PLATES.',
  'THE CLOCK. WHAT WIND IS WORTH.',
  'YOUR WIND, 100 TO 1000.',
  'WIND CALLS. SPEED AND ANGLE.',
  'THE WHOLE SHOT. RANGE, WIND.',
  'THE MATCH. STAGES OF 8.',
];

/** The second half of an opening, by what kind of string it is. One bubble row each. */
export const OPEN_LINES: Readonly<Record<LessonKind, readonly string[]>> = {
  open: ["CARD'S OPEN. ENJOY IT.", 'THE CARD IS UP. READ IT.', 'NO HURRY. THE CARD IS OPEN.'],
  peek: ["CARD'S SHUT. PEEKING COSTS.", "PEEK IF YOU MUST. I'LL KNOW."],
  test: ['QUALIFICATION. THREE MISSES.', 'NO CARD. MISS THREE, GO HOME.'],
  review: ['ONLY THE FIRST SHOT IS COLD.', "NO WARM-UP. THAT'S THE POINT."],
  match: ['THE CLOCK RUNS. NO CARD.', 'SHOOTER READY. STAND BY.'],
};

/** `{n}` is replaced with the number an event carries (guilt: days away, 2 or more). */
export const MIRAGE_LINES: Readonly<Record<MirageMood, readonly string[]>> = {
  open: [
    ...OPEN_LINES.open,
    ...OPEN_LINES.peek,
    ...OPEN_LINES.test,
    ...OPEN_LINES.review,
    ...OPEN_LINES.match,
  ],
  // Fallbacks only: a real correction is built from CORRECTIONS.
  correct: ['MISS.', 'NO STEEL.', 'NOT THAT ONE.', 'MISS. SLOW DOWN.'],
  praise: [
    'IMPACT.',
    'ADEQUATE.',
    'THAT WILL DO.',
    "CORRECT. DON'T GLOAT.",
    'FINE. AGAIN.',
    'I SAW THAT. KEEP IT.',
    'GOOD. DO IT TWICE.',
    'NOTED. IN YOUR FAVOR.',
    'NO COMPLAINTS. YET.',
  ],
  peek: [
    'LOOKING IT UP. NOTED.',
    'THE CARD AGAIN. NOTED.',
    'TAKE YOUR TIME. NO CREDIT.',
    'READ IT WELL. IT GOES AWAY.',
  ],
  strike: ['THAT IS {n}.', "MISS {n}. I'M COUNTING.", 'STRIKE {n}. SLOW DOWN.'],
  cease: [
    'CEASE FIRE. OFF THE LINE.',
    "CEASE FIRE. THAT'S THREE.",
    'CEASE FIRE. BOLT BACK. GO REST.',
    'CEASE FIRE. COME BACK COOLER.',
  ],
  pass: [
    "QUALIFIED. DON'T LET IT GO TO YOUR HEAD.",
    'QUALIFIED. TAKE THE PATCH.',
    "PASSED. I'VE SEEN WORSE.",
    'QUALIFIED. THE NEXT ONE IS HARDER.',
    "THAT'S A PASS. SEW IT ON STRAIGHT.",
    'QUALIFIED. BARELY COUNTS. IT COUNTS.',
  ],
  guilt: [
    "{n} DAYS. THE WIND DIDN'T TAKE {n} DAYS OFF.",
    "{n} DAYS. YOUR DOPE DIDN'T KEEP.",
    "GONE {n} DAYS. I DIDN'T MOVE. OBVIOUSLY.",
    '{n} DAYS AWAY. THE STEEL GOT LONELY.',
    '{n} DAYS. I COUNTED. SLOWLY.',
    'BACK AFTER {n} DAYS. COLD BORE FIRST.',
  ],
  coldHit: [
    'COLD BORE, ON STEEL.',
    "FIRST ROUND HIT. THAT'S THE ONE THAT COUNTS.",
    'COLD AND ON. WRITE IT DOWN.',
    'COLD BORE HIT. HM.',
  ],
  coldMiss: [
    'COLD BORE, IN THE DIRT.',
    'COLD MISS. THE REST ARE PRACTICE.',
    'FIRST ROUND, NO STEEL. NOTED.',
    'COLD BORE MISS. TOMORROW, THEN.',
  ],
  stage: [
    'STAGE {n}. SHOOTER READY.',
    'STAGE {n}. ON THE CLOCK.',
    'STAGE {n}. PAR TIME RUNS.',
    'STAGE {n}. SAME STEEL, NEW WIND.',
  ],
};

/**
 * The title screen, when there is nothing to scold: `fresh` for a player who has never
 * finished a string, `back` for one who was here today or yesterday. (Two days or more
 * away is `MIRAGE_LINES.guilt`.)
 */
export const TITLE_LINES: Readonly<Record<'fresh' | 'back', readonly string[]>> = {
  fresh: [
    "I'M MIRAGE. I SPOT. YOU SHOOT.",
    'NEW SHOOTER. GOOD. NO BAD HABITS YET.',
    'WELCOME TO THE LINE. NO HURRY.',
  ],
  back: [
    "YOU'RE BACK. THE STEEL IS WHERE YOU LEFT IT.",
    "RANGE IS HOT. WHEN YOU'RE READY.",
    'SAME STEEL. NEW WIND. PICK A STRING.',
    'ON TIME. I NOTICED. CARRY ON.',
  ],
};

/**
 * The placeholders a correction for each cause may use; the mascot module must be able to
 * fill all of them for any miss with that cause.
 *
 * - `{said}`, `{was}`: what was said and what was right, formatted with units ("520 YD",
 *   "1.4 MIL"). For `clockValue` the value's name (NONE, HALF, MOST, FULL); for `clockHold`
 *   the side (LEFT, RIGHT).
 * - `{off}`: how far the shot landed from the plate's centre, bare ("0.3").
 * - `{dir}`: where it landed: LOW, HIGH, LEFT or RIGHT.
 * - `{from}`: the wind's clock hour ("3").
 * - `{range}`: the stated range with its unit ("700 YD").
 */
export const CORRECTION_VARS: Readonly<Record<MissCause, readonly string[]>> = {
  // A `mill` question flies no shot, so a range miss has no {dir} or {off} by default.
  range: ['said', 'was'],
  elev: ['said', 'was', 'off', 'dir', 'range'],
  wind: ['said', 'was', 'off', 'dir', 'from', 'range'],
  windSide: ['said', 'was', 'off', 'dir', 'from'],
  reading: ['said', 'was'],
  clockValue: ['said', 'was', 'from'],
  clockHold: ['said', 'was', 'from'],
  time: [],
  // The Hunt: the hold-over that was laid and the one the range wanted, and the impact.
  hold: ['said', 'was', 'off', 'dir'],
};

export const CORRECTIONS: Readonly<Record<MissCause, readonly string[]>> = {
  range: [
    'YOU SAID {said}. IT WAS {was}.',
    '{was}, NOT {said}. CHECK YOUR MATH.',
    'RANGE WAS {was}. YOU SAID {said}.',
    'CALLED {said}. THE PLATE IS AT {was}.',
  ],
  elev: [
    '{dir}, {off}. YOU DIALED {said}. IT WAS {was}.',
    '{range} IS {was}. YOU DIALED {said}.',
    '{off} {dir}. YOUR {range} DOPE IS {was}.',
    '{dir} BY {off}. {range} WANTS {was}.',
  ],
  wind: [
    '{off} {dir}. YOU HELD {said}. IT WAS {was}.',
    '{dir}, {off}. WIND FROM {from} WANTED {was}.',
    'GOOD SIDE, BAD NUMBER. {was}, NOT {said}.',
    'HELD {said} AT {range}. IT NEEDED {was}.',
  ],
  windSide: [
    'WIND WAS FROM {from}. YOU HELD THE WRONG SIDE.',
    '{off} {dir}. WIND FROM {from}. HOLD INTO IT.',
    'WRONG SIDE. WIND FROM {from} PUSHED IT {dir}.',
    'YOU HELD {said}. IT WAS {was}. OTHER SIDE.',
  ],
  reading: [
    'YOU READ {said}. IT WAS {was}.',
    '{was}, NOT {said}. COUNT THE MARKS.',
    'IT SPANS {was}. YOU SAID {said}.',
    '{said}? LOOK AGAIN. {was}.',
  ],
  clockValue: [
    'WIND FROM {from} IS WORTH {was}. NOT {said}.',
    "{from} O'CLOCK IS WORTH {was}. YOU SAID {said}.",
    'YOU SAID {said}. FROM {from} IT IS {was}.',
  ],
  clockHold: [
    'WIND FROM {from}. HOLD {was}. YOU SAID {said}.',
    'HOLD INTO THE WIND. FROM {from}, THAT IS {was}.',
    '{was}, NOT {said}. THE WIND IS FROM {from}.',
  ],
  time: [
    'PAR TIME. THE STAGE IS OVER.',
    'OUT OF TIME. THE REST ARE MISSES.',
    "TIME. I WAIT. THE CLOCK DOESN'T.",
  ],
  // The Hunt: ranged well enough, held too high or too low.
  hold: [
    'RANGE WAS GOOD. HELD {said}, NEEDED {was}.',
    '{dir}, {off}. YOU HELD {said}. IT WANTED {was}.',
    'RIGHT RANGE, WRONG HOLD. {was}, NOT {said}.',
    'YOU RANGED IT. THEN {dir} BY {off}. HOLD {was}.',
  ],
};

// --- The Hunt (docs/design.md → "The Hunt") ---
// The same voice. He talks about the shot: where it went and why. Never about the animal
// beyond where it stood, and never about dying.

/** What a hunt string is, by its kind, in place of `STRING_INTROS`. One bubble row each. */
export const HUNT_INTROS: Readonly<Record<'open' | 'peek' | 'test', string>> = {
  open: 'THE HUNT. RANGE BY THE CHEST.',
  peek: 'THE HUNT. HOLD OVER, NO DIALS.',
  test: 'THE HUNT. VITALS OR NOTHING.',
};

/**
 * What he says in the Hunt where a line of `MIRAGE_LINES` would talk about steel.
 * `vital`: now and then after a shot in the vital zone (`praise`). `body`: a hit on the
 * animal outside it, which he treats as worse than a clean miss; `{dir}` and `{off}` are
 * the impact from the middle of the vital zone. `cease` and `pass` end a hunt
 * Qualification. `coldHit` and `coldMiss`: a hunt shot that was the day's cold bore.
 */
export const HUNT_LINES: Readonly<
  Record<'vital' | 'body' | 'cease' | 'pass' | 'coldHit' | 'coldMiss', readonly string[]>
> = {
  vital: [
    'VITALS. THE ONLY KIND THAT COUNTS.',
    'IN THE VITALS. THAT IS THE SHOT.',
    'VITALS. RANGED IT, HELD IT.',
    'CLEAN. THAT ONE YOU TAKE.',
    'VITALS. I HAVE NOTHING TO ADD.',
  ],
  body: [
    'ON THE ANIMAL, NOT THE VITALS. {dir}, {off}.',
    "{dir}, {off}. THAT'S THE SHOT YOU DON'T TAKE.",
    'HIT, AND WRONG. {dir} OF THE VITALS BY {off}.',
    'A CLEAN MISS IS BETTER. {dir}, {off}.',
  ],
  cease: ["CEASE FIRE. THREE YOU DON'T TAKE.", 'CEASE FIRE. UNLOAD. WE WALK OUT.'],
  pass: ['QUALIFIED. RANGE IT, HOLD IT, EVERY TIME.', 'PASSED. TAKE THE PATCH. KEEP THE HABIT.'],
  coldHit: ['COLD BORE, IN THE VITALS.', 'FIRST ROUND, VITALS. WRITE IT DOWN.'],
  coldMiss: ['COLD BORE, NOT THE VITALS.', 'COLD MISS. OUT HERE THAT IS THE ONE.'],
};

/**
 * Corrections for a hunt shot, where the plain ones would talk about a plate or a dial.
 * `range`: the range was said wrong, so the hold was for another distance (`{said}`,
 * `{was}` are ranges; `{dir}`, `{off}` the impact). `wind`: the hold-off was wrong
 * (`{said}`, `{was}` are holds with their side). `calm`: there was no wind and the shot was
 * held off anyway. A hold-over that was wrong is `CORRECTIONS.hold`; a hold-off to the
 * wrong side is `CORRECTIONS.windSide`.
 */
export const HUNT_CORRECTIONS: Readonly<Record<'range' | 'wind' | 'calm', readonly string[]>> = {
  range: [
    'YOU SAID {said}. IT WAS {was}. {dir}, {off}.',
    '{was}, NOT {said}. SO IT WENT {dir}, {off}.',
    'IT STOOD AT {was}. YOU SAID {said}. {dir}.',
  ],
  wind: [
    '{dir}, {off}. HELD {said} FOR WIND. NEEDED {was}.',
    'THE WIND TOOK IT {dir}, {off}. HOLD {was}.',
    'ELEVATION WAS FINE. WIND: {was}, NOT {said}.',
  ],
  calm: [
    'NO WIND. YOU HELD {said} ANYWAY. {dir}, {off}.',
    'THERE WAS NO WIND. {dir} BY {off}. HOLD CENTER.',
  ],
};

/**
 * A range miss on a shot that was flown (`whole`): the said range dialed the wrong come-up,
 * so there is an impact to name as well. Uses `{dir}` and `{off}` on top of `range`'s own.
 */
export const RANGE_FLOWN_CORRECTIONS: readonly string[] = [
  '{dir}, {off}. YOU SAID {said}. IT WAS {was}.',
  '{off} {dir}. THE PLATE IS AT {was}, NOT {said}.',
  'WRONG RANGE, SO {dir} BY {off}. IT WAS {was}.',
];

/** Replaces each `{key}` that `vars` has; an unknown placeholder is left as written. */
export function fillLine(text: string, vars: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.hasOwn(vars, key) ? String(vars[key]) : whole,
  );
}

/** Greedy word wrap. A word longer than `width` is broken across rows. */
export function wrapLine(text: string, width = MIRAGE_LINE_WIDTH): string[] {
  const rows: string[] = [];
  let row = '';
  for (let word of text.split(/\s+/)) {
    if (word.length === 0) continue;
    if (row.length > 0 && row.length + 1 + word.length <= width) {
      row += ' ' + word;
      continue;
    }
    if (row.length > 0) rows.push(row);
    while (word.length > width) {
      rows.push(word.slice(0, width));
      word = word.slice(width);
    }
    row = word;
  }
  if (row.length > 0) rows.push(row);
  return rows;
}
