/** Practice (spec §2.5): pick a runaway and a difficulty. Never touches the streak. */
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { CHICKEN_ACCENT, CHICKEN_NAMES } from '../../art';
import { CENTER, WEEK, newGame, type ChickenId, type Difficulty } from '../../engine';
import { todayPuzzle, loadToday } from '../../app/session';
import { entrance, setBoardMode, setLook, show } from '../../app/stage';
import { go, randomPracticeN } from '../../app/router';
import { uiSound } from '../../app/store';
import { save } from '../../app/save';
import { setScreenKeys } from '../../app/keys';
import { Portrait, Segmented } from '../bits';
import { IconArrow, IconDice } from '../icons';
import { useSlot } from '../hooks';

const DIFF: Record<Difficulty, string> = {
  easy: 'Lots of hay bales. A gentle warm-up.',
  normal: 'Like the daily. A fair fight.',
  hard: 'Barely any bales. Bring your A-game.',
};

let lastPick: ChickenId | null = null;
let lastDiff: Difficulty = 'easy';

export function Practice() {
  const slot = useSlot();
  const [pick, setPick] = useState<ChickenId>(lastPick ?? todayPuzzle.value?.board.chicken ?? 'clucky');
  const [diff, setDiff] = useState<Difficulty>(lastDiff);

  useEffect(() => { void loadToday().catch(() => {}); }, []);
  useLayoutEffect(() => { setBoardMode({ interactive: false }); }, []);
  useLayoutEffect(() => {
    lastPick = pick;
    const base = todayPuzzle.value?.board ?? { bales: [], corn: [], start: CENTER, chicken: pick };
    show(newGame({ ...base, chicken: pick, corn: pick === 'gerty' ? base.corn : [] }), `pick:${pick}`);
    setLook({ chicken: pick, mood: 'play', panic: 0 });
    void entrance();
  }, [pick, todayPuzzle.value?.key]);
  useEffect(() => { lastDiff = diff; }, [diff]);

  const start = () => { uiSound('click'); go(`#/play/practice/${randomPracticeN()}?d=${diff}&c=${pick}`); };
  useEffect(() => {
    setScreenKeys((e) => { if (e.key === 'Enter') { start(); return true; } return false; });
    return () => setScreenKeys(null);
  });

  const n = CHICKEN_NAMES[pick];
  const met = save.value.henhouse;
  return (
    <section class="screen side-screen practice-screen">
      <div class="panel side-card rise" style="--i:1">
        <h1 class="side-title">Practice</h1>
        <p class="side-lead">Any runaway, any day. Practice runs never touch your streak, and undos are on the house.</p>
        <div class="cast-grid" role="radiogroup" aria-label="Runaway">
          {WEEK.map((id, i) => (
            <button key={id} role="radio" aria-checked={pick === id} class={`cast-chip ${pick === id ? 'on' : ''}`} style={`--i:${i};--acc:${CHICKEN_ACCENT[id]}`}
              onClick={() => { uiSound('click'); setPick(id); }} aria-label={`${CHICKEN_NAMES[id].name}, ${CHICKEN_NAMES[id].title}`}>
              <Portrait id={id} golden={!!met[id]?.underPar} />
              <span>{CHICKEN_NAMES[id].name.replace('Big ', '')}</span>
              <small>{CHICKEN_NAMES[id].day}</small>
            </button>
          ))}
        </div>
        <div class="pick-line"><b style={`color:${CHICKEN_ACCENT[pick]}`}>{n.name}</b>, {n.title}</div>
        <Segmented name="diff" label="Difficulty" value={diff} options={[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]} onChange={setDiff} />
        <p class="diff-note">{DIFF[diff]}</p>
        <button class="btn lg" onClick={start}>Let {pick === 'earl' ? 'him' : 'her'} loose <IconArrow size={22} /></button>
        <button class="btn ghost sm surprise" onClick={() => { uiSound('click'); setPick(WEEK[Math.floor(Math.random() * 7)]); }}><IconDice size={18} /> Surprise me</button>
      </div>
      <div class="slot-col"><div class="board-slot" ref={slot.ref} /></div>
    </section>
  );
}
