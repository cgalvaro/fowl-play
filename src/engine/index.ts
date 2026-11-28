/** Fowl Play engine — public API (contract: ./types.ts). Pure and deterministic. */
export * from './types';
export { ENGINE_VERSION } from './version';
export { neighbor, neighbors, hexDistance, isEdge, cellName, dirName, dirArrow } from './geometry';
export {
  newGame, canPlace, placeFence, undo, distToField, distMap, nextTurnIsDouble, replay, fenceCount, eggFor,
} from './game';
export { shareText } from './share';
export { RULES, callOptions } from './rules';
export { todayLocal, coopNumber, chickenForDate, addDays, weekdayIndex, isValidDate, dailySeed } from './seed';
export { generateDaily, generatePractice, dailyKey, practiceKey, DAILY_BANDS, PRACTICE_BANDS } from './generate';
export { solve } from './solver';
export { schoolPuzzles } from './school';
export { encodeDuel, decodeDuel, duelPuzzle } from './duel';
export { RIBBONS, type Ribbon } from './ribbons';
export {
  handleRequest, ENGINE_OPS,
  type EngineOp, type EngineOps, type EngineRequest, type EngineResponse, type DuelSolveResult,
} from './rpc';
