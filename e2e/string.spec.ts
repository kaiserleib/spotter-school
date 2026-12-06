import { expect, test } from '@playwright/test';
import { LESSON_TARGETS, STRIKES } from '../src/content/course';
import { XP } from '../src/content/xp';
import {
  answerElevWrong,
  answerQuestion,
  collectErrors,
  eventLog,
  itemIds,
  logEvents,
  mirage,
  padKeys,
  shot,
  tapItem,
  tapKey,
  tapNext,
  waitForAsk,
  waitForScene,
  waitForStep,
  world,
} from './helpers';

// A string of each kind, played by touch on the pad and in the scope. Every answer comes
// from `world.shot.truth`, which the solver worked out for the rifle: no come-up or hold
// is written here.
//
// A save with history mixes due items from earlier units into a string, so the strings
// that must ask one kind of question start from a new player's memory (`save=fresh`).

interface ItemGraded {
  item: number;
  right: boolean;
  credit: boolean;
}

test('u1-open: twelve come-ups typed by touch, then the results', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e&lesson=u1-open');
  await waitForScene(page, 'GameScene');
  const start = await world(page);
  expect(start.lesson).toBe('u1-open');
  expect(start.target).toBe(LESSON_TARGETS.open);

  for (let n = 1; n <= start.target; n++) {
    const g = await answerQuestion(page, async (s) => {
      expect(s.kind).toBe('dope');
      expect(s.steps).toEqual(['elev']);
      // The card is open for the whole string, so CARD has nothing to do.
      expect((await world(page)).cardOpen).toBe(true);
    });
    expect(g.right, `shot ${n}`).toBe(true);
    expect(g.hit, `shot ${n}`).toBe(true);
    expect(g.flown).toBe(true);
    expect((await world(page)).hits).toBe(n);
  }

  await waitForScene(page, 'ResultsOverlay');
  const end = await world(page);
  expect(end.phase).toBe('over');
  expect(end.counted).toBe(start.target);
  expect(end.hits).toBe(start.target);
  expect(end.misses).toBe(0);
  expect(end.xp).toBeGreaterThanOrEqual(start.target * XP.hit.open);
  expect(await itemIds(page)).toEqual(['continue', 'retry']);
  await tapItem(page, 'ResultsOverlay', 'continue');
  await waitForScene(page, 'CourseScene');
  expect(errors).toEqual([]);
});

test('a wrong answer shows the miss, and Mirage corrects it', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e&lesson=u1-open');
  await waitForScene(page, 'GameScene');
  await waitForAsk(page);
  expect((await mirage(page))?.showing).toBe('prompt');

  const g = await answerElevWrong(page);
  expect(g.right).toBe(false);
  expect(g.flown).toBe(true);
  expect(g.hit).toBe(false);
  expect(g.cause).toBe('elev');
  // Too much elevation was dialed: the shot went over the plate.
  expect(g.impactY).toBeGreaterThan(1);
  const w = await world(page);
  expect(w.counted).toBe(1);
  expect(w.hits).toBe(0);
  expect(w.misses).toBe(1);
  const m = await mirage(page);
  expect(m?.showing).toBe('correction');
  expect(m?.text.length).toBeGreaterThan(0);

  // The correction waits to be read: ENTER turns into NEXT, and NEXT brings the next question.
  await tapNext(page);
  await waitForAsk(page);
  expect((await mirage(page))?.showing).toBe('prompt');
  // An open string has no strikes: it goes on.
  expect((await world(page)).phase).toBe('play');
  expect(errors).toEqual([]);
});

test('u1-test: three wrong answers end in a cease-fire', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e&lesson=u1-test');
  await waitForScene(page, 'GameScene');
  await waitForAsk(page);
  const start = await world(page);
  expect(start.lives).toBe(STRIKES);
  // A Qualification is shot from memory: the card is shut and CARD is dead.
  expect(start.cardOpen).toBe(false);
  expect((await padKeys(page)).find((k) => k.cmd === 'card')?.live).toBe(false);

  for (let n = 1; n <= STRIKES; n++) {
    const g = await answerElevWrong(page);
    expect(g.right).toBe(false);
    const w = await world(page);
    expect(w.lives).toBe(STRIKES - n);
    if (n < STRIKES) {
      expect(w.ceasedFire).toBe(false);
      await tapNext(page);
    } else {
      expect(w.ceasedFire).toBe(true);
    }
  }

  await waitForScene(page, 'ResultsOverlay');
  const end = await world(page);
  expect(end.phase).toBe('over');
  expect(end.counted).toBe(STRIKES);
  expect(end.hits).toBe(0);
  expect(errors).toEqual([]);
});

test('u6-open: the clock is answered by tapping an option', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e&lesson=u6-open');
  await waitForScene(page, 'GameScene');

  for (let n = 1; n <= 4; n++) {
    const g = await answerQuestion(page, async (s) => {
      expect(s.kind).toBe('clock');
      expect(s.steps[0]).toBe('clockValue');
      // The pad is four options (NONE, HALF, MOST, FULL), not digits.
      const cmds = (await padKeys(page)).map((k) => k.cmd);
      expect(cmds).toEqual(expect.arrayContaining(['opt0', 'opt1', 'opt2', 'opt3']));
      expect(cmds).not.toContain('d0');
    });
    expect(g.right, `question ${n}`).toBe(true);
    // Nothing is fired for a clock question.
    expect(g.flown).toBe(false);
  }
  expect((await world(page)).hits).toBe(4);
  expect(errors).toEqual([]);
});

test('u9-open: range typed, the reticle dragged to the hold, SEND, a hit', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=fresh&seed=e2e&lesson=u9-open');
  await waitForScene(page, 'GameScene');

  for (let n = 1; n <= 3; n++) {
    const first = await waitForStep(page, 0);
    expect(first.kind).toBe('whole');
    expect(first.steps).toEqual(['range', 'windHold']);
    const g = await answerQuestion(page);
    const s = await shot(page);
    expect(s.grade?.hit, `shot ${n}`).toBe(true);
    expect(g.right).toBe(true);
    expect(g.flown).toBe(true);
    // The hold that was sent is the aim the drag left.
    expect(Math.abs(s.aimX - s.truth.wind)).toBeLessThan(0.05);
  }
  expect((await world(page)).hits).toBe(3);
  expect(errors).toEqual([]);
});

test('u1-peek: CARD opens the strip, and a peeked shot earns no credit', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute&save=mid&seed=e2e&lesson=u1-peek');
  await waitForScene(page, 'GameScene');
  await logEvents(page, 'itemGraded');

  // The card starts shut, and CARD is live.
  await waitForAsk(page);
  expect((await world(page)).cardOpen).toBe(false);
  const peeked = await answerQuestion(page, async () => {
    await tapKey(page, 'card');
    await expect.poll(async () => (await world(page)).cardOpen).toBe(true);
    expect((await world(page)).peeked).toBe(true);
  });
  expect(peeked.right).toBe(true);
  const afterPeek = await world(page);
  expect(afterPeek.xp).toBe(XP.peeked);
  let log = await eventLog<ItemGraded>(page, 'itemGraded');
  expect(log).toHaveLength(1);
  expect(log[0]?.right).toBe(true);
  expect(log[0]?.credit).toBe(false);

  // The next one is answered from memory: the card is shut again, and it counts.
  await waitForAsk(page);
  const clean = await world(page);
  expect(clean.cardOpen).toBe(false);
  expect(clean.peeked).toBe(false);
  const g = await answerQuestion(page);
  expect(g.right).toBe(true);
  log = await eventLog<ItemGraded>(page, 'itemGraded');
  expect(log).toHaveLength(2);
  expect(log[1]?.credit).toBe(true);
  expect((await world(page)).xp).toBe(XP.peeked + XP.hit.peek);
  expect(errors).toEqual([]);
});
