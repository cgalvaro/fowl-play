/**
 * Distances to the field (spec §2.2, §3.6) and shortest-path counting.
 * Allocation-free hot paths: every function writes into caller-provided buffers.
 */
import type { Geo } from './geometry';

export const FREE = 0;
export const BALE = 1;
export const FENCE = 2;

/** Reusable buffers for one board size. */
export interface Scratch {
  /** dist[0..n) walking / layer 0 (jump used); dist[n..2n) layer 1 (jump available). -1 = ∞. */
  dist: Int16Array;
  /** BFS order (states in non-decreasing distance). */
  order: Int16Array;
  bwd: Float64Array;
  fwd: Float64Array;
  q: Int16Array;
  through: Float64Array;
  // single-source helpers
  stamp: Int32Array;
  gen: number;
  sd: Int16Array;
  sq: Int16Array;
  /** Earl's mandatory-cell list. */
  mand: Int16Array;
}

const scratchCache = new Map<number, Scratch>();

export function scratchFor(g: Geo): Scratch {
  let s = scratchCache.get(g.size);
  if (!s) {
    const n = g.n;
    s = {
      dist: new Int16Array(2 * n),
      order: new Int16Array(2 * n),
      bwd: new Float64Array(2 * n),
      fwd: new Float64Array(2 * n),
      q: new Int16Array(2 * n),
      through: new Float64Array(n),
      stamp: new Int32Array(n),
      gen: 0,
      sd: new Int16Array(n),
      sq: new Int16Array(n),
      mand: new Int16Array(n),
    };
    scratchCache.set(g.size, s);
  }
  return s;
}

/**
 * Multi-source walking BFS from every free outer-ring cell. Returns the BFS order length.
 * With `target` >= 0 it stops once every cell up to dist(target) + 1 is labelled (enough for
 * move choice and shortest-path DAGs from the target); deeper cells stay -1.
 */
export function bfsWalk(g: Geo, cells: Uint8Array, dist: Int16Array, order: Int16Array, target = -1): number {
  const n = g.n, nb = g.nb, ec = g.edgeCells;
  dist.fill(-1, 0, n);
  let tail = 0;
  for (let i = 0; i < ec.length; i++) {
    const c = ec[i];
    if (cells[c] === FREE) {
      dist[c] = 0;
      order[tail++] = c;
    }
  }
  let head = 0;
  let limit = target >= 0 && dist[target] >= 0 ? dist[target] : 0x7fff;
  while (head < tail) {
    const c = order[head];
    if (dist[c] > limit) break;
    head++;
    const d = dist[c] + 1;
    const b = c * 6;
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m >= 0 && dist[m] < 0 && cells[m] === FREE) {
        dist[m] = d;
        order[tail++] = m;
        if (m === target) limit = d;
      }
    }
  }
  return tail;
}

/**
 * Nugget's two-layer distance (spec §3.6). State s < n is (cell s, jump used),
 * s >= n is (cell s - n, jump available). Reverse BFS from every free outer-ring state.
 */
export function bfsTwoLayer(g: Geo, cells: Uint8Array, dist: Int16Array, order: Int16Array, target = -1): number {
  const n = g.n, nb = g.nb, ec = g.edgeCells;
  dist.fill(-1, 0, 2 * n);
  let tail = 0;
  for (let i = 0; i < ec.length; i++) {
    const c = ec[i];
    if (cells[c] === FREE) {
      dist[c] = 0;
      order[tail++] = c;
      dist[c + n] = 0;
      order[tail++] = c + n;
    }
  }
  let head = 0;
  let limit = target >= 0 && dist[target] >= 0 ? dist[target] : 0x7fff;
  while (head < tail) {
    const s = order[head];
    if (dist[s] > limit) break;
    head++;
    const layer1 = s >= n;
    const c = layer1 ? s - n : s;
    const off = layer1 ? n : 0;
    const d = dist[s] + 1;
    const b = c * 6;
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m < 0) continue;
      const cm = cells[m];
      if (cm === FREE) {
        if (dist[m + off] < 0) {
          dist[m + off] = d;
          order[tail++] = m + off;
          if (m + off === target) limit = d;
        }
      } else if (cm === FENCE && !layer1) {
        // reverse jump: from src over fence m landing on c (src = m + k, same direction)
        const src = nb[m * 6 + k];
        if (src >= 0 && cells[src] === FREE && dist[src + n] < 0) {
          dist[src + n] = d;
          order[tail++] = src + n;
          if (src + n === target) limit = d;
        }
      }
    }
  }
  return tail;
}

/**
 * Shortest-path DAG from state `start` toward the field. Fills q[0..tail) with the DAG states
 * in decreasing-distance order, fwd = paths from start, bwd = paths to the field.
 * Returns tail (0 when start is unreachable).
 */
export function dagCounts(
  g: Geo, cells: Uint8Array, dist: Int16Array, twoLayer: boolean, start: number,
  q: Int16Array, fwd: Float64Array, bwd: Float64Array,
): number {
  const n = g.n, nb = g.nb;
  if (dist[start] < 0) return 0;
  fwd.fill(0, 0, twoLayer ? 2 * n : n);
  q[0] = start;
  fwd[start] = 1;
  let head = 0, tail = 1;
  while (head < tail) {
    const st = q[head++];
    const ds = dist[st];
    if (ds === 0) continue;
    const layer1 = st >= n;
    const c = layer1 ? st - n : st;
    const off = layer1 ? n : 0;
    const b = c * 6;
    const f0 = fwd[st];
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m < 0) continue;
      const cm = cells[m];
      let t = -1;
      if (cm === FREE) {
        if (dist[m + off] === ds - 1) t = m + off;
      } else if (cm === FENCE && layer1 && twoLayer) {
        const L = nb[m * 6 + k];
        if (L >= 0 && cells[L] === FREE && dist[L] === ds - 1) t = L;
      }
      if (t >= 0) {
        if (fwd[t] === 0) q[tail++] = t;
        fwd[t] += f0;
      }
    }
  }
  for (let i = tail - 1; i >= 0; i--) {
    const st = q[i];
    const ds = dist[st];
    if (ds === 0) { bwd[st] = 1; continue; }
    const layer1 = st >= n;
    const c = layer1 ? st - n : st;
    const off = layer1 ? n : 0;
    const b = c * 6;
    let sum = 0;
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m < 0) continue;
      const cm = cells[m];
      if (cm === FREE) {
        if (dist[m + off] === ds - 1) sum += bwd[m + off];
      } else if (cm === FENCE && layer1 && twoLayer) {
        const L = nb[m * 6 + k];
        if (L >= 0 && cells[L] === FREE && dist[L] === ds - 1) sum += bwd[L];
      }
    }
    bwd[st] = sum;
  }
  return tail;
}

/**
 * For every cell, the number of shortest paths from `start` (a state) to the field
 * passing through it, written to `s.through`. The start cell itself gets 0.
 * Returns the total number of shortest paths (0 when unreachable).
 */
export function countPaths(g: Geo, cells: Uint8Array, s: Scratch, twoLayer: boolean, start: number): number {
  const n = g.n, through = s.through, q = s.q, fwd = s.fwd, bwd = s.bwd;
  through.fill(0);
  const tail = dagCounts(g, cells, s.dist, twoLayer, start, q, fwd, bwd);
  if (tail === 0) return 0;
  const startCell = start >= n ? start - n : start;
  for (let i = 1; i < tail; i++) {
    const st = q[i];
    const c = st >= n ? st - n : st;
    if (c !== startCell) through[c] += fwd[st] * bwd[st];
  }
  return bwd[start];
}

/** Single-source walking BFS distance from `from` to the nearest free outer-ring cell (-1 = ∞). */
export function ssDist(g: Geo, cells: Uint8Array, s: Scratch, from: number): number {
  if (g.edge[from]) return 0;
  const nb = g.nb, edge = g.edge, stamp = s.stamp, sd = s.sd, q = s.sq;
  const gen = ++s.gen;
  if (gen > 0x3fffffff) {
    stamp.fill(0);
    s.gen = 1;
  }
  const gg = s.gen;
  stamp[from] = gg;
  sd[from] = 0;
  q[0] = from;
  let head = 0, tail = 1;
  while (head < tail) {
    const c = q[head++];
    const d = sd[c] + 1;
    const b = c * 6;
    for (let k = 0; k < 6; k++) {
      const m = nb[b + k];
      if (m >= 0 && stamp[m] !== gg && cells[m] === FREE) {
        if (edge[m]) return d;
        stamp[m] = gg;
        sd[m] = d;
        q[tail++] = m;
      }
    }
  }
  return -1;
}
