/** Ribbons (design §7): pure predicates over the saved data. School runs never count. */
import { WEEK, type ChickenId, type RunRecordLike, type SaveLike } from './types';

export interface Ribbon {
  id: string;
  name: string;
  desc: string;
  test(save: SaveLike): boolean;
}

function runs(save: SaveLike): RunRecordLike[] {
  return Object.values(save.runs ?? {}).filter((r) => r && r.kind !== 'school');
}

function coopedSet(save: SaveLike, pred: (r: RunRecordLike) => boolean = () => true): Set<ChickenId> {
  return new Set(runs(save).filter((r) => r.status === 'cooped' && pred(r)).map((r) => r.chicken));
}

const allSeven = (s: Set<ChickenId>) => WEEK.every((c) => s.has(c));
const bestStreak = (save: SaveLike) => Math.max(save.streak ?? 0, save.longestStreak ?? 0);

export const RIBBONS: Ribbon[] = [
  { id: 'first-catch', name: 'First catch', desc: 'Coop your first runaway.', test: (s) => runs(s).some((r) => r.status === 'cooped') },
  { id: 'golden-egg', name: 'Golden egg', desc: 'Coop a runaway under par.', test: (s) => runs(s).some((r) => r.status === 'cooped' && r.egg === 'golden') },
  {
    id: 'beat-the-farmer', name: 'Beat the farmer', desc: 'Use fewer fences than the farmer.',
    test: (s) => runs(s).some((r) => r.status === 'cooped' && r.fences < r.best),
  },
  { id: 'mind-reader', name: 'Mind reader', desc: 'Call the rule correctly 5 times.', test: (s) => runs(s).filter((r) => r.calledRight).length >= 5 },
  {
    id: 'profiler', name: 'Profiler', desc: 'Call all 7 rules correctly.',
    test: (s) => allSeven(new Set(runs(s).filter((r) => r.calledRight).map((r) => r.chicken))),
  },
  { id: 'full-henhouse', name: 'Full henhouse', desc: 'Coop all 7 runaways.', test: (s) => allSeven(coopedSet(s)) },
  {
    id: 'gold-standard', name: 'Gold standard', desc: 'Coop all 7 runaways under par.',
    test: (s) => allSeven(coopedSet(s, (r) => r.fences < r.par)),
  },
  { id: 'week-in-the-carton', name: 'Week in the carton', desc: 'Coop 7 dailies in a row.', test: (s) => bestStreak(s) >= 7 },
  { id: 'month-of-eggs', name: 'Month of eggs', desc: 'Reach a 30-day streak.', test: (s) => bestStreak(s) >= 30 },
  {
    id: 'no-take-backs', name: 'No take-backs', desc: 'Earn a golden egg without an undo.',
    test: (s) => runs(s).some((r) => r.status === 'cooped' && r.egg === 'golden' && r.undos === 0),
  },
  { id: 'storm-chaser', name: 'Storm chaser', desc: 'Coop Big Earl.', test: (s) => coopedSet(s).has('earl') },
  {
    id: 'corn-trap', name: 'Corn trap', desc: 'Coop Gerty while she is munching.',
    test: (s) => runs(s).some((r) => r.chicken === 'gerty' && r.status === 'cooped' && r.coopedWhileMunching === true),
  },
  {
    id: 'grounded', name: 'Grounded', desc: 'Coop Nugget before she uses her jump.',
    test: (s) => runs(s).some((r) => r.chicken === 'nugget' && r.status === 'cooped' && r.jumpUsed === false),
  },
  { id: 'trap-setter', name: 'Trap setter', desc: 'Share a trap with a friend.', test: (s) => s.sharedTrap === true },
];
