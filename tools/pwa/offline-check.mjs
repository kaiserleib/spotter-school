// Checks the built app the way GitHub Pages will serve it: from a sub-path, and then
// again with the network off. Run `npm run build` first.
//
//   node tools/pwa/offline-check.mjs [--shots <dir>]
//
// It copies dist/ under <tmp>/<slug>/, serves <tmp> on PORT (default 5125), loads
// http://localhost:PORT/<slug>/ in Chromium, waits for the service worker to take the
// page, goes offline, reloads and goes on through onboarding into the app by keyboard.
// `--shots` writes a screenshot of each step. Exits non-zero if anything is wrong.
import { chromium } from '@playwright/test';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { slug, name } = JSON.parse(readFileSync(join(root, 'game.config.json'), 'utf8'));
const port = Number(process.env.PORT ?? 5125);
const shotsAt = process.argv.indexOf('--shots');
const shots = shotsAt > 0 ? process.argv[shotsAt + 1] : null;

const dist = join(root, 'dist');
if (!existsSync(join(dist, 'sw.js'))) {
  console.error('offline-check: dist/sw.js not found. Run `npm run build` first.');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

const site = mkdtempSync(join(tmpdir(), 'offline-check-'));
cpSync(dist, join(site, slug), { recursive: true });

const requests = [];
const server = createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  requests.push(path);
  let file = normalize(join(site, path));
  if (!file.startsWith(site)) return void res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return void res.writeHead(404).end('not found');
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(port, ok));

const base = `http://localhost:${port}/${slug}/`;
const problems = [];
/** Enter presses after the offline reload: onboarding's three, then on into the app. */
const STEPS = 5;
const browser = await chromium.launch();
let failed = false;

function check(ok, what) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed = true;
}

/** How many different colours the game canvas shows: a blank or crashed page has one. */
async function canvasColours(page) {
  const png = await page.locator('#game').screenshot();
  return page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, img.width, img.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 16) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return seen.size;
  }, png.toString('base64'));
}

async function shot(page, name) {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
}

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 700 } });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`requestfailed: ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`);
  });

  // 1. Online, from the sub-path.
  await page.goto(`${base}?mute`);
  await page.waitForTimeout(1500);
  check((await canvasColours(page)) > 8, `the app draws at ${base}`);
  check(
    requests.every((p) => p.startsWith(`/${slug}/`)),
    `every request stays under /${slug}/ (${requests.length} requests)`,
  );
  await shot(page, '1-online-title');

  // 2. The service worker installs, precaches what the build emitted and takes the page.
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((ok) =>
        navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }),
      );
    const keys = await caches.keys();
    const cached = [];
    for (const k of keys)
      for (const r of await (await caches.open(k)).keys()) cached.push(new URL(r.url).pathname);
    return { scope: reg.scope, keys, cached };
  });
  check(sw.scope === base, `service worker scope is ${sw.scope}`);
  check(sw.keys.length === 1 && sw.keys[0].startsWith(`${slug}-`), `one cache: ${sw.keys}`);
  const swSource = readFileSync(join(dist, 'sw.js'), 'utf8');
  const precache = JSON.parse(/self\.__PRECACHE = (\{.*\});/.exec(swSource)[1]).files;
  const missing = precache.filter(
    (f) => !sw.cached.includes(`/${slug}/${f === './' ? '' : f}`) || !existsSync(join(dist, f)),
  );
  check(
    missing.length === 0,
    `all ${precache.length} precached files are in dist/ and in the cache ${missing.join(' ')}`,
  );
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const linked = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
  check(
    linked.length > 0 && linked.every((f) => precache.includes(f)),
    `everything index.html loads is precached (${linked.join(', ')})`,
  );

  // 3. Network off: reload, with and without a query string, and play.
  await context.setOffline(true);
  const before = requests.length;
  await page.reload();
  await page.waitForTimeout(1500);
  check((await canvasColours(page)) > 8, 'the app draws after an offline reload');
  await shot(page, '2-offline-title');
  await page.goto(`${base}?seed=OFFLINE`);
  await page.waitForTimeout(1500);
  check((await canvasColours(page)) > 8, 'the app draws offline with a query string');
  // The browser's own update check for sw.js is not a page request and may still get out.
  const leaked = requests.slice(before).filter((p) => !p.endsWith('/sw.js'));
  check(leaked.length === 0, `the server saw no page request while offline ${leaked.join(' ')}`);
  const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
  check(manifest.name === name, 'the manifest is served offline');
  const icon = await page.evaluate(async () => (await fetch('icons/icon-192.png')).status);
  check(icon === 200, 'the icon is served offline');

  // A new player, offline: Enter walks the focused item of each screen, from onboarding
  // on. Production builds have no dev hooks, so this is by keyboard and judged by the
  // picture changing; the screenshots are the evidence of where it got to.
  let last = await page.locator('#game').screenshot();
  await shot(page, '3-offline-step-0');
  let moved = 0;
  for (let step = 1; step <= STEPS; step++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);
    const now = await page.locator('#game').screenshot();
    if (!now.equals(last)) moved++;
    last = now;
    await shot(page, `3-offline-step-${step}`);
  }
  check(moved >= STEPS - 1, `Enter moved the app on ${moved} of ${STEPS} times offline`);
  check((await canvasColours(page)) > 8, 'the app still draws after that');
  await page.reload();
  await page.waitForTimeout(1500);
  const saved = await page.evaluate((key) => localStorage.getItem(key) !== null, `${slug}.save`);
  check(saved, 'the save is there after another offline reload');
  await shot(page, '4-offline-reloaded');

  check(problems.length === 0, `no console errors or failed requests ${problems.join(' | ')}`);
} finally {
  await browser.close();
  server.close();
  rmSync(site, { recursive: true, force: true });
}

console.log(failed ? 'offline-check: FAILED' : 'offline-check: passed');
process.exit(failed ? 1 : 0);
