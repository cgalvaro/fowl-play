/**
 * Animated chicken rig. Parts are mutated with transforms only (no rebuilds).
 * Coordinates: rig origin = her feet on the ground, board units.
 */
import type { ChickenId } from '../engine/types';
import { henMarkup, statePose, headTransform, HEAD_PIVOT, WING_PIVOT, TAIL_PIVOT, BEAK_PIVOT } from '../art/chicken';
import { P } from '../art/palette';

const SVGNS = 'http://www.w3.org/2000/svg';
export const HEN_SCALE = 1.62;

export type Tension = 0 | 1 | 2 | 3; // 0 calm, 1 brisk (dist 3), 2 panic (dist 2), 3 lean (dist 1)

export class ChickenRig {
  readonly root: SVGGElement;
  readonly id: ChickenId;
  // public animatable state
  x = 0; y = 0;
  lift = 0;           // px up
  sx = 1; sy = 1;     // squash
  rot = 0;            // body tilt (deg, facing space)
  flip = 1;           // 1 right, -1 left
  headRot = 0; headFlip = false;
  wingNear = 0; wingFar = 0;
  beak = 0;
  tail = 0; tailFluff = 1;
  shadowK = 1;
  opacity = 1;
  scale = HEN_SCALE;
  bobWeight = 1;      // 0 while acting
  eyesClosed = false;
  legs: 'stand' | 'tuck' | 'none' = 'stand';
  cloudX = 0;         // dottie's cloud drift
  sitting = 0;        // 0..1 lowers body (nest / munch)
  tension: Tension = 0;
  leanVec = { x: 0, y: 0 };
  reduced = false;
  /** personality idles */
  hungry = false; speedReady = false; practiceFlaps = false;
  onFeather?: (x: number, y: number) => void;

  private shadow: SVGEllipseElement;
  private flipG: SVGGElement;
  private liftG: SVGGElement;
  private squashG: SVGGElement;
  private bobG: SVGGElement;
  private henG: SVGGElement;
  private headO: SVGGElement; private headF: SVGGElement;
  private wN: SVGGElement; private wF: SVGGElement; private tailG: SVGGElement;
  private beakLo: SVGGElement; private eye: SVGGElement; private eyeShut: SVGElement;
  private legsS: SVGGElement; private legsT: SVGGElement;
  private sweat: SVGGElement | null; private cloud: SVGGElement | null; private tails: SVGGElement | null;
  private glint: SVGGElement | null; private drool: SVGGElement | null;
  private speed: SVGGElement;
  private t = Math.random() * 3000;
  private nextBlink = 1500 + Math.random() * 2000;
  private blinkUntil = 0;
  private nextTwitch = 800;
  private twitch = 0;
  private nextFlap = 2600;
  private flapT = -1;
  private glintT = -1;
  private nextGlint = 2500;

  constructor(id: ChickenId) {
    this.id = id;
    const g = (cls?: string) => { const e = document.createElementNS(SVGNS, 'g') as SVGGElement; if (cls) e.setAttribute('class', cls); return e; };
    this.root = g('rig');
    this.root.style.pointerEvents = 'none';
    this.shadow = document.createElementNS(SVGNS, 'ellipse') as SVGEllipseElement;
    this.shadow.setAttribute('rx', '14'); this.shadow.setAttribute('ry', '3.8');
    this.shadow.setAttribute('fill', P.ink); this.shadow.setAttribute('opacity', '.2');
    this.flipG = g(); this.liftG = g(); this.squashG = g(); this.bobG = g(); this.henG = g();
    this.henG.setAttribute('transform', 'translate(0 -17.4)');
    this.henG.innerHTML = henMarkup(id, statePose('idle'));
    this.speed = g('speedlines');
    this.speed.innerHTML = `<g stroke="${P.ink}" stroke-width="2.4" stroke-linecap="round"><path d="M-31 -30 h-12"/><path d="M-34 -21 h-18"/><path d="M-33 -12 h-14"/><path d="M-30 -4 h-9"/></g>`;
    this.speed.setAttribute('opacity', '0');
    this.root.append(this.shadow, this.flipG);
    this.flipG.append(this.liftG); this.liftG.append(this.squashG); this.squashG.append(this.bobG);
    this.bobG.append(this.speed, this.henG);
    const q = <T extends Element>(s: string) => this.henG.querySelector(s) as T;
    this.headO = q('.h-headO'); this.headF = q('.h-headF');
    this.wN = q('.h-wing'); this.wF = q('.h-wingfar'); this.tailG = q('.h-tail');
    this.beakLo = q('.h-beaklo'); this.eye = q('.h-eye'); this.eyeShut = q('.h-eyeshut');
    this.legsS = q('.h-legs'); this.legsT = q('.h-legs-tuck');
    this.sweat = q('.acc-sweat'); this.cloud = q('.acc-cloud'); this.tails = q('.acc-tails');
    this.glint = q('.acc-glint'); this.drool = q('.acc-drool');
    this.render();
  }

  setPos(x: number, y: number) { this.x = x; this.y = y; }

  tick(dt: number) {
    this.t += dt;
    const t = this.t;
    // blink
    if (!this.reduced && t > this.nextBlink) { this.blinkUntil = t + 80; this.nextBlink = t + 2500 + Math.random() * 2500; }
    // panic wing twitch + loose feathers
    if (this.tension >= 2 && !this.reduced) {
      if (t > this.nextTwitch) { this.twitch = 1; this.nextTwitch = t + 380 + Math.random() * 700; if (Math.random() < 0.28) this.onFeather?.(this.x - 6 * this.flip, this.y - 22); }
      this.twitch = Math.max(0, this.twitch - dt / 120);
    } else this.twitch = 0;
    // nugget practice flaps
    if (this.practiceFlaps && !this.reduced && this.bobWeight > 0.9) {
      if (this.flapT < 0 && t > this.nextFlap) { this.flapT = 0; this.nextFlap = t + 3200 + Math.random() * 2400; }
    }
    if (this.flapT >= 0) { this.flapT += dt; if (this.flapT > 560) this.flapT = -1; }
    // henrietta glint
    if (this.glint && !this.reduced) {
      if (this.glintT < 0 && t > this.nextGlint) { this.glintT = 0; this.nextGlint = t + 2600 + Math.random() * 2000; }
      if (this.glintT >= 0) { this.glintT += dt; if (this.glintT > 420) this.glintT = -1; }
    }
    this.render();
  }

  render() {
    const t = this.t, red = this.reduced;
    const speedMul = this.tension === 1 ? 1.4 : this.tension >= 2 ? 1.9 : 1;
    const ph = red ? 0 : (t * speedMul) / 2400;
    const b = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
    const w = this.bobWeight * (red ? 0 : 1);
    let bobY = -4 * b * w * (this.sitting > 0.5 ? 0.35 : 1);
    let bobR = -3 * b * w;
    // tension posture
    let crouch = 0, lean = 0;
    if (this.tension >= 2) crouch = 0.06;
    if (this.tension === 3) lean = 9 * Math.sign(this.leanVec.x * this.flip || 1);
    const pf = this.flapT >= 0 ? Math.sin((this.flapT / 560) * Math.PI * 3) : 0;
    const fl = this.flapT >= 0 ? Math.abs(pf) : 0;
    if (this.flapT >= 0) bobY -= 3 * fl;
    const sitDrop = this.sitting * 6;
    const spRot = this.speedReady && !red ? -6 : 0;
    const crouchSp = this.speedReady && !red ? 0.05 : 0;
    const sy = this.sy * (1 - crouch * w - crouchSp);
    const sx = this.sx * (1 + crouch * 0.5 * w + crouchSp * 0.6);

    this.root.setAttribute('transform', `translate(${this.x.toFixed(2)} ${this.y.toFixed(2)}) scale(${this.scale})`);
    if (this.opacity !== 1) this.root.setAttribute('opacity', this.opacity.toFixed(3)); else this.root.removeAttribute('opacity');
    const sk = this.shadowK * (1 - Math.min(0.4, this.lift / 40));
    this.shadow.setAttribute('transform', `scale(${(sk * (1 + this.sitting * 0.25)).toFixed(3)} ${sk.toFixed(3)})`);
    this.shadow.setAttribute('opacity', (0.2 * Math.max(0.35, sk) * this.opacity).toFixed(3));
    this.flipG.setAttribute('transform', `scale(${this.flip} 1)`);
    this.liftG.setAttribute('transform', `translate(0 ${(-this.lift / this.scale + sitDrop).toFixed(2)}) rotate(${(this.rot + lean + spRot).toFixed(2)})`);
    this.squashG.setAttribute('transform', `scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
    this.bobG.setAttribute('transform', `translate(0 ${bobY.toFixed(2)}) rotate(${bobR.toFixed(2)})`);

    const ht = headTransform(this.headRot + (this.tension === 3 ? 6 : 0), this.headFlip);
    this.headO.setAttribute('transform', ht); this.headF.setAttribute('transform', ht);
    const tw = this.twitch * 22;
    this.wN.setAttribute('transform', `rotate(${(this.wingNear + tw + fl * 95).toFixed(1)} ${WING_PIVOT.x} ${WING_PIVOT.y})`);
    this.wF.setAttribute('transform', `rotate(${(this.wingFar + tw * 0.8 + fl * 80).toFixed(1)} ${WING_PIVOT.x} ${WING_PIVOT.y})`);
    const fluff = this.tailFluff * (this.tension === 3 ? 1.18 : 1);
    this.tailG.setAttribute('transform', `translate(${TAIL_PIVOT.x} ${TAIL_PIVOT.y}) scale(${fluff.toFixed(3)}) rotate(${(this.tail + (this.tension === 3 ? -10 + Math.sin(t / 60) * 3 : 0)).toFixed(1)}) translate(${-TAIL_PIVOT.x} ${-TAIL_PIVOT.y})`);
    this.beakLo.setAttribute('transform', `rotate(${this.beak.toFixed(1)} ${BEAK_PIVOT.x} ${BEAK_PIVOT.y})`);
    const closed = this.eyesClosed || t < this.blinkUntil;
    this.eye.style.display = closed ? 'none' : '';
    this.eyeShut.style.display = closed ? '' : 'none';
    const legs = this.flapT >= 0 && fl > 0.3 ? 'tuck' : this.legs;
    this.legsS.style.display = legs === 'stand' ? '' : 'none';
    this.legsT.style.display = legs === 'tuck' ? '' : 'none';
    // accessories
    if (this.sweat) {
      const wob = red ? 0 : Math.sin(t / (this.tension >= 2 ? 90 : 220)) * (this.tension >= 2 ? 16 : 8);
      this.sweat.setAttribute('transform', `translate(20 -21) rotate(${wob.toFixed(1)} 0 -4)`);
    }
    if (this.cloud) {
      const cb = red ? 0 : Math.sin(t / 700) * 1.6;
      this.cloud.setAttribute('transform', `translate(${(this.cloudX * this.flip).toFixed(2)} ${cb.toFixed(2)})`);
    }
    if (this.tails) {
      const f = red ? 0 : Math.sin(t / (this.speedReady ? 50 : 140)) * (this.speedReady ? 12 : 6);
      this.tails.setAttribute('transform', `rotate(${f.toFixed(1)} 5 -16)`);
    }
    if (this.glint) {
      const g = this.glintT >= 0 ? Math.sin((this.glintT / 420) * Math.PI) : 0;
      this.glint.setAttribute('transform', `translate(11.8 -15.4) scale(${(1 + g * 1.4).toFixed(2)}) translate(-11.8 15.4)`);
    }
    if (this.drool) {
      const d = this.hungry ? 0.5 + 0.5 * Math.sin(t / 400) : 0;
      this.drool.setAttribute('opacity', (this.hungry ? 1 : 0).toString());
      this.drool.setAttribute('transform', `translate(0 ${(d * 2.4).toFixed(2)}) scale(1 ${(1 + d * 0.5).toFixed(2)})`);
    }
    this.speed.setAttribute('opacity', this.speedReady && !red ? (0.55 + 0.45 * Math.sin(t / 90)).toFixed(2) : '0');
  }

  /** Face toward a board-space point (sets flip; head tilts up/down). */
  faceToward(dx: number, dy: number) {
    if (Math.abs(dx) > 0.5) this.flip = dx < 0 ? -1 : 1;
    this.headFlip = false;
    this.headRot = Math.max(-20, Math.min(22, (dy / (Math.abs(dx) + 20)) * 28));
  }

  headPivotWorld() {
    return { x: this.x + (HEAD_PIVOT.x * this.flip) * this.scale, y: this.y - (17.4 - HEAD_PIVOT.y) * this.scale };
  }
}
