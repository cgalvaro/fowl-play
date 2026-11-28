/** Props, eggs, rosettes, portraits, logo, cursors (design §3.2, §3.4, §3.7). */
import type { ChickenId, EggKind } from '../engine/types';
import { P, shade } from './palette';
import { NEST_BACK, NEST_FRONT, henMarkup, statePose } from './chicken';

const INK = P.ink;

/** Fence: two pointed posts, two rails, 3 grain strokes, nails, contact shadow. Base at y≈10. */
export function fenceSVG(): string {
  const o = P.woodInk;
  return `<g class="fence"><ellipse class="pshadow" cx="0" cy="10.5" rx="16" ry="4.2" fill="${INK}" opacity=".22"/>
<rect x="-14.5" y="-8.4" width="29" height="5" rx="1.6" fill="${P.woodLight}" stroke="${o}" stroke-width="1.5"/>
<rect x="-14.5" y="0.4" width="29" height="5" rx="1.6" fill="${P.woodLight}" stroke="${o}" stroke-width="1.5"/>
<path d="M-3 -6.4 h6 M-1 2.6 h7.4 M-12 3.8 h3" stroke="${P.wood2}" stroke-width="0.9" stroke-linecap="round"/>
<path d="M-11.6 10 V-12.6 L-8.6 -16.6 L-5.6 -12.6 V10 Z" fill="${P.wood}" stroke="${o}" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M5.6 10 V-12.6 L8.6 -16.6 L11.6 -12.6 V10 Z" fill="${P.wood}" stroke="${o}" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M-10.3 -11.4 V7.6 M6.9 -11.4 V7.6" stroke="#B9824F" stroke-width="1.1" stroke-linecap="round"/>
<path d="M-7.4 -4 v6 M9.8 -9 v5" stroke="${P.wood2}" stroke-width="0.9" stroke-linecap="round"/>
<circle cx="-8.6" cy="-5.9" r="0.85" fill="${o}"/><circle cx="8.6" cy="-5.9" r="0.85" fill="${o}"/><circle cx="-8.6" cy="2.9" r="0.85" fill="${o}"/><circle cx="8.6" cy="2.9" r="0.85" fill="${o}"/></g>`;
}

/** Hay bale: taller than a fence (reads "too tall to jump"). */
export function baleSVG(): string {
  return `<g class="bale"><ellipse class="pshadow" cx="0" cy="10.5" rx="19" ry="4.8" fill="${INK}" opacity=".26"/>
<path d="M-16 -14 Q-16 -24 -8 -24 H8 Q16 -24 16 -14 V5 Q16 11 10 11 H-10 Q-16 11 -16 5 Z" fill="#F0B941" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M-14.6 -15 Q-14.6 -22.6 -7.6 -22.6 H7.6 Q14.6 -22.6 14.6 -15 Q14.6 -12.4 8 -12.4 H-8 Q-14.6 -12.4 -14.6 -15Z" fill="#FCE08C"/>
<path d="M-15.4 -13.6 Q-14.6 -11.6 -8 -11.6 H8 Q14.6 -11.6 15.4 -13.6" fill="none" stroke="#C98F2C" stroke-width="1.3" stroke-linecap="round"/>
<path d="M10.4 -11.4 Q15 -11.8 15.2 -13.6 V5 Q15.2 10 10 10.2 Z" fill="#D49A2E" opacity=".55"/>
<path d="M-6.2 -22.4 L-6.8 -12.2 M6.2 -22.4 L6.8 -12.2" stroke="#C9762A" stroke-width="2.2"/>
<path d="M-7 -11.6 V10.8 M7 -11.6 V10.8" stroke="#B5651F" stroke-width="2.8"/>
<path d="M-12.4 -7 h3.4 M-2.6 -3 h4.6 M2.4 -8 h3 M-12.8 2 h3.2 M10.4 -3 h3 M-3 5 h4 M9.8 5 h2.6 M-3.4 -18 h3 M2.2 -20 h3.4 M-11 -17 h2.6 M9.4 -16.4 h2.6" stroke="#D9A033" stroke-width="1.2" stroke-linecap="round"/>
<path d="M-16.4 -5 l-3 -1.2 M-16.4 1 l-2.8 1 M16.4 -7 l3 -1 M16.2 2 l2.8 1.4 M-3 -24.2 l-1 -3 M3.6 -24 l1.4 -2.8 M-10 -23.4 l-2 -2.4" stroke="${P.straw2}" stroke-width="1.3" stroke-linecap="round"/></g>`;
}

/** Corn: a single cob leaning on its husk. `.corn-sway` rotates around its base. */
export function cornSVG(): string {
  let kernels = '';
  for (let r = 0; r < 7; r++) for (let c = 0; c < 3; c++) {
    const x = -2.6 + c * 2.6 + (r % 2 ? 1.3 : 0) - (c === 2 && r % 2 ? 2.6 * 3 : 0);
    if (x > 3.2) continue;
    kernels += `<circle cx="${x.toFixed(1)}" cy="${(-14 + r * 2.7).toFixed(1)}" r="1.15" fill="${P.corn}"/>`;
  }
  return `<g class="cornp"><ellipse class="pshadow" cx="0" cy="10" rx="12" ry="3.4" fill="${INK}" opacity=".2"/><g class="corn-sway">
<path d="M-1 10 C-9 6 -12 -2 -11 -9 C-7 -4 -4 2 0 8 Z" fill="${P.husk}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
<g transform="rotate(12 0 9)"><path d="M0 9 C-5.6 6 -5.4 -10 -3.4 -15.4 C-2 -19 2 -19 3.4 -15.4 C5.4 -10 5.6 6 0 9Z" fill="#F2B42C" stroke="${INK}" stroke-width="1.5"/>${kernels}
<path d="M-1 -18 c-1 -2.4 -3 -3 -4 -2.6 M1 -18.2 c0.6 -2.6 2.6 -3.4 3.8 -3" stroke="#A8662A" stroke-width="1" fill="none" stroke-linecap="round"/></g>
<path d="M1 10 C8 6 11 -1 10.4 -6 C7 -2 4 3 -1 8.4 Z" fill="#9CC85C" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M2 6.6 C5 3.6 7 0 8.4 -3" stroke="#6E9E3C" stroke-width="0.9" fill="none" stroke-linecap="round"/></g></g>`;
}

export function nestSVG(): string {
  return `<g class="nest">${NEST_BACK}${NEST_FRONT}</g>`;
}

export function tuftSVG(variant = 0): string {
  const d = variant % 2
    ? 'M-4 3 C-3.6 -1 -3 -3 -2 -4.4 M-1 3 C-1 -1 0 -4 0.4 -6 M2 3 C2.4 0 3.4 -2 4.6 -3.4'
    : 'M-4.4 3 C-4 0 -4.6 -2 -5.6 -3.6 M-1.2 3 C-1 -1.4 -0.2 -3.6 0.8 -5.4 M2.2 3 C2.6 0.4 2.2 -1.6 3.6 -3';
  return `<path d="${d}" fill="none" stroke="${P.grassLine}" stroke-width="1.5" stroke-linecap="round"/>`;
}

export function flowerSVG(color: string): string {
  return `<g><path d="M0 2 v4" stroke="${P.grassLine}" stroke-width="1.2" stroke-linecap="round"/><circle r="2" cx="-1.9" fill="${color}" stroke="${INK}" stroke-width=".6"/><circle r="2" cx="1.9" fill="${color}" stroke="${INK}" stroke-width=".6"/><circle r="2" cy="-1.9" fill="${color}" stroke="${INK}" stroke-width=".6"/><circle r="2" cy="1.9" fill="${color}" stroke="${INK}" stroke-width=".6"/><circle r="1.35" fill="${color === P.flowerY ? '#F39A1E' : P.straw}"/></g>`;
}

export function footprintSVG(): string {
  return `<path d="M0 0 L-2.6 -3.2 M0 0 L0 -4 M0 0 L2.6 -3.2 M0 0 L0 1.6" stroke="${P.print}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
}

/** "?" dust puff for hesitation. */
export function puffSVG(mark = '?'): string {
  return `<g class="puff"><g fill="#FFF7E2" stroke="${INK}" stroke-width="1.4"><circle cx="-6" cy="1" r="5.4"/><circle cx="6" cy="1" r="5.4"/><circle cx="0" cy="-3" r="7.4"/><circle cx="0" cy="3" r="5.4"/></g>
<g fill="#FFF7E2"><circle cx="-6" cy="1" r="4.4"/><circle cx="6" cy="1" r="4.4"/><circle cx="0" cy="-3" r="6.4"/><circle cx="0" cy="3" r="4.4"/></g>
<text x="0" y="1.8" text-anchor="middle" dominant-baseline="middle" font-family="Fredoka, Nunito, system-ui, sans-serif" font-weight="700" font-size="11" fill="${INK}">${mark}</text></g>`;
}

/* ---------------- eggs ---------------- */

const EGG_PATH = 'M0 -15 C8.6 -15 12 -1 11 5 C10 11.6 5 14 0 14 C-5 14 -10 11.6 -11 5 C-12 -1 -8.6 -15 0 -15Z';

export function eggShape(kind: EggKind): string {
  const fill = kind === 'golden' ? P.gold : kind === 'brown' ? '#E3AE7C' : P.white;
  const line = kind === 'golden' ? '#9A6B12' : kind === 'brown' ? '#7A4A27' : '#7E6E55';
  let mark = '';
  if (kind === 'golden') mark = `<path d="M0 -3.6 L1.5 -0.4 L4.8 0 L2.3 2.2 L3 5.6 L0 3.9 L-3 5.6 L-2.3 2.2 L-4.8 0 L-1.5 -0.4Z" fill="#FFF1B0" stroke="#9A6B12" stroke-width="1" stroke-linejoin="round"/>`;
  if (kind === 'brown') mark = `<g fill="#9E6A3E"><circle cx="-4" cy="2" r="1.2"/><circle cx="3.6" cy="-3" r="1"/><circle cx="5" cy="5" r="1.3"/><circle cx="-1" cy="8" r="1"/><circle cx="1" cy="-8" r=".9"/><circle cx="-6" cy="-3" r=".8"/></g>`;
  if (kind === 'cracked') mark = `<path d="M-11 1.6 L-6.4 -1.6 L-3.4 2.6 L0.4 -2.4 L3.6 2 L7.4 -1.8 L11.2 1.2" fill="none" stroke="${line}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M0.4 -2.4 L0 -6" stroke="${line}" stroke-width="1.1" stroke-linecap="round"/>`;
  return `<path d="${EGG_PATH}" fill="${fill}" stroke="${line}" stroke-width="1.7"/>${mark}<ellipse cx="-4.4" cy="-6" rx="2.2" ry="4" fill="#fff" opacity=".6" transform="rotate(14 -4.4 -6)"/>`;
}

export function sparkleSVG(x: number, y: number, s = 1, color = '#FFF3B0'): string {
  return `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -5 C0.6 -1 1 -0.6 5 0 C1 0.6 0.6 1 0 5 C-0.6 1 -1 0.6 -5 0 C-1 -0.6 -0.6 -1 0 -5Z" fill="${color}" stroke="${P.gold2}" stroke-width=".7"/>`;
}

export function eggSVG(kind: EggKind, opts: { sparkle?: boolean } = {}): string {
  const sp = opts.sparkle ? sparkleSVG(11, -11, 1, '#FFF3B0') + sparkleSVG(-13, 2, 0.6, '#FFF3B0') + sparkleSVG(9, 12, 0.5, '#fff') : '';
  return `<svg viewBox="-18 -20 36 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="0" cy="15" rx="10" ry="2.6" fill="${INK}" opacity=".16"/>${eggShape(kind)}${sp}</svg>`;
}

/* ---------------- rosette ---------------- */

export function rosetteSVG(color: string, label?: string): string {
  const dark = shade(color, -0.28), light = shade(color, 0.35);
  let petals = '';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    petals += `<circle cx="${(Math.cos(a) * 19).toFixed(2)}" cy="${(Math.sin(a) * 19 - 6).toFixed(2)}" r="6.4"/>`;
  }
  let inner = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    inner += `<circle cx="${(Math.cos(a) * 13).toFixed(2)}" cy="${(Math.sin(a) * 13 - 6).toFixed(2)}" r="4.6"/>`;
  }
  const txt = label ? `<text x="0" y="-5.4" text-anchor="middle" dominant-baseline="middle" font-family="Fredoka, Nunito, system-ui, sans-serif" font-weight="700" font-size="${label.length > 3 ? 7.5 : 10}" fill="${INK}">${label}</text>` : '';
  return `<svg viewBox="-30 -32 60 68" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<path d="M-9 4 L-17 32 L-11.5 28.5 L-8 34 L-1 8Z" fill="${dark}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M9 4 L17 32 L11.5 28.5 L8 34 L1 8Z" fill="${color}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
<g fill="${color}" stroke="${INK}" stroke-width="1.6">${petals}</g><g fill="${color}">${petals}</g>
<g fill="${light}" stroke="${dark}" stroke-width="1">${inner}</g>
<circle cx="0" cy="-6" r="10.5" fill="${P.cream}" stroke="${INK}" stroke-width="1.6"/>
<circle cx="0" cy="-6" r="8.4" fill="none" stroke="${color}" stroke-width="1" stroke-dasharray="1.6 1.6"/>${txt}</svg>`;
}

/* ---------------- portrait ---------------- */

export function portraitSVG(id: ChickenId, opts: { silhouette?: boolean; golden?: boolean } = {}): string {
  const boss = id === 'earl';
  const rim = opts.golden ? P.gold : boss ? INK : P.wood;
  const rim2 = opts.golden ? P.gold2 : boss ? '#000' : P.wood2;
  const bgTop = boss ? '#5B6478' : '#BFE3F2';
  const hill = boss ? '#4F6B52' : P.field;
  const hill2 = boss ? '#3E5843' : P.meadow;
  const uid = `${id}${opts.silhouette ? 's' : ''}${opts.golden ? 'g' : ''}`;
  const hen = henMarkup(id, statePose('idle'));
  const body = opts.silhouette
    ? `<g filter="url(#sil-${uid})">${hen}</g><text x="2" y="-2" text-anchor="middle" dominant-baseline="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="20" fill="${P.cream}">?</text>`
    : hen;
  const studs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return `<circle cx="${(Math.cos(a) * 37).toFixed(2)}" cy="${(Math.sin(a) * 37).toFixed(2)}" r="1.4" fill="${rim2}"/>`;
  }).join('');
  return `<svg viewBox="-42 -42 84 84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><clipPath id="pc-${uid}"><circle r="33"/></clipPath><filter id="sil-${uid}"><feFlood flood-color="${INK}"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs>
<circle r="40" fill="${rim}" stroke="${INK}" stroke-width="2"/>${studs}
<g clip-path="url(#pc-${uid})"><rect x="-40" y="-40" width="80" height="80" fill="${bgTop}"/>
${boss ? '' : `<circle cx="20" cy="-18" r="9" fill="#FFE59A"/>`}
<path d="M-40 8 C-20 0 0 6 40 -2 V40 H-40Z" fill="${hill}"/><path d="M-40 20 C-10 13 10 18 40 14 V40 H-40Z" fill="${hill2}"/>
<ellipse cx="0" cy="25" rx="20" ry="4.4" fill="${INK}" opacity=".18"/>
<g transform="translate(${boss ? 4 : 1} 4) scale(1.34)">${body}</g></g>
<circle r="33" fill="none" stroke="${INK}" stroke-width="2"/></svg>`;
}

/* ---------------- logo ---------------- */

export function logoSVG(): string {
  const f = 'Fredoka, Nunito, system-ui, sans-serif';
  return `<svg viewBox="0 0 330 96" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Fowl Play">
<circle cx="46" cy="48" r="40" fill="${P.straw}" stroke="${INK}" stroke-width="3"/><circle cx="46" cy="48" r="33" fill="none" stroke="${P.straw2}" stroke-width="2" stroke-dasharray="3 4"/>
<g transform="translate(44 52) scale(1.35)">${henMarkup('clucky', statePose('idle'), { plain: true })}</g>
<g font-family="${f}" font-weight="700" font-size="50" stroke="${INK}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">
<text x="98" y="66" fill="${P.cream}">F</text>
<g class="logo-egg" transform="translate(146 50)"><g transform="scale(1.2)">${eggShape('white').replace(/stroke="#7E6E55" stroke-width="1.7"/, `stroke="${INK}" stroke-width="2.6"`)}</g></g>
<text x="162" y="66" fill="${P.cream}">wl</text>
<text x="226" y="66" fill="${P.barn}">Play</text></g></svg>`;
}

/* ---------------- mallet cursor ---------------- */

export function malletSVG(size = 32): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
<path d="M13.6 14.4 L28.2 29" stroke="${INK}" stroke-width="5.6" stroke-linecap="round"/>
<path d="M13.6 14.4 L28.2 29" stroke="#C48A55" stroke-width="3" stroke-linecap="round"/>
<g transform="rotate(-45 11 11)"><rect x="2" y="5" width="18" height="12" rx="3" fill="${P.wood}" stroke="${INK}" stroke-width="2"/>
<rect x="2" y="5" width="4" height="12" rx="1.6" fill="${P.wood2}" stroke="${INK}" stroke-width="1.6"/><rect x="16" y="5" width="4" height="12" rx="1.6" fill="${P.wood2}" stroke="${INK}" stroke-width="1.6"/>
<path d="M8 8 h6" stroke="#C48A55" stroke-width="1.4" stroke-linecap="round"/></g></svg>`;
}

/** CSS `cursor` value: the wooden mallet over the board (design §8b.9). */
export const MALLET_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(malletSVG())}") 5 18, pointer`;
