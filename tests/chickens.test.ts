/**
 * Each runaway's rule (spec §3) on hand-built boards. On an open board dist(c, r) =
 * min(r, 10 - r, c, 10 - c), so from the centre F6 all six neighbours tie at 4.
 * Corner fences (A1, B1, C1, K11) are far away and never change those distances.
 */
import { describe, expect, it } from 'vitest';
import { distToField, newGame, nextTurnIsDouble, placeFence, replay, type BoardDef, type GameState } from '../src/engine';
import { A1, B1, C1, CENTER, at, board } from './helpers';

const K11 = at(10, 10);
const ALL6 = [at(6, 5), at(6, 4), at(5, 4), at(4, 5), at(5, 6), at(6, 6)]; // E NE NW W SW SE of F6

function turn(b: BoardDef, fences: number[]) {
  return replay(b, fences);
}

describe('Clucky: ties → farthest from the last fence, then lowest dir', () => {
  it('fence at A1: E and SE are both 9 away → E (lowest dir)', () => {
    const { events } = turn(board('clucky'), [A1]);
    const h = events[0].hops[0];
    expect(h.to).toBe(at(6, 5));
    expect(h.dir).toBe(0);
    expect(h.tied).toEqual(ALL6);
  });
  it('fence at K11: NW and W are both 8 away → NW', () => {
    const { events } = turn(board('clucky'), [K11]);
    expect(events[0].hops[0].to).toBe(at(5, 4));
    expect(events[0].hops[0].tied).toEqual(ALL6);
  });
  it('fence at F1: SW and SE are both 6 away → SW', () => {
    const { events } = turn(board('clucky'), [at(5, 0)]);
    expect(events[0].hops[0].to).toBe(at(5, 6));
  });
  it('no tie → tied is []', () => {
    // bales leave only E and W; a fence on W leaves E alone
    const b = board('clucky', [at(6, 4), at(5, 4), at(5, 6), at(6, 6)]);
    const { events } = turn(b, [at(4, 5)]);
    expect(events[0].hops[0].to).toBe(at(6, 5));
    expect(events[0].hops[0].tied).toEqual([]);
  });
});

describe('Dottie: ties → counter-clockwise from one step left of her heading', () => {
  it('first hop (prevDir null → 0) curls to NE, then from NE curls to NW', () => {
    const { events, state } = turn(board('dottie'), [A1, K11]);
    expect(events[0].hops[0].to).toBe(at(6, 4)); // NE
    expect(events[0].hops[0].tied).toEqual(ALL6);
    // from (6,4): E (7,4), NE (6,3), NW (5,3) all have dist 3; order from p=1 is NW first
    const h2 = events[1].hops[0];
    expect(h2.tied).toEqual([at(7, 4), at(6, 3), at(5, 3)]);
    expect(h2.to).toBe(at(5, 3));
    expect(h2.dir).toBe(2);
    expect(state.prevDir).toBe(2);
  });
  it('NE and NW baled: E, W, SW, SE tie → W (order 1, 2, 3, …)', () => {
    const { events } = turn(board('dottie', [at(6, 4), at(5, 4)]), [A1]);
    expect(events[0].hops[0].to).toBe(at(4, 5));
    expect(events[0].hops[0].tied).toEqual([at(6, 5), at(4, 5), at(5, 6), at(6, 6)]);
  });
});

describe('Pip: lowest dir, double hop every third turn', () => {
  it('runs east and hops twice on her third turn', () => {
    const b = board('pip');
    let s = newGame(b);
    expect(nextTurnIsDouble(s)).toBe(false);
    let r = placeFence(s, A1);
    expect(r.event.hops.map((h) => h.to)).toEqual([at(6, 5)]);
    expect(r.event.hops[0].tied).toEqual(ALL6);
    s = r.state;
    expect(nextTurnIsDouble(s)).toBe(false);
    r = placeFence(s, B1);
    expect(r.event.hops.map((h) => h.to)).toEqual([at(7, 5)]);
    s = r.state;
    expect(nextTurnIsDouble(s)).toBe(true);
    r = placeFence(s, C1);
    expect(r.event.double).toBe(true);
    expect(r.event.hops.map((h) => h.to)).toEqual([at(8, 5), at(9, 5)]);
    expect(r.event.hops[1].from).toBe(at(8, 5));
    expect(r.state.chickenTurns).toBe(3);
    expect(r.state.trail).toEqual([CENTER, at(6, 5), at(7, 5), at(8, 5)]);
    expect(nextTurnIsDouble(r.state)).toBe(false);
  });
  it('no second hop after the first one escapes', () => {
    const { events, state } = turn(board('pip', [], { start: at(7, 5) }), [A1, B1, C1]);
    expect(events[2].double).toBe(true);
    expect(events[2].hops.length).toBe(1);
    expect(events[2].hops[0].escaped).toBe(true);
    expect(state.status).toBe('escaped');
  });
  it('E and NE baled → NW is the lowest tied dir', () => {
    const { events } = turn(board('pip', [at(6, 5), at(6, 4)]), [A1]);
    expect(events[0].hops[0].to).toBe(at(5, 4));
    expect(events[0].hops[0].tied).toEqual([at(5, 4), at(4, 5), at(5, 6), at(6, 6)]);
  });
});

describe('Henrietta: ties → lowest pixel x (west), then north, then dir', () => {
  it('open board → W (x 4.5)', () => {
    const { events } = turn(board('henrietta'), [A1]);
    expect(events[0].hops[0].to).toBe(at(4, 5));
  });
  it('W baled: NW and SW share x = 5 → NW (north)', () => {
    const { events } = turn(board('henrietta', [at(4, 5)]), [A1]);
    expect(events[0].hops[0].to).toBe(at(5, 4));
    expect(events[0].hops[0].tied).toEqual([at(6, 5), at(6, 4), at(5, 4), at(5, 6), at(6, 6)]);
  });
});

describe('Gerty: corn lure and eat-skip', () => {
  it('walks to corn two hops away, eats, skips a turn, then runs', () => {
    const corn = at(7, 5);
    const b = board('gerty', [], { corn: [corn] });
    let s = newGame(b);
    let r = placeFence(s, A1);
    expect(r.event.hops[0].to).toBe(at(6, 5));
    expect(r.event.hops[0].lured).toBe(true);
    expect(r.event.hops[0].tied).toEqual([]);
    s = r.state;
    r = placeFence(s, B1);
    expect(r.event.hops[0].to).toBe(corn);
    expect(r.event.hops[0].lured).toBe(true);
    expect(r.event.ateCorn).toBe(corn);
    expect(r.state.corn).toEqual([]);
    expect(r.state.skipNext).toBe(true);
    s = r.state;
    r = placeFence(s, C1);
    expect(r.event.skipped).toBe(true);
    expect(r.event.hops).toEqual([]);
    expect(r.state.pos).toBe(corn);
    expect(r.state.skipNext).toBe(false);
    expect(r.state.chickenTurns).toBe(3);
    s = r.state;
    r = placeFence(s, at(3, 0));
    expect(r.event.skipped).toBe(false);
    expect(r.event.hops.length).toBe(1);
  });
  it('two lure paths → lowest dist, then lowest dir (hesitation)', () => {
    // corn at (5,3): reachable via NE (6,4) and NW (5,4), both dist 4
    const b = board('gerty', [], { corn: [at(5, 3)] });
    const { events } = turn(b, [A1]);
    const h = events[0].hops[0];
    expect(h.lured).toBe(true);
    expect(h.to).toBe(at(6, 4));
    expect(h.tied).toEqual([at(6, 4), at(5, 4)]);
  });
  it('corn three hops away: no lure; ties go to the hop nearest the corn', () => {
    const b = board('gerty', [], { corn: [at(8, 5)] });
    const { events } = turn(b, [A1]);
    expect(events[0].hops[0].lured).toBeUndefined();
    expect(events[0].hops[0].to).toBe(at(6, 5));
    expect(events[0].hops[0].tied).toEqual(ALL6);
  });
  it('a fence on corn destroys it', () => {
    const b = board('gerty', [], { corn: [at(7, 5), at(2, 2)] });
    const r = placeFence(newGame(b), at(7, 5));
    expect(r.event.destroyedCorn).toBe(at(7, 5));
    expect(r.state.corn).toEqual([at(2, 2)]);
  });
});

describe('Nugget: one jump, two-layer distance', () => {
  const pocket = ALL6.filter((c) => c !== at(6, 5)); // bales everywhere but E
  it('a fence wall is not enough while her jump is unused', () => {
    const r = placeFence(newGame(board('nugget', pocket)), at(6, 5));
    expect(r.state.status).toBe('playing');
    const h = r.event.hops[0];
    expect(h.kind).toBe('jump');
    expect(h.over).toBe(at(6, 5));
    expect(h.to).toBe(at(7, 5));
    expect(r.state.jumpUsed).toBe(true);
  });
  it('a bale behind the fence coops her (no landing cell)', () => {
    const r = placeFence(newGame(board('nugget', [...pocket, at(7, 5)])), at(6, 5));
    expect(r.state.status).toBe('cooped');
    expect(r.event.hops).toEqual([]);
    expect(r.event.distAfter).toBe(Infinity);
  });
  it('after the jump, a fence wall is enough', () => {
    const walls = [at(8, 4), at(7, 4), at(7, 6), at(8, 6)];
    const { state, events } = replay(board('nugget', [...pocket, ...walls]), [at(6, 5), at(8, 5)]);
    expect(events[0].hops[0].kind).toBe('jump');
    expect(state.status).toBe('cooped');
    expect(state.fences).toEqual([at(6, 5), at(8, 5)]);
  });
  it('jumps when it is strictly shorter', () => {
    const { events } = turn(board('nugget'), [at(6, 5)]);
    expect(events[0].hops[0].kind).toBe('jump');
    expect(events[0].hops[0].to).toBe(at(7, 5));
    expect(events[0].hops[0].tied).toEqual([]);
  });
  it('ties prefer a walk over a jump', () => {
    // at B6 (1,5): walk W to A6 and jump NW over B5 to A4 both reach the field
    const b = board('nugget', [], { start: at(1, 5) });
    const { events, state } = turn(b, [at(1, 4)]);
    const h = events[0].hops[0];
    expect(h.kind).toBe('walk');
    expect(h.to).toBe(at(0, 5));
    expect(h.tied).toEqual([at(0, 3), at(0, 5)]);
    expect(state.status).toBe('escaped');
    expect(state.jumpUsed).toBe(false);
  });
  it('distToField uses the two-layer graph', () => {
    const s = newGame(board('nugget', pocket));
    const r = placeFence(s, at(6, 5));
    expect(distToField(r.state)).toBe(3); // from (7,5): 3 hops east
  });
});

describe('Big Earl: two-ply', () => {
  // A one-wide corridor runs east from F6 to the field; one fence in it sends him back.
  const corridor = [at(7, 4), at(6, 4), at(6, 6), at(7, 6), at(8, 4), at(8, 6), at(9, 4), at(9, 6)];
  it('avoids the corridor and reports only ties that survive the dist step', () => {
    const { events } = turn(board('earl', corridor), [A1]);
    const h = events[0].hops[0];
    // all four hops have dist 4. E (6,5): one fence in the corridor sends him back → worst 6.
    // W (4,5) sits on an odd row: its only shortest path runs straight along row 6, so one
    // fence there costs a hop → worst 5. NW and SW have many paths → worst 4: a real tie.
    expect(h.to).toBe(at(5, 4));
    expect(h.tied).toEqual([at(5, 4), at(5, 6)]);
  });
  it('prefers a farther but safer hop over a shorter trap', () => {
    const b = board('earl', [at(7, 4), at(7, 6), at(8, 4), at(8, 6), at(9, 4), at(9, 6)], { start: at(6, 5) });
    const { events } = turn(b, [A1]);
    // E (7,5) dist 3, worst 6; NW (6,4) and SW (6,6) dist 4, worst 4
    expect(events[0].hops[0].to).toBe(at(6, 4));
    expect(events[0].hops[0].tied).toEqual([at(6, 4), at(6, 6)]);
  });
  it('a dist chicken on the same board would take the corridor', () => {
    const b = board('pip', [at(7, 4), at(7, 6), at(8, 4), at(8, 6), at(9, 4), at(9, 6)], { start: at(6, 5) });
    expect(turn(b, [A1]).events[0].hops[0].to).toBe(at(7, 5));
  });
});

describe('turn sequence (spec §2.3)', () => {
  it('escape the moment she lands on the outer ring', () => {
    const b = board('pip', [], { start: at(1, 5) });
    const r = placeFence(newGame(b), A1);
    expect(r.event.hops[0].to).toBe(at(0, 5));
    expect(r.event.hops[0].escaped).toBe(true);
    expect(r.event.status).toBe('escaped');
    expect(r.event.distAfter).toBe(0);
    expect(() => placeFence(r.state, B1)).toThrow();
  });
  it('cooped when the fence closes her in; she does not move', () => {
    const pocket = ALL6.filter((c) => c !== at(6, 5));
    const r = placeFence(newGame(board('clucky', pocket)), at(6, 5));
    expect(r.state.status).toBe('cooped');
    expect(r.state.pos).toBe(CENTER);
    expect(r.state.chickenTurns).toBe(0);
    expect(r.event.hops).toEqual([]);
  });
  it('illegal fences throw', () => {
    const s = newGame(board('clucky', [at(2, 2)]));
    expect(() => placeFence(s, CENTER)).toThrow();
    expect(() => placeFence(s, at(2, 2))).toThrow();
    expect(() => placeFence(s, 121)).toThrow();
    const s2 = placeFence(s, A1).state;
    expect(() => placeFence(s2, A1)).toThrow();
  });
  it('state is immutable', () => {
    const s: GameState = newGame(board('clucky'));
    const snap = JSON.stringify(s);
    placeFence(s, A1);
    expect(JSON.stringify(s)).toBe(snap);
  });
});
