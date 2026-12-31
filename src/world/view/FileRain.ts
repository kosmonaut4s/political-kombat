import { AdditiveBlending, type CanvasTexture, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, MathUtils, Mesh, type Object3D as Thing, Object3D, PlaneGeometry, RingGeometry, ShaderMaterial, SRGBColorSpace } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { markActor } from '@/game/rendering/PlanarReflection';
import type { Ground } from '../core/Ground';
import { CATCH, type FestPlace, SHEET, sheetAt } from '../guide/fests';
import { fog } from './city/LifeShape';
import { pieces } from './city/Pieces';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';
import { hill, Kit, ramp, write } from './EggKit';
import { beam } from './FestLook';

type Spot = { x: number; y: number; z: number };
/** Seconds in which the case comes down before it bursts, and until a file that was caught is with whoever has it. */
const COMES = 11, CAUGHT = 0.6;
/** Files at the same time at most, loose sheets of paper around them, metres from the hinges of the case to its middle, and how many times as large as in its file it hangs there. */
const MOST = Math.ceil((SHEET.falls + SHEET.lies) / SHEET.every) + 6, LOOSE = 420, HINGE = 2.45, HUGE = 2.6;
/** Seconds after it was won: the stamp begins to fall, hits the ground and goes up again. */
const STAMP = { falls: 1.1, hits: 1.75, up: 4.6 };

/** The cover of a file, in the language of the player. */
function cover(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = '#d9a253'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgb(90 50 10 / 0.35)'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28);
  c.fillStyle = '#f6efdc'; c.fillRect(w * 0.24, h * 0.12, w * 0.62, h * 0.2); c.fillStyle = '#5b4a34'; for (let i = 0; i < 3; i++) c.fillRect(w * 0.29, h * (0.165 + i * 0.05), w * [0.5, 0.42, 0.3][i], h * 0.014);
  c.fillStyle = '#17110a'; for (const [y, l] of [[0.4, 0.55], [0.445, 0.38]]) c.fillRect(w * 0.27, h * y, w * l, h * 0.026);
  c.save(); c.translate(w * 0.55, h * 0.68); c.rotate(-0.32); c.strokeStyle = '#e0122e'; c.lineWidth = h * 0.02; c.strokeRect(-w * 0.36, -h * 0.095, w * 0.72, h * 0.19); write(c, 'GEHEIM', 0, h * 0.008, h * 0.16, w * 0.64, '#e0122e', 900); c.restore();
}
function done(c: CanvasRenderingContext2D, w: number, h: number) {
  c.clearRect(0, 0, w, h); c.strokeStyle = '#ff2440'; c.lineWidth = h * 0.07; c.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84); c.lineWidth = h * 0.02; c.strokeRect(h * 0.17, h * 0.17, w - h * 0.34, h * 0.66); write(c, 'ERLEDIGT', w / 2, h * 0.53, h * 0.52, w * 0.82, '#ff2440', 900);
  // rubber never prints everywhere
  c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 420; i++) { const s = 1 + ((i * 37) % 7); c.globalAlpha = 0.25 + ((i * 13) % 60) / 100; c.fillRect((i * 7919) % w, (i * 104729) % h, s * 2, s); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}

/** Leather, brass and paper in the light of the street; the lining, the wheels of the locks and the red stripes shine by themselves. The numbers are those of tools/fest/files.py. */
function filesLook({ uniforms: { uTime, uGlow, uHaze }, around }: Shared, art: CanvasTexture, uOpen: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, uOpen, uArt: { value: art }, ...around, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 _part; varying vec3 vN, vSpot; varying vec2 vUv; varying float vOpen; flat varying float vKind;
      #include <fog_pars_vertex>
      void main() {
        #ifdef USE_INSTANCING
        mat4 at = modelMatrix * instanceMatrix;
        #else
        mat4 at = modelMatrix;
        #endif
        vKind = _part.x; vOpen = _part.y / 255.0; vUv = uv / 4096.0; vN = mat3( at ) * normal; vSpot = ( at * vec4( position, 1.0 ) ).xyz;
        vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStill, uOpen; uniform vec3 uHaze; uniform sampler2D uArt; varying vec3 vN, vSpot; varying vec2 vUv; varying float vOpen; flat varying float vKind;
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
      const vec3 PAINT[ 12 ] = vec3[]( vec3( 0.16, 0.032, 0.02 ), vec3( 0.3, 0.135, 0.018 ), vec3( 0.7, 0.42, 0.2 ), vec3( 0.75, 0.72, 0.64 ), vec3( 0.55, 0.33, 0.12 ), vec3( 0.7, 0.02, 0.04 ), vec3( 0.28, 0.09, 0.028 ), vec3( 0.42, 0.012, 0.02 ), vec3( 0.7, 0.45, 0.2 ), vec3( 0.05, 0.05, 0.055 ), vec3( 0.02 ), vec3( 1.0 ) );
      void main() {
        int kind = int( vKind + 0.5 ); vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ), g = glowAt( vSpot.xz + n.xz * 0.8 ), paint = kind == 11 ? texture2D( uArt, vUv ).rgb : PAINT[ kind ];
        bool brass = kind == 1; float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ), gloss = brass ? 1.0 : kind == 9 ? 0.6 : kind == 6 ? 0.2 : kind == 0 ? 0.1 : 0.03, line = ( r.y - 0.14 ) * 4.5;
        // leather has a grain, and wood its rings
        if ( kind == 0 ) paint *= 0.8 + 0.4 * fract( sin( dot( floor( vUv * 34.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * ( 1.0 - smoothstep( 0.2, 1.0, fwidth( vUv.x * 34.0 ) ) ); if ( kind == 6 ) paint *= 0.75 + 0.35 * sin( vUv.x * 22.0 + 2.5 * sin( vUv.y * 3.0 ) );
        vec4 city = cityIn( vSpot, r, brass ? 2.0 : 3.6 ); vec3 seen = mix( g * 0.6 + uHaze * 0.6, city.rgb, city.a ) + 0.5 * exp( - line * line ) + 0.12 * smoothstep( -0.2, 0.9, r.y );
        vec3 c = paint * dusk( n, g, 2.0, vOpen ) * 1.9 + ( brass ? vec3( 1.0, 0.66, 0.2 ) : vec3( 0.7 ) ) * seen * ( gloss + 0.25 * rim ) * mix( 0.35, 1.0, vOpen );
        // what lies in the case and falls out of it is lit from inside
        if ( kind == 2 ) c += vec3( 1.5, 0.72, 0.22 ) * uOpen * ( 0.8 + 0.2 * sin( uTime * mix( 5.0, 0.8, uStill ) ) ); else if ( kind == 5 ) c += vec3( 1.5, 0.05, 0.1 ); else if ( kind == 10 ) c = vec3( 0.1, 1.35, 2.3 ); else if ( kind == 3 || kind == 4 || kind == 11 ) c += paint * vec3( 0.75, 0.62, 0.45 );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  });
}

/** Over every file stands a shaft of light, so that one sees from the other side of the square where it comes down; when it is about to go it gets red. */
const shaftLook = (time: { value: number }) => new ShaderMaterial({
  uniforms: { uTime: time, ...fog() }, fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  vertexShader: `attribute vec2 aLook; varying vec2 vAt, vLook; varying float vFogDepth;
    void main() { vec4 at = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); vec2 side = normalize( vec2( cameraPosition.z - at.z, at.x - cameraPosition.x ) + 1e-4 ); at.xyz += vec3( side.x, 0.0, side.y ) * position.x * 1.5 + vec3( 0.0, position.y * 7.0, 0.0 ); vAt = position.xy; vLook = aLook; vec4 p = viewMatrix * at; vFogDepth = - p.z; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float uTime, fogDensity; varying vec2 vAt, vLook; varying float vFogDepth;
    void main() { float x = vAt.x * 2.0, core = exp( - x * x * 26.0 ) + 0.35 * exp( - x * x * 5.0 ), up = ( 1.0 - vAt.y ) * smoothstep( 0.0, 0.03, vAt.y ), last = 1.0 - smoothstep( 0.0, 0.3, vLook.y ), beat = mix( 1.0, 0.55 + 0.45 * sin( uTime * 9.0 ), last );
      gl_FragColor = vec4( mix( vec3( 1.0, 0.68, 0.2 ), vec3( 1.4, 0.08, 0.1 ), last ) * core * up * up * beat * vLook.x * 0.95 * exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 1.0 ); }`,
});

/** Loose sheets that fly out of the case and sail down around it; the graphics chip alone knows where they are. */
const looseLook = (time: { value: number }, flow: { value: number }, whirl: { value: number }, { uniforms: { uGlow } }: Shared) => new ShaderMaterial({
  uniforms: { uTime: time, uFlow: flow, uWhirl: whirl, uGlow, ...fog() }, fog: true, side: DoubleSide,
  vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uTime, uFlow, uWhirl; varying vec3 vN, vSpot; varying float vThere;
    #include <fog_pars_vertex>
    void main() {
      float life = 9.0 + 5.0 * aSeed.y, t = uTime / life + aSeed.x, u = fract( t ), turn = aSeed.z * 6.283 + uTime * ( 0.25 + 0.5 * aSeed.w ), out_ = 3.0 + 27.0 * sqrt( u ) * ( 0.35 + 0.65 * aSeed.w );
      // when it is won all of them are drawn into one great whirl
      out_ = mix( out_, 1.5 + 9.0 * u * u, uWhirl ); turn += uWhirl * ( 2.0 + 9.0 * ( 1.0 - u ) ) + 2.0 * u;
      vec3 at = vec3( cos( turn ) * out_, ${SHEET.high.toFixed(1)} * mix( 1.0 - u, u, uWhirl ), sin( turn ) * out_ ); at.xz += vec2( sin( uTime * 1.7 + aSeed.x * 40.0 ), cos( uTime * 1.3 + aSeed.y * 40.0 ) ) * 0.9;
      float a = uTime * ( 1.5 + 2.0 * aSeed.y ) + aSeed.z * 9.0, b = uTime * 1.1 + aSeed.w * 9.0; mat3 m = mat3( cos( b ), 0.0, - sin( b ), 0.0, 1.0, 0.0, sin( b ), 0.0, cos( b ) ) * mat3( 1.0, 0.0, 0.0, 0.0, cos( a ), sin( a ), 0.0, - sin( a ), cos( a ) );
      vThere = step( aSeed.x, uFlow ) * smoothstep( 0.0, 0.04, u ) * ( 1.0 - smoothstep( 0.9, 1.0, u ) ); vec3 bent = position; bent.z += 0.12 * position.x * position.x * 8.0; vN = m * vec3( 0.0, 0.0, 1.0 ); vec4 spot = modelMatrix * vec4( at + m * bent * vThere, 1.0 ); vSpot = spot.xyz;
      vec4 mvPosition = viewMatrix * spot; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`varying vec3 vN, vSpot; varying float vThere; ${GLOW_GLSL} ${DUSK_GLSL}
    #include <fog_pars_fragment>
    void main() { if ( vThere < 0.02 ) discard; vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), g = glowAt( vSpot.xz ); gl_FragColor = vec4( vec3( 0.8, 0.77, 0.7 ) * ( dusk( n, g, 3.0, 1.0 ) * 1.6 + vec3( 0.2, 0.15, 0.09 ) ), 1.0 );
      #include <fog_fragment>
    }`,
});

/** A huge briefcase over the square. It bursts, files rain down, and when there are enough of them the stamp comes from the sky. Which file is where follows from the clock, see guide/fests.ts. */
export class FileRain {
  /** where one hears it: the case */
  readonly at: Spot;
  private readonly d = new Disposer(); private readonly root = new Group(); private readonly kit: Kit; private readonly case_ = new Group(); private readonly lid = new Group(); private readonly near: Thing[] = []; private readonly far: Thing[] = [];
  private readonly open = { value: 0 }; private readonly flow = { value: 0 }; private readonly whirl = { value: 0 };
  private readonly light: ReturnType<typeof beam>; private readonly cone: ReturnType<typeof beam>; private readonly shafts: InstancedMesh; private readonly looks: InstancedBufferAttribute; private readonly o = new Object3D();
  private files: InstancedMesh | null = null; private stamp: Mesh | null = null; private readonly print: ReturnType<Kit['screen']>; private readonly wave: ReturnType<Kit['clear']>; private readonly flash: ReturnType<Kit['halo']>;
  /** files that somebody has: seconds since, where they were, and whom they fly to */
  private readonly taken = new Map<number, { age: number; from: Spot; to: () => Spot | null }>(); private readonly heights = new Map<number, number>();
  private t = 0; private gone = false; private target: { x: number; y: number; z: number; yaw: number } | null = null;
  constructor(world: Object3D, shared: Shared, private readonly ground: Ground, private readonly show: { n: number; place: FestPlace }, /** the numbers of those that somebody has */ private readonly caught: Set<number>) {
    const { d, root, case_, lid } = this, { place: { x, z } } = show, floor = ground.height(x, z) ?? 0, kit = this.kit = new Kit(shared.q.id !== 'LOW'); this.at = { x, y: floor + SHEET.high, z };
    root.userData.layer = true; world.add(root); root.add(kit.group, case_); case_.add(lid); case_.scale.setScalar(HUGE); lid.position.z = -HINGE; this.light = beam(d, kit.time); this.light.lifted.value = 1; this.cone = beam(d, kit.time, new CylinderGeometry(20, 3, SHEET.high, 48, 1, true).rotateX(Math.PI).translate(0, SHEET.high / 2, 0)); this.cone.mesh.position.set(x, floor, z); root.add(this.cone.mesh); root.add(this.light.mesh);
    const shape = d.add(new PlaneGeometry(1, 1).translate(0, 0.5, 0)); this.shafts = d.add(new InstancedMesh(shape, d.add(shaftLook(kit.time)), MOST)); this.looks = new InstancedBufferAttribute(new Float32Array(MOST * 2), 2); shape.setAttribute('aLook', this.looks); this.shafts.count = 0; this.shafts.frustumCulled = false; root.add(this.shafts);
    const sheet = d.add(new PlaneGeometry(0.5, 0.7, 2, 1)), loose = d.add(new InstancedMesh(sheet, d.add(looseLook(kit.time, this.flow, this.whirl, shared)), shared.q.id === 'LOW' ? LOOSE / 2 : LOOSE)); sheet.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: LOOSE * 4 }, (_, i) => Math.abs(Math.sin(i * 91.7 + 3.1) * 4375.85) % 1), 4)); loose.position.set(x, floor, z); loose.frustumCulled = false; root.add(loose);
    this.print = kit.screen(5, 2.7, 640, done, 0, { bright: 1.5 }); this.print.mesh.visible = false; this.print.mesh.rotation.order = 'YXZ'; this.wave = kit.clear(new RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2), '#ff4a5e', 1.4); this.wave.visible = false; this.flash = kit.halo('#ff5a6a', 16, 0, 1, 0);
    const art = canvasTexture(d, 512, 680, cover); art.colorSpace = SRGBColorSpace;
    void pieces('assets/fest/files.glb').then((of) => {
      if (this.gone) return; const look = d.add(filesLook(shared, art, this.open));
      for (const [name, list] of [['near', this.near], ['far', this.far]] as const) { const base = new Mesh(of(`${name}_base`), look), top = new Mesh(of(`${name}_lid`), look); top.position.z = HINGE; case_.add(base); lid.add(top); list.push(base, top); for (const m of [base, top]) m.castShadow = true; }
      this.stamp = new Mesh(of('stamp'), look); this.stamp.visible = false; this.stamp.castShadow = true; root.add(this.stamp);
      const files = this.files = d.add(new InstancedMesh(of('file'), look, MOST)); files.count = 0; files.frustumCulled = false; files.castShadow = true; root.add(files); markActor(root);
    }).catch((e: unknown) => console.warn('fest', e));
  }

  private floor(i: number, x: number, z: number): number { let y = this.heights.get(i); if (y === undefined) { y = this.ground.height(x, z) ?? this.at.y - SHEET.high; this.heights.set(i, y); } return y; }
  private each(t: number, f: (i: number, s: NonNullable<ReturnType<typeof sheetAt>>, y: number) => void) { for (let i = Math.max(0, Math.floor((t - SHEET.falls - SHEET.lies) / SHEET.every)); i <= t / SHEET.every; i++) { const s = sheetAt(this.show, i, t); if (s) f(i, s, this.floor(i, s.to.x, s.to.z)); } }
  /** The file that somebody who stands there can catch now, or -1. */
  reach({ x, y, z }: Spot, wheels: boolean): number { let best = -1, least: number = wheels ? CATCH.wheels : CATCH.foot; this.each(this.t, (i, s, floor) => { const d = Math.hypot(s.x - x, s.z - z), up = floor + s.y - y; if (d < least && up < 2.9 && up > -1.6 && !this.caught.has(i)) { least = d; best = i; } }); return best; }
  /** It flies to whoever has caught it. Without a number, from an older server, it is the one next to them. */
  take(to: () => Spot | null, i = -1) {
    const who = to(); let near = i, least = 9; if (near < 0 && who) this.each(this.t, (k, s) => { const d = Math.hypot(s.x - who.x, s.z - who.z); if (d < least && s.y < 4 && !this.caught.has(k)) { least = d; near = k; } });
    const s = near < 0 || this.caught.has(near) ? null : sheetAt(this.show, near, this.t); if (s) { this.caught.add(near); this.taken.set(near, { age: 0, from: { x: s.x, y: this.floor(near, s.to.x, s.to.z) + s.y, z: s.z }, to }); }
  }
  /** Where the stamp comes down: on the round, near whoever has caught the last file, but not on them. */
  aim({ x, z }: { x: number; z: number }): { x: number; z: number } {
    const { way } = this.show.place; let best = 0, least = Infinity; for (let i = 0; i < way.length; i += 2) { const d = Math.abs(Math.hypot(way[i] - x, way[i + 1] - z) - 10); if (d < least) { least = d; best = i; } }
    const px = way[best], pz = way[best + 1]; this.target = { x: px, y: this.ground.height(px, pz) ?? 0, z: pz, yaw: Math.atan2(x - px, z - pz) }; return this.target;
  }

  /** `t`: seconds since it has begun; `won`: when there were enough, or null; `last`: the seconds that it lasts. */
  update(dt: number, t: number, won: number | null, last: number, me: { x: number; z: number }, dim: number) {
    const { case_, lid, at, o, files, shafts, looks, stamp, kit, target } = this, u = won === null ? 0 : t - won, lost = won === null ? Math.max(0, t - last) : 0, over = u || lost, calm = uStill.value, time = (kit.time.value += dt); this.t = t;
    // it comes down out of the clouds, trembles, bursts, and shuts and goes up again when it is over
    const come = 1 - ramp(t, -COMES, -2.5), goes = ramp(over, 4.2, 8.5), shake = t < 0 ? ramp(t, -2.6, -0.2) * (calm ? 0.2 : 1) : 0, burst = t > 0 ? Math.exp(-t * 2.6) * Math.cos(t * 9) : 0, wide = (t > 0 ? 1 - ramp(over, 2.6, 3.2) : 0) * (1.85 + 0.45 * burst + 0.05 * Math.sin(time * 1.7)) + shake * 0.09 * Math.max(0, Math.sin(time * 31));
    case_.visible = t > -COMES && goes < 1; case_.position.set(at.x + shake * 0.22 * Math.sin(time * 47), at.y + 70 * come * come + 90 * goes * goes + 0.6 * Math.sin(time * 0.9) + (t > 0 ? 1.6 * burst : 0), at.z + shake * 0.22 * Math.cos(time * 41)); case_.rotation.set(0.35 + 0.75 * ramp(t, 0.1, 1.6) * (1 - ramp(over, 2.4, 3.2)) + 0.06 * Math.sin(time * 0.7) + 0.5 * hill(over, 3.2, 3.8, 4.2, 5), time * (calm ? 0.05 : 0.22) + goes * 5, 0.07 * Math.sin(time * 1.1) + shake * 0.05 * Math.sin(time * 37));
    lid.rotation.x = -wide; this.open.value = Math.min(1, wide) * (1 + 1.6 * Math.max(0, burst)) + shake * 0.6; const close = Math.hypot(at.x - me.x, at.z - me.z) < 90; for (const m of this.near) m.visible = close; for (const m of this.far) m.visible = !close;
    this.flow.value = t < 0 ? 0 : Math.min(1, t / 3) * (1 - ramp(over, 2.2, 3.4)); this.whirl.value = won === null ? 0 : ramp(u, 0, 1.2);
    this.light.mesh.position.copy(case_.position); this.light.power.value = case_.visible ? dim * (1 - ramp(over, 1, 4)) * (0.2 + 0.36 * MathUtils.smoothstep(Math.hypot(at.x - me.x, at.z - me.z), 40, 120)) : 0;
    const pours = dim * Math.min(1, Math.max(0, wide)) * (0.3 + 0.7 * Math.max(0, burst)); this.cone.mesh.visible = t > 0 && pours > 0.002; this.cone.power.value = pours;

    // the files, those that lie there and those on their way to somebody
    let n = 0; const put = (x: number, y: number, z: number, turn: readonly number[], size: number, shine: number, left: number) => {
      if (n >= MOST) return; o.position.set(x, y, z); o.rotation.set(turn[0], turn[1], turn[2]); o.scale.setScalar(size); o.updateMatrix(); files?.setMatrixAt(n, o.matrix); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); shafts.setMatrixAt(n, o.matrix); looks.setXY(n, shine, left); n++;
    };
    const fades = 1 - ramp(over, 0, 0.9);
    if (t >= 0 && fades > 0) this.each(Math.min(t, won ?? t), (i, s, floor) => { if (!this.caught.has(i)) put(s.x, floor + s.y + (1 - fades) * 6, s.z, s.turn, fades * Math.min(1, s.left * 14, (t - i * SHEET.every) * 3), fades * (1 - ramp(s.y, 9, 18)), s.left); });
    for (const [, c] of this.taken) { if ((c.age += dt) > CAUGHT) continue; const k = ramp(c.age, 0, CAUGHT), to = c.to() ?? c.from; put(c.from.x + (to.x - c.from.x) * k, c.from.y + (to.y + 1.2 - c.from.y) * k + Math.sin(k * Math.PI) * 1.1, c.from.z + (to.z - c.from.z) * k, [c.age * 9, c.age * 13, 0], 1 - 0.75 * k, 1 - k, 1); }
    for (const m of [files, shafts]) if (m) { m.count = n; m.instanceMatrix.needsUpdate = true; m.visible = n > 0; } looks.needsUpdate = true;

    // the stamp
    const falls = u > STAMP.falls && u < STAMP.up + 1.6 && !!target; if (stamp) stamp.visible = falls;
    const hit = target ? Math.max(0, u - STAMP.hits) : 0, down = Math.min(1, Math.max(0, (u - STAMP.falls) / (STAMP.hits - STAMP.falls)));
    if (target && u > 0) {
      const up = ramp(u, STAMP.up - 1.8, STAMP.up - 0.6) * 3.4 + Math.max(0, u - STAMP.up) ** 2 * 26, dent = Math.exp(-hit * 9) * Math.sin(Math.min(1, hit * 8) * Math.PI);
      if (stamp) { stamp.position.set(target.x, target.y + 60 * (1 - down * down) + (hit ? up : 0), target.z); stamp.rotation.y = target.yaw; stamp.scale.set(1 + 0.05 * dent, 1 - 0.14 * dent, 1 + 0.05 * dent); }
      this.print.mesh.position.set(target.x, target.y + 0.09, target.z); this.print.mesh.rotation.set(-Math.PI / 2, target.yaw, 0); this.wave.position.set(target.x, target.y + 0.12, target.z); this.wave.scale.setScalar(1 + 22 * ramp(hit, 0, 0.9)); this.wave.material.color.setRGB(1.4, 0.3, 0.4).multiplyScalar(1 - ramp(hit, 0, 0.9)); this.flash.at.position.set(target.x, target.y + 1.4, target.z);
    }
    this.print.mesh.visible = hit > 0; this.wave.visible = hit > 0 && hit < 0.9; this.flash.power(hit > 0 && !calm ? 0.9 * Math.exp(-hit * 6) : 0);
  }
  dispose() { this.gone = true; this.root.removeFromParent(); this.kit.dispose(); this.d.dispose(); }
}
