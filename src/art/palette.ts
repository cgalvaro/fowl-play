import type { ChickenId } from '../engine/types';
import type { SkyId } from '../render/types';

/** Design tokens (design bible §3.5). */
export const P = {
  ink: '#2E2418',
  meadow: '#86C266', meadow2: '#7DBB5E', meadow3: '#8FC86F',
  field: '#A9D884', grassLine: '#5E9B45', grassDark: '#4F8A3A',
  barn: '#D9472B', barn2: '#B5361F', straw: '#F4C24D', straw2: '#E2A92B',
  wood: '#9A6236', wood2: '#7A4A27', woodLight: '#B57A47', woodInk: '#5C3618',
  beak: '#F39A1E', sky: '#FFF3D9', sky2: '#FFE6B3', cream: '#FFFAEE',
  soil: '#8A5A32', soil2: '#6E4425', soil3: '#5A361C', clay: '#B9783F', fieldSoil: '#9C7A4A',
  paper: '#FFFDF4', poster: '#F3E2BE', posterInk: '#4A2E14',
  ribbon: '#2F6FD1', ribbon2: '#1F4E99', gold: '#FFD24D', gold2: '#C99A2B',
  danger: '#E8572F', white: '#FFFDF6', shade: '#EFE4CF', comb: '#E0412A', pink: '#F7A1B5', flowerY: '#FFD76A',
  corn: '#FFD24D', husk: '#8DBB4E', print: '#8A5A1E',
} as const;

export const SKIES: Record<SkyId, { top: string; bottom: string }> = {
  dawn: { top: '#F6B7A8', bottom: '#FFE8C9' },
  morning: { top: '#BFE3F2', bottom: '#FFF3D9' },
  noon: { top: '#9ED2F0', bottom: '#EAF7FF' },
  afternoon: { top: '#FFE6B3', bottom: '#FFF3D9' },
  golden: { top: '#FFC979', bottom: '#FFE6B3' },
  sunset: { top: '#F59A7A', bottom: '#FFD39A' },
  storm: { top: '#5B6478', bottom: '#9AA3B5' },
};

export const NIGHT_SKY = { top: '#18203A', bottom: '#222C4D' };
export const COOPED_SKY = { top: '#FFE08A', bottom: '#FFF3D9' };
export const ESCAPED_SKY = { top: '#B9D7F0', bottom: '#E9F2F8' };

const SKY_OF: Record<ChickenId, SkyId> = {
  clucky: 'dawn', dottie: 'morning', pip: 'noon', henrietta: 'afternoon', gerty: 'golden', nugget: 'sunset', earl: 'storm',
};
export function skyForChicken(id: ChickenId): SkyId { return SKY_OF[id]; }

/** A signature colour per runaway for UI accents. */
export const CHICKEN_ACCENT: Record<ChickenId, string> = {
  clucky: '#4FA9E0',
  dottie: '#9B87DD',
  pip: '#E5483A',
  henrietta: '#EC6AA6',
  gerty: '#F0912A',
  nugget: '#2C9C93',
  earl: '#2E6B47',
};

export const CHICKEN_NAMES: Record<ChickenId, { name: string; title: string; day: string }> = {
  clucky: { name: 'Clucky', title: 'the coward', day: 'Mon' },
  dottie: { name: 'Dottie', title: 'the daydreamer', day: 'Tue' },
  pip: { name: 'Pip', title: 'the sprinter', day: 'Wed' },
  henrietta: { name: 'Henrietta', title: 'the show-off', day: 'Thu' },
  gerty: { name: 'Gerty', title: 'the glutton', day: 'Fri' },
  nugget: { name: 'Nugget', title: 'the jumper', day: 'Sat' },
  earl: { name: 'Big Earl', title: 'the rooster', day: 'Sun' },
};

export function shade(hex: string, amt: number): string {
  const s = hex.replace('#', '');
  const n = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
  const out = n.map((v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt))));
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('');
}
