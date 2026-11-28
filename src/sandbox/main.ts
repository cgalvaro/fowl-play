/**
 * Fowl Play — living design system v2 (sandbox.html).
 * Showcases every renderer/art/audio export with a playable board (driven by a
 * sandbox-only simulator) and scripted scenarios for every choreographed moment.
 */
import './sandbox.css';
import { createBoardView, createScene, initialState, ChickenRig, Animator, ease, ticker } from '../render';
import type { BoardView, SceneView, SkyId, SfxId, BoardCue } from '../render/types';
import type { BoardDef, Cell, ChickenId, EggKind, GameState, TurnEvent } from '../engine/types';
import {
  portraitSVG, eggSVG, rosetteSVG, logoSVG, fenceSVG, baleSVG, cornSVG, nestSVG, chickenSVG, malletSVG, MALLET_CURSOR,
  SKIES, skyForChicken, CHICKEN_ACCENT, CHICKEN_NAMES, PALETTE as P, howToPlaySteps, QUICK_INSTRUCTIONS,
} from '../art';
import { audio } from '../audio';
import { canPlace, placeFence, replay, distToField } from './sim';
import { neighbor, hexDistance, isEdge, cellName } from '../render/geom';

const WEEK: ChickenId[] = ['clucky', 'dottie', 'pip', 'henrietta', 'gerty', 'nugget', 'earl'];
const SIZE = 11, CENTER = 60;
const DIRS = ['east', 'north-east', 'north-west', 'west', 'south-west', 'south-east'];
const ARROWS = ['→', '↗', '↖', '←', '↙', '↘'];
const BARKS: Record<ChickenId, string[]> = {
  clucky: ['Is that a FENCE?', 'Eep!', 'Not the wood!', 'I saw that.'],
  dottie: ['Ooh, a cloud…', 'Where was I?', 'La la la.', 'Was that a butterfly?'],
  pip: ['Gotta go fast!', 'Catch me!', 'Zoom zoom.', 'Warming up!'],
  henrietta: ['The barn side is my good side.', 'Darling, please.', 'Paparazzi!', 'Fabulous.'],
  gerty: ['Is that corn?', 'Snack time.', 'Nom.', 'I could eat.'],
  nugget: ['Watch this!', 'I can fly. Ish.', 'Fences? Pfft.', 'Cleared for take-off!'],
  earl: ['Two moves ahead, farmer.', 'Cock-a-doodle-NO.', 'Cute fence.', 'Is that all?'],
};
const TELLS: Record<ChickenId, string> = {
  clucky: 'Glances back at your last fence. Sweat drop wobbles.',
  dottie: 'Thought cloud drifts left before each hop.',
  pip: 'Crouch + speed lines on the turn before a double hop.',
  henrietta: 'Preens toward the barn (west) after every hop.',
  gerty: 'Drools at nearby corn. Sits and munches for a turn.',
  nugget: 'Eyes the fences and does practice flaps.',
  earl: 'Crows each turn. Lightning. No tell — he is just smart.',
};

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------------- board generation (sandbox) ---------------- */

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function genBoard(chicken: ChickenId, seed = 7): BoardDef {
  const r = rng(seed * 97 + WEEK.indexOf(chicken) * 13);
  const bales = new Set<Cell>();
  while (bales.size < 8) {
    const c = Math.floor(r() * SIZE * SIZE);
    if (isEdge(c, SIZE) || hexDistance(c, CENTER, SIZE) < 2) continue;
    bales.add(c);
  }
  const corn: Cell[] = [];
  if (chicken === 'gerty') {
    for (const c of [38, 82, 64]) if (!bales.has(c)) corn.push(c);
  }
  return { bales: [...bales], corn, start: CENTER, chicken };
}

/* ---------------- page ---------------- */

const root = $('#sb');
root.innerHTML = `
<section class="hero">
  <div class="scene-host" id="sceneHost"></div>
  <header class="topbar"><div class="logo">${logoSVG()}</div><span class="pill">A chicken is loose. Fence it in before it flies the coop.</span></header>
  <div class="stage">
    <aside class="console" id="console">
      <div class="plank"><span>Playground</span><span><b></b> <b></b></span></div>
      <div class="grp"><div class="lbl">Runaway <span id="dayLbl"></span></div><div class="row" id="henChips"></div></div>
      <div class="grp"><div class="lbl">Sky</div><div class="row" id="skyChips"></div>
        <div class="row" style="margin-top:8px"><label class="tog"><input type="checkbox" id="night"> Night</label>
        <span class="lbl" style="margin:0 0 0 8px">Tension</span><input type="range" id="tension" min="1" max="5" value="5" style="width:110px"><span id="tensionLbl" class="kbd">calm</span></div></div>
      <div class="grp"><div class="lbl">Moments</div><div class="row" id="moments"></div>
        <p class="hint">Click the board to drop fences. <span class="kbd">←↑→↓</span> cursor · <span class="kbd">Enter</span> drop · <span class="kbd">Z</span> undo · clicks during her hop are <b>queued</b>.</p></div>
      <div class="grp"><div class="lbl">Board options</div><div class="togs" id="opts"></div></div>
      <div class="grp"><div class="lbl">Sound <span>off by default</span></div>
        <div class="row"><button class="btn sm straw" id="soundBtn">🔈 Turn sound on</button></div>
        <div class="row" style="margin-top:6px;gap:10px"><span style="font:700 12.5px var(--sans)">Sfx</span><input type="range" id="sfxVol" min="0" max="100" value="80" style="width:90px"><span style="font:700 12.5px var(--sans)">Ambience</span><input type="range" id="ambVol" min="0" max="100" value="45" style="width:90px"></div></div>
      <div class="grp"><div class="lbl">Field notes</div><div class="notes" id="notes"></div></div>
    </aside>
    <div class="play-col">
      <div class="board-wrap"><div class="nametag" id="nametag"></div><div id="board"></div><div class="result" id="result" hidden></div></div>
      <div class="quick"><span class="qi">${QUICK_INSTRUCTIONS}</span><button class="btn sm straw" id="howBtn">How to play</button></div>
    </div>
  </div>
</section>

<section class="band" id="cast"><div class="wrap">
  <div class="head"><h2>Seven runaways, seven tells.</h2><p>Same drawing everywhere — board, portrait, poster, toast. One signature accessory and one behavioural tell each. Watch each one run her tell.</p></div>
  <div class="cast" id="castGrid"></div>
</div></section>

<section class="band alt"><div class="wrap">
  <div class="head"><h2>Every weekday has its own sky.</h2><p>Dawn to storm: drifting clouds, a turning windmill, rain and lightning for Big Earl, fireflies at night.</p></div>
  <div class="skies" id="skies"></div>
</div></section>

<section class="band"><div class="wrap">
  <div class="head"><h2>The farmyard kit.</h2><p>Fences, hay bales, corn, eggs, rosettes and portraits.</p></div>
  <div class="kit">
    <div class="card c5"><h3>Props</h3><div class="figs" id="props"></div><p class="cap2">Upright, 2 px soil-ink outline, ±2° seeded jitter on the board. The bale is taller than the fence: "too tall to jump".</p></div>
    <div class="card c7"><h3>Egg rating</h3><div class="figs" id="eggs"></div><p class="cap2">Colour is never the only signal: golden has a star, brown has speckles, cracked has a zigzag.</p></div>
    <div class="card c7"><h3>Portraits</h3><div class="figs" id="portraits"></div></div>
    <div class="card c5"><h3>Rosettes</h3><div class="figs" id="rosettes"></div></div>
    <div class="card c4"><h3>Poses</h3><div class="figs" id="poses"></div></div>
    <div class="card c4"><h3>Mallet cursor</h3><div class="mallet-zone" id="mallet">hover me</div><p class="cap2">Your fencing mallet.</p></div>
    <div class="card c4"><h3>Logo</h3><div id="logoBig" style="padding:10px 0"></div><p class="cap2">The "o" is an egg.</p></div>
    <div class="card c12"><h3>Sound board</h3><div class="sounds" id="sounds" style="margin-top:12px"></div>
      <div class="sounds" style="margin-top:12px" id="ambs"></div><p class="cap2">Turn sound on in the playground first.</p></div>
  </div>
</div></section>

<section class="band alt"><div class="wrap">
  <div class="head"><h2>Build a trap.</h2><p>Click a patch to cycle grass → hay bale → corn, then dare a friend to solve it.</p></div>
  <div class="kit">
    <div class="c8"><div class="thumbs" id="thumbs"></div></div>
    <div class="card c4"><h3>Build a trap</h3><div class="builder" style="margin-top:10px"><div id="builder"></div></div><p class="cap2">Click a cell to cycle it.</p></div>
  </div>
</div></section>
<div class="modal" id="howto" hidden><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="howTitle">
  <div class="plank"><span id="howTitle">How to play</span><button class="x" id="howClose" aria-label="Close">✕</button></div>
  <div class="steps" id="steps"></div>
  <div class="modal-foot"><button class="btn" id="howGo">Got it, let me play!</button></div>
</div></div>
<footer><span>Fowl Play</span><span>A chicken is loose. Fence it in before it flies the coop.</span></footer>`;

/* ---------------- scene + board ---------------- */

const scene: SceneView = createScene();
scene.mount($('#sceneHost'));
const view: BoardView = createBoardView();
view.setOptions({ interactive: true });
view.mount($('#board'));
view.setReplayEngine(replay);

let chicken: ChickenId = 'dottie';
let sky: SkyId = skyForChicken(chicken);
let night = false;
let reduced = false;
let history: GameState[] = [];
let queued: Cell | null = null;
let cursor: Cell | null = null;
let seed = 3;
let editMode = false;
let soundOn = false;

const cur = () => history[history.length - 1];

view.onCue((c: BoardCue) => { if (c === 'lightning') scene.flash(); });

function note(text: string) {
  const n = $('#notes');
  const d = document.createElement('div');
  n.appendChild(d);
  // writes itself in, character by character over 250 ms
  const steps = Math.max(1, text.length);
  let i = 0;
  const iv = setInterval(() => { i = Math.min(steps, i + Math.ceil(steps / 12)); d.textContent = text.slice(0, i); if (i >= steps) clearInterval(iv); }, 250 / 12);
  n.scrollTop = n.scrollHeight;
}

function setScene(mood: 'play' | 'cooped' | 'escaped' = 'play', panic: 0 | 1 | 2 = 0) {
  scene.set({ sky, night, mood, panic });
  view.setLighting({ sky, night: night && mood === 'play' });
  if (soundOn) audio.ambience(night ? 'night' : sky === 'storm' ? 'storm' : 'meadow', panic);
}

function updateTag() {
  const n = CHICKEN_NAMES[chicken];
  $('#nametag').innerHTML = `<i style="background:${CHICKEN_ACCENT[chicken]}"></i>${n.name} <small>· ${n.title}</small>`;
  $('#dayLbl').textContent = n.day;
}

function newGame(c: ChickenId = chicken, keepSky = false, def?: BoardDef) {
  hideResult();
  chicken = c;
  if (!keepSky) sky = skyForChicken(c);
  const b = def ?? genBoard(c, seed);
  history = [initialState(b)];
  queued = null;
  view.setQueued(null);
  view.load(cur());
  view.setTension(distToField(cur()));
  setScene('play', 0);
  updateTag();
  renderChips();
  $('#notes').innerHTML = '';
  note(`New run · ${CHICKEN_NAMES[c].name} is loose on ${cellName(b.start, SIZE)}.`);
}

function egg(fences: number): EggKind { return fences <= 6 ? 'golden' : fences <= 8 ? 'brown' : 'white'; }

async function turn(cell: Cell) {
  const s = cur();
  if (!canPlace(s, cell)) return;
  const { state, event } = placeFence(s, cell);
  history.push(state);
  logTurn(event, state);
  await view.animateTurn(event, state);
  const panic: 0 | 1 | 2 = state.status !== 'playing' ? 0 : event.distAfter <= 2 ? 2 : event.distAfter === 3 ? 1 : 0;
  view.setTension(event.distAfter);
  if (state.status === 'cooped') {
    setScene('cooped');
    const e = egg(state.fences.length + state.undosUsed);
    note(`Cooped in ${state.fences.length} fences! ${e} egg.`);
    await view.playCooped(e, e === 'golden');
    if (cur() === state) showResult('cooped', state.fences.length + state.undosUsed, e);
  } else if (state.status === 'escaped') {
    setScene('escaped');
    note('She flew the coop! Undo for the lasso.');
    await view.playEscape();
    if (cur() === state) showResult('escaped', state.fences.length + state.undosUsed, 'cracked');
  } else setScene('play', panic);
  if (queued !== null) {
    const q = queued; queued = null; view.setQueued(null);
    if (cur().status === 'playing') await turn(q);
  }
}

function logTurn(ev: TurnEvent, s: GameState) {
  const n = s.trail.length;
  if (ev.skipped) return note(`Hop ${n} · munching, she didn't move`);
  if (ev.status === 'cooped' && !ev.hops.length) return note(`Fence on ${cellName(ev.fence, SIZE)} · nowhere to go!`);
  for (const hop of ev.hops) {
    const torn = hop.tied.length > 1 ? `torn between ${hop.tied.length} · ` : '';
    note(`Hop ${s.trail.indexOf(hop.from) + 1} · ${torn}${hop.kind === 'jump' ? 'JUMPED ' : 'went '}${DIRS[hop.dir].replace('north', 'N').replace('south', 'S').replace('-west', 'W').replace('-east', 'E').replace('east', 'E').replace('west', 'W').toUpperCase()} ${ARROWS[hop.dir]}`);
  }
}

function play(cell: Cell) {
  if (editMode) return editCell(cell, mainDef(), (d) => { history = [initialState(d)]; view.loadBoardDef(d); });
  if (view.busy) {
    if (cur().status === 'playing' && canPlace(cur(), cell)) { queued = cell; view.setQueued(cell); }
    return;
  }
  if (cur().status !== 'playing') return;
  void turn(cell);
}
view.onCellClick(play);
view.onCellHover((c) => { if (c !== null) cursor = null, view.setCursor(null); });

async function undo() {
  if (history.length < 2 || view.busy) return;
  const from = history.pop()!;
  const to = { ...cur(), undosUsed: cur().undosUsed + 1 };
  history[history.length - 1] = to;
  const lasso = from.status === 'escaped';
  hideResult();
  note(lasso ? 'Undo · YEE-HAW, lassoed back!' : 'Undo · she moonwalks back.');
  setScene('play', 0);
  await view.animateUndo(from, to, lasso);
  view.setTension(distToField(to));
}

/* ---------------- result card + how to play ---------------- */

function hideResult() { const r = document.getElementById('result'); if (r) { r.hidden = true; r.innerHTML = ''; } }
function showResult(kind: 'cooped' | 'escaped', fences: number, e: EggKind) {
  const r = $('#result');
  const n = CHICKEN_NAMES[chicken];
  const fs = `<b>${fences}</b> fence${fences === 1 ? '' : 's'}`;
  r.className = `result ${kind}`;
  r.innerHTML = kind === 'cooped'
    ? `<i class="nail"></i><div class="egg">${eggSVG(e, { sparkle: e === 'golden' })}</div><h3>Cooped! 🥚</h3><p>${fs} · ${e} egg</p><p class="sub">${n.name} is snug in her nest.</p>
<div class="row"><button class="btn" data-a="again">Play again</button><button class="btn ghost" data-a="replay">Watch the farmer</button></div>`
    : `<i class="nail"></i><div class="egg">${eggSVG('cracked')}</div><h3>She flew the coop!</h3><p>${fs} · cracked egg</p><p class="sub">Last seen flapping over the flowers.</p>
<div class="row"><button class="btn" data-a="again">Play again</button><button class="btn wood" data-a="lasso">Lasso her back</button></div>`;
  r.hidden = false;
  r.querySelectorAll('button').forEach((b) => b.addEventListener('click', async () => {
    audio.play('click');
    const a = (b as HTMLElement).dataset.a;
    if (a === 'again') await playAgain();
    if (a === 'lasso') await undo();
    if (a === 'replay') { hideResult(); await scenarios.find((x) => x[0].startsWith('Farmer'))![2](); }
  }));
  audio.play('ribbon');
}
async function playAgain() {
  hideResult();
  seed++;
  newGame(chicken, true);
  await view.playIntro({ hideChicken: true });
  await sleep(150);
  await view.playEntrance();
}

function openHow() {
  $('#steps').innerHTML = howToPlaySteps(chicken).map((st) => `<figure class="step"><span class="num">${st.n}</span>${st.svg}<figcaption><b>${st.title}</b><span>${st.text}</span></figcaption></figure>`).join('');
  $('#howto').hidden = false;
  audio.play('flip');
  ($('#howClose') as HTMLButtonElement).focus();
}
function closeHow() { $('#howto').hidden = true; }

/* ---------------- edit mode ---------------- */

function mainDef(): BoardDef { return cur().board; }
function editCell(cell: Cell, d: BoardDef, apply: (d: BoardDef) => void) {
  if (cell === d.start) return;
  const bales = d.bales.filter((c) => c !== cell), corn = d.corn.filter((c) => c !== cell);
  if (d.bales.includes(cell)) corn.push(cell);
  else if (!d.corn.includes(cell)) bales.push(cell);
  apply({ ...d, bales, corn });
}

/* ---------------- scenarios ---------------- */

function far(s: GameState): Cell {
  // a legal cell far from her
  let best = -1, bd = -1;
  for (let c = 0; c < SIZE * SIZE; c++) {
    if (!canPlace(s, c)) continue;
    const d = hexDistance(c, s.pos, SIZE) + ((c * 7) % 5) * 0.1;
    if (d > bd && d < 6) { bd = d; best = c; }
  }
  return best;
}

function stateWith(c: ChickenId, pos: Cell, fences: Cell[], extra: Partial<GameState> = {}, bales: Cell[] = []): GameState {
  const b: BoardDef = { bales, corn: [], start: CENTER, chicken: c };
  return { ...initialState(b), pos, fences, chickenTurns: fences.length, lastFence: fences[fences.length - 1] ?? null, ...extra };
}

function loadState(s: GameState, keepSky = false) {
  hideResult();
  chicken = s.board.chicken;
  if (!keepSky) sky = skyForChicken(chicken);
  history = [s];
  view.load(s);
  view.setTension(distToField(s));
  setScene('play', 0);
  updateTag();
  renderChips();
}

const ring = (c: Cell) => [0, 1, 2, 3, 4, 5].map((d) => neighbor(c, d, SIZE));

const scenarios: [string, string, () => Promise<void> | void][] = [
  ['Cold open', 'straw', async () => {
    newGame(chicken);
    await view.playIntro({ hideChicken: true });
    await sleep(250);
    await view.playEntrance();
  }],
  ['Fence drop', '', async () => { if (cur().status !== 'playing') newGame(); await turn(far(cur())); }],
  ['Hesitation', '', async () => {
    // she is torn between 3 equal hops
    const s = stateWith('dottie', CENTER, [], {}, [neighbor(CENTER, 3, SIZE), neighbor(CENTER, 4, SIZE), 27, 93]);
    loadState({ ...s, board: { ...s.board, start: CENTER } });
    await sleep(350);
    await turn(neighbor(CENTER, 5, SIZE));
  }],
  ['Pip double hop', '', async () => {
    const b = genBoard('pip', 11);
    const fs: Cell[] = [];
    let s = initialState(b);
    for (let i = 0; i < 2; i++) { const f = far(s); fs.push(f); s = placeFence(s, f).state; }
    loadState(replay(b, fs).state);
    note('Pip crouches: speed lines = double hop next turn!');
    await sleep(1400);
    await turn(far(cur()));
  }],
  ['Nugget jump', '', async () => {
    const r = ring(CENTER);
    loadState(stateWith('nugget', CENTER, r.slice(0, 5)));
    await sleep(1200);
    await turn(r[5]);
  }],
  ['Gerty munch', '', async () => {
    const b: BoardDef = { bales: [], corn: [38], start: CENTER, chicken: 'gerty' };
    loadState(initialState(b));
    await sleep(800);
    for (let i = 0; i < 3 && cur().status === 'playing'; i++) { await turn(far(cur())); await sleep(300); }
  }],
  ['Earl crows', '', async () => {
    newGame('earl');
    await sleep(500);
    await turn(far(cur()));
  }],
  ['Undo', 'wood', () => undo()],
  ['Escape', '', async () => {
    loadState(stateWith('clucky', 56, [], { chickenTurns: 3, trail: [58, 57] }), true);
    await sleep(400);
    await turn(far(cur()));
  }],
  ['Lasso undo', 'wood', async () => {
    if (cur().status !== 'escaped') {
      loadState(stateWith('nugget', 56, [], { chickenTurns: 3, trail: [58, 57], jumpUsed: true }), true);
      await sleep(300);
      await turn(far(cur()));
      await sleep(400);
    }
    await undo();
  }],
  ['Cooped (golden)', 'straw', async () => {
    const r = ring(CENTER);
    loadState(stateWith('henrietta', CENTER, r.slice(0, 5)));
    await sleep(700);
    await turn(r[5]);
  }],
  ['Farmer replay ×1.5', 'ghost', async () => {
    const b = genBoard(chicken, seed);
    const fences = greedyFarmer(b);
    setScene('play', 0);
    note(`Watch the farmer · ${fences.length} fences, numbered.`);
    await view.playReplay(b, fences, { speed: 1.5, numbered: true, egg: 'golden' });
    history = [replay(b, fences).state];
    const st = cur().status;
    if (st !== 'playing') setScene(st === 'cooped' ? 'cooped' : 'escaped');
  }],
  ['Bark', 'ghost', () => { const l = BARKS[chicken]; view.bark(l[(Math.random() * l.length) | 0]); }],
  ['Reshuffle', 'ghost', () => { seed++; newGame(chicken, true); }],
];

/** Greedy farmer for the sandbox replay: block her best next cell. */
function greedyFarmer(b: BoardDef): Cell[] {
  let s = initialState(b);
  const out: Cell[] = [];
  for (let i = 0; i < 16 && s.status === 'playing'; i++) {
    let best = -1, bv = -Infinity;
    const cands = new Set<Cell>();
    for (const n1 of ring(s.pos)) if (n1 >= 0) { cands.add(n1); for (const n2 of ring(n1)) if (n2 >= 0) cands.add(n2); }
    for (const c of cands) {
      if (!canPlace(s, c)) continue;
      const r = placeFence(s, c);
      const v = r.state.status === 'cooped' ? 1e6 : r.state.status === 'escaped' ? -1e6 : distToField(r.state) * 10 - hexDistance(c, s.pos, SIZE);
      if (v > bv) { bv = v; best = c; }
    }
    if (best < 0) break;
    out.push(best);
    s = placeFence(s, best).state;
  }
  return out;
}

/* ---------------- console wiring ---------------- */

function renderChips() {
  const hc = $('#henChips');
  hc.innerHTML = '';
  for (const id of WEEK) {
    const b = h(`<button class="chip hen ${id === chicken ? 'on' : ''}" title="${CHICKEN_NAMES[id].name}">${portraitSVG(id)}${CHICKEN_NAMES[id].name.replace('Big ', '')}</button>`);
    b.onclick = () => { audio.play('click'); newGame(id); };
    hc.appendChild(b);
  }
  const sc = $('#skyChips');
  sc.innerHTML = '';
  for (const k of Object.keys(SKIES) as SkyId[]) {
    const b = h(`<button class="chip ${k === sky ? 'on' : ''}"><span class="sw" style="background:linear-gradient(${SKIES[k].top},${SKIES[k].bottom})"></span>${k}</button>`);
    b.onclick = () => { audio.play('click'); sky = k; setScene('play', 0); renderChips(); };
    sc.appendChild(b);
  }
}

const mom = $('#moments');
for (const [label, cls, fn] of scenarios) {
  const b = h(`<button class="btn sm ${cls}">${label}</button>`);
  b.onclick = async () => {
    audio.play('click');
    if (view.busy && label !== 'Bark') view.skip();
    await fn();
  };
  mom.appendChild(b);
}

$('#howBtn').onclick = openHow;
$('#howClose').onclick = closeHow;
$('#howGo').onclick = closeHow;
$('#howto').addEventListener('click', (e) => { if (e.target === $('#howto')) closeHow(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeHow(); });

$<HTMLInputElement>('#night').onchange = (e) => { night = (e.target as HTMLInputElement).checked; setScene('play', 0); };
$<HTMLInputElement>('#tension').oninput = (e) => {
  const d = Number((e.target as HTMLInputElement).value);
  $('#tensionLbl').textContent = d >= 4 ? 'calm' : d === 3 ? 'brisk' : d === 2 ? 'panic' : 'leaning';
  view.setTension(d);
  setScene('play', d <= 2 ? 2 : d === 3 ? 1 : 0);
};

const optDefs: [string, string, (on: boolean) => void][] = [
  ['Reduced motion', 'rm', (on) => { reduced = on; view.setOptions({ reducedMotion: on }); scene.setReducedMotion(on); thumbsViews.forEach((v) => v.setOptions({ reducedMotion: on })); builder.setOptions({ reducedMotion: on }); }],
  ['Coordinates', 'co', (on) => view.setOptions({ coords: on })],
  ['High contrast', 'hc', (on) => view.setOptions({ highContrast: on })],
  ['Touch (tap twice)', 'to', (on) => view.setOptions({ touch: on })],
  ['Edit mode', 'ed', (on) => { editMode = on; view.setOptions({ editMode: on }); if (on) view.loadBoardDef(mainDef()); else newGame(chicken, true, mainDef()); }],
  ['Compact', 'cp', (on) => view.setOptions({ compact: on })],
];
for (const [label, id, fn] of optDefs) {
  const l = h(`<label class="tog"><input type="checkbox" id="o-${id}"> ${label}</label>`);
  (l.querySelector('input') as HTMLInputElement).onchange = (e) => fn((e.target as HTMLInputElement).checked);
  $('#opts').appendChild(l);
}

$('#soundBtn').onclick = () => {
  soundOn = !soundOn;
  audio.unlock();
  audio.setSfx(soundOn ? Number($<HTMLInputElement>('#sfxVol').value) / 100 : 0);
  audio.setAmbience(soundOn ? Number($<HTMLInputElement>('#ambVol').value) / 100 : 0);
  $('#soundBtn').textContent = soundOn ? '🔊 Sound on' : '🔈 Turn sound on';
  if (soundOn) audio.play('click');
  setScene('play', 0);
};
$<HTMLInputElement>('#sfxVol').oninput = (e) => soundOn && audio.setSfx(Number((e.target as HTMLInputElement).value) / 100);
$<HTMLInputElement>('#ambVol').oninput = (e) => soundOn && audio.setAmbience(Number((e.target as HTMLInputElement).value) / 100);

// keyboard: odd-r aware cursor
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT' || !$('#howto').hidden) return;
  const k = e.key;
  if (k === 'z' || k === 'Z') { void undo(); return; }
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(k)) return;
  e.preventDefault();
  if (cursor === null) cursor = cur().pos;
  const r = Math.floor(cursor / SIZE);
  let n = -1;
  if (k === 'ArrowLeft') n = neighbor(cursor, 3, SIZE);
  if (k === 'ArrowRight') n = neighbor(cursor, 0, SIZE);
  if (k === 'ArrowUp') n = neighbor(cursor, r & 1 ? 2 : 1, SIZE);
  if (k === 'ArrowDown') n = neighbor(cursor, r & 1 ? 4 : 5, SIZE);
  if (k === 'Enter' || k === ' ') { play(cursor); return; }
  if (n >= 0) cursor = n;
  view.setCursor(cursor);
});

/* ---------------- cast cards with live tells ---------------- */

function castCard(id: ChickenId) {
  const n = CHICKEN_NAMES[id];
  const card = h(`<article class="hencard ${id === 'earl' ? 'boss' : ''}">
<div class="por">${portraitSVG(id)}</div>
<div class="live"><svg viewBox="-58 -66 116 84"><g class="tile"></g><g class="stage"></g></svg></div>
<div class="meta"><span class="day" style="color:${CHICKEN_ACCENT[id]}">${n.day}</span><h3>${n.name}, ${n.title}</h3><p>${TELLS[id]}</p></div></article>`);
  const svg = card.querySelector('.live svg') as SVGSVGElement;
  const tile = svg.querySelector('.tile')!;
  const R = 26, SQ = 0.78;
  const pts = (y: number) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 90); return `${(R * 1.5 * Math.cos(a)).toFixed(1)},${(y + R * 1.5 * Math.sin(a) * SQ).toFixed(1)}`; }).join(' ');
  tile.innerHTML = `<polygon points="${pts(10)}" fill="${P.soil2}" stroke="${P.ink}" stroke-width="2"/><polygon points="${pts(0)}" fill="${id === 'earl' ? '#6E9E5A' : P.meadow}" stroke="${P.ink}" stroke-width="2"/>
${id === 'gerty' ? `<g transform="translate(30 0) scale(.9)">${cornSVG()}</g>` : ''}${id === 'nugget' ? `<g transform="translate(36 -2) scale(.9)">${fenceSVG()}</g>` : ''}${id === 'clucky' ? `<g transform="translate(-40 -2) scale(.85)">${fenceSVG()}</g>` : ''}`;
  const rig = new ChickenRig(id);
  rig.setPos(id === 'gerty' || id === 'nugget' ? -8 : id === 'clucky' ? 8 : 0, 8);
  rig.scale = 1.3;
  svg.querySelector('.stage')!.appendChild(rig.root);
  if (id === 'gerty') { rig.hungry = true; rig.headRot = 16; }
  if (id === 'nugget') rig.practiceFlaps = true;
  if (id === 'pip') rig.speedReady = true;
  const A = new Animator();
  ticker.add((_n, dt) => { rig.reduced = reduced; A.reduced = reduced; rig.tick(dt); });
  const loop = async () => {
    for (;;) {
      await A.wait(1800 + Math.random() * 800);
      if (reduced) { await sleep(1000); continue; }
      if (id === 'clucky') {
        rig.headFlip = true; rig.tension = 2;
        await A.tween(140, (k) => (rig.headRot = -8 * k), ease.outBack);
        await A.wait(700);
        rig.headFlip = false; rig.tension = 0;
        await A.tween(140, (k) => (rig.headRot = -8 * (1 - k)), ease.outQuad);
      } else if (id === 'dottie') {
        await A.tween(260, (k) => (rig.cloudX = -8 * k), ease.outQuad);
        await hopInPlace(A, rig, 12);
        await A.tween(600, (k) => (rig.cloudX = -8 * (1 - k)), ease.inOutSine);
      } else if (id === 'pip') {
        await hopInPlace(A, rig, 10); await A.wait(40); await hopInPlace(A, rig, 10);
      } else if (id === 'henrietta') {
        rig.flip = -1; rig.sx = 0.9;
        await A.tween(160, (k) => { rig.headRot = -14 * k; rig.sx = 0.9 + 0.1 * k; rig.tailFluff = 1 + 0.12 * k; }, ease.outBack);
        await A.wait(700);
        rig.flip = 1; rig.sx = 0.9;
        await A.tween(160, (k) => { rig.headRot = -14 * (1 - k); rig.sx = 0.9 + 0.1 * k; rig.tailFluff = 1.12 - 0.12 * k; }, ease.outQuad);
      } else if (id === 'gerty') {
        for (let i = 0; i < 3; i++) { await A.tween(60, (k) => (rig.headRot = 16 + 30 * k), ease.inQuad); await A.tween(80, (k) => (rig.headRot = 46 - 30 * k), ease.outQuad); }
      } else if (id === 'nugget') {
        await A.wait(400);
      } else if (id === 'earl') {
        await A.tween(140, (k) => { rig.headRot = -26 * k; rig.beak = 26 * k; rig.tailFluff = 1 + 0.15 * k; }, ease.outBack);
        flashCard(card);
        await A.tween(420, (k) => (rig.headRot = -26 + Math.sin(k * Math.PI * 8) * 3), ease.linear);
        await A.tween(140, (k) => { rig.headRot = -26 * (1 - k); rig.beak = 26 * (1 - k); rig.tailFluff = 1.15 - 0.15 * k; }, ease.outQuad);
        await A.wait(1200);
      }
    }
  };
  void loop();
  return card;
}
async function hopInPlace(A: Animator, rig: ChickenRig, apex: number) {
  rig.bobWeight = 0;
  await A.tween(70, (k) => { rig.sx = 1 + 0.1 * k; rig.sy = 1 - 0.12 * k; }, ease.outQuad);
  rig.legs = 'tuck';
  await A.tween(240, (k) => { rig.lift = apex * 4 * k * (1 - k); rig.sx = 1.1 - 0.1 * Math.min(1, k * 3); rig.sy = 0.88 + 0.12 * Math.min(1, k * 3); rig.wingNear = 24 * Math.sin(k * Math.PI); }, ease.linear);
  rig.lift = 0; rig.legs = 'stand'; rig.wingNear = 0;
  await A.tween(90, (k) => { rig.sx = 1 + 0.15 * k; rig.sy = 1 - 0.15 * k; }, ease.outQuad);
  await A.tween(80, (k) => { rig.sx = 1.15 - 0.15 * k; rig.sy = 0.85 + 0.15 * k; }, ease.outBack);
  rig.bobWeight = 1;
}
function flashCard(card: HTMLElement) {
  const el = card.querySelector('.live') as HTMLElement;
  el.animate([{ background: 'rgba(244,246,255,0)' }, { background: 'rgba(244,246,255,.75)' }, { background: 'rgba(244,246,255,.1)' }, { background: 'rgba(244,246,255,.5)' }, { background: 'rgba(244,246,255,0)' }], { duration: 520 });
}
for (const id of WEEK) $('#castGrid').appendChild(castCard(id));

/* ---------------- skies ---------------- */

const skyCards: [string, Parameters<SceneView['set']>[0]][] = [
  ...(Object.keys(SKIES) as SkyId[]).map((k) => [`${CHICKEN_NAMES[WEEK[Object.keys(SKIES).indexOf(k)]].day} · ${k}`, { sky: k, night: false, mood: 'play' }] as [string, Parameters<SceneView['set']>[0]]),
  ['Night mode', { sky: 'afternoon', night: true, mood: 'play' }],
  ['Cooped', { sky: 'afternoon', night: false, mood: 'cooped' }],
  ['Flew the coop', { sky: 'afternoon', night: false, mood: 'escaped' }],
];
const skyScenes: SceneView[] = [];
for (const [label, o] of skyCards) {
  const c = h(`<div class="skycard"><span class="cap">${label}</span></div>`);
  $('#skies').appendChild(c);
  const s = createScene();
  s.mount(c);
  s.set(o);
  skyScenes.push(s);
  if (o.sky === 'storm') setInterval(() => !reduced && s.flash(), 4200);
}

/* ---------------- kit ---------------- */

$('#props').innerHTML = [['Fence', fenceSVG()], ['Hay bale', baleSVG()], ['Corn', cornSVG()], ['Nest', nestSVG()]]
  .map(([n, s]) => `<figure><svg viewBox="-24 -26 48 42" width="84">${s}</svg><figcaption>${n}</figcaption></figure>`).join('');
$('#eggs').innerHTML = ([['golden', 'under par', true], ['brown', 'par', false], ['white', 'over par', false], ['cracked', 'she escaped', false]] as [EggKind, string, boolean][])
  .map(([k, s, sp]) => `<figure><div style="width:64px">${eggSVG(k, { sparkle: sp })}</div><figcaption>${k}<br><span style="font-weight:600">${s}</span></figcaption></figure>`).join('');
$('#portraits').innerHTML = [['Met', portraitSVG('gerty')], ['Unmet', portraitSVG('nugget', { silhouette: true })], ['Under par', portraitSVG('pip', { golden: true })], ['Boss', portraitSVG('earl')]]
  .map(([n, s]) => `<figure><div style="width:92px">${s}</div><figcaption>${n}</figcaption></figure>`).join('');
$('#rosettes').innerHTML = WEEK.map((id) => `<figure><div style="width:58px">${rosetteSVG(CHICKEN_ACCENT[id], CHICKEN_NAMES[id].day)}</div></figure>`).join('') +
  `<figure><div style="width:58px">${rosetteSVG(P.ribbon, '1st')}</div></figure>`;
$('#poses').innerHTML = (['idle', 'hop', 'flap', 'eat', 'look', 'nest'] as const)
  .map((p) => `<figure><svg viewBox="-30 -34 60 56" width="70">${chickenSVG(p === 'flap' ? 'nugget' : 'clucky', p)}</svg><figcaption>${p}</figcaption></figure>`).join('');
$('#mallet').style.cursor = MALLET_CURSOR;
$('#mallet').innerHTML = `<span style="display:flex;align-items:center;gap:10px">${malletSVG(40)} hover me</span>`;
$('#logoBig').innerHTML = logoSVG();

const SFX: SfxId[] = ['thock', 'cluck', 'hesitate', 'hop', 'flutter', 'eggPop', 'win', 'winGolden', 'escape', 'crow', 'undo', 'lasso', 'munch', 'click', 'flip', 'ribbon', 'thunder'];
for (const id of SFX) {
  const b = h(`<button class="btn sm ${id === 'win' || id === 'winGolden' ? 'straw' : id === 'thock' ? '' : 'ghost'}">${id}</button>`);
  b.onclick = () => { if (!soundOn) $('#soundBtn').click(); audio.play(id); };
  $('#sounds').appendChild(b);
}
for (const k of ['meadow', 'storm', 'night', 'off'] as const) {
  const b = h(`<button class="btn sm wood">ambience: ${k}</button>`);
  b.onclick = () => { if (!soundOn) $('#soundBtn').click(); audio.ambience(k, 0); };
  $('#ambs').appendChild(b);
}
const pb = h(`<button class="btn sm">ambience: meadow + panic</button>`);
pb.onclick = () => { if (!soundOn) $('#soundBtn').click(); audio.ambience('meadow', 2); };
$('#ambs').appendChild(pb);

/* ---------------- compact + builder ---------------- */

const thumbsViews: BoardView[] = [];
const thumbDefs: [ChickenId, number[]][] = [['clucky', []], ['gerty', [23, 37]], ['earl', [16, 104]]];
for (const [id, fs] of thumbDefs) {
  const t = h(`<div class="thumb"><div></div></div>`);
  t.style.background = `linear-gradient(${SKIES[skyForChicken(id)].top}, ${SKIES[skyForChicken(id)].bottom})`;
  $('#thumbs').appendChild(t);
  const v = createBoardView();
  v.setOptions({ interactive: false, compact: true });
  v.mount(t.firstElementChild as HTMLElement);
  const b = genBoard(id, 5);
  v.load(replay(b, fs.filter((f) => !b.bales.includes(f))).state);
  thumbsViews.push(v);
}
const builder = createBoardView();
builder.setOptions({ interactive: true, editMode: true });
builder.mount($('#builder'));
let bdef: BoardDef = { bales: [24, 30, 86, 92], corn: [], start: CENTER, chicken: 'gerty' };
builder.loadBoardDef(bdef);
builder.onCellClick((c) => editCell(c, bdef, (d) => { bdef = d; builder.loadBoardDef(d); }));

/* ---------------- go ---------------- */

newGame('dottie');
void (async () => {
  await sleep(150);
  await view.playIntro({ hideChicken: true });
  await sleep(200);
  await view.playEntrance();
})();
(window as any).__fp = { view, scene, audio, turn, undo, cur: () => cur() };
