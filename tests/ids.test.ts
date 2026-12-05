import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import '../src/art';
import '../src/gfx/ui';
import { SFX_IDS, SONG_IDS } from '../src/audio';
import { hasSprite } from '../src/gfx/sprite';
import { EVENT_TYPES } from './sim/harness';

// Modules are written apart, in parallel, and only agree on ids by convention: an
// sfx, song or sprite id that nothing defines fails silently at run time. This reads
// the source. When a ticket adds a sprite id prefix, add it to SPRITE_PREFIXES.

const SPRITE_PREFIXES = ['mirage', 'plate', 'patch', 'range', 'key', 'mark', 'icon', 'ui', 'fx'];

// While the game is being built in waves, events and sounds land before the code that
// uses them. With this on, "nothing emits it yet" and "nothing plays it yet" pass.
// The integration ticket (T24) turns it off and fills in the exact lists below.
const BUILDING = true;

// Sprites drawn by one ticket and defined by another in the same wave (T09 draws these by
// id; T05 defines them). Excused only while BUILDING: drawing code skips a missing sprite.
const SPRITES_PENDING: readonly string[] = BUILDING
  ? [
      'range_hills_far',
      'range_hills_near',
      'range_berm',
      'range_cactus',
      'range_rock',
      'range_stand',
      'icon_lock',
    ]
  : [];

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (name.endsWith('.ts') && !name.endsWith('.test.ts')) out.push(path);
  }
  return out;
}

const FILES = sources('src').map((path) => ({ path, text: readFileSync(path, 'utf8') }));
const ALL = FILES.map((f) => f.text).join('\n');

function matches(re: RegExp, text = ALL): string[] {
  return [...text.matchAll(re)].map((m) => m[1] as string);
}

describe('id audit', () => {
  const events = FILES.find((f) => f.path.endsWith(join('engine', 'events.ts')))!.text;
  const body = events.slice(events.indexOf('export interface GameEvents'));
  const keys = matches(/^ {2}([a-zA-Z]+): /gm, body.slice(0, body.indexOf('\n}\n')));

  it('every event in GameEvents has an emitter and a listener', () => {
    expect(keys.length).toBeGreaterThan(5);
    const emitted = new Set(matches(/\bemit\(\s*'([a-zA-Z]+)'/g));
    const heard = new Set(matches(/\bon\(\s*'([a-zA-Z]+)'/g));
    if (BUILDING) return;
    // Emitted by nobody on purpose.
    const unemitted: string[] = [];
    expect(keys.filter((k) => !emitted.has(k)).sort()).toEqual(unemitted.sort());
    // Heard by nobody on purpose: a marker for tools and tests.
    const silent: string[] = [];
    expect(keys.filter((k) => !heard.has(k)).sort()).toEqual(silent.sort());
  });

  it('the sim harness logs every event', () => {
    expect([...EVENT_TYPES].sort()).toEqual([...keys].sort());
  });

  it('every sfx id emitted has a preset, and every preset is used', () => {
    const used = new Set([
      ...matches(/emit\(\s*'sfx',\s*\{\s*id:\s*'([a-z_]+)'/g),
      // `cond ? 'a' : 'b'` forms and the menus' helper.
      ...matches(/emit\(\s*'sfx',\s*\{\s*id:[^}]*?\?\s*'([a-z_]+)'/g),
      ...matches(/emit\(\s*'sfx',\s*\{\s*id:[^}]*?:\s*'([a-z_]+)'/g),
      ...matches(/\bsfx\('([a-z_]+)'\)/g),
      ...matches(/\bplaySfx\('([a-z_]+)'/g),
    ]);
    const known = new Set<string>(SFX_IDS);
    expect([...used].filter((id) => !known.has(id))).toEqual([]);
    if (!BUILDING) expect(SFX_IDS.filter((id) => !used.has(id))).toEqual([]);
  });

  it('every song requested exists', () => {
    const asked = new Set([
      ...matches(/emit\(\s*'songRequested',\s*\{\s*id:\s*'([a-z0-9_]+)'/g),
      ...matches(/\bplaySong\('([a-z0-9_]+)'/g),
      ...matches(/\bfadeTo\('([a-z0-9_]+)'/g),
    ]);
    expect(asked.size).toBeGreaterThan(0);
    expect([...asked].filter((id) => !SONG_IDS.includes(id))).toEqual([]);
  });

  it('every sprite id named in the source is defined', () => {
    const re = new RegExp(`'((?:${SPRITE_PREFIXES.join('|')})_[a-z0-9_]+)'`, 'g');
    const ids = new Set(matches(re));
    expect(ids.size).toBeGreaterThan(0);
    // Anything that looks like a sprite id is either a sprite or a sound.
    const sounds = new Set<string>(SFX_IDS);
    const missing = [...ids].filter((id) => !hasSprite(id) && !sounds.has(id));
    expect(missing.filter((id) => !SPRITES_PENDING.includes(id))).toEqual([]);
  });
});
