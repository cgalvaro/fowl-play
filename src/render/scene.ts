/**
 * SceneView — the parallax farm diorama behind the board (design §3.3).
 * Layers: sky, sun/moon, clouds, far hills, farm (barn, silo, windmill, vane),
 * fence line + near hills, meadow, weather (rain, lightning), night (stars,
 * fireflies, lit windows), foreground grass (separate blurred HTML layer).
 */
import type { SceneView, SkyId, Mood } from './types';
import { SKIES, NIGHT_SKY, COOPED_SKY, ESCAPED_SKY, P } from '../art/palette';
import { flowerSVG } from '../art/props';
import { Animator, ease, lerp, mixHex, ticker } from './tween';
import { audio } from '../audio';

const SVGNS = 'http://www.w3.org/2000/svg';
const VW = 1600, VH = 1000;
const INK = P.ink;
let SID = 0;

interface Look {
  skyTop: string; skyBot: string;
  sunX: number; sunY: number; sunCol: string; sunOp: number; moonOp: number; raysOp: number;
  far: string; near: string; meadow: string; cloud: string;
  nightOp: number; stormOp: number; warmOp: number; warmCol: string;
  lit: number; rain: number; stars: number; flies: number; push: number; windmill: number;
}

const SUN: Record<SkyId, [number, number, string]> = {
  dawn: [250, 500, '#FFD9B8'], morning: [430, 230, '#FFF1C4'], noon: [800, 130, '#FFF6CF'], afternoon: [1180, 220, '#FFE59A'],
  golden: [1310, 390, '#FFC24D'], sunset: [1240, 520, '#FF9A6A'], storm: [1200, 200, '#E0E4EC'],
};
const FAR: Record<SkyId, string> = {
  dawn: '#C7CFA0', morning: '#B9D79C', noon: '#B2D896', afternoon: '#BCD493', golden: '#C4C98A', sunset: '#B88AA8', storm: '#7F8E86',
};
const WARM: Record<SkyId, [string, number]> = {
  dawn: ['#F6A0A0', 0.1], morning: ['#FFF3D9', 0], noon: ['#FFFFFF', 0], afternoon: ['#FFC870', 0.05],
  golden: ['#FF9F2E', 0.13], sunset: ['#F2705A', 0.16], storm: ['#FFFFFF', 0],
};

function cloudMarkup(w: number): string {
  const r = w / 5;
  const circles: [number, number, number][] = [[-w * 0.32, 0, r * 0.95], [-w * 0.1, -r * 0.55, r * 1.25], [w * 0.16, -r * 0.35, r * 1.1], [w * 0.36, r * 0.05, r * 0.8], [0, r * 0.25, r]];
  const c = (fill: string, stroke: string, sw: number) => circles.map(([x, y, rr]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`).join('');
  const base = `<rect x="${(-w * 0.45).toFixed(1)}" y="0" width="${(w * 0.9).toFixed(1)}" height="${(r * 0.9).toFixed(1)}" rx="${(r * 0.45).toFixed(1)}"`;
  return `<g class="c-o">${c('none', INK, 5)}${base} fill="none" stroke="${INK}" stroke-width="5"/></g><g class="c-f">${c('currentColor', 'none', 0)}${base} fill="currentColor"/></g>
<path d="M${(-w * 0.3).toFixed(1)} ${(r * 0.62).toFixed(1)} H${(w * 0.3).toFixed(1)}" stroke="${INK}" stroke-opacity=".12" stroke-width="4" stroke-linecap="round"/>`;
}

function barnMarkup(): string {
  return `<g class="barn">
<rect x="-6" y="96" width="312" height="10" rx="5" fill="${INK}" opacity=".14"/>
<path d="M10 100 V40 L40 6 H260 L290 40 V100Z" fill="${P.barn}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
<path d="M150 -58 L56 -8 L36 34 H264 L244 -8Z" fill="${P.barn}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
<path d="M150 -66 L50 -12 L26 36 M150 -66 L250 -12 L274 36" fill="none" stroke="#5B3326" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/>
<path d="M150 -66 L50 -12 L26 36 M150 -66 L250 -12 L274 36" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" transform="translate(0 7)" opacity=".5"/>
<path d="M58 20 V96 M242 20 V96" stroke="#FFF7EA" stroke-width="5"/>
<rect x="104" y="40" width="92" height="60" fill="${P.barn2}" stroke="#FFF7EA" stroke-width="5"/>
<path d="M104 40 L196 100 M196 40 L104 100 M150 40 V100" stroke="#FFF7EA" stroke-width="5"/>
<rect x="104" y="40" width="92" height="60" fill="none" stroke="${INK}" stroke-width="2.5"/>
<g class="loft"><rect x="128" y="-30" width="44" height="38" fill="#3A2416" stroke="#FFF7EA" stroke-width="5"/>
<rect class="lit" x="131" y="-27" width="38" height="32" fill="#FFD76A" opacity="0"/>
<path d="M134 6 l-6 8 M140 8 l-2 9 M150 8 l2 8 M160 7 l6 8" stroke="${P.straw}" stroke-width="3.4" stroke-linecap="round"/></g>
<rect x="70" y="52" width="22" height="20" fill="#3A2416" stroke="#FFF7EA" stroke-width="4"/><rect class="lit" x="72" y="54" width="18" height="16" fill="#FFD76A" opacity="0"/>
<rect x="208" y="52" width="22" height="20" fill="#3A2416" stroke="#FFF7EA" stroke-width="4"/><rect class="lit" x="210" y="54" width="18" height="16" fill="#FFD76A" opacity="0"/>
<g class="vane" transform="translate(150 -66)"><path d="M0 0 V-34" stroke="${INK}" stroke-width="3"/><g class="vane-r" transform="translate(0 -34)">
<path d="M-20 0 H20 M14 -4 L20 0 L14 4" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M-10 -4 C-12 -12 -6 -16 -2 -12 C0 -18 6 -18 7 -13 C10 -13 12 -10 10 -7 L4 -4 Z" fill="${INK}"/><path d="M-18 -2 L-24 -10 L-20 0Z" fill="${INK}"/></g></g>
</g>`;
}

function siloMarkup(): string {
  return `<g class="silo"><path d="M0 0 C0 -40 70 -40 70 0" fill="#8B9EB0" stroke="${INK}" stroke-width="4"/><rect x="0" y="0" width="70" height="196" fill="#D9D2C2" stroke="${INK}" stroke-width="4"/>
<path d="M0 40 H70 M0 84 H70 M0 128 H70 M0 170 H70" stroke="#B5AD9C" stroke-width="3"/><path d="M14 4 V194" stroke="#F0EADC" stroke-width="5"/><circle cx="35" cy="-26" r="5" fill="${INK}"/></g>`;
}

function windmillMarkup(): string {
  let blades = '';
  for (let i = 0; i < 14; i++) blades += `<path d="M0 -10 L-5 -58 Q0 -62 5 -58 Z" transform="rotate(${(i * 360) / 14})" fill="#F4EEDD" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
  return `<g class="windmill">
<path d="M-34 220 L-6 0 H6 L34 220" fill="none" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
<path d="M-34 220 L-6 0 H6 L34 220" fill="none" stroke="#9AA3AD" stroke-width="5" stroke-linejoin="round"/>
<path d="M-27 166 H27 M-20 110 H20 M-13 56 H13 M-27 166 L20 110 M27 166 L-20 110 M-20 110 L13 56 M20 110 L-13 56" stroke="${INK}" stroke-width="2.6" fill="none"/>
<g class="tail"><path d="M0 0 H64" stroke="${INK}" stroke-width="4"/><path d="M48 -16 L76 -10 L76 10 L48 16Z" fill="${P.barn}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>
<g class="blades">${blades}<circle r="10" fill="${P.barn}" stroke="${INK}" stroke-width="3"/></g></g>`;
}

function treeMarkup(s: number, col: string): string {
  return `<g transform="scale(${s})"><rect x="-5" y="0" width="10" height="34" fill="${P.wood2}" stroke="${INK}" stroke-width="3"/>
<g stroke="${INK}" stroke-width="6"><circle cx="-20" cy="-8" r="24"/><circle cx="18" cy="-12" r="26"/><circle cx="0" cy="-34" r="28"/></g>
<g fill="${col}"><circle cx="-20" cy="-8" r="24"/><circle cx="18" cy="-12" r="26"/><circle cx="0" cy="-34" r="28"/></g><circle cx="-8" cy="-44" r="8" fill="#fff" opacity=".18"/></g>`;
}

export class Scene implements SceneView {
  private root!: HTMLDivElement;
  private svg!: SVGSVGElement;
  private fgL!: HTMLDivElement;
  private fgR!: HTMLDivElement;
  private anim = new Animator();
  private reduced = false;
  private stopTick: (() => void) | null = null;
  private id = ++SID;
  private layers: Record<string, SVGGElement> = {};
  private els: Record<string, Element> = {};
  private clouds: { g: SVGGElement; x: number; y: number; speed: number; s: number }[] = [];
  private stars: SVGCircleElement[] = [];
  private flies: { g: SVGGElement; x: number; y: number; ph: number; sp: number }[] = [];
  private drops: { el: SVGLineElement; x: number; y: number; v: number }[] = [];
  private bird: { g: SVGGElement; x: number; y: number; dir: number; t: number } | null = null;
  private nextBird = 9000;
  private fly: { g: SVGGElement; t: number; phase: 'in' | 'rest' | 'out' | 'done'; x: number; y: number } | null = null;
  private cur: Look;
  private opts: { sky: SkyId; night: boolean; mood: Mood; panic: 0 | 1 | 2 } = { sky: 'afternoon', night: false, mood: 'play', panic: 0 };
  private mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  private t = 0;
  private flashT = -1;
  private bolt!: SVGPathElement;

  constructor() {
    this.cur = this.target();
  }

  mount(el: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'fp-scene';
    root.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0';
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    this.root = root;
    const svg = document.createElementNS(SVGNS, 'svg') as SVGSVGElement;
    svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
    svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.svg = svg;
    const id = this.id;
    svg.innerHTML = `<defs>
<linearGradient id="sk-${id}" x1="0" y1="0" x2="0" y2="1"><stop class="st0" offset="0"/><stop class="st1" offset="1"/></linearGradient>
<radialGradient id="halo-${id}"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".35" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="ray-${id}" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(700)"><stop offset="0" stop-color="#FFF8D6" stop-opacity=".7"/><stop offset="1" stop-color="#FFF8D6" stop-opacity="0"/></radialGradient>
<radialGradient id="fly-${id}"><stop offset="0" stop-color="#FFF6A8" stop-opacity=".9"/><stop offset="1" stop-color="#FFE45C" stop-opacity="0"/></radialGradient>
<radialGradient id="win-${id}"><stop offset="0" stop-color="#FFD76A" stop-opacity=".55"/><stop offset="1" stop-color="#FFD76A" stop-opacity="0"/></radialGradient>
</defs>`;
    const L = (name: string) => { const g = document.createElementNS(SVGNS, 'g') as SVGGElement; g.setAttribute('class', name); svg.appendChild(g); this.layers[name] = g; return g; };
    // sky
    const sky = L('sky');
    sky.innerHTML = `<rect x="-200" y="-200" width="${VW + 400}" height="${VH + 400}" fill="url(#sk-${id})"/>
<g class="stars"></g>
<g class="rays"></g>
<g class="sun"><circle r="160" fill="url(#halo-${id})"/><circle class="sun-c" r="62" stroke="${INK}" stroke-width="0" /></g>
<g class="moon"><circle r="150" fill="url(#halo-${id})" opacity=".5"/><circle r="48" fill="#F4EFD8" stroke="${INK}" stroke-width="3"/><circle cx="-14" cy="-10" r="9" fill="#E2DABC"/><circle cx="14" cy="12" r="6" fill="#E2DABC"/><circle cx="8" cy="-18" r="4" fill="#E2DABC"/></g>
<path class="bolt" d="" fill="#FFF7C8" stroke="${INK}" stroke-width="3" stroke-linejoin="round" opacity="0"/>`;
    this.bolt = sky.querySelector('.bolt') as SVGPathElement;
    // stars
    const starsG = sky.querySelector('.stars')!;
    for (let i = 0; i < 46; i++) {
      const c = document.createElementNS(SVGNS, 'circle') as SVGCircleElement;
      c.setAttribute('cx', String(Math.random() * VW)); c.setAttribute('cy', String(Math.random() * 460));
      c.setAttribute('r', String(1 + Math.random() * 1.8)); c.setAttribute('fill', '#FFF6DA');
      c.dataset.ph = String(Math.random() * 6.28);
      starsG.appendChild(c); this.stars.push(c);
    }
    // god rays (cooped)
    let rays = '';
    for (let i = 0; i < 16; i++) rays += `<path d="M0 0 L-60 -700 L60 -700Z" transform="rotate(${i * 22.5})" fill="url(#ray-${id})"/>`;
    sky.querySelector('.rays')!.innerHTML = rays;
    // clouds
    const cl = L('clouds');
    const cdefs: [number, number, number, number][] = [[200, 170, 230, 1], [760, 110, 170, 0.8], [1150, 250, 260, 1.15], [1480, 140, 190, 0.9], [520, 330, 140, 0.7]];
    for (const [x, y, w, sp] of cdefs) {
      const g = document.createElementNS(SVGNS, 'g') as SVGGElement;
      g.innerHTML = cloudMarkup(w);
      cl.appendChild(g);
      this.clouds.push({ g, x, y, speed: (VW / (60 + Math.random() * 60)) * sp * 0.5, s: 1 });
    }
    // birds layer
    L('birds');
    // far hills + trees
    const far = L('far');
    far.innerHTML = `<path class="far-h" d="M-100 560 C120 470 300 500 460 520 C640 545 760 470 960 470 C1160 470 1300 530 1700 480 V1100 H-100Z" stroke="${INK}" stroke-width="4" stroke-opacity=".35"/>
<g transform="translate(1010 500)">${treeMarkup(0.9, '#6FA552')}</g><g transform="translate(1080 520)">${treeMarkup(0.65, '#7DB45E')}</g><g transform="translate(1540 500)">${treeMarkup(1, '#6FA552')}</g>`;
    // farm
    const farm = L('farm');
    farm.innerHTML = `<g transform="translate(60 520)">${barnMarkup()}</g><g transform="translate(376 430)">${siloMarkup()}</g><g class="wm" transform="translate(1300 390)">${windmillMarkup()}</g>
<g class="glow" opacity="0"><circle cx="210" cy="508" r="60" fill="url(#win-${id})"/><circle cx="141" cy="582" r="40" fill="url(#win-${id})"/><circle cx="279" cy="582" r="40" fill="url(#win-${id})"/></g>`;
    // near: hills, fence line, meadow
    const near = L('near');
    near.innerHTML = `<path class="near-h" d="M-100 640 C200 590 460 610 700 615 C980 620 1200 575 1700 610 V1100 H-100Z" stroke="${INK}" stroke-width="4" stroke-opacity=".3"/>
<path d="M150 640 C200 700 120 760 230 840 C300 890 260 960 330 1020" fill="none" stroke="#D9B57A" stroke-width="44" stroke-linecap="round" opacity=".85"/>
<path d="M150 640 C200 700 120 760 230 840 C300 890 260 960 330 1020" fill="none" stroke="#C99F62" stroke-width="44" stroke-linecap="round" stroke-dasharray="2 22" opacity=".5"/>
<g class="fenceline">${Array.from({ length: 22 }, (_, i) => { const x = 420 + i * 56; const y = 618 - Math.sin(i / 3) * 6 + (i > 12 ? -8 : 0); return `<path d="M${x} ${y} v38" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M${x} ${y} v38" stroke="${P.wood}" stroke-width="5" stroke-linecap="round"/>`; }).join('')}
<path d="M416 630 C800 618 1100 610 1600 612 M416 646 C800 634 1100 626 1600 628" fill="none" stroke="${INK}" stroke-width="7"/><path d="M416 630 C800 618 1100 610 1600 612 M416 646 C800 634 1100 626 1600 628" fill="none" stroke="${P.woodLight}" stroke-width="3.4"/></g>
<path class="meadow" d="M-100 700 C300 670 700 690 1000 684 C1250 680 1450 690 1700 680 V1100 H-100Z"/>
<g class="specks">${Array.from({ length: 40 }, (_, i) => { const x = (i * 397) % 1600, y = 720 + ((i * 131) % 270); return `<path d="M${x} ${y} q2 -8 4 0 q2 -9 4 0" stroke="${P.grassLine}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".55"/>`; }).join('')}
${[[90, 860, P.white], [1500, 760, P.pink], [1380, 930, P.flowerY], [560, 960, P.white], [1180, 990, P.pink], [40, 980, P.flowerY]].map(([x, y, c]) => `<g transform="translate(${x} ${y}) scale(2.6)">${flowerSVG(c as string)}</g>`).join('')}</g>`;
    // overlays
    const ov = L('overlays');
    ov.innerHTML = `<rect class="warm" x="-200" y="-200" width="${VW + 400}" height="${VH + 400}"/><rect class="storm-ov" x="-200" y="-200" width="${VW + 400}" height="${VH + 400}" fill="#2F3648"/><rect class="night-ov" x="-200" y="-200" width="${VW + 400}" height="${VH + 400}" fill="#141B38"/>`;
    // lights above overlays: windows, fireflies
    const lights = L('lights');
    lights.innerHTML = `<g class="lit2"><rect x="191" y="493" width="38" height="32" fill="#FFD76A"/><rect x="132" y="574" width="18" height="16" fill="#FFD76A"/><rect x="270" y="574" width="18" height="16" fill="#FFD76A"/>
<circle cx="210" cy="508" r="70" fill="url(#win-${id})"/><circle cx="141" cy="582" r="44" fill="url(#win-${id})"/><circle cx="279" cy="582" r="44" fill="url(#win-${id})"/></g><g class="flies"></g>`;
    const fliesG = lights.querySelector('.flies')!;
    for (let i = 0; i < 24; i++) {
      const g = document.createElementNS(SVGNS, 'g') as SVGGElement;
      g.innerHTML = `<circle r="12" fill="url(#fly-${id})"/><circle r="2.6" fill="#FFF7B8"/>`;
      fliesG.appendChild(g);
      this.flies.push({ g, x: Math.random() * VW, y: 640 + Math.random() * 330, ph: Math.random() * 6.28, sp: 0.5 + Math.random() });
    }
    // rain
    const rain = L('rain');
    for (let i = 0; i < 90; i++) {
      const l = document.createElementNS(SVGNS, 'line') as SVGLineElement;
      l.setAttribute('x1', '0'); l.setAttribute('y1', '0'); l.setAttribute('x2', '-7'); l.setAttribute('y2', '26');
      l.setAttribute('stroke', '#DCE6F5'); l.setAttribute('stroke-width', '2.2'); l.setAttribute('stroke-linecap', 'round'); l.setAttribute('opacity', '.7');
      rain.appendChild(l);
      this.drops.push({ el: l, x: Math.random() * (VW + 200), y: Math.random() * VH, v: 900 + Math.random() * 500 });
    }
    // butterfly
    const bfl = L('butterfly');
    bfl.innerHTML = `<g class="bf" opacity="0"><g class="wl"><path d="M0 0 C-14 -16 -22 -4 -12 2 C-20 8 -10 16 0 4Z" fill="#F7A1B5" stroke="${INK}" stroke-width="2"/></g><g class="wr"><path d="M0 0 C14 -16 22 -4 12 2 C20 8 10 16 0 4Z" fill="#FFB0C4" stroke="${INK}" stroke-width="2"/></g><path d="M0 -6 V8" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M0 -6 l-4 -6 M0 -6 l4 -6" stroke="${INK}" stroke-width="1.4" fill="none"/></g>`;
    // flash
    const fl = L('flash');
    fl.innerHTML = `<rect x="-200" y="-200" width="${VW + 400}" height="${VH + 400}" fill="#F4F6FF" opacity="0"/>`;
    root.appendChild(svg);
    // foreground grass corners (blurred, composited)
    this.fgL = this.makeFg('left');
    this.fgR = this.makeFg('right');
    root.append(this.fgL, this.fgR);
    el.prepend(root);
    // cache
    const q = (s: string) => svg.querySelector(s)!;
    this.els = {
      st0: q('.st0'), st1: q('.st1'), sun: q('.sun'), sunC: q('.sun-c'), moon: q('.moon'), rays: q('.rays'), stars: q('.stars'),
      far: q('.far-h'), near: q('.near-h'), meadow: q('.meadow'), warm: q('.warm'), stormOv: q('.storm-ov'), nightOv: q('.night-ov'),
      lit: q('.lit2'), glow: q('.glow'), flies: q('.flies'), rain: this.layers.rain, blades: q('.blades'), vane: q('.vane-r'), flash: q('.flash rect'), bf: q('.bf'),
    };
    window.addEventListener('pointermove', this.onMouse, { passive: true });
    this.stopTick = ticker.add((_n, dt) => this.tick(dt));
    this.applyLook(this.cur);
    this.startButterfly();
  }

  private makeFg(side: 'left' | 'right'): HTMLDivElement {
    const d = document.createElement('div');
    d.style.cssText = `position:absolute;bottom:-10px;${side}:-16px;width:min(320px,22%);aspect-ratio:300/170;filter:blur(1.4px);will-change:transform;pointer-events:none`;
    const blades: string[] = [];
    for (let i = 0; i < 26; i++) {
      const x = side === 'left' ? 6 + i * 9 + (i % 3) * 3 : 294 - i * 9 - (i % 3) * 3;
      const h = 70 + ((i * 37) % 80) * (1 - i / 34);
      const lean = (side === 'left' ? 1 : -1) * (8 + (i % 4) * 6);
      const col = ['#5E9B45', '#6FAE52', '#4F8A3A', '#7DBB5E'][i % 4];
      blades.push(`<path d="M${x - 6} 172 Q${x + lean * 0.3} ${172 - h * 0.6} ${x + lean} ${172 - h} Q${x + lean * 0.2 + 4} ${172 - h * 0.5} ${x + 6} 172Z" fill="${col}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`);
    }
    const fx = side === 'left' ? 70 : 230;
    d.innerHTML = `<svg viewBox="0 0 300 170" width="100%" height="100%" style="display:block;overflow:visible">${blades.join('')}
<g transform="translate(${fx} 70) scale(3.2)">${flowerSVG(side === 'left' ? P.white : P.flowerY)}</g><g transform="translate(${fx + (side === 'left' ? 60 : -60)} 98) scale(2.4)">${flowerSVG(P.pink)}</g></svg>`;
    return d;
  }

  destroy() {
    this.stopTick?.();
    this.anim.destroy();
    window.removeEventListener('pointermove', this.onMouse);
    this.root?.remove();
  }

  setReducedMotion(on: boolean) {
    this.reduced = on;
    this.anim.reduced = on;
    if (on) { this.mouse.sx = this.mouse.sy = 0; }
  }

  private target(): Look {
    const o = this.opts;
    let sk = SKIES[o.sky];
    if (o.night) sk = NIGHT_SKY;
    if (o.mood === 'cooped') sk = COOPED_SKY;
    if (o.mood === 'escaped') sk = ESCAPED_SKY;
    let top = sk.top, bot = sk.bottom;
    if (o.panic === 2 && o.mood === 'play') { top = mixHex(top, '#FF8A3D', 0.08); bot = mixHex(bot, '#FF8A3D', 0.08); }
    const storm = o.sky === 'storm' && o.mood === 'play';
    const [sx, sy, sc] = o.mood === 'cooped' ? [800, 170, '#FFE07A'] as [number, number, string] : SUN[o.sky];
    const warm = o.mood === 'play' && !o.night ? WARM[o.sky] : o.mood === 'cooped' ? ['#FFC94D', 0.08] as [string, number] : ['#FFFFFF', 0] as [string, number];
    return {
      skyTop: top, skyBot: bot,
      sunX: sx, sunY: sy, sunCol: sc,
      sunOp: o.night && o.mood === 'play' ? 0 : storm ? 0 : o.mood === 'escaped' ? 0.6 : 1,
      moonOp: o.night && o.mood === 'play' ? 1 : 0,
      raysOp: o.mood === 'cooped' ? 1 : 0,
      far: o.mood === 'escaped' ? '#C3DCC0' : FAR[o.sky],
      near: o.sky === 'storm' ? '#8DAE7C' : o.sky === 'sunset' ? '#A8BE7E' : '#9CCB78',
      meadow: o.sky === 'storm' ? '#76A260' : P.meadow,
      cloud: storm ? '#A3ABBB' : o.night ? '#C9CEE0' : '#FFFFFF',
      nightOp: o.night ? 0.5 : 0,
      stormOp: storm ? 0.22 : 0,
      warmOp: warm[1], warmCol: warm[0],
      lit: (o.night || storm) ? 1 : 0,
      rain: storm ? 1 : 0,
      stars: o.night && o.mood === 'play' ? 1 : 0,
      flies: o.night ? 1 : 0,
      push: o.mood === 'escaped' ? 1 : 0,
      windmill: storm ? 2 : 1,
    };
  }

  set(opts: { sky: SkyId; night: boolean; mood: Mood; panic?: 0 | 1 | 2 }) {
    this.opts = { ...opts, panic: opts.panic ?? 0 };
    const from = { ...this.cur }, to = this.target();
    this.anim.skip(true); this.anim.skip(false);
    void this.anim.tween(900, (k) => {
      const c = this.cur as unknown as Record<string, number | string>;
      for (const key of Object.keys(to) as (keyof Look)[]) {
        const a = from[key], b = to[key];
        c[key] = typeof a === 'number' ? lerp(a, b as number, k) : mixHex(a as string, b as string, k);
      }
      if (this.svg) this.applyLook(this.cur);
    }, ease.inOutCubic, { fade: true });
  }

  flash() {
    if (!this.svg) return;
    this.flashT = 0;
    const x = 300 + Math.random() * 1000;
    let d = `M${x} -10`, cx = x, cy = -10;
    for (let i = 0; i < 6; i++) { cx += (Math.random() - 0.5) * 70; cy += 50 + Math.random() * 30; d += ` L${cx.toFixed(0)} ${cy.toFixed(0)}`; }
    const back = d.replace('M', 'L').split(' L').reverse().map((p) => p.split(' ').map(Number)).filter((p) => p.length === 2 && !isNaN(p[0]));
    d += ' ' + back.map(([px, py]) => `L${(px + 9).toFixed(0)} ${(py - 4).toFixed(0)}`).join(' ') + ' Z';
    this.bolt.setAttribute('d', d);
    window.setTimeout(() => audio.play('thunder', { pitch: 0.9 + Math.random() * 0.2 }), 250 + Math.random() * 450);
  }

  private onMouse = (e: PointerEvent) => {
    this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
  };

  private applyLook(l: Look) {
    const e = this.els;
    e.st0.setAttribute('stop-color', l.skyTop); e.st1.setAttribute('stop-color', l.skyBot);
    e.sun.setAttribute('transform', `translate(${l.sunX.toFixed(1)} ${l.sunY.toFixed(1)})`);
    e.sun.setAttribute('opacity', l.sunOp.toFixed(3));
    (e.sunC as SVGElement).setAttribute('fill', l.sunCol);
    e.moon.setAttribute('opacity', l.moonOp.toFixed(3));
    e.moon.setAttribute('transform', 'translate(1210 190)');
    e.rays.setAttribute('opacity', l.raysOp.toFixed(3));
    e.stars.setAttribute('opacity', l.stars.toFixed(3));
    e.far.setAttribute('fill', l.far); e.near.setAttribute('fill', l.near); e.meadow.setAttribute('fill', l.meadow);
    e.warm.setAttribute('fill', l.warmCol); e.warm.setAttribute('opacity', l.warmOp.toFixed(3));
    e.stormOv.setAttribute('opacity', l.stormOp.toFixed(3));
    e.nightOv.setAttribute('opacity', l.nightOp.toFixed(3));
    e.lit.setAttribute('opacity', l.lit.toFixed(3));
    e.glow.setAttribute('opacity', '0');
    e.flies.setAttribute('opacity', l.flies.toFixed(3));
    e.rain.setAttribute('opacity', l.rain.toFixed(3));
    (e.rain as SVGElement).style.display = l.rain > 0.01 ? '' : 'none';
    (e.flies as SVGElement).style.display = l.flies > 0.01 ? '' : 'none';
    for (const c of this.clouds) (c.g as SVGGElement).style.color = l.cloud;
    const nightFg = l.nightOp > 0 ? `brightness(${(1 - l.nightOp * 0.9).toFixed(2)}) saturate(${(1 - l.nightOp * 0.5).toFixed(2)})` : '';
    const stormFg = l.stormOp > 0 ? ` brightness(${(1 - l.stormOp).toFixed(2)})` : '';
    this.fgL.style.filter = this.fgR.style.filter = `blur(1.4px) ${nightFg}${stormFg}`;
  }

  private tick(dt: number) {
    this.t += dt;
    const t = this.t, red = this.reduced, s = dt / 1000, l = this.cur;
    // parallax
    const m = this.mouse;
    const k = red ? 0 : 1 - Math.exp(-dt / 220);
    m.sx += ((red ? 0 : m.x) - m.sx) * (red ? 1 : k); m.sy += ((red ? 0 : m.y) - m.sy) * (red ? 1 : k);
    const par = (g: SVGGElement | HTMLElement, d: number) => {
      const tx = (-m.sx * d).toFixed(2), ty = (-m.sy * d * 0.5).toFixed(2);
      if (g instanceof HTMLElement) g.style.transform = `translate(${tx}px, ${ty}px)`;
      else g.setAttribute('transform', `translate(${tx} ${ty})`);
    };
    par(this.layers.clouds, 2); par(this.layers.far, 4); par(this.layers.farm, 6); par(this.layers.near, 8);
    par(this.layers.lights, 6);
    par(this.fgL, 10); par(this.fgR, 10);
    // clouds drift (60–120 s per screen width), pushed away when escaped
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      if (!red) { c.x += c.speed * s; if (c.x > VW + 200) c.x = -200; }
      const push = l.push * (c.x < VW / 2 ? -1 : 1) * 700 * ease.inOutCubic(Math.min(1, l.push));
      c.g.setAttribute('transform', `translate(${(c.x + push).toFixed(1)} ${c.y})`);
    }
    // rays
    if (l.raysOp > 0.01) this.els.rays.setAttribute('transform', `translate(800 170) rotate(${red ? 0 : ((t / 120) % 360).toFixed(2)})`);
    // windmill 8 s per revolution
    if (!red) {
      this.els.blades.setAttribute('transform', `rotate(${((t / 8000) * 360 * l.windmill % 360).toFixed(2)})`);
      this.els.vane.setAttribute('transform', `translate(0 -34) scale(${Math.cos(t / 2600) > -0.2 ? 1 : -1} 1) rotate(${(Math.sin(t / 900) * 6).toFixed(1)})`);
    }
    // stars twinkle
    if (l.stars > 0.01 && !red) for (let i = (t / 16 | 0) % 3; i < this.stars.length; i += 3) {
      const st = this.stars[i];
      st.setAttribute('opacity', (0.45 + 0.55 * Math.abs(Math.sin(t / 700 + Number(st.dataset.ph)))).toFixed(2));
    }
    // fireflies
    if (l.flies > 0.01) for (const f of this.flies) {
      const fx = f.x + (red ? 0 : Math.sin(t / 1400 * f.sp + f.ph) * 40), fy = f.y + (red ? 0 : Math.cos(t / 1100 * f.sp + f.ph * 2) * 18);
      f.g.setAttribute('transform', `translate(${fx.toFixed(1)} ${fy.toFixed(1)})`);
      f.g.setAttribute('opacity', red ? '0.8' : (0.25 + 0.75 * Math.max(0, Math.sin(t / 600 * f.sp + f.ph))).toFixed(2));
    }
    // rain
    if (l.rain > 0.01) for (const d of this.drops) {
      if (!red) { d.y += d.v * s; d.x -= d.v * 0.27 * s; if (d.y > VH + 30) { d.y = -40; d.x = Math.random() * (VW + 300); } }
      d.el.setAttribute('transform', `translate(${d.x.toFixed(1)} ${d.y.toFixed(1)})`);
    }
    // lightning
    if (this.flashT >= 0) {
      this.flashT += dt;
      const f = this.flashT;
      const op = f < 50 ? f / 50 * 0.85 : f < 120 ? 0.15 : f < 170 ? 0.6 : f < 520 ? 0.6 * (1 - (f - 170) / 350) : 0;
      this.els.flash.setAttribute('opacity', (red ? Math.min(op, 0.35) : op).toFixed(3));
      this.bolt.setAttribute('opacity', f < 260 ? '1' : Math.max(0, 1 - (f - 260) / 200).toFixed(2));
      if (f > 600) { this.flashT = -1; this.els.flash.setAttribute('opacity', '0'); this.bolt.setAttribute('opacity', '0'); }
    }
    // birds every 20–40 s
    if (!red) this.tickBird(dt);
    if (!red) this.tickButterfly(dt);
  }

  private tickBird(dt: number) {
    this.nextBird -= dt;
    if (!this.bird && this.nextBird <= 0 && this.cur.lit < 0.5) {
      const g = document.createElementNS(SVGNS, 'g') as SVGGElement;
      g.innerHTML = `<path class="w" d="M-14 0 Q-7 -8 0 0 Q7 -8 14 0" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
      this.layers.birds.appendChild(g);
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.bird = { g, x: dir > 0 ? -60 : VW + 60, y: 140 + Math.random() * 200, dir, t: 0 };
      this.nextBird = 20000 + Math.random() * 20000;
    }
    const b = this.bird;
    if (!b) return;
    b.t += dt;
    b.x += b.dir * dt * 0.16;
    const flap = Math.sin(b.t / 90);
    b.g.setAttribute('transform', `translate(${b.x.toFixed(1)} ${(b.y + Math.sin(b.t / 600) * 12).toFixed(1)}) scale(1 ${(0.4 + 0.8 * Math.abs(flap)).toFixed(2)})`);
    if (b.x < -100 || b.x > VW + 100) { b.g.remove(); this.bird = null; }
  }

  private startButterfly() {
    const g = this.els.bf as SVGGElement;
    this.fly = { g, t: -6000, phase: 'in', x: VW + 60, y: 700 };
  }

  private tickButterfly(dt: number) {
    const f = this.fly;
    if (!f || f.phase === 'done') return;
    f.t += dt;
    if (f.t < 0) return;
    const land = { x: 1380, y: 918 };
    let flap = Math.abs(Math.sin(f.t / 60));
    if (f.phase === 'in') {
      const k = Math.min(1, f.t / 5200);
      f.x = lerp(VW + 60, land.x, ease.outCubic(k)) + Math.sin(f.t / 300) * 30 * (1 - k);
      f.y = lerp(700, land.y, ease.inOutSine(k)) + Math.cos(f.t / 220) * 22 * (1 - k);
      if (k >= 1) { f.phase = 'rest'; f.t = 0; }
    } else if (f.phase === 'rest') {
      flap = 0.5 + 0.5 * Math.sin(f.t / 700);
      if (f.t > 7000) { f.phase = 'out'; f.t = 0; }
    } else {
      const k = Math.min(1, f.t / 4000);
      f.x = lerp(land.x, 900, k) + Math.sin(f.t / 260) * 40;
      f.y = lerp(land.y, 520, ease.inQuad(k)) + Math.cos(f.t / 200) * 20;
      if (k >= 1) { f.phase = 'done'; f.g.setAttribute('opacity', '0'); return; }
    }
    f.g.setAttribute('opacity', '1');
    f.g.setAttribute('transform', `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) scale(1.3)`);
    const sx = (0.2 + 0.8 * (1 - flap)).toFixed(2);
    f.g.querySelector('.wl')!.setAttribute('transform', `scale(${sx} 1)`);
    f.g.querySelector('.wr')!.setAttribute('transform', `scale(${sx} 1)`);
  }
}

void ease;
