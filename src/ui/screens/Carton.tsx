/** Egg carton (design §6.7, §8b.6): one carton per week since launch; lids open in sequence. */
import { useLayoutEffect } from 'preact/hooks';
import { CHICKEN_NAMES } from '../../art';
import { EPOCH, WEEK, addDays, weekdayIndex, type EggKind } from '../../engine';
import { EGG_RANK, save, today } from '../../app/save';
import { setBoardMode } from '../../app/stage';
import { ensureBoardShown } from '../../app/session';
import { go } from '../../app/router';
import { uiSound } from '../../app/store';
import { Egg } from '../bits';
import { useSlot } from '../hooks';

const monday = (d: string) => addDays(d, -weekdayIndex(d));
const pretty = (d: string, o: Intl.DateTimeFormatOptions) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString('en-US', o);
};

interface Cup { date: string; state: 'pre' | 'future' | 'today' | 'past'; egg: EggKind | null; practice: boolean }

function cupsFor(week: string): Cup[] {
  const t = today();
  const runs = Object.values(save.value.runs);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(week, i);
    const state: Cup['state'] = date < EPOCH ? 'pre' : date > t ? 'future' : date === t ? 'today' : 'past';
    const daily = save.value.runs[`daily:${date}`];
    let egg: EggKind | null = daily?.egg ?? null;
    let practice = false;
    if (!daily) {
      for (const r of runs) {
        if (r.kind === 'archive' && r.date === date && r.egg && (egg === null || EGG_RANK[r.egg] > EGG_RANK[egg])) { egg = r.egg; practice = true; }
      }
    }
    return { date, state, egg, practice };
  });
}

export function Carton() {
  const slot = useSlot();
  useLayoutEffect(() => { setBoardMode({ interactive: false }); void ensureBoardShown(); }, []);
  const weeks: string[] = [];
  for (let w = monday(today()); w >= monday(EPOCH); w = addDays(w, -7)) weeks.push(w);
  const played = Object.values(save.value.runs).filter((r) => r.kind === 'daily').length;
  return (
    <section class="screen meta carton-screen">
      <div class="meta-main">
        <header class="meta-head rise" style="--i:0">
          <h1>Egg carton</h1>
          <p>Every day's egg, week by week. Tap a past day to play it again as practice. It won't touch your streak.</p>
          <div class="chips"><span class="chip">{played} {played === 1 ? 'daily' : 'dailies'} played</span><span class="chip">{weeks.length} {weeks.length === 1 ? 'carton' : 'cartons'}</span></div>
        </header>
        <div class="cartons">
          {weeks.map((w, wi) => (
            <div class="carton rise" key={w} style={`--i:${wi + 1}`}>
              <div class="carton-lid" aria-hidden="true"><span class="lid-stamp">Week of {pretty(w, { month: 'short', day: 'numeric' })}</span></div>
              <div class="carton-base" role="list" aria-label={`Week of ${pretty(w, { month: 'long', day: 'numeric' })}`}>
                {cupsFor(w).map((c, i) => {
                  const day = CHICKEN_NAMES[WEEK[i]].day;
                  const can = c.state === 'today' || c.state === 'past';
                  const what = c.egg ? `${c.egg} egg${c.practice ? ' (practice)' : ''}` : c.state === 'future' ? 'still to come' : c.state === 'pre' ? 'before launch' : 'not played';
                  return (
                    <div role="listitem" class="cup-wrap" key={c.date}>
                      <button class={`cup ${c.state} ${c.egg ? 'has' : ''} ${c.practice ? 'practice' : ''}`} style={`--j:${i};--w:${wi}`} disabled={!can}
                        aria-label={`${pretty(c.date, { weekday: 'long', month: 'short', day: 'numeric' })}: ${what}`}
                        onClick={() => { uiSound('click'); go(c.state === 'today' ? '#/play/daily' : `#/play/archive/${c.date}`); }}>
                        <span class="cup-bowl" />
                        {c.egg && <span class="cup-egg"><Egg kind={c.egg} sparkle={c.egg === 'golden' && !c.practice} /></span>}
                        {!c.egg && c.state === 'future' && <span class="cup-q">?</span>}
                        {!c.egg && c.state === 'today' && <span class="cup-today">today</span>}
                        {!c.egg && c.state === 'past' && <span class="cup-play">play</span>}
                      </button>
                      <span class="cup-day">{day} {Number(c.date.slice(8))}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div class="slot-col park"><div class="board-slot" ref={slot.ref} /></div>
    </section>
  );
}
