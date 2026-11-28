import { describe, expect, it } from 'vitest';
import { cellName, dirArrow, dirName, distMap, hexDistance, isEdge, neighbor, neighbors, newGame, type Dir } from '../src/engine';
import { at, board } from './helpers';

describe('neighbour table (spec §2.1)', () => {
  it('even row corner A1', () => {
    expect(neighbors(at(0, 0))).toEqual([at(1, 0), -1, -1, -1, -1, at(0, 1)]);
  });
  it('even row top-right K1', () => {
    expect(neighbors(at(10, 0))).toEqual([-1, -1, -1, at(9, 0), at(9, 1), at(10, 1)]);
  });
  it('odd row left edge A2', () => {
    expect(neighbors(at(0, 1))).toEqual([at(1, 1), at(1, 0), at(0, 0), -1, at(0, 2), at(1, 2)]);
  });
  it('odd row right edge K2', () => {
    expect(neighbors(at(10, 1))).toEqual([-1, -1, at(10, 0), at(9, 1), at(10, 2), -1]);
  });
  it('even row left edge A3 and bottom row', () => {
    expect(neighbors(at(0, 2))).toEqual([at(1, 2), at(0, 1), -1, -1, -1, at(0, 3)]);
    expect(neighbors(at(5, 10))).toEqual([at(6, 10), at(5, 9), at(4, 9), at(4, 10), -1, -1]);
  });
  it('centre F6 (odd row)', () => {
    expect(neighbors(at(5, 5))).toEqual([at(6, 5), at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)]);
  });
  it('is symmetric: neighbor(neighbor(a, d), d + 3) = a', () => {
    for (const size of [7, 11]) {
      for (let a = 0; a < size * size; a++) {
        for (let d = 0; d < 6; d++) {
          const b = neighbor(a, d as Dir, size);
          if (b >= 0) expect(neighbor(b, ((d + 3) % 6) as Dir, size)).toBe(a);
        }
      }
    }
  });
  it('works for size 7 and rejects off-board cells', () => {
    expect(neighbors(24, 7)).toEqual([25, 18, 17, 23, 31, 32]);
    expect(neighbor(-1, 0)).toBe(-1);
    expect(neighbor(121, 0)).toBe(-1);
  });
});

describe('hex distance, edge, names', () => {
  it('hex distance via cube coordinates', () => {
    expect(hexDistance(at(0, 0), at(10, 10))).toBe(15);
    expect(hexDistance(at(5, 5), at(5, 5))).toBe(0);
    for (const n of neighbors(at(5, 5))) expect(hexDistance(at(5, 5), n)).toBe(1);
    expect(hexDistance(at(5, 5), at(0, 5))).toBe(5);
    expect(hexDistance(at(5, 5), at(5, 0))).toBe(5);
    expect(hexDistance(at(0, 0), at(0, 10))).toBe(10);
    expect(hexDistance(at(10, 0), at(0, 10))).toBe(15);
  });
  it('outer ring', () => {
    expect(isEdge(at(0, 5))).toBe(true);
    expect(isEdge(at(10, 3))).toBe(true);
    expect(isEdge(at(4, 0))).toBe(true);
    expect(isEdge(at(4, 10))).toBe(true);
    expect(isEdge(at(1, 1))).toBe(false);
    expect(isEdge(at(6, 6, 7), 7)).toBe(true);
    expect(isEdge(at(5, 5, 7), 7)).toBe(false);
  });
  it('names', () => {
    expect(cellName(at(5, 5))).toBe('F6');
    expect(cellName(at(0, 0))).toBe('A1');
    expect(cellName(at(10, 10))).toBe('K11');
    expect(dirName(2)).toBe('north-west');
    expect(dirArrow(2)).toBe('↖');
    expect(dirArrow(0)).toBe('→');
  });
});

describe('BFS distance to the field (spec §2.2)', () => {
  it('open board: min(r, 10 - r, c, 10 - c)', () => {
    const d = distMap(newGame(board('clucky')));
    for (let r = 0; r < 11; r++) for (let c = 0; c < 11; c++) expect(d[at(c, r)]).toBe(Math.min(r, 10 - r, c, 10 - c));
  });
  it('walks around bales and marks blocked / enclosed cells -1', () => {
    // wall of bales around the centre except E
    const ring = neighbors(at(5, 5)).filter((c) => c !== at(6, 5));
    const d = distMap(newGame(board('clucky', ring)));
    expect(d[at(5, 5)]).toBe(5); // out via E (6,5): 1 + 4
    for (const b of ring) expect(d[b]).toBe(-1);
    const all = neighbors(at(5, 5));
    const d2 = distMap(newGame(board('clucky', all)));
    expect(d2[at(5, 5)]).toBe(-1);
  });
  it('blocked outer-ring cells are not sources', () => {
    const d = distMap(newGame(board('clucky', [at(0, 5)], { start: at(2, 2) })));
    expect(d[at(1, 5)]).toBe(2); // its only ring neighbour is blocked: out via B5 → A5
    expect(d[at(1, 4)]).toBe(1);
    expect(d[at(0, 5)]).toBe(-1);
  });
});
