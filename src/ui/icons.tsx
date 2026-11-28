/** Hand-drawn farm icons (2 px soil-ink outline, flat fills: design §3.7). */
import type { JSX } from 'preact';

const INK = '#2E2418';
type P = { size?: number; class?: string };
const S = (p: P, vb: string, kids: JSX.Element | JSX.Element[]) => (
  <svg class={`ico ${p.class ?? ''}`} width={p.size ?? 22} height={p.size ?? 22} viewBox={vb} aria-hidden="true" fill="none" stroke={INK} stroke-width="2" stroke-linejoin="round" stroke-linecap="round">{kids}</svg>
);

export const IconHenhouse = (p: P) => S(p, '0 0 24 24', [
  <path d="M3 11 L12 3.5 L21 11" fill="#D9472B" />,
  <path d="M5 10 V20.5 H19 V10" fill="#F4C24D" />,
  <path d="M9.5 20.5 V15.5 A2.5 2.5 0 0 1 14.5 15.5 V20.5" fill="#7A4A27" />,
  <circle cx="12" cy="10.6" r="1.6" fill="#FFFAEE" />,
]);

export const IconCarton = (p: P) => S(p, '0 0 24 24', [
  <path d="M2.5 11.5 H21.5 L19.5 19.5 H4.5 Z" fill="#C9A274" />,
  <path d="M5.5 11.5 C5.5 6.5 9.5 6.5 9.5 11.5" fill="#FFFDF6" />,
  <path d="M10 11.5 C10 6 14 6 14 11.5" fill="#FFD24D" />,
  <path d="M14.5 11.5 C14.5 6.5 18.5 6.5 18.5 11.5" fill="#E8C9A0" />,
  <path d="M8 15.5 H16" />,
]);

export const IconStats = (p: P) => S(p, '0 0 24 24', [
  <ellipse cx="6" cy="18" rx="3" ry="3.4" fill="#FFFDF6" />,
  <ellipse cx="12" cy="18" rx="3" ry="3.4" fill="#E8C9A0" />,
  <ellipse cx="12" cy="11.6" rx="3" ry="3.4" fill="#E8C9A0" />,
  <ellipse cx="18" cy="18" rx="3" ry="3.4" fill="#FFD24D" />,
  <ellipse cx="18" cy="11.6" rx="3" ry="3.4" fill="#FFD24D" />,
  <ellipse cx="18" cy="5.2" rx="3" ry="3.2" fill="#FFD24D" />,
]);

export const IconSettings = (p: P) => S(p, '0 0 24 24', [
  <path d="M12 2.8 l1.6 2.3 2.7-.8 .5 2.8 2.7 .9 -.9 2.7 2.2 1.7 -2.2 1.7 .9 2.7 -2.7 .9 -.5 2.8 -2.7-.8 L12 21.2 l-1.6-2.3 -2.7 .8 -.5-2.8 -2.7-.9 .9-2.7 L3.2 12 l2.2-1.7 -.9-2.7 2.7-.9 .5-2.8 2.7 .8 Z" fill="#F4C24D" />,
  <circle cx="12" cy="12" r="3.4" fill="#FFFAEE" />,
]);

export const IconHelp = (p: P) => S(p, '0 0 24 24', [
  <circle cx="12" cy="12" r="9.5" fill="#FFFAEE" />,
  <path d="M9.2 9.4 C9.2 6.2 14.8 6.2 14.8 9.4 C14.8 11.6 12 11.6 12 14" stroke-width="2.4" />,
  <circle cx="12" cy="17.4" r="1.3" fill={INK} stroke="none" />,
]);

/** The sound toggle: a little megaphone (design §5). */
export const IconMegaphone = (p: P & { on: boolean }) => S(p, '0 0 24 24', [
  <path d="M3.5 9.5 H7 L14.5 5 V19 L7 14.5 H3.5 Z" fill={p.on ? '#F4C24D' : '#E9DCC0'} />,
  <path d="M7 14.5 L8.4 19.5 H10.8 L9.8 15.6" fill="#FFFAEE" />,
  ...(p.on
    ? [<path d="M17.4 9 C18.8 10.6 18.8 13.4 17.4 15" />, <path d="M19.6 6.8 C22.2 9.6 22.2 14.4 19.6 17.2" />]
    : [<path d="M17.5 9.5 L21.5 14.5 M21.5 9.5 L17.5 14.5" stroke="#D9472B" stroke-width="2.4" />]),
]);

export const IconUndo = (p: P) => S(p, '0 0 24 24', [
  <path d="M8.5 5 L3.5 10 L8.5 15" stroke-width="2.6" />,
  <path d="M3.8 10 H14 A6 6 0 0 1 14 22 H9" stroke-width="2.6" />,
]);

export const IconShare = (p: P) => S(p, '0 0 24 24', [
  <path d="M12 15 V3.5 M7.5 8 L12 3.5 L16.5 8" stroke-width="2.4" />,
  <path d="M5 11 V20.5 H19 V11" stroke-width="2.2" />,
]);

export const IconEye = (p: P) => S(p, '0 0 24 24', [
  <path d="M2 12 C5 6 19 6 22 12 C19 18 5 18 2 12 Z" fill="#FFFAEE" />,
  <circle cx="12" cy="12" r="3.6" fill={INK} />,
  <circle cx="13.2" cy="10.8" r="1" fill="#fff" stroke="none" />,
]);

export const IconReplay = (p: P) => S(p, '0 0 24 24', [
  <path d="M20 12 A8 8 0 1 1 16.8 5.6" stroke-width="2.4" />,
  <path d="M17.5 2 V6.2 H13.3" stroke-width="2.4" />,
  <path d="M10 9 L15 12 L10 15 Z" fill={INK} />,
]);

export const IconFeather = (p: P) => S(p, '0 0 24 24', [
  <path d="M19.5 3.5 C11 4 5.5 10 5.5 18.5 C14 18.5 20 13 19.5 3.5 Z" fill="#FFFDF6" />,
  <path d="M3.5 20.5 L15 9" />,
  <path d="M9.5 14.5 H14.5 M12 11.5 H17" stroke-width="1.6" />,
]);

export const IconRestart = (p: P) => S(p, '0 0 24 24', [
  <path d="M4 12 A8 8 0 1 0 7.2 5.6" stroke-width="2.4" />,
  <path d="M6.5 2 V6.2 H10.7" stroke-width="2.4" />,
]);

export const IconArrow = (p: P) => S(p, '0 0 24 24', [<path d="M5 12 H19 M13 6 L19 12 L13 18" stroke-width="2.6" />]);
export const IconBack = (p: P) => S(p, '0 0 24 24', [<path d="M19 12 H5 M11 6 L5 12 L11 18" stroke-width="2.6" />]);
export const IconClose = (p: P) => S(p, '0 0 24 24', [<path d="M6 6 L18 18 M18 6 L6 18" stroke-width="2.8" />]);
export const IconDice = (p: P) => S(p, '0 0 24 24', [
  <rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="#FFFAEE" />,
  <circle cx="8.5" cy="8.5" r="1.4" fill={INK} />, <circle cx="15.5" cy="15.5" r="1.4" fill={INK} />, <circle cx="12" cy="12" r="1.4" fill={INK} />,
]);
export const IconHammer = (p: P) => S(p, '0 0 24 24', [
  <path d="M10.5 11 L19.5 20" stroke-width="3.4" />,
  <path d="M10.5 11 L19.5 20" stroke="#C48A55" stroke-width="1.6" />,
  <rect x="3" y="4.5" width="11" height="7" rx="2" transform="rotate(-45 8.5 8)" fill="#9A6236" />,
]);
export const IconLink = (p: P) => S(p, '0 0 24 24', [
  <path d="M10 14 L14 10" stroke-width="2.4" />,
  <path d="M8.5 11.5 L6 14 A3.5 3.5 0 0 0 11 19 L13.5 16.5" stroke-width="2.4" />,
  <path d="M15.5 12.5 L18 10 A3.5 3.5 0 0 0 13 5 L10.5 7.5" stroke-width="2.4" />,
]);
