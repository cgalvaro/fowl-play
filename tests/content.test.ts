import { describe, expect, it } from 'vitest';
import {
  RIBBONS, RULES, WEEK, callOptions, chickenForDate, coopNumber, decodeDuel, encodeDuel, handleRequest, newGame,
  placeFence, shareText, undo, weekdayIndex, todayLocal, type GameState, type Puzzle, type RunRecordLike, type SaveLike,
} from '../src/engine';
import { A1, B1, at, board } from './helpers';

describe('dates and seeds (spec §7.1)', () => {
  it('coop numbers and weekdays', () => {
    expect(coopNumber('2026-11-01')).toBe(1);
    expect(coopNumber('2026-11-28')).toBe(28);
    expect(coopNumber('2027-03-01')).toBe(121);
    expect(chickenForDate('2026-11-02')).toBe('clucky'); // a Monday
    expect(chickenForDate('2026-11-01')).toBe('earl'); // a Sunday
    expect(chickenForDate('2026-11-28')).toBe('nugget'); // a Saturday
    expect(weekdayIndex('2026-11-04')).toBe(2);
    expect(todayLocal()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('rules content (spec §4.3)', () => {
  it('every runaway has a rule, ≥5 decoys, 6–8 barks and a tell', () => {
    for (const c of WEEK) {
      const r = RULES[c];
      expect(r.id).toBe(c);
      expect(r.decoys.length).toBeGreaterThanOrEqual(5);
      expect(r.decoys).not.toContain(r.rule);
      expect(new Set(r.decoys).size).toBe(r.decoys.length);
      expect(r.barks.length).toBeGreaterThanOrEqual(6);
      expect(r.barks.length).toBeLessThanOrEqual(8);
      expect(r.tell.length).toBeGreaterThan(0);
    }
    expect(RULES.dottie.rule).toBe("When she can't decide, she curls left.");
    expect(RULES.earl.name).toBe('Big Earl');
  });
  it('callOptions: 4 options incl. the true rule, deterministic per puzzle key', () => {
    const a = callOptions('daily:2026-11-28', 'nugget');
    expect(a.length).toBe(4);
    expect(a).toContain(RULES.nugget.rule);
    expect(new Set(a).size).toBe(4);
    for (const o of a) expect([RULES.nugget.rule, ...RULES.nugget.decoys]).toContain(o);
    expect(callOptions('daily:2026-11-28', 'nugget')).toEqual(a);
    const positions = new Set<number>();
    for (let i = 1; i <= 20; i++) positions.add(callOptions(`daily:2026-12-${String(i).padStart(2, '0')}`, 'clucky').indexOf(RULES.clucky.rule));
    expect(positions.size).toBeGreaterThan(1);
  });
});

describe('share text (spec §4.5)', () => {
  const puzzle = (over: Partial<Puzzle> = {}): Puzzle => ({
    key: 'daily:2026-11-28', kind: 'daily', no: 28, date: '2026-11-28', difficulty: 'normal',
    board: board('dottie'), best: 6, par: 8, solution: [], engineVersion: 'x', ...over,
  });
  const fake = (fences: number, undos: number, status: GameState['status']): GameState => ({
    ...newGame(board('dottie')), fences: Array.from({ length: fences }, (_, i) => i), undosUsed: undos, status,
  });
  it('matches the spec example', () => {
    // The spec's example (6 fences, par 8) shows no ✨; with par = best + 2 that is best 6, where
    // the farmer's-record rule (fences <= best) would add ✨. The rule wins (next test); the
    // literal example text is reproduced with a farmer's best of 5.
    expect(shareText({ puzzle: puzzle({ best: 5 }), state: fake(5, 1, 'cooped'), calledRight: true })).toBe(
      'Fowl Play #28 · Dottie\n🥚 Golden · 6 fences (par 8) 🪶\n🟫🟫🟫🟫🟫🟨🐔🪺\ncgalvaro.github.io/Fowl_Play',
    );
  });
  it("farmer's record sparkle, brown/white/cracked, no feather", () => {
    expect(shareText({ puzzle: puzzle(), state: fake(6, 0, 'cooped'), calledRight: false })).toBe(
      'Fowl Play #28 · Dottie\n🥚 Golden ✨ · 6 fences (par 8)\n🟫🟫🟫🟫🟫🟫🐔🪺\ncgalvaro.github.io/Fowl_Play',
    );
    expect(shareText({ puzzle: puzzle(), state: fake(8, 0, 'cooped'), calledRight: false })).toContain('🥚 Brown · 8 fences (par 8)');
    expect(shareText({ puzzle: puzzle(), state: fake(7, 2, 'cooped'), calledRight: false })).toContain('🥚 White · 9 fences');
    const lost = shareText({ puzzle: puzzle(), state: fake(4, 3, 'escaped'), calledRight: true });
    expect(lost).toBe('Fowl Play #28 · Dottie\n🥚 Cracked · 7 fences (par 8) 🪶\n🟫🟫🟫🟫🟨🟨🟨🐔💨\ncgalvaro.github.io/Fowl_Play');
  });
  it('duel header', () => {
    const p = puzzle({ kind: 'duel', no: undefined, key: 'duel:x' });
    const t = shareText({ puzzle: p, state: fake(7, 0, 'cooped'), calledRight: false, duelName: 'Sam' });
    expect(t.split('\n').slice(0, 2)).toEqual(['Fowl Play · Trap by Sam', 'Trap broken!']);
    const t2 = shareText({ puzzle: p, state: fake(3, 0, 'escaped'), calledRight: false, duelName: 'Sam' });
    expect(t2.split('\n')[1]).toBe('Trap holds!');
  });
  it('works on a real finished state', () => {
    const pocket = [at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)];
    const b = board('clucky', pocket);
    const s1 = placeFence(newGame(b), A1).state;
    const h = undo([newGame(b), s1]);
    const s2 = placeFence(h[0], at(7, 5)).state;
    const s3 = placeFence(s2, B1);
    const p = puzzle({ board: b, best: 1, par: 3 });
    expect(s3.state.status).toBeDefined();
    const text = shareText({ puzzle: p, state: s3.state, calledRight: false });
    expect(text.split('\n')[2].startsWith('🟫🟫🟨')).toBe(true);
  });
});

describe('duel encoding (spec §7.4)', () => {
  it('roundtrips board, best and name', () => {
    const b = { bales: [0, 17, 40, 77, 120], corn: [38, 82, 70], start: 60, chicken: 'gerty' as const };
    const payload = encodeDuel(b, 7, 'Señora Pollo');
    expect(payload).toMatch(/^[A-Za-z0-9_-]+$/);
    const d = decodeDuel(payload)!;
    expect(d.board).toEqual(b);
    expect(d.best).toBe(7);
    expect(d.name).toBe('Señora Pollo');
  });
  it('truncates names to 16 UTF-8 bytes without splitting characters', () => {
    const d = decodeDuel(encodeDuel(board('earl', [3]), 9, 'ÑÑÑÑÑÑÑÑÑÑ'))!;
    expect(d.name).toBe('ÑÑÑÑÑÑÑÑ');
    expect(new TextEncoder().encode(d.name).length).toBeLessThanOrEqual(16);
  });
  it('rejects junk', () => {
    expect(decodeDuel('')).toBeNull();
    expect(decodeDuel('!!!')).toBeNull();
    expect(decodeDuel('AAAA')).toBeNull();
    const good = encodeDuel(board('pip', [1, 2]), 6, 'x');
    expect(decodeDuel(good.slice(0, -2))).toBeNull();
  });
});

describe('ribbons (design §7)', () => {
  const run = (o: Partial<RunRecordLike>): RunRecordLike => ({
    key: 'k', kind: 'daily', chicken: 'clucky', status: 'cooped', fences: 7, par: 8, best: 6, undos: 0,
    egg: 'golden', called: false, calledRight: false, practice: false, ...o,
  });
  const save = (runs: RunRecordLike[], o: Partial<SaveLike> = {}): SaveLike => ({
    runs: Object.fromEntries(runs.map((r, i) => [`${r.key}${i}`, r])), streak: 0, longestStreak: 0, ...o,
  });
  const has = (s: SaveLike) => RIBBONS.filter((r) => r.test(s)).map((r) => r.id);

  it('there are 14 with unique ids', () => {
    expect(RIBBONS.length).toBe(14);
    expect(new Set(RIBBONS.map((r) => r.id)).size).toBe(14);
  });
  it('empty save earns nothing', () => {
    expect(has(save([]))).toEqual([]);
  });
  it('first catch / golden / no take-backs / beat the farmer', () => {
    expect(has(save([run({ egg: 'brown', fences: 8, undos: 1 })]))).toEqual(['first-catch']);
    expect(has(save([run({ undos: 1 })]))).toEqual(['first-catch', 'golden-egg']);
    expect(has(save([run({})]))).toEqual(['first-catch', 'golden-egg', 'no-take-backs']);
    expect(has(save([run({ fences: 5 })]))).toContain('beat-the-farmer');
    expect(has(save([run({ status: 'escaped', egg: 'cracked', fences: 3 })]))).toEqual([]);
  });
  it('mind reader and profiler', () => {
    const five = Array.from({ length: 5 }, () => run({ status: 'escaped', egg: 'cracked', calledRight: true, called: true }));
    expect(has(save(five))).toEqual(['mind-reader']);
    const seven = WEEK.map((c) => run({ chicken: c, status: 'escaped', egg: 'cracked', calledRight: true }));
    expect(has(save(seven))).toEqual(['mind-reader', 'profiler']);
  });
  it('full henhouse, gold standard, storm chaser', () => {
    const all = WEEK.map((c) => run({ chicken: c, fences: 9, egg: 'white', undos: 1 }));
    expect(has(save(all))).toEqual(['first-catch', 'full-henhouse', 'storm-chaser']);
    const gold = WEEK.map((c) => run({ chicken: c, undos: 1 }));
    expect(has(save(gold))).toContain('gold-standard');
  });
  it('streak ribbons', () => {
    expect(has(save([], { streak: 7, longestStreak: 7 }))).toEqual(['week-in-the-carton']);
    expect(has(save([], { streak: 2, longestStreak: 31 }))).toEqual(['week-in-the-carton', 'month-of-eggs']);
  });
  it('corn trap, grounded, trap setter; school runs never count', () => {
    expect(has(save([run({ chicken: 'gerty', egg: 'white', undos: 1, fences: 9, coopedWhileMunching: true })]))).toContain('corn-trap');
    expect(has(save([run({ chicken: 'gerty', egg: 'white', undos: 1, fences: 9 })]))).not.toContain('corn-trap');
    expect(has(save([run({ chicken: 'nugget', egg: 'white', undos: 1, fences: 9, jumpUsed: false })]))).toContain('grounded');
    expect(has(save([run({ chicken: 'nugget', egg: 'white', undos: 1, fences: 9, jumpUsed: true })]))).not.toContain('grounded');
    expect(has(save([], { sharedTrap: true }))).toEqual(['trap-setter']);
    expect(has(save([run({ kind: 'school' })]))).toEqual([]);
  });
});

describe('worker protocol', () => {
  it('replies { id, ok, result | error }', () => {
    const r = handleRequest({ id: 7, op: 'solve', args: [board('clucky', [at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)])] });
    expect(r).toMatchObject({ id: 7, ok: true, result: { best: 1 } });
    const bad = handleRequest({ id: 8, op: 'nope' as never, args: [] });
    expect(bad).toMatchObject({ id: 8, ok: false });
    const err = handleRequest({ id: 9, op: 'daily', args: ['not-a-date'] });
    expect(err).toMatchObject({ id: 9, ok: false });
    const duel = handleRequest({ id: 10, op: 'duelSolve', args: [encodeDuel(board('clucky', [at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)]), 3, 'Al')] });
    expect(duel).toMatchObject({ id: 10, ok: true, result: { name: 'Al', claimedBest: 3, bestMatches: false, puzzle: { best: 1, par: 3 } } });
  });
});
