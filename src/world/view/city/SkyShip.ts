import { tr } from '@/i18n';
import { type BufferGeometry, Float32BufferAttribute, Group, LatheGeometry, LinearMipmapLinearFilter, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { merged, plate } from '@/game/arenas/kitCity';
import type { QualityProfile } from '@/game/rendering/quality';
import { frameOf, wheelTurn } from '../../play/cabin';
import { gliderLook, ROW as ROWS, SHIP } from './GlidersLook';
import { pieces } from './Pieces';
import { type Frame, type Shared, uStill } from './shared';
import { Copies } from './SkyDrones';
import type { Flown, SkyTaken } from './SkyTaken';

/** One line each, at most so long that it fits into a row of the picture. */
const NEWS = [
  'BITTE ZIEHEN SIE EINE NUMMER. BEDIENT WIRD: NR. 7',
  'DIE ZUKUNFT VERZÖGERT SICH UM WENIGE JAHRZEHNTE',
  'NÄCHSTER FREIER TERMIN IM BÜRGERAMT: 14.03.2094',
  'DIESES LUFTSCHIFF IST NUR MIT FORMULAR 17B SICHTBAR',
  'FLUGTAXIS: BITTE PARKSCHEIN GUT SICHTBAR AUSLEGEN',
  'DIE DIGITALISIERUNG KOMMT. PER FAX. IN DREIFACHER KOPIE',
  'WOLKE 7 WEGEN BRANDSCHUTZ BIS AUF WEITERES GESPERRT',
  'IHRE MEINUNG IST UNS WICHTIG. BITTE BLEIBEN SIE IN DER LEITUNG',
];
const LONG = 96, THICK = 12.5, ROW = 64;
/** The round it flies high over the park: middle, half of its width and length, height, and radians per second. It stays more than 400 metres away from the memorial and is dark for whoever stands there; whoever starts before the gate sees it pass the moon. */
const ROUND = { x: -800, z: 380, rx: 160, rz: 360, y: 276, turn: 0.03 }, LARGE = 1.5, /** from its middle down to the cabin */ DEEP = 23.7;
/** How thick the hull is, `t` from 0 at the nose to 1. */
const girth = (t: number) => THICK * Math.max(0, Math.sin(Math.PI * t ** 0.86)) ** 0.62;
/** Where the four engines hang: metres ahead of the middle, and radians around the hull from its lowest line. */
const ENGINES = [[25, 0.87], [25, -0.87], [-23, 0.87], [-23, -0.87]] as const, /** metres an engine is away from the hull */ ARM = 3.4;
const PAINT = [0.045, 0.04, 0.085], NEON = [1.5, 0.12, 0.62], AXIS = new Vector3(0, 0, 1);
/** Everything one sees from close by, and what is one piece from far away. Its number says what it is: 1 for what is inside. */
const NEAR = { body: 0, room: 1, seat: 1, wheel: 1, pilot: 1, pod: 0, prop: 0 } as const, FAR = ['pod', 'prop'] as const;
type Piece = keyof typeof NEAR | 'glass' | 'plain' | 'farpod' | 'farprop';

/** An airship with news from the administration on both sides, and below it a cabin with a lounge and a bridge. */
export class SkyShip {
  /** where it is on its round: the lowest point of its cabin */
  private readonly round = (time: number): Flown => { const { x, z, rx, rz, y, turn } = ROUND, a = time * turn + 0.45, c = Math.cos(a), s = Math.sin(a); return { kind: 'sky-ship', n: 0, x: x + c * rx, y: y + Math.sin(time * 0.11) * 3 - DEEP, z: z + s * rz, yaw: Math.atan2(-s * rx, c * rz), pitch: 0, bank: 0, burn: 0 }; };
  now: Flown = this.round(0);
  readonly group = new Group();
  private readonly hull: Mesh; /** what hangs below it */ readonly hang = new Group(); private readonly rows = new Map<Piece, { copies: Copies; n: number }>(); private readonly base = new Float32Array(16); private looks: ReturnType<typeof gliderLook>[] = [];
  private asked = false; private gone = false; private near = 170; private spin = 0; private since = 0;

  constructor(private readonly d: Disposer, private readonly s: Shared) {
    const { uTime, uCalm, uHaze } = s.uniforms, paint = (g: BufferGeometry, k: number, own = 0) => g.setAttribute('uv', new Float32BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 2 }, (_, i) => (i % 2 ? own : k)), 2));
    // nose towards +x
    const hull = new LatheGeometry(Array.from({ length: 65 }, (_, i) => { const t = 1 - i / 64; return new Vector2(girth(t), (0.5 - t) * LONG); }), 72).rotateZ(-Math.PI / 2);
    const fins = [0, 1, 2, 3].map((i) => paint(plate([[-LONG * 0.47, 2], [-LONG * 0.3, 6], [-LONG * 0.36, 17], [-LONG * 0.46, 17]], 0.7).rotateX(Math.PI / 4 + (i * Math.PI) / 2), 1));
    // lamps that tell others where it is: red at the ends of the fins and on its back, white at the stern and at the nose
    const lamp = (x: number, y: number, z: number, white: number) => paint(new SphereGeometry(0.34, 10, 8).translate(x, y, z), 2 + white, (x * 0.37 + z) % 1);
    const lamps = [...[1, 3, 5, 7].map((i) => lamp(-LONG * 0.41, 17.2 * Math.cos((i * Math.PI) / 4), 17.2 * Math.sin((i * Math.PI) / 4), 0)), lamp(5, THICK + 0.1, 0, 0), lamp(-LONG * 0.498, 0, 0, 1), lamp(LONG * 0.499, 0, 0, 1)];
    const news = canvasTexture(d, 2048, ROW * NEWS.length, (c, w) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, ROW * NEWS.length); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = `700 ${ROW * 0.72}px "Arial Narrow", Arial, sans-serif`;
      for (const [i, t] of NEWS.map((n) => tr(n)).entries()) { const long = c.measureText(t).width, k = Math.min(1.5, (w - 150) / long); c.save(); c.translate((w - long * k) / 2, (i + 0.54) * ROW); c.scale(k, 1); c.fillText(t, 0, 0); c.restore(); }
    });
    news.minFilter = LinearMipmapLinearFilter;
    this.hull = new Mesh(d.add(merged([paint(hull, 0), ...fins, ...lamps])), d.add(new ShaderMaterial({
      uniforms: { uTime, uCalm, uHaze, uStill, uNews: { value: news } },
      vertexShader: 'varying vec3 vAt, vN, vTo; flat varying vec3 vAhead; varying vec2 vPart; void main() { vAt = position; vPart = uv; vN = mat3( modelMatrix ) * normal; vAhead = normalize( modelMatrix[ 0 ].xyz ); vec4 p = modelMatrix * vec4( position, 1.0 ); vTo = p.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: /* glsl */`varying vec3 vAt, vN, vTo; flat varying vec3 vAhead; varying vec2 vPart; uniform sampler2D uNews; uniform float uTime, uCalm, uStill; uniform vec3 uHaze;
        /** A line around v = 0, w wide; from far away it fades instead of flickering. */
        float line( float v, float w ) { float f = fwidth( v ); return ( 1.0 - smoothstep( w, w + f + 1e-4, abs( v ) ) ) * min( 1.0, w * 2.0 / ( f + 1e-4 ) ); }
        void main() {
          vec3 n = normalize( vN ), v = normalize( vTo ); float d = length( vTo ), part = vPart.x, ring = length( vAt.yz ); vec3 light = vec3( 0.0 ), tone = vec3( 0.13, 0.127, 0.175 ); float gloss = 0.5;
          if ( part < 0.5 ) {
            // cloth that is stretched over ribs: between two of them it lies a little deeper, and cords hold it along the ship
            float rib = fract( vAt.x / 6.0 ) - 0.5, cord = fract( atan( vAt.y, vAt.z ) * 3.8197 ) - 0.5, tip = smoothstep( 41.0, 41.3, vAt.x ) + 1.0 - smoothstep( -41.0, -40.7, vAt.x );
            n = normalize( n + vAhead * rib * abs( rib ) * 0.5 * ( 1.0 - tip ) ); tone *= ( 1.0 - 0.42 * line( abs( rib ) - 0.5, 0.012 ) - 0.3 * line( abs( cord ) - 0.5, 0.012 ) * smoothstep( 2.0, 7.0, ring ) ) * ( 0.94 + 0.12 * fract( sin( dot( floor( vec2( vAt.x / 6.0, atan( vAt.y, vAt.z ) * 3.8197 ) ), vec2( 12.99, 78.23 ) ) ) * 437.5 ) );
            // nose and stern are of metal
            tone = mix( tone, vec3( 0.05, 0.05, 0.065 ), tip ); gloss += tip;
          } else if ( part < 1.5 ) { tone = vec3( 0.07, 0.066, 0.105 ); /* a thin line in the middle of the edge behind */ light = vec3( 0.06, 0.75, 1.2 ) * 1.1 * ( 1.0 - smoothstep( 0.05, 0.11, abs( abs( vAt.y ) - abs( vAt.z ) ) * 0.7071 ) ) * ( 1.0 - smoothstep( 0.22, 0.34, vAt.x - mix( -45.1, -44.2, ( ring - 2.0 ) / 15.0 ) ) ) * step( 3.0, ring ); }
          // lit by the city from below and by the moon from the west, which also lies on it as a long shine
          float rim = pow( max( 0.0, 1.0 - abs( dot( n, v ) ) ), 3.0 ), moon = max( 0.0, dot( n, vec3( -0.465, 0.788, 0.404 ) ) ), shine = pow( max( 0.0, dot( reflect( v, n ), vec3( -0.465, 0.788, 0.404 ) ) ), 14.0 );
          vec3 c = tone * ( vec3( 0.52, 0.16, 0.46 ) * ( 0.5 - 0.5 * n.y ) * 0.9 + vec3( 0.1, 0.12, 0.26 ) * ( 0.5 + 0.5 * n.y ) + vec3( 0.34, 0.42, 0.8 ) * moon ) + vec3( 0.055, 0.05, 0.12 ) * rim + vec3( 0.16, 0.2, 0.36 ) * shine * gloss * 0.5;
          if ( part < 0.5 ) {
            // the picture on the side: it runs to the left for whoever looks at it
            vec2 s = vec2( vAt.x * sign( vAt.z ), vAt.y + 0.6 ); float side = step( 3.0, abs( vAt.z ) ), row0 = mod( floor( s.x / 200.0 + uTime * 0.03 ), ${NEWS.length}.0 ); vec3 hue = mod( row0, 2.0 ) < 0.5 ? vec3( 1.0, 0.33, 0.04 ) : vec3( 0.06, 0.75, 1.0 );
            float inside = ( 1.0 - smoothstep( 29.6, 30.0, abs( s.x + 1.0 ) ) ) * ( 1.0 - smoothstep( 4.3, 4.6, abs( s.y ) ) ) * side;
            // its light and that of the lines around it lie on the cloth beside them
            light += tone * side * ( 1.0 - smoothstep( 26.0, 40.0, abs( s.x + 1.0 ) ) ) * ( hue * 0.5 * exp( - max( 0.0, abs( s.y ) - 4.6 ) * 0.55 ) + vec3( 1.0, 0.05, 0.42 ) * 1.5 * exp( - abs( abs( s.y ) - 5.3 ) * 1.1 ) );
            // and that of the cabin on the belly over it
            vec2 q = vec2( max( 0.0, abs( vAt.x - 5.2 ) - 7.4 ), max( 0.0, abs( vAt.z ) - 1.5 ) ); light += tone * vec3( 1.0, 0.55, 0.26 ) * 0.8 * exp( - dot( q, q ) * 0.2 ) * step( vAt.y, 0.0 );
            if ( inside > 0.0 ) {
              float along = s.x / 200.0 + uTime * 0.03, row = floor( along ); vec2 uv = vec2( along - row, ( s.y / 9.2 + 0.5 ) );
              row = mod( row, ${NEWS.length}.0 ); uv.y = ( ${NEWS.length - 1}.0 - row + clamp( uv.y, 0.02, 0.98 ) ) / ${NEWS.length}.0;
              vec2 g = vec2( 1.0 / 200.0, 1.0 / ( 9.2 * ${NEWS.length}.0 ) );
              float t = textureGrad( uNews, uv, dFdx( s ) * g, dFdy( s ) * g ).r;
              // single lamps, as long as they are larger than a pixel
              vec2 p = s * 2.6, w = fwidth( p ), q = abs( fract( p ) - 0.5 ); float dots = mix( 1.0 - smoothstep( 0.22, 0.46, length( q ) ), 0.6, smoothstep( 0.25, 0.7, max( w.x, w.y ) ) );
              light = mix( light, hue * ( t * 2.9 + 0.045 ) * dots, inside ); c *= 1.0 - inside;
            }
            light += vec3( 1.0, 0.05, 0.42 ) * 1.3 * ( 1.0 - smoothstep( 0.14, 0.3, abs( abs( s.y ) - 5.3 ) ) ) * ( 1.0 - smoothstep( 32.0, 32.6, abs( s.x + 1.0 ) ) ) * side;
          } else if ( part > 1.5 ) { float on = mix( smoothstep( 0.0, 0.12, abs( fract( uTime * 0.55 + vPart.y ) - 0.5 ) - 0.38 ), 0.5, uStill ); light = ( part > 2.5 ? vec3( 1.4, 1.6, 2.0 ) : vec3( 2.4, 0.1, 0.08 ) ) * ( 0.25 + 2.6 * on ); c = vec3( 0.0 ); }
          float clear = exp( - d * d * 0.8e-6 );
          gl_FragColor = vec4( mix( uHaze * 1.6, c, clear ) + light * exp( - d * 0.0007 ) * ( 1.0 - uCalm ), 1.0 );
        }`,
    })));
    this.hull.position.y = DEEP; this.hull.rotation.y = -Math.PI / 2; this.hull.scale.setScalar(LARGE); this.hang.matrixAutoUpdate = false; this.hang.add(this.hull); this.group.add(this.hang); d.add({ dispose: () => { this.gone = true; } });
  }
  /** Level of the picture: the letters are the same everywhere, only how sharp they are from the side changes. */
  quality(q: QualityProfile) { this.near = q.id === 'LOW' ? 80 : 170; const m = this.hull.material as ShaderMaterial, t = m.uniforms.uNews.value as { anisotropy: number; needsUpdate: boolean }; if (t.anisotropy !== q.anisotropy) { t.anisotropy = q.anisotropy; t.needsUpdate = true; } }
  /** First come the streets, then what hangs below it. */
  load() {
    if (this.asked) return; this.asked = true;
    pieces('assets/sky/airship.glb').then((of) => {
      if (this.gone) return; const { d, s } = this, solid = gliderLook(d, s, false, SHIP), clear = gliderLook(d, s, true, SHIP), put = (k: Piece, g: BufferGeometry, room: number, look = solid) => { const copies = new Copies(d, g.clone(), look, ROWS, room); if (look === clear) copies.mesh.renderOrder = 3; this.rows.set(k, { copies, n: 0 }); this.group.add(copies.mesh); };
      this.looks = [solid, clear]; for (const k of Object.keys(NEAR) as (keyof typeof NEAR)[]) put(k, of(`near_${k}`), 4); put('glass', of('near_glass'), 1, clear);
      put('plain', mergeGeometries([of('far_body'), of('far_glass')]), 1); for (const k of FAR) put(`far${k}`, of(`far_${k}`), 4);
    }).catch(() => { this.asked = false; });
  }
  /** Whether it is still on the way. */
  get waits(): boolean { return this.asked && !this.rows.size; }
  private row(k: Piece, inside: number, q: Quaternion | null = null, to?: Vector3) {
    const r = this.rows.get(k)!, { data } = r.copies, i = r.n++ * ROWS.length * 4; data.set(this.base, i); data[i + 16] = q?.x ?? 0; data[i + 17] = q?.y ?? 0; data[i + 18] = q?.z ?? 0; data[i + 19] = q?.w ?? 1; data[i + 20] = to?.x ?? 0; data[i + 21] = to?.y ?? 0; data[i + 22] = to?.z ?? 0; data[i + 23] = inside;
  }
  update({ time, dt, floor, lens }: Frame, taken: SkyTaken) {
    const o = (this.now = taken.ship(time, this.round)), { x, y, z, yaw, pitch, bank, burn } = o, h = o.held ?? null; frameOf(o, this.hang.matrix); this.hang.matrixWorldNeedsUpdate = true;
    if ((this.since += dt) > 4) this.load(); if (!this.rows.size) return;
    for (const r of this.rows.values()) r.n = 0; for (const { uniforms: { uFoot } } of this.looks) uFoot.value.set(floor, o.within ? 1 : 0);
    this.base.set([x, y, z, yaw, pitch, bank, 1, 0, ...PAINT, 0, ...NEON, burn]); this.spin = (this.spin + dt * (uStill.value ? 1.2 : 4 + Math.min(7, Math.abs(o.speed ?? 5) * 0.5))) % (2 * Math.PI);
    const near = lens.position.distanceTo(AT.set(x, y, z)) < this.near;
    if (near) {
      this.row('body', 0); this.row('room', 1); this.row('glass', 0);
      if (!h) for (const k of ['seat', 'wheel', 'pilot'] as const) this.row(k, 1);
      else {
        const { post: { hip, wheel }, sat } = h; this.row('seat', 1, null, TO.set(sat.hip.x - hip[0], sat.hip.y - hip[1], sat.hip.z - hip[2]));
        // the wheel is built as it leans: only what it is turned by the hands is left to do
        wheelTurn(h.post, h.wheel, Q).multiply(wheelTurn(h.post, 0, R).invert()); this.row('wheel', 1, Q, TO.set(...wheel).applyQuaternion(Q).negate().add(AT.set(wheel[0], wheel[1], wheel[2] - sat.pull)));
      }
    } else this.row('plain', 0);
    for (const [i, [ahead, a]] of ENGINES.entries()) {
      const far = girth(0.5 - ahead / LARGE / LONG) * LARGE + ARM; TO.set(Math.sin(a) * far, DEEP - Math.cos(a) * far, ahead);
      this.row(near ? 'pod' : 'farpod', 0, Q.setFromAxisAngle(AXIS, a), TO); this.row(near ? 'prop' : 'farprop', 0, Q.setFromAxisAngle(AXIS, a + (i % 2 ? -1 : 1) * this.spin + i), TO);
    }
    for (const { copies, n } of this.rows.values()) copies.show(n);
  }
}
const AT = new Vector3(), TO = new Vector3(), Q = new Quaternion(), R = new Quaternion();
