/**
 * Persistence (spec §8.3): localStorage["fowlplay:save"], migrated, every read guarded.
 * The save lives in a signal; `update()` clones, applies, recomputes derived data and persists.
 */
import { signal } from '@preact/signals';
import {
  RIBBONS, WEEK, addDays, isValidDate,
  type Cell, type ChickenId, type EggKind, type PuzzleKind, type RunRecordLike, type SaveLike,
} from '../engine';

export type ThemePref = 'auto' | 'day' | 'night';
export type MotionPref = 'auto' | 'on' | 'off';

export interface Settings {
  sound: boolean;
  sfx: number;      // 0..1
  amb: number;      // 0..1
  theme: ThemePref;
  motion: MotionPref;
  coords: boolean;
  contrast: boolean;
}

export interface NoteRec { t: string; k: 'hop' | 'torn' | 'undo' | 'info' | 'win' | 'lose' }

export interface RunRecord extends RunRecordLike {
  at: number;
  call: string | null;
  fenceList: Cell[];
  no?: number;
  duelName?: string;
  lastDir?: number | null;
}

/** An unfinished run (spec §8.3): replayed through the engine on resume. */
export interface Progress {
  key: string;
  kind: PuzzleKind;
  date?: string;
  fences: Cell[];
  undos: number;
  call: string | null;
  notes: NoteRec[];
  at: number;
}

export interface Save {
  v: 1;
  settings: Settings;
  runs: Record<string, RunRecord>;
  henhouse: Partial<Record<ChickenId, HenRec>>;
  calls: { made: number; right: number };
  ribbons: string[];
  schoolDone: boolean;
  sharedTrap: boolean;
  streak: number;
  longestStreak: number;
  met: ChickenId[];
  progress: Record<string, Progress>;
  coldOpen: string;
  trapName: string;
}

export interface HenRec {
  met: boolean;
  timesCooped: number;
  bestEgg: EggKind | null;
  ruleRevealed: boolean;
  calledCorrectly: boolean;
  underPar: boolean;
}

const KEY = 'fowlplay:save';

export const DEFAULT_SETTINGS: Settings = {
  sound: false, sfx: 0.8, amb: 0.45, theme: 'auto', motion: 'auto', coords: false, contrast: false,
};

export function emptySave(): Save {
  return {
    v: 1, settings: { ...DEFAULT_SETTINGS }, runs: {}, henhouse: {}, calls: { made: 0, right: 0 }, ribbons: [],
    schoolDone: false, sharedTrap: false, streak: 0, longestStreak: 0, met: [], progress: {}, coldOpen: '', trapName: '',
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Accepts anything, returns a valid v1 save (future versions migrate here). */
export function migrate(raw: unknown): Save {
  const base = emptySave();
  if (!isObj(raw)) return base;
  const s = raw as Partial<Save> & Record<string, unknown>;
  const st = isObj(s.settings) ? (s.settings as Partial<Settings>) : {};
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
  base.settings = {
    sound: typeof st.sound === 'boolean' ? st.sound : DEFAULT_SETTINGS.sound,
    sfx: num(st.sfx, DEFAULT_SETTINGS.sfx),
    amb: num(st.amb, DEFAULT_SETTINGS.amb),
    theme: st.theme === 'day' || st.theme === 'night' ? st.theme : 'auto',
    motion: st.motion === 'on' || st.motion === 'off' ? st.motion : 'auto',
    coords: st.coords === true,
    contrast: st.contrast === true,
  };
  if (isObj(s.runs)) {
    for (const [k, r] of Object.entries(s.runs)) {
      if (isObj(r) && typeof r.chicken === 'string' && WEEK.includes(r.chicken as ChickenId) && typeof r.status === 'string') {
        base.runs[k] = { ...(r as unknown as RunRecord), fenceList: Array.isArray(r.fenceList) ? (r.fenceList as Cell[]) : [] };
      }
    }
  }
  if (isObj(s.progress)) {
    for (const [k, p] of Object.entries(s.progress)) {
      if (isObj(p) && Array.isArray(p.fences)) {
        base.progress[k] = {
          key: String(p.key ?? k), kind: (p.kind as PuzzleKind) ?? 'daily', date: typeof p.date === 'string' ? p.date : undefined,
          fences: (p.fences as unknown[]).filter((x): x is number => Number.isInteger(x)),
          undos: Number.isInteger(p.undos) ? (p.undos as number) : 0,
          call: typeof p.call === 'string' ? p.call : null,
          notes: Array.isArray(p.notes) ? (p.notes as NoteRec[]).filter((n) => isObj(n) && typeof n.t === 'string') : [],
          at: typeof p.at === 'number' ? p.at : Date.now(),
        };
      }
    }
  }
  base.schoolDone = s.schoolDone === true;
  base.sharedTrap = s.sharedTrap === true;
  base.met = Array.isArray(s.met) ? (s.met as ChickenId[]).filter((c) => WEEK.includes(c)) : [];
  base.coldOpen = typeof s.coldOpen === 'string' ? s.coldOpen : '';
  base.trapName = typeof s.trapName === 'string' ? s.trapName.slice(0, 16) : '';
  base.ribbons = Array.isArray(s.ribbons) ? (s.ribbons as string[]).filter((x) => typeof x === 'string') : [];
  return derive(base);
}

function read(): Save {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? migrate(JSON.parse(raw)) : emptySave();
  } catch {
    return emptySave();
  }
}

function write(s: Save) {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* quota or private mode: the game still runs */
  }
}

export const save = signal<Save>(read());

/** Clone → mutate → derive → persist. */
export function update(fn: (s: Save) => void): Save {
  const next = structuredCloneSafe(save.value);
  fn(next);
  const d = derive(next);
  save.value = d;
  write(d);
  return d;
}

function structuredCloneSafe<T>(x: T): T {
  try {
    return structuredClone(x);
  } catch {
    return JSON.parse(JSON.stringify(x)) as T;
  }
}

export function resetAll() {
  const fresh = emptySave();
  save.value = fresh;
  try {
    const ls = globalThis.localStorage;
    if (ls) {
      const kill: string[] = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.startsWith('fowlplay:')) kill.push(k);
      }
      kill.forEach((k) => ls.removeItem(k));
    }
  } catch { /* ignore */ }
  write(fresh);
}

/* ---------------- derived data ---------------- */

export const EGG_RANK: Record<EggKind, number> = { golden: 3, brown: 2, white: 1, cracked: 0 };

export function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Streak (spec §4.4): consecutive cooped dailies, counting back from today (or yesterday if today is open). */
export function computeStreaks(runs: Record<string, RunRecord>, now = today()): { streak: number; longest: number } {
  const daily = new Map<string, RunRecord>();
  for (const r of Object.values(runs)) if (r.kind === 'daily' && r.date && isValidDate(r.date)) daily.set(r.date, r);
  let d = now;
  const t = daily.get(d);
  if (!t) d = addDays(d, -1);
  let streak = 0;
  for (let guard = 0; guard < 4000; guard++) {
    const r = daily.get(d);
    if (!r || r.status !== 'cooped') break;
    streak++;
    d = addDays(d, -1);
  }
  const dates = [...daily.keys()].sort();
  let longest = 0, run = 0, prev = '';
  for (const date of dates) {
    const ok = daily.get(date)!.status === 'cooped';
    if (!ok) { run = 0; prev = date; continue; }
    run = prev && addDays(prev, 1) === date && run > 0 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = date;
  }
  return { streak, longest: Math.max(longest, streak) };
}

function derive(s: Save): Save {
  const { streak, longest } = computeStreaks(s.runs);
  s.streak = streak;
  s.longestStreak = longest;
  const hen: Partial<Record<ChickenId, HenRec>> = {};
  for (const id of WEEK) hen[id] = { met: s.met.includes(id), timesCooped: 0, bestEgg: null, ruleRevealed: false, calledCorrectly: false, underPar: false };
  let made = 0, right = 0;
  for (const r of Object.values(s.runs)) {
    if (r.kind === 'school') continue;
    const h = hen[r.chicken]!;
    h.met = true;
    h.ruleRevealed = true;
    if (r.status === 'cooped') {
      h.timesCooped++;
      if (r.fences < r.par) h.underPar = true;
    }
    if (r.egg && (h.bestEgg === null || EGG_RANK[r.egg] > EGG_RANK[h.bestEgg])) h.bestEgg = r.egg;
    if (r.called) made++;
    if (r.calledRight) { right++; h.calledCorrectly = true; }
  }
  s.henhouse = hen;
  s.calls = { made, right };
  return s;
}

export function saveLike(s: Save): SaveLike {
  return { runs: s.runs, sharedTrap: s.sharedTrap, streak: s.streak, longestStreak: s.longestStreak };
}

/** Ribbons that pass now but weren't unlocked before; marks them unlocked. */
export function claimRibbons(): string[] {
  const s = save.value;
  const like = saveLike(s);
  const fresh = RIBBONS.filter((r) => !s.ribbons.includes(r.id) && safeTest(r.test, like)).map((r) => r.id);
  if (fresh.length) update((x) => { x.ribbons.push(...fresh); });
  return fresh;
}

function safeTest(t: (s: SaveLike) => boolean, s: SaveLike) {
  try { return t(s); } catch { return false; }
}

export function markMet(id: ChickenId) {
  if (!save.value.met.includes(id)) update((s) => { s.met.push(id); });
}

/** Unique key for runs that can be repeated (practice, archive, duel, school). */
export function runKeyFor(kind: PuzzleKind, base: string): string {
  return kind === 'daily' ? base : `${base}@${Date.now().toString(36)}`;
}

export function hasWon(s: Save = save.value): boolean {
  return Object.values(s.runs).some((r) => r.status === 'cooped' && r.kind !== 'school');
}
