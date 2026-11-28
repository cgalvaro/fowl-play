/**
 * The runaways (spec §3) and the turn sequence (spec §2.3) on a mutable, allocation-light
 * simulation. Both the immutable game API and the solver run through `applyTurn`, so the
 * farmer's solutions replay exactly.
 */
import type { BoardDef, ChickenId, Dir, Hop } from './types';
import { geo, hexDist, type Geo } from './geometry';
import { BALE, FENCE, FREE, bfsTwoLayer, bfsWalk, dagCounts, scratchFor, ssDist, type Scratch } from './dist';

export const INF = 32767;

export interface Sim {
  g: Geo;
  chicken: ChickenId;
  /** FREE / BALE / FENCE per cell (corn cells are FREE). */
  cells: Uint8Array;
  cornAt: Uint8Array;
  /** Board's corn cells in original order (check cornAt for what remains). */
  corn0: readonly number[];
  cornLeft: number;
  pos: number;
  prevDir: number; // -1 = null
  turns: number;
  jumpUsed: boolean;
  skipNext: boolean;
  lastFence: number; // -1 = null
  /** Set by applyTurn, used to revert in the solver. */
  lastDestroyed: number;
  lastEaten: number;
  /** BFS order length of the last own-rule BFS run by applyTurn (scratch.dist stays valid while PLAYING). */
  bfsLen: number;
}

export function makeSim(board: BoardDef): Sim {
  const g = geo(board.size ?? 11);
  const cells = new Uint8Array(g.n);
  for (const b of board.bales) if (b >= 0 && b < g.n) cells[b] = BALE;
  const cornAt = new Uint8Array(g.n);
  const corn0: number[] = [];
  for (const c of board.corn) {
    if (c >= 0 && c < g.n && cells[c] === FREE && !cornAt[c]) {
      cornAt[c] = 1;
      corn0.push(c);
    }
  }
  return {
    g, chicken: board.chicken, cells, cornAt, corn0, cornLeft: corn0.length,
    pos: board.start, prevDir: -1, turns: 0, jumpUsed: false, skipNext: false, lastFence: -1,
    lastDestroyed: -1, lastEaten: -1, bfsLen: 0,
  };
}

export function isTwoLayer(sim: Sim): boolean {
  return sim.chicken === 'nugget' && !sim.jumpUsed;
}

/** Runs the chicken's own distance BFS into scratch. Returns order length. */
export function ownBfs(sim: Sim, s: Scratch): number {
  return sim.chicken === 'nugget'
    ? bfsTwoLayer(sim.g, sim.cells, s.dist, s.order, sim.jumpUsed ? sim.pos : sim.pos + sim.g.n)
    : bfsWalk(sim.g, sim.cells, s.dist, s.order, sim.pos);
}

/** Own-rule distance of the chicken's state (after ownBfs). -1 = ∞. */
export function ownDist(sim: Sim, s: Scratch): number {
  return s.dist[isTwoLayer(sim) ? sim.pos + sim.g.n : sim.pos];
}

// ---------- move choice ----------

/** Result of a move choice (module scratch). */
const M = {
  to: -1, dir: 0, jump: false, over: -1, lured: false,
  nt: 0, tied: new Int16Array(12),
};

const cCell = new Int16Array(12);
const cDir = new Int8Array(12);
const cScore = new Int32Array(12);
const cJump = new Uint8Array(12);
const cAux = new Int32Array(12);
const tIdx = new Int8Array(12);

function pick(i: number): void {
  M.to = cCell[i];
  M.dir = cDir[i];
  M.jump = cJump[i] === 1;
}

function gertyLure(sim: Sim, dist: Int16Array): boolean {
  const { g, cells, cornAt, pos } = sim;
  const nb = g.nb, b = pos * 6;
  let target = -1, cd = 0;
  for (let k = 0; k < 6; k++) {
    const m = nb[b + k];
    if (m >= 0 && cells[m] === FREE && cornAt[m] && (target < 0 || m < target)) target = m;
  }
  if (target >= 0) cd = 1;
  else {
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m < 0 || cells[m] !== FREE) continue;
      const bm = m * 6;
      for (let e = 0; e < 6; e++) {
        const t = nb[bm + e];
        if (t >= 0 && t !== pos && cells[t] === FREE && cornAt[t] && (target < 0 || t < target)) target = t;
      }
    }
    if (target < 0) return false;
    cd = 2;
  }
  // neighbours on a shortest path to the target: cdTarget(n) = cd - 1
  let cnt = 0;
  for (let k = 0; k < 6; k++) {
    const m = nb[b + k];
    if (m < 0 || cells[m] !== FREE) continue;
    let ok = false;
    if (cd === 1) ok = m === target;
    else {
      const bm = m * 6;
      for (let e = 0; e < 6; e++) if (nb[bm + e] === target) { ok = true; break; }
    }
    if (!ok) continue;
    cCell[cnt] = m;
    cDir[cnt] = k;
    cJump[cnt] = 0;
    cScore[cnt] = dist[m] < 0 ? INF : dist[m];
    cnt++;
  }
  if (cnt === 0) return false;
  let best = INF + 1;
  for (let i = 0; i < cnt; i++) if (cScore[i] < best) best = cScore[i];
  let nt = 0;
  for (let i = 0; i < cnt; i++) if (cScore[i] === best) tIdx[nt++] = i;
  pick(tIdx[0]);
  M.lured = true;
  if (nt > 1) {
    M.nt = nt;
    for (let i = 0; i < nt; i++) M.tied[i] = cCell[tIdx[i]];
  }
  return true;
}

/**
 * Earl's two-ply value of landing on m: max(dist(m), max over legal fences f of dist_f(m)).
 * Only a fence on every shortest path from m changes dist(m); on the layered shortest-path DAG
 * those are exactly the levels holding a single cell (exact). Returns early once above `cap`.
 */
function earlWorst(sim: Sim, s: Scratch, m: number, cap: number): number {
  const { g, cells } = sim;
  const dist = s.dist, nb = g.nb;
  const dm = dist[m];
  if (dm === 0) return 0;
  const q = s.q, mand = s.mand, stamp = s.stamp;
  if (++s.gen > 0x3fffffff) { stamp.fill(0); s.gen = 1; }
  const gg = s.gen;
  q[0] = m;
  stamp[m] = gg;
  let start = 0, tail = 1, nm = 0;
  while (start < tail) {
    const end = tail;
    if (end - start === 1 && q[start] !== m) mand[nm++] = q[start];
    for (let i = start; i < end; i++) {
      const c = q[i];
      const dc = dist[c];
      if (dc === 0) continue;
      const b = c * 6;
      for (let k = 0; k < 6; k++) {
        const t = nb[b + k];
        if (t >= 0 && stamp[t] !== gg && cells[t] === FREE && dist[t] === dc - 1) {
          stamp[t] = gg;
          q[tail++] = t;
        }
      }
    }
    start = end;
  }
  let worst = dm;
  for (let i = 0; i < nm; i++) {
    const f = mand[i];
    cells[f] = FENCE;
    const d2 = ssDist(g, cells, s, m);
    cells[f] = FREE;
    if (d2 < 0) return INF;
    if (d2 > worst) {
      worst = d2;
      if (worst > cap) return worst;
    }
  }
  return worst;
}

/**
 * Chooses the chicken's next hop from sim.pos. scratch.dist must hold the own-rule BFS for
 * the current cells (and `len` its order length). Returns false when she has no move.
 */
function chooseMove(sim: Sim, s: Scratch, len: number): boolean {
  const { g, cells, pos, chicken } = sim;
  const n = g.n, nb = g.nb, dist = s.dist, b = pos * 6;
  M.to = -1; M.jump = false; M.over = -1; M.lured = false; M.nt = 0;

  if (chicken === 'gerty' && sim.cornLeft > 0 && gertyLure(sim, dist)) return true;

  let cnt = 0;
  if (chicken === 'nugget') {
    const canJump = !sim.jumpUsed;
    const off = canJump ? n : 0;
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m < 0) continue;
      if (cells[m] === FREE) {
        const v = dist[m + off];
        if (v >= 0) { cCell[cnt] = m; cDir[cnt] = k; cJump[cnt] = 0; cScore[cnt] = v; cnt++; }
      } else if (cells[m] === FENCE && canJump) {
        const L = nb[m * 6 + k];
        if (L >= 0 && cells[L] === FREE && dist[L] >= 0) {
          cCell[cnt] = L; cDir[cnt] = k; cJump[cnt] = 1; cScore[cnt] = dist[L]; cnt++;
        }
      }
    }
  } else if (chicken === 'earl') {
    let minD = 0x7fff, maxD = -1;
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m >= 0 && cells[m] === FREE && dist[m] >= 0) {
        cCell[cnt] = m; cDir[cnt] = k; cJump[cnt] = 0; cAux[cnt] = dist[m];
        if (dist[m] < minD) minD = dist[m];
        if (dist[m] > maxD) maxD = dist[m];
        cnt++;
      }
    }
    // worst(n) >= dist(n): evaluate by increasing dist and skip hops that can't reach the best
    let bestW = INF;
    for (let dv = minD; dv <= maxD; dv++) {
      for (let i = 0; i < cnt; i++) {
        if (cAux[i] !== dv) continue;
        if (dv > bestW) { cScore[i] = INF + 1; continue; }
        const w = earlWorst(sim, s, cCell[i], bestW);
        cScore[i] = w;
        if (w < bestW) bestW = w;
      }
    }
  } else {
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m >= 0 && cells[m] === FREE && dist[m] >= 0) {
        cCell[cnt] = m; cDir[cnt] = k; cJump[cnt] = 0; cScore[cnt] = dist[m]; cnt++;
      }
    }
  }
  if (cnt === 0) return false;

  let best = 0x7fffffff;
  for (let i = 0; i < cnt; i++) if (cScore[i] < best) best = cScore[i];
  let nt = 0;
  for (let i = 0; i < cnt; i++) if (cScore[i] === best) tIdx[nt++] = i;

  if (chicken === 'earl' && nt > 1) {
    // ties on worst → lowest dist; hesitation only for ties surviving that step
    let bd = 0x7fffffff;
    for (let i = 0; i < nt; i++) if (cAux[tIdx[i]] < bd) bd = cAux[tIdx[i]];
    let w = 0;
    for (let i = 0; i < nt; i++) if (cAux[tIdx[i]] === bd) tIdx[w++] = tIdx[i];
    nt = w;
  }

  if (nt === 1) {
    pick(tIdx[0]);
    return true;
  }

  let choice = tIdx[0]; // lowest direction index (candidates are in dir order)
  switch (chicken) {
    case 'clucky': {
      const lf = sim.lastFence;
      if (lf >= 0) {
        let bestH = -1;
        for (let i = 0; i < nt; i++) {
          const h = hexDist(g, cCell[tIdx[i]], lf);
          if (h > bestH) { bestH = h; choice = tIdx[i]; }
        }
      }
      break;
    }
    case 'dottie': {
      const p = sim.prevDir < 0 ? 0 : sim.prevDir;
      outer: for (let k = 1; k <= 6; k++) {
        const d = (p + k) % 6;
        for (let i = 0; i < nt; i++) if (cDir[tIdx[i]] === d) { choice = tIdx[i]; break outer; }
      }
      break;
    }
    case 'henrietta': {
      let bx = 0x7fff, by = 0x7fff;
      for (let i = 0; i < nt; i++) {
        const c = cCell[tIdx[i]];
        const x = g.px2[c], y = g.row[c];
        if (x < bx || (x === bx && y < by)) { bx = x; by = y; choice = tIdx[i]; }
      }
      break;
    }
    case 'gerty': {
      if (sim.cornLeft > 0) {
        let bh = 0x7fff;
        for (let i = 0; i < nt; i++) {
          const c = cCell[tIdx[i]];
          let h = 0x7fff;
          for (const k of sim.corn0) if (sim.cornAt[k]) { const v = hexDist(g, c, k); if (v < h) h = v; }
          if (h < bh) { bh = h; choice = tIdx[i]; }
        }
      }
      break;
    }
    case 'nugget': {
      for (let i = 0; i < nt; i++) if (cJump[tIdx[i]] === 0) { choice = tIdx[i]; break; }
      break;
    }
    default:
      break; // pip, earl: lowest direction index
  }
  pick(choice);
  M.nt = nt;
  for (let i = 0; i < nt; i++) M.tied[i] = cCell[tIdx[i]];
  return true;
}

// ---------- the turn ----------

export const PLAYING = 0;
export const COOPED = 1;
export const ESCAPED = 2;

export interface TurnRec {
  hops: Hop[];
  double: boolean;
  skipped: boolean;
  destroyedCorn: number;
  ateCorn: number;
  distAfter: number;
}

export function isDoubleTurn(sim: Sim): boolean {
  return sim.chicken === 'pip' && (sim.turns + 1) % 3 === 0;
}

/**
 * Places fence `f` (must be legal) and runs the chicken's reply, mutating `sim`.
 * When `rec` is given, the turn's events are recorded. After the call scratch.dist holds
 * the own-rule BFS for the new cells (valid for the next node in the solver).
 */
export function applyTurn(sim: Sim, f: number, rec: TurnRec | null): number {
  const g = sim.g;
  const s = scratchFor(g);
  sim.lastDestroyed = -1;
  sim.lastEaten = -1;
  sim.cells[f] = FENCE;
  if (sim.cornAt[f]) {
    sim.cornAt[f] = 0;
    sim.cornLeft--;
    sim.lastDestroyed = f;
  }
  sim.lastFence = f;
  const len = ownBfs(sim, s);
  sim.bfsLen = len;
  if (ownDist(sim, s) < 0) {
    if (rec) rec.distAfter = Infinity;
    return COOPED;
  }
  if (sim.chicken === 'gerty' && sim.skipNext) {
    sim.skipNext = false;
    sim.turns++;
    if (rec) { rec.skipped = true; rec.distAfter = ownDist(sim, s); }
    return PLAYING;
  }
  const dbl = isDoubleTurn(sim);
  if (rec) rec.double = dbl;
  const hopsN = dbl ? 2 : 1;
  for (let h = 0; h < hopsN; h++) {
    if (!chooseMove(sim, s, len)) break;
    const from = sim.pos;
    const to = M.to;
    sim.pos = to;
    sim.prevDir = M.dir;
    let over = -1;
    if (M.jump) {
      sim.jumpUsed = true;
      over = g.nb[from * 6 + M.dir];
    }
    const escaped = g.edge[to] === 1;
    if (sim.chicken === 'gerty' && sim.cornAt[to]) {
      sim.cornAt[to] = 0;
      sim.cornLeft--;
      sim.lastEaten = to;
      sim.skipNext = true;
    }
    if (rec) {
      const hop: Hop = {
        from, to, dir: M.dir as Dir, kind: M.jump ? 'jump' : 'walk',
        tied: M.nt > 1 ? Array.from(M.tied.subarray(0, M.nt)) : [],
        escaped,
      };
      if (M.lured) hop.lured = true;
      if (over >= 0) hop.over = over;
      rec.hops.push(hop);
      if (sim.lastEaten === to) rec.ateCorn = to;
    }
    if (escaped) {
      sim.turns++;
      if (rec) rec.distAfter = 0;
      return ESCAPED;
    }
  }
  sim.turns++;
  if (rec) rec.distAfter = ownDist(sim, s);
  return PLAYING;
}
