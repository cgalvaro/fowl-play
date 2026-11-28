import { describe, expect, it } from 'vitest';
import {
  addDays, chickenForDate, generateDaily, generatePractice, replay, schoolPuzzles, solve, WEEK, DAILY_BANDS,
  CENTER, type ChickenId,
} from '../src/engine';
import { solveDetail } from '../src/engine/solver';
import { drawBoard } from '../src/engine/generate';
import { mulberry32 } from '../src/engine/seed';
import { at, board } from './helpers';

function expectReplays(b: Parameters<typeof replay>[0], solution: number[], best: number) {
  const r = replay(b, solution);
  expect(r.state.status).toBe('cooped');
  expect(r.state.fences.length).toBe(best);
  expect(solution.length).toBe(best);
}

describe('solver (spec §7.3)', () => {
  it('one fence closes a pocket', () => {
    const pocket = [at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)];
    const r = solve(board('clucky', pocket));
    expect(r.best).toBe(1);
    expect(r.solution).toEqual([at(6, 5)]);
  });
  it('already enclosed: any legal fence coops', () => {
    const all = [at(6, 5), at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)];
    const r = solve(board('clucky', all));
    expect(r.best).toBe(1);
    expectReplays(board('clucky', all), r.solution, 1);
  });
  it('nugget needs bales or a double wall', () => {
    const pocket = [at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)];
    const r = solve(board('nugget', pocket));
    expect(r.best).toBeGreaterThanOrEqual(2);
    expectReplays(board('nugget', pocket), r.solution, r.best);
  });
  it('is deterministic and every solution replays, for all runaways', () => {
    const rng = mulberry32(12345);
    for (const c of WEEK) {
      const b = drawBoard(rng, c, 12);
      const a = solve(b);
      const again = solve(b);
      expect(again).toEqual(a);
      if (Number.isFinite(a.best)) expectReplays(b, a.solution, a.best);
    }
  }, 60_000);
  it('the cut pruning is exact: same best as without it when the search completes', () => {
    const rng = mulberry32(777);
    let compared = 0;
    for (let i = 0; i < 10; i++) {
      const c: ChickenId = (['clucky', 'dottie', 'henrietta', 'gerty', 'nugget', 'pip'] as const)[i % 6];
      const b = drawBoard(rng, c, 11);
      const withCut = solveDetail(b, { budget: 400_000, probe: 0 });
      const noCut = solveDetail(b, { budget: 400_000, probe: 0, cutMax: 0 });
      if (withCut.exhausted || noCut.exhausted) continue;
      compared++;
      expect(withCut.best).toBe(noCut.best);
    }
    expect(compared).toBeGreaterThan(3);
  }, 120_000);
});

describe('generation (spec §7.2)', () => {
  it('same date twice → identical puzzle', () => {
    const a = generateDaily('2026-11-28');
    const b = generateDaily('2026-11-28');
    expect(b).toEqual(a);
    expect(a.key).toBe('daily:2026-11-28');
    expect(a.no).toBe(28);
    expect(a.board.chicken).toBe('nugget');
    expect(a.par).toBe(a.best + 2);
  }, 60_000);

  it('28 consecutive dailies: valid boards, replayable farmer solutions, mostly in band', () => {
    let inBand = 0;
    const seen = new Set<ChickenId>();
    for (let i = 0; i < 28; i++) {
      const date = addDays('2026-11-01', i);
      const p = generateDaily(date);
      const c = chickenForDate(date);
      seen.add(c);
      expect(p.board.chicken).toBe(c);
      expect(p.board.start).toBe(CENTER);
      const near = new Set([CENTER, at(6, 5), at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)]);
      expect(p.board.bales.some((x) => near.has(x))).toBe(false);
      expect(new Set(p.board.bales).size).toBe(p.board.bales.length);
      expect(p.board.corn.length).toBe(c === 'gerty' ? 3 : 0);
      expect(p.best).toBeGreaterThan(4); // never trivially cooped
      expectReplays(p.board, p.solution, p.best);
      const [lo, hi] = DAILY_BANDS[c];
      if (p.best >= lo && p.best <= hi) inBand++;
    }
    expect(seen.size).toBe(7);
    expect(inBand).toBeGreaterThanOrEqual(24);
  }, 300_000);

  it('practice puzzles are deterministic and replay', () => {
    const a = generatePractice(3, 'easy', 'dottie');
    expect(generatePractice(3, 'easy', 'dottie')).toEqual(a);
    expect(a.key).toBe('practice:easy:3:dottie');
    expectReplays(a.board, a.solution, a.best);
  }, 60_000);
});

describe('coop school', () => {
  it('three size-7 lessons with replayable solutions', () => {
    const s = schoolPuzzles();
    expect(s.map((p) => p.key)).toEqual(['school:1', 'school:2', 'school:3']);
    expect(s.map((p) => p.best)).toEqual([1, 3, 2]);
    for (const p of s) {
      expect(p.board.size).toBe(7);
      expect(p.par).toBe(p.best + 2);
      expectReplays(p.board, p.solution, p.best);
    }
    expect(s[2].board.chicken).toBe('dottie');
    // lesson 3: she is torn on her very first hop of the farmer's line
    const r = replay(s[2].board, s[2].solution);
    expect(r.events[0].hops[0].tied.length).toBeGreaterThan(1);
  });
});
