/** Share text (spec §4.5). Never reveals the board. */
import type { GameState, Puzzle } from './types';
import { RULES } from './rules';
import { eggFor, fenceCount } from './game';

const EGG_WORD = { golden: 'Golden', brown: 'Brown', white: 'White', cracked: 'Cracked' } as const;

export const SHARE_URL = 'cgalvaro.github.io/fowl-play';

export function shareText(o: { puzzle: Puzzle; state: GameState; calledRight: boolean; duelName?: string }): string {
  const { puzzle, state, calledRight, duelName } = o;
  const name = RULES[puzzle.board.chicken].name;
  const fences = fenceCount(state);
  const egg = eggFor(state.status, fences, puzzle.par);
  const cooped = state.status === 'cooped';
  const lines: string[] = [];
  if (puzzle.kind === 'duel' || duelName !== undefined) {
    lines.push(`Fowl Play · Trap by ${duelName ?? 'a friend'}`);
    // The trap is broken when the player coops her within the trap-setter's par.
    lines.push(cooped && fences <= puzzle.par ? 'Trap broken!' : 'Trap holds!');
  } else if (puzzle.no !== undefined && (puzzle.kind === 'daily' || puzzle.kind === 'archive')) {
    lines.push(`Fowl Play #${puzzle.no} · ${name}`);
  } else if (puzzle.kind === 'school') {
    lines.push(`Fowl Play · Coop school · ${name}`);
  } else {
    lines.push(`Fowl Play · Practice · ${name}`);
  }
  const record = egg === 'golden' && fences <= puzzle.best;
  let eggLine = `🥚 ${EGG_WORD[egg]}${record ? ' ✨' : ''} · ${fences} ${fences === 1 ? 'fence' : 'fences'} (par ${puzzle.par})`;
  if (calledRight) eggLine += ' 🪶';
  lines.push(eggLine);
  lines.push('🟫'.repeat(state.fences.length) + '🟨'.repeat(state.undosUsed) + (cooped ? '🐔🪺' : '🐔💨'));
  lines.push(SHARE_URL);
  return lines.join('\n');
}
