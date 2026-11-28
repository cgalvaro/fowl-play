/** Hash routes (spec §9). */
import { signal } from '@preact/signals';
import { WEEK, isValidDate, type ChickenId, type Difficulty } from '../engine';

export type Route =
  | { name: 'today' }
  | { name: 'play'; mode: 'daily' }
  | { name: 'play'; mode: 'practice'; n: number; difficulty: Difficulty; chicken: ChickenId }
  | { name: 'play'; mode: 'archive'; date: string }
  | { name: 'duel'; payload: string }
  | { name: 'build' }
  | { name: 'henhouse' }
  | { name: 'carton' }
  | { name: 'stats' }
  | { name: 'settings' }
  | { name: 'school' }
  | { name: 'practice' };

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const q = new URLSearchParams(query);
  switch (parts[0]) {
    case undefined: return { name: 'today' };
    case 'play':
      if (parts[1] === 'daily') return { name: 'play', mode: 'daily' };
      if (parts[1] === 'practice') {
        const n = Number(parts[2]);
        const d = q.get('d');
        const c = q.get('c') as ChickenId | null;
        return {
          name: 'play', mode: 'practice',
          n: Number.isInteger(n) && n >= 0 ? n : 1,
          difficulty: d === 'easy' || d === 'hard' ? d : 'normal',
          chicken: c && WEEK.includes(c) ? c : 'clucky',
        };
      }
      if (parts[1] === 'archive' && parts[2] && isValidDate(parts[2])) return { name: 'play', mode: 'archive', date: parts[2] };
      return { name: 'today' };
    case 'duel': return parts[1] ? { name: 'duel', payload: parts[1] } : { name: 'build' };
    case 'build': return { name: 'build' };
    case 'henhouse': return { name: 'henhouse' };
    case 'carton': return { name: 'carton' };
    case 'stats': return { name: 'stats' };
    case 'settings': return { name: 'settings' };
    case 'school': return { name: 'school' };
    case 'practice': return { name: 'practice' };
    default: return { name: 'today' };
  }
}

export function hrefFor(r: Route): string {
  switch (r.name) {
    case 'today': return '#/';
    case 'play':
      if (r.mode === 'daily') return '#/play/daily';
      if (r.mode === 'archive') return `#/play/archive/${r.date}`;
      return `#/play/practice/${r.n}?d=${r.difficulty}&c=${r.chicken}`;
    case 'duel': return `#/duel/${r.payload}`;
    default: return `#/${r.name}`;
  }
}

/** Stable identity for a route (screen transitions only fire when this changes). */
export function routeId(r: Route): string {
  return hrefFor(r);
}

export const route = signal<Route>(parseHash(location.hash));

export function go(r: Route | string) {
  const h = typeof r === 'string' ? r : hrefFor(r);
  if (location.hash === h || (h === '#/' && (location.hash === '' || location.hash === '#'))) {
    route.value = parseHash(h);
    return;
  }
  location.hash = h;
}

window.addEventListener('hashchange', () => {
  route.value = parseHash(location.hash);
});

export function randomPracticeN(): number {
  return 1 + Math.floor(Math.random() * 99999);
}
