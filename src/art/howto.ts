/**
 * "How to play" content: 4 illustrated steps built from the art kit.
 * Returns plain data + SVG strings so any UI (modal, onboarding, help page) can use it.
 */
import type { ChickenId } from '../engine/types';
import { P } from './palette';
import { chickenSVG, NEST_BACK, NEST_FRONT, henMarkup, statePose } from './chicken';
import { fenceSVG, flowerSVG, puffSVG, eggShape, sparkleSVG, malletSVG } from './props';

export interface HowToStep {
  n: number;
  title: string;
  text: string;
  /** full <svg> illustration, viewBox 160×112 */
  svg: string;
}

export const QUICK_INSTRUCTIONS = 'Click grass to drop a fence. She hops after every fence. Trap her before she reaches the flowers!';

const r = 19, SQ = 0.88, W = Math.sqrt(3) * r;
const pos = (q: number, row: number) => ({ x: q * W + (row & 1 ? W / 2 : 0), y: row * 1.5 * r * SQ });

function hex(x: number, y: number, fill: string, edge = false): string {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a) * SQ).toFixed(1)}`;
  }).join(' ');
  const v = (i: number) => { const a = (Math.PI / 180) * (60 * i - 90); return [x + r * Math.cos(a), y + r * Math.sin(a) * SQ]; };
  const [x2, y2] = v(1), [x3, y3] = v(2), [x4, y4] = v(3);
  const cliff = `<polygon points="${v(4)[0].toFixed(1)},${v(4)[1].toFixed(1)} ${x4.toFixed(1)},${y4.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)} ${x3.toFixed(1)},${(y3 + 9).toFixed(1)} ${x4.toFixed(1)},${(y4 + 9).toFixed(1)} ${v(4)[0].toFixed(1)},${(v(4)[1] + 9).toFixed(1)}" fill="${P.soil}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/>`;
  void x2; void y2;
  return `${cliff}<polygon points="${pts}" fill="${fill}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/>${edge ? `<g transform="translate(${(x + 5).toFixed(1)} ${(y + 1).toFixed(1)}) scale(.8)">${flowerSVG(P.pink)}</g>` : ''}`;
}

/** Draw a set of hexes back-to-front. cells: [q, row, kind] */
function cluster(cells: [number, number, 'g' | 'f'][], ox: number, oy: number): string {
  return cells.slice().sort((a, b) => a[1] - b[1]).map(([q, row, k]) => {
    const p = pos(q, row);
    return hex(ox + p.x, oy + p.y, k === 'f' ? P.field : P.meadow, k === 'f');
  }).join('');
}

const at = (q: number, row: number, ox: number, oy: number) => { const p = pos(q, row); return { x: ox + p.x, y: oy + p.y }; };
const svg = (inner: string) => `<svg viewBox="-80 -62 160 112" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`;
const g = (x: number, y: number, s: number, inner: string) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})">${inner}</g>`;

export function howToPlaySteps(chicken: ChickenId = 'dottie'): HowToStep[] {
  // 1 · drop a fence
  const c1 = cluster([[0, 0, 'g'], [1, 0, 'g'], [-1, 1, 'g'], [0, 1, 'g'], [1, 1, 'g']], -18, -6);
  const f1 = at(0, 1, -18, -6);
  const s1 = svg(`${c1}
<ellipse cx="${f1.x}" cy="${f1.y + 6}" rx="16" ry="4.4" fill="${P.ink}" opacity=".2"/>
${g(f1.x, f1.y - 22, 1, fenceSVG())}
<path d="M${f1.x - 22} ${f1.y - 52} v12 M${f1.x + 22} ${f1.y - 50} v10 M${f1.x} ${f1.y - 58} v10" stroke="${P.ink}" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>
<g fill="#FFF4DC" stroke="${P.ink}" stroke-width="1.2"><circle cx="${f1.x - 22}" cy="${f1.y + 6}" r="4"/><circle cx="${f1.x + 22}" cy="${f1.y + 5}" r="3.4"/><circle cx="${f1.x - 15}" cy="${f1.y + 10}" r="2.6"/></g>
${g(f1.x + 30, f1.y - 52, 1.1, malletSVG(32).replace(/<svg[^>]*>/, '').replace('</svg>', ''))}`);

  // 2 · she hops toward the field
  const c2 = cluster([[-2, 0, 'g'], [-1, 0, 'g'], [0, 0, 'g'], [1, 0, 'f'], [2, 0, 'f'], [-2, 1, 'g'], [-1, 1, 'g'], [0, 1, 'g'], [1, 1, 'f']], -6, -4);
  const a2 = at(-1, 0, -6, -4), b2 = at(0, 0, -6, -4);
  const s2 = svg(`${c2}
<path d="M${a2.x + 4} ${a2.y - 26} Q${(a2.x + b2.x) / 2 + 4} ${a2.y - 58} ${b2.x + 6} ${b2.y - 26}" fill="none" stroke="${P.ink}" stroke-width="2.4" stroke-dasharray="4 4" stroke-linecap="round"/>
<path d="M${b2.x + 1} ${b2.y - 31} l6 5 l-7.6 2.4" fill="none" stroke="${P.ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
${g(a2.x, a2.y + 4, 0.95, chickenSVG(chicken, 'hop'))}
<text x="60" y="-40" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="11" fill="${P.ink}">field</text>
<path d="M60 -34 v10" stroke="${P.ink}" stroke-width="2" stroke-linecap="round"/>`);

  // 3 · hesitation
  const c3 = cluster([[-1, 0, 'g'], [0, 0, 'g'], [1, 0, 'g'], [-1, 1, 'g'], [0, 1, 'g'], [1, 1, 'g'], [-1, 2, 'g'], [0, 2, 'g'], [1, 2, 'g']], -6, -36);
  const m3 = at(0, 1, -6, -36);
  const puff = (q: number, row: number, mark = '?') => { const p = at(q, row, -6, -36); return g(p.x, p.y - 2, 1.05, puffSVG(mark)); };
  const fen = (q: number, row: number) => { const p = at(q, row, -6, -36); return g(p.x, p.y - 7, 0.8, fenceSVG()); };
  const s3 = svg(`${c3}${puff(0, 0)}${fen(1, 0)}${puff(-1, 1, '!')}
${g(m3.x, m3.y + 5, 0.95, chickenSVG(chicken, 'look'))}${fen(1, 1)}${puff(-1, 2)}${fen(0, 2)}`);

  // 4 · trap her
  const c4 = cluster([[-2, 0, 'f'], [-1, 0, 'g'], [0, 0, 'g'], [1, 0, 'f'], [-2, 1, 'f'], [-1, 1, 'g'], [0, 1, 'g'], [1, 1, 'g'], [-2, 2, 'f'], [-1, 2, 'g'], [0, 2, 'g'], [1, 2, 'f']], 4, -36);
  const mid = at(-1, 1, 4, -36);
  const fen4 = (q: number, row: number) => { const p = at(q, row, 4, -36); return g(p.x, p.y - 7, 0.78, fenceSVG()); };
  const back = [fen4(-1, 0), fen4(0, 0), fen4(-2, 1)];
  const front = [fen4(0, 1), fen4(-1, 2), fen4(0, 2)];
  const s4 = svg(`${c4}${back.join('')}
<g transform="translate(${mid.x} ${mid.y - 12})">${NEST_BACK}${g(0, 2, 1, henMarkup(chicken, statePose('nest')))}${NEST_FRONT}</g>
${g(mid.x - 21, mid.y + 1, 0.62, eggShape('golden'))}${sparkleSVG(mid.x - 12, mid.y - 14, 0.6)}${front.join('')}`);

  return [
    { n: 1, title: 'Drop a fence', text: 'Click any patch of grass. Thock! A fence lands there.', svg: s1 },
    { n: 2, title: 'She hops toward the field', text: 'After every fence she hops one cell, racing for the flowery edge.', svg: s2 },
    { n: 3, title: 'Watch for the “?”', text: "When she can't decide, ? puffs pop up. Where she goes shows her secret rule.", svg: s3 },
    { n: 4, title: 'Trap her', text: "Fence her in so she can't reach the flowers. Fewer fences, better egg!", svg: s4 },
  ];
}
