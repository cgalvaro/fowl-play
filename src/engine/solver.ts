/**
 * The farmer (spec §7.3): deterministic search over fence count with a transposition table,
 * candidate fences restricted to the top-K cells on the chicken's shortest paths, and a
 * greedy upper bound. Uses a node budget, never wall-clock time.
 *
 * Phases:
 *  1. greedy pass → upper bound U (spec).
 *  2. probe (full solves only, when greedy found nothing): a depth-first branch-and-bound with
 *     children ordered by the greedy score, on a slice of the budget, to get some solution.
 *  3. IDDFS on the fence count from 1 to U-1 with the rest of the budget (spec). The first
 *     depth with a solution is the answer; if the budget runs out, the best found so far wins.
 * Extra (exact) pruning: at 2..CUT_MAX_R remaining fences, a node is cut when no cell she can
 * reach in time has a vertex cut that small (max-flow), see cutPossible().
 * Every returned solution is a fence list that was actually simulated to COOPED.
 */
import type { BoardDef, SolveResult } from './types';
import { FENCE, FREE, countPaths, scratchFor } from './dist';
import { COOPED, ESCAPED, applyTurn, isTwoLayer, makeSim, ownBfs, ownDist, type Sim } from './chickens';
import { mulberry32 } from './seed';
import type { Geo } from './geometry';

export const DEFAULT_K = 14;
export const MAX_DEPTH = 20;
export const BUDGET_NORMAL = 250_000;
export const BUDGET_EARL = 60_000;
/** Share of the node budget spent on the probe phase. */
export const PROBE_SHARE = 0.25;

export interface SolveOptions {
  budget?: number;
  k?: number;
  maxDepth?: number;
  /** Stop the IDDFS after this depth (generation: the band's upper end). */
  limit?: number;
  /** Probe share of the budget (default PROBE_SHARE). */
  probe?: number;
  /** Run the cut lower bound at remaining-fence levels 2..cutMax (default CUT_MAX_R). */
  cutMax?: number;
}

export interface SolveDetail extends SolveResult {
  /** Upper bound before the IDDFS (greedy + probe). */
  ub: number;
  /** True when `best` is final: found, budget exhausted, or every depth below U was searched. */
  exact: boolean;
}

export function defaultBudget(board: BoardDef): number {
  return board.chicken === 'earl' ? BUDGET_EARL : BUDGET_NORMAL;
}

// ---------- zobrist ----------
interface Zob { f1: Int32Array; f2: Int32Array; p1: Int32Array; p2: Int32Array; c1: Int32Array; c2: Int32Array; x1: Int32Array; x2: Int32Array }
const zobCache = new Map<number, Zob>();
function zob(g: Geo): Zob {
  let z = zobCache.get(g.size);
  if (!z) {
    const rng = mulberry32(0x5eed0000 + g.size);
    const mk = (len: number) => {
      const a = new Int32Array(len);
      for (let i = 0; i < len; i++) a[i] = (rng() * 4294967296) | 0;
      return a;
    };
    z = { f1: mk(g.n), f2: mk(g.n), p1: mk(g.n), p2: mk(g.n), c1: mk(g.n), c2: mk(g.n), x1: mk(32), x2: mk(32) };
    zobCache.set(g.size, z);
  }
  return z;
}

function cloneSim(s: Sim): Sim {
  return { ...s, cells: s.cells.slice(), cornAt: s.cornAt.slice() };
}

/**
 * Collects candidate fence cells (on a shortest path, excluding her cell) ordered by
 * path count desc then cell index, keeping at most `k`. Returns [count, total paths].
 * scratch.dist must hold the own-rule BFS of the current cells.
 */
function candidates(sim: Sim, out: Int16Array, k: number, outScore: Float64Array): [number, number] {
  const g = sim.g;
  const sc = scratchFor(g);
  const two = isTwoLayer(sim);
  const total = countPaths(g, sim.cells, sc, two, two ? sim.pos + g.n : sim.pos);
  const th = sc.through;
  let cnt = 0;
  for (let c = 0; c < g.n; c++) {
    const v = th[c];
    if (v <= 0 || sim.cells[c] !== FREE || c === sim.pos) continue;
    // insertion into a bounded list sorted by (v desc, c asc)
    let i = cnt < k ? cnt : k;
    if (i === k && !(v > outScore[k - 1])) continue;
    if (cnt < k) cnt++;
    while (i > 0 && outScore[i - 1] < v) {
      if (i < k) { out[i] = out[i - 1]; outScore[i] = outScore[i - 1]; }
      i--;
    }
    if (i < k) { out[i] = c; outScore[i] = v; }
  }
  return [cnt, total];
}

// ---------- cut lower bound ----------
interface CutBufs { used: Int32Array; vis: Int32Array; par: Int16Array; q: Int16Array; ball: Int16Array; bd: Int16Array; seen: Int32Array; gen: number }
const cutCache = new Map<number, CutBufs>();
function cutBufs(g: Geo): CutBufs {
  let b = cutCache.get(g.size);
  if (!b) {
    b = {
      used: new Int32Array(g.n), vis: new Int32Array(g.n), par: new Int16Array(g.n), q: new Int16Array(g.n),
      ball: new Int16Array(g.n), bd: new Int16Array(g.n), seen: new Int32Array(g.n), gen: 0,
    };
    cutCache.set(g.size, b);
  }
  return b;
}

/** Per-size neighbour lists sorted toward the outer ring (static), used by packPaths' DFS. */
const ordCache = new Map<number, Int16Array>();
function towardEdge(g: Geo): Int16Array {
  let o = ordCache.get(g.size);
  if (!o) {
    const rd = new Int16Array(g.n).fill(-1);
    const q: number[] = [];
    for (const c of g.edgeCells) { rd[c] = 0; q.push(c); }
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      for (let k = 0; k < 6; k++) { const m = g.nb[c * 6 + k]; if (m >= 0 && rd[m] < 0) { rd[m] = rd[c] + 1; q.push(m); } }
    }
    o = new Int16Array(g.n * 6).fill(-1);
    for (let c = 0; c < g.n; c++) {
      const list: number[] = [];
      for (let k = 0; k < 6; k++) { const m = g.nb[c * 6 + k]; if (m >= 0) list.push(m); }
      list.sort((a, b) => rd[a] - rd[b] || a - b);
      for (let i = 0; i < list.length; i++) o[c * 6 + i] = list[i];
    }
    ordCache.set(g.size, o);
  }
  return o;
}

/**
 * Greedily packs vertex-disjoint walking paths from y to free outer-ring cells (DFS heading for
 * the ring); stops at `need`. Any packing is a valid lower bound on the vertex cut.
 */
function packPaths(g: Geo, cells: Uint8Array, y: number, need: number, b: CutBufs): number {
  if (b.gen > 0x3fff0000) { b.used.fill(0); b.vis.fill(0); b.seen.fill(0); b.gen = 0; }
  const ug = ++b.gen;
  const used = b.used, vis = b.vis, st = b.q, si = b.par, edge = g.edge;
  const ord = towardEdge(g);
  used[y] = ug;
  let count = 0;
  while (count < need) {
    const vg = ++b.gen;
    vis[y] = vg;
    st[0] = y;
    si[0] = 0;
    let top = 0, found = -1;
    while (top >= 0) {
      const c = st[top];
      const i = si[top];
      if (i >= 6) { top--; continue; }
      si[top] = i + 1;
      const m = ord[c * 6 + i];
      if (m < 0) { si[top] = 6; continue; }
      if (cells[m] !== FREE || used[m] === ug || vis[m] === vg) continue;
      vis[m] = vg;
      if (edge[m]) { found = m; break; }
      top++;
      st[top] = m;
      si[top] = 0;
    }
    if (found < 0) break;
    used[found] = ug;
    for (let t = 1; t <= top; t++) used[st[t]] = ug;
    count++;
  }
  return count;
}

interface FlowBufs { arcV: Int8Array; arcS: Int32Array; inV: Int8Array; inS: Int32Array; vs: Int32Array; ps: Int16Array; q: Int16Array; gen: number }
const flowCache = new Map<number, FlowBufs>();
function flowBufs(g: Geo): FlowBufs {
  let f = flowCache.get(g.size);
  if (!f) {
    f = {
      arcV: new Int8Array(g.n * 6), arcS: new Int32Array(g.n * 6), inV: new Int8Array(g.n), inS: new Int32Array(g.n),
      vs: new Int32Array(2 * g.n), ps: new Int16Array(2 * g.n), q: new Int16Array(2 * g.n), gen: 0,
    };
    flowCache.set(g.size, f);
  }
  return f;
}

/**
 * Exact max number of vertex-disjoint walking paths from y to the free outer ring (unit vertex
 * capacities, outer-ring cells included), capped at `need`. Augmenting paths on the split graph.
 */
function maxFlow(g: Geo, cells: Uint8Array, y: number, need: number, F: FlowBufs): number {
  if (F.gen > 0x3fff0000) { F.arcS.fill(0); F.inS.fill(0); F.vs.fill(0); F.gen = 0; }
  const fg = ++F.gen;
  const { arcV, arcS, inV, inS, vs, ps, q } = F;
  const nb = g.nb, edge = g.edge;
  const arc = (i: number) => (arcS[i] === fg ? arcV[i] : 0);
  const inF = (v: number) => (inS[v] === fg ? inV[v] : 0);
  let flow = 0;
  while (flow < need) {
    const vg = ++F.gen;
    const s0 = y * 2 + 1;
    vs[s0] = vg;
    q[0] = s0;
    let head = 0, tail = 1, found = -1;
    while (head < tail) {
      const st = q[head++];
      const v = st >> 1;
      if (st & 1) {
        if (v !== y && edge[v]) { found = st; break; }
        const b = v * 6;
        for (let k = 0; k < 6; k++) {
          const u = nb[b + k];
          if (u < 0 || u === y || cells[u] !== FREE) continue;
          const t = u * 2;
          if (vs[t] !== vg) { vs[t] = vg; ps[t] = st; q[tail++] = t; }
        }
        if (v !== y && inF(v) > 0) {
          const t = v * 2;
          if (vs[t] !== vg) { vs[t] = vg; ps[t] = st; q[tail++] = t; }
        }
      } else {
        if (inF(v) === 0) {
          const t = v * 2 + 1;
          if (vs[t] !== vg) { vs[t] = vg; ps[t] = st; q[tail++] = t; }
        }
        const b = v * 6;
        for (let k = 0; k < 6; k++) {
          const u = nb[b + k];
          if (u < 0 || cells[u] !== FREE) continue;
          if (arc(u * 6 + ((k + 3) % 6)) > 0) {
            const t = u * 2 + 1;
            if (vs[t] !== vg) { vs[t] = vg; ps[t] = st; q[tail++] = t; }
          }
        }
      }
    }
    if (found < 0) break;
    // augment back to the start
    let t = found;
    while (t !== s0) {
      const sp = ps[t];
      const v = sp >> 1, u = t >> 1;
      if (sp & 1) {
        if (t & 1) { /* impossible */ }
        else if (u === v) { inS[v] = fg; inV[v] = 0; } // reverse internal
        else { // forward arc v -> u
          let k = 0;
          while (nb[v * 6 + k] !== u) k++;
          const i = v * 6 + k;
          arcV[i] = arc(i) + 1; arcS[i] = fg;
        }
      } else {
        if (t & 1 && u === v) { inS[v] = fg; inV[v] = 1; } // forward internal
        else { // reverse arc u -> v
          let k = 0;
          while (nb[u * 6 + k] !== v) k++;
          const i = u * 6 + k;
          arcV[i] = arc(i) - 1; arcS[i] = fg;
        }
      }
      t = sp;
    }
    flow++;
  }
  return flow;
}

/** Max cells she can travel (hex distance) over her next `turns` chicken turns. */
function reach(sim: Sim, turns: number): number {
  let R = turns;
  if (sim.chicken === 'pip') for (let t = 0; t < turns; t++) if ((sim.turns + t + 1) % 3 === 0) R++;
  if (sim.chicken === 'nugget' && !sim.jumpUsed) R++;
  return R;
}

/**
 * Exact pruning test. Cooping her within r more fences needs those fences to separate her final
 * cell y from the field in today's graph, so some free inner cell y within reach must have a
 * vertex cut of size <= r. Packing r + 1 disjoint paths from y proves it doesn't.
 */
function cutPossible(sim: Sim, r: number): boolean {
  const g = sim.g, cells = sim.cells, b = cutBufs(g), nb = g.nb, edge = g.edge;
  const R = reach(sim, r - 1);
  const jumps = sim.chicken === 'nugget' && !sim.jumpUsed;
  // Cells she could stand on after up to R hops (walks, plus jumps while she has one),
  // never passing through the outer ring. Paths only get longer as fences go down.
  const ball = b.ball, bd = b.bd, seen = b.seen;
  if (b.gen > 0x3fff0000) { b.used.fill(0); b.vis.fill(0); seen.fill(0); b.gen = 0; }
  const sg = ++b.gen;
  ball[0] = sim.pos;
  bd[0] = 0;
  seen[sim.pos] = sg;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const c = ball[head];
    const d = bd[head];
    // test this cell
    let deg = 0;
    for (let k = 0; k < 6; k++) { const m = nb[c * 6 + k]; if (m >= 0 && cells[m] === FREE) deg++; }
    if (deg <= r || (packPaths(g, cells, c, r + 1, b) <= r && maxFlow(g, cells, c, r + 1, flowBufs(g)) <= r)) return true;
    if (d >= R) continue;
    for (let k = 0; k < 6; k++) {
      const m = nb[c * 6 + k];
      if (m < 0) continue;
      if (cells[m] === FREE) {
        if (seen[m] !== sg && !edge[m]) { seen[m] = sg; ball[tail] = m; bd[tail++] = d + 1; }
      } else if (jumps && cells[m] === FENCE) {
        const L = nb[m * 6 + k];
        if (L >= 0 && cells[L] === FREE && seen[L] !== sg && !edge[L]) { seen[L] = sg; ball[tail] = L; bd[tail++] = d + 1; }
      }
    }
  }
  return false;
}

/** Remaining-fence levels at which the cut test runs. */
export const CUT_MAX_R = 3;

export function solve(board: BoardDef, budget?: number, opts: SolveOptions = {}): SolveResult {
  const r = solveDetail(board, { ...opts, budget: budget ?? opts.budget });
  return { best: r.best, solution: r.solution, nodes: r.nodes, exhausted: r.exhausted };
}

export function solveDetail(board: BoardDef, opts: SolveOptions = {}): SolveDetail {
  return solveSim(makeSim(board), { ...opts, budget: opts.budget ?? defaultBudget(board) });
}

/** Saved fields per depth: pos, prevDir, turns, jumpUsed, skipNext, lastFence, destroyed, eaten. */
const SAVE = 8;

export function solveSim(root: Sim, opts: SolveOptions = {}): SolveDetail {
  const sim = cloneSim(root);
  const g = sim.g;
  const n = g.n;
  const sc = scratchFor(g);
  const budget = opts.budget ?? (sim.chicken === 'earl' ? BUDGET_EARL : BUDGET_NORMAL);
  const K = opts.k ?? DEFAULT_K;
  const maxDepth = Math.min(opts.maxDepth ?? MAX_DEPTH, MAX_DEPTH);
  const limitOpt = opts.limit ?? maxDepth;
  const probeBudget = Math.floor(budget * (opts.probe ?? PROBE_SHARE));
  const cutMax = opts.cutMax ?? CUT_MAX_R;

  // Already enclosed: any legal fence triggers the cooped check.
  ownBfs(sim, sc);
  if (ownDist(sim, sc) < 0) {
    for (let c = 0; c < n; c++) {
      if (c !== sim.pos && sim.cells[c] === FREE) return { best: 1, solution: [c], nodes: 0, exhausted: false, ub: 1, exact: true };
    }
    return { best: Infinity, solution: [], nodes: 0, exhausted: false, ub: Infinity, exact: true };
  }

  // ---------- shared machinery ----------
  const candBufs: Int16Array[] = [];
  const scoreBufs: Float64Array[] = [];
  for (let i = 0; i <= maxDepth; i++) { candBufs.push(new Int16Array(n)); scoreBufs.push(new Float64Array(n)); }
  const saves = new Int32Array((maxDepth + 2) * SAVE);
  const stack = new Int16Array(maxDepth + 1);

  const save = (depth: number): void => {
    const so = depth * SAVE;
    saves[so] = sim.pos; saves[so + 1] = sim.prevDir; saves[so + 2] = sim.turns;
    saves[so + 3] = sim.jumpUsed ? 1 : 0; saves[so + 4] = sim.skipNext ? 1 : 0; saves[so + 5] = sim.lastFence;
  };
  const afterApply = (depth: number): void => {
    const so = depth * SAVE;
    saves[so + 6] = sim.lastDestroyed; saves[so + 7] = sim.lastEaten;
  };
  const restore = (depth: number, f: number): void => {
    const so = depth * SAVE;
    sim.cells[f] = FREE;
    const de = saves[so + 6], ea = saves[so + 7];
    if (de >= 0) { sim.cornAt[de] = 1; sim.cornLeft++; }
    if (ea >= 0) { sim.cornAt[ea] = 1; sim.cornLeft++; }
    sim.pos = saves[so]; sim.prevDir = saves[so + 1]; sim.turns = saves[so + 2];
    sim.jumpUsed = saves[so + 3] === 1; sim.skipNext = saves[so + 4] === 1; sim.lastFence = saves[so + 5];
  };
  /** Greedy score of the current (post-turn) state: higher is better for the farmer. */
  const score = (): number => {
    const d = ownDist(sim, sc);
    const two = isTwoLayer(sim);
    const p = countPaths(g, sim.cells, sc, two, two ? sim.pos + n : sim.pos);
    // far from the field and few disjoint escape routes; fewer shortest paths breaks ties
    const mc = maxFlow(g, sim.cells, sim.pos, 8, flowBufs(g));
    return (2 * d - 3 * mc) * 1e6 - Math.min(p, 999999);
  };

  // ---------- 1. greedy upper bound ----------
  let best = Infinity;
  let solution: number[] = [];
  {
    const path: number[] = [];
    let fresh = true;
    for (let depth = 0; depth < maxDepth; depth++) {
      if (!fresh) ownBfs(sim, sc);
      const buf = candBufs[0], sb = scoreBufs[0];
      const [cnt] = candidates(sim, buf, n, sb);
      if (cnt === 0) break;
      const list = Array.from(buf.subarray(0, cnt));
      let bestF = -1, bestS = -Infinity, coop = false;
      for (const f of list) {
        save(depth);
        const code = applyTurn(sim, f, null);
        afterApply(depth);
        if (code === COOPED) {
          restore(depth, f);
          bestF = f;
          coop = true;
          break;
        }
        if (code !== ESCAPED) {
          const s = score();
          if (s > bestS) { bestS = s; bestF = f; }
        }
        restore(depth, f);
      }
      if (bestF < 0) break;
      save(depth);
      applyTurn(sim, bestF, null);
      afterApply(depth);
      path.push(bestF);
      fresh = true;
      if (coop) {
        best = path.length;
        solution = path.slice();
        break;
      }
    }
    // unwind
    for (let depth = path.length - 1; depth >= 0; depth--) restore(depth, path[depth]);
  }

  // ---------- transposition table ----------
  const z = zob(g);
  const tt = new Map<number, number>(); // state → largest remaining fence count proven to fail
  let fh1 = 0, fh2 = 0; // incremental hash of placed fences
  const tracksPrev = sim.chicken === 'dottie';
  const tracksTurns = sim.chicken === 'pip';
  const key = (): number => {
    let h1 = fh1 ^ z.p1[sim.pos], h2 = fh2 ^ z.p2[sim.pos];
    if (tracksPrev) { h1 ^= z.x1[1 + sim.prevDir]; h2 ^= z.x2[1 + sim.prevDir]; }
    if (tracksTurns) { h1 ^= z.x1[8 + (sim.turns % 3)]; h2 ^= z.x2[8 + (sim.turns % 3)]; }
    if (sim.jumpUsed) { h1 ^= z.x1[12]; h2 ^= z.x2[12]; }
    if (sim.skipNext) { h1 ^= z.x1[13]; h2 ^= z.x2[13]; }
    if (sim.cornLeft > 0) for (const c of sim.corn0) if (sim.cornAt[c]) { h1 ^= z.c1[c]; h2 ^= z.c2[c]; }
    return (h1 >>> 0) * 2097152 + (h2 & 0x1fffff);
  };

  let nodes = 0;
  let aborted = false;

  // ---------- 2. probe: branch and bound, greedy-ordered ----------
  if (probeBudget > 0 && opts.limit === undefined && !(best <= maxDepth)) {
    const childScore = new Float64Array((maxDepth + 1) * K);
    const childOrder = new Int16Array((maxDepth + 1) * K);
    const probeEnd = probeBudget;
    let stop = false;
    // returns true if a solution was found in this subtree
    const bb = (depth: number, fresh: boolean): boolean => {
      // placing one more fence here makes depth+1 fences; must beat `best`
      const r = Math.min(best, maxDepth + 1) - 1 - depth;
      if (r <= 0) return false;
      let k = 0;
      if (r >= 2) {
        k = key();
        const seen = tt.get(k);
        if (seen !== undefined && seen >= r) return false;
      }
      if (r >= 2 && r <= cutMax && !cutPossible(sim, r)) {
        const prev = tt.get(k);
        if (prev === undefined || prev < r) tt.set(k, r);
        return false;
      }
      if (!fresh) ownBfs(sim, sc);
      const buf = candBufs[depth], sb = scoreBufs[depth];
      const [cnt, total] = candidates(sim, buf, r === 1 ? n : K, sb);
      const base = depth * K;
      let m = 0;
      for (let i = 0; i < cnt && m < K; i++) {
        if (r === 1 && sb[i] !== total) break;
        const f = buf[i];
        save(depth);
        const code = applyTurn(sim, f, null);
        afterApply(depth);
        nodes++;
        if (code === COOPED) {
          stack[depth] = f;
          best = depth + 1;
          solution = Array.from(stack.subarray(0, depth + 1));
          restore(depth, f);
          return true;
        }
        if (code !== ESCAPED && r > 1) {
          childScore[base + m] = score();
          childOrder[base + m] = f;
          m++;
        }
        restore(depth, f);
        if (nodes >= probeEnd) { stop = true; return false; }
      }
      // order children: score desc, then candidate order (insertion sort, stable)
      for (let i = 1; i < m; i++) {
        const s = childScore[base + i], f = childOrder[base + i];
        let j = i;
        while (j > 0 && childScore[base + j - 1] < s) {
          childScore[base + j] = childScore[base + j - 1];
          childOrder[base + j] = childOrder[base + j - 1];
          j--;
        }
        childScore[base + j] = s;
        childOrder[base + j] = f;
      }
      let foundHere = false;
      for (let i = 0; i < m; i++) {
        if (Math.min(best, maxDepth + 1) - 1 - depth < 2) break; // a child needs one more fence
        const f = childOrder[base + i];
        save(depth);
        applyTurn(sim, f, null);
        afterApply(depth);
        stack[depth] = f;
        fh1 ^= z.f1[f]; fh2 ^= z.f2[f];
        const ok = bb(depth + 1, true);
        fh1 ^= z.f1[f]; fh2 ^= z.f2[f];
        restore(depth, f);
        if (ok) foundHere = true;
        if (stop) return foundHere;
      }
      if (!foundHere && r >= 2) {
        const prev = tt.get(k);
        if (prev === undefined || prev < r) tt.set(k, r);
      }
      return foundHere;
    };
    bb(0, false);
  }

  // ---------- 3. IDDFS ----------
  const ub = best;
  let found: number[] | null = null;
  const dfs = (r: number, depth: number, fresh: boolean): boolean => {
    let k = 0;
    if (r >= 2) {
      k = key();
      const seen = tt.get(k);
      if (seen !== undefined && seen >= r) return false;
    }
    if (r >= 2 && r <= cutMax && !cutPossible(sim, r)) {
      const prev = tt.get(k);
      if (prev === undefined || prev < r) tt.set(k, r);
      return false;
    }
    if (!fresh) ownBfs(sim, sc);
    const buf = candBufs[depth], sb = scoreBufs[depth];
    const [cnt, total] = candidates(sim, buf, r === 1 ? n : K, sb);
    for (let i = 0; i < cnt; i++) {
      if (r === 1 && sb[i] !== total) break; // a single fence must cut every path (sorted desc)
      const f = buf[i];
      save(depth);
      const code = applyTurn(sim, f, null);
      afterApply(depth);
      nodes++;
      stack[depth] = f;
      let ok = false;
      if (code === COOPED) {
        found = Array.from(stack.subarray(0, depth + 1));
        ok = true;
      } else if (code !== ESCAPED && r > 1) {
        fh1 ^= z.f1[f]; fh2 ^= z.f2[f];
        ok = dfs(r - 1, depth + 1, true);
        fh1 ^= z.f1[f]; fh2 ^= z.f2[f];
      }
      restore(depth, f);
      if (ok) return true;
      if (nodes >= budget) { aborted = true; return false; }
    }
    if (r >= 2 && !aborted) {
      const prev = tt.get(k);
      if (prev === undefined || prev < r) tt.set(k, r);
    }
    return false;
  };

  const top = Math.min(best - 1, maxDepth);
  const limit = Math.min(top, limitOpt);
  let solved = false;
  if (nodes < budget) {
    for (let L = 1; L <= limit; L++) {
      if (dfs(L, 0, false)) {
        best = L;
        solution = found!;
        solved = true;
        break;
      }
      if (aborted) break;
    }
  } else {
    aborted = true;
  }
  const exact = solved || aborted || limit >= top;
  return { best, solution, nodes, exhausted: aborted, ub, exact };
}
