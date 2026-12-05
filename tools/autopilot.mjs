// Puts the sim tests' bot on the controls of a running dev build. `installBot` runs
// inside the page (pass it to Playwright's `page.evaluate`), so it must stay
// self-contained: no imports or closures from this file.
// Used by tools/release/screenshots.mjs and tools/ads/capture.mjs.

/**
 * Hands `world.input` to a god bot and returns nothing; `window.__ad` then holds
 * `{ world(), pin, log }`. `pin = {x, y}` holds the player at a spot instead of
 * where the bot would go; `log` collects the `events` named, with the frame they fired on.
 */
export async function installBot({ skill = 'expert', events = [] } = {}) {
  const [{ godBot, SKILLS }, { input }] = await Promise.all([
    import('/tests/sim/bots.ts'),
    import('/src/input/index.ts'),
  ]);
  const bot = godBot(SKILLS[skill] ?? SKILLS.expert);
  const world = () => window.__game.world;
  let started = null;
  const ad = (window.__ad = { world, pin: null, log: [] });
  input.writeIntent = (out) => {
    const w = world();
    if (!w) return;
    if (started !== w) {
      bot.start(w);
      started = w;
    }
    bot.decide(w);
    if (ad.pin) {
      out.targetX = ad.pin.x;
      out.targetY = ad.pin.y;
      out.x = out.y = 0;
    }
  };
  for (const ev of events) {
    world().events.on(ev, () =>
      ad.log.push({ ev, t: +world().run.time.toFixed(2), frame: window.__shots?.() ?? 0 }),
    );
  }
}
