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

// Events nothing emits, and events nothing in `src` listens to, each with its reason. The
// audit fails on any other: an event with no emitter or no listener is a dropped wire.
const UNEMITTED: string[] = [
  // Nothing in a string freezes the frame (a shot's weight is its flight); fx still listens.
  'hitstop',
  // GameScene pauses from the HUD button and Esc / P itself; the event stays as the way a
  // tool or a module asks for the pause menu (GameScene listens).
  'pauseRequested',
];
const SILENT: string[] = [
  // Progress for tools and logs: the HUD reads `world.lesson` instead.
  'lessonProgress',
];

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
    // Emitted by nobody on purpose.
    const unemitted: string[] = UNEMITTED;
    expect(keys.filter((k) => !emitted.has(k)).sort()).toEqual([...unemitted].sort());
    // Heard by nobody on purpose.
    const silent: string[] = SILENT;
    expect(keys.filter((k) => !heard.has(k)).sort()).toEqual([...silent].sort());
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
      // Payloads built once and emitted by name (`emit('sfx', SFX_CEASE)`).
      ...matches(/\bSFX_[A-Z_]+ = Object\.freeze\(\{\s*id:\s*'([a-z_]+)'/g),
    ]);
    const known = new Set<string>(SFX_IDS);
    expect([...used].filter((id) => !known.has(id))).toEqual([]);
    expect(SFX_IDS.filter((id) => !used.has(id))).toEqual([]);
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
    expect(missing).toEqual([]);
  });
});
