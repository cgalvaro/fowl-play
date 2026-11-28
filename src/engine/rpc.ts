/** Worker message protocol (contract): { id, op, args } → { id, ok, result | error }. */
import type { BoardDef, ChickenId, Difficulty, Puzzle, SolveResult } from './types';
import { generateDaily, generatePractice } from './generate';
import { solve } from './solver';
import { duelPuzzle } from './duel';

export type EngineOp = 'daily' | 'practice' | 'solve' | 'duelSolve';

export interface DuelSolveResult {
  puzzle: Puzzle;
  name: string;
  claimedBest: number;
  bestMatches: boolean;
}

export interface EngineOps {
  daily(date: string): Puzzle;
  practice(n: number, difficulty: Difficulty, chicken: ChickenId): Puzzle;
  solve(board: BoardDef, budget?: number): SolveResult;
  /** null when the payload is invalid or the board can't be solved. */
  duelSolve(payload: string): DuelSolveResult | null;
}

export interface EngineRequest { id: number; op: EngineOp; args: unknown[] }
export type EngineResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };

export const ENGINE_OPS: EngineOps = {
  daily: (date) => generateDaily(date),
  practice: (n, difficulty, chicken) => generatePractice(n, difficulty, chicken),
  solve: (board, budget) => solve(board, budget),
  duelSolve: (payload) => duelPuzzle(payload),
};

export function handleRequest(req: EngineRequest): EngineResponse {
  const id = req?.id ?? -1;
  try {
    const fn = (ENGINE_OPS as unknown as Record<string, (...a: unknown[]) => unknown>)[req.op];
    if (typeof fn !== 'function') throw new Error(`unknown op ${String(req.op)}`);
    return { id, ok: true, result: fn(...(Array.isArray(req.args) ? req.args : [])) };
  } catch (e) {
    return { id, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
