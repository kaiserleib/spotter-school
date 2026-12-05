import type { ItemGrade, MirageMood, MissCause, QuestionKind, StepKind } from '../sim/types';

type Listener<P> = (payload: P) => void;
type ListenerMap<E> = { [K in keyof E]?: Listener<E[K]>[] };

/**
 * Synchronous typed event bus. Listener arrays are copy-on-write, so `emit`
 * doesn't allocate and listeners may subscribe or unsubscribe mid-dispatch
 * (the change takes effect on the next emit).
 */
export class EventBus<E extends object> {
  private listeners: ListenerMap<E> = {};

  on<K extends keyof E>(type: K, fn: Listener<E[K]>): () => void {
    this.listeners[type] = [...(this.listeners[type] ?? []), fn];
    return () => this.off(type, fn);
  }

  off<K extends keyof E>(type: K, fn: Listener<E[K]>): void {
    const list = this.listeners[type];
    if (!list) return;
    const i = list.indexOf(fn);
    if (i < 0) return;
    this.listeners[type] = list.length === 1 ? undefined : list.filter((_, j) => j !== i);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const list = this.listeners[type];
    if (!list) return;
    for (let i = 0; i < list.length; i++) (list[i] as Listener<E[K]>)(payload);
  }

  /** Removes listeners for one event type, or all of them. */
  clear(type?: keyof E): void {
    if (type === undefined) this.listeners = {};
    else this.listeners[type] = undefined;
  }
}

/** Payload for events that carry no data; emit them with `{}`. */
export type NoPayload = Record<string, never>;

/**
 * Everything modules say to each other. Add events at the end; never change a payload.
 * Positions are playfield px; angles are mils.
 */
export interface GameEvents {
  // --- Run flow ---
  /** A string began. `time` is the number of shots it was started with already counted (`?t=`). */
  runStarted: { time: number };
  /** XP gained. `score` is the string's XP so far. */
  scoreChanged: { score: number; delta: number; x: number; y: number };
  /** A miss, in a Qualification. */
  lifeLost: { livesLeft: number };
  /** The string ended: finished (true) or cease-fire on the third miss (false). */
  runOver: { victory: boolean };
  // --- The shot (emitted by the shot module) ---
  /** A new question is on screen. */
  questionAsked: { kind: QuestionKind; items: number[] };
  /** Step `index` of the question is waiting for an answer. */
  stepAsked: { step: StepKind; index: number };
  /** The typed entry or the wind side changed. */
  entryChanged: { text: string; side: -1 | 1 };
  /** A step was answered. `value` is in mils for angles, the range unit for a range, the option index for a choice. */
  stepAnswered: { step: StepKind; value: number };
  zoomChanged: { zoom: 1 | 2 };
  /** The trigger broke. The bullet lands `tof` seconds later. */
  shotFired: { tof: number; range: number };
  /** The bullet arrived: on the plate, or `x`, `y` mils from its centre (+x right, +y up). */
  shotLanded: { hit: boolean; x: number; y: number; range: number };
  /** The question was graded. The full grade is in `world.shot.grade`. */
  questionGraded: {
    kind: QuestionKind;
    right: boolean;
    cause: MissCause | null;
    items: ItemGrade[];
    flown: boolean;
  };
  /** The feedback has finished and the shot module is idle again. */
  questionOver: { right: boolean };
  // --- The lesson (emitted by the lesson module) ---
  /** Memory was updated for a graded item. `credit`: right with the card shut and no peek. */
  itemGraded: { item: number; right: boolean; credit: boolean; from: number; to: number };
  /** The dope card opened or closed. `peek`: the player asked for it. */
  cardToggled: { open: boolean; peek: boolean };
  lessonProgress: { counted: number; target: number };
  /** Mirage should speak. For `correct` he reads `world.shot.grade`; `n` fills a numbered line. */
  mirageSays: { mood: MirageMood; n?: number };
  /** Third miss: the cease-fire is starting. `runOver` follows. */
  ceaseFire: NoPayload;
  /** The Match: a stage ended. */
  stageOver: { n: number; hits: number; shots: number; clean: boolean };
  // --- Presentation ---
  songRequested: { id: string };
  /** `pitch` multiplies the preset's frequencies (1 = as written). `delay`: seconds to wait before it sounds. */
  sfx: { id: string; x?: number; pitch?: number; delay?: number };
  shake: { mag: number; dur: number };
  hitstop: { dur: number };
  haptic: { kind: 'light' | 'medium' | 'heavy' };
  toast: { text: string };
  pauseRequested: NoPayload;
}
