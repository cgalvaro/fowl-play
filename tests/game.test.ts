import { describe, expect, it } from 'vitest';
import { canPlace, eggFor, fenceCount, newGame, placeFence, replay, undo, type GameState } from '../src/engine';
import { A1, B1, C1, at, board } from './helpers';

function play(start: GameState, fences: number[]): GameState[] {
  const h = [start];
  for (const f of fences) h.push(placeFence(h[h.length - 1], f).state);
  return h;
}

describe('undo (spec §2.5)', () => {
  it('restores every field of the previous turn and adds one undo', () => {
    // Gerty eats corn on turn 2: undo must bring back the corn, the skip flag, the counters…
    const corn = at(7, 5);
    const h = play(newGame(board('gerty', [], { corn: [corn, at(2, 8)] })), [A1, B1]);
    const before = h[1];
    const after = h[2];
    expect(after.corn).toEqual([at(2, 8)]);
    expect(after.skipNext).toBe(true);
    const u = undo(h);
    expect(u.length).toBe(2);
    expect(u[1]).toEqual({ ...before, undosUsed: 1 });
    expect(u[1].corn).toEqual([corn, at(2, 8)]);
    expect(u[1].skipNext).toBe(false);
    expect(u[1].chickenTurns).toBe(1);
    expect(u[1].prevDir).toBe(before.prevDir);
    expect(u[1].lastFence).toBe(A1);
    expect(u[1].trail).toEqual(before.trail);
  });
  it('reverts a fence that destroyed corn, a jump, and pip’s turn counter', () => {
    const g = play(newGame(board('gerty', [], { corn: [at(7, 5)] })), [at(7, 5)]);
    expect(g[1].corn).toEqual([]);
    expect(undo(g)[0].corn).toEqual([at(7, 5)]);

    const pocket = [at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)];
    const n = play(newGame(board('nugget', pocket)), [at(6, 5)]);
    expect(n[1].jumpUsed).toBe(true);
    const nu = undo(n)[0];
    expect(nu.jumpUsed).toBe(false);
    expect(nu.fences).toEqual([]);
    expect(nu.pos).toBe(at(5, 5));

    const p = play(newGame(board('pip')), [A1, B1, C1]);
    const pu = undo(p);
    expect(pu[2].chickenTurns).toBe(2);
    expect(pu[2].pos).toBe(at(7, 5));
  });
  it('counts undos cumulatively and in the fence count', () => {
    let h = play(newGame(board('clucky')), [A1, B1, C1]);
    h = undo(h);
    h = undo(h);
    expect(h.length).toBe(2);
    expect(h[1].undosUsed).toBe(2);
    h.push(placeFence(h[1], at(3, 0)).state);
    expect(h[2].undosUsed).toBe(2);
    expect(fenceCount(h[2])).toBe(4);
    h = undo(h);
    expect(h[1].undosUsed).toBe(3);
    expect(undo([h[0]])).toEqual([h[0]]);
  });
  it('works after an escape (the lasso)', () => {
    const h = play(newGame(board('pip', [], { start: at(1, 5) })), [A1]);
    expect(h[1].status).toBe('escaped');
    const u = undo(h);
    expect(u[0].status).toBe('playing');
    expect(u[0].undosUsed).toBe(1);
    expect(canPlace(u[0], at(0, 5))).toBe(true);
    const r = placeFence(u[0], at(0, 5));
    expect(r.state.status).toBe('playing');
  });
});

describe('replay and scoring', () => {
  it('replay stops at the end of the game', () => {
    const { state, events } = replay(board('pip', [], { start: at(1, 5) }), [A1, B1, C1]);
    expect(events.length).toBe(1);
    expect(state.status).toBe('escaped');
    expect(state.fences).toEqual([A1]);
  });
  it('eggFor (spec §4.2)', () => {
    expect(eggFor('cooped', 5, 8)).toBe('golden');
    expect(eggFor('cooped', 8, 8)).toBe('brown');
    expect(eggFor('cooped', 9, 8)).toBe('white');
    expect(eggFor('escaped', 3, 8)).toBe('cracked');
    expect(eggFor('playing', 3, 8)).toBe('cracked');
  });
});
