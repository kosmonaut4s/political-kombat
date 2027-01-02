import { type BufferGeometry, ConeGeometry, CylinderGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Object3D, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { tr } from '@/i18n';
import { audio } from '@/game/audio/AudioManager';
import type { Ground } from '../core/Ground';
import { AXIS, DESK, GROWN, KIT, lying, PAD, PARTS, type Part, type Rocket, STAND, has } from '../rocket/plan';
import type { Extra } from '../WorldSession';
import { box, part, warm } from './city/LifeShape';
import type { Shared } from './city/shared';
import { block, Kit, ramp, type Screen, write } from './EggKit';
import { FLOODS, ghostLook, jetLook, type Model, padLook, type Piece, piece, rocketLook, site, thingLook, towerLook } from './RocketLook';

/** Metres from which on the site is fetched, and up to which something that lies in the street is seen; within which it can be picked up and is heard. */
const FAR = 750, SEEN = 95, TAKE = 3.2, HEARD = 32;
/** Seconds that putting in a part takes, and where the tanks at the sides end. */
const WELD = 3.4, SIDE = 20.5;
/** Seconds of the films: when the engines start, when it takes off, and when it has landed. */
export const LAUNCH = { fire: 8.2, lift: 10.4 } as const, LANDING = { down: 7.4 } as const;
/** Metres above its stand, `t` seconds after it has taken off or before it lands. */
export const climb = (t: number): number => (t <= 0 ? 0 : 1.9 * t ** 2.1);

/** Clouds that roll away over the ground from the fire. `uT`: seconds since it started, and below 0 none. */
function smoke(kit: Kit, state: { uFire: { value: number } }): { mesh: Mesh; t: { value: number } } {
  const n = kit.fine ? 150 : 70, t = { value: -1 }, g = kit.d.add(new InstancedBufferGeometry()), q = new PlaneGeometry(1, 1), seed = new Float32Array(n * 4); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  for (let i = 0; i < n; i++) seed.set([(i * 0.618) % 1, (i * 0.381) % 1, (i * 0.747) % 1, (i / n) * 7], i * 4); g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
  const mesh = new Mesh(g, kit.d.add(new ShaderMaterial({ uniforms: { uT: t, uFire: state.uFire }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uT; varying vec2 vQ; varying float vAge, vLow, vOdd;
      void main() {
        float age = uT - aSeed.w, a = aSeed.x * 6.2832, k = 1.0 - exp( - max( 0.0, age ) * 0.9 ); vAge = age; vQ = uv * 2.0 - 1.0; vOdd = aSeed.y; vec3 p = vec3( cos( a ), 0.0, sin( a ) ) * ( 2.5 + ( 15.0 + 14.0 * aSeed.y ) * k ); p.y = 1.0 + age * ( 0.5 + 1.3 * aSeed.z ); vLow = p.y;
        vec4 e = modelViewMatrix * vec4( p, 1.0 ); float s = age < 0.0 || age > 9.0 ? 0.0 : 2.5 + 7.5 * k, c = cos( a + age * 0.3 ), w = sin( a + age * 0.3 ); e.xy += mat2( c, w, - w, c ) * position.xy * s; gl_Position = projectionMatrix * e; }`,
    fragmentShader: /* glsl */`uniform float uFire; varying vec2 vQ; varying float vAge, vLow, vOdd;
      void main() { float r = length( vQ ), lump = 0.75 + 0.25 * sin( vQ.x * 7.0 + vOdd * 30.0 ) * sin( vQ.y * 6.0 - vOdd * 20.0 ), a = ( 1.0 - smoothstep( 0.15, 1.0, r / lump ) ) * 0.5 * smoothstep( 0.0, 0.25, vAge ) * ( 1.0 - smoothstep( 3.5, 9.0, vAge ) ); if ( a < 0.004 ) discard;
        gl_FragColor = vec4( mix( vec3( 0.2, 0.21, 0.27 ), vec3( 0.42, 0.4, 0.5 ), 0.5 + 0.5 * vQ.y ) + vec3( 1.0, 0.45, 0.14 ) * uFire * exp( - vLow * 0.25 - vAge * 0.5 ) * 1.4, a ); }`,
  }))); q.dispose(); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 3; return { mesh, t };
}

/** The space port on the meadow by the river, and the parts of the rocket where they lie in the city. */
export class RocketSite implements Extra {
  private readonly root = new Group(); private readonly port = new Group(); private readonly ship = new Group(); private readonly foot = { value: new Vector3() };
  private readonly kit: Kit; private readonly state = site(); private gone = false; private asked = false; private ready = false;
  private board: Screen | null = null; private sky: { power(k: number): void } | null = null; private cloud: ReturnType<typeof smoke> | null = null; private jets: Mesh[] = [];
  private lies: { part: Part; kit: Kit; body: Object3D; ping: number; glow: { power(k: number): void }; y: number } | null = null; private loading: string | null = null;
  /** how many parts the picture shows, and seconds since the last one was put in */ private shown = 0; private weld = Infinity; private act: { land: boolean; t: number } | null = null;
  constructor(world: Object3D, private readonly s: Shared, private readonly ground: Ground, private readonly rocket: () => Rocket, private readonly fine: boolean) {
    this.kit = new Kit(fine); this.root.userData.layer = true; this.port.userData.layer = true; this.root.add(this.port); this.port.position.set(AXIS.x, 0, AXIS.z); this.port.visible = false; world.add(this.root); this.shown = rocket().built;
  }
  /** Whether everything of the site is there for a film. */
  get there(): boolean { return this.ready; }
  get waits(): boolean { return this.asked && !this.ready && !this.gone; }

  private async build(): Promise<void> {
    const { s, kit, state, foot, port, ship } = this, [rocket, tower, panel] = await Promise.all((['rocket', 'tower', 'panel'] as const).map((m) => piece(kit.d, m))); if (this.gone) return;
    const put = (shape: BufferGeometry, look: ShaderMaterial, to: Object3D = port) => { const m = new Mesh(shape, look); m.onBeforeRender = () => { foot.value.setFromMatrixPosition(port.matrixWorld).y += PAD.top; }; to.add(m); return m; };
    const pad = padLook(kit.d, s, state, foot), all: Mesh[] = [];
    for (let k = 0; k < PAD.steps; k++) { const top = PAD.top - k * PAD.rise, m = put(kit.d.add(new CylinderGeometry(PAD.r + k * PAD.tread, PAD.r + k * PAD.tread, PAD.rise + (k === PAD.steps - 1 ? 1.5 : 0), 96, 1).translate(0, top - (PAD.rise + (k === PAD.steps - 1 ? 1.5 : 0)) / 2, 0)), pad); m.position.x = PAD.aside; all.push(m); }
    all.push(put(tower.shape, towerLook(kit.d, s, state, foot))); all.at(-1)!.position.y = PAD.top;
    ship.scale.setScalar(STAND.scale); ship.rotation.y = STAND.turn; ship.position.y = PAD.top + STAND.y; port.add(ship);
    all.push(put(rocket.shape, rocketLook(kit.d, s, state, rocket.maps!, foot), ship), put(rocket.shape, ghostLook(kit.d, s, state, foot), ship));
    const jet = jetLook(kit.d, s.uniforms.uTime, state), cone = kit.d.add(new CylinderGeometry(1.15, 0.35, 1, 24, 12, true).translate(0, -0.5, 0));
    for (const [x, z] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const m = new Mesh(cone, jet); m.position.set(x, 0.5, z); m.scale.set(x || z ? 0.8 : 1, 20, x || z ? 0.8 : 1); m.visible = false; ship.add(m); this.jets.push(m); all.push(m); }
    const desk = put(panel.shape, thingLook(kit.d, s, state, panel.maps!, foot)); desk.position.set(DESK.x - AXIS.x, PAD.top, DESK.z - AXIS.z - 0.72); all.push(desk);
    // the floodlights with their beams, and a lamp at the top of the tower
    const on = new Group(); on.position.y = PAD.top; port.add(on);
    FLOODS.forEach(([x, , z], i) => {
      const g = kit.joint(x, 0, z, on), turn = Math.atan2(-x, -z); g.rotation.y = turn; const head = kit.joint(0, 0.62, 0, g); head.rotation.x = -0.95;
      kit.solid([part(block(0.9, 0.16, 0.7, 0, 0, 0), [0.07, 0.075, 0.09]), part(block(0.09, 0.62, 0.3, -0.44, 0.1, 0), [0.16, 0.17, 0.19]), part(block(0.09, 0.62, 0.3, 0.44, 0.1, 0), [0.16, 0.17, 0.19])], g);
      kit.solid([part(block(0.76, 0.5, 0.34, 0, -0.25, 0), [0.1, 0.105, 0.12]), ...[-0.24, 0, 0.24].map((a) => part(box(0.2, 0.4, 0.02, a, 0, 0.18), [0.9, 0.95, 1], 1.8))], head);
      const hue = ['#ffdcae', '#4dccff', '#ff4db8', '#8c99ff'][i]; kit.halo(hue, 2.6, 0, 0, 0.3, head).power(0.9);
      if (this.fine) kit.clear(new ConeGeometry(4.2, 38, 24, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 19), hue, 0.05, head, 1);
    });
    const top = kit.halo('#ff3322', 5, 8, PAD.top + 42.3, 0, port); this.sky = top;
    this.board = kit.screen(8.4, 1.8, 1024, (c, w, h, text) => this.write(c, w, h, String(text)), this.says(), { bright: 1.15, to: port }); this.board.mesh.position.set(4.1, PAD.top + 2.92, 7.5);
    const back = kit.solid([part(block(8.7, 2.06, 0.1, 0, -1.03, 0), [0.05, 0.055, 0.07])], port); back.position.set(4.1, PAD.top + 2.92, 7.43);
    this.cloud = smoke(kit, state); this.cloud.mesh.position.set(0, PAD.top, 0); port.add(this.cloud.mesh); port.add(kit.group);
    for (const m of all) await this.warm(m);
    if (this.gone) return; for (const m of all) m.visible = true; for (const m of this.jets) m.visible = false; this.ready = true; port.visible = true;
  }
  /** `warm` takes a shape out of its place for that, so it is put back. */
  private async warm(m: Mesh): Promise<void> { const home = m.parent!; await warm(this.s, this.root, m).catch(() => undefined); home.add(m); }
  /** What stands on the board at the foot of the tower. */
  private says(): string { const r = this.rocket(), kitted = KIT.filter((p) => has(r, p)).length; return !r.begun ? 'x' : `${r.built}|${kitted}`; }
  private write(c: CanvasRenderingContext2D, w: number, h: number, state: string) {
    c.fillStyle = '#04070d'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0bd0ff'); g.addColorStop(1, '#ff2f9e'); c.fillStyle = g; c.fillRect(0, h - 10, w, 10); c.fillRect(0, 0, w, 5);
    write(c, tr('RAUMHAFEN BERLIN-MITTE'), w / 2, h * 0.28, h * 0.34, w * 0.94, '#eaf8ff', 900); const [built, kitted] = state.split('|').map(Number), full = built === PARTS.length && kitted === KIT.length;
    write(c, state === 'x' ? tr('ERÖFFNUNG: NÄCHSTES JAHR. WIE JEDES JAHR.') : full ? tr('STARTKLAR. ZIEL: PIXELWELT') : tr('RAKETE {a}/{b} · AUSRÜSTUNG {c}/{d}', { a: built, b: PARTS.length, c: kitted, d: KIT.length }), w / 2, h * 0.68, h * 0.25, w * 0.92, full ? '#7dff9b' : '#ffc14d', 700);
  }
  /** Something is put in, with sparks and a light that can be seen from far away. */
  install() { this.shown = this.rocket().built; this.weld = 0; }
  /** The films move the rocket: seconds since it began, null when it is over. */
  play(t: number | null, land = false) {
    const dt = t === null || !this.act ? 0 : Math.max(0, t - this.act.t); this.act = t === null ? null : { land, t }; if (t === null) this.weld = Infinity;
    // the city itself stands still while a film is on
    if (this.ready) this.move(dt, this.rocket(), this.s.uniforms.uTime.value + (t ?? 0));
  }

  /** What lies in front of somebody and can be picked up. */
  nearest(x: number, z: number): Part | null { const l = this.lies; if (!l || !('find' in l.part.how)) return null; const [a, b] = l.part.how.find; return Math.hypot(a - x, b - z) < TAKE ? l.part : null; }
  atDesk(x: number, y: number, z: number): boolean { return Math.hypot(DESK.x - x, DESK.z - z) < DESK.reach && Math.abs(y - PAD.top) < 1; }

  private async lay(p: Part, x: number, z: number): Promise<void> {
    this.loading = p.id; const kit = new Kit(this.fine);
    try {
      const m: Piece = await piece(kit.d, p.model as Model), y = this.ground.height(x, z); if (this.gone || this.loading !== p.id || y === null) { kit.dispose(); return; }
      const state = site(), foot = { value: new Vector3() }, body = new Group(), g = kit.group; state.uFlood.value = 0; g.position.set(x, y, z); this.root.add(g); g.add(body);
      const mesh = new Mesh(m.shape, thingLook(kit.d, this.s, state, m.maps!, foot)); mesh.onBeforeRender = () => foot.value.setFromMatrixPosition(g.matrixWorld); const k = ({ helmet: 1.7, oxygen: 1.35 } as Partial<Record<Model, number>>)[p.model!] ?? 1; mesh.scale.setScalar(k); body.add(mesh);
      kit.solid([part(new CylinderGeometry(0.85, 0.95, 0.16, 32).translate(0, 0.08, 0), [0.07, 0.075, 0.09]), part(new CylinderGeometry(0.87, 0.87, 0.03, 32).translate(0, 0.145, 0), [0.1, 0.8, 1], 1.3)]);
      kit.clear(new CylinderGeometry(0.5, 0.75, 26, 20, 1, true).translate(0, 13, 0), '#19c8ff', 0.2, g, -1); const glow = kit.halo('#2ad0ff', 3.4, 0, 1, 0); kit.shade(3, 3);
      await this.warm(mesh); if (this.gone || this.loading !== p.id) { kit.dispose(); return; } mesh.visible = true; this.lies = { part: p, kit, body, ping: 0, glow, y };
    } catch (e) { kit.dispose(); console.error('Rakete: Teil fehlt', e); } finally { if (this.loading === p.id) this.loading = null; }
  }

  update(dt: number, x: number, z: number): void {
    const time = this.s.uniforms.uTime.value, r = this.rocket(), d = Math.hypot(x - AXIS.x, z - AXIS.z); this.kit.time.value = time;
    if (!this.asked && d < FAR) { this.asked = true; this.build().catch((e: unknown) => console.error('Raumhafen', e)); }
    if (this.ready) this.move(dt, r, time);
    // at most one part lies near: they are in different districts
    let l = this.lies; const open = lying(r).find(({ how: { find: [a, b] } }) => Math.hypot(a - x, b - z) < SEEN);
    if (l && l.part.id !== open?.id) { l.kit.dispose(); l = this.lies = null; }
    if (open && !l && !this.loading) void this.lay(open, open.how.find[0], open.how.find[1]);
    if (l && 'find' in l.part.how) {
      const [a, b] = l.part.how.find, far = Math.hypot(a - x, b - z); l.body.rotation.y = time * 0.5; l.body.position.y = 0.28 + 0.07 * Math.sin(time * 1.7); l.glow.power(0.28 + 0.1 * Math.sin(time * 3)); l.kit.time.value = time;
      if ((l.ping -= dt) < 0) { l.ping = 2.6; if (far < HEARD) audio.play('uiMove', { rate: 0.55, gain: 0.5 * (1 - far / HEARD) ** 1.5 }); }
    }
  }
  private move(dt: number, r: Rocket, time: number) {
    const { state: u, act, ship, cloud } = this; this.weld += dt;
    const k = ramp(this.weld, 0, WELD), was = Math.max(0, this.shown - 1), welding = this.weld < WELD; if (!welding) this.shown = r.built;
    let up: number = welding ? GROWN[was] + (GROWN[this.shown] - GROWN[was]) * k : GROWN[this.shown], side = this.shown > 3 || (this.shown === 3 && !welding) ? SIDE : this.shown === 3 ? 3.4 + (SIDE - 3.4) * k : 0, fire = 0, rise = 0, puff = -1;
    if (act) {
      up = GROWN[PARTS.length]; side = SIDE; const { t } = act;
      if (act.land) { rise = climb((LANDING.down - t) * 1.05); fire = 1 - ramp(t, LANDING.down, LANDING.down + 0.9); puff = t - LANDING.down + 2.6; } else { rise = climb(t - LAUNCH.lift); fire = ramp(t, LAUNCH.fire, LAUNCH.fire + 0.7); puff = t - LAUNCH.fire; }
    }
    u.uUp.value = up; u.uSide.value = side; u.uWeld.value = welding ? 0.6 + 0.4 * Math.sin(time * 47) * Math.sin(time * 31) : 0; u.uFire.value = fire; u.uRise.value = rise + STAND.y;
    ship.position.y = PAD.top + STAND.y + rise + (fire > 0 && rise < 0.5 ? 0.02 * Math.sin(time * 90) * fire : 0); for (const j of this.jets) { j.visible = fire > 0.01; j.scale.y = (9 + 15 * Math.min(1, rise / 30)) * fire + 0.01; }
    if (cloud) { cloud.mesh.visible = puff > 0; cloud.t.value = puff; }
    this.sky?.power(Math.sin(time * 2.6) > 0.2 ? 1.3 : 0.06); this.board?.put(this.says());
  }
  dispose(): void { this.gone = true; this.loading = null; this.lies?.kit.dispose(); this.lies = null; this.kit.dispose(); this.root.removeFromParent(); }
}
