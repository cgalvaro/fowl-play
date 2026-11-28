/** A live runaway (the board's own rig) that performs her tell on cue: Henhouse hover (§8b.7). */
import { useEffect, useRef } from 'preact/hooks';
import { Animator, ChickenRig, ease, ticker } from '../render';
import type { ChickenId } from '../engine';
import { reduced } from '../app/store';

async function hopInPlace(A: Animator, rig: ChickenRig, apex: number) {
  rig.bobWeight = 0;
  await A.tween(70, (k) => { rig.sx = 1 + 0.1 * k; rig.sy = 1 - 0.12 * k; }, ease.outQuad);
  rig.legs = 'tuck';
  await A.tween(240, (k) => { rig.lift = apex * 4 * k * (1 - k); rig.sx = 1.1 - 0.1 * Math.min(1, k * 3); rig.sy = 0.88 + 0.12 * Math.min(1, k * 3); rig.wingNear = 24 * Math.sin(k * Math.PI); }, ease.linear);
  rig.lift = 0; rig.legs = 'stand'; rig.wingNear = 0;
  await A.tween(90, (k) => { rig.sx = 1 + 0.15 * k; rig.sy = 1 - 0.15 * k; }, ease.outQuad);
  await A.tween(80, (k) => { rig.sx = 1.15 - 0.15 * k; rig.sy = 0.85 + 0.15 * k; }, ease.outBack);
  rig.bobWeight = 1;
}

/** One performance of her behavioural tell (design §2). */
async function tell(id: ChickenId, A: Animator, rig: ChickenRig) {
  if (id === 'clucky') {
    rig.headFlip = true; rig.tension = 2;
    await A.tween(140, (k) => (rig.headRot = -8 * k), ease.outBack);
    await A.wait(700);
    rig.headFlip = false; rig.tension = 0;
    await A.tween(140, (k) => (rig.headRot = -8 * (1 - k)), ease.outQuad);
  } else if (id === 'dottie') {
    await A.tween(260, (k) => (rig.cloudX = -8 * k), ease.outQuad);
    await hopInPlace(A, rig, 12);
    await A.tween(600, (k) => (rig.cloudX = -8 * (1 - k)), ease.inOutSine);
  } else if (id === 'pip') {
    rig.speedReady = true;
    await A.wait(300);
    await hopInPlace(A, rig, 10); await A.wait(40); await hopInPlace(A, rig, 10);
    rig.speedReady = false;
  } else if (id === 'henrietta') {
    rig.flip = -1; rig.sx = 0.9;
    await A.tween(160, (k) => { rig.headRot = -14 * k; rig.sx = 0.9 + 0.1 * k; rig.tailFluff = 1 + 0.12 * k; }, ease.outBack);
    await A.wait(700);
    rig.flip = 1; rig.sx = 0.9;
    await A.tween(160, (k) => { rig.headRot = -14 * (1 - k); rig.sx = 0.9 + 0.1 * k; rig.tailFluff = 1.12 - 0.12 * k; }, ease.outQuad);
  } else if (id === 'gerty') {
    rig.hungry = true;
    for (let i = 0; i < 3; i++) { await A.tween(60, (k) => (rig.headRot = 16 + 30 * k), ease.inQuad); await A.tween(80, (k) => (rig.headRot = 46 - 30 * k), ease.outQuad); }
    rig.headRot = 0; rig.hungry = false;
  } else if (id === 'nugget') {
    rig.legs = 'tuck';
    await A.tween(640, (k) => { const f = Math.max(0, Math.sin(k * Math.PI * 6)); rig.wingNear = 80 * f; rig.wingFar = 60 * f; rig.lift = 7 * Math.sin(k * Math.PI); }, ease.linear);
    rig.wingNear = 0; rig.wingFar = 0; rig.lift = 0; rig.legs = 'stand';
  } else {
    await A.tween(140, (k) => { rig.headRot = -26 * k; rig.beak = 26 * k; rig.tailFluff = 1 + 0.15 * k; }, ease.outBack);
    await A.tween(420, (k) => (rig.headRot = -26 + Math.sin(k * Math.PI * 8) * 3), ease.linear);
    await A.tween(140, (k) => { rig.headRot = -26 * (1 - k); rig.beak = 26 * (1 - k); rig.tailFluff = 1.15 - 0.15 * k; }, ease.outQuad);
  }
}

export function LiveHen(p: { id: ChickenId; play: number; class?: string }) {
  const g = useRef<SVGGElement>(null);
  const st = useRef<{ rig: ChickenRig; A: Animator; busy: boolean } | null>(null);
  useEffect(() => {
    const rig = new ChickenRig(p.id);
    rig.setPos(0, 10);
    rig.scale = 1.25;
    g.current!.appendChild(rig.root);
    const A = new Animator();
    const stop = ticker.add((_n, dt) => { rig.reduced = reduced.value; A.reduced = reduced.value; rig.tick(dt); });
    st.current = { rig, A, busy: false };
    return () => { stop(); A.destroy(); rig.root.remove(); st.current = null; };
  }, [p.id]);
  useEffect(() => {
    const s = st.current;
    if (!p.play || !s || s.busy || reduced.value) return;
    s.busy = true;
    void tell(p.id, s.A, s.rig).finally(() => { if (st.current === s) s.busy = false; });
  }, [p.play]);
  return (
    <svg class={`livehen ${p.class ?? ''}`} viewBox="-40 -56 80 74" aria-hidden="true">
      <g ref={g} />
    </svg>
  );
}
