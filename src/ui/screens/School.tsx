/** Coop school (design §6.1): three tiny 7×7 lessons; the third ends with a scripted Call it. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { schoolPuzzles, neighbor, type Cell } from '../../engine';
import { GameSession, current } from '../../app/session';
import { kbdCursor, onBoardClick, setBoardMode, setCursor, view } from '../../app/stage';
import { update } from '../../app/save';
import { dialog, openDialog, uiSound } from '../../app/store';
import { setScreenKeys } from '../../app/keys';
import { go } from '../../app/router';
import { FieldNotes, Hen } from '../bits';
import { IconArrow, IconRestart } from '../icons';
import { useSlot } from '../hooks';

const LESSONS = [
  { title: 'Drop a fence. She hops.', text: 'Click any patch of grass. Thock! After every fence she hops one cell toward the flowers. Can you plug her way out?' },
  { title: 'Fence her in before she reaches the flowers.', text: 'Three gaps in the hedge. She races for the nearest one. Plug them all before she slips out.' },
  { title: "When she's torn, she hesitates.", text: 'Two gaps, same distance. Watch the ? puffs: her secret rule picks the way. Trap her, then call her rule.' },
];

export function School() {
  const slot = useSlot();
  const puzzles = useRef(schoolPuzzles()).current;
  const [i, setI] = useState(0);
  const [s, setS] = useState<GameSession | null>(null);
  const [won, setWon] = useState(false);
  const [called, setCalled] = useState(false);

  const start = (n: number) => {
    const sess = new GameSession(puzzles[n], `school:${n + 1}`);
    sess.onEnd = (x) => {
      if (x.state.value.status !== 'cooped') return;
      setWon(true);
      if (n === 2) setTimeout(() => openDialog({ kind: 'call' }), 500);
    };
    current.value = sess;
    setS(sess);
    setWon(false);
    setCalled(false);
    setBoardMode({ interactive: true });
    sess.showOnBoard();
    void sess.playEntrance();
  };

  useLayoutEffect(() => { start(0); return () => { onBoardClick(null); setCursor(null); }; }, []);
  useEffect(() => { if (s) onBoardClick((c) => void s.place(c)); }, [s]);
  useEffect(() => { if (won && i === 2 && s?.call.value && !dialog.value) setCalled(true); }, [won, i, s?.call.value, dialog.value]);

  useEffect(() => {
    if (!s) return;
    setScreenKeys((e) => {
      const k = e.key;
      if (k === 'z' || k === 'Z') { void s.undo(); return true; }
      if (k === 'Enter' || k === ' ') { if (view.busy) view.skip(); const c = kbdCursor.value; if (c !== null) void s.place(c); return true; }
      if (!k.startsWith('Arrow')) return false;
      const size = 7;
      let c: Cell = kbdCursor.value ?? s.state.value.pos;
      const row = Math.floor(c / size);
      const dir = k === 'ArrowLeft' ? 3 : k === 'ArrowRight' ? 0 : k === 'ArrowUp' ? (row & 1 ? 2 : 1) : (row & 1 ? 4 : 5);
      if (kbdCursor.value !== null) { const n = neighbor(c, dir as 0, size); if (n >= 0) c = n; }
      setCursor(c);
      return true;
    });
    return () => setScreenKeys(null);
  }, [s]);

  const finish = () => {
    uiSound('click');
    update((x) => { x.schoolDone = true; });
    current.value = null;
    go('#/');
  };
  const next = () => { uiSound('click'); const n = i + 1; setI(n); start(n); };

  const L = LESSONS[i];
  const phase = s?.phase.value;
  return (
    <section class="screen side-screen school-screen">
      <div class="panel side-card school-card rise" style="--i:1">
        <div class="school-top">
          <span class="kicker">Coop school</span>
          <button class="link-btn" onClick={finish}>Skip school <IconArrow size={16} /></button>
        </div>
        <ol class="lesson-dots" aria-label="Lessons">
          {LESSONS.map((_, j) => <li key={j} class={j < i || (j === i && won) ? 'done' : j === i ? 'on' : ''} aria-current={j === i ? 'step' : undefined}>{j + 1}</li>)}
        </ol>
        <h1 class="lesson-title" key={i}>{L.title}</h1>
        <p class="lesson-text">{L.text}</p>
        {s && <FieldNotes notes={s.notes.value} class="school-notes" empty="Your notes will appear here." />}
        <div class="school-status" aria-live="polite">
          {phase === 'escaped' && (
            <div class="ss-row oops">
              <Hen id={s!.chicken} pose="flap" class="ss-hen" />
              <span>She got out! No harm done.</span>
              <button class="btn wood sm" onClick={() => { uiSound('click'); void s!.undo(); }}>Lasso her back</button>
            </div>
          )}
          {won && (i < 2 || called) && (
            <div class="ss-row yay">
              <Hen id={s!.chicken} pose="nest" class="ss-hen" />
              <span>{i === 0 ? 'Cooped! Every fence, one hop.' : i === 1 ? 'Snug as a bug. Nice fencing!' : 'You read her mind. You’re ready.'}</span>
              {i < 2 ? <button class="btn" onClick={next}>Next lesson <IconArrow size={20} /></button> : <button class="btn lg" onClick={finish}>Meet today's runaway <IconArrow size={22} /></button>}
            </div>
          )}
          {won && i === 2 && !called && (
            <div class="ss-row"><span>Now call her rule.</span><button class="btn straw" onClick={() => openDialog({ kind: 'call' })}>Call it</button></div>
          )}
          {!won && phase === 'playing' && s && s.hist.value.length > 1 && (
            <button class="btn ghost sm" onClick={() => { uiSound('click'); start(i); }}><IconRestart size={18} /> Start this lesson over</button>
          )}
        </div>
      </div>
      <div class="slot-col"><div class="board-slot school-slot" ref={slot.ref} /></div>
    </section>
  );
}
