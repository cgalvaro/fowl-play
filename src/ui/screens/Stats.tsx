/** Stats (design §6.8): streak rooster on a weather vane, egg stacks, call accuracy, the ribbons wall. */
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { chickenSVG, rosetteSVG } from '../../art';
import { RIBBONS, type EggKind } from '../../engine';
import { save } from '../../app/save';
import { setBoardMode } from '../../app/stage';
import { ensureBoardShown } from '../../app/session';
import { reduced, settings } from '../../app/store';
import { audio } from '../../audio';
import { CountUp, Egg, Svg } from '../bits';
import { IconFeather } from '../icons';
import { ribbonColor } from '../ribbons';
import { useSlot } from '../hooks';

const MILESTONES = [7, 30, 100];

function Vane({ streak }: { streak: number }) {
  const crow = MILESTONES.includes(streak);
  useEffect(() => {
    if (crow && settings.value.sound && !reduced.value) setTimeout(() => audio.play('crow'), 700);
  }, []);
  const next = MILESTONES.find((m) => m > streak);
  return (
    <div class={`vane-card panel rise ${crow ? 'crow' : ''}`} style="--i:1">
      <svg class="vane" viewBox="-70 -78 140 150" aria-hidden="true">
        <path d="M0 70 V-6" stroke="#2E2418" stroke-width="5" stroke-linecap="round" />
        <path d="M0 70 V-6" stroke="#8A8F96" stroke-width="2.4" stroke-linecap="round" />
        <g class="vane-arms">
          <path d="M-46 22 H46 M0 -2 V46" stroke="#2E2418" stroke-width="3" stroke-linecap="round" />
          <text x="-56" y="26.5" font-size="12" text-anchor="middle">W</text><text x="56" y="26.5" font-size="12" text-anchor="middle">E</text>
          <text x="0" y="60" font-size="12" text-anchor="middle">S</text>
        </g>
        <circle cx="0" cy="-6" r="4.5" fill="#F4C24D" stroke="#2E2418" stroke-width="2" />
        <g class="vane-spin">
          <path d="M-44 -10 L44 -10" stroke="#2E2418" stroke-width="3.4" stroke-linecap="round" />
          <path d="M44 -10 L32 -17 M44 -10 L32 -3" stroke="#2E2418" stroke-width="3.4" stroke-linecap="round" />
          <path d="M-44 -10 l-8 -7 M-44 -10 l-8 7 M-38 -10 l-8 -7 M-38 -10 l-8 7" stroke="#2E2418" stroke-width="2.4" stroke-linecap="round" />
          <g class="vane-rooster" transform="translate(2 -32) scale(1.25)">{/* the rooster */}<g dangerouslySetInnerHTML={{ __html: chickenSVG('earl', crow ? 'look' : 'idle') }} /></g>
        </g>
      </svg>
      <div class="vane-num"><b><CountUp to={streak} from={Math.max(0, streak - 1)} delay={400} /></b><span>day streak</span></div>
      <p class="vane-sub">{crow ? 'Cock-a-doodle-doo! What a streak.' : next ? `${next - streak} more for the rooster to crow.` : 'Legendary. The rooster is hoarse.'}</p>
      <p class="vane-best">Longest: <b>{save.value.longestStreak}</b></p>
    </div>
  );
}

function Stack({ kind, n, i }: { kind: EggKind; n: number; i: number }) {
  const shown = Math.min(n, 9);
  const label = { golden: 'Golden', brown: 'Brown', white: 'White', cracked: 'Cracked' }[kind];
  return (
    <div class={`stack s-${kind}`} style={`--i:${i}`}>
      <div class="stack-eggs" aria-hidden="true">
        {shown === 0 && <span class="egg-ghost" />}
        {Array.from({ length: shown }, (_, j) => <span key={j} class="stack-egg" style={`--j:${j};--x:${((j * 37) % 7) - 3}px`}><Egg kind={kind} /></span>)}
      </div>
      <b><CountUp to={n} delay={300 + i * 120} /></b>
      <span>{label}</span>
    </div>
  );
}

export function Stats() {
  const slot = useSlot();
  useLayoutEffect(() => { setBoardMode({ interactive: false }); void ensureBoardShown(); }, []);
  const sv = save.value;
  const all = Object.values(sv.runs).filter((r) => r.kind !== 'school');
  const dailies = all.filter((r) => r.kind === 'daily');
  const cooped = dailies.filter((r) => r.status === 'cooped');
  const pct = dailies.length ? Math.round((cooped.length / dailies.length) * 100) : 0;
  const eggs: Record<EggKind, number> = { golden: 0, brown: 0, white: 0, cracked: 0 };
  for (const r of all) if (r.egg) eggs[r.egg]++;
  const coopedAll = all.filter((r) => r.status === 'cooped');
  const avg = coopedAll.length ? coopedAll.reduce((a, r) => a + (r.fences - r.par), 0) / coopedAll.length : null;
  const acc = sv.calls.made ? Math.round((sv.calls.right / sv.calls.made) * 100) : 0;
  return (
    <section class="screen meta stats-screen">
      <div class="meta-main">
        <header class="meta-head rise" style="--i:0"><h1>Stats</h1><p>Your eggs, your streak and every ribbon pinned to the barn wall.</p></header>
        <div class="stats-grid">
          <Vane streak={sv.streak} />
          <div class="panel tiles-card rise" style="--i:2">
            <div class="big-tile"><b><CountUp to={dailies.length} delay={200} /></b><span>Dailies played</span></div>
            <div class="big-tile"><b><CountUp to={pct} delay={300} suffix="%" /></b><span>Cooped</span></div>
            <div class="big-tile"><b>{avg === null ? '–' : `${avg > 0 ? '+' : avg < 0 ? '−' : '±'}${Math.abs(avg).toFixed(1)}`}</b><span>Fences vs par</span></div>
            <div class="big-tile feather-tile"><b><CountUp to={sv.calls.right} delay={400} /><small>/{sv.calls.made}</small></b><span><IconFeather size={16} /> Calls right{sv.calls.made ? ` · ${acc}%` : ''}</span></div>
          </div>
          <div class="panel eggs-card rise" style="--i:3">
            <h2>Eggs</h2>
            <div class="stacks">
              {(['golden', 'brown', 'white', 'cracked'] as EggKind[]).map((k, i) => <Stack key={k} kind={k} n={eggs[k]} i={i} />)}
            </div>
          </div>
        </div>
        <div class="panel ribbons-wall rise" style="--i:4">
          <h2>Ribbons <small>{sv.ribbons.length} of {RIBBONS.length}</small></h2>
          <ul class="ribbons">
            {RIBBONS.map((r, i) => {
              const got = sv.ribbons.includes(r.id);
              return (
                <li key={r.id} class={`ribbon ${got ? 'got' : 'locked'}`} style={`--i:${i}`}>
                  <Svg html={rosetteSVG(got ? ribbonColor(i) : '#B9AE9B', got ? '★' : '?')} class="rib-svg" />
                  <b>{r.name}</b>
                  <span>{r.desc}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div class="slot-col park"><div class="board-slot" ref={slot.ref} /></div>
    </section>
  );
}
