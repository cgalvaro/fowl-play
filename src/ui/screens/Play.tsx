/** In play (design §6.3): HUD plank, Field Notes, Call it, undo lever, the board, results. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CHICKEN_ACCENT, CHICKEN_NAMES, QUICK_INSTRUCTIONS } from '../../art';
import { RULES, neighbor, type Cell } from '../../engine';
import { current, openSession, sessionIdFor, type GameSession } from '../../app/session';
import { chickenHidden, entrance, kbdCursor, onBoardClick, setBoardMode, setCursor, setLook, shownKey, view } from '../../app/stage';
import { hasWon, save } from '../../app/save';
import { openDialog, reduced, uiSound } from '../../app/store';
import { setScreenKeys } from '../../app/keys';
import { go, type Route } from '../../app/router';
import { FieldNotes, Flip, Raking } from '../bits';
import { IconBack, IconFeather, IconHelp, IconRestart } from '../icons';
import { ResultCard } from './Result';
import { useSlot } from '../hooks';

/* ---------------- HUD plank ---------------- */

function Hud({ s, enter }: { s: GameSession; enter: boolean }) {
  const fences = s.fences.value;
  const par = s.puzzle.par;
  const hot = fences >= par;
  const left = s.undosLeft.value;
  return (
    <div class={`hud ${enter ? 'enter' : ''}`} role="group" aria-label="Score">
      <i class="rope l" aria-hidden="true" /><i class="rope r" aria-hidden="true" />
      <div class="hud-plank">
        <i class="nailhead a" /><i class="nailhead b" />
        <div class="ctr"><Flip value={fences} pad={2} sound label={`${fences} fences`} /><span>Fences</span></div>
        <div class={`ctr par ${hot ? 'hot' : ''}`} key={hot ? 'hot' : 'cool'}><Flip value={par} pad={2} label={`par ${par}`} /><span>Par</span></div>
        <div class={`ctr ${left === 0 ? 'out' : ''}`}><Flip value={left} label={Number.isFinite(left) ? `${left} undos left` : 'unlimited undos'} /><span>Undos</span></div>
      </div>
    </div>
  );
}

/* ---------------- undo lever (design §8b.4) ---------------- */

function UndoLever({ s }: { s: GameSession }) {
  const [pull, setPull] = useState(0);
  const left = s.undosLeft.value;
  const can = s.hist.value.length > 1 && left > 0 && s.phase.value !== 'over';
  return (
    <button class={`lever ${pull ? 'pull' : ''}`} key={pull} disabled={!can} onClick={() => { uiSound('click'); setPull((x) => x + 1); void s.undo(); }}
      aria-label={`Undo${Number.isFinite(left) ? `, ${left} left` : ''}`}>
      <span class="lever-base" aria-hidden="true"><span class="lever-arm"><i /></span></span>
      <span class="lever-t"><b>Undo</b> <kbd>Z</kbd><small>{Number.isFinite(left) ? `${left} left${s.kind === 'daily' ? ' today' : ''}` : 'as many as you like'}</small></span>
    </button>
  );
}

/* ---------------- the board column bits ---------------- */

function NameTag({ s, unfurl }: { s: GameSession; unfurl: boolean }) {
  const n = CHICKEN_NAMES[s.chicken];
  return (
    <div class={`nametag ${unfurl ? 'unfurl' : ''}`} aria-hidden="true">
      <i class="dot" style={`background:${CHICKEN_ACCENT[s.chicken]}`} />{n.name.toUpperCase()} <small>· {n.title}</small>
    </div>
  );
}

function QuickLine() {
  const small = hasWon(save.value);
  return (
    <div class={`quick ${small ? 'small' : ''}`}>
      {!small && <span class="qi">{QUICK_INSTRUCTIONS}</span>}
      <button class={`btn straw ${small ? 'round-q' : 'sm'}`} onClick={() => openDialog({ kind: 'howto' })} aria-label="How to play" title="How to play">
        <IconHelp size={20} />{!small && ' How to play'}
      </button>
    </div>
  );
}

function EscapeCard({ s }: { s: GameSession }) {
  const left = s.undosLeft.value;
  const name = RULES[s.chicken].name;
  return (
    <div class="escape-card" role="alert">
      <b>{name} flew the coop!</b>
      <span>{Number.isFinite(left) ? `You have ${left} ${left === 1 ? 'undo' : 'undos'} left. Swing the lasso?` : 'Swing the lasso and try another fence.'}</span>
      <div class="ec-row">
        <button class="btn wood" onClick={() => { uiSound('click'); void s.undo(); }}><svg class="lasso-ico" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="13" cy="8.5" rx="8" ry="5" fill="none" stroke="#FFF3DF" stroke-width="2.4" /><path d="M8 12.5 C6 16 7 19.5 3 21.5" fill="none" stroke="#FFF3DF" stroke-width="2.4" stroke-linecap="round" /></svg> Lasso {s.chicken === 'earl' ? 'him' : 'her'} back</button>
        <button class="btn ghost" onClick={() => { uiSound('click'); void s.letHerGo(); }}>Let {s.chicken === 'earl' ? 'him' : 'her'} go</button>
      </div>
    </div>
  );
}

function ReplayBanner({ s }: { s: GameSession }) {
  const which = s.replaying.value;
  if (!which) return null;
  const done = s.replayDone.value;
  const text = which === 'farmer'
    ? (done ? `That's how the farmer did it: ${s.puzzle.best} fences.` : `Watching the farmer · ${s.puzzle.best} fences · ×1.5`)
    : (done ? 'That was your run.' : 'Your replay');
  return (
    <div class="replay-banner" role="status">
      <span class="rec" aria-hidden="true" />
      <span>{text}</span>
      <button class="btn sm ghost" onClick={() => { uiSound('click'); s.stopReplay(); }}>{done ? 'Back to my board' : 'Stop'}</button>
    </div>
  );
}

/* ---------------- screen ---------------- */

export function Play({ r }: { r: Route }) {
  const sid = sessionIdFor(r);
  const cur = current.value;
  const s = cur && cur.id === sid ? cur : null;
  const slot = useSlot();
  const [err, setErr] = useState<string | null>(null);
  const [enter, setEnter] = useState(false);
  const lastAct = useRef(Date.now());

  useEffect(() => {
    if (s) return;
    setErr(null);
    openSession(r).catch((e) => setErr(String(e?.message ?? e)));
  }, [sid]);

  // put the run on the board, wire input, play the entrance
  useLayoutEffect(() => {
    if (!s) return;
    setBoardMode({ interactive: true });
    onBoardClick((c) => { lastAct.current = Date.now(); void s.place(c); });
    if (s.replaying.value) s.stopReplay();
    if (shownKey !== s.id || s.needsEntrance) s.showOnBoard();
    else {
      const st = s.state.value.status;
      setLook({ chicken: s.chicken, mood: st === 'cooped' ? 'cooped' : st === 'escaped' ? 'escaped' : 'play' });
    }
    if (s.needsEntrance || chickenHidden) {
      setEnter(true);
      void (s.needsEntrance ? s.playEntrance() : entrance());
    }
    return () => { onBoardClick(null); setCursor(null); };
  }, [s]);

  // keyboard play (design §8)
  useEffect(() => {
    if (!s) return;
    setScreenKeys((e) => {
      const k = e.key;
      lastAct.current = Date.now();
      if (k === 'z' || k === 'Z') { void s.undo(); return true; }
      if ((k === 'r' || k === 'R') && s.kind !== 'daily') { void s.restart(); return true; }
      if ((k === 'c' || k === 'C') && s.phase.value !== 'over') { openDialog({ kind: 'call' }); return true; }
      if (k === 'Enter' || k === ' ') {
        if (view.busy) { view.skip(); }
        const c = kbdCursor.value;
        if (c !== null && s.phase.value === 'playing') void s.place(c);
        return true;
      }
      if (!k.startsWith('Arrow') || s.phase.value !== 'playing') return false;
      const size = s.puzzle.board.size ?? 11;
      let c: Cell = kbdCursor.value ?? s.state.value.pos;
      const row = Math.floor(c / size);
      const dir = k === 'ArrowLeft' ? 3 : k === 'ArrowRight' ? 0 : k === 'ArrowUp' ? (row & 1 ? 2 : 1) : (row & 1 ? 4 : 5);
      if (kbdCursor.value !== null) { const n = neighbor(c, dir as 0, size); if (n >= 0) c = n; }
      setCursor(c);
      return true;
    });
    return () => setScreenKeys(null);
  }, [s]);

  // idle barks (design §2): every ~9 s of inaction
  useEffect(() => {
    if (!s) return;
    const bump = () => { lastAct.current = Date.now(); };
    window.addEventListener('pointerdown', bump, { passive: true });
    const iv = setInterval(() => {
      if (s.phase.value !== 'playing' || s.busy.value || view.busy || s.replaying.value) return;
      if (Date.now() - lastAct.current < 9000) return;
      lastAct.current = Date.now();
      const b = RULES[s.chicken].barks;
      view.bark(b[Math.floor(Math.random() * b.length)]);
    }, 1000);
    return () => { clearInterval(iv); window.removeEventListener('pointerdown', bump); };
  }, [s]);

  // a click anywhere skips the end sequence (spec §6)
  useEffect(() => {
    const skip = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('button, a, input, label')) view.skip(); };
    window.addEventListener('pointerdown', skip);
    return () => window.removeEventListener('pointerdown', skip);
  }, []);

  if (!s) {
    return (
      <section class="screen play">
        <div class="slot-col">
          <div class="board-slot" ref={slot.ref}>
            {err ? (
              <div class="raking oops">
                <span class="raking-t">{err === 'bad-duel' ? 'That trap link looks broken. Ask for a fresh one!' : 'The meadow got tangled. Try again?'}</span>
                <button class="btn" onClick={() => go('#/')}><IconBack size={20} /> Back to today</button>
              </div>
            ) : <Raking text={r.name === 'duel' ? 'Inspecting the trap…' : undefined} />}
          </div>
        </div>
      </section>
    );
  }

  const phase = s.phase.value;
  const over = phase === 'over' && s.cardVisible.value;
  const called = s.call.value !== null;
  return (
    <section class={`screen play ${over ? 'done' : ''} ${s.kind === 'school' ? 'school' : ''}`}>
      {!over && <Hud s={s} enter={enter} />}
      {!over && (
        <FieldNotes notes={s.notes.value} class="rise" empty={`Nothing yet. Drop a fence and watch ${s.chicken === 'earl' ? 'him' : 'her'}.`}>
          <p class="hint" aria-live="off"><span class="hint-i" aria-hidden="true">!</span>{s.hint.value}</p>
          <div class="notes-actions">
            <button class={`btn straw sm call-btn ${called ? 'called' : ''}`} disabled={phase === 'over'} onClick={() => openDialog({ kind: 'call' })}>
              <IconFeather size={18} /> {called ? 'Call sealed' : 'Call it'} <kbd>C</kbd>
            </button>
          </div>
        </FieldNotes>
      )}
      {!over && (
        <div class="levers rise" style="--i:3">
          {phase === 'escaped' ? <EscapeCard s={s} /> : <UndoLever s={s} />}
          {s.kind !== 'daily' && phase !== 'escaped' && (
            <button class="btn ghost restart" onClick={() => { uiSound('click'); void s.restart(); }} title="Start over (R)"><IconRestart size={20} /> Start over <kbd>R</kbd></button>
          )}
        </div>
      )}
      {over && <ResultCard s={s} />}
      <div class="slot-col">
        <NameTag s={s} unfurl={enter && !reduced.value} />
        <div class="board-slot" ref={slot.ref}><ReplayBanner s={s} /></div>
        <QuickLine />
      </div>
    </section>
  );
}
