/**
 * Sandbox-only mini simulator that produces GameState / TurnEvent objects in the
 * engine's shapes (spec §2–§3, simplified where harmless). The real engine lives
 * in src/engine and is NOT imported here (the renderer must stay engine-free).
 */
import type { BoardDef, Cell, Dir, GameState, Hop, TurnEvent } from '../engine/types';
import { neighbor, isEdge, hexDistance } from '../render/geom';
import { initialState } from '../render/board';

const INF = 1e9;
const sz = (b: BoardDef) => b.size ?? 11;

function walkDist(size: number, blocked: Set<Cell>): Int32Array {
  const d = new Int32Array(size * size).fill(INF);
  const q: Cell[] = [];
  for (let c = 0; c < size * size; c++) if (isEdge(c, size) && !blocked.has(c)) { d[c] = 0; q.push(c); }
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    for (let k = 0; k < 6; k++) {
      const nb = neighbor(c, k, size);
      if (nb >= 0 && !blocked.has(nb) && d[nb] === INF) { d[nb] = d[c] + 1; q.push(nb); }
    }
  }
  return d;
}

/** Nugget's two-layer distance: [layer canJump=0, layer canJump=1]. */
function nuggetDist(size: number, bales: Set<Cell>, fences: Set<Cell>): [Int32Array, Int32Array] {
  const blocked = new Set([...bales, ...fences]);
  const d0 = walkDist(size, blocked);
  const d1 = new Int32Array(size * size).fill(INF);
  for (let c = 0; c < size * size; c++) d1[c] = d0[c];
  // relax: d1[c] = min(d1[nb]+1, d0[landing]+1)
  let changed = true;
  while (changed) {
    changed = false;
    for (let c = 0; c < size * size; c++) {
      if (blocked.has(c)) continue;
      let best = d1[c];
      for (let k = 0; k < 6; k++) {
        const nb = neighbor(c, k, size);
        if (nb < 0) continue;
        if (!blocked.has(nb) && d1[nb] + 1 < best) best = d1[nb] + 1;
        if (fences.has(nb)) { const l = neighbor(nb, k, size); if (l >= 0 && !blocked.has(l) && d0[l] + 1 < best) best = d0[l] + 1; }
      }
      if (best < d1[c]) { d1[c] = best; changed = true; }
    }
  }
  return [d0, d1];
}

const px = (c: Cell, size: number) => (c % size) + 0.5 * (Math.floor(c / size) & 1);
const py = (c: Cell, size: number) => Math.floor(c / size);

interface Cand { to: Cell; dir: Dir; kind: 'walk' | 'jump'; over?: Cell; v: number }

function chooseHop(s: GameState, fences: Cell[], corn: Cell[], lastFence: Cell): Hop | null {
  const b = s.board, size = sz(b), id = b.chicken;
  const bales = new Set(b.bales), fs = new Set(fences);
  const blocked = new Set([...bales, ...fs]);
  const d = walkDist(size, blocked);
  let cands: Cand[] = [];
  if (id === 'nugget') {
    const [d0, d1] = nuggetDist(size, bales, fs);
    const can = !s.jumpUsed;
    for (let k = 0; k < 6; k++) {
      const nb = neighbor(s.pos, k, size);
      if (nb < 0) continue;
      if (!blocked.has(nb)) { const v = (can ? d1 : d0)[nb]; if (v < INF) cands.push({ to: nb, dir: k as Dir, kind: 'walk', v }); }
      else if (can && fs.has(nb)) { const l = neighbor(nb, k, size); if (l >= 0 && !blocked.has(l) && d0[l] < INF) cands.push({ to: l, dir: k as Dir, kind: 'jump', over: nb, v: d0[l] }); }
    }
  } else {
    for (let k = 0; k < 6; k++) {
      const nb = neighbor(s.pos, k, size);
      if (nb >= 0 && !blocked.has(nb) && d[nb] < INF) cands.push({ to: nb, dir: k as Dir, kind: 'walk', v: d[nb] });
    }
  }
  if (!cands.length) return null;
  let lured = false;
  // gerty corn lure
  if (id === 'gerty' && corn.length) {
    const cd = (from: Cell) => { const m = new Map<Cell, number>([[from, 0]]); const q = [from]; for (let i = 0; i < q.length; i++) for (let k = 0; k < 6; k++) { const nb = neighbor(q[i], k, size); if (nb >= 0 && !blocked.has(nb) && !m.has(nb)) { m.set(nb, m.get(q[i])! + 1); q.push(nb); } } return m; };
    const m = cd(s.pos);
    const targets = corn.filter((c) => (m.get(c) ?? INF) <= 2).sort((a, c) => (m.get(a)! - m.get(c)!) || a - c);
    if (targets.length) {
      const t = targets[0], fromT = cd(t), need = m.get(t)! - 1;
      const on = cands.filter((c) => fromT.get(c.to) === need);
      if (on.length) { cands = on; lured = true; }
    }
  }
  if (id === 'earl') {
    for (const c of cands) {
      let worst = d[c.to];
      for (let f = 0; f < size * size; f++) {
        if (blocked.has(f) || f === c.to) continue;
        const b2 = new Set(blocked); b2.add(f);
        const dd = walkDist(size, b2)[c.to];
        if (dd > worst) worst = dd;
      }
      c.v = worst * 100 + d[c.to];
    }
  }
  const best = Math.min(...cands.map((c) => c.v));
  let tied = cands.filter((c) => c.v === best);
  if (id === 'nugget' && tied.some((c) => c.kind === 'walk')) tied = tied.filter((c) => c.kind === 'walk');
  let pick = tied[0];
  if (tied.length > 1) {
    const p = s.prevDir ?? 0;
    switch (id) {
      case 'clucky': pick = [...tied].sort((a, c) => hexDistance(c.to, lastFence, size) - hexDistance(a.to, lastFence, size) || a.dir - c.dir)[0]; break;
      case 'dottie': { const order = [1, 2, 3, 4, 5, 0].map((i) => (p + i) % 6); pick = [...tied].sort((a, c) => order.indexOf(a.dir) - order.indexOf(c.dir))[0]; break; }
      case 'henrietta': pick = [...tied].sort((a, c) => px(a.to, size) - px(c.to, size) || py(a.to, size) - py(c.to, size) || a.dir - c.dir)[0]; break;
      case 'gerty': if (!lured && corn.length) pick = [...tied].sort((a, c) => Math.min(...corn.map((k) => hexDistance(a.to, k, size))) - Math.min(...corn.map((k) => hexDistance(c.to, k, size))) || a.dir - c.dir)[0]; break;
      default: pick = [...tied].sort((a, c) => a.dir - c.dir)[0];
    }
  }
  return { from: s.pos, to: pick.to, dir: pick.dir, kind: pick.kind, tied: tied.length > 1 ? tied.map((c) => c.to) : [], lured: lured || undefined, over: pick.over, escaped: isEdge(pick.to, size) };
}

export function distToField(s: GameState): number {
  const size = sz(s.board);
  if (s.board.chicken === 'nugget') {
    const [d0, d1] = nuggetDist(size, new Set(s.board.bales), new Set(s.fences));
    const v = (s.jumpUsed ? d0 : d1)[s.pos];
    return v >= INF ? Infinity : v;
  }
  const v = walkDist(size, new Set([...s.board.bales, ...s.fences]))[s.pos];
  return v >= INF ? Infinity : v;
}

export function newGame(board: BoardDef): GameState { return initialState(board); }

export function canPlace(s: GameState, cell: Cell): boolean {
  return s.status === 'playing' && cell >= 0 && cell < sz(s.board) ** 2 && cell !== s.pos && !s.board.bales.includes(cell) && !s.fences.includes(cell);
}

export function placeFence(s: GameState, cell: Cell): { state: GameState; event: TurnEvent } {
  const fences = [...s.fences, cell];
  const destroyedCorn = s.corn.includes(cell) ? cell : null;
  let corn = s.corn.filter((c) => c !== cell);
  let st: GameState = { ...s, fences, corn, lastFence: cell };
  const ev: TurnEvent = { fence: cell, destroyedCorn, hops: [], double: false, skipped: false, ateCorn: null, status: 'playing', distAfter: 0 };
  if (distToField(st) === Infinity) {
    st = { ...st, status: 'cooped' };
    ev.status = 'cooped'; ev.distAfter = Infinity;
    return { state: st, event: ev };
  }
  if (st.skipNext) {
    st = { ...st, skipNext: false, chickenTurns: st.chickenTurns + 1 };
    ev.skipped = true; ev.distAfter = distToField(st);
    return { state: st, event: ev };
  }
  const double = s.board.chicken === 'pip' && (s.chickenTurns + 1) % 3 === 0;
  const n = double ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const hop = chooseHop(st, fences, corn, cell);
    if (!hop) break;
    ev.hops.push(hop);
    st = { ...st, pos: hop.to, prevDir: hop.dir, trail: [...st.trail, hop.from], jumpUsed: st.jumpUsed || hop.kind === 'jump' };
    if (hop.escaped) { st = { ...st, status: 'escaped' }; break; }
    if (corn.includes(hop.to) && s.board.chicken === 'gerty') {
      corn = corn.filter((c) => c !== hop.to);
      st = { ...st, corn, skipNext: true };
      ev.ateCorn = hop.to;
      break;
    }
  }
  ev.double = double && ev.hops.length === 2;
  st = { ...st, chickenTurns: st.chickenTurns + 1 };
  ev.status = st.status;
  ev.distAfter = st.status === 'escaped' ? 0 : distToField(st);
  return { state: st, event: ev };
}

export function replay(board: BoardDef, fences: Cell[]): { state: GameState; events: TurnEvent[] } {
  let s = newGame(board);
  const events: TurnEvent[] = [];
  for (const f of fences) {
    if (s.status !== 'playing' || !canPlace(s, f)) break;
    const r = placeFence(s, f);
    s = r.state; events.push(r.event);
  }
  return { state: s, events };
}

export function nextTurnIsDouble(s: GameState) { return s.board.chicken === 'pip' && (s.chickenTurns + 1) % 3 === 0; }
