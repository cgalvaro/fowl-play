/** Coop school (design §6 item 1): three tiny 7×7 lessons, start at the centre D4 (cell 24). */
import type { BoardDef, Puzzle } from './types';
import { solve } from './solver';
import { ENGINE_VERSION } from './version';

const S = 7;
const START = 3 * S + 3; // D4
/** The ring at hex distance 2 from D4. */
const RING2 = [9, 10, 11, 16, 19, 22, 26, 30, 33, 37, 38, 39];

export const SCHOOL_BOARDS: readonly BoardDef[] = [
  // 1. "Drop a fence. She hops." A pocket with one way out (E4 → F4 → the field):
  //    a fence on E4 or F4 coops her at once; anywhere else she hops toward the exit.
  { bales: [17, 18, 19, 23, 31, 32, 33], corn: [], start: START, chicken: 'clucky', size: S },
  // 2. "Fence her in before she reaches the flowers." A hedge ring with three gaps (D2, C5, F5).
  { bales: RING2.filter((c) => ![10, 30, 33].includes(c)), corn: [], start: START, chicken: 'clucky', size: S },
  // 3. "When she's torn, she hesitates." Gaps C3 and F3 sit at the same distance: once one is
  //    fenced she is torn between two hops and curls left (Dottie).
  { bales: RING2.filter((c) => ![16, 19].includes(c)), corn: [], start: START, chicken: 'dottie', size: S },
];

let cached: Puzzle[] | null = null;

export function schoolPuzzles(): Puzzle[] {
  if (!cached) {
    cached = SCHOOL_BOARDS.map((board, i) => {
      const r = solve(board);
      return {
        key: `school:${i + 1}`,
        kind: 'school' as const,
        difficulty: 'easy' as const,
        board,
        best: r.best,
        par: r.best + 2,
        solution: r.solution,
        engineVersion: ENGINE_VERSION,
      };
    });
  }
  return cached.map((p) => ({ ...p, solution: p.solution.slice() }));
}
