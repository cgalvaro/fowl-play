/**
 * Fowl Play audio — WebAudio synthesis only (design §5). Off by default:
 * nothing is created until unlock(), and volumes start at 0.
 */
import type { AudioKit, SfxId } from '../render/types';

type AmbKind = 'meadow' | 'storm' | 'night' | 'off';

class Synth implements AudioKit {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private comp!: DynamicsCompressorNode;
  private sfxVol = 0;
  private ambVol = 0;
  private noiseBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private ksCache = new Map<number, AudioBuffer>();
  private amb: { kind: AmbKind; panic: 0 | 1 | 2; nodes: AudioNode[]; gain: GainNode | null; timers: number[] } = { kind: 'off', panic: 0, nodes: [], gain: null, timers: [] };
  private wantAmb: { kind: AmbKind; panic: 0 | 1 | 2 } = { kind: 'off', panic: 0 };
  private hat: number | null = null;

  unlock() {
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.ratio.value = 4;
      this.master = c.createGain(); this.master.gain.value = 0.9;
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.sfxVol;
      this.ambBus = c.createGain(); this.ambBus.gain.value = this.ambVol;
      this.sfxBus.connect(this.comp); this.ambBus.connect(this.comp);
      this.comp.connect(this.master); this.master.connect(c.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.wantAmb.kind !== this.amb.kind) this.ambience(this.wantAmb.kind, this.wantAmb.panic);
  }

  setSfx(v: number) {
    this.sfxVol = clamp(v);
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.02);
  }
  setAmbience(v: number) {
    this.ambVol = clamp(v);
    if (this.ctx) this.ambBus.gain.setTargetAtTime(this.ambVol * 0.8, this.ctx.currentTime, 0.1);
    if (this.ctx && this.ambVol > 0 && this.amb.kind !== this.wantAmb.kind) this.ambience(this.wantAmb.kind, this.wantAmb.panic);
  }

  /* ---------- building blocks ---------- */

  private get now() { return this.ctx!.currentTime; }

  private noise(): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const c = this.ctx!, len = c.sampleRate * 2;
    const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (this.noiseBuf = b);
  }
  private brown(): AudioBuffer {
    if (this.brownBuf) return this.brownBuf;
    const c = this.ctx!, len = c.sampleRate * 4;
    const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    return (this.brownBuf = b);
  }

  private env(g: GainNode, t: number, peak: number, a: number, dcy: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
  }

  private osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number, out: AudioNode, a = 0.004) {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    this.env(g, t, peak, a, dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }

  private burst(t: number, dur: number, peak: number, filter: BiquadFilterType, freq: number, q: number, out: AudioNode, sweepTo?: number) {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noise();
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = c.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain();
    this.env(g, t, peak, 0.002, dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  private fm(t: number, carrier: number, ratio: number, index: number, dur: number, peak: number, out: AudioNode, glideTo?: number) {
    const c = this.ctx!;
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.frequency.setValueAtTime(carrier, t);
    mod.frequency.setValueAtTime(carrier * ratio, t);
    if (glideTo) { car.frequency.exponentialRampToValueAtTime(glideTo, t + dur); mod.frequency.exponentialRampToValueAtTime(glideTo * ratio, t + dur); }
    mg.gain.value = index;
    mod.connect(mg).connect(car.frequency);
    this.env(g, t, peak, 0.005, dur);
    car.connect(g).connect(out);
    car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
    return { car, g };
  }

  /** Karplus–Strong plucked string (banjo-ish). */
  private pluck(t: number, freq: number, peak: number, out: AudioNode, dur = 1.1) {
    const c = this.ctx!;
    const key = Math.round(freq);
    let buf = this.ksCache.get(key);
    if (!buf) {
      const sr = c.sampleRate, len = Math.floor(sr * dur);
      buf = c.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      const N = Math.max(2, Math.round(sr / freq));
      const ring = new Float32Array(N);
      for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
      let idx = 0;
      for (let i = 0; i < len; i++) {
        const nxt = (idx + 1) % N;
        const v = (ring[idx] + ring[nxt]) * 0.5 * 0.994;
        d[i] = ring[idx];
        ring[idx] = v;
        idx = nxt;
      }
      this.ksCache.set(key, buf);
    }
    const s = c.createBufferSource(); s.buffer = buf;
    const g = c.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
    s.connect(hp).connect(g).connect(out);
    s.start(t); s.stop(t + dur);
  }

  /* ---------- sfx ---------- */

  play(id: SfxId, opts: { pitch?: number } = {}) {
    if (!this.ctx || this.sfxVol <= 0) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const t = this.now + 0.005, out = this.sfxBus, p = opts.pitch ?? 1;
    const r = (amt: number) => 1 + (Math.random() * 2 - 1) * amt;
    switch (id) {
      case 'thock': {
        const k = p * r(0.04);
        this.burst(t, 0.03, 0.55, 'bandpass', 900 * k, 1.4, out);
        this.osc('sine', 180 * k, 90 * k, t, 0.09, 0.9, out, 0.002);
        this.osc('triangle', 340 * k, 220 * k, t, 0.04, 0.25, out, 0.001);
        break;
      }
      case 'cluck': {
        const n = Math.random() < 0.5 ? 2 : 3;
        for (let i = 0; i < n; i++) this.fm(t + i * 0.075, 520 * p * (1 - i * 0.09) * r(0.03), 1.5, 260, 0.05, 0.22, out, 430 * p * (1 - i * 0.09));
        break;
      }
      case 'hesitate':
        this.osc('sine', 300 * p, 420 * p, t, 0.18, 0.12, out, 0.03);
        this.osc('sine', 600 * p, 840 * p, t, 0.18, 0.03, out, 0.03);
        break;
      case 'hop':
        this.burst(t, 0.012, 0.25 * p, 'highpass', 2200, 0.7, out);
        this.osc('sine', 620 * p, 380 * p, t, 0.03, 0.12, out, 0.001);
        break;
      case 'flutter':
        for (let i = 0; i < 5; i++) this.burst(t + i * 0.04, 0.028, 0.28, 'highpass', 1500 * r(0.2), 0.8, out);
        break;
      case 'eggPop':
        this.osc('sine', 400 * p, 900 * p, t, 0.12, 0.4, out, 0.004);
        this.pluck(t + 0.08, 1320 * p, 0.35, out, 0.5);
        break;
      case 'win':
      case 'winGolden': {
        const notes = [392, 494, 587, 784];
        if (id === 'winGolden') notes.push(988);
        notes.forEach((f, i) => this.pluck(t + i * 0.11, f * p, 0.5, out, 1.2));
        if (id === 'winGolden') for (let i = 0; i < 6; i++) this.osc('sine', 2400 + Math.random() * 1800, 2600 + Math.random() * 1800, t + 0.55 + i * 0.07, 0.12, 0.05, out, 0.002);
        break;
      }
      case 'escape': {
        const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(900 * p, t); o.frequency.exponentialRampToValueAtTime(300 * p, t + 0.5);
        lfo.frequency.value = 7; lg.gain.value = 18; lfo.connect(lg).connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.03); g.gain.setValueAtTime(0.32, t + 0.42); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
        o.connect(g).connect(out); o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6);
        break;
      }
      case 'crow': {
        // "cock-a-doodle-doooo": FM syllables with a vibrato tail
        const syl: [number, number, number, number][] = [[620, 720, 0, 0.1], [700, 820, 0.13, 0.09], [760, 900, 0.25, 0.12], [880, 640, 0.42, 0.55]];
        for (const [f0, f1, d, len] of syl) {
          const { car } = this.fm(t + d, f0 * p, 2.01, 420, len, 0.22, out, f1 * p);
          if (len > 0.3) {
            const c = this.ctx, lfo = c.createOscillator(), lg = c.createGain();
            lfo.frequency.value = 9; lg.gain.value = 28; lfo.connect(lg).connect(car.frequency);
            lfo.start(t + d); lfo.stop(t + d + len + 0.05);
          }
        }
        break;
      }
      case 'undo':
        this.burst(t, 0.16, 0.2, 'bandpass', 2400, 1.2, out, 600);
        this.osc('sine', 520 * p, 300 * p, t, 0.14, 0.14, out, 0.01);
        break;
      case 'lasso':
        this.burst(t, 0.18, 0.22, 'bandpass', 500, 2, out, 2200);
        this.burst(t + 0.2, 0.18, 0.22, 'bandpass', 500, 2, out, 2400);
        this.osc('sine', 300 * p, 760 * p, t + 0.42, 0.12, 0.3, out, 0.005);
        break;
      case 'munch':
        for (let i = 0; i < 3; i++) this.burst(t + i * 0.09, 0.05, 0.32, 'bandpass', 1800 * r(0.2), 1.5, out);
        break;
      case 'click':
        this.osc('sine', 1300 * p, 900 * p, t, 0.018, 0.14, out, 0.001);
        break;
      case 'flip':
        this.burst(t, 0.025, 0.2, 'bandpass', 3200 * p, 1, out);
        this.burst(t + 0.05, 0.02, 0.12, 'bandpass', 2600 * p, 1, out);
        break;
      case 'ribbon':
        this.pluck(t, 784 * p, 0.4, out, 0.9);
        this.pluck(t + 0.12, 1175 * p, 0.4, out, 1.1);
        for (let i = 0; i < 4; i++) this.osc('sine', 3000 + i * 400, 3400 + i * 400, t + 0.25 + i * 0.06, 0.1, 0.05, out, 0.002);
        break;
      case 'thunder':
        this.thunder(t, 0.8 * p);
        break;
    }
  }

  private thunder(t: number, peak: number, out: AudioNode = this.sfxBus) {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.brown();
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + 2.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.06);
    g.gain.exponentialRampToValueAtTime(peak * 0.4, t + 0.5);
    g.gain.exponentialRampToValueAtTime(peak * 0.6, t + 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.2); s.stop(t + 2.7);
  }

  /* ---------- ambience ---------- */

  ambience(kind: AmbKind, panic: 0 | 1 | 2 = 0) {
    this.wantAmb = { kind, panic };
    if (!this.ctx) return;
    if (kind === this.amb.kind) { this.setPanic(panic); return; }
    this.stopAmb();
    if (kind === 'off') return;
    const c = this.ctx, t = this.now;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 1.2);
    g.connect(this.ambBus);
    const nodes: AudioNode[] = [g];
    const timers: number[] = [];
    // wind bed: brown noise, low-passed, slowly breathing
    const wind = c.createBufferSource(); wind.buffer = this.brown(); wind.loop = true;
    const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = kind === 'storm' ? 700 : 380;
    const wg = c.createGain(); wg.gain.value = kind === 'storm' ? 0.5 : 0.22;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.09; lg.gain.value = kind === 'storm' ? 0.2 : 0.1;
    lfo.connect(lg).connect(wg.gain);
    wind.connect(wf).connect(wg).connect(g); wind.start(); lfo.start();
    nodes.push(wind, lfo);
    if (kind === 'storm') {
      const rain = c.createBufferSource(); rain.buffer = this.noise(); rain.loop = true;
      const rf = c.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 2600; rf.Q.value = 0.4;
      const rg = c.createGain(); rg.gain.value = 0.11;
      rain.connect(rf).connect(rg).connect(g); rain.start();
      nodes.push(rain);
      const rumble = () => { if (this.amb.kind !== 'storm') return; this.thunder(this.now, 0.35, g); timers.push(window.setTimeout(rumble, 8000 + Math.random() * 9000)); };
      timers.push(window.setTimeout(rumble, 4000));
    }
    if (kind === 'meadow') {
      const chirp = () => {
        if (this.amb.kind !== 'meadow' || !this.ctx) return;
        const t0 = this.now, n = 2 + ((Math.random() * 3) | 0), base = 2200 + Math.random() * 1600;
        for (let i = 0; i < n; i++) this.fm(t0 + i * (0.07 + Math.random() * 0.05), base * (1 + Math.random() * 0.15), 0.5, 600, 0.05, 0.05, g, base * 1.35);
        timers.push(window.setTimeout(chirp, 3000 + Math.random() * 5000));
      };
      timers.push(window.setTimeout(chirp, 1200));
    }
    if (kind === 'night') {
      const cricket = () => {
        if (this.amb.kind !== 'night' || !this.ctx) return;
        const t0 = this.now;
        for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) this.osc('sine', 4600, 4600, t0 + k * 0.32 + i * 0.03, 0.018, 0.03, g, 0.002);
        timers.push(window.setTimeout(cricket, 900 + Math.random() * 1800));
      };
      timers.push(window.setTimeout(cricket, 600));
      const owl = () => {
        if (this.amb.kind !== 'night' || !this.ctx) return;
        const t0 = this.now;
        this.osc('sine', 420, 380, t0, 0.35, 0.05, g, 0.06); this.osc('sine', 400, 360, t0 + 0.5, 0.5, 0.05, g, 0.06);
        timers.push(window.setTimeout(owl, 14000 + Math.random() * 12000));
      };
      timers.push(window.setTimeout(owl, 7000));
    }
    this.amb = { kind, panic: 0, nodes, gain: g, timers };
    this.setPanic(panic);
  }

  private setPanic(p: 0 | 1 | 2) {
    this.amb.panic = p;
    if (this.hat !== null) { clearInterval(this.hat); this.hat = null; }
    if (p >= 2 && this.ctx && this.amb.gain) {
      const g = this.amb.gain;
      let i = 0;
      this.hat = window.setInterval(() => { if (!this.ctx) return; this.burst(this.now, 0.03, i++ % 2 ? 0.05 : 0.09, 'highpass', 7000, 0.7, g); }, 230);
    }
  }

  private stopAmb() {
    const a = this.amb;
    for (const tm of a.timers) clearTimeout(tm);
    if (this.hat !== null) { clearInterval(this.hat); this.hat = null; }
    if (a.gain && this.ctx) {
      const g = a.gain, t = this.now;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      const nodes = a.nodes;
      window.setTimeout(() => { for (const n of nodes) { try { (n as AudioScheduledSourceNode).stop?.(); } catch { /* */ } n.disconnect(); } }, 900);
    }
    this.amb = { kind: 'off', panic: 0, nodes: [], gain: null, timers: [] };
  }
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export const audio: AudioKit = new Synth();
