import type { SongDef } from '../song';
import { theme } from './theme';

/** Every song, by id. Add a file per song and register it here. */
export const SONGS: Record<string, SongDef> = { theme };
export const SONG_IDS = Object.keys(SONGS);
