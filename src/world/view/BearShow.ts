import { CircleGeometry, CylinderGeometry, Group, MathUtils, type Object3D, Quaternion, RingGeometry, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { BEAT, bearGuests, callAt, join, PLAYER, stageOf, STEP } from '../guide/bear';
import type { FestPlace } from '../guide/fests';
import type { RoofGuest } from '../people/roofGuests';
import { copies, type Copies, part, whole } from './city/LifeShape';
import { LEVELS, partyLooks } from './city/RoofParties';
import type { Shared } from './city/shared';
import { uStill } from './city/shared';
import { block, Kit, ramp, rgb, write } from './EggKit';
import { type Bear, type BearPiece, dressBear } from './FestLook';

type Spot = { x: number; y: number; z: number };
/** Seconds: it falls from the sky before it begins, one move turns into the next, how long it is glad after it was won, and when it wakes up again and leaves if it was not. */
const FALL = 1.4, TURN = 0.55, GLAD = 6.4, SLEEPS = 6.6;
/** Metres up to which the bear itself is there, from which on the plain one is enough, and up to which people stand around it. */
const SEEN = 260, PLAIN = 40, CROWD = 130;
/** Notes in the air at most. */
const NOTES = 72;

/**
 * How it stands, as numbers that can be mixed: the hips (x, y, z in metres from their place, and turned about x, y, z), the chest, the head, the jaw; where the hands are, in metres from the
 * shoulders and as seen from the chest, first the left one (x away from the body for both); and how far the feet are from their places (x, y, z).
 */
type Pose = number[];
const HIPS = 0, CHEST = 6, HEAD = 9, JAW = 12, HANDS = 13, FEET = 19;
const TAU = Math.PI * 2, wave = (b: number) => Math.sin(b * Math.PI), hit = (b: number) => Math.abs(Math.sin(b * Math.PI));
/** `b`: beats of the music, `u`: seconds of this move. */
const POSES: Readonly<Record<string, (b: number, u: number) => Pose>> = {
  /** shifts from one leg to the other and nods */
  wait: (b) => { const s = wave(b / 2); return [s * 0.07, -0.05 - 0.05 * hit(b), 0, 0.02, s * 0.08, -s * 0.05, 0.04, -s * 0.1, s * 0.07, 0.1 * hit(b) - 0.03, 0, s * 0.06, 0, 0.32, -0.76, 0.32 + 0.1 * s, 0.32, -0.76, 0.32 - 0.1 * s, 0, 0, 0, 0, 0, 0]; },
  /** the right arm goes to and fro high above the head, the other hand is at the hip */
  wave: (b) => { const s = wave(b / 2); return [s * 0.1, -0.07 - 0.05 * hit(b), 0, 0, 0, -s * 0.09, 0, -0.12, s * 0.16, -0.06, 0.1, s * 0.12, 0.16, 0.3, -0.62, 0.22, 0.42 - 0.34 * s, 0.86 - 0.08 * Math.abs(s), 0.14, 0, 0, 0, 0, 0, 0]; },
  /** holds its belly and shakes with laughing */
  laugh: (_, u) => { const s = Math.sin(u * 19), n = Math.sin(u * 2.6); return [0, -0.12 - 0.035 * s, -0.05, -0.12 + 0.03 * s, 0, n * 0.04, -0.14 + 0.16 * n + 0.05 * s, 0, n * 0.05, -0.32 + 0.14 * n + 0.07 * s, 0, n * 0.12, 0.34 + 0.12 * s, -0.12, -0.72, 0.86, -0.12, -0.78, 0.84, 0.1, 0, 0, 0.1, 0, 0]; },
  /** steps to the side, swings its hips and pulls its arms along; every eighth beat it goes round once */
  salsa: (b) => {
    const s = wave(b), k = wave(b / 2), left = Math.max(0, wave(b)), right = Math.max(0, -wave(b));
    return [k * 0.2, -0.09 - 0.05 * hit(b), 0, 0.02, s * 0.32, -k * 0.15, 0.05, -s * 0.5, k * 0.2, -0.04, s * 0.22, -k * 0.12, 0.1, 0.34 + 0.1 * k, -0.3 + 0.18 * s, 0.6 + 0.16 * s, 0.34 - 0.1 * k, -0.3 - 0.18 * s, 0.6 - 0.16 * s, 0.14 + 0.1 * k, left * 0.17, 0.12 * s, 0.14 - 0.1 * k, right * 0.17, -0.12 * s];
  },
  /** both arms up and bent, deep in the knees, and once to each side */
  strong: (b) => { const p = hit(b) ** 2, k = Math.max(-1, Math.min(1, 2.4 * wave(b / 4))); return [k * 0.08, -0.2 + 0.07 * p, 0, 0, k * 0.22, 0, -0.05 - 0.05 * p, k * 0.32, 0, 0.02, k * 0.35, 0, 0.12 * p, 0.46 - 0.05 * p, 0.42 + 0.08 * p, 0.12, 0.46 - 0.05 * p, 0.42 + 0.08 * p, 0.12, 0.2, 0, 0, 0.2, 0, 0]; },
  /** arms up, and it jumps for joy */
  glad: (b) => { const s = wave(b), up = hit(b); return [0, -0.16 + 0.42 * up, 0, 0, 0, s * 0.05, -0.08, 0, s * 0.08, -0.22, 0, s * 0.1, 0.4, 0.36 + 0.12 * s, 0.86, 0.12, 0.36 - 0.12 * s, 0.86, 0.12, 0.08, 0.34 * up, 0, 0.08, 0.34 * up, 0]; },
  /** stretches and yawns */
  yawn: (_, u) => { const k = ramp(u, 0, 0.9); return [0, -0.02, 0, -0.06 * k, 0, 0, -0.16 * k, 0, 0, -0.3 * k, 0, 0, 0.55 * k, 0.62, 0.3 + 0.5 * k, -0.05, 0.4, 0.05, 0.5, 0, 0, 0, 0, 0, 0]; },
  /** sits there with its legs stretched out and sleeps */
  sleep: (_, u) => { const s = Math.sin(u * 1.7); return [0, -0.6, -0.3, -0.1, 0, 0.05, 0.12 + 0.03 * s, 0, 0.06, 0.42 + 0.05 * s, 0, 0.14, 0.05 + 0.05 * s, 0.1, -0.86, 0.42, 0.1, -0.86, 0.42, 0.1, 0.03, 0.52, 0.1, 0.03, 0.52]; },
};
const mix = (a: Pose, b: Pose, k: number): Pose => a.map((v, i) => v + (b[i] - v) * k);

/** Two bones that reach from `from` to `to` and bend towards `pole`. Everything as seen from what the first one hangs on; the bones as they lie in the file. */
const V = () => new Vector3(), way = V(), side = V(), knee = V(), one = V(), two = V(), back = new Quaternion();
function reach(a: Group, b: Group, bone1: Vector3, bone2: Vector3, from: Vector3, to: Vector3, pole: Vector3): void {
  const l1 = bone1.length(), l2 = bone2.length(); way.subVectors(to, from); const d = MathUtils.clamp(way.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998); way.normalize();
  side.copy(pole).addScaledVector(way, -pole.dot(way)).normalize(); const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  knee.copy(way).multiplyScalar(along).addScaledVector(side, out); a.quaternion.setFromUnitVectors(one.copy(bone1).normalize(), two.copy(knee).normalize());
  way.multiplyScalar(d).sub(knee).normalize(); b.quaternion.setFromUnitVectors(one.copy(bone2).normalize(), way.applyQuaternion(back.copy(a.quaternion).invert()));
}

/** The bear on its cassette player, the light around it and the people who came to see it. Which move is on follows from the clock (guide/bear.ts). */
export class BearShow {
  readonly at: Spot; private readonly yaw: number;
  private readonly kit: Kit; private readonly d = new Disposer(); private readonly root = new Group();
  private readonly light: Copies; private readonly mark: ReturnType<Kit['clear']>; private readonly halo: ReturnType<Kit['halo']>; private readonly lamps: Group; private readonly notes: ReturnType<Kit['swarm']>;
  private readonly fly: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; to: boolean; own: number }[] = [];
  private bear: Bear | null = null; private asked = false; private gone = false; private kick = 0; private full = 0; private rest: { from: Record<BearPiece, Vector3> } | null = null;
  /** those who stand around it, once somebody is near enough to see them */
  guests: RoofGuest[] = [];
  /** it stands there: the music plays, and nobody walks through it */
  on = false;

  constructor(world: Object3D, private readonly shared: Shared, private readonly ground: Ground, private readonly fest: { n: number; place: FestPlace }) {
    const { d, root } = this, fine = shared.q.id !== 'LOW', kit = (this.kit = new Kit(fine)), { x, z, yaw } = stageOf(fest.place), { beams, near } = LEVELS[shared.q.id], { uTime, uGlow, uHaze } = shared.uniforms; this.at = { x, y: ground.height(x, z) ?? 1, z }; this.yaw = yaw;
    // four lamps on the ground behind it, the others on the ends of the player
    const from = [[-3.3, 0.24, -1.5], [3.3, 0.24, -1.5], [-1.5, 0.24, -2.1], [1.5, 0.24, -2.1], [-2.5, 1.95, -0.3], [2.5, 1.95, -0.3], [-3.6, 0.24, 0.4], [3.6, 0.24, 0.4]].slice(0, beams), dark = rgb('#0b0b12');
    const { light } = partyLooks(d, { uTime, uGlow, uHaze, uCalm: this.dark }, [{ id: 'bear', title: 'Da steppt der Bär', line: '', x, y: 0, z, turn: 0, foot: { x, z } }], 0.1);
    this.light = copies(d.add(whole([...from.map(([a, b, c], i) => part(new CylinderGeometry(2.6, 0.1, 80, 14, 6, true).translate(0, 40, 0), [a, b, c], 1, i)), part(new CircleGeometry(6.4, 40).rotateX(-Math.PI / 2).translate(0, 0.1, 0), [1, 1, 1], 2)])), light, 1); d.add(this.light.mesh.geometry); this.light.mesh.renderOrder = 13;
    this.light.data.set([x, this.at.y, z, yaw, 0, 0, 0.88, 0.52]); this.light.show(1); this.lamps = kit.joint(0, 0, 0); kit.solid(from.filter(([, b]) => b < 1).flatMap(([a, , c]) => [part(block(0.34, 0.12, 0.34, a, 0, c), dark), part(new CylinderGeometry(0.13, 0.17, 0.16, 14).translate(a, 0.18, c), dark), part(new CylinderGeometry(0.1, 0.1, 0.02, 14).translate(a, 0.26, c), rgb('#ff5fc8'), 2.2)]), this.lamps);
    kit.shade(7.2, 3.4); this.mark = kit.clear(new RingGeometry(3.3, 3.65, 64).rotateX(-Math.PI / 2).translate(0, 0.1, 0), '#ff4fb8', 1); this.halo = kit.halo('#ff7a3c', 9, 0, 3.4, 0); this.halo.at.material.depthTest = false;
    this.notes = kit.swarm(NOTES, 0.42, 0.42, (c, w, h) => { c.clearRect(0, 0, w, h); write(c, '♪', w / 2, h * 0.54, h * 1.05, w, '#ffe08a', 900); }, 1.5); (this.notes.mesh.material as { alphaTest: number }).alphaTest = 0.5;
    this.stands = [{ ring: this.ring(8, 3, 9.5), base: this.at.y - 0.3, top: this.at.y + 2.5 }]; kit.group.position.set(x, this.at.y, z); kit.group.rotation.y = yaw; root.userData.layer = true; root.add(kit.group, this.light.mesh); world.add(root); this.near = near;
  }
  private readonly near: number;
  /** how much of the light around it is out */
  private readonly dark = { value: 1 };

  /** Somebody has done what it did: its notes fly to it. */
  cheer(from: Spot | null, n = 9): void {
    this.kick = 1; const c = Math.cos(this.yaw), s = Math.sin(this.yaw), dx = from ? from.x - this.at.x : 0, dz = from ? from.z - this.at.z : 0, at = from ? { x: dx * c - dz * s, y: from.y - this.at.y + 1.7, z: dx * s + dz * c } : { x: 0, y: 4, z: 0.6 };
    for (let i = 0; i < n && this.fly.length < NOTES; i++) { const a = Math.random() * TAU, out = from ? 0.7 : 1.5 + Math.random() * 3.4; this.fly.push({ ...at, vx: Math.cos(a) * out, vy: from ? 1.4 + Math.random() * 1.2 : 3 + Math.random() * 4, vz: Math.sin(a) * out, age: -i * (from ? 0.05 : 0.09), to: !!from, own: Math.random() }); }
  }

  /** `t`: seconds since it has begun; `won`: when it was full; `last`: how long it goes on; `full`: how much of it is done; `me`: the player; `away`: metres to them. */
  update(dt: number, t: number, won: number | null, last: number, full: number, me: Spot, away: number): void {
    const { kit, at, yaw, shared } = this, u = won === null ? -1 : t - won, lost = won === null && t > last ? t - last : -1, calm = uStill.value, dim = 1 - shared.uniforms.uCalm.value, beats = (shared.uniforms.uTime.value * BEAT) / 60;
    kit.time.value += dt; this.kick = Math.max(0, this.kick - dt / 0.6); this.full = MathUtils.damp(this.full, u >= 0 ? 1.1 : full, 5, dt);
    // it falls from the sky, and takes off again
    const off = u >= 0 ? u - GLAD : lost - SLEEPS, fall = t < 0 ? 46 * (1 - Math.max(0, 1 + t / FALL) ** 2) : 0, up = off > 0 ? 14 * off * off : 0, y = fall + up, there = t > -FALL && up < 110; this.on = t > 0 && off < 0;
    const sleep = lost >= 0 ? ramp(lost, 1.5, 2.4) * (1 - ramp(lost, SLEEPS - 0.9, SLEEPS - 0.3)) : 0, party = dim * (t < 0 ? 0.5 * ramp(t, -60, -50) : u >= 0 ? 1.25 * (1 - ramp(off, 0.2, 1.4)) : lost >= 0 ? 1 - ramp(lost, 0.3, 1.5) : 0.8);
    this.light.mesh.visible = party > 0.02; this.dark.value = 1 - party;
    this.mark.visible = t < 0; const beat = calm ? 0.5 : Math.sin(beats * Math.PI) ** 2; this.mark.scale.setScalar(1 + 0.06 * beat); this.mark.material.color.setRGB(1.2 * (0.6 + 0.6 * beat), 0.25, 0.75);
    this.lamps.visible = this.lamps.parent !== null && away < this.near; this.halo.at.position.y = 3.4 + y; this.halo.power(there ? dim * (0.05 + 0.1 * this.full + 0.45 * this.kick) * (0.3 + 0.7 * MathUtils.smoothstep(away, 5, 16)) : 0);
    this.tunes(dt); if (!this.bear && !this.asked && away < SEEN) this.dress();
    if (away < CROWD && !this.guests.length) this.guests = bearGuests(this.fest.place, { LOW: 8, MEDIUM: 16, HIGH: 24, ULTRA: 30 }[shared.q.id], shared.q.id === 'LOW' ? 4 : 12, (gx, gz) => this.free(gx, gz)); else if (away > CROWD + 20 && this.guests.length) this.guests = [];
    if (this.guests.length) join(this.guests, this.fest, t, won, last, me.x, me.y, me.z);
    const { bear, rest } = this; if (!bear || !rest) return; bear.root.visible = there; if (!there) return;
    const call = callAt(this.fest, Math.min(last, t)), was = call.round ? POSES[callAt(this.fest, (call.round - 1) * STEP).move.clip] : POSES.wait, land = t >= 0 ? Math.exp(-t * 6) * Math.cos(t * 17) : 0;
    // on the first beat of a round it is already in the new move
    let p: Pose = t < 0 ? POSES.glad(0.5, 0) : mix(was(beats, STEP + call.into), POSES[call.move.clip](beats, call.into), ramp(call.into, 0, TURN));
    if (t < 2.2 && t >= 0 && !call.round) p = mix(POSES.wait(beats, t), p, ramp(t, 0.9, 1.5));
    if (u >= 0) p = mix(p, POSES.glad(beats, u), ramp(u, 0, 0.4)); if (lost >= 0) { p = mix(p, POSES.yawn(beats, lost), ramp(lost, 0, 0.5)); p = mix(p, POSES.sleep(beats, lost), sleep); }
    const spin = u >= 0 ? (ramp(u, 1.2, 2.4) + ramp(u, 3.8, 5)) * TAU : call.move.clip === 'salsa' && lost < 0 ? ramp(call.into, 3.6, 4.8) * TAU : 0;
    bear.root.position.set(at.x, at.y + y, at.z); bear.root.rotation.set(0, yaw + (off > 0 ? off * off * 2.5 : 0), 0); bear.root.scale.set(1 + 0.05 * land, 1 - 0.14 * land, 1 + 0.05 * land);
    this.stand(bear, rest.from, p, calm ? 0.3 : 1, spin, me);
    const { joints: j, state } = bear, thump = 1 + 0.5 * (1 - calm) * Math.exp(-(beats % 1) * 5) * (1 - sleep); j.coneL.scale.z = j.coneR.scale.z = thump; j.reelL.rotation.z = j.reelR.rotation.z = -kit.time.value * (1 - sleep) * 2.4;
    state.uFull.value = this.full; state.uKick.value = this.kick; state.uGlad.value = MathUtils.damp(state.uGlad.value, u >= 0 || this.kick > 0.2 || call.move.clip === 'laugh' ? 1 : 0, 14, dt) * (1 - sleep); state.uSleep.value = sleep; state.uBeat.value = beats % 1024;
    state.uCall.value = t >= 0 && u < 0 && lost < 0 ? call.which : -1; state.uLeft.value = 1 - call.into / STEP; bear.far(away > PLAIN); state.uMid.value.set(at.x, at.y + y + 2.6, at.z);
  }

  /** Puts every bone where the pose wants it. `calm`: how much of it moves at all. */
  private readonly hand = V(); private readonly pole = V(); private readonly foot = V(); private readonly hip = V(); private readonly look = V(); private readonly turned = new Quaternion(); private readonly flat = new Quaternion();
  private stand({ joints: j }: Bear, r: Record<BearPiece, Vector3>, pose: Pose, calm: number, spin: number, me: Spot): void {
    const p = calm < 1 ? pose.map((v, i) => (i < HANDS ? v * calm : v)) : pose, { hips, chest, head, tail } = j;
    // while it goes round it stands on its toes, and the feet go with it
    hips.position.set(r.hips.x + p[HIPS], r.hips.y + p[HIPS + 1], r.hips.z + p[HIPS + 2]); hips.rotation.set(p[HIPS + 3], p[HIPS + 4] + spin, p[HIPS + 5]); chest.rotation.set(p[CHEST], p[CHEST + 1], p[CHEST + 2]);
    // it looks at whoever is near, but never turns its neck too far
    this.look.set(me.x - this.at.x, 0, me.z - this.at.z); const near = this.look.length() < 22, seen = Math.atan2(Math.sin(Math.atan2(this.look.x, this.look.z) - this.yaw), Math.cos(Math.atan2(this.look.x, this.look.z) - this.yaw)), gaze = near && Math.abs(seen) < 1.5 && !spin ? MathUtils.clamp(seen - p[CHEST + 1], -0.55, 0.55) : 0;
    head.rotation.set(p[HEAD] + 0.1, p[HEAD + 1] + gaze * 0.7, p[HEAD + 2]); j.jaw.rotation.x = Math.max(0, p[JAW]); tail.rotation.set(0.2 * wave(this.kit.time.value * 2), 0.5 * wave(this.kit.time.value * 3), 0); this.bear!.state.uGaze.value = [gaze * 0.5, near ? -0.4 : 0];
    this.turned.copy(hips.quaternion).invert(); this.flat.setFromAxisAngle(this.look.set(0, 1, 0), spin);
    for (const [q, s, i] of [['L', 1, 0], ['R', -1, 1]] as const) {
      const hand = HANDS + i * 3, foot = FEET + i * 3, arm = j[`arm${q}`], fore = j[`fore${q}`], thigh = j[`thigh${q}`], shin = j[`shin${q}`];
      this.hip.set(0, 0, 0); this.hand.set(s * p[hand], p[hand + 1], p[hand + 2]); this.pole.set(s * 0.9, p[hand + 1] > 0 ? -0.35 : -0.25, -0.55); reach(arm, fore, r[`fore${q}`], this.wrist.set(s * 0.08, -0.44, 0.1), this.hip, this.hand, this.pole);
      // the ankle as seen from the hips: it stays where it stands, whatever they do
      this.foot.set(r[`foot${q}`].x + s * p[foot], r[`foot${q}`].y + p[foot + 1], r[`foot${q}`].z + p[foot + 2]); if (spin) this.foot.applyQuaternion(this.flat);
      this.foot.sub(hips.position).applyQuaternion(this.turned); this.pole.set(s * 0.25, 0.1, 1); reach(thigh, shin, this.bones.thigh[q], this.bones.shin[q], thigh.position, this.foot, this.pole);
      j[`foot${q}`].quaternion.copy(shin.quaternion).premultiply(thigh.quaternion).premultiply(hips.quaternion).invert().multiply(this.flat); j[`ear${q}`].rotation.set(0, 0, s * (0.08 * wave(this.kit.time.value * 4) + 0.35 * this.kick * wave(this.kick * 6)));
    }
  }
  private readonly wrist = V(); private bones = { thigh: { L: V(), R: V() }, shin: { L: V(), R: V() } };

  private tunes(dt: number) {
    const { fly, notes } = this; if (!fly.length && !notes.mesh.visible) return; notes.mesh.visible = fly.length > 0;
    for (let i = fly.length - 1; i >= 0; i--) {
      const n = fly[i]; if ((n.age += dt) < 0) continue;
      if (n.to && n.age > 0.35) { const k = 1 - Math.exp(-dt * (2 + n.age * 7)); n.x += (0.3 - n.x) * k; n.y += (4.1 - n.y) * k; n.z += (0.7 - n.z) * k; if (n.age > 1.5) { fly.splice(i, 1); continue; } } else { n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt; if (!n.to) n.vy -= 1.6 * dt; if (n.age > 3.2) fly.splice(i, 1); }
    }
    for (let i = 0; i < NOTES; i++) { const n = fly[i]; if (!n || n.age < 0) notes.set(i, 0, 0, 0, 0, 0, 0, 0); else notes.set(i, n.x, n.y, n.z, 0, this.face - this.yaw, 0.35 * Math.sin(n.age * 7 + n.own * 9), Math.min(1, n.age * 6) * (n.to ? 1 - 0.7 * ramp(n.age, 0.9, 1.5) : 1.5 * (1 - ramp(n.age, 2.2, 3.2)))); }
    notes.done();
  }
  /** where the camera looks from, so that the notes can be read */
  face = 0;

  private dress() {
    this.asked = true; void dressBear(this.d, this.shared, () => this.gone).then((bear) => {
      if (!bear || this.gone) return; const { joints } = bear, from = Object.fromEntries(Object.entries(joints).map(([k, g]) => [k, g.position.clone()])) as Record<BearPiece, Vector3>, { hips } = from;
      // where the ankles are in the file, seen from the ground
      for (const q of ['L', 'R'] as const) { this.bones.thigh[q].copy(from[`shin${q}`]); this.bones.shin[q].copy(from[`foot${q}`]); from[`foot${q}`].add(from[`shin${q}`]).add(from[`thigh${q}`]).add(hips); }
      this.bear = bear; this.rest = { from }; bear.root.visible = false; this.root.add(bear.root);
    }).catch((e: unknown) => console.warn('fest', e));
  }
  /** The height where somebody can stand, null where something is in the way. */
  private free(x: number, z: number): number | null {
    const y = this.ground.height(x, z); if (y === null || this.ground.low(x, z, 0.6).length) return null; let free = true; this.ground.near(x, z, 0.5, (s) => { if (s.base < y + 2 && s.top > y + 0.12) free = false; }); return free ? y : null;
  }
  private ring(w: number, near: number, far: number): number[] { const { x, z } = this.at, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [[-w, -near], [w, -near], [w, far], [-w, far]].flatMap(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); }
  /** Nobody walks through the player. */
  solids(x: number, z: number): readonly Solid[] { const { at } = this; return this.on && Math.hypot(at.x - x, at.z - z) < 14 ? [{ ring: this.ring(PLAYER.wide + 0.05, PLAYER.deep, PLAYER.deep), base: at.y - 0.3, top: at.y + PLAYER.high }] : []; }
  /** Passers-by keep away from all who stand around it. */
  readonly stands: readonly Solid[];
  dispose(): void { this.gone = true; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}
