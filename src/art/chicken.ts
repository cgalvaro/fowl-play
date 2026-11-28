/**
 * The hen (design §2, §3.7): one base drawing — white egg body, red comb and
 * wattle, orange beak and legs, dot eye with a catchlight, facing right — plus a
 * signature accessory per runaway. Local coords ~(-28..28), feet at y≈17.
 *
 * Built as named groups so the board rig can animate parts with transforms:
 *  .h-legs / .h-legs-tuck, .h-wingfar, .h-tail, .h-headO (outline pass),
 *  .h-body, .h-wing, .h-headF (fill + face), .h-beaklo, .h-eye, .h-eyeshut, .h-float.
 * The body and head are drawn in two passes (thick outline, then fill) so the
 * head can swivel while the silhouette keeps one clean outline.
 */
import type { ChickenId } from '../engine/types';
import { P } from './palette';

export type Pose = 'idle' | 'hop' | 'nest' | 'flap' | 'eat' | 'look';

export interface HenState {
  legs: 'stand' | 'tuck' | 'none';
  wingNear: number;
  wingFar: number;
  headRot: number;
  headFlip: boolean;
  eyes: 'open' | 'closed';
  beakOpen: number;
  tail: number;
}

export const HEAD_PIVOT = { x: 9, y: -6 };
export const WING_PIVOT = { x: 6, y: -2.5 };
export const TAIL_PIVOT = { x: -13, y: 2 };
export const BEAK_PIVOT = { x: 16.8, y: -12.3 };

const INK = P.ink;
const BODY = 'M-15 1 C-15 -8 -7 -11.5 1 -10.5 C8 -9.5 15 -6 16 1 C17 8.5 10 12 1 12 C-8 12 -15 8.5 -15 1Z';
const HEAD = 'M3 -3 C2 -9 2.5 -21.5 10.5 -21.5 C16.5 -21.5 18.5 -17 17 -12 C16.3 -9 15.5 -6 14.5 -2 Z';
const COMB = 'M5.5 -19.5 C4 -25 8.5 -26 9 -21.5 C9.5 -27 14.5 -26.5 13.5 -21 C15.5 -24 19 -22 15.5 -18 Z';
const COMB_EARL = 'M3 -18.5 C-1 -25 4 -29.5 6 -23 C5.5 -31.5 12 -32.5 11.5 -24.5 C13 -32 20 -30.5 16.5 -22.5 C21 -26.5 24.5 -21.5 17.5 -17 Z';
const WATTLE = 'M16.6 -10.6 C18.6 -8 17.8 -5.6 16 -5.8 C14.4 -6.2 14.8 -9 16.6 -10.6Z';
const WATTLE_EARL = 'M16.6 -10.6 C19.8 -7 19 -2.2 16.2 -2.6 C13.6 -3.2 14.3 -8 16.6 -10.6Z';
const WING = 'M-9 0.5 C-5 -3.5 4 -4.2 9.5 -0.8 C10.2 4.5 5 8.6 -1 8.1 C-4 7.9 -6 6.6 -7.6 5 C-6.6 4.6 -6.1 4 -6.4 3.2 C-8 3 -9.3 2 -9 0.5Z';
const WING_LINES = 'M-1.5 3.2 C1 5 4 5.6 6.8 4.4 M-3.6 5.4 C-1.4 7 1.8 7.3 4 6.8';
const TAIL_HEN = 'M-13 -2 C-16 -6 -19 -13.5 -22.5 -16 C-21.8 -11.5 -21.3 -8.6 -19.8 -6.5 C-23.4 -8.6 -26.6 -8.2 -28 -7 C-24.5 -3.8 -21 1.2 -14 5.5 Z';

const legsStand = (() => {
  const d = 'M-3 10 L-4 17 M-4 17 l3.4 0.5 M-4 17 l1.6 1.8 M-4 17 l-2.4 0.4 M5 10 L5.6 17 M5.6 17 l3.4 0.5 M5.6 17 l1.6 1.8 M5.6 17 l-2.4 0.4';
  return `<path d="${d}" stroke="${INK}" stroke-width="3.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="${P.beak}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
})();
const legsTuck = (() => {
  const d = 'M-3 10 L-6.5 13 L-3 15.2 M-3 15.2 l2.6 -0.4 M5 10 L2 13.4 L5.6 15.4 M5.6 15.4 l2.6 -0.4';
  return `<path d="${d}" stroke="${INK}" stroke-width="3.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="${P.beak}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
})();

function tail(id: ChickenId): string {
  if (id === 'earl') {
    return `<path d="M-13 0 C-19 -16 -33 -24 -37 -14 C-33 -18 -25 -14 -20 -4 Z" fill="#E07B2A" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
<path d="M-13 -1 C-21 -12 -32 -14 -34 -5 C-30 -10 -23 -7 -19.5 -2.5 C-27 -5 -33 1 -30.5 7 C-27.5 1.5 -21 1 -14 5.5 Z" fill="#2E6B47" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
<path d="M-16 -3 C-22 -8 -28 -8.5 -31 -6" fill="none" stroke="#5FA77A" stroke-width="1.3" stroke-linecap="round"/>
<path d="M-15.5 2.5 C-21 1 -26 2 -28.5 4.5" fill="none" stroke="#1D4A30" stroke-width="1.2" stroke-linecap="round"/>`;
  }
  return `<path d="${TAIL_HEN}" fill="${P.white}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/><path d="M-17 -2.5 C-19.5 -5 -21 -8 -21.6 -11" fill="none" stroke="#D9CDB6" stroke-width="1.1" stroke-linecap="round"/>`;
}

const GINGHAM = `<defs><pattern id="fp-gingham" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#fff"/><rect width="4" height="2" fill="#E5483A" opacity=".45"/><rect width="2" height="4" fill="#E5483A" opacity=".45"/></pattern></defs>`;

/** Accessories that sit on the body, under the wing. */
function bodyAcc(id: ChickenId): string {
  if (id === 'gerty') {
    return `${GINGHAM}<path d="M8.4 -7.2 L4.6 -9" stroke="#E5483A" stroke-width="1.6" stroke-linecap="round"/><path d="M7.6 -7 C12 -8.4 15.8 -5.6 16.3 -1.2 C16.6 3.2 14 7.6 9.8 8.4 C8 4.4 7 -0.8 7.6 -7Z" fill="url(#fp-gingham)" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
  }
  if (id === 'nugget') {
    return `<path d="M3.5 -6.2 C-0.5 -6.6 -4.5 -8.6 -8.5 -6.4 C-6 -5 -4.4 -3.6 -5.8 -1.4 C-1.5 -2.6 1 -3.4 4.2 -3.2Z" fill="${'#2C9C93'}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
  }
  return '';
}

/** Accessories that ride on the head (inside the swivel group). */
function headAcc(id: ChickenId): string {
  switch (id) {
    case 'clucky':
      return `<path d="M9.6 -19 L13.6 -17.6" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>
<g class="acc-sweat" transform="translate(20 -21)"><path d="M0 -4.6 C2.6 -1 3.1 1.6 0 2.6 C-3.1 1.6 -2.6 -1 0 -4.6Z" fill="#8CC8F0" stroke="${INK}" stroke-width="1.1"/><path d="M-1 -0.4 q-0.3 1.4 0.9 1.8" stroke="#fff" stroke-width="0.9" fill="none" stroke-linecap="round"/></g>`;
    case 'dottie':
      return `<path d="M9.7 -15.4 A1.95 1.95 0 0 1 13.6 -15.4 Z" fill="${P.white}" stroke="${INK}" stroke-width="1"/>`;
    case 'pip':
      return `<g class="acc-tails"><path d="M5 -17 C1 -17.6 -1.8 -19.8 -4.2 -22.2 C-1.8 -18 0 -15.8 4.6 -15.2Z" fill="${P.barn}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/><path d="M4.8 -15.8 C1 -14.8 -1.6 -15.2 -4.6 -14.4 C-1.2 -13 1.6 -12.9 5 -14.4Z" fill="${P.barn}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/></g>
<path d="M3.8 -17.4 C7.6 -20.4 13.2 -21 17.2 -18.6 L16.7 -15.8 C13 -17.8 8.4 -17.4 4.4 -14.6 Z" fill="${P.barn}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M5 -16.4 C8.4 -18.6 12.6 -19 16.3 -17.3" stroke="#fff" stroke-width="0.9" fill="none" stroke-linecap="round"/>`;
    case 'henrietta':
      return `<path d="M3.6 -15.8 L9.4 -16.6" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>
<path d="M9.2 -17.6 L16.6 -17.6 C16.8 -14.4 15.4 -12.4 12.8 -12.4 C10.2 -12.4 9.2 -14.2 9.2 -17.6Z" fill="${INK}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
<path d="M16.4 -17.4 L18.6 -17 L18.3 -14.6" stroke="${INK}" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<g class="acc-glint"><path d="M10.7 -16.4 L13 -16.4 M11 -14.6 L12 -15.8" stroke="#fff" stroke-width="0.9" stroke-linecap="round"/></g>`;
    case 'gerty':
      return `<g class="acc-drool" opacity="0"><path d="M17.4 -9.6 C18.6 -7.6 18.6 -6.4 17.4 -6 C16.2 -6.4 16.3 -7.6 17.4 -9.6Z" fill="#B9E2F7" stroke="${INK}" stroke-width="0.8"/></g>`;
    case 'nugget':
      return `<path d="M3.4 -16.6 C7 -20.6 12.4 -21.8 17 -19.6" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M3.4 -16.6 C7 -20.6 12.4 -21.8 17 -19.6" stroke="#7A4A27" stroke-width="2.2" fill="none" stroke-linecap="round"/>
<circle cx="16.4" cy="-20.2" r="2.4" fill="#7FD0D8" stroke="${INK}" stroke-width="1.1"/><circle cx="16.4" cy="-20.2" r="2.4" fill="none" stroke="#A8B0B6" stroke-width="0.8"/>
<circle cx="11.6" cy="-21.4" r="3.3" fill="#7FD0D8" stroke="${INK}" stroke-width="1.2"/><circle cx="11.6" cy="-21.4" r="2.5" fill="none" stroke="#C9D0D4" stroke-width="1"/><path d="M10.2 -22.6 l1.4 -0.8" stroke="#fff" stroke-width="0.9" stroke-linecap="round"/>`;
    case 'earl':
      return `<path d="M9.4 -18.6 L14.4 -18.9" stroke="${INK}" stroke-width="1.7" stroke-linecap="round"/><path d="M9.7 -15.4 A1.95 1.95 0 0 1 13.6 -15.4 Z" fill="${P.white}" stroke="${INK}" stroke-width="1"/>`;
  }
}

/** Earl's golden neck cape sits over the neck seam. */
const HACKLE = `<path d="M3.8 -9 C2.2 -4 3.2 0.6 6 2.2 L7.4 -1 L8.9 2.8 L10.4 -0.4 L12.4 2.3 L13.4 -1.2 L15.6 0.4 C16 -3.4 15.6 -6.4 15.2 -9 C11 -7.2 7.2 -7.4 3.8 -9Z" fill="#F0A63A" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;

/** Dottie's thought cloud (floats with her; drifts left before each hop). */
export const THOUGHT_CLOUD = `<g class="acc-cloud"><circle cx="17.5" cy="-25.5" r="1.4" fill="#fff" stroke="${INK}" stroke-width="1"/><circle cx="20.5" cy="-29.8" r="2.1" fill="#fff" stroke="${INK}" stroke-width="1.1"/>
<path d="M21 -36.5 C19 -40.5 23.5 -44 26.5 -41.5 C28 -45.5 34 -45 34.4 -41 C38 -41.5 39.5 -36.5 36 -35 C37 -31.5 32.5 -30 30.5 -32.2 C28.5 -29.8 23.4 -30.6 23.6 -33.4 C20.6 -33 19.4 -35.6 21 -36.5Z" fill="#fff" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
<g transform="translate(29 -37)"><circle r="1.6" cx="-1.8" fill="#F7A1B5"/><circle r="1.6" cx="1.8" fill="#F7A1B5"/><circle r="1.6" cy="-1.8" fill="#F7A1B5"/><circle r="1.6" cy="1.8" fill="#F7A1B5"/><circle r="1.1" fill="${P.straw}"/></g></g>`;

export const DEFAULT_STATE: HenState = { legs: 'stand', wingNear: 0, wingFar: 0, headRot: 0, headFlip: false, eyes: 'open', beakOpen: 0, tail: 0 };

export function headTransform(rot: number, flip: boolean): string {
  return `translate(${HEAD_PIVOT.x} ${HEAD_PIVOT.y}) scale(${flip ? -1 : 1} 1) rotate(${rot}) translate(${-HEAD_PIVOT.x} ${-HEAD_PIVOT.y})`;
}

export function statePose(pose: Pose, eyesClosed?: boolean): HenState {
  const s: HenState = { ...DEFAULT_STATE };
  if (pose === 'hop') { s.legs = 'tuck'; s.wingNear = 28; s.wingFar = 22; }
  if (pose === 'flap') { s.legs = 'tuck'; s.wingNear = 100; s.wingFar = 82; s.beakOpen = 14; }
  if (pose === 'nest') { s.legs = 'none'; s.eyes = 'closed'; }
  if (pose === 'eat') { s.headRot = 38; s.legs = 'stand'; }
  if (pose === 'look') { s.headFlip = true; }
  if (eyesClosed !== undefined) s.eyes = eyesClosed ? 'closed' : 'open';
  return s;
}

/**
 * Markup with every animatable part named. `silhouette` paints everything ink.
 */
export function henMarkup(id: ChickenId, st: HenState = DEFAULT_STATE, opts: { plain?: boolean } = {}): string {
  const plain = !!opts.plain;
  const white = P.white;
  const ht = headTransform(st.headRot, st.headFlip);
  const comb = id === 'earl' ? COMB_EARL : COMB;
  const wattle = id === 'earl' ? WATTLE_EARL : WATTLE;
  const wingT = (a: number) => `rotate(${a} ${WING_PIVOT.x} ${WING_PIVOT.y})`;
  const out = `<g class="hen">
<g class="h-legs" ${st.legs === 'stand' ? '' : 'display="none"'}>${legsStand}</g>
<g class="h-legs-tuck" ${st.legs === 'tuck' ? '' : 'display="none"'}>${legsTuck}</g>
<g class="h-wingfar" transform="${wingT(st.wingFar)}"><path d="${WING}" fill="#DCCFB8" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/></g>
<g class="h-tail" transform="rotate(${st.tail} ${TAIL_PIVOT.x} ${TAIL_PIVOT.y})">${tail(id)}</g>
<g class="h-headO" transform="${ht}"><path d="${comb}" fill="${P.comb}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 -22 q1 -1.6 2.6 -1.4" stroke="#F2775F" stroke-width="1" fill="none" stroke-linecap="round"/><path d="${HEAD}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/></g>
<path d="${BODY}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
<g class="h-body"><path d="${BODY}" fill="${white}"/><path d="M-11.5 4.5 C-10 8 -5 10 1 10" stroke="#E9DEC8" stroke-width="2.2" fill="none" stroke-linecap="round"/>${plain ? '' : bodyAcc(id)}</g>
<g class="h-wing" transform="${wingT(st.wingNear)}"><path d="${WING}" fill="${P.shade}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/><path d="${WING_LINES}" fill="none" stroke="#C9BCA3" stroke-width="1" stroke-linecap="round"/></g>
<g class="h-headF" transform="${ht}"><path d="${HEAD}" fill="${white}"/>${id === 'earl' ? HACKLE : ''}
<path d="${wattle}" fill="${P.comb}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
<g class="h-beaklo" transform="rotate(${st.beakOpen} ${BEAK_PIVOT.x} ${BEAK_PIVOT.y})"><path d="M16.8 -12.6 L21.6 -12.6 L16.3 -10.4 Z" fill="#D9801A" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/></g>
<path d="M16.4 -16.2 L23.8 -13.2 L16.8 -12.1 Z" fill="${P.beak}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>
<ellipse cx="12.6" cy="-11.4" rx="2.2" ry="1.25" fill="${P.pink}" opacity=".6"/>
<g class="h-eye" ${st.eyes === 'open' ? '' : 'display="none"'}><circle cx="11.7" cy="-15.3" r="1.85" fill="${INK}"/><circle cx="12.3" cy="-16" r="0.65" fill="#fff"/></g>
<path class="h-eyeshut" ${st.eyes === 'closed' ? '' : 'display="none"'} d="M9.9 -15.2 q1.8 1.7 3.6 0" stroke="${INK}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
${plain ? '' : headAcc(id)}</g>
${id === 'dottie' && !plain ? `<g class="h-float">${THOUGHT_CLOUD}</g>` : '<g class="h-float"></g>'}
</g>`;
  return out;
}

/** Nest halves: the chicken sits between them. */
export const NEST_BACK = `<g class="nest-back"><ellipse cx="0" cy="12" rx="22" ry="7.4" fill="#E2A92B" stroke="${INK}" stroke-width="1.8"/><ellipse cx="0" cy="10.8" rx="17" ry="4.4" fill="#A9741F"/><path d="M-14 9.6 l5 1.6 M-4 8.6 l5 1.4 M7 8.8 l5 1.6" stroke="#8A5A1E" stroke-width="1" stroke-linecap="round"/></g>`;
export const NEST_FRONT = `<g class="nest-front"><path d="M-22 12 C-22 21.5 22 21.5 22 12 C15 16.6 -15 16.6 -22 12Z" fill="#EDB54C" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M-18 15 l5 2.6 m-1 -3.4 l5 3.2 m-1 -3.4 l5 3.3 m-1 -3.4 l5 3.2 m-1 -3.3 l5 3 m-1 -3.1 l4 2.4" stroke="#B5812A" stroke-width="1.2" stroke-linecap="round" fill="none"/>
<path d="M-22.5 12.5 l-4 -2.4 M21.8 13.2 l4.6 -2 M-12 19 l-2.4 3 M13 19 l2 3.2 M-3 20 l-0.6 3.4" stroke="${P.straw2}" stroke-width="1.4" stroke-linecap="round"/></g>`;

/** Static chicken (contract: chickenSVG). */
export function chickenSVG(id: ChickenId, pose: Pose, opts: { flip?: boolean; eyesClosed?: boolean } = {}): string {
  const st = statePose(pose, opts.eyesClosed);
  const flip = opts.flip ? ' transform="scale(-1 1)"' : '';
  const shadow = pose === 'flap' ? '' : `<ellipse cx="0" cy="18" rx="15" ry="3.4" fill="${INK}" opacity=".16"/>`;
  if (pose === 'nest') {
    return `<g${flip}>${NEST_BACK}<g transform="translate(0 2)">${henMarkup(id, st)}</g>${NEST_FRONT}</g>`;
  }
  const lift = pose === 'hop' ? ' transform="translate(0 -6) rotate(-6)"' : pose === 'flap' ? ' transform="translate(0 -4) rotate(-10)"' : '';
  return `<g${flip}>${shadow}<g${lift}>${henMarkup(id, st)}</g></g>`;
}
