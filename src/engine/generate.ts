/** Board generation (spec §7.2). */
import { CELLS, CENTER, SIZE, type BoardDef, type ChickenId, type Difficulty, type Puzzle } from './types';
import { geo, hexDist } from './geometry';
import { chickenForDate, coopNumber, dailySeed, isValidDate, mulberry32, practiceSeed, randInt } from './seed';
import { solveDetail } from './solver';
import { ENGINE_VERSION } from './version';

/** Daily `best` target band by runaway (spec §7.2 table). */
export const DAILY_BANDS: Record<ChickenId, readonly [number, number]> = {
  clucky: [5, 6],
  dottie: [5, 7],
  pip: [6, 8],
  henrietta: [6, 8],
  gerty: [6, 8],
  nugget: [6, 8],
  earl: [7, 9],
};

export const PRACTICE_BANDS: Record<Difficulty, readonly [number, number]> = {
  easy: [3, 6],
  normal: [5, 8],
  hard: [7, 11],
};

export const BALE_COUNTS: Record<Difficulty, readonly [number, number]> = {
  easy: [12, 14],
  normal: [8, 10],
  hard: [5, 7],
};

export const MAX_FENCES = 20;

/** Draws one candidate board from the PRNG stream (spec §7.2 steps 2–3). */
export function drawBoard(rng: () => number, chicken: ChickenId, baleCount: number): BoardDef {
  const g = geo(SIZE);
  const forbidden = new Set<number>([CENTER]);
  for (let d = 0; d < 6; d++) forbidden.add(g.nb[CENTER * 6 + d]);
  const bales: number[] = [];
  const taken = new Set<number>();
  const want = Math.min(baleCount, CELLS - forbidden.size);
  while (bales.length < want) {
    const c = randInt(rng, CELLS);
    if (forbidden.has(c) || taken.has(c)) continue;
    taken.add(c);
    bales.push(c);
  }
  const corn: number[] = [];
  if (chicken === 'gerty') {
    const eligible: number[] = [];
    for (let c = 0; c < CELLS; c++) {
      const h = hexDist(g, c, CENTER);
      if (h >= 2 && h <= 4 && !taken.has(c)) eligible.push(c);
    }
    while (corn.length < 3 && corn.length < eligible.length) {
      const c = eligible[randInt(rng, eligible.length)];
      if (!corn.includes(c)) corn.push(c);
    }
  }
  return { bales, corn, start: CENTER, chicken };
}

export interface GenStats {
  candidates: number;
  baleCount: number;
  nodes: number;
  inBand: boolean;
}

export interface GenOptions {
  /** Reject boards whose best is <= this (daily: 4). */
  rejectAtMost: number;
  budget?: number;
}

/** Candidates per bale-count adjustment round (tuned; spec: 60 at a fixed count). */
export const ROUND = 5;
/** Candidates before falling back to the closest board (spec §7.2). */
export const MAX_CANDIDATES = 60;
/** Full solves tried on unresolved boards in the fallback. */
export const FALLBACK_SOLVES = 6;
/**
 * Screening node budgets for candidates. A candidate accepted under the screening budget gets
 * exactly the result a full-budget solve would give (the search is identical up to that point);
 * candidates that exhaust it are skipped. Saves the time otherwise spent on hopeless boards.
 */
export const SCREEN_BUDGET = { normal: 40_000, earl: 12_000 };
/** Earl screens candidates with a narrower farmer (K = 8) before the standard one confirms. */
export const SCREEN_K: Partial<Record<ChickenId, number>> = { earl: 8 };
function screenBudget(chicken: ChickenId): number {
  return chicken === 'earl' ? SCREEN_BUDGET.earl : SCREEN_BUDGET.normal;
}

type Found = { board: BoardDef; best: number; solution: number[] };

/**
 * The candidate loop (spec §7.2, tuned for the 3 s budget):
 *  - each candidate is screened with the IDDFS capped at the band's top and a screening node
 *    budget; a result that didn't exhaust the budget equals a full `solve(board)` exactly;
 *  - the first in-band board wins;
 *  - every ROUND candidates the bale count moves one step toward the band (more bales when
 *    most boards were too hard or unsolvable, fewer when too easy);
 *  - after MAX_CANDIDATES the closest solvable board wins (ties: earliest), fully solved.
 */
export function generateBoard(
  seed: number,
  chicken: ChickenId,
  difficulty: Difficulty,
  band: readonly [number, number],
  opts: GenOptions,
  stats?: GenStats,
): Found {
  const rng = mulberry32(seed);
  const [lo, hi] = BALE_COUNTS[difficulty];
  let count = lo + randInt(rng, hi - lo + 1);
  let tried = 0, nodes = 0, hard = 0, easy = 0;
  let keep: Found | null = null;
  let keepGap = Infinity;
  const pending: { board: BoardDef; ub: number }[] = [];
  const done = (f: Found, inBand: boolean): Found => {
    if (stats) Object.assign(stats, { candidates: tried, baleCount: count, nodes, inBand });
    return f;
  };
  for (;;) {
    const reject = tried >= 4 * MAX_CANDIDATES ? 0 : opts.rejectAtMost;
    const board = drawBoard(rng, chicken, count);
    let res = solveDetail(board, { budget: screenBudget(chicken), limit: band[1], k: SCREEN_K[chicken] });
    tried++;
    nodes += res.nodes;
    if (SCREEN_K[chicken] !== undefined && !res.exhausted && Number.isFinite(res.best) && res.best <= band[1]) {
      // the narrow screen found a short solution: confirm with the standard farmer
      res = solveDetail(board, { budget: opts.budget, limit: band[1] });
      nodes += res.nodes;
    }
    if (res.exhausted) {
      // unknown within the screening budget: treat as too hard, resolve only in the fallback
      hard++;
      pending.push({ board, ub: res.best });
    } else if (!Number.isFinite(res.best) || res.best > MAX_FENCES) hard++;
    else if (!res.exact) {
      hard++; // no solution within the band's top: too hard
      pending.push({ board, ub: res.best });
    } else if (res.best <= reject) easy++;
    else {
      // Not exhausted, so identical to a full-budget solve(board).
      const gap = res.best < band[0] ? band[0] - res.best : res.best > band[1] ? res.best - band[1] : 0;
      if (gap === 0) return done({ board, best: res.best, solution: res.solution }, true);
      if (res.best < band[0]) easy++;
      else hard++;
      if (gap < keepGap) {
        keepGap = gap;
        keep = { board, best: res.best, solution: res.solution };
      }
    }
    if (tried >= MAX_CANDIDATES && (keep || pending.length)) {
      if (keep && keepGap <= 1) return done(keep, false);
      if (pending.length) {
        // resolve the open "too hard" boards, most promising first, and take the closest
        pending.sort((a, b) => a.ub - b.ub);
        for (const p of pending.slice(0, FALLBACK_SOLVES)) {
          const full = solveDetail(p.board, { budget: opts.budget });
          nodes += full.nodes;
          if (!Number.isFinite(full.best) || full.best <= opts.rejectAtMost) continue;
          const gap = full.best < band[0] ? band[0] - full.best : Math.max(0, full.best - band[1]);
          if (gap < keepGap) {
            keepGap = gap;
            keep = { board: p.board, best: full.best, solution: full.solution };
          }
          if (keepGap <= 1) break;
        }
        pending.length = 0;
      }
      if (keep) return done(keep, false);
    }
    if (tried % ROUND === 0) {
      if (hard > easy) count++;
      else if (easy > hard && count > 1) count--;
      hard = easy = 0;
    }
  }
}

export function dailyKey(date: string): string {
  return `daily:${date}`;
}

export function practiceKey(n: number, difficulty: Difficulty, chicken: ChickenId): string {
  return `practice:${difficulty}:${n}:${chicken}`;
}

export function generateDaily(date: string, stats?: GenStats): Puzzle {
  if (!isValidDate(date)) throw new Error(`bad date ${date}`);
  const chicken = chickenForDate(date);
  const { board, best, solution } = generateBoard(dailySeed(date), chicken, 'normal', DAILY_BANDS[chicken], { rejectAtMost: 4 }, stats);
  return {
    key: dailyKey(date),
    kind: 'daily',
    no: coopNumber(date),
    date,
    difficulty: 'normal',
    board,
    best,
    par: best + 2,
    solution,
    engineVersion: ENGINE_VERSION,
  };
}

export function generatePractice(n: number, difficulty: Difficulty, chicken: ChickenId, stats?: GenStats): Puzzle {
  const { board, best, solution } = generateBoard(practiceSeed(n), chicken, difficulty, PRACTICE_BANDS[difficulty], { rejectAtMost: 2 }, stats);
  return {
    key: practiceKey(n, difficulty, chicken),
    kind: 'practice',
    difficulty,
    board,
    best,
    par: best + 2,
    solution,
    engineVersion: ENGINE_VERSION,
  };
}
