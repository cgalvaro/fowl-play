/** Build a trap (design §6.9): edit the meadow, pick a runaway, let the farmer test it, share a link. */
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { CHICKEN_ACCENT, CHICKEN_NAMES } from '../../art';
import { CENTER, WEEK, encodeDuel, type BoardDef, type Cell, type ChickenId } from '../../engine';
import { engineClient } from '../../app/workerClient';
import { chickenHidden, entrance, kbdCursor, markShown, onBoardClick, setBoardMode, setCursor, setLook, view } from '../../app/stage';
import { claimRibbons, save, update } from '../../app/save';
import { copyText, toast, uiSound } from '../../app/store';
import { setScreenKeys } from '../../app/keys';
import { RIBBONS, neighbor } from '../../engine';
import { Portrait, Raking } from '../bits';
import { IconLink, IconEye, IconRestart, IconDice } from '../icons';
import { useSlot } from '../hooks';

const DEFAULT: BoardDef = { bales: [26, 30, 46, 52, 68, 74, 90, 94], corn: [], start: CENTER, chicken: 'henrietta' };
const draft = signal<BoardDef>(loadDraft());
type Test = { state: 'idle' } | { state: 'testing' } | { state: 'ok' | 'easy'; best: number; sig: string } | { state: 'none'; sig: string };
const test = signal<Test>({ state: 'idle' });

function loadDraft(): BoardDef {
  try {
    const d = JSON.parse(localStorage.getItem('fowlplay:draft') ?? 'null');
    if (d && Array.isArray(d.bales) && Array.isArray(d.corn) && WEEK.includes(d.chicken)) return { bales: d.bales, corn: d.corn, start: CENTER, chicken: d.chicken };
  } catch { /* fresh draft */ }
  return DEFAULT;
}
function setDraft(d: BoardDef) {
  draft.value = d;
  try { localStorage.setItem('fowlplay:draft', JSON.stringify(d)); } catch { /* fine */ }
}
const sigOf = (d: BoardDef) => `${d.chicken}|${[...d.bales].sort((a, b) => a - b).join(',')}|${[...d.corn].sort((a, b) => a - b).join(',')}`;

/** grass → bale → corn → grass */
function cycle(d: BoardDef, cell: Cell): BoardDef {
  if (cell === d.start) return d;
  const bales = d.bales.filter((c) => c !== cell), corn = d.corn.filter((c) => c !== cell);
  if (d.bales.includes(cell)) corn.push(cell);
  else if (!d.corn.includes(cell)) bales.push(cell);
  return { ...d, bales, corn };
}

function randomTrap(chicken: ChickenId): BoardDef {
  const bales = new Set<Cell>();
  const n = 9 + Math.floor(Math.random() * 4);
  const near = new Set<Cell>([CENTER, ...[0, 1, 2, 3, 4, 5].map((d) => neighbor(CENTER, d as 0)).filter((c) => c >= 0)]);
  while (bales.size < n) { const c = Math.floor(Math.random() * 121); if (!near.has(c)) bales.add(c); }
  const corn: Cell[] = [];
  if (chicken === 'gerty') { for (const c of [38, 82, 64, 56]) if (!bales.has(c) && corn.length < 3) corn.push(c); }
  return { bales: [...bales], corn, start: CENTER, chicken };
}

export function Build() {
  const slot = useSlot();
  const d = draft.value;
  const [name, setName] = useState(save.value.trapName);
  const sig = sigOf(d);
  const t = test.value;
  const fresh = 'sig' in t && t.sig === sig;

  useLayoutEffect(() => {
    setBoardMode({ interactive: true, editMode: true });
    view.loadBoardDef(draft.value);
    markShown('builder');
    setLook({ chicken: draft.value.chicken, mood: 'play', panic: 0 });
    if (chickenHidden) void entrance();
    onBoardClick((c) => { setDraft(cycle(draft.value, c)); view.loadBoardDef(draft.value); });
    return () => { onBoardClick(null); setBoardMode({ interactive: false }); setCursor(null); };
  }, []);

  useEffect(() => {
    setScreenKeys((e) => {
      const k = e.key;
      if (k === 'Enter' || k === ' ') {
        const c = kbdCursor.value;
        if (c !== null) { setDraft(cycle(draft.value, c)); view.loadBoardDef(draft.value); }
        return true;
      }
      if (!k.startsWith('Arrow')) return false;
      let c = kbdCursor.value ?? CENTER;
      const row = Math.floor(c / 11);
      const dir = k === 'ArrowLeft' ? 3 : k === 'ArrowRight' ? 0 : k === 'ArrowUp' ? (row & 1 ? 2 : 1) : (row & 1 ? 4 : 5);
      if (kbdCursor.value !== null) { const n = neighbor(c, dir as 0); if (n >= 0) c = n; }
      setCursor(c);
      return true;
    });
    return () => setScreenKeys(null);
  }, []);

  const pickHen = (id: ChickenId) => {
    uiSound('click');
    const corn = id === 'gerty' && draft.value.corn.length === 0 ? [38, 82, 64].filter((c) => !draft.value.bales.includes(c)) : draft.value.corn;
    setDraft({ ...draft.value, chicken: id, corn });
    view.loadBoardDef(draft.value);
    setLook({ chicken: id });
    void entrance();
  };

  const runTest = async () => {
    uiSound('click');
    const s = sigOf(draft.value);
    test.value = { state: 'testing' };
    try {
      const r = await engineClient().solve(draft.value);
      if (sigOf(draft.value) !== s) { test.value = { state: 'idle' }; return; }
      test.value = !Number.isFinite(r.best) ? { state: 'none', sig: s } : r.best <= 2 ? { state: 'easy', best: r.best, sig: s } : { state: 'ok', best: r.best, sig: s };
      if (Number.isFinite(r.best)) void view.playReplay(draft.value, r.solution, { speed: 2, numbered: true, endSequence: false }).then(() => {
        if (sigOf(draft.value) === s) setTimeout(() => { if (sigOf(draft.value) === s) view.loadBoardDef(draft.value); }, 900);
      });
    } catch {
      test.value = { state: 'idle' };
      toast('The farmer tripped over a bale. Try again?');
    }
  };

  const link = () => {
    if (t.state !== 'ok' || !fresh) return '';
    const payload = encodeDuel(draft.value, t.best, name.trim());
    return `${location.origin}${location.pathname}#/duel/${payload}`;
  };

  const share = async () => {
    uiSound('click');
    const url = link();
    if (!url) return;
    update((s) => { s.trapName = name.trim().slice(0, 16); s.sharedTrap = true; });
    const ok = await copyText(url);
    toast(ok ? 'Trap link copied. Dare a friend!' : 'Couldn’t reach the clipboard.', { chicken: draft.value.chicken });
    const fresh = claimRibbons();
    fresh.forEach((id, i) => setTimeout(() => { const r = RIBBONS.find((x) => x.id === id); if (r) { toast(r.name, { kind: 'ribbon', ribbon: id }); uiSound('ribbon'); } }, 900 + i * 1200));
  };

  const playIt = () => {
    uiSound('click');
    if (t.state !== 'ok' || !fresh) return;
    location.hash = `#/duel/${encodeDuel(draft.value, t.best, name.trim())}`;
  };

  return (
    <section class="screen side-screen build-screen">
      <div class="panel side-card rise" style="--i:1">
        <h1 class="side-title">Build a trap</h1>
        <p class="side-lead">Click a patch to cycle it: grass → hay bale → corn. Then let the farmer test it and dare a friend.</p>
        <div class="legend" aria-hidden="true"><span class="lg-grass">grass</span><span class="lg-arrow">→</span><span class="lg-bale">hay bale</span><span class="lg-arrow">→</span><span class="lg-corn">corn</span></div>
        <h2 class="mini-h">Runaway</h2>
        <div class="cast-strip" role="radiogroup" aria-label="Runaway">
          {WEEK.map((id) => (
            <button key={id} role="radio" aria-checked={d.chicken === id} class={`cast-mini ${d.chicken === id ? 'on' : ''}`} style={`--acc:${CHICKEN_ACCENT[id]}`}
              onClick={() => pickHen(id)} title={CHICKEN_NAMES[id].name} aria-label={CHICKEN_NAMES[id].name}><Portrait id={id} /></button>
          ))}
        </div>
        <p class="counts"><b>{d.bales.length}</b> hay bales · <b>{d.corn.length}</b> corn · <b>{CHICKEN_NAMES[d.chicken].name}</b> in the middle</p>
        <div class="row2">
          <button class="btn ghost sm" onClick={() => { uiSound('click'); setDraft({ ...draft.value, bales: [], corn: [] }); view.loadBoardDef(draft.value); }}><IconRestart size={18} /> Clear</button>
          <button class="btn ghost sm" onClick={() => { uiSound('click'); setDraft(randomTrap(draft.value.chicken)); view.loadBoardDef(draft.value); }}><IconDice size={18} /> Scatter bales</button>
        </div>
        <button class="btn lg straw test-btn" disabled={t.state === 'testing'} onClick={() => void runTest()}>
          <IconEye size={22} /> {t.state === 'testing' ? 'The farmer is thinking…' : 'Test it'}
        </button>
        <div class={`verdict ${fresh ? t.state : 'idle'}`} aria-live="polite">
          {t.state === 'testing' && <Raking text="The farmer is pacing the fences…" />}
          {(!fresh && t.state !== 'testing') && <p>Test your trap to get its par.</p>}
          {fresh && t.state === 'ok' && <p><b>Trap set!</b> The farmer needs {t.best} fences. Par is {t.best + 2}.</p>}
          {fresh && t.state === 'easy' && <p><b>Too easy.</b> The farmer did it in {t.best}. Open it up a little.</p>}
          {fresh && t.state === 'none' && <p><b>Unsolvable.</b> Even the farmer can't catch her. Clear a gap or two.</p>}
        </div>
        <label class="name-field">
          <span>Sign your trap</span>
          <input type="text" maxLength={16} value={name} placeholder="Your name" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </label>
        <div class="row2">
          <button class="btn" disabled={!(fresh && t.state === 'ok')} onClick={() => void share()}><IconLink size={20} /> Share trap</button>
          <button class="btn wood" disabled={!(fresh && t.state === 'ok')} onClick={playIt}>Play it</button>
        </div>
      </div>
      <div class="slot-col"><div class="board-slot" ref={slot.ref} /></div>
    </section>
  );
}
