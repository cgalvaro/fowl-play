/**
 * The persistent stage (design §8b.3): ONE board and ONE scene for the whole app.
 * Screens register a "slot"; the board host glides (FLIP, spring) into it and never cuts.
 */
import { effect, signal } from '@preact/signals';
import { createBoardView, createScene, type BoardView, type Mood, type SceneView } from '../render';
import { replay, type Cell, type ChickenId, type GameState } from '../engine';
import { skyForChicken } from '../art';
import { audio } from '../audio';
import { night, reduced, settings } from './store';

export const view: BoardView = createBoardView();
export const scene: SceneView = createScene();
view.setReplayEngine(replay);
view.setOptions({ interactive: false });

/* ---------------- look: sky, night, mood, panic ---------------- */

export interface Look { chicken: ChickenId; mood: Mood; panic: 0 | 1 | 2 }
export const look = signal<Look>({ chicken: 'henrietta', mood: 'play', panic: 0 });

export function setLook(p: Partial<Look>) {
  const cur = look.value;
  const next = { ...cur, ...p };
  if (next.chicken === cur.chicken && next.mood === cur.mood && next.panic === cur.panic) return;
  look.value = next;
}

export function panicFor(dist: number): 0 | 1 | 2 {
  return !Number.isFinite(dist) ? 0 : dist <= 2 ? 2 : dist === 3 ? 1 : 0;
}

let mounted = false;

/** Cold open: the sky starts at the weekday's dawn and fades up (design §8b.1). */
export function dawnFade() {
  scene.set({ sky: 'dawn', night: night.value, mood: 'play', panic: 0 });
  setTimeout(() => applyLook(look.value, night.value), reduced.value ? 0 : 380);
}

effect(() => applyLook(look.value, night.value));

function applyLook(l: Look, n: boolean) {
  const sky = skyForChicken(l.chicken);
  scene.set({ sky, night: n, mood: l.mood, panic: l.mood === 'play' ? l.panic : 0 });
  view.setLighting({ sky, night: n && l.mood === 'play' });
  const kind = n ? 'night' : sky === 'storm' ? 'storm' : 'meadow';
  try { audio.ambience(kind, l.mood === 'play' ? l.panic : 0); } catch { /* no audio */ }
}

effect(() => {
  const s = settings.value;
  const rm = reduced.value;
  view.setOptions({ coords: s.coords, highContrast: s.contrast, reducedMotion: rm });
  scene.setReducedMotion(rm);
});

/* ---------------- input routing ---------------- */

type ClickFn = (cell: Cell) => void;
let clickFn: ClickFn | null = null;
export function onBoardClick(fn: ClickFn | null) { clickFn = fn; }
view.onCellClick((c) => clickFn?.(c));

export const kbdCursor = signal<Cell | null>(null);
view.onCellHover((c) => { if (c !== null && kbdCursor.value !== null) { kbdCursor.value = null; view.setCursor(null); } });
export function setCursor(c: Cell | null) { kbdCursor.value = c; view.setCursor(c); }

view.onCue((c) => {
  if (c === 'lightning') scene.flash();
});

export function setBoardMode(o: { interactive: boolean; editMode?: boolean }) {
  view.setOptions({ interactive: o.interactive, editMode: !!o.editMode });
  if (!o.interactive) { setCursor(null); setLook({ mood: 'play', panic: 0 }); }
}

/* ---------------- what the board shows ---------------- */

/** A tag for what's loaded, so screens can avoid reloading the same thing. */
export let shownKey = '';
export let chickenHidden = false;

export function show(state: GameState, key: string) {
  shownKey = key;
  view.load(state);
}
export function markShown(key: string) { shownKey = key; }

/** Instant intro with her hidden (she waits behind the barn doors). */
export function hideChicken() {
  chickenHidden = true;
  const p = view.playIntro({ hideChicken: true });
  view.skip();
  return p;
}
export async function introHidden() {
  chickenHidden = true;
  await view.playIntro({ hideChicken: true });
}
export async function entrance() {
  chickenHidden = false;
  await view.playEntrance();
}

/* ---------------- slot + FLIP ---------------- */

let appEl: HTMLElement | null = null;
let slotEl: HTMLElement | null = null;
let applied = { x: 0, y: 0, w: 0, h: 0 };
let glideNext = false;
let parked = true;
let flipAnim: Animation | null = null;

// The stage exists before any screen renders, so screens can drive the board from their first effect.
const sceneEl = document.createElement('div');
sceneEl.className = 'scene-layer';
sceneEl.setAttribute('aria-hidden', 'true');
let hostEl: HTMLElement | null = document.createElement('div');
hostEl.className = 'board-host';
const boardEl = document.createElement('div');
boardEl.className = 'board-mount';
hostEl.appendChild(boardEl);
hostEl.style.opacity = '0';
scene.mount(sceneEl);
view.mount(boardEl);

/** Puts the stage into the app root (called once by the shell). */
export function initStage(app: HTMLElement) {
  if (mounted) return;
  mounted = true;
  appEl = app;
  app.prepend(sceneEl);
  app.appendChild(hostEl!);
  requestAnimationFrame(loop);
}

export function setSlot(el: HTMLElement) {
  if (slotEl === el) return;
  slotEl = el;
  glideNext = true;
}
let nullSince = 0;
export function clearSlot(el: HTMLElement) {
  if (slotEl !== el) return;
  slotEl = null;
  nullSince = performance.now();
}

function rectOf(el: HTMLElement) {
  const a = appEl!.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height };
}

function park() {
  if (!hostEl || parked) return;
  parked = true;
  hostEl.style.pointerEvents = 'none';
  const dur = reduced.value ? 120 : 360;
  hostEl.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(30px) scale(.9)' }], { duration: dur, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' });
}

function loop() {
  requestAnimationFrame(loop);
  if (!hostEl || !appEl) return;
  if (!slotEl) { if (!parked && performance.now() - nullSince > 80) park(); return; }
  if (!slotEl.isConnected) { slotEl = null; nullSince = performance.now(); return; }
  const r = rectOf(slotEl);
  if (r.w < 2 || r.h < 2) { park(); return; }
  const same = Math.abs(r.x - applied.x) < 0.5 && Math.abs(r.y - applied.y) < 0.5 && Math.abs(r.w - applied.w) < 0.5 && Math.abs(r.h - applied.h) < 0.5;
  if (same && !glideNext && !parked) return;
  const wasParked = parked;
  const first = hostEl.getBoundingClientRect();
  const a = appEl.getBoundingClientRect();
  const firstRel = { x: first.left - a.left, y: first.top - a.top, w: first.width, h: first.height };
  const s = hostEl.style;
  s.left = `${r.x}px`; s.top = `${r.y}px`; s.width = `${r.w}px`; s.height = `${r.h}px`;
  const prev = applied;
  const shouldGlide = glideNext && prev.w > 0;
  applied = r;
  glideNext = false;
  if (wasParked) {
    parked = false;
    s.pointerEvents = '';
    flipAnim?.cancel();
    hostEl.getAnimations().forEach((x) => x.cancel());
    s.opacity = '1';
    const fromRect = prev.w > 0 ? prev : null;
    if (reduced.value || !fromRect || !shouldGlide) {
      flipAnim = hostEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced.value ? 120 : 420, easing: 'ease-out' });
    } else {
      flipAnim = hostEl.animate([
        { opacity: 0, transform: inverse(fromRect, r) },
        { opacity: 1, transform: 'none' },
      ], { duration: 600, easing: SPRING });
    }
    return;
  }
  if (shouldGlide && firstRel.w > 0) {
    flipAnim?.cancel();
    if (reduced.value) {
      flipAnim = hostEl.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 120 });
    } else {
      flipAnim = hostEl.animate([{ transform: inverse(firstRel, r) }, { transform: 'none' }], { duration: 600, easing: SPRING });
    }
  }
}

/** A springy overshoot curve (≈ critically under-damped spring, 600 ms). */
const SPRING = 'linear(0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017 19.4%, 1.067, 1.099 24.3%, 1.108 26%, 1.103, 1.084 31.4%, 1.019 38.5%, 0.993 42.4%, 0.987 45.2%, 0.989 49.6%, 1.001 58.4%, 1.004 64.5%, 1)';

function inverse(from: { x: number; y: number; w: number; h: number }, to: { x: number; y: number; w: number; h: number }) {
  const sx = from.w / to.w, sy = from.h / to.h;
  const dx = from.x - to.x, dy = from.y - to.y;
  return `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
}

/* ---------------- geometry for overlays ---------------- */

const R = 24, SQ = 0.88, HW = Math.sqrt(3) * R, ROW = 1.5 * R * SQ, OUTER_DROP = 4, CLIFF = 44, PADX = 40, PADT = 92, PADB = 50;

/** Pixel position of a cell's centre inside a w×h board box (matches the board's viewBox + meet). */
export function cellPoint(cell: Cell, size: number, w: number, h: number) {
  const islandW = size * HW + HW / 2;
  const islandH = (size - 1) * ROW + 2 * R * SQ + OUTER_DROP + CLIFF;
  const vbW = islandW + 2 * PADX, vbH = islandH + PADT + PADB;
  const c = cell % size, r = Math.floor(cell / size);
  const edge = c === 0 || r === 0 || c === size - 1 || r === size - 1;
  const cx = c * HW + (r & 1 ? HW / 2 : 0) + HW / 2;
  const cy = r * ROW + R * SQ + (edge ? OUTER_DROP : 0);
  const k = Math.min(w / vbW, h / vbH);
  const ox = (w - vbW * k) / 2, oy = (h - vbH * k) / 2;
  return { x: ox + (cx + PADX) * k, y: oy + (cy + PADT) * k, hex: HW * k };
}
