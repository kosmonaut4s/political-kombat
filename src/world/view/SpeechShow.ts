import { DoubleSide, Group, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, Object3D, type PerspectiveCamera, PlaneGeometry, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { audio } from '@/game/audio/AudioManager';
import { markActor } from '@/game/rendering/PlanarReflection';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { ASIDE, BEHIND, type Duel, FURNITURE, KEPT, type Phrase, PLACE, placeAt, ROWS, SEATS, TRACK } from '../guide/speech';
import { CAST, type Clip, MOVES } from '../people/cast';
import type { RoofGuest } from '../people/roofGuests';
import type { Extra } from '../WorldSession';
import { whole } from './city/LifeShape';
import { type Shared, uStill } from './city/shared';
import { chairOf, type Glow, pieceLook } from './DealLook';
import { Kit, ramp, type Screen, write } from './EggKit';
import { type Flyer, flyer, halves, hoop, shapes } from './SpeechLook';
import { type Puppet, puppet, skins } from './TaleLook';
import { type Board, boardOf, groundLook, type Hue, HUES, INKS, neon, strip } from './VoteLook';

type Spot = { x: number; y: number; z: number };
/** Metres from which it is set up, from which its files are fetched, beyond which it is gone again, and from which on the plain lectern is enough. */
const FAR = 230, SEEN = 150, GONE = 280, PLAIN = 26;
/** Metres from one lane to the next, and where the rings hang: this far before the lectern and this high. Where the pieces come from: below the large writing over the steps. */
const LANE = 2.15, RINGS = { ahead: 2, up: 3.5 } as const, FROM = { ahead: 17, up: 10.4 } as const, TITLE = { ahead: 17.4, up: 8.6, over: 12.4, w: 12, h: 2.6 } as const;
/** Seconds a piece is still seen after something has become of it, and how far before the lectern the camera stands at least. */
const LEFT = 1.1, BACK = 6.3;
/** The colours of the two sides, and the lamps of somebody who is on air and of somebody who is not. */
const SIDES: readonly Hue[] = [HUES[0], HUES[1]], AIR = [2.6, 0.16, 0.12] as const, OFF = [0.12, 0.02, 0.02] as const;
/** What skin keeps of its own colour in the light there. */
const WARM = [1, 0.74, 0.52] as const, RESTS: readonly Clip[] = ['sit', 'sittalk', 'sittext', 'sit', 'sit'];
/** How many of CAST there are on each level. */
const KINDS = { LOW: 4, MEDIUM: 12, HIGH: 22, ULTRA: 22 } as const;
const side = (lane: number) => (1 - lane) * LANE;

interface Desk { root: Group; fig: Puppet | null; panes: readonly [Screen, Screen] }
/** The stage below the steps of the Reichstag: two lecterns, and people on the steps who have a question. Without a duel Dr. Sowohl-Alsauch practises there. */
export class SpeechShow implements Extra {
  readonly at: Spot & { yaw: number } = { ...PLACE, y: 0 };
  /** somebody sits there, or nobody any more */ onCrowd: ((all: readonly RoofGuest[]) => void) | null = null;
  private stage: Stage | null = null; private walls: readonly Solid[] = []; private kept: readonly Solid[] | null = null; private duel: Duel | null = null; private seen = 0;
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground) {}
  get stands(): readonly Solid[] | null { return this.kept; }
  get ready(): boolean { return this.stage !== null; }
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(PLACE.x - x, PLACE.z - z) < 30 ? this.walls : []; }
  /** Where the player stands who speaks. */
  get stand(): { x: number; z: number; heading: number } { return { ...placeAt(-ASIDE, -BEHIND), heading: PLACE.yaw }; }
  /** where fingers on the buttons are told */ readonly touches = new EventTarget();
  begin(duel: Duel | null): void { this.duel = duel; this.stage?.begin(duel); }
  /** Something has become of a piece. */
  hit(p: Phrase): void { this.stage?.hit(p); }
  /** One of the three is pressed, at that moment of the clock of the page. */
  press(lane: number, at: number): Phrase | null { const p = this.duel?.press(lane, MathUtils.clamp((at - this.seen) / 1000, 0, 0.12)) ?? null; this.stage?.press(lane); return p; }
  /** The camera while a duel goes on: false as soon as there is none any more. */
  readonly film = (lens: PerspectiveCamera): boolean => { if (!this.duel || !this.stage) return false; this.stage.film(lens, this.duel); return true; };
  update(dt: number, x: number, z: number): void {
    const away = Math.hypot(PLACE.x - x, PLACE.z - z); if (this.stage && away > GONE) this.drop(); if (away > (this.stage ? GONE : FAR)) return;
    if (!this.stage) {
      // not before the ground below all of it is there
      const at = placeAt(0, 0), y = this.ground.top(at.x, at.z); if (y === null || this.ground.deep || [[-8, -6], [8, -6], [-8, 13], [8, 13]].some(([u, v]) => { const p = placeAt(u, v); return this.ground.top(p.x, p.z) === null; })) return;
      this.at.y = y; this.walls = FURNITURE(y); this.kept = KEPT(y); this.stage = new Stage(this.world, this.shared, this.at); this.onCrowd?.(this.stage.guests); this.stage.begin(this.duel);
    }
    this.seen = performance.now(); this.duel?.update(dt, audio.toBar(TRACK)); this.stage.update(dt, away, this.duel);
  }
  private drop(): void { this.stage?.dispose(); this.stage = null; this.kept = null; this.walls = []; this.onCrowd?.([]); }
  dispose(): void { this.drop(); }
}

class Stage {
  readonly guests: readonly RoofGuest[];
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly place = new Group(); private readonly low: boolean;
  private readonly desks: readonly Desk[]; private readonly title: Board; private readonly sign = new Group(); private readonly lanes: ReturnType<typeof groundLook>; private readonly rings = new Group(); private readonly hoops: ReturnType<typeof hoop>[]; private readonly nears: ReturnType<typeof hoop>[]; private readonly halos: ReturnType<Kit['halo']>[]; private readonly flyers: Flyer[];
  private readonly people: { g: RoofGuest; claps: number; shine: [number, number, number]; rest: Clip }[]; private readonly rival: { g: RoofGuest; shine: [number, number, number] }; private readonly glow: Glow;
  private time = 0; private asked = false; private gone = false; private filled = 0; private turn = -1; private applause = 0; private gasp = 0;
  /** how strongly each lane flashes, in which colour, and for how long something has become of each piece */ private readonly flash = [0, 0, 0]; private readonly ages: number[] = Array(8).fill(0); private shake = 0;

  constructor(world: Object3D, private readonly shared: Shared, at: Spot & { yaw: number }) {
    const { d, root, place } = this, low = (this.low = shared.q.id === 'LOW'), kit = (this.kit = new Kit(!low)); place.position.set(at.x, at.y, at.z); place.rotation.y = at.yaw; root.userData.layer = true; root.add(place, kit.group); world.add(root);
    this.desks = [-ASIDE, ASIDE].map((x, i): Desk => {
      const group = new Group(); group.position.x = x; place.add(group);
      // what runs over the two panes of glass beside whoever speaks
      const panes = [1.02, -1.02].map((u) => { const s = kit.screen(0.6, 0.42, low ? 256 : 512, (c, w, h, state) => { c.clearRect(0, 0, w, h); const lines = halves(String(state)); lines.forEach((l, k) => write(c, l, w / 2, h * (0.5 + (k - (lines.length - 1) / 2) * 0.3), h * 0.22, w * 0.9, i ? '#ffc2ea' : '#c9f6ff', 800)); }, '', { bright: 0.95, to: group }); s.mesh.position.set(u, 1.44, 0.56); s.mesh.lookAt(new Vector3(x, 1.72, -BEHIND).applyEuler(place.rotation).add(place.position)); return s; }) as unknown as [Screen, Screen];
      return { root: group, fig: null, panes };
    });
    place.updateMatrixWorld(true); for (const { root: g, panes } of this.desks) for (const { mesh } of panes) { const eye = new Vector3(0, 1.72, -BEHIND); g.localToWorld(eye); mesh.lookAt(eye); }
    this.title = boardOf(d, kit.time, TITLE.w, TITLE.h, low ? 1024 : 2048, (c, w, h, state) => { const [ink, name, ask] = state.split('|'); neon(c, name, w / 2, h * 0.38, h * 0.46, w * 0.94, ink, 900); write(c, ask, w / 2, h * 0.81, h * 0.19, w * 0.92, '#dff6ff', 600); }); const { mesh } = this.title, pane = new Mesh(d.add(new PlaneGeometry(TITLE.w, TITLE.h)), d.add(new MeshBasicMaterial({ color: 0x04050d, transparent: true, opacity: 0.66, depthWrite: false, side: DoubleSide })));
    mesh.visible = true; pane.position.z = -0.03; pane.renderOrder = 3; this.sign.add(mesh, pane); this.sign.position.set(0, TITLE.up, TITLE.ahead); this.sign.rotation.y = Math.PI; place.add(this.sign);
    // three lanes of light run over the ground from the steps to whoever speaks
    this.lanes = groundLook(d, kit.time, '§'); const lit = new Mesh(d.add(whole([0, 1, 2].map((lane) => strip(Array.from({ length: 13 }, (_, k) => { const v = k / 12; return [side(lane) * (0.55 + 0.45 * Math.sqrt(v)), 1 + 5.7 * v] as const; }).reverse(), 0.5, lane, () => 0.04)))), this.lanes.look); lit.position.x = -ASIDE; lit.renderOrder = 2; place.add(lit);
    this.rings.position.set(-ASIDE, RINGS.up, RINGS.ahead); place.add(this.rings);
    this.hoops = [0, 1, 2].map((lane) => { const h = hoop(d, HUES[lane], !low); h.mesh.position.x = side(lane); this.rings.add(h.mesh); return h; }); this.nears = [0, 1, 2].map((lane) => { const h = hoop(d, HUES[lane], !low); h.mesh.position.x = side(lane); this.rings.add(h.mesh); return h; });
    this.halos = ['#3fd0ff', '#ff4fb4', '#ffc24a'].map((c, lane) => kit.halo(c, 4.4, side(lane), 0, -0.1, this.rings));
    const forms = shapes(d, !low); this.flyers = Array.from({ length: 8 }, () => { const f = flyer(d, kit.time, forms, low ? 384 : 768); place.add(f.root); return f; });
    // those who came to ask something; the first row is full on every device
    const seats = low ? SEATS.slice(0, ROWS[0][1]) : SEATS, dice = (n: number) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
    this.people = seats.map((s, i) => { const p = placeAt(s.side, s.ahead), rest = RESTS[Math.floor(dice(i + 3) * RESTS.length)], shine: [number, number, number] = [0.3, 0.3, 0.3]; return { claps: 0, shine, rest, g: this.guest((i * 5 + 3) % KINDS[shared.q.id], p.x, at.y + s.up, p.z, at.yaw + Math.PI + (dice(i) - 0.5) * 0.2, rest, dice(i + 50) * 9, shine) }; });
    const p = placeAt(ASIDE, -BEHIND), shine: [number, number, number] = [0.4, 0.35, 0.4]; this.rival = { shine, g: this.guest(2, p.x, at.y, p.z, at.yaw, 'talk', 0, shine) }; this.guests = [this.rival.g, ...this.people.map((q) => q.g)];
    const mid = placeAt(0, 8); this.glow = { hue: { value: [1.5, 1.15, 0.85] }, at: { value: new Vector3(mid.x, at.y + 6.5, mid.z) }, mood: { value: new Vector3(4, 0, 0) } };
  }
  private guest(avatar: number, x: number, y: number, z: number, heading: number, clip: Clip, off: number, shine: [number, number, number]): RoofGuest { return { shine, avatar, own: (off * 0.37) % 1, x, y, z, px: x, pz: z, heading, clips: [clip], off, clip, at: off, from: clip, fromAt: 0, mix: 0, umbrella: false, there: 1, tilt: 0, speed: 0, guest: -1, guise: -1 }; }
  begin(duel: Duel | null): void { this.turn = -1; this.applause = 0; this.gasp = 0; for (const f of this.flyers) f.root.visible = false; if (!duel) this.flash.fill(0); }
  press(lane: number): void { this.flash[lane] = Math.max(this.flash[lane], 0.45); }

  /** `away`: metres of the player from the middle */
  update(dt: number, away: number, duel: Duel | null): void {
    const { kit, flash, desks } = this, still = 1 - uStill.value; this.time += dt; kit.time.value = this.time; const { time } = this; if (!this.asked && (duel || away < SEEN)) this.dress();
    if (duel && duel.turn !== this.turn) { this.turn = duel.turn; this.filled = 0; this.ages.fill(0); for (const f of this.flyers) f.root.visible = false; }
    // the writing of one piece in a picture, before the first one sets out
    if (duel && this.filled < 8) { const p = duel.now.all[this.filled]; this.flyers[this.filled].put(p.text, p.fact); this.flyers[this.filled++].state.uHue.value = HUES[p.lane]; }
    const speaks = duel?.phase === 'speak', now = duel?.now, open = !!duel && (speaks || duel.phase === 'ask'), beat = speaks ? Math.max(0, 1 - ((duel.t / 0.517) % 1) * 2.2) : 0;
    this.applause = Math.max(0, this.applause - dt / 2.4); this.gasp = Math.max(0, this.gasp - dt / 1.6); this.shake = Math.max(0, this.shake - dt / 0.4); this.rings.visible = open;
    for (let lane = 0; lane < 3; lane++) { flash[lane] = Math.max(0, flash[lane] - dt / 0.38); const k = flash[lane]; this.hoops[lane].power(0.55 + 0.25 * beat * still + 1.9 * k); this.hoops[lane].mesh.scale.setScalar(1 + 0.12 * k); this.halos[lane].power(0.85 * k * k); this.nears[lane].mesh.visible = false; this.lanes.power.value.setComponent(lane, open ? 0.35 + 1.6 * k : 0.16 + 0.06 * Math.sin(time * 1.3 + lane * 2) * still); }
    if (speaks && now) now.all.forEach((p, i) => this.fly(p, i, dt, duel)); else for (const [i, f] of this.flyers.entries()) if (f.root.visible && now) this.fly(now.all[i], i, dt, duel!);
    // during a duel it makes room for the pieces that come from below it
    this.sign.position.y += ((duel ? TITLE.over : TITLE.up) - this.sign.position.y) * Math.min(1, dt * 2.5); this.sign.position.x += ((duel ? -ASIDE : 0) - this.sign.position.x) * Math.min(1, dt * 2.5); this.write(duel); this.title.power.value = (open ? 1 : 0.8) + 0.1 * still * Math.sin(time * 2) + 0.4 * this.applause; this.crowd(dt, duel);
    desks.forEach((desk, i) => { const on = !duel ? i === 1 : i === 0 ? speaks : duel.phase === 'rival', { fig } = desk, lit = SIDES[i]; if (!fig) return; const [a, b] = fig.state.uLamps.value, k = (on ? 1 : 0.4) * (0.9 + 0.1 * Math.sin(time * 2.4 + i) * still) + (i === 0 ? 0.7 * Math.max(...flash) : 0); a.set(lit[0] * k * 0.8, lit[1] * k * 0.8, lit[2] * k * 0.8); b.fromArray(on ? AIR : OFF); desk.root.rotation.z = i === 0 ? 0.012 * this.shake * Math.sin(this.shake * 40) * still : 0; fig.far(!duel && away > PLAIN); });
  }

  /** Where a piece is: it floats down from the writing over the steps to its ring, and what becomes of it is seen there. */
  private fly(p: Phrase, i: number, dt: number, duel: Duel): void {
    const piece = this.flyers[i], { root, state } = piece, { fly } = duel.now, speaks = duel.phase === 'speak', u = speaks ? (p.at - duel.t) / fly : -1, still = 1 - uStill.value; if (u > 1 && !p.mark) { root.visible = false; return; }
    if (p.mark) this.ages[i] += dt; const age = this.ages[i], x = side(p.lane); if (age > LEFT || (!speaks && !p.mark)) { root.visible = false; return; }
    const v = Math.max(0, u), sway = still * Math.sin(this.time * 2.1 + i * 1.7); root.visible = true; root.rotation.set(0, Math.PI, 0); root.scale.setScalar(0.35 + 0.65 * ramp(1 - u, 0, 0.3)); state.uPower.value = ramp(1 - u, 0, 0.12); state.uGone.value = 0; piece.fade(state.uPower.value);
    root.position.set(-ASIDE + x * (1 + 1.1 * v), RINGS.up + (FROM.up - RINGS.up) * v ** 1.25 + (p.fact ? 0 : 0.07 * sway), RINGS.ahead + (FROM.ahead - RINGS.ahead) * u);
    if (p.fact) root.rotation.z = 0.05 * sway; else root.scale.multiply(WOBBLE.set(1 + 0.025 * sway, 1 - 0.03 * sway, 1));
    // a ring closes around the next one of a lane, and has closed when it is time
    if (!p.mark && u > 0 && u < 0.55) { const near = this.nears[p.lane]; if (!near.mesh.visible) { near.mesh.visible = true; near.mesh.scale.setScalar(1 + 1.15 * u); near.power((p.fact ? 0.2 : 0.8) * (1 - u / 0.55) ** 1.5); } }
    if (!p.mark) return;
    if (p.mark === 'perfect' || p.mark === 'good') { const k = ramp(age, 0, 0.5); root.position.set(-ASIDE + x, RINGS.up + 0.25 * k, RINGS.ahead); root.scale.setScalar(1 + 0.2 * k); state.uGone.value = k; piece.fade(1 - ramp(age, 0.1, 0.38)); state.uPower.value = p.mark === 'perfect' ? 1.5 : 1; }
    else if (p.mark === 'missed') { state.uPower.value = 1 - ramp(age, 0.05, 0.6); piece.fade(state.uPower.value); root.position.z = RINGS.ahead - 5 * (age + 0.19); root.position.y += 1.4 * age; }
    // a fact is heavy: it breaks the lectern nearly in two, or the ground before it
    else { const said = p.mark === 'said', falls = said ? 0.3 : 0.55, k = Math.min(1, age / falls), down = k * k, [tx, ty, tz] = said ? [0, 1.62, 0.35] : [x, 0.5, RINGS.ahead - 0.3]; root.position.set(-ASIDE + x + (tx - x) * down, RINGS.up + (ty - RINGS.up) * down, RINGS.ahead + (tz - RINGS.ahead) * down); root.rotation.set(0.5 * down, Math.PI, (i % 2 ? 0.25 : -0.25) * down); root.scale.setScalar(1 - (said ? 0.45 : 0) * down); state.uGone.value = ramp(age, falls + 0.02, falls + 0.5); if (said && k === 1 && age - dt < falls) this.shake = 1; }
  }
  /** Something has become of a piece. */
  hit(p: Phrase): void { const { mark } = p; if (mark === 'perfect' || mark === 'good') { this.flash[p.lane] = mark === 'perfect' ? 1 : 0.7; this.applause = Math.min(1, this.applause + (mark === 'perfect' ? 0.22 : 0.12)); } else if (mark === 'said') { this.applause = 0; this.gasp = 1; } }

  private write(duel: Duel | null): void {
    const { title, desks } = this; if (!duel || duel.phase === 'walk') title.put(`${INKS[0]}|${tr('PHRASEN-DUELL')}|${tr('Viel reden, nichts sagen. Wer etwas sagt, verliert.')}`);
    else if (duel.phase === 'end') title.put(duel.won ? `${INKS[2]}|${tr('GROSSER APPLAUS')}|${tr('Niemand weiß, wofür.')}` : `${INKS[1]}|${tr('HÖFLICHER APPLAUS')}|${tr('Die Gegenseite hat noch weniger gesagt.')}`); else title.put(`${INKS[duel.turn % 3]}|${tr(duel.now.q.ask)}|${tr('Frage {n} von {all} aus dem Publikum', { n: duel.turn + 1, all: duel.turns.length })}`);
    const [mine, other] = desks; mine.panes[0].put(duel && duel.phase !== 'end' ? tr(duel.now.q.ask) : tr('Ihre Rede könnte hier stehen.')); mine.panes[1].put(duel ? tr('Inhalt: {n} %', { n: duel.content }) : tr('Bitte nicht vorlesen.'));
    other.panes[0].put(duel?.phase === 'rival' ? tr(duel.now.line) : tr('Sowohl. Als auch.')); other.panes[1].put(tr('Bitte nicht vorlesen.'));
  }
  private crowd(dt: number, duel: Duel | null): void {
    const { people, rival, time } = this, loud = duel?.phase === 'claps' ? duel.mine / 100 : duel?.phase === 'end' ? 0.95 : duel?.phase === 'rival' && duel.t > 3.2 ? duel.now.claps / 30 : this.applause, party = duel?.phase === 'end' && duel.won ? 1 : 0;
    people.forEach((p, i) => { const own = ((i * 0.618) % 1) * 0.86 + 0.08, claps = !this.gasp && loud > own; this.play(p.g, claps ? 'sitclap' : this.gasp ? 'sit' : p.rest, dt); const k = 0.34 + 0.2 * loud + 0.25 * party * (0.5 + 0.5 * Math.sin(time * 5 + i)); p.shine[0] = WARM[0] * k + 0.1 * this.gasp; p.shine[1] = WARM[1] * k; p.shine[2] = WARM[2] * k + 0.12 * (1 - this.gasp); });
    const does: Clip = !duel ? (time % 21 < 14 ? 'talk' : 'look') : duel.phase === 'rival' ? 'talk' : duel.phase === 'end' ? (duel.won ? 'deny' : 'wave') : duel.phase === 'claps' && duel.mine > 40 ? 'clap' : 'listen'; this.play(rival.g, does, dt); const k = duel?.phase === 'rival' || !duel ? 0.6 : 0.34; rival.shine[0] = k * 1.1; rival.shine[1] = k * 0.8; rival.shine[2] = k * 0.95;
  }
  private play(g: RoofGuest, does: Clip, dt: number): void { const long = (c: Clip) => MOVES[CAST[g.avatar].sex][c].seconds; if (does !== g.clip) { g.from = g.clip; g.fromAt = g.at; g.clip = does; g.at = 0; g.mix = 1; } g.at = (g.at + dt) % long(g.clip); g.fromAt = (g.fromAt + dt) % long(g.from); g.mix = Math.max(0, g.mix - dt / 0.4); }

  private readonly eye = new Vector3(); private readonly to = new Vector3(); private readonly eye2 = new Vector3(); private readonly to2 = new Vector3();
  /** Behind whoever speaks while the pieces come; otherwise from where the audience sits. */
  film(lens: PerspectiveCamera, duel: Duel): void {
    const { eye, to, eye2, to2, place, time } = this, { phase, t } = duel, still = 1 - uStill.value, wide = Math.tan(MathUtils.degToRad(lens.fov / 2)) * lens.aspect, back = Math.max(BACK, (LANE + 1.15) / wide), tight = lens.aspect < 1 ? 1.5 : 1;
    const behind = () => { const breath = 0.05 * still * Math.sin(time * 0.9); const off = lens.aspect < 1 ? 0 : 0.35; eye.set(-ASIDE + off + breath, 2.45, RINGS.ahead - back); to.set(-ASIDE + off * 0.3, 3.02 + 0.02 * back, RINGS.ahead + 3); };
    const front = (x: number, turn: number, far: number) => { const a = turn + 0.1 * still * Math.sin(time * 0.5); eye.set(x + Math.sin(a) * far * tight, 2.02, Math.cos(a) * far * tight); to.set(x, 1.42, -0.3); };
    if (phase === 'ask' || phase === 'speak') behind(); else if (phase === 'claps') front(-ASIDE, 0.42 - 0.1 * t * still, 4.4); else if (phase === 'rival') front(ASIDE, -0.5 + 0.06 * t * still, 4.6 - 0.15 * t * still); else if (phase === 'end') front(-ASIDE, 0.55 * Math.cos(t * 0.16 * still), 5.4);
    else {
      // over the heads of the audience, round the lecterns and down behind the one that is still free
      behind(); const k = still ? ramp(t, 0.9, 3.3) : 1, a = -0.5 + 0.5 * still * ramp(t, 0, 1.6); eye2.set(7.5 * Math.cos(a), 5.4 - 1.1 * ramp(t, 0, 2), 12 - 2 * t); to2.set(0, 1.4, 0); if (k < 1) { eye2.lerp(eye, k); eye2.x += 2.6 * Math.sin(Math.PI * k); eye2.y += 0.7 * Math.sin(Math.PI * k); eye.copy(eye2); to.lerpVectors(to2, to, k * k); }
    }
    lens.position.copy(place.localToWorld(eye)); lens.up.set(0, 1, 0); lens.lookAt(place.localToWorld(to)); lens.updateMatrixWorld();
  }

  private dress(): void {
    this.asked = true; const { d, shared, low } = this, gone = () => this.gone;
    void skins(d, shared, gone, 'rostrum').then(async (worn) => { if (worn) for (const desk of this.desks) { const fig = await puppet(d, shared, gone, 'rostrum', worn); if (!fig) return; fig.state.uThick.value = 0.2; fig.state.uMid.value.set(0, 1, 0).applyMatrix4(desk.root.matrixWorld); fig.state.uStage.value = 0.35; desk.fig = fig; desk.root.add(fig.root); } }).catch((e: unknown) => console.warn('speech', e));
    void chairOf(d, low, gone).then((got) => {
      if (!got || this.gone) return; const { chair, art } = got, seats = low ? SEATS.slice(0, ROWS[0][1]) : SEATS, all = new InstancedMesh(chair.geometry, pieceLook(d, shared, art, this.glow), seats.length), o = new Object3D(); d.add(all);
      seats.forEach((s, i) => { o.position.set(s.side, s.up, s.ahead); o.rotation.y = Math.PI; o.scale.copy(chair.scale); o.updateMatrix(); all.setMatrixAt(i, o.matrix); }); all.castShadow = !low; all.computeBoundingSphere(); this.place.add(all); markActor(all);
    }).catch((e: unknown) => console.warn('speech', e));
  }
  dispose(): void { this.gone = true; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}
const WOBBLE = new Vector3();
