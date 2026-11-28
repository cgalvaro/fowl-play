/** App-wide UI state: settings effects, toasts, dialogs, narration. */
import { computed, effect, signal } from '@preact/signals';
import type { ChickenId } from '../engine';
import { audio } from '../audio';
import { save, update, type Settings } from './save';

const mq = (q: string) => (typeof matchMedia === 'function' ? matchMedia(q) : null);
const darkMq = mq('(prefers-color-scheme: dark)');
const motionMq = mq('(prefers-reduced-motion: reduce)');
export const coarse = !!mq('(pointer: coarse)')?.matches;

const osDark = signal(!!darkMq?.matches);
const osReduced = signal(!!motionMq?.matches);
darkMq?.addEventListener?.('change', (e) => (osDark.value = e.matches));
motionMq?.addEventListener?.('change', (e) => (osReduced.value = e.matches));

export const settings = computed(() => save.value.settings);
export const night = computed(() => settings.value.theme === 'night' || (settings.value.theme === 'auto' && osDark.value));
export const reduced = computed(() => settings.value.motion === 'on' || (settings.value.motion === 'auto' && osReduced.value));

export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) {
  update((s) => { s.settings[k] = v; });
}

/** True while the cold open owns the screen (header logo hidden, panels wait). */
export const coldOpening = signal(false);

/* ---------------- sound ---------------- */

let unlocked = false;
export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  try { audio.unlock(); } catch { /* no audio */ }
  applyVolumes();
}

function applyVolumes() {
  const s = settings.value;
  audio.setSfx(s.sound ? s.sfx : 0);
  audio.setAmbience(s.sound ? s.amb : 0);
}
effect(() => { void settings.value; applyVolumes(); });

export function toggleSound() {
  const on = !settings.value.sound;
  unlockAudio();
  setSetting('sound', on);
  if (on) setTimeout(() => audio.play('click'), 30);
}

export function uiSound(id: 'click' | 'flip' | 'ribbon') {
  if (settings.value.sound) audio.play(id);
}

/* ---------------- toasts ---------------- */

export interface Toast { id: number; text: string; chicken?: ChickenId; kind?: 'plain' | 'ribbon'; ribbon?: string }
export const toasts = signal<Toast[]>([]);
let tid = 0;
export function toast(text: string, opts: Omit<Toast, 'id' | 'text'> = {}) {
  const t: Toast = { id: ++tid, text, ...opts };
  toasts.value = [...toasts.value, t];
  setTimeout(() => { toasts.value = toasts.value.filter((x) => x.id !== t.id); }, opts.kind === 'ribbon' ? 4200 : 2600);
}

/* ---------------- dialogs ---------------- */

export type Dialog =
  | { kind: 'howto' }
  | { kind: 'call' }
  | { kind: 'menu' }
  | { kind: 'confirm'; title: string; body: string; yes: string; onYes: () => void };
export const dialog = signal<Dialog | null>(null);
export function openDialog(d: Dialog) {
  uiSound('flip');
  dialog.value = d;
}
export function closeDialog() { dialog.value = null; }

/* ---------------- narration (aria-live) ---------------- */

export const narration = signal('');
export function narrate(text: string) {
  // re-announce identical text by toggling a zero-width suffix
  narration.value = narration.value === text ? text + '​' : text;
}

/* ---------------- copy / share ---------------- */

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Copies (and on touch devices offers the native share sheet). */
export async function shareOut(text: string, chicken?: ChickenId) {
  if (coarse && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return;
    } catch { /* cancelled: fall through to copy */ }
  }
  const ok = await copyText(text);
  toast(ok ? 'Copied! Paste it anywhere and brag a little.' : 'Couldn’t reach the clipboard. Try again?', { chicken });
}
