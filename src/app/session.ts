/**
 * A run of the game: turns, queued clicks, undo + lasso, Call it, the end sequences,
 * the saved record, in-progress resume (spec §2.5, §4, §8.3).
 */
import { computed, signal } from '@preact/signals';
import {
  RULES, callOptions, canPlace, distToField, eggFor, fenceCount, newGame, placeFence, shareText, undo as engineUndo,
  type Cell, type ChickenId, type GameState, type Puzzle, type PuzzleKind, type TurnEvent,
} from '../engine';
import { engineClient } from './workerClient';
import { hideChicken, panicFor, setCursor, setLook, show, shownKey, view, entrance } from './stage';
import { claimRibbons, markMet, runKeyFor, save, today, update, type NoteRec, type Progress, type RunRecord } from './save';
import { narrate, toast, uiSound } from './store';
import { hintFor, lastHopDir, narrationFor, notesFor } from './words';
import type { Route } from './router';
import { RIBBONS } from '../engine';

export type Phase = 'playing' | 'escaped' | 'over';

export interface DuelInfo { name: string; claimedBest: number; bestMatches: boolean; payload: string }

export class GameSession {
  readonly puzzle: Puzzle;
  readonly id: string;
  readonly kind: PuzzleKind;
  readonly duel: DuelInfo | null;
  readonly chicken: ChickenId;
  readonly options: string[];
  readonly hist = signal<GameState[]>([]);
  readonly events = signal<TurnEvent[]>([]);
  readonly notes = signal<NoteRec[]>([]);
  readonly call = signal<string | null>(null);
  readonly phase = signal<Phase>('playing');
  readonly result = signal<RunRecord | null>(null);
  readonly cardVisible = signal(false);
  readonly replaying = signal<null | 'farmer' | 'mine'>(null);
  readonly replayDone = signal(false);
  readonly busy = signal(false);
  /** true until the first entrance has played on the board. */
  needsEntrance = true;
  /** freshly finished this visit (animations, count-ups) vs reopened later. */
  justFinished = false;
  newRibbons: string[] = [];
  /** School hook: called after the run ends. */
  onEnd: ((s: GameSession) => void) | null = null;
  private queued: Cell | null = null;
  private abort: AbortController | null = null;
  private munching = false;
  private runKey: string;

  readonly state = computed(() => this.hist.value[this.hist.value.length - 1]);
  readonly dist = computed(() => distToField(this.state.value));
  readonly fences = computed(() => fenceCount(this.state.value));
  readonly undosLeft = computed(() => (this.kind === 'daily' ? Math.max(0, 3 - this.state.value.undosUsed) : Infinity));
  readonly hint = computed(() => hintFor(this.state.value, this.events.value, this.dist.value));

  constructor(puzzle: Puzzle, id: string, duel: DuelInfo | null = null) {
    this.puzzle = puzzle;
    this.id = id;
    this.kind = puzzle.kind;
    this.duel = duel;
    this.chicken = puzzle.board.chicken;
    this.options = callOptions(puzzle.key, this.chicken);
    this.runKey = runKeyFor(puzzle.kind, puzzle.key);
    this.hist.value = [newGame(puzzle.board)];
  }

  get progressKey() { return this.kind === 'archive' ? `archive:${this.puzzle.date}` : this.puzzle.key; }
  get saves() { return this.kind !== 'school'; }

  /* ---------------- restore ---------------- */

  /** Rebuild a history by replaying fences through the engine. */
  private rebuild(fences: Cell[], undos: number) {
    const hist: GameState[] = [newGame(this.puzzle.board)];
    const evs: TurnEvent[] = [];
    for (const f of fences) {
      const s = hist[hist.length - 1];
      if (s.status !== 'playing' || !canPlace(s, f)) break;
      const r = placeFence(s, f);
      hist.push(r.state);
      evs.push(r.event);
    }
    hist[hist.length - 1] = { ...hist[hist.length - 1], undosUsed: undos };
    this.hist.value = hist;
    this.events.value = evs;
  }

  restoreProgress(p: Progress) {
    this.rebuild(p.fences, p.undos);
    this.notes.value = p.notes.slice();
    this.call.value = p.call;
    const st = this.state.value.status;
    this.phase.value = st === 'escaped' ? 'escaped' : 'playing';
    this.needsEntrance = false;
  }

  restoreFinished(rec: RunRecord) {
    this.rebuild(rec.fenceList, rec.undos);
    this.call.value = rec.call;
    this.phase.value = 'over';
    this.result.value = rec;
    this.cardVisible.value = true;
    this.needsEntrance = false;
    this.runKey = rec.key;
    const notes: NoteRec[] = [];
    let prev = newGame(this.puzzle.board);
    this.hist.value.slice(1).forEach((s, i) => { notes.push(...notesFor(this.events.value[i], prev, s)); prev = s; });
    this.notes.value = notes;
  }

  /** Puts this run on the board (instant). */
  showOnBoard() {
    show(this.state.value, this.id);
    view.setTension(this.dist.value);
    const st = this.state.value.status;
    setLook({ chicken: this.chicken, mood: st === 'cooped' ? 'cooped' : st === 'escaped' ? 'escaped' : 'play', panic: st === 'playing' ? panicFor(this.dist.value) : 0 });
  }

  async playEntrance() {
    this.needsEntrance = false;
    if (this.saves) markMet(this.chicken);
    await entrance();
  }

  /* ---------------- turns ---------------- */

  async place(cell: Cell) {
    if (this.phase.value !== 'playing' || this.replaying.value) return;
    const s = this.state.value;
    if (!canPlace(s, cell)) return;
    if (this.busy.value || view.busy) {
      if (this.queued === cell) return;
      this.queued = cell;
      view.setQueued(cell);
      return;
    }
    if (this.saves) markMet(this.chicken);
    this.busy.value = true;
    let ended = false;
    try {
      const { state, event } = placeFence(s, cell);
      if (state.status === 'cooped') this.munching = s.skipNext;
      this.hist.value = [...this.hist.value, state];
      this.events.value = [...this.events.value, event];
      const lines = notesFor(event, s, state);
      this.persist(lines);
      await view.animateTurn(event, state);
      if (this.state.value !== state) return;
      this.addNotes(lines);
      narrate(narrationFor(event, state));
      setLook({ panic: state.status === 'playing' ? panicFor(event.distAfter) : 0 });
      if (state.status === 'cooped') {
        ended = true;
        await this.finish();
        return;
      }
      if (state.status === 'escaped') {
        ended = true;
        this.clearQueue();
        setLook({ mood: 'escaped', panic: 0 });
        this.phase.value = 'escaped';
        await view.playEscape();
        if (this.state.value !== state) return;
        if (this.undosLeft.value > 0) {
          this.persist();
        } else {
          await this.finish();
        }
        return;
      }
    } finally {
      this.busy.value = false;
    }
    if (ended) return;
    const q = this.queued;
    this.clearQueue();
    if (q !== null && this.phase.value === 'playing') void this.place(q);
  }

  private clearQueue() {
    this.queued = null;
    view.setQueued(null);
  }

  async undo() {
    if (this.replaying.value || this.busy.value) return;
    if (this.phase.value === 'over') return;
    if (this.hist.value.length < 2) {
      toast('Nothing to undo yet.', { chicken: this.chicken });
      return;
    }
    if (this.undosLeft.value <= 0) {
      toast('No undos left today. Make every fence count!', { chicken: this.chicken });
      return;
    }
    this.clearQueue();
    const from = this.state.value;
    const nh = engineUndo(this.hist.value);
    const to = nh[nh.length - 1];
    const lasso = from.status === 'escaped';
    this.hist.value = nh;
    this.events.value = this.events.value.slice(0, -1);
    this.phase.value = 'playing';
    this.busy.value = true;
    const name = RULES[this.chicken].name;
    this.addNotes([{ t: lasso ? 'Undo · yee-haw, lassoed back!' : 'Undo · she moonwalks back', k: 'undo' }]);
    narrate(lasso ? `Undo. You lassoed ${name} back.` : `Undo. ${name} hops back.`);
    const d = distToField(to);
    setLook({ mood: 'play', panic: panicFor(d) });
    this.persist();
    try {
      await view.animateUndo(from, to, lasso);
    } finally {
      this.busy.value = false;
    }
    view.setTension(d);
  }

  /** Practice only (spec §2.5): start this board over. */
  async restart() {
    if (this.kind === 'daily' || this.replaying.value) return;
    view.skip();
    this.clearQueue();
    this.hist.value = [newGame(this.puzzle.board)];
    this.events.value = [];
    this.notes.value = [];
    this.call.value = null;
    this.phase.value = 'playing';
    this.result.value = null;
    this.cardVisible.value = false;
    this.runKey = runKeyFor(this.kind, this.puzzle.key);
    this.persist();
    this.showOnBoard();
    narrate('Fresh start. Same meadow.');
    await this.playEntrance();
  }

  /** She escaped and the player stops lassoing: the run ends. */
  async letHerGo() {
    if (this.phase.value !== 'escaped') return;
    await this.finish();
  }

  makeCall(text: string) {
    if (this.call.value !== null || (this.phase.value === 'over' && this.kind !== 'school')) return;
    this.call.value = text;
    this.addNotes([{ t: 'Called it! Sealed until the end.', k: 'info' }]);
    narrate('Your call is sealed. We find out at the end.');
    this.persist();
  }

  get calledRight() { return this.call.value !== null && this.call.value === RULES[this.chicken].rule; }

  /* ---------------- the end ---------------- */

  private async finish() {
    this.clearQueue();
    this.phase.value = 'over';
    this.justFinished = true;
    const st = this.state.value;
    const fences = fenceCount(st);
    const egg = eggFor(st.status, fences, this.puzzle.par);
    const rec: RunRecord = {
      key: this.runKey, kind: this.kind, date: this.puzzle.date, chicken: this.chicken, status: st.status,
      fences, par: this.puzzle.par, best: this.puzzle.best, undos: st.undosUsed, egg,
      called: this.call.value !== null, calledRight: this.calledRight, jumpUsed: st.jumpUsed,
      coopedWhileMunching: st.status === 'cooped' && this.munching, practice: this.kind !== 'daily',
      at: Date.now(), call: this.call.value, fenceList: [...st.fences], no: this.puzzle.no,
      duelName: this.duel?.name, lastDir: lastHopDir(this.events.value),
    };
    this.result.value = rec;
    if (this.saves) {
      update((s) => {
        s.runs[rec.key] = rec;
        delete s.progress[this.progressKey];
      });
      this.newRibbons = claimRibbons();
    }
    if (st.status === 'cooped') {
      setLook({ mood: 'cooped', panic: 0 });
      this.addNotes([{ t: `Cooped in ${fences} ${fences === 1 ? 'fence' : 'fences'}!`, k: 'win' }]);
      await view.playCooped(egg, egg === 'golden' && fences < this.puzzle.best);
    } else {
      setLook({ mood: 'escaped', panic: 0 });
    }
    this.cardVisible.value = true;
    uiSound('ribbon');
    this.onEnd?.(this);
    if (this.newRibbons.length) {
      const fresh = this.newRibbons.slice();
      fresh.forEach((id, i) => setTimeout(() => {
        const r = RIBBONS.find((x) => x.id === id);
        if (r) { toast(r.name, { kind: 'ribbon', ribbon: id }); uiSound('ribbon'); }
      }, 1500 + i * 1300));
    }
  }

  shareText(): string {
    const rec = this.result.value;
    return shareText({ puzzle: this.puzzle, state: this.state.value, calledRight: rec?.calledRight ?? this.calledRight, duelName: this.duel?.name });
  }

  /* ---------------- replays ---------------- */

  async watch(which: 'farmer' | 'mine') {
    this.abort?.abort();
    view.skip();
    const ac = new AbortController();
    this.abort = ac;
    this.replaying.value = which;
    setCursor(null);
    this.replayDone.value = false;
    const rec = this.result.value;
    const fences = which === 'farmer' ? this.puzzle.solution : rec?.fenceList ?? [...this.state.value.fences];
    const egg = which === 'farmer' ? eggFor('cooped', this.puzzle.best, this.puzzle.par) : rec?.egg && rec.egg !== 'cracked' ? rec.egg : 'brown';
    setLook({ mood: 'play', panic: 0 });
    narrate(which === 'farmer' ? `Watch the farmer: ${this.puzzle.best} fences.` : 'Your replay.');
    try {
      await view.playReplay(this.puzzle.board, fences, { speed: which === 'farmer' ? 1.5 : 1, numbered: which === 'farmer', signal: ac.signal, egg, endSequence: true });
    } catch { /* aborted */ }
    if (ac.signal.aborted || this.abort !== ac) return;
    this.replayDone.value = true;
  }

  stopReplay() {
    this.abort?.abort();
    this.abort = null;
    this.replaying.value = null;
    this.replayDone.value = false;
    this.showOnBoard();
  }

  /* ---------------- bits ---------------- */

  private addNotes(n: NoteRec[]) {
    if (n.length) this.notes.value = [...this.notes.value, ...n];
  }

  private persist(pending: NoteRec[] = []) {
    if (!this.saves) return;
    const st = this.state.value;
    const key = this.progressKey;
    if (this.phase.value === 'over') return;
    const p: Progress = {
      key, kind: this.kind, date: this.puzzle.date, fences: [...st.fences], undos: st.undosUsed,
      call: this.call.value, notes: [...this.notes.value, ...pending].slice(-60), at: Date.now(),
    };
    update((s) => { s.progress[key] = p; });
  }
}

/* ---------------- the current run + loading ---------------- */

export const current = signal<GameSession | null>(null);
export const loadError = signal<string | null>(null);

view.onCue((c) => {
  const s = current.value;
  if (!s || !s.replaying.value) return;
  if (c === 'cooped') setLook({ mood: 'cooped' });
  if (c === 'escaped') setLook({ mood: 'escaped' });
});

/** Today's puzzle, shared by Today and the daily run. */
export const todayPuzzle = signal<Puzzle | null>(null);
let todayLoading: Promise<Puzzle> | null = null;
let todayDate = '';

export function loadToday(): Promise<Puzzle> {
  const d = today();
  if (todayLoading && todayDate === d) return todayLoading;
  todayDate = d;
  todayLoading = engineClient().daily(d).then((p) => { todayPuzzle.value = p; return p; });
  todayLoading.catch(() => { todayLoading = null; });
  return todayLoading;
}

export function sessionIdFor(r: Route): string | null {
  if (r.name === 'play') {
    if (r.mode === 'daily') return `daily:${today()}`;
    if (r.mode === 'archive') return `archive:${r.date}`;
    return `practice:${r.difficulty}:${r.n}:${r.chicken}`;
  }
  if (r.name === 'duel') return `duel:${r.payload}`;
  return null;
}

/** Builds (or reuses) the session for a play route. */
export async function openSession(r: Route): Promise<GameSession> {
  const id = sessionIdFor(r);
  if (!id) throw new Error('not a play route');
  const cur = current.value;
  if (cur && cur.id === id) return cur;
  let s: GameSession;
  if (r.name === 'duel') {
    const res = await engineClient().duelSolve(r.payload);
    if (!res) throw new Error('bad-duel');
    s = new GameSession(res.puzzle, id, { name: res.name || 'a friend', claimedBest: res.claimedBest, bestMatches: res.bestMatches, payload: r.payload });
  } else if (r.name === 'play' && r.mode === 'daily') {
    const p = await loadToday();
    s = new GameSession(p, id);
  } else if (r.name === 'play' && r.mode === 'archive') {
    const p = await engineClient().daily(r.date);
    s = new GameSession({ ...p, kind: 'archive' }, id);
  } else if (r.name === 'play' && r.mode === 'practice') {
    const p = await engineClient().practice(r.n, r.difficulty, r.chicken);
    s = new GameSession(p, id);
  } else throw new Error('not a play route');
  const sv = save.value;
  if (s.kind === 'daily') {
    const rec = sv.runs[s.puzzle.key];
    if (rec) s.restoreFinished(rec);
    else if (sv.progress[s.puzzle.key]) s.restoreProgress(sv.progress[s.puzzle.key]);
  } else {
    const p = sv.progress[s.progressKey];
    if (p) s.restoreProgress(p);
  }
  // another route may have taken over while we were loading
  const again = current.value;
  if (again && again.id === id) return again;
  current.value = s;
  return s;
}

/** Today's board state for the Today screen (in progress, finished, or fresh). */
export function todayState(p: Puzzle): { state: GameState; started: boolean; done: RunRecord | null } {
  const cur = current.value;
  if (cur && cur.id === p.key) {
    return { state: cur.state.value, started: cur.hist.value.length > 1 || !cur.needsEntrance, done: cur.phase.value === 'over' ? cur.result.value : null };
  }
  const sv = save.value;
  const rec = sv.runs[p.key];
  const tmp = new GameSession(p, p.key);
  if (rec) { tmp.restoreFinished(rec); return { state: tmp.state.value, started: true, done: rec }; }
  const prog = sv.progress[p.key];
  if (prog) { tmp.restoreProgress(prog); return { state: tmp.state.value, started: true, done: null }; }
  return { state: tmp.state.value, started: false, done: null };
}

/** Meta screens park the board: make sure it shows something (today's meadow) after a cold load. */
export async function ensureBoardShown() {
  if (shownKey) return;
  let p: Puzzle;
  try { p = await loadToday(); } catch { return; }
  if (shownKey) return;
  const ts = todayState(p);
  show(ts.state, p.key);
  setLook({ chicken: p.board.chicken, mood: 'play', panic: 0 });
  if (!ts.started) void hideChicken();
}