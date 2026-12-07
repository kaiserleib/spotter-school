// The Hunt screen's model: its three strings and their states for a save, the animals as
// the rifle's units name them, and where focus starts. Pure: no drawing, no store.
import { ANIMALS, chestLabel, type AnimalId } from '../content/animals';
import { HUNT, HUNT_UNIT, LESSONS } from '../content/course';
import { lessonFinished, type SaveData } from '../meta';
import type { UnitSystem } from '../sim/types';
import { stringState, type StringState } from './courseModel';

export interface HuntString {
  /** The lesson id: also the menu item's id. */
  id: string;
  label: string;
  state: StringState;
}

const KIND_LABELS: Readonly<Record<string, string>> = { open: 'OPEN', peek: 'PEEK', test: 'QUAL' };

/** The Hunt's strings in order, with their state for this save. The first is never locked. */
export function huntStrings(save: Readonly<SaveData>): HuntString[] {
  return HUNT.lessons.map((id) => ({
    id,
    label: KIND_LABELS[LESSONS[id]?.kind ?? ''] ?? id,
    state: stringState(save, id),
  }));
}

/** The Hunt's patch is earned. */
export function huntPatch(save: Readonly<SaveData>): boolean {
  return save.progress.patches.includes(HUNT_UNIT);
}

/** The string focused when the screen opens: the first that is open and not finished, else the first. */
export function huntFocus(save: Readonly<SaveData>): string {
  const next = huntStrings(save).find((s) => s.state !== 'locked' && !lessonFinished(save, s.id));
  return next?.id ?? (HUNT.lessons[0] as string);
}

export interface HuntAnimal {
  id: AnimalId;
  /** "BULL ELK" */
  name: string;
  /** "CHEST 25 IN", in the active rifle's units. */
  chest: string;
  /** The chest in inches: how big it is drawn beside the others. */
  size: number;
}

/** The four animals as the screen lists them, sized in the active rifle's units. */
export function huntAnimals(save: Readonly<SaveData>): HuntAnimal[] {
  const system: UnitSystem = save.profiles[save.active]?.system ?? 'imperial';
  return ANIMALS.map((a) => ({
    id: a.id,
    name: a.name,
    chest: chestLabel(a, system),
    size: a.chest.imperial,
  }));
}

/** The line under the animals: the sizes are typical, and a real animal is not a plate. */
export const HUNT_NOTE = 'TYPICAL ADULTS. REAL ANIMALS VARY.';
