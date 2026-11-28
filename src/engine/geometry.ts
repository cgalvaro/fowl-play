/** Hex geometry (spec §2.1): odd-r offset, pointy-top, cell = r * size + c. */
import { SIZE, type Cell, type Dir } from './types';

/** Neighbour offsets [dc, dr] by row parity then direction (0=E 1=NE 2=NW 3=W 4=SW 5=SE). */
const OFF_EVEN: readonly (readonly [number, number])[] = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const OFF_ODD: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];

/** Precomputed tables for one board size. */
export interface Geo {
  readonly size: number;
  readonly n: number;
  /** nb[cell * 6 + dir] = neighbour or -1. */
  readonly nb: Int16Array;
  /** 1 when the cell is on the outer ring. */
  readonly edge: Uint8Array;
  readonly edgeCells: Int16Array;
  readonly col: Int16Array;
  readonly row: Int16Array;
  /** Cube coordinates. */
  readonly cx: Int16Array;
  readonly cz: Int16Array;
  /** Pixel x doubled (2c + (r & 1)), an integer so comparisons are exact. */
  readonly px2: Int16Array;
}

const cache = new Map<number, Geo>();

export function geo(size: number = SIZE): Geo {
  let g = cache.get(size);
  if (g) return g;
  if (!Number.isInteger(size) || size < 3 || size > 15) throw new Error(`bad board size ${size}`);
  const n = size * size;
  const nb = new Int16Array(n * 6);
  const edge = new Uint8Array(n);
  const col = new Int16Array(n), row = new Int16Array(n), cx = new Int16Array(n), cz = new Int16Array(n), px2 = new Int16Array(n);
  const edges: number[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      col[i] = c;
      row[i] = r;
      cx[i] = c - (r - (r & 1)) / 2;
      cz[i] = r;
      px2[i] = 2 * c + (r & 1);
      if (r === 0 || r === size - 1 || c === 0 || c === size - 1) {
        edge[i] = 1;
        edges.push(i);
      }
      const off = r & 1 ? OFF_ODD : OFF_EVEN;
      for (let d = 0; d < 6; d++) {
        const nc = c + off[d][0], nr = r + off[d][1];
        nb[i * 6 + d] = nc >= 0 && nc < size && nr >= 0 && nr < size ? nr * size + nc : -1;
      }
    }
  }
  g = { size, n, nb, edge, edgeCells: Int16Array.from(edges), col, row, cx, cz, px2 };
  cache.set(size, g);
  return g;
}

export function hexDist(g: Geo, a: number, b: number): number {
  const dx = g.cx[a] - g.cx[b];
  const dz = g.cz[a] - g.cz[b];
  const dy = -dx - dz;
  return Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
}

// ---------- public API (contract) ----------

function inBoard(cell: number, size: number): boolean {
  return Number.isInteger(cell) && cell >= 0 && cell < size * size;
}

export function neighbor(cell: Cell, dir: Dir, size: number = SIZE): Cell | -1 {
  if (!inBoard(cell, size)) return -1;
  return geo(size).nb[cell * 6 + dir];
}

export function neighbors(cell: Cell, size: number = SIZE): (Cell | -1)[] {
  const out: (Cell | -1)[] = [];
  for (let d = 0; d < 6; d++) out.push(neighbor(cell, d as Dir, size));
  return out;
}

export function hexDistance(a: Cell, b: Cell, size: number = SIZE): number {
  return hexDist(geo(size), a, b);
}

export function isEdge(cell: Cell, size: number = SIZE): boolean {
  return inBoard(cell, size) && geo(size).edge[cell] === 1;
}

export function cellName(cell: Cell, size: number = SIZE): string {
  if (!inBoard(cell, size)) return '?';
  return String.fromCharCode(65 + (cell % size)) + String(Math.floor(cell / size) + 1);
}

const DIR_NAMES = ['east', 'north-east', 'north-west', 'west', 'south-west', 'south-east'];
const DIR_ARROWS = ['→', '↗', '↖', '←', '↙', '↘'];

export function dirName(dir: Dir): string {
  return DIR_NAMES[dir] ?? '?';
}

export function dirArrow(dir: Dir): string {
  return DIR_ARROWS[dir] ?? '?';
}
