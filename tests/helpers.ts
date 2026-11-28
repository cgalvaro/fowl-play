import type { BoardDef, ChickenId } from '../src/engine';

/** Cell index from column/row on an 11×11 board (or `size`). */
export const at = (c: number, r: number, size = 11) => r * size + c;

export const CENTER = at(5, 5);
export const A1 = at(0, 0);
export const B1 = at(1, 0);
export const C1 = at(2, 0);
export const A2 = at(0, 1);

export function board(chicken: ChickenId, bales: number[] = [], extra: Partial<BoardDef> = {}): BoardDef {
  return { bales, corn: [], start: CENTER, chicken, ...extra };
}
