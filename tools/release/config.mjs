// The game's identity for the release and ad tools: game.config.json plus the
// package version. Nothing else in tools/ names the game.
import { readFileSync } from 'node:fs';

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
const game = read('game.config.json');

export const SLUG = game.slug;
export const NAME = game.name;
export const BUNDLE_ID = game.bundleId;
export const PUBLISHER = game.publisher;
export const SITE = game.site;
export const PRIVACY_URL = `${game.site}privacy.html`;
export const VERSION = read('package.json').version;
