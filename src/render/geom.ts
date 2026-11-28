/**
 * Local hex geometry for the renderer (odd-r, pointy-top; spec §2.1).
 * Duplicated on purpose: the renderer must not import engine runtime code.
 */
import type { Cell } from '../engine/types';

/** Hex circumradius in board units. */
export const R = 24;
/** Vertical squash of the top faces (design §3.1). */
export const SQ = 0.88;
/** Hex width (pointy-top). */
export const HW = Math.sqrt(3) * R;
/** Row pitch after squash. */
export const ROW = 1.5 * R * SQ;
/** Visible soil skirt depth. */
export const SKIRT = 9;
/** Outer ring sits lower (design §3.1). */
export const OUTER_DROP = 4;
/** Depth of the island's exposed cliff. */
export const CLIFF = 44;
/** Inset of the visible top face so thin soil slivers show between tiles. */
export const INSET = 0;

export interface Pt { x: number; y: number }

// even-row / odd-row neighbour offsets, indexed by dir 0=E 1=NE 2=NW 3=W 4=SW 5=SE
const EVEN: [number, number][] = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const ODD: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];

export const colOf = (cell: Cell, size: number) => cell % size;
export const rowOf = (cell: Cell, size: number) => Math.floor(cell / size);

export function neighbor(cell: Cell, dir: number, size: number): Cell {
  const c = cell % size, r = Math.floor(cell / size);
  const [dc, dr] = (r & 1 ? ODD : EVEN)[dir];
  const nc = c + dc, nr = r + dr;
  if (nc < 0 || nr < 0 || nc >= size || nr >= size) return -1;
  return nr * size + nc;
}

export function isEdge(cell: Cell, size: number): boolean {
  const c = cell % size, r = Math.floor(cell / size);
  return c === 0 || r === 0 || c === size - 1 || r === size - 1;
}

export function hexDistance(a: Cell, b: Cell, size: number): number {
  const cube = (cell: Cell) => {
    const c = cell % size, r = Math.floor(cell / size);
    const x = c - (r - (r & 1)) / 2;
    return [x, -x - r, r];
  };
  const p = cube(a), q = cube(b);
  return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]));
}

/** Centre of a cell's top face in board units (origin = top-left of island). */
export function center(cell: Cell, size: number): Pt {
  const c = cell % size, r = Math.floor(cell / size);
  const x = c * HW + (r & 1 ? HW / 2 : 0) + HW / 2;
  const y = r * ROW + R * SQ + (isEdge(cell, size) ? OUTER_DROP : 0);
  return { x, y };
}

/** Pointy-top squashed hex vertices: [N, NE, SE, S, SW, NW]. */
export function hexVerts(x: number, y: number, s = R): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 90);
    out.push({ x: x + s * Math.cos(a), y: y + s * Math.sin(a) * SQ });
  }
  return out;
}

export const ptsAttr = (pts: Pt[]) => pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');

export function islandSize(size: number) {
  return { w: size * HW + HW / 2, h: (size - 1) * ROW + 2 * R * SQ + OUTER_DROP + CLIFF };
}

/** Name like "F6". */
export function cellName(cell: Cell, size: number): string {
  return String.fromCharCode(65 + (cell % size)) + (Math.floor(cell / size) + 1);
}

/** Seeded deterministic hash → [0,1). */
export function hash01(n: number, salt = 0): number {
  let h = (n * 374761393 + salt * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}

/** Spiral order from the centre outwards (for the intro wave). */
export function spiralOrder(size: number, from: Cell): Cell[] {
  const all: Cell[] = [];
  for (let i = 0; i < size * size; i++) all.push(i);
  const c0 = center(from, size);
  return all.sort((a, b) => {
    const da = hexDistance(a, from, size), db = hexDistance(b, from, size);
    if (da !== db) return da - db;
    const pa = center(a, size), pb = center(b, size);
    return Math.atan2(pa.y - c0.y, pa.x - c0.x) - Math.atan2(pb.y - c0.y, pb.x - c0.x);
  });
}

/** Direction (screen-space unit vector) from a to b. */
export function vec(a: Pt, b: Pt): Pt {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

/** Nearest field direction for leaning / escape. */
export function nearestEdgeVector(cell: Cell, size: number): Pt {
  const c = cell % size, r = Math.floor(cell / size);
  const d = [c, size - 1 - c, r, size - 1 - r];
  const m = Math.min(...d);
  if (m === d[0]) return { x: -1, y: 0 };
  if (m === d[1]) return { x: 1, y: 0 };
  if (m === d[2]) return { x: 0, y: -1 };
  return { x: 0, y: 1 };
}
