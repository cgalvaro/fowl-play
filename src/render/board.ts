/**
 * BoardView — the animated turf-island diorama (design §3.1, §4, §8b).
 * Imperative SVG; static tile art is built once per board size, everything that
 * moves is mutated through transforms.
 */
import type { BoardDef, Cell, ChickenId, EggKind, GameState, Hop, TurnEvent } from '../engine/types';
import type { BoardView, BoardViewOptions, BoardCue, ReplayFn } from './types';
import { fenceSVG, baleSVG, cornSVG, tuftSVG, flowerSVG, footprintSVG, puffSVG, eggShape, sparkleSVG, MALLET_CURSOR } from '../art/props';
import { NEST_BACK, NEST_FRONT } from '../art/chicken';
import { P } from '../art/palette';
import {
  R, SQ, HW, ROW, SKIRT, CLIFF, INSET, OUTER_DROP, center, hexVerts, ptsAttr, islandSize, isEdge, neighbor, hexDistance,
  hash01, spiralOrder, nearestEdgeVector, type Pt, cellName,
} from './geom';
import { Animator, ease, lerp, ticker, clamp } from './tween';
import { Particles } from './particles';
import { ChickenRig, HEN_SCALE, type Tension } from './rig';
import { audio } from '../audio';
import type { SfxId, SkyId } from './types';

const SVGNS = 'http://www.w3.org/2000/svg';
const PS = 1.2;            // prop scale
const PROP_DY = -6;        // prop origin relative to hex centre
const FEET_DY = 5;         // chicken feet relative to hex centre
const PADX = 40, PADT = 92, PADB = 50;
let UID = 0;

type PropKind = 'fence' | 'bale' | 'corn';
interface PropRec { kind: PropKind; el: SVGGElement; cell: Cell; jitter: number }
interface RowLayers { g: SVGGElement; tiles: SVGGElement; decor: SVGGElement; props: SVGGElement }

function mk<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (parent) parent.appendChild(e);
  return e;
}

export function initialState(board: BoardDef): GameState {
  return {
    board, fences: [], corn: [...board.corn], pos: board.start, prevDir: null, chickenTurns: 0,
    jumpUsed: false, skipNext: false, lastFence: null, undosUsed: 0, status: 'playing', trail: [],
  };
}

export class Board implements BoardView {
  private opts: BoardViewOptions = { interactive: true };
  private host: HTMLElement | null = null;
  private svg!: SVGSVGElement;
  private anim = new Animator();
  private fx!: Particles;
  private uid = ++UID;
  private size = 11;
  private builtSize = -1;
  private def: BoardDef | null = null;
  private state: GameState | null = null;
  private stage!: SVGGElement;
  private camera!: SVGGElement;
  private island!: SVGGElement;
  private base!: SVGGElement;
  private rowsG!: SVGGElement;
  private rows: RowLayers[] = [];
  private fxG!: SVGGElement;
  private ui!: SVGGElement;
  private hit!: SVGGElement;
  private tiles: SVGGElement[] = [];
  private tileLift: number[] = [];
  private tufts = new Map<Cell, SVGGElement>();
  private props = new Map<Cell, PropRec>();
  private rig: ChickenRig | null = null;
  private rigCell: Cell = -1;
  private nest: { back: SVGGElement; front: SVGGElement; egg?: SVGGElement; rays?: SVGGElement } | null = null;
  private prints: { el: SVGGElement; age: number }[] = [];
  private feathersLeft: SVGGElement | null = null;
  private hover: Cell | null = null;
  private outline!: SVGPolygonElement;
  private ghost!: SVGGElement;
  private ghostInner!: SVGGElement;
  private nope!: SVGGElement;
  private cursorRing!: SVGGElement;
  private cursorCell: Cell | null = null;
  private queued: { cell: Cell; el: SVGGElement } | null = null;
  private bubble: { g: SVGGElement; until: number; t: number } | null = null;
  private numbers!: SVGGElement;
  private coordsG!: SVGGElement;
  private cam = { x: 0, y: 0, s: 1, fx: 0, fy: 0, nudge: 0 };
  private busyN = 0;
  private gen = 0;
  private skippable = false;
  private clickCbs: ((c: Cell) => void)[] = [];
  private hoverCbs: ((c: Cell | null) => void)[] = [];
  private cueCbs: ((c: BoardCue) => void)[] = [];
  private replayFn: ReplayFn | null = null;
  private stopTick: (() => void) | null = null;
  private time = 0;
  private escapedAt: Pt | null = null;
  private introHidden = false;
  private chickenHidden = false;
  private touchPreview: Cell | null = null;
  private ro: ResizeObserver | null = null;

  get busy() { return this.busyN > 0; }

  /* ================= lifecycle ================= */

  mount(el: HTMLElement) {
    this.host = el;
    const svg = mk('svg', { xmlns: SVGNS, class: 'fpb', role: 'img', 'aria-label': 'Fowl Play board' });
    svg.style.cssText = 'display:block;width:100%;height:100%;overflow:visible;user-select:none;-webkit-user-select:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;outline:none';
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.svg = svg;
    const id = this.uid;
    const defs = mk('defs', {}, svg);
    defs.innerHTML = `<radialGradient id="fpb-sh-${id}"><stop offset="0" stop-color="${P.ink}" stop-opacity=".3"/><stop offset=".6" stop-color="${P.ink}" stop-opacity=".14"/><stop offset="1" stop-color="${P.ink}" stop-opacity="0"/></radialGradient>
<radialGradient id="fpb-ray-${id}" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(150)"><stop offset="0" stop-color="#FFF6C8" stop-opacity=".95"/><stop offset=".55" stop-color="${P.gold}" stop-opacity=".45"/><stop offset="1" stop-color="${P.gold}" stop-opacity="0"/></radialGradient>
<radialGradient id="fpb-glow-${id}"><stop offset="0" stop-color="#FFF6C8" stop-opacity=".9"/><stop offset="1" stop-color="#FFE08A" stop-opacity="0"/></radialGradient>`;
    const style = mk('style', {}, svg);
    style.textContent = `.fpb .tile{transition:none}.fpb.hc .top{stroke:${P.ink};stroke-width:2.5px}.fpb.hc .tile .hl{display:none}
.fpb text{font-family:Nunito,system-ui,sans-serif}.fpb .bark text{font-family:"Patrick Hand",Nunito,cursive}`;
    this.stage = mk('g', {}, svg);
    this.camera = mk('g', { class: 'camera' }, this.stage);
    this.island = mk('g', { class: 'island' }, this.camera);
    this.base = mk('g', { class: 'base' }, this.island);
    this.rowsG = mk('g', { class: 'rows' }, this.island);
    this.fxG = mk('g', { class: 'fx' }, this.camera);
    this.fxG.style.pointerEvents = 'none';
    this.ui = mk('g', { class: 'ui' }, this.camera);
    this.numbers = mk('g', { class: 'numbers' }, this.ui);
    this.numbers.style.pointerEvents = 'none';
    this.coordsG = mk('g', { class: 'coords' }, this.ui);
    this.coordsG.style.pointerEvents = 'none';
    this.hit = mk('g', { class: 'hit' }, this.camera);
    this.fx = new Particles(this.fxG);
    // shared hover pieces
    this.outline = mk('polygon', { fill: '#fff', 'fill-opacity': '.14', stroke: '#fff', 'stroke-width': 2.2, 'stroke-dasharray': '5 3.6', 'stroke-linejoin': 'round' });
    this.outline.style.pointerEvents = 'none';
    this.ghost = mk('g', { class: 'ghost', opacity: '.5' });
    this.ghost.style.pointerEvents = 'none';
    this.ghostInner = mk('g', {}, this.ghost);
    this.nope = mk('g', { class: 'nope' });
    this.nope.innerHTML = `<circle r="7.5" fill="${P.cream}" stroke="${P.ink}" stroke-width="1.6"/><path d="M-3 -3 L3 3 M3 -3 L-3 3" stroke="${P.danger}" stroke-width="2.4" stroke-linecap="round"/>`;
    this.nope.style.pointerEvents = 'none';
    this.cursorRing = mk('g', { class: 'kbd' });
    this.cursorRing.style.pointerEvents = 'none';

    svg.addEventListener('pointermove', this.onMove);
    svg.addEventListener('pointerleave', this.onLeave);
    svg.addEventListener('pointerdown', this.onDown);
    svg.addEventListener('click', this.onClick);
    el.appendChild(svg);
    this.stopTick = ticker.add((_n, dt) => this.tick(dt));
    this.applyOptions();
    this.setLighting(this.lighting);
    if (this.state) this.load(this.state);
    else if (this.def) this.loadBoardDef(this.def);
    else this.buildStatic(11);
  }

  destroy() {
    this.stopTick?.();
    this.anim.destroy();
    this.fx?.destroy();
    this.ro?.disconnect();
    this.svg?.remove();
    this.host = null;
  }

  setOptions(o: Partial<BoardViewOptions>) {
    this.opts = { ...this.opts, ...o };
    if (this.svg) this.applyOptions();
  }

  private applyViewBox() {
    if (!this.svg) return;
    const isl = islandSize(this.size);
    const c = !!this.opts.compact;
    const px = c ? 10 : PADX, pt = c ? 46 : PADT, pb = c ? 16 : PADB;
    this.svg.setAttribute('viewBox', `${-px} ${-pt} ${(isl.w + 2 * px).toFixed(1)} ${(isl.h + pt + pb).toFixed(1)}`);
  }

  private applyOptions() {
    this.applyViewBox();
    const o = this.opts;
    this.anim.reduced = !!o.reducedMotion;
    if (this.rig) this.rig.reduced = !!o.reducedMotion;
    this.fx.enabled = !o.reducedMotion && !o.compact;
    this.svg.classList.toggle('hc', !!o.highContrast);
    this.svg.style.pointerEvents = o.compact || !o.interactive ? 'none' : '';
    this.hit.style.display = o.compact || !o.interactive ? 'none' : '';
    this.coordsG.style.display = o.coords && !o.compact ? '' : 'none';
    if (!o.interactive || o.compact) this.setHover(null);
  }

  private lighting: { sky: SkyId; night: boolean } = { sky: 'afternoon', night: false };
  private flies: { g: SVGGElement; x: number; y: number; ph: number; sp: number }[] = [];

  /** Match the board's light to the scene (night moonlight, storm gloom, golden warmth). */
  setLighting(o: { sky: SkyId; night: boolean }) {
    this.lighting = o;
    if (!this.svg) return;
    const f = o.night ? 'brightness(.66) saturate(.72) hue-rotate(10deg) contrast(1.05)'
      : o.sky === 'storm' ? 'brightness(.86) saturate(.8)'
      : o.sky === 'sunset' ? 'sepia(.16) saturate(1.12) hue-rotate(-6deg)'
      : o.sky === 'golden' ? 'sepia(.12) saturate(1.1)'
      : o.sky === 'dawn' ? 'sepia(.08) saturate(1.04)'
      : 'none';
    this.island.style.transition = this.opts.reducedMotion ? 'filter .12s' : 'filter .9s ease';
    this.island.style.filter = f;
    // fireflies over the island at night
    for (const fl of this.flies) fl.g.remove();
    this.flies = [];
    if (o.night && !this.opts.compact) {
      const isl = islandSize(this.size);
      for (let i = 0; i < 12; i++) {
        const g = mk('g', { class: 'firefly' }, this.fxG);
        g.innerHTML = `<circle r="9" fill="url(#fpb-glow-${this.uid})" opacity=".8"/><circle r="1.8" fill="#FFF7B8"/>`;
        this.flies.push({ g, x: Math.random() * isl.w, y: Math.random() * isl.h * 0.8, ph: Math.random() * 6.28, sp: 0.5 + Math.random() });
      }
    }
  }

  setReplayEngine(fn: ReplayFn) { this.replayFn = fn; }
  onCellClick(cb: (cell: Cell) => void) { this.clickCbs.push(cb); }
  onCellHover(cb: (cell: Cell | null) => void) { this.hoverCbs.push(cb); }
  onCue(cb: (c: BoardCue) => void) { this.cueCbs.push(cb); }

  private cue(c: BoardCue) { for (const cb of this.cueCbs) cb(c); }
  private sfx(id: SfxId, pitch?: number) {
    if (this.opts.compact || this.opts.sound === false) return;
    audio.play(id, pitch ? { pitch } : undefined);
    this.cue(id);
  }

  /* ================= static island ================= */

  private buildStatic(size: number) {
    this.size = size;
    if (this.builtSize === size) return;
    this.builtSize = size;
    const n = size, isl = islandSize(n);
    this.applyViewBox();
    // --- base: contact shadow, cliff (union outline trick), soil bed
    const strokes: string[] = [], cliffs: string[] = [], beds: string[] = [];
    const bands: [number, number, string][] = [[0, 3.4, P.grassDark], [3.4, 14, P.soil], [14, 24, P.clay], [24, 27, '#C98A4E'], [27, CLIFF, P.soil2]];
    const boneCell = (n - 1) * n + Math.floor(n * 0.62);
    for (let cell = 0; cell < n * n; cell++) {
      const { x, y } = center(cell, n);
      const v = hexVerts(x, y, R);
      const c = cell % n, r = Math.floor(cell / n);
      beds.push(`<polygon points="${ptsAttr(v)}"/>`);
      strokes.push(`<polygon points="${ptsAttr(v)}"/>`);
      const perim = r === n - 1 || c === 0 || c === n - 1;
      if (!perim) continue;
      const v2 = v[2], v3 = v[3], v4 = v[4];
      const off = (p: Pt, d: number) => ({ x: p.x, y: p.y + d });
      const shape = [v4, v3, v2, off(v2, CLIFF), off(v3, CLIFF), off(v4, CLIFF)];
      strokes.push(`<polygon points="${ptsAttr(shape)}"/>`);
      let s = '';
      for (const [a, b, col] of bands) {
        s += `<polygon points="${ptsAttr([off(v4, a), off(v3, a), off(v2, a), off(v2, b), off(v3, b), off(v4, b)])}" fill="${col}"/>`;
      }
      // turf overhang lip with a scalloped underside
      const lipPts: Pt[] = [];
      const seg = (a: Pt, b: Pt) => { const k = 6; for (let i = 0; i <= k; i++) { const t = i / k; lipPts.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) + (i % 2 ? 6.4 : 4.2) + hash01(cell * 7 + i, 9) * 1.4 }); } };
      seg(v4, v3); seg(v3, v2);
      s += `<polygon points="${ptsAttr([{ x: v4.x - 0.8, y: v4.y - 0.5 }, v3, { x: v2.x + 0.8, y: v2.y - 0.5 }, ...lipPts.reverse()])}" fill="${P.grassDark}"/>`;
      // right face shade + corner edge
      s += `<polygon points="${ptsAttr([v3, v2, off(v2, CLIFF), off(v3, CLIFF)])}" fill="${P.ink}" opacity=".17"/>`;
      s += `<path d="M${v3.x.toFixed(1)} ${(v3.y + 3).toFixed(1)} V${(v3.y + CLIFF).toFixed(1)}" stroke="${P.soil3}" stroke-width="1" opacity=".55"/>`;
      // strata texture dashes
      const h1 = hash01(cell, 3), h2 = hash01(cell, 4);
      s += `<path d="M${(v4.x + 4 + h1 * 6).toFixed(1)} ${(v4.y + 9 + h1 * 3).toFixed(1)} h4 M${(v3.x + 3 + h2 * 6).toFixed(1)} ${(v3.y + 7 - h2 * 2).toFixed(1)} h3.4" stroke="${P.soil2}" stroke-width="1.2" stroke-linecap="round"/>`;
      if (r === n - 1) {
        // pebbles, roots
        const px = lerp(v4.x, v2.x, 0.2 + h1 * 0.6), py = v3.y + 25 + h2 * 4;
        s += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="2.8" ry="2" fill="#A8977F" stroke="${P.ink}" stroke-width=".9"/>`;
        if (h2 > 0.5) s += `<ellipse cx="${(px + 9).toFixed(1)}" cy="${(py - 8).toFixed(1)}" rx="1.9" ry="1.4" fill="#C4B49A" stroke="${P.ink}" stroke-width=".8"/>`;
        if (hash01(cell, 7) > 0.45) {
          const rx = lerp(v4.x, v2.x, 0.3 + hash01(cell, 8) * 0.4);
          s += `<path d="M${rx.toFixed(1)} ${(lerp(v4.y, v3.y, 0.5) + CLIFF - 1).toFixed(1)} q-2 5 1 8 q2 3 -1 6" stroke="${P.soil3}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
        }
        if (cell === boneCell) {
          s += `<g transform="translate(${(v3.x - 4).toFixed(1)} ${(v3.y + 15.5).toFixed(1)}) rotate(-12)"><path d="M-6 0 H6" stroke="${P.ink}" stroke-width="4.2" stroke-linecap="round"/><path d="M-6 0 H6" stroke="#F6EEDC" stroke-width="2.4" stroke-linecap="round"/><g fill="#F6EEDC" stroke="${P.ink}" stroke-width=".9"><circle cx="-7" cy="-1.6" r="1.8"/><circle cx="-7" cy="1.6" r="1.8"/><circle cx="7" cy="-1.6" r="1.8"/><circle cx="7" cy="1.6" r="1.8"/></g></g>`;
        }
      }
      cliffs.push(s);
    }
    // bottom silhouette line
    this.base.innerHTML = `<ellipse cx="${(isl.w / 2).toFixed(1)}" cy="${(isl.h + 10).toFixed(1)}" rx="${(isl.w * 0.66).toFixed(1)}" ry="56" fill="url(#fpb-sh-${this.uid})"/>
<g fill="none" stroke="${P.ink}" stroke-width="4.4" stroke-linejoin="round">${strokes.join('')}</g>
<g>${cliffs.join('')}</g><g fill="${P.soil3}">${beds.join('')}</g>`;

    // --- rows
    this.rowsG.innerHTML = '';
    this.rows = [];
    this.tiles = [];
    this.tileLift = new Array(n * n).fill(0);
    this.tufts.clear();
    const colors = [P.meadow, P.meadow2, P.meadow3];
    for (let r = 0; r < n; r++) {
      const g = mk('g', { class: 'row' }, this.rowsG);
      const tiles = mk('g', {}, g), decor = mk('g', {}, g), props = mk('g', {}, g);
      this.rows.push({ g, tiles, decor, props });
      for (let c = 0; c < n; c++) {
        const cell = r * n + c;
        const { x, y } = center(cell, n);
        const edge = isEdge(cell, n);
        const v = hexVerts(x, y, R);
        const fill = edge ? ((c + r) % 2 ? '#A9D884' : '#AFDB8B') : colors[(c + 2 * r) % 3];
        const off = (p: Pt, d: number) => ({ x: p.x, y: p.y + d });
        const hv = hexVerts(x, y, R - 1.5);
        const hl = edge ? '#D2EDB6' : '#B4DE98';
        // hidden skirt, revealed only while a hovered tile lifts
        const D = 8;
        const liftSkirt = `<g class="lift" display="none"><polygon points="${ptsAttr([v[4], v[3], off(v[3], D), off(v[4], D)])}" fill="${P.soil}"/><polygon points="${ptsAttr([v[3], v[2], off(v[2], D), off(v[3], D)])}" fill="${P.soil2}"/><polyline points="${ptsAttr([v[4], v[3], v[2]])}" fill="none" stroke="${P.grassDark}" stroke-width="2.4"/></g>`;
        // one continuous step down to the lower outer ring (inner tiles bordering the field to the south)
        let step = '';
        if (!edge) {
          const dropD = OUTER_DROP + 1;
          if (isEdge(neighbor(cell, 4, n), n)) step += `<polygon points="${ptsAttr([v[4], v[3], off(v[3], dropD), off(v[4], dropD)])}" fill="${P.soil}"/>`;
          if (isEdge(neighbor(cell, 5, n), n)) step += `<polygon points="${ptsAttr([v[3], v[2], off(v[2], dropD), off(v[3], dropD)])}" fill="${P.soil2}"/>`;
          if (step) step += `<polyline points="${ptsAttr([v[4], v[3], v[2]])}" fill="none" stroke="${P.grassDark}" stroke-width="1.6"/>`;
        }
        const tg = mk('g', { class: 'tile', 'data-cell': cell }, tiles);
        tg.innerHTML = `${liftSkirt}${step}<polygon class="top" points="${ptsAttr(v)}" fill="${fill}" stroke="#4F8A3A" stroke-opacity=".42" stroke-width="1" stroke-linejoin="round"/>
<polyline class="hl" points="${ptsAttr([hv[4], hv[5], hv[0], hv[1]])}" fill="none" stroke="${hl}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
<polyline class="hl" points="${ptsAttr([hv[1], hv[2], hv[3], hv[4]])}" fill="none" stroke="${P.ink}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity=".13"/>`;
        this.tiles.push(tg);
        // decor
        const h = hash01(cell, 11);
        if (!edge && h > 0.72) {
          const t = mk('g', { class: 'tuft' }, decor);
          const tx = x + (hash01(cell, 12) - 0.5) * 16, ty = y + (hash01(cell, 13) - 0.5) * 8;
          t.dataset.x = String(tx); t.dataset.y = String(ty);
          t.setAttribute('transform', `translate(${tx.toFixed(1)} ${ty.toFixed(1)})`);
          t.innerHTML = tuftSVG(cell);
          this.tufts.set(cell, t);
        } else if (!edge && h > 0.66) {
          decor.insertAdjacentHTML('beforeend', `<g transform="translate(${(x + (hash01(cell, 14) - 0.5) * 18).toFixed(1)} ${(y + (hash01(cell, 15) - 0.5) * 8).toFixed(1)})"><ellipse rx="2.4" ry="1.5" fill="#6FAE52"/><ellipse cx="2.6" cy="-.6" rx="1.8" ry="1.2" fill="#77B65A"/></g>`);
        }
        if (edge && h > 0.4) {
          const fc = [P.white, P.pink, P.flowerY][Math.floor(hash01(cell, 16) * 3)];
          const fx = x + (hash01(cell, 17) - 0.5) * 18, fy = y + (hash01(cell, 18) - 0.5) * 8;
          decor.insertAdjacentHTML('beforeend', `<g transform="translate(${fx.toFixed(1)} ${fy.toFixed(1)}) scale(.95)">${flowerSVG(fc)}</g>`);
          if (h > 0.75) {
            const fc2 = [P.white, P.pink, P.flowerY][Math.floor(hash01(cell, 19) * 3)];
            decor.insertAdjacentHTML('beforeend', `<g transform="translate(${(fx + 9).toFixed(1)} ${(fy + 3).toFixed(1)}) scale(.7)">${flowerSVG(fc2)}</g>`);
          }
        } else if (edge && h > 0.22) {
          const t = mk('g', { class: 'tuft' }, decor);
          const tx = x + (hash01(cell, 12) - 0.5) * 16, ty = y + (hash01(cell, 13) - 0.5) * 8;
          t.dataset.x = String(tx); t.dataset.y = String(ty);
          t.setAttribute('transform', `translate(${tx.toFixed(1)} ${ty.toFixed(1)})`);
          t.innerHTML = tuftSVG(cell + 1);
          this.tufts.set(cell, t);
        }
      }
    }
    // --- hit polygons
    this.hit.innerHTML = '';
    for (let cell = 0; cell < n * n; cell++) {
      const { x, y } = center(cell, n);
      mk('polygon', { points: ptsAttr(hexVerts(x, y, R)), fill: 'transparent', 'data-cell': cell }, this.hit);
    }
    // --- coords
    let co = '';
    for (let c = 0; c < n; c++) {
      const { x } = center(c, n);
      co += `<text x="${(x - HW / 4).toFixed(1)}" y="-14" text-anchor="middle" font-size="11" font-weight="800" fill="${P.ink}" opacity=".55">${String.fromCharCode(65 + c)}</text>`;
    }
    for (let r = 0; r < n; r++) {
      const { y } = center(r * n, n);
      co += `<text x="${r & 1 ? 4 : -16}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="${P.ink}" opacity=".55">${r + 1}</text>`;
    }
    this.coordsG.innerHTML = co;
    // keyboard ring art
    const kv = hexVerts(0, 0, R - 0.5);
    this.cursorRing.innerHTML = `<polygon points="${ptsAttr(kv)}" fill="none" stroke="${P.ink}" stroke-width="6.4" stroke-linejoin="round"/><polygon class="kr" points="${ptsAttr(kv)}" fill="${P.straw}" fill-opacity=".18" stroke="${P.straw}" stroke-width="3.6" stroke-linejoin="round"/>`;
    this.props.clear();
    this.rig = null;
    this.rigCell = -1;
    this.nest = null;
    this.prints = [];
  }

  /* ================= props ================= */

  private propMarkup(kind: PropKind) {
    return kind === 'fence' ? fenceSVG() : kind === 'bale' ? baleSVG() : cornSVG();
  }

  private propBase(cell: Cell, jitter: number) {
    const { x, y } = center(cell, this.size);
    return `translate(${x.toFixed(2)} ${(y + PROP_DY).toFixed(2)}) rotate(${jitter.toFixed(2)}) scale(${PS})`;
  }

  private placeProp(kind: PropKind, cell: Cell): PropRec {
    const old = this.props.get(cell);
    if (old) old.el.remove();
    const jitter = (hash01(cell, kind === 'fence' ? 21 : 22) - 0.5) * 4;
    const el = mk('g', { class: 'prop ' + kind });
    el.innerHTML = this.propMarkup(kind);
    el.setAttribute('transform', this.propBase(cell, jitter));
    const rec: PropRec = { kind, el, cell, jitter };
    this.props.set(cell, rec);
    this.insertInRow(el, cell);
    return rec;
  }

  /** Insert into the row's prop layer sorted by x (chicken stays on top within the row). */
  private insertInRow(el: SVGGElement, cell: Cell) {
    const n = this.size, layer = this.rows[Math.floor(cell / n)].props;
    const c = cell % n;
    el.dataset.col = String(c);
    let before: Element | null = null;
    for (const ch of Array.from(layer.children)) {
      const cc = (ch as SVGGElement).dataset.col;
      if (ch === this.rig?.root || (cc !== undefined && Number(cc) > c)) { before = ch; break; }
    }
    layer.insertBefore(el, before);
  }

  private removeProp(cell: Cell) {
    const p = this.props.get(cell);
    if (p) { p.el.remove(); this.props.delete(cell); }
  }

  /* ================= state sync ================= */

  private ensureRig(id: ChickenId, force = false) {
    if (this.rig && this.rig.id === id && !force) return;
    this.rig?.root.remove();
    this.rig = new ChickenRig(id);
    this.rig.reduced = !!this.opts.reducedMotion;
    this.rig.onFeather = (x, y) => this.fx.emit('feather', { x, y, count: 1, speed: [10, 30], angle: -Math.PI / 2, arc: 2, gravity: 30, drag: 1.5, life: [1300, 1700], colors: [P.white], sway: 6, size: [0.6, 0.8] });
    this.rigCell = -1;
  }

  private placeRig(cell: Cell) {
    if (!this.rig) return;
    const { x, y } = center(cell, this.size);
    this.rig.setPos(x, y + FEET_DY);
    this.moveRigToRow(cell);
  }

  private moveRigToRow(cell: Cell) {
    if (!this.rig) return;
    const layer = this.rows[Math.floor(cell / this.size)].props;
    const nestFront = this.nest?.front;
    if (nestFront && nestFront.parentNode === layer) layer.insertBefore(this.rig.root, nestFront);
    else layer.appendChild(this.rig.root);
    this.rigCell = cell;
  }

  /** Instant reconcile of every prop with a state. */
  private sync(s: GameState, opts: { keepChicken?: boolean } = {}) {
    const n = this.size;
    const want = new Map<Cell, PropKind>();
    for (const b of s.board.bales) want.set(b, 'bale');
    for (const c of s.corn) want.set(c, 'corn');
    for (const f of s.fences) want.set(f, 'fence');
    for (const [cell, rec] of Array.from(this.props)) {
      if (want.get(cell) !== rec.kind) this.removeProp(cell);
      else rec.el.setAttribute('transform', this.propBase(cell, rec.jitter));
    }
    for (const [cell, kind] of want) if (!this.props.has(cell)) this.placeProp(kind, cell);
    this.ensureRig(s.board.chicken);
    const rig = this.rig!;
    this.clearNest();
    this.feathersLeft?.remove(); this.feathersLeft = null;
    if (!opts.keepChicken) {
      Object.assign(rig, { lift: 0, sx: 1, sy: 1, rot: 0, headRot: 0, headFlip: false, wingNear: 0, wingFar: 0, beak: 0, tail: 0, tailFluff: 1, bobWeight: 1, opacity: 1, eyesClosed: false, legs: 'stand', cloudX: 0, sitting: 0, scale: HEN_SCALE, shadowK: 1 });
      this.placeRig(s.pos);
      if (s.status === 'cooped') {
        this.addNest(s.pos);
        rig.sitting = 1; rig.legs = 'none'; rig.eyesClosed = true;
      }
      if (s.status === 'escaped') {
        rig.opacity = 0;
        this.leaveFeathers(s.pos);
      }
      if (s.skipNext) { rig.sitting = 1; rig.legs = 'none'; }
      if (this.chickenHidden) rig.opacity = 0;
    }
    // footprints from trail (last 3)
    for (const p of this.prints) p.el.remove();
    this.prints = [];
    const tr = s.trail;
    for (let i = Math.max(0, tr.length - 3); i < tr.length; i++) {
      const to = i + 1 < tr.length ? tr[i + 1] : s.pos;
      this.addPrint(tr[i], to, false);
    }
    this.agePrints();
    this.updatePersona(s);
    if (s.status !== 'cooped') this.resetCamera(false);
    void n;
  }

  load(state: GameState) {
    const wasBusy = this.busy;
    this.cancel();
    this.state = state;
    this.def = state.board;
    if (!this.svg) return;
    const size = state.board.size ?? 11;
    this.buildStatic(size);
    if (wasBusy) this.ensureRig(state.board.chicken, true);
    this.escapedAt = null;
    this.clearQueuedEl();
    this.numbers.innerHTML = '';
    this.sync(state);
    this.setTension(Infinity);
    this.refreshOverlays();
  }

  loadBoardDef(board: BoardDef) {
    const prev = this.def;
    this.cancel();
    this.def = board;
    if (this.numbers) this.numbers.innerHTML = '';
    const s = initialState(board);
    this.state = s;
    if (!this.svg) return;
    const size = board.size ?? 11;
    const rebuilt = this.builtSize !== size;
    this.buildStatic(size);
    // animate additions / removals in the builder
    if (prev && !rebuilt && !this.opts.reducedMotion) {
      const before = new Map<Cell, PropKind>();
      for (const [c, r] of this.props) before.set(c, r.kind);
      this.sync(s);
      for (const [cell, rec] of this.props) {
        if (before.get(cell) !== rec.kind) this.popIn(rec);
      }
      for (const [cell, kind] of before) {
        if (!this.props.has(cell) || this.props.get(cell)!.kind !== kind) {
          const { x, y } = center(cell, this.size);
          this.fx.emit('dust', { x, y: y + 2, count: 6, speed: [30, 60], drag: 4, squashY: 0.5, life: [300, 420], colors: ['#F1E3C2', '#E2D0A8'], grow: 1.5 });
        }
      }
    } else this.sync(s);
    this.refreshOverlays();
  }

  private popIn(rec: PropRec) {
    const base = this.propBase(rec.cell, rec.jitter);
    this.anim.tween(320, (k) => rec.el.setAttribute('transform', `${base} translate(0 10) scale(${k.toFixed(3)}) translate(0 -10)`), ease.outBackBig);
    this.sfx('click', 1.2);
  }

  private cancel() {
    if (this.busyN > 0) {
      const old = this.anim;
      old.skip(true);
      old.destroy();
      this.anim = new Animator();
      this.anim.reduced = !!this.opts.reducedMotion;
    }
    this.gen++;
    this.busyN = 0;
    this.skippable = false;
    this.fx?.clear();
    this.fxG && Array.from(this.fxG.querySelectorAll('.tmp')).forEach((e) => e.remove());
  }

  /* ================= persona / tension ================= */

  private updatePersona(s: GameState) {
    const rig = this.rig;
    if (!rig) return;
    const n = this.size, id = s.board.chicken;
    const playing = s.status === 'playing';
    rig.speedReady = id === 'pip' && playing && (s.chickenTurns + 1) % 3 === 0;
    rig.hungry = id === 'gerty' && playing && !s.skipNext && s.corn.some((c) => hexDistance(c, s.pos, n) <= 2);
    rig.practiceFlaps = id === 'nugget' && playing && !s.jumpUsed && s.fences.some((f) => hexDistance(f, s.pos, n) === 1);
    if (rig.hungry) {
      const corn = s.corn.reduce((a, c) => (hexDistance(c, s.pos, n) < hexDistance(a, s.pos, n) ? c : a));
      const a = center(s.pos, n), b = center(corn, n);
      rig.faceToward(b.x - a.x, b.y - a.y);
      rig.headRot = 18;
    }
  }

  setTension(dist: number) {
    const t: Tension = !isFinite(dist) || dist >= 4 ? 0 : dist === 3 ? 1 : dist === 2 ? 2 : 3;
    if (this.rig) {
      this.rig.tension = this.state?.status === 'playing' ? t : 0;
      if (this.state) this.rig.leanVec = nearestEdgeVector(this.state.pos, this.size);
      if (t === 3 && this.state?.status === 'playing') {
        const v = this.rig.leanVec;
        if (Math.abs(v.x) > 0.5) this.rig.flip = v.x < 0 ? -1 : 1;
      }
    }
  }

  /* ================= per-frame ================= */

  private tick(dt: number) {
    this.time += dt;
    const t = this.time, red = !!this.opts.reducedMotion;
    this.rig?.tick(dt);
    // ghost wobble
    if (this.ghost.parentNode && this.hover !== null) {
      const { x, y } = center(this.hover, this.size);
      const w = red ? 0 : Math.sin((t / 1600) * Math.PI * 2) * 3;
      const f = red ? 0 : Math.sin((t / 800) * Math.PI) * 1.2;
      this.ghost.setAttribute('transform', `translate(${x.toFixed(2)} ${(y + PROP_DY - 6 - 4 + f).toFixed(2)}) rotate(${w.toFixed(2)}) scale(${PS})`);
    }
    if (this.queued) {
      const p = 0.5 + 0.5 * Math.sin(t / 160);
      const ring = this.queued.el.querySelector('.qr') as SVGElement | null;
      ring?.setAttribute('stroke-opacity', (0.45 + 0.55 * p).toFixed(2));
      ring?.setAttribute('stroke-width', (2 + 1.6 * p).toFixed(2));
    }
    if (this.cursorRing.parentNode) {
      const p = red ? 0.5 : 0.5 + 0.5 * Math.sin(t / 260);
      (this.cursorRing.querySelector('.kr') as SVGElement).setAttribute('fill-opacity', (0.1 + 0.18 * p).toFixed(2));
      const { x, y } = center(this.cursorCell!, this.size);
      const s = 1 + (red ? 0 : 0.03 * p);
      this.cursorRing.setAttribute('transform', `translate(${x.toFixed(2)} ${(y - this.tileLift[this.cursorCell!]).toFixed(2)}) scale(${s.toFixed(3)})`);
    }
    // corn sway
    if (!red) {
      for (const rec of this.props.values()) {
        if (rec.kind !== 'corn') continue;
        const sw = rec.el.querySelector('.corn-sway') as SVGGElement | null;
        sw?.setAttribute('transform', `rotate(${(Math.sin(t / 700 + rec.cell) * 3).toFixed(2)} 0 9)`);
      }
    }
    for (const f of this.flies) {
      const fx = f.x + (red ? 0 : Math.sin(t / 1500 * f.sp + f.ph) * 30), fy = f.y + (red ? 0 : Math.cos(t / 1200 * f.sp + f.ph * 2) * 14) - 20;
      f.g.setAttribute('transform', `translate(${fx.toFixed(1)} ${fy.toFixed(1)})`);
      f.g.setAttribute('opacity', red ? '.8' : (0.2 + 0.8 * Math.max(0, Math.sin(t / 650 * f.sp + f.ph))).toFixed(2));
    }
    // god rays
    if (this.nest?.rays && !red) this.nest.rays.setAttribute('transform', `${this.nest.rays.dataset.base} rotate(${((t / 60) % 360).toFixed(2)})`);
    // bark bubble follows her
    if (this.bubble && this.rig) {
      this.bubble.t += dt;
      const k = this.bubble.t;
      const left = this.bubble.until - k;
      let s = k < 220 ? ease.outBackBig(k / 220) : left < 180 ? Math.max(0, left / 180) : 1;
      if (red) s = k < 120 ? k / 120 : left < 120 ? Math.max(0, left / 120) : 1;
      const bx = this.rig.x, by = this.rig.y - 58 - this.rig.lift;
      this.bubble.g.setAttribute('transform', `translate(${bx.toFixed(1)} ${by.toFixed(1)}) scale(${s.toFixed(3)})`);
      if (left <= 0) { this.bubble.g.remove(); this.bubble = null; }
    }
    this.applyCamera();
  }

  private applyCamera() {
    const c = this.cam;
    this.camera.setAttribute('transform', `translate(${(c.x).toFixed(2)} ${(c.y + c.nudge).toFixed(2)}) translate(${c.fx.toFixed(2)} ${c.fy.toFixed(2)}) scale(${c.s.toFixed(4)}) translate(${(-c.fx).toFixed(2)} ${(-c.fy).toFixed(2)})`);
  }

  private nudge(px = 2) {
    if (this.opts.reducedMotion || this.opts.compact) return;
    const A = this.anim;
    A.tween(40, (k) => (this.cam.nudge = px * k), ease.outQuad).then(() => A.tween(100, (k) => (this.cam.nudge = px * (1 - k)), ease.outBack));
  }

  private resetCamera(animated: boolean) {
    const c = this.cam;
    if (!animated) { c.x = 0; c.y = 0; c.s = 1; c.nudge = 0; this.applyCamera(); return Promise.resolve(); }
    const x0 = c.x, y0 = c.y, s0 = c.s;
    return this.anim.tween(500, (k) => { c.x = lerp(x0, 0, k); c.y = lerp(y0, 0, k); c.s = lerp(s0, 1, k); }, ease.inOutCubic);
  }

  /* ================= input ================= */

  private cellFromEvent(e: Event): Cell | null {
    const t = e.target as Element | null;
    const d = t?.getAttribute?.('data-cell');
    return d == null ? null : Number(d);
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || this.opts.touch) return;
    const c = this.cellFromEvent(e);
    if (c !== this.hover) this.setHover(c);
  };
  private onLeave = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || this.opts.touch) return;
    this.setHover(null);
  };
  private swallowClick = false;
  private onDown = (e: PointerEvent) => {
    this.lastPointerTouch = e.pointerType === 'touch';
    if (this.skippable) { this.skip(); this.swallowClick = true; e.preventDefault(); e.stopPropagation(); }
  };
  private lastPointerTouch = false;
  private onClick = (e: MouseEvent) => {
    if (this.skippable || this.swallowClick) { this.swallowClick = false; return; }
    const c = this.cellFromEvent(e);
    if (c === null || !this.opts.interactive || this.opts.compact) return;
    const touch = this.opts.touch || (e as PointerEvent).pointerType === 'touch' || this.lastPointerTouch;
    if (touch) {
      if (this.touchPreview !== c) { this.touchPreview = c; this.setHover(c); return; }
      this.touchPreview = null;
    }
    if (!this.opts.editMode && !this.isLegal(c)) { this.shakeNope(); return; }
    if (touch) this.setHover(null);
    for (const cb of this.clickCbs) cb(c);
    if (!touch) { const h = this.hover; this.hover = null; this.setHover(h); }
  };

  private isLegal(cell: Cell): boolean {
    const s = this.state;
    if (!s || s.status !== 'playing') return false;
    if (cell === s.pos || s.board.bales.includes(cell) || s.fences.includes(cell)) return false;
    if (this.queued && this.queued.cell === cell) return false;
    return true;
  }

  private setHover(cell: Cell | null) {
    const prev = this.hover;
    if (prev !== null && prev !== cell) this.liftTile(prev, 0);
    this.hover = cell;
    this.outline.remove(); this.ghost.remove(); this.nope.remove();
    if (cell === null || !this.svg) {
      if (this.svg) this.svg.style.cursor = '';
      if (prev !== cell) for (const cb of this.hoverCbs) cb(null);
      return;
    }
    const n = this.size;
    const { x, y } = center(cell, n);
    const edit = !!this.opts.editMode;
    const legal = edit ? (this.def ? cell !== this.def.start : false) : this.isLegal(cell);
    if (legal) {
      this.liftTile(cell, 4);
      this.outline.setAttribute('points', ptsAttr(hexVerts(x, y, R - 2.2)));
      this.tiles[cell].appendChild(this.outline);
      let ghostKind: PropKind | null = 'fence';
      if (edit) {
        const cur = this.def?.bales.includes(cell) ? 'bale' : this.def?.corn.includes(cell) ? 'corn' : 'grass';
        ghostKind = cur === 'grass' ? 'bale' : cur === 'bale' ? 'corn' : null;
      }
      if (ghostKind) {
        this.ghostInner.innerHTML = this.propMarkup(ghostKind);
        this.ghost.setAttribute('opacity', edit ? '.6' : '.5');
        this.insertInRow(this.ghost, cell);
      }
      this.svg.style.cursor = MALLET_CURSOR;
    } else {
      this.nope.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - 4).toFixed(1)})`);
      this.ui.appendChild(this.nope);
      this.svg.style.cursor = 'not-allowed';
    }
    if (prev !== cell) for (const cb of this.hoverCbs) cb(cell);
  }

  private liftTile(cell: Cell, to: number) {
    const from = this.tileLift[cell];
    if (from === to) return;
    const el = this.tiles[cell];
    if (!el) return;
    const sk = el.querySelector('.lift');
    if (to > 0) sk?.removeAttribute('display');
    this.anim.tween(90, (k) => {
      this.tileLift[cell] = lerp(from, to, k);
      el.setAttribute('transform', `translate(0 ${(-this.tileLift[cell]).toFixed(2)})`);
      if (to === 0 && this.tileLift[cell] < 0.05) sk?.setAttribute('display', 'none');
    }, ease.outQuad, { real: true });
  }

  private shakeNope() {
    if (!this.nope.parentNode) return;
    const base = this.nope.getAttribute('transform') || '';
    this.anim.tween(240, (k) => this.nope.setAttribute('transform', `${base} translate(${(Math.sin(k * Math.PI * 5) * 3 * (1 - k)).toFixed(2)} 0)`), ease.linear, { real: true });
    this.sfx('click', 0.6);
  }

  private refreshOverlays() {
    if (this.hover !== null) { const h = this.hover; this.hover = null; this.setHover(h); }
    if (this.cursorCell !== null) this.setCursor(this.cursorCell);
  }

  setCursor(cell: Cell | null) {
    this.cursorCell = cell;
    this.cursorRing.remove();
    if (cell === null || !this.svg || cell >= this.size * this.size) return;
    this.rows[Math.floor(cell / this.size)].decor.appendChild(this.cursorRing);
  }

  setQueued(cell: Cell | null) {
    this.clearQueuedEl();
    if (cell === null || !this.svg) return;
    const { x, y } = center(cell, this.size);
    const el = mk('g', { class: 'queued' });
    el.style.pointerEvents = 'none';
    el.innerHTML = `<polygon class="qr" points="${ptsAttr(hexVerts(x, y, R - 2.4))}" fill="${P.straw}" fill-opacity=".18" stroke="${P.straw}" stroke-width="2.6" stroke-dasharray="6 4" stroke-linejoin="round"/>
<g opacity=".6" transform="translate(${x.toFixed(2)} ${(y + PROP_DY - 8).toFixed(2)}) scale(${PS})">${fenceSVG()}</g>`;
    this.queued = { cell, el };
    this.insertInRow(el, cell);
    if (this.hover === cell) this.setHover(null);
  }
  private clearQueuedEl() { this.queued?.el.remove(); this.queued = null; }

  /* ================= bark ================= */

  bark(text: string) {
    if (!this.svg || !this.rig || this.opts.compact) return;
    this.bubble?.g.remove();
    const g = mk('g', { class: 'bark' }, this.ui);
    g.style.pointerEvents = 'none';
    const tx = mk('text', { x: 0, y: -16, 'text-anchor': 'middle', 'font-size': 15, fill: P.ink }, g);
    tx.textContent = text;
    let w = text.length * 6.6;
    try { w = tx.getComputedTextLength(); } catch { /* not laid out */ }
    const bw = Math.max(44, w + 22), bh = 26;
    const bubble = mk('path', {
      d: `M${-bw / 2 + 10} ${-bh - 4} H${bw / 2 - 10} Q${bw / 2} ${-bh - 4} ${bw / 2} ${-bh + 6} V${-14} Q${bw / 2} -4 ${bw / 2 - 10} -4 H6 L-2 5 L-4 -4 H${-bw / 2 + 10} Q${-bw / 2} -4 ${-bw / 2} -14 V${-bh + 6} Q${-bw / 2} ${-bh - 4} ${-bw / 2 + 10} ${-bh - 4} Z`,
      fill: P.paper, stroke: P.ink, 'stroke-width': 2, 'stroke-linejoin': 'round',
    });
    g.insertBefore(bubble, tx);
    this.bubble = { g, until: 2800, t: 0 };
    this.sfx('cluck', 1.1);
    this.cue('bark');
  }

  /* ================= footprints ================= */

  private addPrint(from: Cell, to: Cell, fresh = true) {
    const n = this.size;
    const a = center(from, n), b = center(to, n);
    const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90;
    const g = mk('g', { class: 'print' });
    g.style.pointerEvents = 'none';
    g.innerHTML = `<g transform="translate(-3.2 1.5)">${footprintSVG()}</g><g transform="translate(3.2 -2)">${footprintSVG()}</g>`;
    g.setAttribute('transform', `translate(${a.x.toFixed(2)} ${(a.y + 2).toFixed(2)}) scale(1 ${SQ}) rotate(${ang.toFixed(1)})`);
    this.rows[Math.floor(from / n)].decor.appendChild(g);
    this.prints.push({ el: g, age: 0 });
    if (fresh) this.anim.tween(160, (k) => g.setAttribute('opacity', (0.75 * k).toFixed(2)), ease.outQuad, { fade: true });
  }

  private agePrints() {
    const alive = this.prints.slice(-3);
    for (const p of this.prints.slice(0, -3)) p.el.remove();
    this.prints = alive;
    const ops = [0.25, 0.45, 0.72];
    alive.forEach((p, i) => p.el.setAttribute('opacity', String(ops[ops.length - alive.length + i])));
  }

  private leaveFeathers(cell: Cell) {
    const { x, y } = center(cell, this.size);
    const g = mk('g', { class: 'left-feathers' });
    g.innerHTML = [[-8, 2, 70], [6, 4, -40], [0, -2, 15]].map(([dx, dy, r]) => `<g transform="translate(${x + dx} ${y + dy}) rotate(${r}) scale(.8 .55)"><path d="M0 -7 C3.6 -3.4 3.4 3.4 0 7.4 C-3.4 3.4 -3.6 -3.4 0 -7Z" fill="${P.white}" stroke="${P.ink}" stroke-width="1.2"/></g>`).join('');
    this.rows[Math.floor(cell / this.size)].decor.appendChild(g);
    this.feathersLeft = g;
  }

  /* ================= nest / egg ================= */

  private addNest(cell: Cell): { back: SVGGElement; front: SVGGElement } {
    this.clearNest();
    const { x, y } = center(cell, this.size);
    const layer = this.rows[Math.floor(cell / this.size)].props;
    const base = `translate(${x.toFixed(2)} ${(y + FEET_DY - 12 * 1.4).toFixed(2)}) scale(1.4)`;
    const back = mk('g', { class: 'nestb' }); back.innerHTML = NEST_BACK; back.dataset.base = base;
    const front = mk('g', { class: 'nestf' }); front.innerHTML = NEST_FRONT; front.dataset.base = base;
    back.setAttribute('transform', base); front.setAttribute('transform', base);
    back.dataset.col = String(cell % this.size); front.dataset.col = String(cell % this.size);
    if (this.rig) { layer.insertBefore(back, this.rig.root); layer.insertBefore(front, this.rig.root.nextSibling); }
    else { layer.append(back, front); }
    this.nest = { back, front };
    return this.nest;
  }

  private clearNest() {
    if (!this.nest) return;
    this.nest.back.remove(); this.nest.front.remove(); this.nest.egg?.remove(); this.nest.rays?.remove();
    this.nest = null;
  }

  /* ================= choreography helpers ================= */

  private begin() { this.busyN++; return { A: this.anim, gen: this.gen, rig: this.rig! }; }
  private end() { this.busyN = Math.max(0, this.busyN - 1); }

  private async dropFence(cell: Cell, opts: { mini?: boolean; destroyedCorn?: boolean } = {}) {
    const A = this.anim;
    if (this.hover === cell) this.setHover(null);
    if (this.queued?.cell === cell) this.clearQueuedEl();
    const destroyed = opts.destroyedCorn ? this.props.get(cell) : undefined;
    if (destroyed) this.props.delete(cell);
    const rec = this.placeProp(opts.mini ? 'bale' : 'fence', cell);
    const base = this.propBase(cell, rec.jitter);
    let dy = -40, sx = 1, sy = 1, op = 1;
    const set = () => rec.el.setAttribute('transform', `${base} translate(0 ${dy.toFixed(2)}) translate(0 10.5) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(0 -10.5)`);
    const shadow = rec.el.querySelector('.pshadow') as SVGElement | null;
    // anticipation: a quick pre-stretch while falling
    await A.tween(140, (k) => { dy = -40 * (1 - k) / PS; sy = 1.06 - 0.06 * (1 - k); sx = 0.96 + 0.04 * (1 - k); op = k; shadow?.setAttribute('opacity', (0.22 * (0.3 + 0.7 * k)).toFixed(3)); set(); }, ease.inQuad);
    void op;
    // impact
    this.sfx('thock', opts.mini ? 1.25 : 1);
    this.impactFx(cell, opts.mini ? 6 : 8);
    if (destroyed) this.burstCorn(destroyed);
    this.nudge(opts.mini ? 1.2 : 2);
    this.swayTufts(cell);
    await A.tween(60, (k) => { dy = 0; sx = lerp(1, 1.08, k); sy = lerp(1, 0.92, k); set(); }, ease.outQuad);
    await A.tween(120, (k) => { sx = lerp(1.08, 1, k); sy = lerp(0.92, 1, k); set(); }, ease.outBack);
    rec.el.setAttribute('transform', base);
  }

  private impactFx(cell: Cell, count: number) {
    const { x, y } = center(cell, this.size);
    this.fx.emit('dust', { x, y: y + 4, count, jitter: 4, speed: [55, 95], drag: 5, squashY: 0.45, life: [360, 420], colors: ['#F3E6C8', '#E6D3A8', '#FFF4DC'], size: [0.8, 1.3], grow: 1.7 });
    this.fx.emit('straw', { x, y: y + 2, count: 2, speed: [40, 70], angle: -Math.PI / 2, arc: 2.4, gravity: 260, life: [380, 460], colors: [P.grassLine, '#79B85A'], size: [0.4, 0.55], spin: 400 });
  }

  private burstCorn(rec: PropRec) {
    const base = this.propBase(rec.cell, rec.jitter);
    const el = rec.el;
    const { x, y } = center(rec.cell, this.size);
    this.fx.emit('kernel', { x, y: y - 6, count: 10, speed: [70, 140], angle: -Math.PI / 2, arc: 2.6, gravity: 380, life: [500, 700], colors: [P.corn, '#F2B42C'], spin: 500 });
    this.anim.tween(180, (k) => el.setAttribute('transform', `${base} scale(${(1 + 0.3 * k).toFixed(3)} ${(1 - k).toFixed(3)})`), ease.inBack).then(() => el.remove());
  }

  private swayTufts(cell: Cell) {
    if (this.opts.reducedMotion) return;
    const cells = [cell];
    for (let d = 0; d < 6; d++) { const nb = neighbor(cell, d, this.size); if (nb >= 0) cells.push(nb); }
    const { x: cx } = center(cell, this.size);
    for (const c of cells) {
      const t = this.tufts.get(c);
      if (!t) continue;
      const tx = Number(t.dataset.x), ty = Number(t.dataset.y);
      const dir = tx < cx ? -1 : 1;
      this.anim.tween(520, (k) => t.setAttribute('transform', `translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${(Math.sin(k * Math.PI * 3) * 14 * (1 - k) * dir).toFixed(2)} 0 3)`), ease.linear);
    }
  }

  private puff(cell: Cell, mark = '?'): SVGGElement {
    const { x, y } = center(cell, this.size);
    const g = mk('g', { class: 'tmp puff' }, this.fxG);
    g.innerHTML = puffSVG(mark);
    g.dataset.x = String(x); g.dataset.y = String(y - 7);
    g.setAttribute('transform', `translate(${x} ${y - 20}) scale(0)`);
    return g;
  }

  private setPuff(g: SVGGElement, s: number, dy = 0) {
    g.setAttribute('transform', `translate(${g.dataset.x} ${(Number(g.dataset.y) + dy).toFixed(2)}) scale(${(s * 1.4).toFixed(3)})`);
  }

  private async hesitate(hop: Hop) {
    const A = this.anim, rig = this.rig!, n = this.size;
    const cells = hop.tied;
    this.sfx('hesitate');
    this.cue('hesitate');
    const puffs = new Map<Cell, SVGGElement>();
    const here = center(hop.from, n);
    rig.bobWeight = 0.4;
    // pop puffs (staggered 140 ms) while the head swivels (120 ms per look)
    const pops = cells.map((c, i) => (async () => {
      await A.wait(i * 140);
      const g = this.puff(c);
      puffs.set(c, g);
      await A.tween(240, (k) => this.setPuff(g, k), ease.outBackBig);
    })());
    const looks = (async () => {
      for (let i = 0; i < cells.length; i++) {
        await A.wait(i === 0 ? 40 : 0);
        const p = center(cells[i], n);
        const h0 = rig.headRot;
        const prevFlip = rig.flip;
        rig.faceToward(p.x - here.x, p.y - here.y);
        const h1 = rig.headRot;
        if (prevFlip !== rig.flip) rig.sx = 0.92;
        await A.tween(120, (k) => { rig.headRot = lerp(h0, h1, k); rig.sx = lerp(rig.sx, 1, k); }, ease.outBack);
        await A.wait(30);
      }
    })();
    await Promise.all([pops, looks]);
    await A.wait(140);
    // commit: chosen puff flashes, others pop away
    const chosen = puffs.get(hop.to);
    for (const [c, g] of puffs) {
      if (c === hop.to) continue;
      A.tween(170, (k) => this.setPuff(g, 1 - k, -4 * k), ease.inBack).then(() => g.remove());
    }
    if (chosen) {
      chosen.querySelector('text')!.textContent = '!';
      A.tween(160, (k) => this.setPuff(chosen, 1 + 0.25 * Math.sin(k * Math.PI)), ease.outQuad);
    }
    const tp = center(hop.to, n);
    const h0 = rig.headRot;
    rig.faceToward(tp.x - here.x, tp.y - here.y);
    const h1 = rig.headRot;
    await A.tween(100, (k) => (rig.headRot = lerp(h0, h1, k)), ease.outQuad);
    return chosen;
  }

  private async hopTo(hop: Hop, o: { speedLines?: boolean; chosenPuff?: SVGGElement; reverse?: boolean; to?: Cell } = {}) {
    const A = this.anim, rig = this.rig!, n = this.size;
    const fromC = hop.from, toC = o.to ?? hop.to;
    const a = center(fromC, n), b = center(toC, n);
    const jump = hop.kind === 'jump';
    const rFrom = Math.floor(fromC / n), rTo = Math.floor(toC / n);
    if (!o.reverse) rig.faceToward(b.x - a.x, b.y - a.y);
    rig.headRot = 0;
    rig.bobWeight = 0;
    if (rTo > rFrom) this.moveRigToRow(toC);
    const x0 = a.x, y0 = a.y + FEET_DY, x1 = b.x, y1 = b.y + FEET_DY;
    // anticipation crouch
    const crouchMs = jump ? 110 : o.reverse ? 50 : 70;
    const csx = jump ? 1.16 : 1.1, csy = jump ? 0.8 : 0.88;
    if (this.state?.board.chicken === 'dottie' && !o.reverse) {
      A.tween(200, (k) => (rig.cloudX = -7 * k), ease.outQuad);
    }
    await A.tween(crouchMs, (k) => { rig.sx = lerp(1, csx, k); rig.sy = lerp(1, csy, k); }, ease.outQuad);
    if (jump) { this.sfx('flutter'); this.cue('jump'); }
    // arc
    const dur = jump ? 420 : o.reverse ? 190 : 240;
    const apex = jump ? 34 : o.reverse ? 8 : 12;
    rig.legs = 'tuck';
    let featherN = 0;
    if (o.speedLines) this.fx.emit('speed', { x: x0, y: y0 - 18, count: 4, jitter: 8, speed: [10, 30], angle: Math.atan2(a.y - b.y, a.x - b.x), arc: 0.3, life: [260, 320], colors: [P.ink], rotate: true, size: [0.9, 1.3] });
    if (o.chosenPuff) { const g = o.chosenPuff; A.tween(160, (k) => this.setPuff(g, 1.2 * (1 - k)), ease.inQuad).then(() => g.remove()); }
    await A.tween(dur, (k) => {
      rig.x = lerp(x0, x1, ease.inOutSine(k));
      rig.y = lerp(y0, y1, k);
      rig.lift = apex * 4 * k * (1 - k);
      const st = Math.sin(k * Math.PI);
      rig.sx = lerp(csx, 1, Math.min(1, k * 3)) * (1 - 0.06 * st);
      rig.sy = lerp(csy, 1, Math.min(1, k * 3)) * (1 + 0.1 * st);
      rig.rot = (o.reverse ? 8 : -8) * st;
      if (jump) {
        const f = Math.sin(k * Math.PI * 6);
        rig.wingNear = 70 + 40 * f; rig.wingFar = 55 + 35 * f;
        if (featherN < 3 && k > featherN * 0.28 + 0.1) {
          featherN++;
          this.fx.emit('feather', { x: rig.x - 8 * rig.flip, y: rig.y - rig.lift - 18, count: 1, speed: [8, 20], angle: Math.PI / 2, arc: 1, gravity: 30, drag: 1.2, life: [1100, 1400], colors: [P.white], sway: 6, size: [0.7, 0.9] });
        }
      } else {
        rig.wingNear = 24 * st; rig.wingFar = 18 * st;
      }
    }, ease.linear);
    rig.lift = 0; rig.rot = 0; rig.wingNear = 0; rig.wingFar = 0; rig.legs = 'stand';
    if (rTo <= rFrom) this.moveRigToRow(toC);
    if (!o.reverse) { this.addPrint(fromC, toC); this.agePrints(); }
    // land
    this.sfx('hop', jump ? 0.8 : o.reverse ? 1.2 : 1);
    if (jump) {
      this.impactFx(toC, 8);
      this.nudge(3);
    } else {
      this.fx.emit('dust', { x: x1, y: y1 - 1, count: 3, jitter: 3, speed: [25, 45], drag: 5, squashY: 0.45, life: [280, 340], colors: ['#F3E6C8'], size: [0.6, 0.9], grow: 1.5 });
    }
    const lsx = jump ? 1.24 : 1.15, lsy = jump ? 0.76 : 0.85;
    await A.tween(jump ? 120 : 90, (k) => { rig.sx = lerp(1, lsx, k); rig.sy = lerp(1, lsy, k); }, ease.outQuad);
    await A.tween(jump ? 140 : 80, (k) => { rig.sx = lerp(lsx, 1, k); rig.sy = lerp(lsy, 1, k); }, ease.outBack);
    rig.sx = 1; rig.sy = 1;
    if (this.state?.board.chicken === 'dottie' && !o.reverse) A.tween(500, (k) => (rig.cloudX = -7 * (1 - k)), ease.inOutSine);
  }

  private async eatCorn(cell: Cell) {
    const A = this.anim, rig = this.rig!;
    const rec = this.props.get(cell);
    const { x, y } = center(cell, this.size);
    const base = rec ? this.propBase(cell, rec.jitter) : '';
    rig.bobWeight = 0;
    // she stands on the corn: tuck it slightly forward
    await A.tween(100, (k) => (rig.headRot = 40 * k), ease.outQuad);
    this.sfx('munch');
    for (let i = 0; i < 3; i++) {
      await A.tween(45, (k) => { rig.headRot = 40 + 14 * k; rig.beak = 18 * k; }, ease.inQuad);
      this.fx.emit('kernel', { x: x + 14 * rig.flip, y: y - 4, count: 3, speed: [50, 100], angle: -Math.PI / 2, arc: 2.2, gravity: 360, life: [420, 560], colors: [P.corn, '#F2B42C'], spin: 600 });
      if (rec) rec.el.setAttribute('transform', `${base} translate(0 10) scale(${(1 - (i + 1) / 3 * 0.9).toFixed(3)}) translate(0 -10)`);
      await A.tween(45, (k) => { rig.headRot = 54 - 14 * k; rig.beak = 18 * (1 - k); }, ease.outQuad);
    }
    this.removeProp(cell);
    // sit and munch
    rig.legs = 'none';
    await A.tween(160, (k) => { rig.sitting = k; rig.headRot = 40 * (1 - k); }, ease.outBack);
    this.fx.emit('heart', { x: x, y: y - 40, count: 1, speed: [10, 20], angle: -Math.PI / 2, arc: 0.6, life: [800, 900], colors: ['#F7A1B5'], size: [0.9, 1.1], fadeIn: 0.2 });
    rig.bobWeight = 1;
  }

  private async munchSkip() {
    const A = this.anim, rig = this.rig!;
    const { x, y } = center(this.state!.pos, this.size);
    rig.bobWeight = 0;
    this.sfx('munch', 1.1);
    for (let i = 0; i < 2; i++) {
      await A.tween(70, (k) => { rig.headRot = 30 * k; rig.beak = 20 * k; }, ease.inQuad);
      this.fx.emit('crumb', { x: x + 12 * rig.flip, y: y - 2, count: 3, speed: [40, 80], angle: -Math.PI / 2, arc: 2.2, gravity: 340, life: [380, 500], colors: [P.corn], spin: 500 });
      await A.tween(70, (k) => { rig.headRot = 30 * (1 - k); rig.beak = 20 * (1 - k); }, ease.outQuad);
    }
    // happy wiggle and stand
    await A.tween(260, (k) => (rig.rot = Math.sin(k * Math.PI * 4) * 6 * (1 - k)), ease.linear);
    rig.legs = 'stand';
    await A.tween(140, (k) => (rig.sitting = 1 - k), ease.outQuad);
    rig.bobWeight = 1;
  }

  private async crow() {
    const A = this.anim, rig = this.rig!;
    rig.bobWeight = 0;
    this.sfx('crow');
    this.cue('lightning');
    await A.tween(140, (k) => { rig.headRot = -26 * k; rig.beak = 26 * k; rig.sy = 1 + 0.08 * k; rig.tailFluff = 1 + 0.15 * k; }, ease.outBack);
    await A.tween(380, (k) => { rig.headRot = -26 + Math.sin(k * Math.PI * 8) * 3; }, ease.linear);
    await A.tween(140, (k) => { rig.headRot = -26 * (1 - k); rig.beak = 26 * (1 - k); rig.sy = 1.08 - 0.08 * k; rig.tailFluff = 1.15 - 0.15 * k; }, ease.outQuad);
    rig.bobWeight = 1;
  }

  private async glanceAt(cell: Cell, hold = 260) {
    const A = this.anim, rig = this.rig!;
    const here = center(this.state!.pos, this.size), p = center(cell, this.size);
    const f0 = rig.flip, h0 = rig.headRot;
    const dx = p.x - here.x;
    const behind = Math.sign(dx) !== 0 && Math.sign(dx) !== f0;
    if (behind) rig.headFlip = true;
    else rig.faceToward(dx, p.y - here.y);
    const h1 = behind ? -8 : rig.headRot;
    await A.tween(120, (k) => (rig.headRot = lerp(h0, h1, k)), ease.outBack);
    await A.wait(hold);
    rig.headFlip = false;
    await A.tween(120, (k) => (rig.headRot = lerp(h1, 0, k)), ease.outQuad);
  }

  private async preen() {
    // Henrietta: preens toward the barn (west), glint, proud chin-up
    const A = this.anim, rig = this.rig!;
    const f0 = rig.flip;
    rig.flip = -1;
    if (f0 !== -1) rig.sx = 0.9;
    await A.tween(140, (k) => { rig.headRot = -14 * k; rig.sx = lerp(rig.sx, 1, k); rig.tailFluff = 1 + 0.12 * k; }, ease.outBack);
    const { x, y } = { x: rig.x - 22, y: rig.y - 40 };
    this.fx.emit('spark', { x, y, count: 2, speed: [10, 30], life: [380, 480], colors: ['#FFFFFF', '#FFF3B0'], size: [0.5, 0.8], spin: 200 });
    await A.wait(240);
    await A.tween(140, (k) => { rig.headRot = -14 * (1 - k); rig.tailFluff = 1.12 - 0.12 * k; }, ease.outQuad);
  }

  private async startle() {
    const A = this.anim, rig = this.rig!;
    const { x, y } = center(this.state!.pos, this.size);
    const g = this.puff(this.state!.pos, '!');
    g.dataset.y = String(y - 62);
    void x;
    this.sfx('cluck', 1.2);
    A.tween(220, (k) => this.setPuff(g, k), ease.outBackBig);
    rig.bobWeight = 0;
    await A.tween(160, (k) => { rig.lift = 10 * Math.sin(k * Math.PI); rig.wingNear = 60 * Math.sin(k * Math.PI); rig.wingFar = 50 * Math.sin(k * Math.PI); }, ease.linear);
    rig.lift = 0; rig.wingNear = 0; rig.wingFar = 0;
    await A.wait(260);
    await A.tween(160, (k) => this.setPuff(g, 1 - k), ease.inBack);
    g.remove();
  }

  /* ================= public sequences ================= */

  async animateTurn(ev: TurnEvent, next: GameState): Promise<void> {
    if (!this.svg) { this.state = next; return; }
    const { A, gen } = this.begin();
    try {
      const prev = this.state;
      const chicken = next.board.chicken;
      if (!this.rig) this.ensureRig(chicken);
      // 1. the fence drops (thock)
      await this.dropFence(ev.fence, { destroyedCorn: ev.destroyedCorn !== null });
      if (gen !== this.gen) return;
      // the state now has the fence (so hover legality etc. updates)
      if (prev) this.state = { ...prev, fences: [...prev.fences, ev.fence], corn: prev.corn.filter((c) => c !== ev.destroyedCorn), lastFence: ev.fence };
      this.updatePersona(this.state ?? next);
      await A.wait(120);
      if (chicken === 'earl' && ev.status !== 'cooped' && !ev.skipped) await this.crow();
      // 2. reaction
      if (ev.skipped) {
        await this.munchSkip();
      } else if (ev.hops.length === 0 && ev.status === 'cooped') {
        await this.startle();
      } else {
        for (let i = 0; i < ev.hops.length; i++) {
          const hop = ev.hops[i];
          if (i > 0) await A.wait(40);
          let chosen: SVGGElement | undefined;
          if (hop.tied.length > 1) chosen = await this.hesitate(hop);
          else if (this.state?.board.chicken === 'nugget' && hop.kind === 'jump' && hop.over !== undefined) {
            // eye the fence before the leap
            await this.glanceAt(hop.over, 120);
          }
          await this.hopTo(hop, { speedLines: ev.double && i === 1, chosenPuff: chosen });
          if (this.state) this.state = { ...this.state, pos: hop.to };
          if (gen !== this.gen) return;
        }
        if (ev.ateCorn !== null) await this.eatCorn(ev.ateCorn);
        // personality tells after landing
        if (ev.status === 'playing' && ev.ateCorn === null) {
          if (chicken === 'clucky') await this.glanceAt(ev.fence);
          else if (chicken === 'henrietta') await this.preen();
        }
      }
      if (gen !== this.gen) return;
      this.state = next;
      this.sync(next, { keepChicken: true });
      const rig = this.rig!;
      rig.bobWeight = 1;
      if (next.skipNext) { rig.sitting = 1; rig.legs = 'none'; }
      this.setTension(ev.distAfter);
      this.refreshOverlays();
    } finally {
      if (gen === this.gen) this.end();
    }
  }

  async animateUndo(from: GameState, to: GameState, lasso: boolean): Promise<void> {
    if (!this.svg) { this.state = to; return; }
    const { A, gen } = this.begin();
    try {
      const rig = this.rig!;
      const n = this.size;
      const removed = from.fences.filter((f) => !to.fences.includes(f));
      if (from.status === 'cooped') await this.unCoop();
      if (lasso || from.status === 'escaped') {
        await this.lassoBack(from, to);
      } else {
        // fence lifts and dissolves while she moonwalks back
        this.sfx('undo');
        const lifts = removed.map((c) => this.liftAway(c));
        const path: Cell[] = [from.pos, ...from.trail.slice(to.trail.length).reverse()];
        if (path[path.length - 1] !== to.pos) path.push(to.pos);
        // dissolve the newest footprints
        const drop = this.prints.splice(Math.max(0, this.prints.length - (path.length - 1)));
        for (const p of drop) A.tween(200, (k) => p.el.setAttribute('opacity', (0.7 * (1 - k)).toFixed(2)), ease.outQuad, { fade: true }).then(() => p.el.remove());
        if (rig.sitting > 0) { rig.legs = 'stand'; await A.tween(120, (k) => (rig.sitting = 1 - k), ease.outQuad); }
        for (let i = 0; i + 1 < path.length; i++) {
          const a = center(path[i], n), b = center(path[i + 1], n);
          rig.flip = b.x - a.x > 0.5 ? -1 : b.x - a.x < -0.5 ? 1 : rig.flip; // keep facing forward: moonwalk
          await this.hopTo({ from: path[i], to: path[i + 1], dir: 0, kind: 'walk', tied: [], escaped: false }, { reverse: true });
        }
        await Promise.all(lifts);
      }
      // restore corn (eaten or destroyed)
      for (const c of to.corn) if (!from.corn.includes(c)) {
        const rec = this.placeProp('corn', c);
        this.popIn(rec);
      }
      if (gen !== this.gen) return;
      this.state = to;
      this.sync(to, { keepChicken: true });
      this.placeRig(to.pos);
      rig.sitting = to.skipNext ? 1 : 0; rig.legs = to.skipNext ? 'none' : 'stand';
      rig.opacity = 1; rig.bobWeight = 1; rig.eyesClosed = false;
      this.refreshOverlays();
    } finally {
      if (gen === this.gen) this.end();
    }
  }

  private async liftAway(cell: Cell) {
    const rec = this.props.get(cell);
    if (!rec) return;
    this.props.delete(cell);
    const base = this.propBase(cell, rec.jitter);
    await this.anim.tween(180, (k) => {
      rec.el.setAttribute('transform', `${base} translate(0 ${(-30 * ease.outQuad(k) / PS).toFixed(2)}) scale(${(1 + 0.1 * k).toFixed(3)})`);
      rec.el.setAttribute('opacity', (1 - k).toFixed(3));
    }, ease.linear, { fade: true });
    const { x, y } = center(cell, this.size);
    this.fx.emit('dust', { x, y: y - 24, count: 5, jitter: 6, speed: [15, 35], drag: 3, life: [300, 400], colors: ['#FFF4DC'], grow: 1.6 });
    rec.el.remove();
  }

  private async unCoop() {
    const A = this.anim, rig = this.rig!;
    const nest = this.nest;
    if (!nest) return;
    rig.eyesClosed = false;
    rig.legs = 'stand';
    const fade = (el: SVGGElement | undefined) => el && A.tween(200, (k) => el.setAttribute('opacity', (1 - k).toFixed(2)), ease.outQuad, { fade: true });
    const sc0 = rig.scale;
    await Promise.all([fade(nest.back), fade(nest.front), fade(nest.egg), fade(nest.rays), A.tween(200, (k) => { rig.sitting = 1 - k; rig.scale = lerp(sc0, HEN_SCALE, k); }, ease.outQuad)]);
    this.clearNest();
    await this.resetCamera(true);
  }

  private async lassoBack(from: GameState, to: GameState) {
    const A = this.anim, rig = this.rig!, n = this.size;
    const removed = from.fences.filter((f) => !to.fences.includes(f));
    const target = center(to.pos, n);
    const tx = target.x, ty = target.y + FEET_DY;
    // she is in the air near where she flew out
    this.feathersLeft?.remove(); this.feathersLeft = null;
    const edge = center(from.pos, n);
    const air = this.escapedAt ?? { x: edge.x + nearestEdgeVector(from.pos, n).x * 60, y: edge.y - 60 };
    const ax = Math.max(-PADX + 10, Math.min(islandSize(n).w + PADX - 10, air.x)), ay = Math.max(-PADT + 40, air.y);
    this.moveRigToRow(to.pos);
    rig.x = ax; rig.y = ay + FEET_DY; rig.lift = 0; rig.opacity = 1; rig.scale = HEN_SCALE; rig.legs = 'tuck'; rig.bobWeight = 0;
    rig.flip = ax > tx ? 1 : -1;
    // rope
    const rope = mk('g', { class: 'tmp lasso' }, this.fxG);
    const path = mk('path', { fill: 'none', stroke: P.ink, 'stroke-width': 5.4, 'stroke-linecap': 'round' }, rope);
    const path2 = mk('path', { fill: 'none', stroke: '#D8B47A', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': '4 3' }, rope);
    const loop = mk('ellipse', { rx: 20, ry: 9, fill: 'none', stroke: P.ink, 'stroke-width': 5 }, rope);
    const loop2 = mk('ellipse', { rx: 20, ry: 9, fill: 'none', stroke: '#D8B47A', 'stroke-width': 2.8 }, rope);
    const ox = -PADX - 60, oy = islandSize(n).h * 0.35;
    const setRope = (ex: number, ey: number, sag: number, loopOp: number) => {
      const mx = (ox + ex) / 2, my = Math.min(oy, ey) - 60 + sag;
      const d = `M${ox} ${oy} Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
      path.setAttribute('d', d); path2.setAttribute('d', d);
      for (const l of [loop, loop2]) { l.setAttribute('cx', ex.toFixed(1)); l.setAttribute('cy', (ey + 2).toFixed(1)); l.setAttribute('opacity', String(loopOp)); }
    };
    this.sfx('lasso');
    this.cue('lasso');
    // flapping in the air while the rope arcs in (400 ms)
    const hx = () => rig.x, hy = () => rig.y - 24;
    await A.tween(400, (k) => {
      const f = Math.sin(k * Math.PI * 8);
      rig.wingNear = 80 + 30 * f; rig.wingFar = 65 + 25 * f;
      const ex = lerp(ox, hx(), ease.outCubic(k)), ey = lerp(oy, hy(), ease.outCubic(k)) - Math.sin(k * Math.PI) * 50;
      setRope(ex, ey, 0, k);
    }, ease.linear);
    // caught! jolt
    this.sfx('cluck', 1.3);
    this.fx.emit('feather', { x: rig.x, y: rig.y - 24, count: 5, speed: [40, 90], gravity: 60, drag: 2, life: [900, 1300], colors: [P.white], sway: 6, size: [0.7, 0.9] });
    await A.tween(110, (k) => { rig.sx = lerp(1, 0.8, Math.sin(k * Math.PI)); rig.sy = lerp(1, 1.2, Math.sin(k * Math.PI)); }, ease.linear);
    // dragged back (ruffled)
    const sx0 = rig.x, sy0 = rig.y;
    await A.tween(620, (k) => {
      const e = ease.inOutCubic(k);
      rig.x = lerp(sx0, tx, e); rig.y = lerp(sy0, ty, e) - Math.sin(k * Math.PI) * 26;
      rig.rot = -18 * Math.sin(k * Math.PI);
      rig.wingNear = 100; rig.wingFar = 90;
      setRope(rig.x, rig.y - 24, 20 * Math.sin(k * Math.PI), 1);
    }, ease.linear);
    rig.x = tx; rig.y = ty; rig.rot = 0; rig.wingNear = 0; rig.wingFar = 0; rig.legs = 'stand';
    this.impactFx(to.pos, 6);
    this.nudge(2.5);
    // retract the rope
    A.tween(300, (k) => {
      const ex = lerp(tx, ox, ease.inQuad(k)), ey = lerp(ty - 24, oy, ease.inQuad(k));
      setRope(ex, ey, -10 * k, 1 - k);
    }, ease.linear).then(() => rope.remove());
    // ruffled: dizzy wobble + loose feathers
    this.fx.emit('feather', { x: tx, y: ty - 26, count: 2, speed: [20, 40], angle: -Math.PI / 2, arc: 2, gravity: 40, drag: 1.5, life: [1000, 1300], colors: [P.white], sway: 5, size: [0.6, 0.8] });
    rig.tailFluff = 1.25;
    for (const c of removed) this.liftAway(c);
    await A.tween(520, (k) => { rig.rot = Math.sin(k * Math.PI * 5) * 9 * (1 - k); rig.headRot = Math.sin(k * Math.PI * 4) * 12 * (1 - k); rig.tailFluff = 1.25 - 0.25 * k; }, ease.linear);
    this.sfx('cluck', 0.9);
    this.escapedAt = null;
  }

  /** Skip the running end sequence (resolves it early). */
  skip() {
    if (!this.skippable) return;
    this.anim.skip(true);
  }

  async playCooped(egg: EggKind, farmerRecord: boolean): Promise<void> {
    if (!this.svg || !this.state) return;
    const { A, gen } = this.begin();
    this.skippable = true;
    try {
      const rig = this.rig!, n = this.size, cell = this.state.pos;
      const { x, y } = center(cell, n);
      rig.bobWeight = 0; rig.tension = 0;
      rig.speedReady = false; rig.hungry = false; rig.practiceFlaps = false;
      // look left and right (2 × 160 ms)
      this.sfx('cluck');
      rig.flip = -1; rig.sx = 0.92;
      await A.tween(160, (k) => { rig.sx = lerp(0.92, 1, k); rig.headRot = -6 * k; }, ease.outBack);
      await A.wait(60);
      rig.flip = 1; rig.sx = 0.92;
      await A.tween(160, (k) => { rig.sx = lerp(0.92, 1, k); rig.headRot = -6 + 6 * k; }, ease.outBack);
      // nest weaves in under her (300 ms)
      const nest = this.addNest(cell);
      const setN = (s: number) => { for (const el of [nest.back, nest.front]) el.setAttribute('transform', `${el.dataset.base} translate(0 12) scale(${s.toFixed(3)} ${(s * s).toFixed(3)}) translate(0 -12)`); };
      setN(0);
      this.fx.emit('straw', { x, y: y + 2, count: 8, jitter: 10, speed: [40, 90], angle: -Math.PI / 2, arc: 2.6, gravity: 300, life: [420, 600], colors: [P.straw, P.straw2], spin: 500, size: [0.6, 0.9] });
      rig.legs = 'tuck';
      await A.tween(300, (k) => { setN(k); rig.lift = 10 * Math.sin(k * Math.PI) ; }, ease.outBack);
      rig.lift = 0;
      // sit: eyes close, wiggle
      rig.legs = 'none';
      await A.tween(180, (k) => { rig.sitting = k; rig.sy = lerp(1, 0.9, Math.sin(k * Math.PI)); }, ease.outQuad);
      rig.eyesClosed = true;
      await A.tween(420, (k) => { rig.rot = Math.sin(k * Math.PI * 4) * 6 * (1 - k); rig.tail = Math.sin(k * Math.PI * 6) * 10 * (1 - k); }, ease.linear);
      // camera pushes in on her and she puffs up proudly (big and obvious at any size)
      const cam = this.cam;
      cam.fx = x; cam.fy = y - 24;
      const H = 1.22;
      const setNH = (h: number) => { for (const el of [nest.back, nest.front]) el.setAttribute('transform', `${el.dataset.base} translate(0 12) scale(${h.toFixed(3)}) translate(0 -12)`); };
      A.tween(900, (k) => { cam.s = lerp(1, 1.2, k); }, ease.inOutCubic);
      await A.tween(420, (k) => { const h = lerp(1, H, k); setNH(h); rig.scale = HEN_SCALE * h; }, ease.outBackBig);
      // god-rays if golden
      if (egg === 'golden') {
        const rays = mk('g', { class: 'rays' });
        let w = '';
        for (let i = 0; i < 12; i++) w += `<path d="M0 0 L-9 -150 L9 -150 Z" transform="rotate(${i * 30})" fill="url(#fpb-ray-${this.uid})"/>`;
        rays.innerHTML = `<circle r="70" fill="url(#fpb-glow-${this.uid})"/>${w}`;
        rays.dataset.base = `translate(${x.toFixed(1)} ${(y - 18).toFixed(1)})`;
        rays.setAttribute('transform', rays.dataset.base);
        rays.setAttribute('opacity', '0');
        nest.back.parentNode!.insertBefore(rays, nest.back);
        this.nest!.rays = rays;
        A.tween(700, (k) => rays.setAttribute('opacity', k.toFixed(3)), ease.outQuad, { fade: true });
      }
      // egg pops out behind her (spring, 420 ms)
      const eg = mk('g', { class: 'egg' });
      eg.innerHTML = `<g class="egg-in">${eggShape(egg)}</g>`;
      const inner = eg.firstElementChild as SVGGElement;
      nest.back.parentNode!.insertBefore(eg, nest.front);
      this.nest!.egg = eg;
      const ex = x - 27 * rig.flip, ey = y + FEET_DY - 9;
      eg.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`);
      this.sfx('eggPop');
      this.cue('egg');
      await A.tween(420, (k) => {
        const s = ease.spring(k);
        const hop = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 26;
        inner.setAttribute('transform', `translate(0 ${(-hop).toFixed(2)}) rotate(${((1 - k) * -30).toFixed(1)}) scale(${(0.92 * s).toFixed(3)})`);
      }, ease.linear);
      if (egg === 'golden') {
        this.fx.emit('spark', { x: ex, y: ey - 8, count: 10, jitter: 6, speed: [40, 110], drag: 2, life: [600, 900], colors: ['#FFF3B0', '#FFFFFF', P.gold], spin: 300, size: [0.6, 1.1] });
        eg.insertAdjacentHTML('beforeend', sparkleSVG(8, -14, 0.8) + sparkleSVG(-9, -6, 0.5));
      } else if (egg === 'cracked') {
        this.fx.emit('crumb', { x: ex, y: ey - 6, count: 4, speed: [30, 60], angle: -Math.PI / 2, arc: 2, gravity: 300, life: [300, 450], colors: ['#FFF8EA'] });
      }
      this.sfx(egg === 'golden' ? 'winGolden' : 'win');
      this.cue('cooped');
      if (farmerRecord) this.recordBadge(x, y - 74);
      this.shockwave(ex, ey - 8, egg === 'golden' ? P.gold : P.white);
      // a burst from her, then confetti raining over the whole board
      if (!this.opts.reducedMotion && !this.opts.compact) {
        this.fx.emit('confetti', { x, y: y - 30, count: 26, jitter: 8, speed: [140, 260], angle: -Math.PI / 2, arc: 2.6, gravity: 320, drag: 1.4, life: [1300, 1800], colors: [P.barn, P.straw, P.ribbon, P.meadow, '#fff', P.pink], spin: 600, size: [1.2, 1.6] });
        this.fx.emit('feather', { x, y: y - 30, count: 12, jitter: 8, speed: [100, 200], angle: -Math.PI / 2, arc: 2.8, gravity: 90, drag: 2, life: [1600, 2200], colors: [P.white], sway: 8, size: [1, 1.3] });
      }
      this.confetti(110, 2400);
      await A.wait(1900);
      await A.tween(700, (k) => { cam.s = lerp(1.2, 1.06, k); }, ease.inOutCubic);
    } finally {
      this.skippable = false;
      if (gen === this.gen) { this.anim.skip(false); this.end(); }
    }
  }

  private shockwave(x: number, y: number, color: string) {
    if (this.opts.reducedMotion || this.opts.compact) return;
    const c = mk('circle', { class: 'tmp', cx: x.toFixed(1), cy: y.toFixed(1), r: 8, fill: 'none', stroke: color, 'stroke-width': 5 }, this.fxG);
    const c2 = mk('circle', { class: 'tmp', cx: x.toFixed(1), cy: y.toFixed(1), r: 8, fill: 'none', stroke: P.ink, 'stroke-width': 1.5 }, this.fxG);
    this.anim.tween(620, (k) => {
      for (const e of [c, c2]) { e.setAttribute('r', (8 + 110 * k).toFixed(1)); e.setAttribute('opacity', (1 - k).toFixed(3)); }
      c.setAttribute('stroke-width', (6 * (1 - k) + 0.5).toFixed(2));
    }, ease.outCubic).then(() => { c.remove(); c2.remove(); });
  }

  private recordBadge(x: number, y: number) {
    const g = mk('g', { class: 'tmp record' }, this.fxG);
    g.innerHTML = `<g><path d="M-30 -11 H30 Q36 -11 36 -5 V5 Q36 11 30 11 H-30 Q-36 11 -36 5 V-5 Q-36 -11 -30 -11Z" fill="${P.ribbon}" stroke="${P.ink}" stroke-width="2"/>
<text x="0" y="4.4" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="12" fill="#fff">Beat the farmer!</text></g>`;
    const A = this.anim;
    A.tween(420, (k) => g.setAttribute('transform', `translate(${x} ${(y - 10 * k).toFixed(1)}) scale(${ease.outBackBig(k).toFixed(3)})`), ease.linear)
      .then(() => A.wait(1600))
      .then(() => A.tween(260, (k) => g.setAttribute('opacity', (1 - k).toFixed(2)), ease.linear, { fade: true }))
      .then(() => g.remove());
    this.fx.emit('spark', { x, y, count: 8, jitter: 20, speed: [30, 80], life: [500, 800], colors: ['#FFFFFF', '#CFE0FF'], size: [0.6, 1] });
  }

  private confetti(count: number, over: number) {
    if (this.opts.reducedMotion || this.opts.compact) return;
    const isl = islandSize(this.size);
    const A = this.anim;
    const waves = 8;
    for (let w = 0; w < waves; w++) {
      setTimeout(() => {
        const per = Math.ceil(count / waves);
        for (let i = 0; i < per; i++) {
          const x = -PADX + Math.random() * (isl.w + 2 * PADX);
          const kind = Math.random() < 0.5 ? 'feather' : Math.random() < 0.6 ? 'straw' : 'confetti';
          this.fx.emit(kind, {
            x, y: -PADT - 20 + Math.random() * 60, count: 1, speed: [20, 60], angle: Math.PI / 2, arc: 0.8, gravity: 80, drag: 0.8,
            life: [2000, 2600], colors: kind === 'feather' ? [P.white] : kind === 'straw' ? [P.straw, P.straw2] : [P.barn, P.straw, P.ribbon, P.meadow, '#fff'],
            sway: kind === 'straw' ? 3 : 8, spin: 300, size: [1.2, 1.7], fadeIn: 0.05,
          });
        }
      }, (w * over) / waves / 2.2);
    }
    void A;
  }

  async playEscape(): Promise<void> {
    if (!this.svg || !this.state) return;
    const { A, gen } = this.begin();
    this.skippable = true;
    try {
      const rig = this.rig!, n = this.size, cell = this.state.pos;
      const v = nearestEdgeVector(cell, n);
      const { x, y } = center(cell, n);
      rig.bobWeight = 0; rig.tension = 0; rig.speedReady = false; rig.hungry = false; rig.practiceFlaps = false;
      if (Math.abs(v.x) > 0.5) rig.flip = v.x < 0 ? -1 : 1;
      // a cheeky glance back at you
      rig.headFlip = true;
      await A.tween(160, (k) => (rig.headRot = -10 * k), ease.outBack);
      this.sfx('cluck', 1.15);
      await A.wait(260);
      rig.headFlip = false; rig.headRot = 0;
      // crouch, wings out
      rig.legs = 'tuck';
      await A.tween(180, (k) => { rig.sx = lerp(1, 1.14, k); rig.sy = lerp(1, 0.82, k); rig.wingNear = 100 * k; rig.wingFar = 85 * k; }, ease.outQuad);
      this.sfx('flutter');
      this.sfx('escape');
      this.cue('escaped');
      this.fx.emit('dust', { x, y: y + 4, count: 8, jitter: 6, speed: [50, 90], drag: 5, squashY: 0.45, life: [380, 460], colors: ['#F3E6C8', '#FFF4DC'], grow: 1.8 });
      // 3 feathers fall slowly where she was
      this.fx.emit('feather', { x, y: y - 26, count: 3, jitter: 6, speed: [15, 35], angle: -Math.PI / 2, arc: 2.4, gravity: 22, drag: 1.4, life: [1800, 2200], colors: [P.white], sway: 8, size: [0.8, 1] });
      // 700 ms arc up and out the nearest edge; camera follows 12 px
      const out = { x: x + (v.x || (rig.flip * 0.4)) * 230, y: y + v.y * 120 - 230 };
      if (!this.opts.reducedMotion && !this.opts.compact) {
        this.fx.emit('feather', { x, y: y - 24, count: 12, jitter: 8, speed: [90, 180], angle: -Math.PI / 2, arc: 3, gravity: 60, drag: 2, life: [1500, 2100], colors: [P.white], sway: 8, size: [1, 1.3] });
        this.shockwave(x, y, '#FFF4DC');
      }
      const x0 = rig.x, y0 = rig.y;
      const cam = this.cam;
      await A.tween(900, (k) => {
        const f = Math.sin(k * Math.PI * 12);
        rig.wingNear = 80 + 40 * f; rig.wingFar = 65 + 35 * f;
        rig.sx = lerp(1.14, 1, Math.min(1, k * 4)); rig.sy = lerp(0.82, 1, Math.min(1, k * 4));
        rig.x = lerp(x0, out.x, ease.inQuad(k));
        rig.y = lerp(y0, out.y, ease.outQuad(k));
        rig.rot = -14 * Math.sin(k * Math.PI * 0.8);
        rig.scale = HEN_SCALE * (1 + 0.9 * ease.inQuad(k));
        rig.opacity = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
        cam.x = -v.x * 30 * ease.outQuad(k); cam.y = (-v.y * 30 + 18) * ease.outQuad(k); cam.fx = x; cam.fy = y; cam.s = 1 + 0.08 * Math.sin(k * Math.PI);
        if (Math.random() < 0.3) this.fx.emit('speed', { x: rig.x - 30 * rig.flip, y: rig.y - 30, count: 1, jitter: 14, speed: [20, 40], angle: Math.atan2(y0 - out.y, x0 - out.x), arc: 0.2, life: [200, 260], colors: [P.ink], rotate: true, size: [1.2, 1.6] });
        if (Math.random() < 0.08) this.fx.emit('feather', { x: rig.x, y: rig.y - 20, count: 1, speed: [5, 15], gravity: 30, drag: 1, life: [900, 1200], colors: [P.white], sway: 6, size: [0.5, 0.7] });
      }, ease.linear);
      this.escapedAt = { x: lerp(x0, out.x, 0.55), y: lerp(y0, out.y, 0.75) - FEET_DY };
      rig.opacity = 0;
      this.leaveFeathers(cell);
      await A.wait(900);
      await this.resetCamera(true);
    } finally {
      this.skippable = false;
      if (gen === this.gen) { this.anim.skip(false); this.end(); }
    }
  }

  async playReplay(board: BoardDef, fences: Cell[], opts: { speed?: number; numbered?: boolean; signal?: AbortSignal; replay?: ReplayFn; egg?: EggKind; endSequence?: boolean } = {}): Promise<void> {
    const replay = opts.replay ?? this.replayFn;
    if (!replay) throw new Error('BoardView.playReplay needs a replay function: call setReplayEngine(engine.replay) or pass opts.replay.');
    this.load(initialState(board));
    const myGen = this.gen;
    const A = this.anim;
    A.timeScale = opts.speed ?? 1;
    let aborted = false;
    const onAbort = () => { aborted = true; this.anim.skip(true); };
    opts.signal?.addEventListener('abort', onAbort);
    try {
      await A.wait(300);
      for (let i = 0; i < fences.length; i++) {
        if (aborted || opts.signal?.aborted || myGen !== this.gen) break;
        const { state, events } = replay(board, fences.slice(0, i + 1));
        const ev = events[i];
        if (!ev) break;
        await this.animateTurn(ev, state);
        if (opts.numbered) this.numberFence(ev.fence, i + 1);
        if (state.status !== 'playing') {
          if (opts.endSequence !== false && !aborted) {
            if (state.status === 'cooped') await this.playCooped(opts.egg ?? 'brown', false);
            else await this.playEscape();
          }
          break;
        }
        await A.wait(260);
      }
    } finally {
      opts.signal?.removeEventListener('abort', onAbort);
      if (myGen === this.gen) { this.anim.skip(false); this.anim.timeScale = 1; }
    }
  }

  private numberFence(cell: Cell, num: number) {
    const { x, y } = center(cell, this.size);
    const g = mk('g', {}, this.numbers);
    g.innerHTML = `<circle r="8.5" fill="${P.barn}" stroke="${P.ink}" stroke-width="1.8"/><text y="3.8" text-anchor="middle" font-family="DM Mono, ui-monospace, monospace" font-weight="500" font-size="11" fill="#fff">${num}</text>`;
    const by = y + PROP_DY - 30;
    this.anim.tween(260, (k) => g.setAttribute('transform', `translate(${x.toFixed(1)} ${by.toFixed(1)}) scale(${ease.outBackBig(k).toFixed(3)})`), ease.linear, { real: true });
  }

  /* ================= wow moments ================= */

  async playIntro(opts: { hideChicken?: boolean } = {}): Promise<void> {
    if (!this.svg) return;
    const { A, gen } = this.begin();
    this.skippable = true;
    try {
      const n = this.size;
      const s = this.state;
      const start = s?.pos ?? this.def?.start ?? Math.floor((n * n) / 2);
      const order = spiralOrder(n, start);
      // hide everything
      const decor = this.rows.map((r) => r.decor);
      const propEls = Array.from(this.props.values());
      for (const t of this.tiles) t.setAttribute('opacity', '0');
      for (const d of decor) d.setAttribute('opacity', '0');
      for (const p of propEls) p.el.setAttribute('opacity', '0');
      this.chickenHidden = !!opts.hideChicken;
      if (this.rig) this.rig.opacity = 0;
      this.introHidden = true;
      // island rises from below
      const isl = islandSize(n);
      this.base.setAttribute('opacity', '0');
      const rise = A.tween(620, (k) => {
        this.island.setAttribute('transform', `translate(0 ${(90 * (1 - k)).toFixed(2)})`);
        this.base.setAttribute('opacity', Math.min(1, k * 1.6).toFixed(3));
      }, ease.outBack);
      // tiles pop in a spiral wave from the centre (12 ms / tile, 6 px overshoot)
      const pops = order.map((cell, i) => (async () => {
        await A.wait(120 + i * 12);
        const el = this.tiles[cell];
        if (gen !== this.gen || !el) return; // the board was reloaded mid-intro
        await A.tween(300, (k) => {
          const dy = k < 0.55 ? lerp(22, -6, ease.outQuad(k / 0.55)) : lerp(-6, 0, ease.inOutQuad((k - 0.55) / 0.45));
          el.setAttribute('transform', `translate(0 ${dy.toFixed(2)})`);
          el.setAttribute('opacity', Math.min(1, k * 3).toFixed(3));
        }, ease.linear);
        if (gen !== this.gen) return;
        el.removeAttribute('opacity');
        el.removeAttribute('transform');
      })());
      // the soil bed reveals with the wave (clip grows from her cell)
      const sc = center(start, n);
      const clipId = `fpb-intro-${this.uid}`;
      this.svg.querySelector('#' + clipId)?.remove();
      const clip = mk('clipPath', { id: clipId }, this.svg.querySelector('defs')!);
      const ell = mk('ellipse', { cx: sc.x.toFixed(1), cy: sc.y.toFixed(1), rx: 0, ry: 0 }, clip);
      this.base.setAttribute('clip-path', `url(#${clipId})`);
      // ring k starts popping at ringT[k]; the bed trails the tiles by ~180 ms
      const ringT: number[] = [];
      order.forEach((c, i) => { const d = hexDistance(c, start, n); if (ringT[d] === undefined) ringT[d] = 120 + i * 12; });
      const total = 120 + order.length * 12 + 300;
      const reveal = A.tween(total, (k) => {
        const t = k * total - 180;
        let ringF = 0;
        for (let d = 0; d < ringT.length; d++) {
          if (t >= ringT[d]) { const nx = ringT[d + 1] ?? ringT[d] + 60; ringF = d + Math.min(1, (t - ringT[d]) / Math.max(1, nx - ringT[d])); }
        }
        const r = k >= 1 ? 4000 : ringF * HW + R * 0.6;
        ell.setAttribute('rx', r.toFixed(1)); ell.setAttribute('ry', (r * 0.9).toFixed(1));
      }, ease.linear);
      await Promise.all([rise, reveal, ...pops]);
      this.base.removeAttribute('clip-path');
      if (gen !== this.gen) return;
      await Promise.all(decor.map((d) => A.tween(240, (k) => d.setAttribute('opacity', k.toFixed(3)), ease.outQuad, { fade: true })));
      // bales thump down one by one; corn pops up
      const sorted = propEls.sort((a, b) => hexDistance(a.cell, start, n) - hexDistance(b.cell, start, n));
      for (const p of sorted) {
        p.el.removeAttribute('opacity');
        if (p.kind === 'corn') { this.popIn(p); await A.wait(60); continue; }
        const base = this.propBase(p.cell, p.jitter);
        await A.tween(170, (k) => p.el.setAttribute('transform', `${base} translate(0 ${(-60 * (1 - k)).toFixed(2)})`), ease.inQuad);
        this.sfx('thock', 1.3);
        this.impactFx(p.cell, 6);
        this.nudge(1);
        A.tween(160, (k) => p.el.setAttribute('transform', `${base} translate(0 10.5) scale(${(1 + 0.1 * Math.sin(k * Math.PI)).toFixed(3)} ${(1 - 0.12 * Math.sin(k * Math.PI)).toFixed(3)}) translate(0 -10.5)`), ease.linear);
        await A.wait(90);
      }
      if (!opts.hideChicken && this.rig) {
        await A.tween(240, (k) => { this.rig!.opacity = Math.min(1, k * 2); this.rig!.sy = ease.outBackBig(k); }, ease.linear);
        this.rig.sy = 1;
      }
    } finally {
      this.skippable = false;
      this.introHidden = false;
      if (gen === this.gen) {
        this.anim.skip(false);
        // make sure everything is visible
        this.island.removeAttribute('transform');
        this.base.removeAttribute('opacity');
        this.base.removeAttribute('clip-path');
        for (const t of this.tiles) { t.removeAttribute('opacity'); t.removeAttribute('transform'); }
        for (const r of this.rows) r.decor.removeAttribute('opacity');
        for (const p of this.props.values()) { p.el.removeAttribute('opacity'); p.el.setAttribute('transform', this.propBase(p.cell, p.jitter)); }
        if (this.rig && !opts.hideChicken) this.rig.opacity = 1;
        this.end();
      }
    }
  }

  async playEntrance(): Promise<void> {
    if (!this.svg || !this.rig) return;
    const { A, gen } = this.begin();
    this.skippable = true;
    try {
      const rig = this.rig, n = this.size;
      const cell = this.state?.pos ?? this.def?.start ?? 0;
      const { x, y } = center(cell, n);
      this.chickenHidden = false;
      this.placeRig(cell);
      const x1 = x, y1 = y + FEET_DY;
      const x0 = x, y0 = y1 - 120;
      rig.x = x0; rig.y = y0; rig.scale = 2.3; rig.opacity = 1; rig.legs = 'tuck'; rig.bobWeight = 0; rig.flip = 1;
      // the burst: a cloud of feathers
      this.sfx('flutter');
      this.sfx('cluck', 1.2);
      this.fx.emit('feather', { x: x0, y: y0 - 30, count: 16, jitter: 10, speed: [80, 190], gravity: 70, drag: 2.2, life: [1100, 1600], colors: [P.white, '#F5EBD6'], sway: 7, size: [0.8, 1.2] });
      this.fx.emit('dust', { x: x0, y: y0 - 20, count: 10, jitter: 10, speed: [60, 120], drag: 4, life: [420, 560], colors: ['#FFF4DC', '#F3E6C8'], grow: 2.2, size: [1, 1.6] });
      await A.tween(560, (k) => {
        const f = Math.sin(k * Math.PI * 9);
        rig.wingNear = 85 + 35 * f * (1 - k); rig.wingFar = 70 + 30 * f * (1 - k);
        rig.x = lerp(x0, x1, k);
        rig.y = lerp(y0, y1, ease.inQuad(k));
        rig.lift = 40 * Math.sin(k * Math.PI) * 0.6;
        rig.scale = lerp(2.3, HEN_SCALE, ease.outCubic(k));
        rig.rot = -10 * (1 - k);
      }, ease.linear);
      rig.lift = 0; rig.rot = 0; rig.wingNear = 0; rig.wingFar = 0; rig.legs = 'stand'; rig.scale = HEN_SCALE;
      // landing squash
      this.sfx('thock', 0.85);
      this.impactFx(cell, 8);
      this.nudge(3);
      this.swayTufts(cell);
      await A.tween(120, (k) => { rig.sx = lerp(1, 1.28, k); rig.sy = lerp(1, 0.72, k); }, ease.outQuad);
      await A.tween(260, (k) => { rig.sx = lerp(1.28, 1, k); rig.sy = lerp(0.72, 1, k); }, ease.spring);
      rig.sx = 1; rig.sy = 1;
      // a proud little shake
      await A.tween(300, (k) => { rig.headRot = Math.sin(k * Math.PI * 3) * 10 * (1 - k); rig.tail = Math.sin(k * Math.PI * 4) * 12 * (1 - k); }, ease.linear);
      rig.bobWeight = 1;
    } finally {
      this.skippable = false;
      if (gen === this.gen) {
        this.anim.skip(false);
        if (this.rig) { Object.assign(this.rig, { scale: HEN_SCALE, opacity: 1, lift: 0, rot: 0, sx: 1, sy: 1, legs: 'stand', bobWeight: 1, wingNear: 0, wingFar: 0 }); if (this.state) this.placeRig(this.state.pos); }
        this.end();
      }
    }
  }

  /** Debug/sandbox: the current cell name helper. */
  cellName(cell: Cell) { return cellName(cell, this.size); }
}

void SQ; void ROW; void clamp;
