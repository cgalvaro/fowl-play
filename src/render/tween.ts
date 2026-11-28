/**
 * Tiny tween engine on requestAnimationFrame (design §4).
 * One shared ticker; each view owns an Animator with its own timescale,
 * reduced-motion handling and skip/abort support.
 */

export type Ease = (t: number) => number;

const c1 = 1.70158, c3 = c1 + 1;
export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outSine: (t: number) => Math.sin((t * Math.PI) / 2),
  outBack: (t: number) => 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2),
  outBackBig: (t: number) => { const a = 2.6, b = a + 1; return 1 + b * Math.pow(t - 1, 3) + a * Math.pow(t - 1, 2); },
  inBack: (t: number) => c3 * t * t * t - c1 * t * t,
  outElastic: (t: number) => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
  /** Damped spring settling at 1. */
  spring: (t: number) => 1 - Math.exp(-6.5 * t) * Math.cos(t * 13),
  outBounce: (t: number) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

type TickFn = (now: number, dt: number) => void;

class Ticker {
  private fns = new Set<TickFn>();
  private raf = 0;
  private last = 0;
  add(fn: TickFn): () => void {
    this.fns.add(fn);
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
    return () => this.fns.delete(fn);
  }
  private loop = (now: number) => {
    const dt = Math.min(100, now - this.last);
    this.last = now;
    for (const fn of Array.from(this.fns)) {
      try { fn(now, dt); } catch (e) { console.error(e); this.fns.delete(fn); }
    }
    this.raf = this.fns.size ? requestAnimationFrame(this.loop) : 0;
  };
}
export const ticker = new Ticker();

interface Running {
  t: number;
  dur: number;
  fn: (k: number) => void;
  ease: Ease;
  resolve: () => void;
  real: boolean;
}

export interface TweenOpts {
  /** A fade keeps 120 ms under reduced motion (design §4). */
  fade?: boolean;
  /** Ignore the animator's timescale (e.g. UI pulses during replays). */
  real?: boolean;
}

export class Animator {
  timeScale = 1;
  reduced = false;
  private running = new Set<Running>();
  private skipping = false;
  private stop: () => void;
  private waits = new Set<{ t: number; dur: number; resolve: () => void }>();

  constructor() {
    this.stop = ticker.add((_now, dt) => this.step(dt));
  }

  get skippingNow() { return this.skipping; }

  /** Run fn(k) with eased k from 0→1 over `dur` ms. */
  tween(dur: number, fn: (k: number) => void, e: Ease = ease.linear, opts: TweenOpts = {}): Promise<void> {
    let d = dur;
    if (this.reduced) d = opts.fade ? Math.min(120, dur) : 0;
    if (this.skipping || d <= 0) { fn(e(1)); return Promise.resolve(); }
    fn(e(0));
    return new Promise((resolve) => {
      this.running.add({ t: 0, dur: d, fn, ease: e, resolve, real: !!opts.real });
    });
  }

  wait(ms: number): Promise<void> {
    if (this.reduced || this.skipping || ms <= 0) return Promise.resolve();
    return new Promise((resolve) => this.waits.add({ t: 0, dur: ms, resolve }));
  }

  /** Complete every running tween instantly; while skipping, new ones finish at once too. */
  skip(on = true) {
    this.skipping = on;
    if (!on) return;
    for (const r of Array.from(this.running)) { r.fn(r.ease(1)); r.resolve(); }
    this.running.clear();
    for (const w of Array.from(this.waits)) w.resolve();
    this.waits.clear();
  }

  get active() { return this.running.size + this.waits.size > 0; }

  private step(dt: number) {
    const sdt = dt * this.timeScale;
    for (const r of Array.from(this.running)) {
      r.t += r.real ? dt : sdt;
      const k = Math.min(1, r.t / r.dur);
      r.fn(r.ease(k));
      if (k >= 1) { this.running.delete(r); r.resolve(); }
    }
    for (const w of Array.from(this.waits)) {
      w.t += sdt;
      if (w.t >= w.dur) { this.waits.delete(w); w.resolve(); }
    }
  }

  destroy() {
    this.skip(true);
    this.stop();
  }
}

/** Interpolate #rrggbb colours. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseHex(a), pb = parseHex(b);
  const r = Math.round(lerp(pa[0], pb[0], t)), g = Math.round(lerp(pa[1], pb[1], t)), bl = Math.round(lerp(pa[2], pb[2], t));
  return '#' + [r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('');
}
export function parseHex(h: string): [number, number, number] {
  const s = h.replace('#', '');
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6);
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
}
