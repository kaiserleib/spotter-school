export type DebugSaveId = 'fresh' | 'mid' | 'all';

export interface DebugFlags {
  /** FPS, tick time, entity counts, hitboxes. */
  readonly debug: boolean;
  /** `window.__perf` without the overlay or hitboxes, so measuring doesn't add drawing. */
  readonly perf: boolean;
  /** The player can't be hurt. */
  readonly god: boolean;
  /** Boot straight into a run, with the feature tickets' test keys live. */
  readonly sandbox: boolean;
  readonly seed: string | null;
  /**
   * "Jump to moment": start the lesson with this many hands already counted. Store
   * screenshots and ad capture depend on it; `?lesson=` picks the lesson.
   */
  readonly t: number | null;
  /** Boot straight into this lesson (an id from `content/course.ts`). */
  readonly lesson: string | null;
  /** Shift today's day number by this many days, to test streaks and due dates. */
  readonly day: number;
  /** Force the logical buffer height (400..520), for HUD screenshots. */
  readonly h: number | null;
  /** Boot with a crafted in-memory save; the stored one is untouched. */
  readonly save: DebugSaveId | null;
  /** Start with audio muted, for automated/browser checks. */
  readonly mute: boolean;
  /** Strings are played on the turrets whatever the INPUT setting says. */
  readonly turrets: boolean;
  /** Strings are played with a turret and the number keys together, whatever INPUT says. */
  readonly both: boolean;
}

function num(v: string | null): number | null {
  if (v === null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Cheat flags work only in dev builds; `?seed=` is allowed everywhere so runs can be shared. */
export function parseFlags(search: string, dev: boolean): DebugFlags {
  const q = new URLSearchParams(search);
  const seed = q.get('seed');
  const save = q.get('save');
  return Object.freeze({
    debug: dev && q.has('debug'),
    perf: dev && (q.has('perf') || q.has('debug')),
    god: dev && q.has('god'),
    sandbox: dev && q.has('sandbox'),
    seed: seed ? seed : null,
    t: dev ? num(q.get('t')) : null,
    lesson: dev ? q.get('lesson') || null : null,
    day: dev ? (num(q.get('day')) ?? 0) : 0,
    h: dev ? num(q.get('h')) : null,
    save: dev && (save === 'fresh' || save === 'mid' || save === 'all') ? save : null,
    mute: dev && q.has('mute'),
    turrets: dev && q.has('turrets'),
    both: dev && q.has('both'),
  });
}

export const flags: DebugFlags = parseFlags(
  typeof location === 'undefined' ? '' : location.search,
  import.meta.env.DEV,
);
