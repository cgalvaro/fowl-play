/** Modals (How to play, Call it, confirm, menu), toasts, the hex focus ring, the live region. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useSignal } from '@preact/signals';
import { howToPlaySteps, CHICKEN_ACCENT, rosetteSVG } from '../art';
import { RIBBONS, RULES } from '../engine';
import { closeDialog, dialog, narration, toasts, uiSound, type Dialog } from '../app/store';
import { current } from '../app/session';
import { look } from '../app/stage';
import { go } from '../app/router';
import { Egg, Hen, Svg } from './bits';
import { IconCarton, IconClose, IconHammer, IconHelp, IconHenhouse, IconSettings, IconStats, IconDice } from './icons';
import { ribbonColor } from './ribbons';

/* ---------------- modal shell ---------------- */

let mid = 0;
function Modal(p: { title: string; onClose: () => void; children: ComponentChildren; class?: string }) {
  const card = useRef<HTMLDivElement>(null);
  const id = useRef(`m${++mid}`).current;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = card.current;
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])');
    first?.focus({ preventScroll: true });
    return () => { try { prev?.focus({ preventScroll: true }); } catch { /* gone */ } };
  }, []);
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !card.current) return;
    const f = Array.from(card.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], b = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
    else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  };
  return (
    <div class="modal" onMouseDown={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div class={`modal-card ${p.class ?? ''}`} role="dialog" aria-modal="true" aria-labelledby={id} ref={card} onKeyDown={trap}>
        <div class="plank modal-plank">
          <i class="nail" /><h2 id={id}>{p.title}</h2>
          <button class="x" aria-label="Close" onClick={p.onClose}><IconClose size={18} /></button><i class="nail" />
        </div>
        {p.children}
      </div>
    </div>
  );
}

/* ---------------- How to play (design §6.10) ---------------- */

function HowTo() {
  const steps = howToPlaySteps(current.value?.chicken ?? look.value.chicken);
  return (
    <Modal title="How to play" onClose={closeDialog} class="howto-card">
      <div class="steps">
        {steps.map((s) => (
          <figure class="step" key={s.n} style={`--i:${s.n}`}>
            <span class="num">{s.n}</span>
            <Svg html={s.svg} class="step-art" />
            <figcaption><b>{s.title}</b><span>{s.text}</span></figcaption>
          </figure>
        ))}
      </div>
      <p class="howto-keys">Keys: <kbd>←↑→↓</kbd> move · <kbd>Enter</kbd> drop a fence · <kbd>Z</kbd> undo · <kbd>C</kbd> call it · <kbd>M</kbd> sound</p>
      <div class="modal-foot"><button class="btn lg" data-autofocus onClick={() => { uiSound('click'); closeDialog(); }}>Got it, let me play!</button></div>
    </Modal>
  );
}

/* ---------------- Call it (design §1.3) ---------------- */

function CallIt() {
  const s = current.value;
  const pick = useSignal<string | null>(s?.call.value ?? null);
  const [revealed, setRevealed] = useState(false);
  if (!s) return null;
  const info = RULES[s.chicken];
  const locked = s.call.value !== null;
  const school = s.kind === 'school';
  const lock = () => {
    if (!pick.value) return;
    uiSound('click');
    s.makeCall(pick.value);
    if (school) { setRevealed(true); return; }
    closeDialog();
  };
  return (
    <Modal title="Call it" onClose={closeDialog} class="call-card">
      <div class="call-head">
        <Hen id={s.chicken} pose="look" class="call-hen" />
        <p>{locked && !revealed
          ? <>You made your call. It stays sealed until the end.</>
          : <>What's {info.name}'s secret rule? <b>One call per run.</b> Get it right for a feather.</>}</p>
      </div>
      <div class="call-opts" role="radiogroup" aria-label="Possible rules">
        {s.options.map((o, i) => {
          const chosen = pick.value === o;
          const truth = revealed && o === info.rule;
          return (
            <label key={o} class={`slip ${chosen ? 'on' : ''} ${truth ? 'truth' : ''} ${revealed && chosen && !truth ? 'wrong' : ''}`} style={`--i:${i}`}>
              <input type="radio" name="call" value={o} checked={chosen} disabled={locked}
                onChange={() => { uiSound('click'); pick.value = o; }} {...(i === 0 ? { 'data-autofocus': true } : {})} />
              <span class="pin" aria-hidden="true" />
              <span class="slip-t">{o}</span>
            </label>
          );
        })}
      </div>
      {revealed ? (
        <div class="call-reveal">
          <p class={s.calledRight ? 'yes' : 'no'}>{s.calledRight ? 'Right on the beak! That’s her rule. Feather earned.' : `Close! Her real rule: ${info.rule}`}</p>
          <div class="modal-foot"><button class="btn" data-autofocus onClick={() => { uiSound('click'); closeDialog(); }}>Nice!</button></div>
        </div>
      ) : (
        <div class="modal-foot">
          {locked
            ? <button class="btn ghost" onClick={closeDialog}>Back to the chase</button>
            : <><button class="btn ghost" onClick={closeDialog}>Not yet</button><button class="btn" disabled={!pick.value} onClick={lock}>Lock it in</button></>}
        </div>
      )}
    </Modal>
  );
}

/* ---------------- confirm + menu ---------------- */

function Confirm({ d }: { d: Extract<Dialog, { kind: 'confirm' }> }) {
  return (
    <Modal title={d.title} onClose={closeDialog} class="confirm-card">
      <p class="confirm-body">{d.body}</p>
      <div class="modal-foot">
        <button class="btn ghost" data-autofocus onClick={closeDialog}>Keep it</button>
        <button class="btn" onClick={() => { closeDialog(); d.onYes(); }}>{d.yes}</button>
      </div>
    </Modal>
  );
}

function Menu() {
  const nav = (h: string) => { uiSound('click'); closeDialog(); go(h); };
  const items: [string, string, JSX.Element][] = [
    ['Today', '#/', <Egg kind="white" class="mi-egg" />],
    ['Henhouse', '#/henhouse', <IconHenhouse />],
    ['Egg carton', '#/carton', <IconCarton />],
    ['Stats', '#/stats', <IconStats />],
    ['Practice', '#/practice', <IconDice />],
    ['Build a trap', '#/build', <IconHammer />],
    ['Settings', '#/settings', <IconSettings />],
  ];
  return (
    <Modal title="Menu" onClose={closeDialog} class="menu-card">
      <nav class="menu-list">
        {items.map(([l, h, ico], i) => (
          <button key={h} class="menu-item" style={`--i:${i}`} onClick={() => nav(h)} {...(i === 0 ? { 'data-autofocus': true } : {})}>{ico}<span>{l}</span></button>
        ))}
        <button class="menu-item" style="--i:7" onClick={() => { closeDialog(); setTimeout(() => dialog.value = { kind: 'howto' }, 10); }}><IconHelp /><span>How to play</span></button>
      </nav>
    </Modal>
  );
}

export function Dialogs() {
  const d = dialog.value;
  if (!d) return null;
  if (d.kind === 'howto') return <HowTo />;
  if (d.kind === 'call') return <CallIt />;
  if (d.kind === 'confirm') return <Confirm d={d} />;
  return <Menu />;
}

/* ---------------- toasts (ink pill, her head pokes in: design §3.4) ---------------- */

export function Toasts() {
  const list = toasts.value;
  const plain = list.filter((t) => t.kind !== 'ribbon');
  const ribbons = list.filter((t) => t.kind === 'ribbon');
  return (
    <>
      <div class="toasts" aria-live="polite">
        {plain.map((t) => (
          <div class="toast" key={t.id}>
            <span class="toast-hen" aria-hidden="true"><Hen id={t.chicken ?? look.value.chicken} vb="-6 -34 34 30" /></span>
            <span>{t.text}</span>
          </div>
        ))}
      </div>
      <div class="ribbon-toasts" aria-live="polite">
        {ribbons.map((t) => {
          const r = RIBBONS.find((x) => x.id === t.ribbon);
          const idx = RIBBONS.findIndex((x) => x.id === t.ribbon);
          return (
            <div class="ribbon-toast" key={t.id}>
              <span class="rt-rosette"><Svg html={rosetteSVG(ribbonColor(idx), '★')} /><i class="shine" /></span>
              <span class="rt-txt"><small>Ribbon unlocked!</small><b>{r?.name ?? t.text}</b><span>{r?.desc}</span></span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ---------------- straw-yellow dashed hex focus ring (design §8b.9) ---------------- */

export function FocusRing() {
  const [r, setR] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    let el: HTMLElement | null = null;
    let raf = 0;
    const tick = () => {
      raf = 0;
      if (!el || !el.isConnected) { setR(null); return; }
      let vis = false;
      try { vis = el.matches(':focus-visible'); } catch { vis = false; }
      if (!vis) { setR(null); return; }
      const target = (el.closest('.toggle, .seg-o, .slip, .slider') as HTMLElement | null) ?? el;
      const b = target.getBoundingClientRect();
      setR((o) => (o && o.x === b.left && o.y === b.top && o.w === b.width && o.h === b.height ? o : { x: b.left, y: b.top, w: b.width, h: b.height }));
      raf = requestAnimationFrame(tick);
    };
    const onIn = (e: FocusEvent) => { el = e.target as HTMLElement; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    const onOut = () => { el = null; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut); cancelAnimationFrame(raf); };
  }, []);
  if (!r) return null;
  const pad = 6, w = r.w + pad * 2, h = r.h + pad * 2, k = Math.min(h / 2, 14);
  return (
    <svg class="focus-ring" style={{ left: `${r.x - pad}px`, top: `${r.y - pad}px`, width: `${w}px`, height: `${h}px` }} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polygon points={`1.5,${h / 2} ${k},1.5 ${w - k},1.5 ${w - 1.5},${h / 2} ${w - k},${h - 1.5} ${k},${h - 1.5}`} />
    </svg>
  );
}

export function LiveRegion() {
  return <div class="sr-only" aria-live="polite" aria-atomic="true">{narration.value}</div>;
}

export { CHICKEN_ACCENT };
