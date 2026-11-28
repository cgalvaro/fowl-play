/**
 * Typed promise RPC to the engine worker (spec §8.1), with the puzzle cache
 * `localStorage["fowlplay:puzzles:<ENGINE_VERSION>:<key>"]` (spec §8.3). Falls back to running
 * the engine on the main thread when a Worker can't be created or dies.
 */
import {
  ENGINE_OPS, ENGINE_VERSION, dailyKey, practiceKey,
  type BoardDef, type ChickenId, type Difficulty, type DuelSolveResult, type EngineOp, type EngineResponse,
  type Puzzle, type SolveResult,
} from '../engine';

export interface EngineClient {
  daily(date: string): Promise<Puzzle>;
  practice(n: number, difficulty: Difficulty, chicken: ChickenId): Promise<Puzzle>;
  solve(board: BoardDef, budget?: number): Promise<SolveResult>;
  /** Re-solves a duel link's board; null for a bad or unsolvable link. */
  duelSolve(payload: string): Promise<DuelSolveResult | null>;
  dispose(): void;
}

const CACHE_PREFIX = `fowlplay:puzzles:${ENGINE_VERSION}:`;

function readCache(key: string): Puzzle | null {
  try {
    const raw = globalThis.localStorage?.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const p = JSON.parse(raw) as Puzzle;
    const ok =
      p && p.key === key && p.engineVersion === ENGINE_VERSION && p.board && Array.isArray(p.board.bales) &&
      Array.isArray(p.board.corn) && Array.isArray(p.solution) && Number.isFinite(p.best) && p.par === p.best + 2;
    return ok ? p : null;
  } catch {
    return null;
  }
}

function writeCache(p: Puzzle): void {
  try {
    globalThis.localStorage?.setItem(CACHE_PREFIX + p.key, JSON.stringify(p));
  } catch {
    /* quota or private mode: the game still runs */
  }
}

interface Pending {
  op: EngineOp;
  args: unknown[];
  resolve(v: unknown): void;
  reject(e: unknown): void;
}

function runLocal(op: EngineOp, args: unknown[]): Promise<unknown> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        const fn = (ENGINE_OPS as unknown as Record<string, (...a: unknown[]) => unknown>)[op];
        resolve(fn(...args));
      } catch (e) {
        reject(e);
      }
    }, 0);
  });
}

export function createEngineClient(): EngineClient {
  let worker: Worker | null = null;
  let nextId = 1;
  const pending = new Map<number, Pending>();
  const inflight = new Map<string, Promise<Puzzle>>();

  const fallBack = () => {
    try { worker?.terminate(); } catch { /* ignore */ }
    worker = null;
    const list = [...pending.values()];
    pending.clear();
    for (const p of list) runLocal(p.op, p.args).then(p.resolve, p.reject);
  };

  try {
    if (typeof Worker !== 'undefined') {
      worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<EngineResponse>) => {
        const msg = e.data;
        const p = pending.get(msg?.id);
        if (!p) return;
        pending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error));
      };
      worker.onerror = (ev) => {
        ev.preventDefault?.();
        fallBack();
      };
    }
  } catch {
    worker = null;
  }

  const call = <T>(op: EngineOp, args: unknown[]): Promise<T> => {
    if (!worker) return runLocal(op, args) as Promise<T>;
    return new Promise<T>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { op, args, resolve: resolve as (v: unknown) => void, reject });
      try {
        worker!.postMessage({ id, op, args });
      } catch {
        fallBack();
      }
    });
  };

  const cached = (key: string, make: () => Promise<Puzzle>): Promise<Puzzle> => {
    const hit = readCache(key);
    if (hit) return Promise.resolve(hit);
    let p = inflight.get(key);
    if (!p) {
      p = make().then((puzzle) => {
        writeCache(puzzle);
        return puzzle;
      });
      p.finally(() => inflight.delete(key)).catch(() => {});
      inflight.set(key, p);
    }
    return p;
  };

  return {
    daily: (date) => cached(dailyKey(date), () => call<Puzzle>('daily', [date])),
    practice: (n, difficulty, chicken) =>
      cached(practiceKey(n, difficulty, chicken), () => call<Puzzle>('practice', [n, difficulty, chicken])),
    solve: (board, budget) => call<SolveResult>('solve', budget === undefined ? [board] : [board, budget]),
    duelSolve: (payload) => call<DuelSolveResult | null>('duelSolve', [payload]),
    dispose: () => {
      try { worker?.terminate(); } catch { /* ignore */ }
      worker = null;
    },
  };
}

let shared: EngineClient | null = null;

/** Lazily created app-wide client. */
export function engineClient(): EngineClient {
  if (!shared) shared = createEngineClient();
  return shared;
}
