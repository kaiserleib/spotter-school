// Puts the sim tests' bot on the controls of a running dev build. `installBot` runs
// inside the page (pass it to Playwright's `page.evaluate`), so it must stay
// self-contained: no imports or closures from this file.
// Used by tools/release/screenshots.mjs and tools/ads/capture.mjs.

/**
 * Hands `world.input` to a god bot (it answers every question with the truth, the way
 * `tests/sim` plays) and returns nothing; `window.__ad` then holds `{ world(), hold, log }`.
 * `hold = true` stops the bot answering, so a question stays on screen for a still;
 * `log` collects the `events` named, with the frame they fired on.
 */
export async function installBot({ skill = 'expert', events = [] } = {}) {
  const { godBot, SKILLS } = await import('/tests/sim/bots.ts');
  const bot = godBot(SKILLS[skill] ?? SKILLS.expert);
  const world = () => window.__game.world;
  let started = null;
  const ad = (window.__ad = { world, hold: false, log: [] });
  window.__game.drive((w) => {
    if (started !== w) {
      bot.start(w);
      started = w;
      for (const ev of events) {
        w.events.on(ev, () =>
          ad.log.push({ ev, t: +w.run.time.toFixed(2), frame: window.__shots?.() ?? 0 }),
        );
      }
    }
    if (!ad.hold) bot.decide(w);
  });
}
