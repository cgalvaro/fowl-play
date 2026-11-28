/** Today (home): the cold open (§8b.1) and the barn-door reveal (§8b.2). */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CENTER, RULES, type ChickenId } from '../../engine';
import { CHICKEN_ACCENT, CHICKEN_NAMES } from '../../art';
import { go } from '../../app/router';
import { loadToday, todayPuzzle, todayState } from '../../app/session';
import { cellPoint, chickenHidden, dawnFade, entrance, hideChicken, introHidden, setBoardMode, setLook, show, view } from '../../app/stage';
import { save, today, update } from '../../app/save';
import { coldOpening, reduced, uiSound, unlockAudio } from '../../app/store';
import { setScreenKeys } from '../../app/keys';
import { Egg, Flip, Logo, Portrait, Raking, Rosette } from '../bits';
import { IconArrow, IconDice, IconHammer } from '../icons';
import { useNow, useSize, useSlot, sleep } from '../hooks';

const pro = (id: ChickenId) => (id === 'earl' ? { her: 'him', she: 'he', She: 'He', His: 'His' } : { her: 'her', she: 'she', She: 'She', His: 'Her' });

/* ---------------- barn doors ---------------- */

function BarnDoors(p: { box: { w: number; h: number }; open: boolean; onOpen: () => void; id: ChickenId }) {
  if (!p.box.w) return null;
  const pt = cellPoint(CENTER, 11, p.box.w, p.box.h);
  const w = pt.hex * 1.95;
  return (
    <button class={`barn ${p.open ? 'open' : ''}`} style={{ left: `${pt.x}px`, top: `${pt.y + pt.hex * 0.32}px`, width: `${w}px`, fontSize: `${w / 10}px` }}
      aria-label={`Open the barn doors and catch ${pro(p.id).her}`} onClick={p.onOpen}>
      <span class="barn-tip">Peek inside?</span>
      <svg class="barn-svg" viewBox="0 0 100 96" aria-hidden="true">
        <ellipse cx="50" cy="93" rx="50" ry="6" fill="#2E2418" opacity=".22" />
        <rect x="10" y="38" width="80" height="55" fill="#D9472B" stroke="#2E2418" stroke-width="3" stroke-linejoin="round" />
        <path d="M14 46 H86 M14 58 H24 M76 58 H86 M14 70 H24 M76 70 H86 M14 82 H24 M76 82 H86" stroke="#B5361F" stroke-width="1.6" />
        <path d="M3 42 L50 5 L97 42 L90 42 L50 12 L10 42 Z" fill="#B5361F" stroke="#2E2418" stroke-width="3" stroke-linejoin="round" />
        <path d="M10 42 L50 12 L90 42" fill="none" stroke="#FFF6E6" stroke-width="2.6" stroke-linejoin="round" />
        <rect x="40" y="20" width="20" height="15" rx="2" fill="#3A2516" stroke="#2E2418" stroke-width="2.4" />
        <path d="M40 27.5 H60 M50 20 V35" stroke="#FFF6E6" stroke-width="2" />
        <rect x="26" y="50.5" width="48" height="42" fill="#1E140C" stroke="#2E2418" stroke-width="3" />
        <g class="eyes"><circle cx="44" cy="70" r="2.6" fill="#FFFDF6" /><circle cx="56" cy="70" r="2.6" fill="#FFFDF6" /><circle cx="44.8" cy="70.4" r="1.2" fill="#2E2418" /><circle cx="56.8" cy="70.4" r="1.2" fill="#2E2418" /></g>
      </svg>
      <span class="door l" />
      <span class="door r" />
      <span class="barn-feathers" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={`--a:${(i * 360) / 14 + (i % 3) * 9}deg;--d:${0.8 + (i % 4) * 0.25};--r:${(i * 47) % 360}deg`} />)}</span>
    </button>
  );
}

/* ---------------- cold open (the first load of each day) ---------------- */

function ColdOpen(p: { onDone: () => void }) {
  const big = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const [fly, setFly] = useState(false);
  const finish = async (skip: boolean) => {
    if (done.current) return;
    done.current = true;
    if (skip) view.skip();
    const from = big.current?.querySelector('.logo') as HTMLElement | null;
    const to = document.querySelector('.topbar .brand .logo') as HTMLElement | null;
    if (from && to && !reduced.value && !skip) {
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const s = b.width / a.width;
      setFly(true);
      await from.animate([{ transform: 'none' }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${s})` }], {
        duration: 620, easing: 'cubic-bezier(.5,0,.2,1.15)', fill: 'forwards',
      }).finished.catch(() => {});
    }
    p.onDone();
  };
  useEffect(() => {
    const t = setTimeout(() => void finish(false), reduced.value ? 300 : 1650);
    const k = (e: Event) => { if (e.type === 'keydown' && (e as KeyboardEvent).key === 'Tab') return; void finish(true); };
    window.addEventListener('keydown', k, { capture: true, once: true });
    return () => { clearTimeout(t); window.removeEventListener('keydown', k, { capture: true }); };
  }, []);
  return (
    <div class={`cold ${fly ? 'fly' : ''}`} ref={big} onPointerDown={() => void finish(true)} aria-hidden="true">
      <div class="cold-logo"><Logo drop /></div>
      <p class="cold-tag">A chicken is loose. Fence it in before it flies the coop.</p>
    </div>
  );
}

/* ---------------- Today ---------------- */

function countdown(now: number) {
  const d = new Date(now);
  const mid = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const s = Math.max(0, Math.floor((mid - now) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
}

export function Today() {
  const p = todayPuzzle.value;
  const slot = useSlot();
  const box = useSize(slot.el);
  const [cold, setCold] = useState(false);
  const [opening, setOpening] = useState(false);
  const [barn, setBarn] = useState(false);
  const [err, setErr] = useState(false);
  const now = useNow(1000);

  useEffect(() => { loadToday().catch(() => setErr(true)); }, []);

  useLayoutEffect(() => {
    if (!p) return;
    if (p.date !== today()) { void loadToday(); return; }
    setBoardMode({ interactive: false });
    const ts = todayState(p);
    setLook({ chicken: p.board.chicken, mood: 'play', panic: 0 });
    show(ts.state, p.key);
    if (!ts.started) {
      setBarn(true);
      if (save.value.coldOpen !== today()) {
        update((s) => { s.coldOpen = today(); });
        coldOpening.value = true;
        setCold(true);
        dawnFade();
        void introHidden();
      } else {
        void hideChicken();
      }
    } else if (chickenHidden) {
      void entrance();
    }
    return () => { coldOpening.value = false; };
  }, [p?.key]);

  useEffect(() => {
    setScreenKeys((e) => {
      if (e.key === 'Enter' || e.key === ' ') { void catchRef.current(); return true; }
      return false;
    });
    return () => setScreenKeys(null);
  }, [p?.key]);

  const ts = p ? todayState(p) : null;
  const id = p?.board.chicken ?? 'henrietta';
  const names = CHICKEN_NAMES[id];
  const hen = save.value.henhouse[id];
  const P = pro(id);

  async function catchHer() {
    if (!p || opening) return;
    unlockAudio();
    uiSound('click');
    if (!ts?.started && barn) {
      setOpening(true);
      if (coldOpening.value) { view.skip(); coldOpening.value = false; setCold(false); }
      await sleep(reduced.value ? 60 : 540);
    }
    go('#/play/daily');
  }

  const catchRef = useRef(catchHer);
  catchRef.current = catchHer;
  const waiting = cold;
  return (
    <section class={`screen today ${waiting ? 'wait' : ''}`}>
      {cold && <ColdOpen onDone={() => { coldOpening.value = false; setCold(false); }} />}
      <div class="today-head panel paper rise" style="--i:1">
        <div class="th-top">
          <span class="coopno">Coop No. <b>{p?.no ?? '…'}</b></span>
          <span class="dayrose" title={names.day}><Rosette color={CHICKEN_ACCENT[id]} label={names.day} /></span>
        </div>
        <div class="th-main">
          <Portrait id={id} class="th-portrait" />
          <div>
            <small class="kicker">Today's runaway</small>
            <h1 class="th-name">{names.name}</h1>
            <p class="th-title">{names.title}</p>
          </div>
        </div>
        <p class="sealed">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="3.5" y="8.5" width="13" height="9" rx="2" fill="#F4C24D" stroke="#2E2418" stroke-width="1.8" /><path d="M6.5 8.5 V6 A3.5 3.5 0 0 1 13.5 6 V8.5" fill="none" stroke="#2E2418" stroke-width="1.8" /></svg>
          {ts?.done ? <span>{P.His} rule: <em>{RULES[id].rule}</em></span> : <span>{P.His} secret rule is sealed until the end.</span>}
        </p>
      </div>

      <div class="slot-col today-slot">
        <div class="board-slot" ref={slot.ref}>
          {!p && !err && <Raking />}
          {err && <div class="raking"><span class="raking-t">The meadow is stuck. Reload to try again.</span></div>}
          {p && barn && !ts?.started && <BarnDoors box={box} open={opening} onOpen={() => void catchHer()} id={id} />}
        </div>
      </div>

      <div class="today-actions panel rise" style="--i:2">
        <div class="tiles">
          <div class="tile"><Flip value={p?.par ?? 0} label={`Par ${p?.par ?? ''}`} /><span>Par</span></div>
          <div class="tile"><Flip value={save.value.streak} label={`Streak ${save.value.streak}`} /><span>Streak</span></div>
          <div class="tile egg-tile">{hen?.bestEgg ? <Egg kind={hen.bestEgg} sparkle={hen.bestEgg === 'golden'} /> : <span class="none">–</span>}<span>Best egg</span></div>
        </div>
        {!ts?.started && <button class="btn lg catch" disabled={!p} onClick={() => void catchHer()}>Catch {P.her}! <IconArrow size={22} /></button>}
        {ts?.started && !ts.done && <button class="btn lg catch" onClick={() => void catchHer()}>Back to the chase <IconArrow size={22} /></button>}
        {ts?.done && (
          <>
            <button class="btn lg catch done" onClick={() => void catchHer()}>
              <Egg kind={ts.done.egg ?? 'cracked'} sparkle={ts.done.egg === 'golden'} class="btn-egg" />
              {ts.done.status === 'cooped' ? 'See your rosette' : 'See the poster'}
            </button>
            <p class="next">Next runaway in <b>{countdown(now)}</b></p>
          </>
        )}
        <div class="row2">
          <a class="btn straw" href="#/practice" onClick={() => uiSound('click')}><IconDice size={20} /> Practice</a>
          <a class="btn wood" href="#/build" onClick={() => uiSound('click')}><IconHammer size={20} /> Build a trap</a>
        </div>
      </div>
    </section>
  );
}
