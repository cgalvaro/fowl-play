/** Immutable game API (spec §2.3, §2.5). */
import type { BoardDef, Cell, EggKind, GameState, Status, TurnEvent } from './types';
import { geo } from './geometry';
import { FENCE, FREE, bfsWalk, scratchFor } from './dist';
import { COOPED, ESCAPED, applyTurn, makeSim, ownBfs, ownDist, type Sim, type TurnRec } from './chickens';

export function newGame(board: BoardDef): GameState {
  const g = geo(board.size ?? 11);
  const bales = new Set(board.bales);
  return {
    board,
    fences: [],
    corn: board.corn.filter((c, i) => c >= 0 && c < g.n && !bales.has(c) && board.corn.indexOf(c) === i),
    pos: board.start,
    prevDir: null,
    chickenTurns: 0,
    jumpUsed: false,
    skipNext: false,
    lastFence: null,
    undosUsed: 0,
    status: 'playing',
    trail: [],
  };
}

/** Builds a mutable simulation mirroring `s`. */
export function simFromState(s: GameState): Sim {
  const sim = makeSim(s.board);
  for (const f of s.fences) sim.cells[f] = FENCE;
  sim.cornAt.fill(0);
  sim.cornLeft = 0;
  for (const c of s.corn) {
    if (sim.cells[c] === FREE && !sim.cornAt[c]) {
      sim.cornAt[c] = 1;
      sim.cornLeft++;
    }
  }
  sim.pos = s.pos;
  sim.prevDir = s.prevDir ?? -1;
  sim.turns = s.chickenTurns;
  sim.jumpUsed = s.jumpUsed;
  sim.skipNext = s.skipNext;
  sim.lastFence = s.lastFence ?? -1;
  return sim;
}

export function canPlace(s: GameState, cell: Cell): boolean {
  if (s.status !== 'playing') return false;
  const g = geo(s.board.size ?? 11);
  if (!Number.isInteger(cell) || cell < 0 || cell >= g.n) return false;
  if (cell === s.pos) return false;
  if (s.board.bales.includes(cell)) return false;
  if (s.fences.includes(cell)) return false;
  return true;
}

export function placeFence(s: GameState, cell: Cell): { state: GameState; event: TurnEvent } {
  if (!canPlace(s, cell)) throw new Error(`illegal fence ${cell}`);
  const sim = simFromState(s);
  const rec: TurnRec = { hops: [], double: false, skipped: false, destroyedCorn: -1, ateCorn: -1, distAfter: 0 };
  const code = applyTurn(sim, cell, rec);
  const status: Status = code === COOPED ? 'cooped' : code === ESCAPED ? 'escaped' : 'playing';
  const corn: Cell[] = [];
  for (const c of s.corn) if (sim.cornAt[c]) corn.push(c);
  const state: GameState = {
    board: s.board,
    fences: [...s.fences, cell],
    corn,
    pos: sim.pos,
    prevDir: sim.prevDir < 0 ? null : (sim.prevDir as GameState['prevDir']),
    chickenTurns: sim.turns,
    jumpUsed: sim.jumpUsed,
    skipNext: sim.skipNext,
    lastFence: cell,
    undosUsed: s.undosUsed,
    status,
    trail: rec.hops.length ? [...s.trail, ...rec.hops.map((h) => h.from)] : s.trail,
  };
  const event: TurnEvent = {
    fence: cell,
    destroyedCorn: sim.lastDestroyed >= 0 ? sim.lastDestroyed : null,
    hops: rec.hops,
    double: rec.double && code !== COOPED,
    skipped: rec.skipped,
    ateCorn: rec.ateCorn >= 0 ? rec.ateCorn : null,
    status,
    distAfter: rec.distAfter < 0 ? Infinity : rec.distAfter,
  };
  return { state, event };
}

/** Pops the last turn. The new top carries one more undo than the popped state. */
export function undo(history: GameState[]): GameState[] {
  if (history.length <= 1) return history.slice();
  const popped = history[history.length - 1];
  const out = history.slice(0, -1);
  const top = out[out.length - 1];
  out[out.length - 1] = { ...top, undosUsed: popped.undosUsed + 1 };
  return out;
}

export function distToField(s: GameState): number {
  const sim = simFromState(s);
  const sc = scratchFor(sim.g);
  ownBfs(sim, sc);
  const d = ownDist(sim, sc);
  return d < 0 ? Infinity : d;
}

export function distMap(s: GameState): Int16Array {
  const sim = simFromState(s);
  const sc = scratchFor(sim.g);
  bfsWalk(sim.g, sim.cells, sc.dist, sc.order);
  return sc.dist.slice(0, sim.g.n);
}

export function nextTurnIsDouble(s: GameState): boolean {
  return s.status === 'playing' && s.board.chicken === 'pip' && (s.chickenTurns + 1) % 3 === 0;
}

export function replay(board: BoardDef, fences: Cell[]): { state: GameState; events: TurnEvent[] } {
  let state = newGame(board);
  const events: TurnEvent[] = [];
  for (const f of fences) {
    if (state.status !== 'playing' || !canPlace(state, f)) break;
    const r = placeFence(state, f);
    state = r.state;
    events.push(r.event);
  }
  return { state, events };
}

export function fenceCount(s: GameState): number {
  return s.fences.length + s.undosUsed;
}

export function eggFor(status: Status, fences: number, par: number): EggKind {
  if (status !== 'cooped') return 'cracked';
  if (fences < par) return 'golden';
  if (fences === par) return 'brown';
  return 'white';
}

