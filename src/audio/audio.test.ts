import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A context that, like a phone's, only starts from a gesture and stops when the page hides. */
class FakeContext {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 44100;
  destination = {};
  resumes = 0;
  starts = 0;
  private listeners: (() => void)[] = [];
  addEventListener(_type: string, fn: () => void): void {
    this.listeners.push(fn);
  }
  resume(): Promise<void> {
    this.resumes++;
    if (!FakeContext.inGesture) return Promise.reject(new Error('needs a gesture'));
    this.state = 'running';
    for (const fn of this.listeners) fn();
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }
  createGain(): unknown {
    return { gain: { value: 1, setTargetAtTime() {} }, connect() {} };
  }
  createDynamicsCompressor(): unknown {
    const p = { value: 0 };
    return { threshold: p, knee: p, ratio: p, attack: p, release: p, connect() {} };
  }
  createBuffer(): unknown {
    return { getChannelData: () => new Float32Array(8) };
  }
  createBufferSource(): unknown {
    return { buffer: null, connect() {}, start: () => void this.starts++ };
  }
  static inGesture = false;
  static last: FakeContext | null = null;
  constructor() {
    FakeContext.last = this;
  }
}

function fakeTarget() {
  const map = new Map<string, Set<() => void>>();
  return {
    addEventListener(type: string, fn: () => void) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      map.get(type)?.delete(fn);
    },
    fire(type: string) {
      for (const fn of [...(map.get(type) ?? [])]) fn();
    },
  };
}

describe('audio across backgrounding', () => {
  let doc: ReturnType<typeof fakeTarget> & { visibilityState: string };
  let win: ReturnType<typeof fakeTarget>;
  let audio: typeof import('./audio');

  const gesture = (): void => {
    FakeContext.inGesture = true;
    win.fire('pointerdown');
    FakeContext.inGesture = false;
  };
  const hide = (): void => {
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
  };
  const show = (): void => {
    doc.visibilityState = 'visible';
    doc.fire('visibilitychange');
  };

  beforeEach(async () => {
    vi.resetModules();
    doc = Object.assign(fakeTarget(), { visibilityState: 'visible' });
    win = fakeTarget();
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', Object.assign(win, { AudioContext: FakeContext }));
    audio = await import('./audio');
    audio.installAudio(win as unknown as EventTarget);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts on the first gesture', () => {
    expect(audio.isRunning()).toBe(false);
    gesture();
    expect(audio.isRunning()).toBe(true);
  });

  it('comes back on the first gesture after the page was hidden and shown', () => {
    gesture();
    hide();
    expect(audio.isRunning()).toBe(false);
    show(); // the browser refuses resume() here: no gesture
    expect(audio.isRunning()).toBe(false);
    gesture();
    expect(audio.isRunning()).toBe(true);
  });

  it('wakes a context that claims to be running after a return', () => {
    gesture();
    const ctx = FakeContext.last!;
    hide();
    FakeContext.inGesture = true; // a browser that lets resume() through on return
    show();
    FakeContext.inGesture = false;
    expect(ctx.state).toBe('running');
    const starts = ctx.starts;
    gesture();
    expect(ctx.starts).toBe(starts + 1); // the silent buffer iOS needs is played again
    gesture();
    expect(ctx.starts).toBe(starts + 1); // and only once
  });
});
