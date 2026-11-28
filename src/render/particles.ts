/** Pooled SVG particle system: dust, feathers, crumbs, confetti, straw, sparks. */
import { ticker } from './tween';

export type PKind = 'dust' | 'feather' | 'crumb' | 'confetti' | 'straw' | 'spark' | 'kernel' | 'speed' | 'heart';

const INK = '#2E2418';
const SVGNS = 'http://www.w3.org/2000/svg';

function shapeFor(kind: PKind, color: string): string {
  switch (kind) {
    case 'dust': return `<circle r="4.2" fill="${color}"/><circle cx="2.6" cy="-1.6" r="2.8" fill="${color}"/>`;
    case 'feather': return `<path d="M0 -7 C3.6 -3.4 3.4 3.4 0 7.4 C-3.4 3.4 -3.6 -3.4 0 -7Z" fill="${color}" stroke="${INK}" stroke-width="1"/><path d="M0 -5 V7.6" stroke="#CDBFA6" stroke-width=".8"/>`;
    case 'crumb': return `<rect x="-1.8" y="-1.6" width="3.6" height="3.2" rx="1" fill="${color}" stroke="${INK}" stroke-width=".7"/>`;
    case 'kernel': return `<ellipse rx="1.9" ry="2.3" fill="${color}" stroke="${INK}" stroke-width=".7"/>`;
    case 'confetti': return `<rect x="-2.4" y="-4" width="4.8" height="8" rx="1" fill="${color}" stroke="${INK}" stroke-width=".7"/>`;
    case 'straw': return `<path d="M-5 0 H5" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/><path d="M-5 0 H5" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'spark': return `<path d="M0 -5 C0.6 -1 1 -0.6 5 0 C1 0.6 0.6 1 0 5 C-0.6 1 -1 0.6 -5 0 C-1 -0.6 -0.6 -1 0 -5Z" fill="${color}" stroke="#C99A2B" stroke-width=".6"/>`;
    case 'speed': return `<path d="M-9 0 H9" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'heart': return `<path d="M0 3 C-5 -1 -4 -5 -1.6 -5 C-0.6 -5 0 -4 0 -3.4 C0 -4 0.6 -5 1.6 -5 C4 -5 5 -1 0 3Z" fill="${color}" stroke="${INK}" stroke-width=".8"/>`;
  }
}

export interface EmitOpts {
  count?: number;
  x: number; y: number;
  /** spread radius of spawn positions */
  jitter?: number;
  angle?: number;      // radians, direction of the burst centre (default: radial)
  arc?: number;        // radians of spread around `angle` (default 2π)
  speed?: [number, number]; // units / s
  gravity?: number;    // units / s²
  drag?: number;       // per second (0..)
  life?: [number, number]; // ms
  colors?: string[];
  size?: [number, number];
  spin?: number;       // deg / s max
  sway?: number;       // horizontal sway amplitude (feathers)
  fadeIn?: number;     // 0..1 of life
  grow?: number;       // scale multiplier at end
  squashY?: number;    // y scale for "flat" ground dust
  vy0?: number;        // extra initial vy
  rotate?: boolean;    // align to velocity (speed lines)
}

interface Particle {
  el: SVGGElement; kind: PKind;
  x: number; y: number; vx: number; vy: number; g: number; drag: number;
  rot: number; spin: number; age: number; life: number; size: number; grow: number;
  sway: number; phase: number; fadeIn: number; sy: number; align: boolean; ox: number;
}

export class Particles {
  enabled = true;
  private live: Particle[] = [];
  private free = new Map<string, SVGGElement[]>();
  private stop: () => void;
  constructor(private layer: SVGGElement, private cap = 180) {
    this.stop = ticker.add((_n, dt) => this.update(dt));
  }

  emit(kind: PKind, o: EmitOpts) {
    if (!this.enabled) return;
    const n = o.count ?? 6;
    for (let i = 0; i < n; i++) {
      if (this.live.length >= this.cap) this.kill(this.live[0]);
      const colors = o.colors ?? ['#F1E3C2'];
      const color = colors[(Math.random() * colors.length) | 0];
      const el = this.take(kind, color);
      const arc = o.arc ?? Math.PI * 2;
      const a = (o.angle ?? 0) + (Math.random() - 0.5) * arc;
      const sp = rand(o.speed ?? [40, 90]);
      const j = o.jitter ?? 0;
      const p: Particle = {
        el, kind,
        x: o.x + (Math.random() - 0.5) * 2 * j, y: o.y + (Math.random() - 0.5) * 2 * j * (o.squashY ?? 1),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (o.squashY ?? 1) + (o.vy0 ?? 0),
        g: o.gravity ?? 0, drag: o.drag ?? 0, rot: Math.random() * 360, spin: (Math.random() - 0.5) * 2 * (o.spin ?? 0),
        age: 0, life: rand(o.life ?? [400, 600]), size: rand(o.size ?? [0.8, 1.2]), grow: o.grow ?? 1,
        sway: o.sway ?? 0, phase: Math.random() * 6.28, fadeIn: o.fadeIn ?? 0, sy: 1, align: !!o.rotate, ox: 0,
      };
      if (p.align) p.rot = (a * 180) / Math.PI;
      this.live.push(p);
      this.layer.appendChild(el);
      this.apply(p);
    }
  }

  clear() { for (const p of [...this.live]) this.kill(p); }
  destroy() { this.clear(); this.stop(); }

  private take(kind: PKind, color: string): SVGGElement {
    const key = kind + color;
    const pool = this.free.get(key);
    if (pool && pool.length) return pool.pop()!;
    const g = document.createElementNS(SVGNS, 'g') as SVGGElement;
    g.innerHTML = shapeFor(kind, color);
    g.dataset.key = key;
    g.style.pointerEvents = 'none';
    return g;
  }

  private kill(p: Particle) {
    const i = this.live.indexOf(p);
    if (i >= 0) this.live.splice(i, 1);
    p.el.remove();
    const key = p.el.dataset.key!;
    if (!this.free.has(key)) this.free.set(key, []);
    this.free.get(key)!.push(p.el);
  }

  private apply(p: Particle) {
    const k = p.age / p.life;
    let op = k < p.fadeIn ? k / p.fadeIn : 1 - Math.max(0, (k - 0.55) / 0.45);
    if (p.kind === 'dust') op = (1 - k) * 0.95;
    const s = p.size * (1 + (p.grow - 1) * k);
    const sx = p.x + p.ox;
    p.el.setAttribute('transform', `translate(${sx.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.rot.toFixed(0)}) scale(${s.toFixed(3)})`);
    p.el.setAttribute('opacity', op.toFixed(3));
  }

  private update(dt: number) {
    if (!this.live.length) return;
    const s = dt / 1000;
    for (const p of [...this.live]) {
      p.age += dt;
      if (p.age >= p.life) { this.kill(p); continue; }
      p.vy += p.g * s;
      const d = Math.max(0, 1 - p.drag * s);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * s; p.y += p.vy * s;
      if (p.sway) { p.ox = Math.sin(p.age / 260 + p.phase) * p.sway; p.rot = Math.sin(p.age / 260 + p.phase) * 40; }
      else if (!p.align) p.rot += p.spin * s;
      this.apply(p);
    }
  }
}

const rand = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0]);
