import type { SongDef } from '../song';
import { match } from './match';
import { range } from './range';
import { theme } from './theme';

/** Every song, by id. Add a file per song and register it here. */
export const SONGS: Record<string, SongDef> = { theme, range, match };
export const SONG_IDS = Object.keys(SONGS);
