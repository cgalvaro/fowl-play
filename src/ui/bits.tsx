/** Small shared pieces: logo, flip-digits, Field Notes, controls, svg helpers, count-up. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { eggShape, eggSVG, henMarkup, statePose, chickenSVG, portraitSVG, rosetteSVG } from '../art';
import type { ChickenId, EggKind } from '../engine';
import type { NoteRec } from '../app/save';
import { reduced, uiSound } from '../app/store';

/** Raw SVG markup (all art is generated strings). */
export function Svg(p: { html: string; class?: string; style?: string }) {
  return <span class={`svgw ${p.class ?? ''}`} style={p.style} aria-hidden="true" dangerouslySetInnerHTML={{ __html: p.html }} />;
}

export const Egg = (p: { kind: EggKind; sparkle?: boolean; class?: string }) => <Svg class={`egg ${p.class ?? ''}`} html={eggSVG(p.kind, { sparkle: p.sparkle })} />;
export const Portrait = (p: { id: ChickenId; silhouette?: boolean; golden?: boolean; class?: string }) =>
  <Svg class={`portrait ${p.class ?? ''}`} html={portraitSVG(p.id, { silhouette: p.silhouette, golden: p.golden })} />;
export const Rosette = (p: { color: string; label?: string; class?: string }) => <Svg class={`rosette ${p.class ?? ''}`} html={rosetteSVG(p.color, p.label)} />;
export const Hen = (p: { id: ChickenId; pose?: 'idle' | 'hop' | 'nest' | 'flap' | 'eat' | 'look'; class?: string; vb?: string }) =>
  <Svg class={`hen ${p.class ?? ''}`} html={`<svg viewBox="${p.vb ?? '-30 -34 60 56'}" xmlns="http://www.w3.org/2000/svg">${chickenSVG(p.id, p.pose ?? 'idle')}</svg>`} />;

/* ---------------- logo (letters drop in for the cold open) ---------------- */

const BADGE = `<svg viewBox="4 6 84 84" xmlns="http://www.w3.org/2000/svg"><circle cx="46" cy="48" r="40" fill="#F4C24D" stroke="#2E2418" stroke-width="3"/><circle cx="46" cy="48" r="33" fill="none" stroke="#E2A92B" stroke-width="2" stroke-dasharray="3 4"/><g transform="translate(44 52) scale(1.35)">${henMarkup('clucky', statePose('idle'), { plain: true })}</g></svg>`;
const LOGO_EGG = `<svg viewBox="-15 -19 30 36" xmlns="http://www.w3.org/2000/svg">${eggShape('white').replace(/stroke="#7E6E55" stroke-width="1.7"/, 'stroke="#2E2418" stroke-width="2.6"')}</svg>`;

export function Logo(p: { drop?: boolean; class?: string }) {
  const word: (string | 0)[] = ['F', 0, 'w', 'l', ' ', 'P', 'l', 'a', 'y'];
  return (
    <span class={`logo ${p.drop ? 'drop' : ''} ${p.class ?? ''}`} role="img" aria-label="Fowl Play">
      <span class="logo-badge lt" style="--i:0" dangerouslySetInnerHTML={{ __html: BADGE }} />
      <span class="logo-word" aria-hidden="true">
        {word.map((ch, i) =>
          ch === 0 ? <span key={i} class="lt logo-egg" style={`--i:${i + 1}`} dangerouslySetInnerHTML={{ __html: LOGO_EGG }} />
            : ch === ' ' ? <span key={i} class="sp" />
              : <span key={i} class={`lt ${i >= 5 ? 'red' : ''}`} style={`--i:${i + 1}`}>{ch}</span>)}
      </span>
    </span>
  );
}

/* ---------------- flip digits (design §3.4, §8b.4) ---------------- */

function FlipChar({ ch, sound }: { ch: string; sound?: boolean }) {
  const inf = ch === '∞' ? ' inf' : '';
  const prev = useRef(ch);
  const [flip, setFlip] = useState<{ from: string; to: string; k: number } | null>(null);
  useLayoutEffect(() => {
    if (prev.current !== ch) {
      if (!reduced.value) setFlip({ from: prev.current, to: ch, k: Date.now() });
      if (sound) uiSound('flip');
      prev.current = ch;
    }
  }, [ch]);
  if (!flip) {
    return <span class={`fc${inf}`}><span class="h t"><i>{ch}</i></span><span class="h b"><i>{ch}</i></span></span>;
  }
  return (
    <span class={`fc${inf}`} key={flip.k}>
      <span class="h t"><i>{flip.to}</i></span>
      <span class="h b"><i>{flip.from}</i></span>
      <span class="h t flap1"><i>{flip.from}</i></span>
      <span class="h b flap2" onAnimationEnd={() => setFlip(null)}><i>{flip.to}</i></span>
    </span>
  );
}

export function Flip(p: { value: number; pad?: number; sound?: boolean; class?: string; label?: string }) {
  const s = Number.isFinite(p.value) ? String(p.value).padStart(p.pad ?? 1, '0') : '∞';
  return (
    <span class={`flip ${p.class ?? ''}`} aria-label={p.label ?? s} role="img">
      {s.split('').map((c, i) => <FlipChar key={s.length - i} ch={c} sound={p.sound && i === s.length - 1} />)}
    </span>
  );
}

/* ---------------- count-up with ticking digits (design §8b.5) ---------------- */

export function CountUp(p: { to: number; from?: number; delay?: number; suffix?: string; dur?: number }) {
  const [v, setV] = useState(reduced.value ? p.to : p.from ?? 0);
  useEffect(() => {
    if (reduced.value) { setV(p.to); return; }
    const from = p.from ?? 0;
    if (from === p.to) { setV(p.to); return; }
    let raf = 0, t0 = 0, last = from;
    const dur = p.dur ?? Math.min(1100, 260 + Math.abs(p.to - from) * 90);
    const start = window.setTimeout(() => {
      const step = (t: number) => {
        if (!t0) t0 = t;
        const k = Math.min(1, (t - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        const val = Math.round(from + (p.to - from) * e);
        if (val !== last) { last = val; setV(val); uiSound('flip'); }
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, p.delay ?? 0);
    return () => { clearTimeout(start); cancelAnimationFrame(raf); };
  }, [p.to]);
  return <span class="countup">{v}{p.suffix ?? ''}</span>;
}

/* ---------------- Field Notes ---------------- */

function TypeIn({ text, animate }: { text: string; animate: boolean }) {
  const [n, setN] = useState(animate && !reduced.value ? 0 : text.length);
  useEffect(() => {
    if (n >= text.length) return;
    const step = Math.max(1, Math.ceil(text.length / 12));
    const iv = window.setInterval(() => setN((x) => { const y = Math.min(text.length, x + step); if (y >= text.length) clearInterval(iv); return y; }), 250 / 12);
    return () => clearInterval(iv);
  }, []);
  return <>{text.slice(0, n)}</>;
}

export function FieldNotes(p: { notes: NoteRec[]; children?: ComponentChildren; empty?: string; class?: string }) {
  const seen = useRef(p.notes.length);
  const list = useRef<HTMLOListElement>(null);
  const firstNew = seen.current;
  useEffect(() => {
    seen.current = p.notes.length;
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduced.value ? 'auto' : 'smooth' });
  }, [p.notes.length]);
  return (
    <div class={`notes ${p.class ?? ''}`}>
      <span class="tape" aria-hidden="true" />
      <h3 class="notes-title">Field notes</h3>
      <ol class="notes-list" ref={list} aria-label="Field notes">
        {p.notes.length === 0 && <li class="note empty">{p.empty ?? 'Nothing yet. Drop a fence and watch her.'}</li>}
        {p.notes.map((n, i) => (
          <li key={i} class={`note n-${n.k}`}><TypeIn text={n.t} animate={i >= firstNew} /></li>
        ))}
      </ol>
      {p.children}
    </div>
  );
}

/* ---------------- controls (all themed: design §9) ---------------- */

export function Toggle(p: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label class="toggle">
      <span class="tl"><b>{p.label}</b>{p.hint && <small>{p.hint}</small>}</span>
      <input type="checkbox" role="switch" checked={p.checked} onChange={(e) => { uiSound('click'); p.onChange((e.target as HTMLInputElement).checked); }} />
      <span class="sw" aria-hidden="true"><i /></span>
    </label>
  );
}

export function Slider(p: { label: string; value: number; onInput: (v: number) => void; disabled?: boolean }) {
  const pct = Math.round(p.value * 100);
  return (
    <label class={`slider ${p.disabled ? 'off' : ''}`}>
      <span class="tl"><b>{p.label}</b><small>{pct}%</small></span>
      <input type="range" min={0} max={100} value={pct} style={`--v:${pct}%`} aria-valuetext={`${pct}%`}
        onInput={(e) => p.onInput(Number((e.target as HTMLInputElement).value) / 100)} />
    </label>
  );
}

export function Segmented<T extends string>(p: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; name: string }) {
  return (
    <div class="seg-row" role="radiogroup" aria-label={p.label}>
      <span class="tl"><b>{p.label}</b></span>
      <span class="seg">
        {p.options.map(([v, l]) => (
          <label key={v} class={`seg-o ${p.value === v ? 'on' : ''}`}>
            <input type="radio" name={p.name} value={v} checked={p.value === v} onChange={() => { uiSound('click'); p.onChange(v); }} />
            <span>{l}</span>
          </label>
        ))}
      </span>
    </div>
  );
}

/* ---------------- "Raking the meadow…" (no spinners) ---------------- */

export function Raking(p: { text?: string }) {
  return (
    <div class="raking" role="status" aria-live="polite">
      <svg class="rake" viewBox="0 0 120 80" aria-hidden="true">
        <ellipse cx="60" cy="70" rx="46" ry="6" fill="#2E2418" opacity=".14" />
        <g class="rake-arm">
          <path d="M60 6 L60 56" stroke="#2E2418" stroke-width="7" stroke-linecap="round" />
          <path d="M60 6 L60 56" stroke="#C48A55" stroke-width="3.6" stroke-linecap="round" />
          <rect x="34" y="54" width="52" height="7" rx="3" fill="#9A6236" stroke="#2E2418" stroke-width="2.2" />
          <path d="M38 61 v8 M46 61 v8 M54 61 v8 M62 61 v8 M70 61 v8 M78 61 v8" stroke="#2E2418" stroke-width="2.6" stroke-linecap="round" />
        </g>
        <g class="rake-straw" fill="#F4C24D" stroke="#2E2418" stroke-width="1.2">
          <path d="M16 66 l10 -3" /><path d="M96 64 l9 2" /><path d="M24 70 l7 1" /><path d="M88 70 l8 -2" />
        </g>
      </svg>
      <span class="raking-t">{p.text ?? 'Raking the meadow…'}</span>
    </div>
  );
}

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
