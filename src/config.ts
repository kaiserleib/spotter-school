// The game's identity, read from the one place the release tools also read.
import game from '../game.config.json';
import { version } from '../package.json';

export const GAME_NAME: string = game.name;
/** Upper-cased for the pixel font, which has no lower case in headings. */
export const GAME_TITLE = GAME_NAME.toUpperCase();
export const GAME_SLUG: string = game.slug;
/** Shown on the title screen. */
export const GAME_VERSION: string = version;
export const SITE_URL: string = game.site;
export const PRIVACY_URL = `${SITE_URL}privacy.html`;
