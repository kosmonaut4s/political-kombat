import { Group, Matrix4, type Object3D, type ShaderMaterial, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { boxAt, deskOf, type Drones, type Flight, HOLDS, type Job, LIGHT, LIGHTS, OPENS, PAD, PARCEL, parcelAt, type Port, PRESS, pressAt, TALKS, TRIP } from '../../guide/drones';
import { GIFT_IDS, type GiftId, PAGE } from '../../guide/droneTexts';
import type { Press } from '../../guide/Press';
import { Gears, gearWords, giftText, headText, lightText, pageText, roofText, SCALE } from './Gears';
import { HoloQuads, type Hue } from './HoloQuads';
import { SPRITE, type Sprites } from './LifeSprites';
import { HIGH, LightPicture, WIDE } from './LightPicture';
import { noteOf } from '../../guide/droneTexts';
import { ROOF_PLACES, type RoofPlace } from '../../guide/roofPlaces';
import { SCOUT, type Scout } from '../../guide/Scout';
import { type Shared, uStill } from './shared';
import { HOLO } from './WorkerLook';

/** For each level: metres up to which a port and its drones are drawn, and up to which all that is only light. */
const FAR = { LOW: [90, 34], MEDIUM: [120, 46], HIGH: [170, 62], ULTRA: [210, 80] } as const;
const QUADS = 150;
export const DRONE_SPRITES = 90;
/** Middle of the pad and of the desk over the ground, metres; how far the flaps of the parcel are turned in when it is shut; and how high over it a present stands. */
const PAD_MID = 0.098 * SCALE.pad, DESK_MID = 0.956 * SCALE.desk, SHUT = 2.66, RISE = 1.18;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
const CYAN: Hue = [0.1, 1.35, 2.3], WARM: Hue = [3, 1.9, 0.75], MINT: Hue = [0.12, 2.3, 1.45], PINK: Hue = [2.7, 0.22, 1.5], COLD: Hue = [1.3, 1.7, 2.1];
/** The colour of each picture of light, of its name and of what it throws on the square; and how far its drones are followed as balls. */
const LIGHT_HUES: readonly Hue[] = [WARM, MINT, PINK, CYAN, [1.5, 0.6, 3], [2.6, 1, 0.4]], SKY_RISE = 24, ONE = new Vector3(1, 1, 1), WHITE_HUE: Hue = [1.6, 1.9, 2.1];
/** The duck is a small one, and stands on its feet: how large each present is drawn, and how far its middle is over its own zero. */
const LOOKS: Partial<Record<GiftId, readonly [size: number, mid: number]>> = { duck: [2.5, 0.1425], crown: [0.42, 0], typer: [0.42, 0] };
interface Eye { x: number; y: number; z: number }
/** Metres in a drone: half the way between its rotors, how high and how wide they are, where its camera is, and from where it lights and is lit. */
const ARMS = { parcel: { x: 0.518, y: 0.395, z: 0.532, wide: 0.74, low: -0.28, front: 0.18 }, press: { x: 0.65, y: 0.34, z: 0.493, wide: 0.6, low: -0.05, front: 0.3 }, film: { x: 0.395, y: 0.207, z: 0.3, wide: 0.365, low: -0.03, front: 0.18 } } as const;
/** The screen of light of the press in metres, and the strip under it on which the headlines run. Up to `near` metres it shows what the camera sees. */
const SCREEN = { wide: 3.4, high: 1.9125, strip: 0.34, near: 34 } as const;

/** Draws the ports of the drones and what comes and goes there. What happens stands in guide/drones.ts, and is the same for everybody. */
export class DroneShow extends HoloQuads {
  readonly root = new Group();
  /** not in the mirror */
  readonly unseen: Object3D[] = [];
  private readonly gears: Gears; private readonly picture: LightPicture; private readonly body = new Matrix4(); private readonly turn = new Matrix4(); private readonly size = new Vector3(); private readonly turns: Record<string, Matrix4> = {};
  constructor(private readonly s: Shared, d: Disposer, private readonly drones: Drones, private readonly press: Press, gone: () => boolean) {
    const letters = gearWords(d); super(s, d, letters, QUADS); this.gears = new Gears(s, d, this.root, letters, gone); this.root.add(this.holos.mesh); this.unseen.push(this.holos.mesh); this.picture = new LightPicture(d, s); this.root.add(this.picture.mesh);
  }
  private part(name: string): Matrix4 { return this.turns[name] ??= new Matrix4(); }

  /** `ahead`: where the camera looks. */
  update(time: number, eye: Eye, ahead: Vector3, height: (x: number, z: number) => number | null, sprites: Sprites, found: readonly string[] = []) {
    const [far, lit] = FAR[this.s.q.id], still = uStill.value > 0, { ring } = this.press; this.n = 0; this.gears.begin(); this.ahead = ahead; (this.holos.mesh.material as ShaderMaterial).uniforms.tLive.value = this.s.live?.picture ?? null;
    const y = ring && height(ring.x, ring.z); if (ring && y !== null && Math.hypot(ring.x - eye.x, ring.z - eye.z) < far) this.fight(y, still ? 0 : time, eye, sprites, still);
    // a picture in the sky is seen from much further away than its port
    const [art] = [...this.drones.jobs].filter(([i, j]) => j.what === LIGHT && this.drones.height(i) !== null).map(([i, job]) => ({ i, job, away: Math.hypot(this.drones.ports[i].x - eye.x, this.drones.ports[i].z - eye.z) })).sort((a, b) => a.away - b.away); this.seen = !!art && this.picture.show(this.drones.ports[art.i], art.job, this.drones.height(art.i)!, eye) ? art.job : null; if (!this.seen) this.picture.hide(); else this.light(this.drones.ports[art.i], art.job, this.drones.height(art.i)!, still ? 0 : time, eye, sprites, still);
    // what somebody steers, and what is written on the roofs: that can only be read from above
    const { scout, guests } = this.drones; for (const f of [...(scout ? [{ port: scout.port, f: scout.flight(), light: scout.reads, mine: true }] : []), ...[...guests.values()].map((g) => ({ port: g.port, f: g.now, light: g.light * 0.6, mine: false }))]) this.film(f, still ? 0 : time, eye, sprites, still);
    this.drones.roofs.forEach((y, i) => { const r = ROOF_PLACES.find((e) => e.id === this.drones.ports[i].id)!, own = scout?.port === i && scout.steers ? scout : null, known = found.includes(noteOf(r.id)); if ((own || known) && Math.hypot(r.x - eye.x, r.z - eye.z) < 170 && (own || eye.y > y)) this.roof(r, y, own, known, i, still ? 0 : time, eye, sprites); });
    this.drones.ports.forEach((p, i) => { const y = this.drones.height(i); if (y === null || Math.hypot(p.x - eye.x, p.z - eye.z) > far) return; this.port(p, y, this.drones.jobs.get(i) ?? null, still ? 0 : time, eye, lit, height, sprites, still); });
    this.gears.end();
  }

  private ahead = new Vector3();
  /** whose picture the swarm draws */
  private seen: Job | null = null;
  /** The swarm leaves the pad as small balls, rises along a spiral, and becomes a picture with a name under it. In the end all of it comes home. */
  private light(p: Port, job: Job, y: number, t: number, eye: Eye, sprites: Sprites, still: boolean) {
    const { starts, flies, stays, home } = LIGHTS, { age } = job, sky = job.sky!, end = starts + flies + stays, on = soft((age - starts - flies * 0.75) / 1.6) * soft((end - age) / 0.8), tone = LIGHT_HUES[job.thing % LIGHT_HUES.length], { mesh } = this.picture, many = this.s.q.id === 'LOW' ? 8 : 22;
    for (let i = 0; i < many && !still; i++) {
      // up at the start, and down again at the end
      const late = i * (1.9 / many), up = (age - starts * 0.5 - late) / 3, down = (end + home + 0.4 - age - late * 0.5) / 2.6, l = Math.min(up, down); if (l <= 0 || l >= 1) continue; const a = i * 2.39996 + l * 7, r = PAD.r * 0.75 * (1 - l) + 1.5 * l + 9 * l * l, high = y + PAD.high + 0.16 + SKY_RISE * l ** 1.7, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, there = soft((1 - l) * 4), k = 0.55 * there;
      this.gears.put('spark', this.turned(x, high, z, a + t, SCALE.spark), Math.hypot(x - eye.x, high - eye.y, z - eye.z), { ground: y, there, lamps: 1.6, spot: 0.2 }); sprites.put(SPRITE.glow, x, high, z, tone[0] * k, tone[1] * k, tone[2] * k, 1.5);
    }
    const fly = soft((age - starts) / 0.8) * soft((starts + flies - age) / 2), beam = Math.max(fly, soft((age - end) / 0.6) * soft((end + home - age) / 1.2)); if (beam > 0) this.put(this.span(p.x, y + PAD.high, p.z, sky.x, sky.y, sky.z, WIDE * 0.5, eye), HOLO.beam, tone, 0.16 * beam);
    if (on <= 0) return; const { elements: e } = mesh.matrixWorld.compose(mesh.position, mesh.quaternion, ONE), low = -HIGH / 2 - 2, wide = WIDE * 0.95 * Math.max(0.05, on), put = (x: number, h: number, w: number, tall: number) => { this.one.set(e[0] * w, e[4] * tall, e[8], sky.x + e[0] * x + e[4] * h, e[1] * w, e[5] * tall, e[9], sky.y + e[1] * x + e[5] * h, e[2] * w, e[6] * tall, e[10], sky.z + e[2] * x + e[6] * h, 0, 0, 0, 1); return this.one; };
    this.put(put(0, low, wide, (WIDE * 0.95) / 16), HOLO.text, tone, 1.5 * on, { cell: lightText(job.thing) }); this.put(put(0, low - 1.6, wide * 0.42, 0.09), HOLO.beam, tone, 1.5 * on);
    // what shines up there lights the square as well
    sprites.put(SPRITE.beam, (p.x + sky.x) / 2, y + 0.06, (p.z + sky.z) / 2, 0.3 * on, 0, 0, 30);
  }
  /** Two fight, and the press is there: it lights them, shows them on its screen, and has its own opinion. */
  private fight(y: number, t: number, eye: Eye, sprites: Sprites, still: boolean) {
    const { press } = this, r = press.ring!, f = press.flight(y), at = press.screen(y); if (!f || !at) return; const { on } = press, place = this.machine('press', f, PINK, false, t, eye, y, sprites, still, new Vector3(r.x, y + 1.1, r.z)), from = place(0, ARMS.press.low, ARMS.press.front);
    if (on <= 0) return; this.put(this.span(...from, r.x, y + 0.1, r.z, 3.4, eye), HOLO.beam, COLD, 0.16 * on); sprites.put(SPRITE.beam, r.x, y + 0.04, r.z, 0.3 * on, 0, 0, 6);
    this.air(at, r.yaw + Math.PI, on, press.line, press.since, from, { x: r.x, y: y + 1.05, z: r.z }, 27, t, eye, still); if (!still) this.photo(from, t, on, sprites);
  }
  /** What is on the air: the picture of the camera, whose programme that is, and a headline that runs through. */
  private air(at: Eye, yaw: number, on: number, line: number, since: number, from: readonly [number, number, number], to: Eye, fov: number, t: number, eye: Eye, still: boolean) {
    const { wide, high, strip, near } = SCREEN, live = this.s.live ?? null, dx = at.x - eye.x, dz = at.z - eye.z, seen = Math.hypot(dx, dz) < near && dx * this.ahead.x + dz * this.ahead.z > -2; if (live && seen) live.aim(new Vector3(...from), new Vector3(to.x, to.y, to.z), fov);
    const open = soft(on * 2), base = this.base.makeRotationY(yaw).setPosition(at.x, at.y, at.z), blink = still ? 1 : 0.35 + 0.65 * Math.round((t * 0.8) % 1), low = -high / 2 - strip * 0.72, up = high / 2 + 0.17;
    this.put(this.at(base, 0, 0, 0, wide, Math.max(0.03, high * open)), HOLO.live, PINK, 1, { own: live && seen ? 1 : 0, goes: soft(on * 2 - 1), long: wide / Math.max(0.03, high * open) });
    // in calm pictures nothing runs: the whole line stands there, a little narrower
    if (line >= 0) this.put(this.at(base, 0, low, 0, wide * open, still ? strip * 0.7 : strip), still ? HOLO.text : HOLO.ticker, PINK, still ? 1.3 * open : open, { goes: since, long: (wide * open) / strip, cell: headText(line) });
    this.put(this.at(base, -wide / 2 + 0.62, up, 0, 1.24, 0.155), HOLO.text, CYAN, 1.1 * open, { cell: pageText(PAGE.sign, 0) }); this.put(this.at(base, wide / 2 - 0.55, up, 0, 1.24, 0.155), HOLO.text, PINK, 1.3 * open, { cell: pageText(PAGE.sign, 1) }); this.put(this.at(base, wide / 2 - 1.12, up, 0, 0.3, 0.3), HOLO.spark, [3.2, 0.1, 0.12], 1.2 * blink * open);
    // it comes out of the drone
    this.put(this.span(...from, at.x, at.y, at.z, wide * 0.9, eye), HOLO.beam, PINK, 0.1 * open);
  }
  /** Now and then it takes a picture as well. */
  private photo([x, y, z]: readonly [number, number, number], t: number, k: number, sprites: Sprites) { const l = (t % 4.3) / 0.16; if (l < 1) sprites.put(SPRITE.burst, x, y, z, 2.2 * (1 - l) * k, 2.4 * (1 - l) * k, 2.7 * (1 - l) * k, 1.9); }
  /** The press at a port: it looks at whoever stands at the desk. */
  private talk(p: Port, job: Job, t: number, eye: Eye, y: number, near: number, sprites: Sprites, still: boolean) {
    const f = pressAt(p, job, y); if (!f) return; const who = deskOf(p, PAD.desk + 0.55), to = { x: who.x, y: y + 1.45, z: who.z }, place = this.machine('press', f, PINK, false, t, eye, y, sprites, still, new Vector3(to.x, to.y, to.z)), from = place(0, ARMS.press.low, ARMS.press.front);
    const on = soft((job.age - TALKS.there + 0.4) / 1.1) * (job.open < 0 ? soft((TALKS.patience - job.age) / 0.8) : soft((TALKS.air - job.open) / 0.8)); if (on <= 0 || near <= 0) return;
    this.put(this.span(...from, to.x, y + 0.1, to.z, 1.7, eye), HOLO.beam, COLD, 0.22 * on * near); sprites.put(SPRITE.beam, to.x, y + 0.05, to.z, 0.4 * on, 0, 0, 3.2);
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw); this.air({ x: p.x - s * 0.7, y: y + 4.1, z: p.z - c * 0.7 }, p.yaw, on, job.open < 0 ? -1 : job.thing, job.open, from, to, 42, t, eye, still); if (!still) this.photo(from, t, on, sprites);
  }

  private port(p: Port, y: number, job: Job | null, t: number, eye: Eye, lit: number, height: (x: number, z: number) => number | null, sprites: Sprites, still: boolean) {
    const { gears, base, body } = this, away = Math.hypot(p.x - eye.x, y - eye.y, p.z - eye.z), near = soft((lit - away) / 10), desk = deskOf(p), flight = job ? parcelAt(p, job.age, y) : null, age = job?.age ?? -1, open = job?.open ?? -1, talks = job?.what === PRESS, art = job?.what === LIGHT, over = flight && !talks && !art ? soft((16 - Math.hypot(flight.x - p.x, flight.z - p.z)) / 14) : 0, glad = open >= 0 && !talks && !art ? soft(open / 0.6) * soft((OPENS.over - open) / 1.5) : 0;
    const calls = art ? (age < LIGHTS.starts + LIGHTS.flies || age > LIGHTS.starts + LIGHTS.flies + LIGHTS.stays ? 1 : 0.3) : talks ? 0.5 : Math.max(job && age < TRIP.down ? 0.5 + 0.5 * over : 0, glad), goes = !job ? 0 : art ? Math.min(1, age / (LIGHTS.starts + LIGHTS.flies + LIGHTS.stays)) : talks ? (open >= 0 ? Math.min(1, open / TALKS.air) : age < TALKS.there ? age / TALKS.there : Math.max(0.01, 1 - (age - TALKS.there) / TALKS.patience)) : age < TRIP.down ? age / TRIP.down : open >= 0 ? 1 : 1 - (age - TRIP.down) / (TRIP.back - TRIP.down), page = !job ? PAGE.free : art ? PAGE.light : talks ? (age < TALKS.there ? PAGE.press : PAGE.air) : open >= 0 ? PAGE.open : age < TRIP.down ? PAGE.comes : age > TRIP.back - 4 ? PAGE.back : PAGE.waits;
    gears.put('pad', this.turned(p.x, y + PAD_MID, p.z, p.yaw, SCALE.pad), away, { ground: y, page: job ? 1 : 0, goes: calls, lamps: 1 + calls, spot: over * 0.35 });
    gears.put('desk', this.turned(desk.x, y + DESK_MID, desk.z, p.yaw, SCALE.desk), Math.hypot(desk.x - eye.x, y - eye.y, desk.z - eye.z), { ground: y, page, goes });
    const slope = (u: number, v: number) => (height(p.x + u, p.z + v) ?? y) - (height(p.x - u, p.z - v) ?? y), east = slope(0.5, 0), south = slope(0, 0.5);
    sprites.put(SPRITE.shade, p.x, y + 0.02, p.z, 0.9, east, south, 3.5); sprites.put(SPRITE.shade, desk.x, y + 0.02, desk.z, 0.9, east, south, 1.7);
    if (near > 0) {
      sprites.put(SPRITE.beam, p.x, y + 0.03, p.z, (0.14 + 0.3 * calls) * near, east, south, 6.5 + calls * 2.5); base.makeRotationY(p.yaw).setPosition(p.x, y, p.z);
      // four thin columns of light at its edge show from far away where something lands; none of them stands before what is shown there. Its name turns to whoever looks
      const tone = talks || art ? PINK : glad > 0 ? WARM : job ? MINT : CYAN, tall = 1.5 + 2.6 * calls; for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.sin(a) * PAD.r, z = Math.cos(a) * PAD.r, before = glad * soft((x * (eye.x - p.x) + z * (eye.z - p.z)) / (PAD.r * Math.hypot(eye.x - p.x, eye.z - p.z)) + 0.6); this.put(this.span(p.x + x, y + PAD.high, p.z + z, p.x + x, y + PAD.high + tall, p.z + z, 0.16, eye), HOLO.beam, tone, (0.55 + 0.5 * calls) * (1 - before) * near); }
      this.put(this.lay(base, PAD.high + 0.02, 2.66), HOLO.ring, tone, (0.28 + 0.4 * calls) * near, { goes: 0.985, own: 1 }); if (!still) { const l = (t * 0.45) % 1; this.put(this.lay(base, PAD.high + 0.03 + l * (0.7 + 1.6 * calls), 2.5 - l * 0.5), HOLO.ring, tone, (0.5 + 0.5 * calls) * (1 - l) * soft(l * 6) * near, { goes: 0.985, own: 1 }); }
      // the name of a picture in the sky has the word, not that of the port
      const sign = near * (1 - glad) * (art ? 1 - soft(age - LIGHTS.starts) * soft((LIGHTS.starts + LIGHTS.flies + LIGHTS.stays - age) / 1.5) : 1), look = Math.atan2(eye.x - desk.x, eye.z - desk.z), bob = y + 1.98 + Math.sin(t * 1.2) * 0.02; const w = 1.5 * Math.max(0.5, Math.min(1, Math.hypot(desk.x - eye.x, desk.z - eye.z) / 4.5)); this.put(this.turned(desk.x, bob, desk.z, look, w, w / 8), HOLO.text, tone, 1.1 * sign, { cell: pageText(0, 0) }); this.line(desk.x, bob - w * 0.093, desk.z, look, w * 0.9, tone, 0.8 * sign);
      // as long as nobody has ordered anything, an empty parcel of light turns over the pad
      if (!job) { const a0 = t * 0.5, w = 0.62, h = 0.44, up = y + 1.12 + Math.sin(t * 1.1) * 0.04; body.makeTranslation(p.x, up, p.z); for (let i = 0; i < 4; i++) { const a = a0 + (i * Math.PI) / 2; this.put(this.at(body, Math.sin(a) * w * 0.5, 0, Math.cos(a) * w * 0.5, w, h, a), HOLO.wire, CYAN, 0.75 * near, { own: i, long: w / h }); } for (const v of [1, -1]) this.put(this.at(body, 0, v * h * 0.5, 0, w, w, a0, Math.PI / 2), HOLO.wire, CYAN, 0.5 * near, { long: 1 }); this.put(this.at(body, 0, -0.42, 0, 0.9, 0.84), HOLO.beam, CYAN, 0.3 * near); this.put(this.at(body, 0, -0.42, 0, 0.9, 0.84, Math.PI / 2), HOLO.beam, CYAN, 0.3 * near); }
    }
    if (!job) return; if (talks) { this.talk(p, job, t, eye, y, near, sprites, still); return; } if (art) return; gears.need('box'); gears.need('parcel'); const gift = GIFT_IDS[job.thing]; if (gift) gears.need(`gift-${gift}`);
    if (flight) this.fly(p, flight, job, t, eye, y, over, sprites, still); this.box(p, job, gift, t, eye, y, near, over, glad, sprites, still);
  }
  /** Upright, turned to one side, with its size. */
  private turned(x: number, y: number, z: number, yaw: number, w: number, h = w, d = w): Matrix4 { return this.one.makeRotationY(yaw).scale(this.size.set(w, h, d)).setPosition(x, y, z); }

  /** A line of small lamps under what is written. */
  private line(x: number, y: number, z: number, yaw: number, long: number, hue: Hue, k: number) { this.put(this.one.makeRotationY(yaw).multiply(this.two.makeRotationZ(Math.PI / 2)).scale(this.size.set(0.014, long, 1)).setPosition(x, y, z), HOLO.bar, hue, k, { goes: 1, long: 0.014 / long }); }

  /** The drone that somebody steers, with a light under it that lies on the roof as long as it reads there. On its pad it goes out and is gone. */
  private film({ port, f, light, mine }: { port: number; f: Flight; light: number; mine: boolean }, t: number, eye: Eye, sprites: Sprites, still: boolean) {
    const { scout } = this.drones, ground = this.drones.height(port) ?? 0, r = ROOF_PLACES.find((e) => e.id === this.drones.ports[port].id), y = this.drones.roofs.get(port), there = mine && scout?.phase === 'lands' ? 1 - soft((scout.age - SCOUT.lands - SCOUT.rests + 1) / 1) : 1; if (Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z) > 150) return;
    const place = this.machine('film', f, CYAN, false, t, eye, ground, sprites, still, r && y !== undefined && light > 0 ? new Vector3(r.x, y, r.z) : undefined, there); if (!r || y === undefined || light <= 0) return;
    const from = place(0, ARMS.film.low, ARMS.film.front); this.put(this.span(...from, r.x, y, r.z, r.wide * 0.55, eye), HOLO.beam, CYAN, 0.5 * Math.min(1, 0.4 + light)); sprites.put(SPRITE.glow, ...from, 0.9, 1.6, 1.9, 0.5);
  }
  /** Something lies flat on a roof, `up` metres further from whoever reads it. */
  private flat(r: RoofPlace, y: number, up: number, w: number, d: number): Matrix4 { const s = Math.sin(r.yaw), c = Math.cos(r.yaw); return this.one.set(c * w, -s * d, 0, r.x - s * up, 0, 0, 1, y, -s * w, -c * d, 0, r.z - c * up, 0, 0, 0, 1); }
  /** A roof with something written on it. Until it was read it is an empty frame under a column of light; a stripe of light that goes over it brings out the letters. */
  private roof(r: RoofPlace, y: number, own: Scout | null, known: boolean, i: number, t: number, eye: Eye, sprites: Sprites) {
    const d = r.wide * 0.4, /* over whatever stands about on a roof: the houses for the stairs are up to 3.1 m, see BuildingsShape */ high = y + 3.9, hue = LIGHT_HUES[i % LIGHT_HUES.length], k = known ? 1 : own?.reads ?? 0, beat = 0.5 + 0.5 * Math.sin(t * 2.4), long = r.wide / d, tall = (r.wide * 0.94) / 5.6;
    this.put(this.flat(r, high - 0.3, 0, r.wide, d), HOLO.panel, hue, known ? 0.55 : 0.4 + 0.3 * beat, { own: i * 0.3, long }); this.put(this.flat(r, high - 0.2, 0, r.wide * 1.06, d * 1.14), HOLO.wire, hue, known ? 0.7 : 0.8 + 0.5 * beat, { long });
    if (k > 0) for (const line of [0, 1]) this.put(this.flat(r, high, (line ? -0.235 : 0.235) * d, r.wide * 0.94, tall), HOLO.text, known ? WARM : hue, 1.5 * soft(k * 1.6 - line * 0.5), { cell: roofText(r.id, line) });
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const s = Math.sin(r.yaw), c = Math.cos(r.yaw), u = (a * r.wide * 1.06) / 2, v = (b * d * 1.14) / 2, g = known ? 0.5 : 0.6 + 0.6 * beat; sprites.put(SPRITE.glow, r.x + c * u - s * v, high, r.z - s * u - c * v, hue[0] * g, hue[1] * g, hue[2] * g, 1.6); }
    if (known) return; if (own && own.reads > 0) this.put(this.flat(r, high + 0.1, (0.5 - ((t * 0.9) % 1)) * d, r.wide, 0.7), HOLO.beam, WHITE_HUE, 2.2, { long });
    // from the street below it only tells where to go
    this.put(this.span(r.x, high, r.z, r.x, high + 52, r.z, 7, eye), HOLO.beam, hue, 0.85 + 0.25 * beat); this.put(this.flat(r, high - 0.1, 0, d * 2.4, d * 2.4), HOLO.ring, hue, 0.7, { goes: (t * 0.45) % 1 });
  }

  /** A drone: four discs of light, lamps at its arms, and a camera that looks at `to`. Gives back where a place in it is in the world. */
  private machine(name: keyof typeof ARMS, f: Flight, hue: Hue, gold: boolean, t: number, eye: Eye, ground: number, sprites: Sprites, still: boolean, to?: Vector3, there = 1) {
    const { body, turn, gears } = this, arms = ARMS[name], away = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z); body.makeRotationY(f.yaw).multiply(turn.makeRotationX(f.pitch)).multiply(turn.makeRotationZ(-f.bank)).setPosition(f.x, f.y, f.z);
    ['rotorFL', 'rotorFR', 'rotorBL', 'rotorBR'].forEach((r, i) => this.part(r).makeRotationY((still ? 0.4 : t * 31) * (i === 0 || i === 3 ? 1 : -1) + i)); if (to) this.part('eye').makeRotationX(Math.max(-0.5, Math.min(1.2, Math.atan2(f.y - to.y, Math.hypot(f.x - to.x, f.z - to.z)) - f.pitch)));
    this.turn.copy(body).scale(this.size.setScalar(SCALE[name])); gears.put(name, this.turn, away, { ground, gold: gold ? 1 : 0, lamps: 1.5, there }, this.turns);
    const fade = soft((90 - away) / 20) * there, e = [...body.elements], place = (x: number, y: number, z: number): [number, number, number] => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? -1 : 1) * arms.x, z = (i < 2 ? 1 : -1) * arms.z; this.put(this.lay(body, arms.y, arms.wide, x, z), HOLO.rotor, hue, 0.9 * fade, { own: 1, goes: (still ? 0 : t * 47) + i });
      // red on its left, green on its right, and a white one that flashes: as on everything that flies
      const [lx, ly, lz] = place(x * 1.13, 0.16, z * 1.13), red = x > 0, k = (i < 2 ? 1 : 0.45) * there; sprites.put(SPRITE.glow, lx, ly, lz, (red ? 1.5 : 0.05) * k, (red ? 0.06 : 1.3) * k, (red ? 0.08 : 0.4) * k, 0.42 * Math.min(1, arms.wide * 1.6));
    }
    const blink = still ? 0.4 : Math.max(0, 1 - (((t * 1.1) % 1) * 9)) + 0.05, [bx, by, bz] = place(0, 0.1, -0.5); sprites.put(SPRITE.glow, bx, by, bz, 2.4 * blink * there, 2.5 * blink * there, 2.7 * blink * there, 1.1 * Math.min(1, arms.wide * 1.6)); return place;
  }

  /** The one with the parcel: a beam on the place where it comes down. */
  private fly(p: Port, f: Flight, job: Job, t: number, eye: Eye, ground: number, over: number, sprites: Sprites, still: boolean) {
    const place = this.machine('parcel', f, job.gold ? WARM : CYAN, job.gold, t, eye, ground, sprites, still);
    const [ex, ey, ez] = place(0, -0.28, 0.18); sprites.put(SPRITE.glow, ex, ey, ez, 0.5, 0.8, 1, 0.5); if (over <= 0) return;
    this.put(this.span(ex, ey, ez, p.x, ground + PAD.high, p.z, 2.5, eye), HOLO.beam, COLD, 0.5 * over); sprites.put(SPRITE.beam, p.x, ground + 0.05, p.z, 0.5 * over, 0, 0, 4.4); if (still) return;
    // its wind drives a little mist away from the pad
    for (let i = 0; i < 10; i++) { const u = t * 0.9 + i * 0.37, l = u - Math.floor(u), a = i * 2.4 + Math.floor(u) * 1.7, r = 1.1 + l * 2.6; sprites.put(SPRITE.steam, p.x + Math.sin(a) * r, ground + 0.12 + l * 0.2, p.z + Math.cos(a) * r, 0.2, 0.3, 0.36, 0.5 + l * 1.3, 0.25 + l * 0.7); }
  }

  /** The parcel on its ropes of light, on the pad, and what comes out of it. */
  private box(p: Port, job: Job, gift: GiftId | undefined, t: number, eye: Eye, ground: number, near: number, over: number, glad: number, sprites: Sprites, still: boolean) {
    const b = boxAt(p, job.age, ground); if (!b) return; const { body, gears, base } = this, { open } = job, away = Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z), size = SCALE.box, back = open < 0 ? soft((TRIP.back - job.age) / 1.6) : soft((OPENS.over - open) / 1.3);
    // the flaps spring open, a little further than they stay
    const f = open < 0 ? 0 : soft(open / OPENS.flaps), hop = open > 0 && open < 1.6 ? Math.sin(open * 11) * Math.exp(-open * 4) * 0.35 : 0, shut = SHUT * (1 - f) + hop * (1 - f * 0.4), jump = open > 0 && open < 0.5 && !still ? Math.sin(open * Math.PI * 2) * 0.05 : 0;
    this.part('flapL').makeRotationZ(shut - 0.05 * (1 - f)); this.part('flapR').makeRotationZ(0.05 * (1 - f) - shut); this.part('flapF').makeRotationX(-shut); this.part('flapB').makeRotationX(shut);
    gears.put('box', body.makeRotationY(b.yaw).scale(this.size.setScalar(size)).setPosition(b.x, b.y + 0.09 * size + Math.max(0, jump), b.z), away, { ground, there: back, spot: 0.12 + 0.3 * over, flash: glad * 0.14 }, this.turns);
    if (b.held) {
      // four ropes of light; once the parcel stands they run back up
      const fl = parcelAt(p, job.age, ground)!, s = Math.sin(b.yaw), c = Math.cos(b.yaw), up = soft((job.age - TRIP.down) / 0.45), top = fl.y - HOLDS * 0.7, low = b.y + PARCEL * 0.5, foot = low + (top - low) * up; for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const ax = x * 0.2, az = z * 0.2, ox = ax * c + az * s, oz = az * c - ax * s; if (b.down > 0.01) this.put(this.span(fl.x + ox * 0.7, top, fl.z + oz * 0.7, b.x + ox, foot, b.z + oz, 0.045, eye), HOLO.beam, MINT, 2.1 * (1 - up)); }
      this.put(this.at(base.makeRotationY(b.yaw).setPosition(b.x, b.y, b.z), 0, 0, 0, PARCEL * 1.14, PARCEL * 1.1, Math.atan2(eye.x - b.x, eye.z - b.z) - b.yaw), HOLO.wire, MINT, 0.5 * (1 - up), { long: 1 });
    }
    if (near <= 0) return; base.makeRotationY(p.yaw).setPosition(p.x, ground, p.z); const look = Math.atan2(eye.x - p.x, eye.z - p.z), since = job.age - TRIP.down;
    if (since > 0 && since < 1.2 && !still) this.put(this.lay(base, PAD.high + 0.05, 5.4), HOLO.ring, MINT, near, { goes: since / 1.2 });
    if (open < 0) { if (since > 0) { const k = 0.6 + 0.4 * Math.sin(t * 3.2), rise = b.y + 0.52 + Math.sin(t * 2.1) * 0.03; this.put(this.turned(p.x, rise, p.z, look, 1.0, 0.125), HOLO.text, WARM, (0.7 + 0.5 * k) * back * near, { cell: pageText(2, 1) }); sprites.put(SPRITE.glow, p.x, b.y + 0.25, p.z, 0.5 * k * back, 0.3 * k * back, 0.1 * k * back, 1.3); } return; }
    // light bursts out of it, rings run over the square, papers and sparks fly, and up comes the present
    const g = soft(open / 0.5) * back, rise = soft((open - 0.45) / (OPENS.up - 0.45)), lid = b.y + PARCEL * 0.5, flash = still ? 0 : Math.max(0, 1 - Math.abs(open - 0.45) * 2.4), mid = lid + RISE * rise - 0.3 * (1 - rise);
    this.put(this.span(p.x, lid - 0.2, p.z, p.x, lid + 3.4 * g, p.z, 1.5, eye), HOLO.beam, WARM, 1.25 * g * (1 - 0.72 * rise) * near); this.put(this.span(p.x, lid - 0.1, p.z, p.x, lid + 24 * soft(open * 1.1), p.z, 0.9, eye), HOLO.beam, [2.2, 1.2, 2.2], 0.9 * g * soft((3.4 - open) / 2)); sprites.put(SPRITE.burst, p.x, lid + 0.2, p.z, 2.6 * flash + 0.4 * g * (1 - 0.85 * rise), 1.7 * flash + 0.25 * g * (1 - 0.85 * rise), 0.7 * flash + 0.08 * g * (1 - 0.85 * rise), 2.6 + 3 * flash); sprites.put(SPRITE.pool, p.x, ground + 0.06, p.z, 0.6 * g + 0.6 * flash, 0, 0, 8);
    if (!still) for (const [late, hue, r] of [[0.35, WARM, 15], [0.7, PINK, 19], [1.05, CYAN, 23]] as const) { const l = (open - late) / 1.7; if (l > 0 && l < 1) this.put(this.lay(base, 0.1 + late * 0.05, r), HOLO.ring, hue, 0.95 * (1 - l) * near, { goes: l }); }
    if (!still) for (let i = 0; i < 16; i++) { const l = (open - 0.35 - (i % 4) * 0.07) / (3.6 + (i % 5) * 0.5); if (l <= 0 || l >= 1) continue; const a = i * 2.4, r = 0.2 + 2.1 * (1 - (1 - l) ** 2.4), up = lid + 2.4 * (1 - (1 - Math.min(1, l * 2.6)) ** 2) - 2.3 * Math.max(0, l - 0.25) ** 1.3; this.put(this.turned(p.x + Math.sin(a) * r, up, p.z + Math.cos(a) * r, a + open * (2 + (i % 3)), 0.14, 0.19).multiply(this.two.makeRotationX(open * (1.6 + (i % 4) * 0.5))), HOLO.paper, [WARM, CYAN, PINK, MINT][i % 4], 1.1 * soft((1 - l) * 4) * near, { long: 0.72 }); }
    if (!gift || rise <= 0) return; const [s, m] = LOOKS[gift] ?? [0.4, 0], grown = 0.25 + 0.75 * rise, from = p.yaw + 0.35;
    gears.put(`gift-${gift}`, body.makeRotationY(still ? from : from + (open - 3.4) * 0.7).scale(this.size.setScalar(s * grown)).setPosition(p.x, mid - m * s * grown + Math.sin(t * 1.6) * 0.025, p.z), away, { ground, there: Math.min(1, rise * 2.4) * back, spot: 0.6, flash: 0.1 + flash * 0.5 + 0.8 * (1 - back) });
    // a ring of light carries it, and its name stands over it
    const k = soft((open - 1.5) / 0.7) * back * near; this.put(this.lay(base, mid - ground - 0.52, 1.15), HOLO.ring, WARM, 1.2 * k, { goes: 0.985, own: 1 }); this.put(this.lay(base, mid - ground - 0.5, 0.95 + 0.08 * Math.sin(t * 2)), HOLO.ring, PINK, 0.7 * k, { goes: 0.985, own: 1 }); const wide = Math.max(0.05, k) * 2.3; this.put(this.turned(p.x, mid + 0.68, p.z, look, wide, 0.144), HOLO.text, WARM, 1.35 * k, { cell: giftText(job.thing) }); this.line(p.x, mid + 0.575, p.z, look, wide * 0.8, PINK, k);
    if (!still) for (let i = 0; i < 8; i++) { const a = t * 1.3 + (i * Math.PI) / 4, r = 0.66 + 0.06 * Math.sin(t * 2 + i), h = mid + Math.sin(t * 1.7 + i * 1.9) * 0.4; this.put(this.turned(p.x + Math.sin(a) * r, h, p.z + Math.cos(a) * r, look, 0.11), HOLO.spark, i % 2 ? WARM : CYAN, k); }
  }
}
