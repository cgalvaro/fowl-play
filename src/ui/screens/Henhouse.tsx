/** Henhouse (design §6.6, §8b.7): a shelf of nesting boxes that light up one by one. */
import { useLayoutEffect, useState } from 'preact/hooks';
import { CHICKEN_ACCENT, CHICKEN_NAMES } from '../../art';
import { RULES, WEEK, type ChickenId } from '../../engine';
import { save } from '../../app/save';
import { setBoardMode } from '../../app/stage';
import { ensureBoardShown } from '../../app/session';
import { go, randomPracticeN } from '../../app/router';
import { uiSound } from '../../app/store';
import { Egg, Portrait } from '../bits';
import { IconFeather } from '../icons';
import { LiveHen } from '../livehen';
import { useSlot } from '../hooks';

function NestBox({ id, i }: { id: ChickenId; i: number }) {
  const h = save.value.henhouse[id];
  const n = CHICKEN_NAMES[id];
  const [play, setPlay] = useState(0);
  const met = !!h?.met;
  const poke = () => setPlay((x) => x + 1);
  const label = met
    ? `${n.name}, ${n.title}. ${h!.timesCooped ? `Cooped ${h!.timesCooped} times.` : 'Not cooped yet.'} Practice with ${id === 'earl' ? 'him' : 'her'}.`
    : `A runaway you haven't met yet. Shows up on ${n.day}.`;
  return (
    <button class={`nestbox ${met ? 'met' : 'unmet'} ${h?.underPar ? 'gold' : ''} ${id === 'earl' ? 'boss' : ''}`} style={`--i:${i};--acc:${CHICKEN_ACCENT[id]}`}
      onMouseEnter={poke} onFocus={poke} aria-label={label}
      onClick={() => { uiSound('click'); go(met ? `#/play/practice/${randomPracticeN()}?d=normal&c=${id}` : '#/practice'); }}>
      <span class="nb-day">{n.day}</span>
      <span class="nb-hole">
        <span class="nb-glow" />
        <span class="nb-hen">{met ? <LiveHen id={id} play={play} /> : <Portrait id={id} silhouette class="nb-sil" />}</span>
        <span class="nb-straw" />
      </span>
      <span class="nb-name">{met ? n.name : '???'}</span>
      <span class="nb-title">{met ? n.title : 'not met yet'}</span>
      <span class="nb-meta">
        <span class="nb-egg">{h?.bestEgg ? <Egg kind={h.bestEgg} sparkle={h.bestEgg === 'golden'} /> : <span class="egg-ghost" />}</span>
        <span class="nb-count"><b>×{h?.timesCooped ?? 0}</b> cooped</span>
        {h?.calledCorrectly && <span class="nb-feather" title="You called her rule"><IconFeather size={18} /></span>}
      </span>
      {h?.ruleRevealed ? <span class="nb-tag"><i />{RULES[id].rule}</span> : <span class="nb-tag sealed"><i />Rule sealed</span>}
    </button>
  );
}

export function Henhouse() {
  const slot = useSlot();
  useLayoutEffect(() => { setBoardMode({ interactive: false }); void ensureBoardShown(); }, []);
  const hens = save.value.henhouse;
  const met = WEEK.filter((id) => hens[id]?.met).length;
  const gold = WEEK.filter((id) => hens[id]?.underPar).length;
  return (
    <section class="screen meta henhouse">
      <div class="meta-main">
        <header class="meta-head rise" style="--i:0">
          <h1>Henhouse</h1>
          <p>Seven runaways, one for each day. Coop one under par and she gets a golden frame.</p>
          <div class="chips"><span class="chip">{met} of 7 met</span><span class="chip gold">{gold} golden frames</span></div>
        </header>
        <div class="shelf rise" style="--i:1">
          <div class="shelf-top" aria-hidden="true" />
          <div class="boxes">{WEEK.map((id, i) => <NestBox key={id} id={id} i={i} />)}</div>
          <div class="shelf-plank" aria-hidden="true"><i /><i /></div>
        </div>
      </div>
      <div class="slot-col park"><div class="board-slot" ref={slot.ref} /></div>
    </section>
  );
}
