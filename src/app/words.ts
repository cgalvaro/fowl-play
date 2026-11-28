/** Player-facing words built from the game: Field Notes, narration, the hint line. Never the rule itself. */
import {
  RULES, cellName, dirName, dirArrow, hexDistance, nextTurnIsDouble,
  type Dir, type GameState, type TurnEvent,
} from '../engine';
import type { NoteRec } from './save';

const SHORT = ['E', 'NE', 'NW', 'W', 'SW', 'SE'];
export const dirShort = (d: number) => SHORT[d] ?? '?';

const nameOf = (s: GameState) => RULES[s.board.chicken].name;
const she = (s: GameState) => (s.board.chicken === 'earl' ? 'he' : 'she');
const She = (s: GameState) => (s.board.chicken === 'earl' ? 'He' : 'She');
const her = (s: GameState) => (s.board.chicken === 'earl' ? 'his' : 'her');

/** Field Notes lines for one turn (design §1.2). `prev` is the state before the turn. */
export function notesFor(ev: TurnEvent, prev: GameState, next: GameState): NoteRec[] {
  const size = next.board.size ?? 11;
  const out: NoteRec[] = [];
  const startHop = prev.trail.length;
  if (ev.destroyedCorn !== null) out.push({ t: `Fence on ${cellName(ev.fence, size)} · squashed the corn`, k: 'info' });
  if (ev.skipped) out.push({ t: `Munch munch · ${she(next)} stayed put`, k: 'info' });
  if (ev.status === 'cooped' && ev.hops.length === 0) {
    out.push({ t: `Fence on ${cellName(ev.fence, size)} · nowhere to go!`, k: 'win' });
    return out;
  }
  ev.hops.forEach((h, i) => {
    const n = startHop + i + 1;
    const torn = h.tied.length > 1 ? `torn between ${h.tied.length} · ` : '';
    const verb = h.kind === 'jump' ? 'flapped over a fence' : i === 1 ? 'and again! went' : 'went';
    out.push({ t: `Hop ${n} · ${torn}${verb} ${dirShort(h.dir)} ${dirArrow(h.dir as Dir)}`, k: h.tied.length > 1 ? 'torn' : 'hop' });
  });
  if (ev.ateCorn !== null) out.push({ t: `Gobbled the corn. ${She(next)} needs a sit.`, k: 'info' });
  if (ev.status === 'escaped') out.push({ t: `${She(next)} flew the coop!`, k: 'lose' });
  return out;
}

/** aria-live narration (design §8): one sentence per turn. */
export function narrationFor(ev: TurnEvent, next: GameState): string {
  const size = next.board.size ?? 11;
  const name = nameOf(next);
  const parts: string[] = [`Fence on ${cellName(ev.fence, size)}.`];
  if (ev.skipped) parts.push(`${name} is munching corn and stays put.`);
  ev.hops.forEach((h, i) => {
    const lead = i === 0 ? name : `Then ${she(next)}`;
    const torn = h.tied.length > 1 ? ` hesitated between ${h.tied.length} cells and` : '';
    const verb = h.kind === 'jump' ? `flapped over a fence ${dirName(h.dir as Dir)}` : `hopped ${dirName(h.dir as Dir)}`;
    parts.push(`${lead}${torn} ${verb} to ${cellName(h.to, size)}.`);
  });
  if (ev.status === 'cooped') parts.push(`${name} is cooped! ${She(next)} can't reach the field.`);
  else if (ev.status === 'escaped') parts.push(`${name} flew the coop!`);
  else if (Number.isFinite(ev.distAfter)) parts.push(`${She(next)} is ${ev.distAfter} ${ev.distAfter === 1 ? 'hop' : 'hops'} from the field.`);
  return parts.join(' ');
}

/** The neutral hint line (spec §9): an observation from the hop history, never the rule. */
export function hintFor(state: GameState, events: TurnEvent[], dist: number): string {
  const id = state.board.chicken;
  const size = state.board.size ?? 11;
  if (state.status === 'cooped') return `Cooped. ${She(state)}'s not going anywhere.`;
  if (state.status === 'escaped') return `${She(state)}'s out! Lasso ${id === 'earl' ? 'him' : 'her'} back with an undo.`;
  if (events.length === 0) return `${She(state)}'s sizing you up. Drop your first fence anywhere.`;
  const sawDouble = events.some((e) => e.double);
  if (id === 'pip' && sawDouble && nextTurnIsDouble(state)) return "That's her third turn coming. Keep a buffer.";
  if (Number.isFinite(dist) && dist <= 1) return 'One hop from the flowers. Block it now!';
  const torn = events.flatMap((e) => e.hops.filter((h) => h.tied.length > 1));
  if (Number.isFinite(dist) && dist === 2) return `${She(state)}'s two hops from the field. Close the nearest gap.`;
  if (id === 'gerty' && state.corn.some((c) => hexDistance(c, state.pos, size) <= 2) && !state.skipNext) return 'She keeps staring at that corn.';
  if (state.skipNext) return "She's busy chewing. Free fence!";
  if (id === 'nugget' && !state.jumpUsed && state.fences.some((f) => hexDistance(f, state.pos, size) === 1)) return "She's eyeing your fences. Hmm.";
  if (torn.length >= 2) {
    const n = torn.length === 2 ? 'twice' : `${torn.length} times`;
    return `${She(state)} hesitated ${n}. Your field notes hold the pattern.`;
  }
  if (torn.length === 1) return `${She(state)} hesitated once. Remember which way ${she(state)} went.`;
  if (id === 'earl') return "He doesn't blink. Watch his hops.";
  if (Number.isFinite(dist)) return `${She(state)}'s ${dist} hops from the field. Read ${her(state)} habits.`;
  return 'Keep going!';
}

export function lastHopDir(events: TurnEvent[]): number | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const h = events[i].hops;
    if (h.length) return h[h.length - 1].dir;
  }
  return null;
}

const LONG = ['east', 'north-east', 'north-west', 'west', 'south-west', 'south-east'];
export const dirLong = (d: number | null | undefined) => (d === null || d === undefined ? 'somewhere' : LONG[d] ?? 'somewhere');
