/** Result cards: the rosette (cooped) and the WANTED poster (flew the coop), swinging on a nail (§8b.5). */
import { CHICKEN_ACCENT, CHICKEN_NAMES } from '../../art';
import { RULES } from '../../engine';
import type { GameSession } from '../../app/session';
import { go, randomPracticeN } from '../../app/router';
import { save } from '../../app/save';
import { shareOut, uiSound } from '../../app/store';
import { dirLong } from '../../app/words';
import { CountUp, Egg, Portrait, Rosette, plural } from '../bits';
import { IconCarton, IconDice, IconEye, IconFeather, IconReplay, IconShare } from '../icons';

const EGG_NAME = { golden: 'Golden egg', brown: 'Brown egg', white: 'White egg', cracked: 'Cracked egg' } as const;

function CallLine({ s }: { s: GameSession }) {
  const r = s.result.value!;
  if (!r.called) return <p class="call-line none">No call this time. Next time, trust your gut.</p>;
  if (r.calledRight) return <p class="call-line yes"><IconFeather size={20} /> You called it! Feather earned.</p>;
  return <p class="call-line no">Your call: <em>“{r.call}”</em> Not quite.</p>;
}

function DailyStats({ s }: { s: GameSession }) {
  const sv = save.value;
  if (s.kind !== 'daily') return null;
  const dailies = Object.values(sv.runs).filter((r) => r.kind === 'daily');
  const cooped = dailies.filter((r) => r.status === 'cooped').length;
  const pct = dailies.length ? Math.round((cooped / dailies.length) * 100) : 0;
  const fresh = s.justFinished;
  const streak = sv.streak;
  return (
    <div class="mini-stats">
      <div><b class={`streak ${fresh && streak > 0 ? 'bump' : ''}`}><CountUp to={streak} from={fresh && s.result.value?.status === 'cooped' ? Math.max(0, streak - 1) : streak} delay={900} /></b><span>Streak</span></div>
      <div><b><CountUp to={dailies.length} from={fresh ? Math.max(0, dailies.length - 1) : dailies.length} delay={1100} /></b><span>Played</span></div>
      <div><b><CountUp to={pct} from={fresh ? 0 : pct} delay={1300} suffix="%" /></b><span>Cooped</span></div>
    </div>
  );
}

function Actions({ s }: { s: GameSession }) {
  const r = s.result.value!;
  const share = () => { uiSound('click'); void shareOut(s.shareText(), s.chicken); };
  const farmer = () => { uiSound('click'); void s.watch('farmer'); };
  const mine = () => { uiSound('click'); void s.watch('mine'); };
  const rematch = () => { uiSound('click'); go(`#/play/practice/${randomPracticeN()}?d=normal&c=${s.chicken}`); };
  return (
    <div class="res-actions">
      <button class="btn" onClick={share}><IconShare size={20} /> Share</button>
      <button class="btn straw" onClick={farmer}><IconEye size={20} /> Watch the farmer</button>
      {r.status === 'cooped'
        ? <>
            <button class="btn ghost" onClick={mine}><IconReplay size={20} /> Your replay</button>
            {s.kind === 'practice'
              ? <button class="btn wood" onClick={() => { uiSound('click'); void s.restart(); }}><IconDice size={20} /> Play again</button>
              : <button class="btn wood" onClick={rematch}><IconDice size={20} /> Practice</button>}
          </>
        : <>
            <button class="btn ghost" onClick={rematch}><IconDice size={20} /> Rematch (practice)</button>
            <button class="btn wood" onClick={() => { uiSound('click'); go('#/carton'); }}><IconCarton size={20} /> Egg carton</button>
          </>}
    </div>
  );
}

function DuelBanner({ s }: { s: GameSession }) {
  if (!s.duel) return null;
  const r = s.result.value!;
  const broken = r.status === 'cooped' && r.fences <= s.puzzle.par;
  return (
    <div class={`duel-banner ${broken ? 'broken' : 'holds'}`}>
      <small>Trap by {s.duel.name}</small>
      <b>{broken ? 'Trap broken!' : 'Trap holds!'}</b>
      <span>You: {plural(r.fences, 'fence')} · their par: {s.puzzle.par}</span>
    </div>
  );
}

export function ResultCard({ s }: { s: GameSession }) {
  const r = s.result.value;
  if (!r) return null;
  const info = RULES[s.chicken];
  const names = CHICKEN_NAMES[s.chicken];
  const practice = s.kind !== 'daily';
  const kindLabel = s.kind === 'archive' ? `Coop No. ${s.puzzle.no} · replay` : s.kind === 'practice' ? `Practice · ${s.puzzle.difficulty}` : s.kind === 'duel' ? 'Friend’s trap' : `Coop No. ${s.puzzle.no}`;
  const swing = s.justFinished ? 'swing' : 'swing soft';
  const record = r.egg === 'golden' && r.fences <= r.best;

  if (r.status === 'cooped') {
    return (
      <article class={`result rosette-card ${swing} ${practice ? 'practice' : ''}`} aria-label="Cooped!">
        <i class="nail" aria-hidden="true" /><i class="hang" aria-hidden="true" />
        <div class="rc-board">
          <span class="rc-kind">{kindLabel}</span>
          <div class="rc-rosette">
            <Rosette color={'#2F6FD1'} label="1st" class="big-rosette" />
            <span class="rc-tails">CAUGHT!</span>
          </div>
          <DuelBanner s={s} />
          <div class="rc-egg">
            <span class={`egg-wrap ${r.egg === 'golden' ? 'gleam' : ''}`}><Egg kind={r.egg ?? 'white'} sparkle={record} /></span>
            <div>
              <b>{EGG_NAME[r.egg ?? 'white']}{record ? ' ✨' : ''}</b>
              <span>{plural(r.fences, 'fence')} · par {r.par}{r.undos ? ` · ${plural(r.undos, 'undo')}` : ''}</span>
              {r.fences < r.best && <span class="beat">You beat the farmer!</span>}
            </div>
            {r.calledRight && <span class="feather-badge" title="Called it"><IconFeather size={26} /></span>}
          </div>
          <div class="rule-tag">
            <small>{names.name}'s rule</small>
            <p>{info.rule}</p>
          </div>
          <CallLine s={s} />
          <DailyStats s={s} />
          <Actions s={s} />
        </div>
      </article>
    );
  }
  return (
    <article class={`result poster ${swing} ${practice ? 'practice' : ''}`} aria-label="She flew the coop">
      <i class="nail l" aria-hidden="true" /><i class="nail r" aria-hidden="true" />
      <span class="rc-kind">{kindLabel}</span>
      <h2 class="wanted">WANTED</h2>
      <p class="wanted-sub">for flying the coop</p>
      <div class="mugshot"><Portrait id={s.chicken} /><span class="mug-name">{names.name}, {names.title}</span></div>
      <DuelBanner s={s} />
      <p class="last-seen">Last seen: heading {dirLong(r.lastDir)}</p>
      <p class="habit"><b>Known habit:</b> {info.rule}</p>
      <div class="poster-egg"><span class="egg-wrap crack"><Egg kind="cracked" /></span><span>{plural(r.fences, 'fence')} · par {r.par}</span></div>
      <CallLine s={s} />
      <DailyStats s={s} />
      <Actions s={s} />
      <span class="poster-accent" style={`background:${CHICKEN_ACCENT[s.chicken]}`} aria-hidden="true" />
    </article>
  );
}
