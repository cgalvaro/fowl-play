/** Settings (design §6.11). Every control is themed. */
import { useLayoutEffect } from 'preact/hooks';
import { resetAll, update } from '../../app/save';
import { setBoardMode } from '../../app/stage';
import { ensureBoardShown } from '../../app/session';
import { openDialog, setSetting, settings, toast, uiSound, unlockAudio } from '../../app/store';
import { go } from '../../app/router';
import { current } from '../../app/session';
import { Segmented, Slider, Toggle } from '../bits';
import { IconMegaphone } from '../icons';
import { useSlot } from '../hooks';

export function Settings() {
  const slot = useSlot();
  useLayoutEffect(() => { setBoardMode({ interactive: false }); void ensureBoardShown(); }, []);
  const s = settings.value;
  return (
    <section class="screen meta settings-screen">
      <div class="meta-main narrow">
        <header class="meta-head rise" style="--i:0"><h1>Settings</h1><p>Tune the farm to your liking.</p></header>
        <div class="panel set-card rise" style="--i:1">
          <h2>Sound</h2>
          <Toggle label="Sound" hint="Off by default. M toggles it anywhere." checked={s.sound} onChange={(v) => { unlockAudio(); setSetting('sound', v); }} />
          <Slider label="Sound effects" value={s.sfx} disabled={!s.sound} onInput={(v) => setSetting('sfx', v)} />
          <Slider label="Ambience" value={s.amb} disabled={!s.sound} onInput={(v) => setSetting('amb', v)} />
          {!s.sound && <p class="set-note"><IconMegaphone size={18} on={false} /> Sound is off. The sliders wake up when you turn it on.</p>}
        </div>
        <div class="panel set-card rise" style="--i:2">
          <h2>Look and feel</h2>
          <Segmented name="theme" label="Theme" value={s.theme} options={[['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']]} onChange={(v) => setSetting('theme', v)} />
          <Segmented name="motion" label="Reduced motion" value={s.motion} options={[['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]} onChange={(v) => setSetting('motion', v)} />
          <Toggle label="Cell coordinates" hint="Label columns A–K and rows 1–11." checked={s.coords} onChange={(v) => setSetting('coords', v)} />
          <Toggle label="High contrast" hint="Thicker outlines on every cell." checked={s.contrast} onChange={(v) => setSetting('contrast', v)} />
        </div>
        <div class="panel set-card rise" style="--i:3">
          <h2>The farm</h2>
          <div class="set-row">
            <span class="tl"><b>Coop school</b><small>Three tiny lessons, all over again.</small></span>
            <button class="btn straw sm" onClick={() => { uiSound('click'); go('#/school'); }}>Replay school</button>
          </div>
          <div class="set-row">
            <span class="tl"><b>Reset everything</b><small>Eggs, streak, ribbons and settings. Gone for good.</small></span>
            <button class="btn sm danger" onClick={() => openDialog({
              kind: 'confirm', title: 'Reset all data?', yes: 'Yes, reset it',
              body: 'Every egg, streak, ribbon and setting goes back to zero. This can’t be undone.',
              onYes: () => { resetAll(); current.value = null; update(() => {}); toast('Fresh straw everywhere. Welcome back to the farm!'); go('#/school'); },
            })}>Reset data</button>
          </div>
        </div>
      </div>
      <div class="slot-col park"><div class="board-slot" ref={slot.ref} /></div>
    </section>
  );
}
