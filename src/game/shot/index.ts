// STUB (T12 fills this): the shot. Owns `world.shot`: asks a question step by step, takes
// the typed entry, the options and the aim, flies the shot with the solver, grades it
// (`src/content/grading.ts`) and shows the feedback. Emits `questionAsked`, `stepAsked`,
// `entryChanged`, `stepAnswered`, `zoomChanged`, `shotFired`, `shotLanded`,
// `questionGraded`, `questionOver`.
import type { Question } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

/** Puts a question on screen. The director calls this while the shot is `idle`. */
export function askQuestion(_w: World, _q: Question): void {}

/** Drops the question in progress without grading it (the Match's par clock ran out). */
export function abandonQuestion(_w: World): void {}

export const shotModule: GameModule = { name: 'shot' };
