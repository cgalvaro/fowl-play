/** The app shell: one scene, one board, screens as panels around them (design §8b.3). */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { effect } from '@preact/signals';
import { parseHash, route, routeId, type Route } from '../app/router';
import { initStage } from '../app/stage';
import { closeDialog, coldOpening, dialog, night, openDialog, reduced, settings, toggleSound, uiSound, unlockAudio } from '../app/store';
import { save } from '../app/save';
import { controlHasKey, screenKeys } from '../app/keys';
import { Logo } from './bits';
import { IconCarton, IconHelp, IconHenhouse, IconMegaphone, IconSettings, IconStats } from './icons';
import { Dialogs, FocusRing, LiveRegion, Toasts } from './overlays';
import { Today } from './screens/Today';
import { Play } from './screens/Play';
import { Henhouse } from './screens/Henhouse';
import { Carton } from './screens/Carton';
import { Stats } from './screens/Stats';
import { Settings } from './screens/Settings';
import { Build } from './screens/Build';
import { Practice } from './screens/Practice';
import { School } from './screens/School';

// first launch → Coop school (not when opening a friend's trap)
if (!save.value.schoolDone && route.value.name === 'today') {
  history.replaceState(null, '', '#/school');
  route.value = parseHash('#/school');
}

effect(() => {
  const el = document.documentElement;
  el.dataset.night = night.value ? '1' : '';
  el.dataset.rm = reduced.value ? '1' : '';
  el.dataset.hc = settings.value.contrast ? '1' : '';
});

function Screen({ r }: { r: Route }) {
  switch (r.name) {
    case 'today': return <Today />;
    case 'play': case 'duel': return <Play r={r} />;
    case 'henhouse': return <Henhouse />;
    case 'carton': return <Carton />;
    case 'stats': return <Stats />;
    case 'settings': return <Settings />;
    case 'build': return <Build />;
    case 'practice': return <Practice />;
    case 'school': return <School />;
  }
}

const NAV: [string, string, (p: { size?: number }) => JSX.Element, Route['name'][]][] = [
  ['Henhouse', '#/henhouse', IconHenhouse, ['henhouse']],
  ['Egg carton', '#/carton', IconCarton, ['carton']],
  ['Stats', '#/stats', IconStats, ['stats']],
  ['Settings', '#/settings', IconSettings, ['settings']],
];

function TopBar() {
  const r = route.value;
  const sound = settings.value.sound;
  return (
    <header class="topbar">
      <a class={`brand ${coldOpening.value ? 'hide' : ''}`} href="#/" aria-label="Fowl Play, today's runaway" onClick={() => uiSound('click')}><Logo /></a>
      <nav class="nav" aria-label="Main">
        {NAV.map(([label, href, Ico, names]) => (
          <a key={href} href={href} class={`nav-b navlink ${names.includes(r.name) ? 'on' : ''}`} aria-current={names.includes(r.name) ? 'page' : undefined} onClick={() => uiSound('click')} title={label}>
            <Ico size={22} /><span class="nl">{label}</span>
          </a>
        ))}
        <button class="nav-b round" aria-label="How to play" title="How to play" onClick={() => openDialog({ kind: 'howto' })}><IconHelp size={22} /></button>
        <button class="nav-b round menu-b" aria-label="Menu" title="Menu (Esc)" onClick={() => openDialog({ kind: 'menu' })}>
          <svg class="ico" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7 H20 M4 12 H20 M4 17 H20" stroke="#2E2418" stroke-width="2.8" stroke-linecap="round" /></svg>
        </button>
        <button class={`nav-b round snd ${sound ? 'on' : ''}`} aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Sound off'} title={sound ? 'Sound on (M)' : 'Sound off (M)'} onClick={toggleSound}>
          <IconMegaphone size={22} on={sound} />
        </button>
      </nav>
    </header>
  );
}

export function App() {
  const appRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    initStage(appRef.current!);
  }, []);

  // screen transitions: the old screen slides 24px and fades, the new one rises in
  const r = route.value;
  const [shown, setShown] = useState<Route>(r);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (routeId(r) === routeId(shown)) { if (r !== shown) setShown(r); return; }
    setLeaving(true);
    const t = window.setTimeout(() => {
      setShown(r);
      setLeaving(false);
      window.scrollTo({ top: 0 });
    }, reduced.value ? 60 : 170);
    return () => clearTimeout(t);
  }, [r]);

  // global keys (design §8, spec §6)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      unlockAudio();
      if (e.key === 'Escape') {
        e.preventDefault();
        if (dialog.value) closeDialog();
        else openDialog({ kind: 'menu' });
        return;
      }
      if (dialog.value || e.ctrlKey || e.metaKey || e.altKey) return;
      if (controlHasKey(e)) return;
      if (e.key === 'm' || e.key === 'M') { toggleSound(); return; }
      if (screenKeys(e)) e.preventDefault();
    };
    const onDown = () => unlockAudio();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, { passive: true });
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, []);

  return (
    <div class="app" ref={appRef}>
      <TopBar />
      <main class={`screens ${leaving ? 'leaving' : ''}`} key={routeId(shown)} id="main">
        <Screen r={shown} />
      </main>
      <Dialogs />
      <Toasts />
      <FocusRing />
      <LiveRegion />
    </div>
  );
}
