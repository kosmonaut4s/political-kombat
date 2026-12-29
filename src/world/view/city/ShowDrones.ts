import { AdditiveBlending, DataTexture, Float32BufferAttribute, FloatType, InstancedBufferGeometry, MathUtils, Mesh, RGBAFormat, ShaderMaterial, Sphere, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { type Frame, type Shared, uStill } from './shared';
import { CLEAR_GLSL } from './ShowBear';
import { ALL_ROWS, FIGURES, rehearse, ROWS } from './ShowFigures';
import { spend } from './ShowSculpt';

/** Over the southern edge of the lawn before the Reichstag, high enough to be seen over the Brandenburg Gate. */
const STAGE = { x: -322, y: 134, z: 200 };
const CREW: Readonly<Record<QualityId, number>> = { LOW: 400, MEDIUM: 900, HIGH: 1600, ULTRA: 2000 };
/** Seconds for the flight from one figure to the next. */
const FLIGHT = 4.6;
interface Beat { row: number; move: number; stay: number; flight: number; turn: number }
const PLAN: readonly Beat[] = FIGURES.flatMap(({ beats, turn = 0 }, k) => beats.map(([frame, move, stay], i) => ({ row: ROWS[k] + frame, move: i ? move : FLIGHT, stay: i ? stay : stay + move, flight: i ? 0 : 1 + (k % 3), turn })));

const DANCE_V = /* glsl */`
uniform highp sampler2D uPlaces; uniform float uTime, uCalm, uCrew; uniform vec4 uBeat; uniform vec2 uWay;
varying vec2 vAt; varying float vHalf; varying vec3 vC; ${CLEAR_GLSL}
// which rows, seconds since it began, how long it takes | kind of flight, turn
vec3 place( float id, float since, out float done ) {
  int i = int( id ); vec3 a = texelFetch( uPlaces, ivec2( i, int( uBeat.x ) ), 0 ).xyz, b = texelFetch( uPlaces, ivec2( i, int( uBeat.y ) ), 0 ).xyz; float k = id / uCrew, wobble = id * 1.7;
  vec3 wind = vec3( sin( uTime * 0.8 + wobble ), cos( uTime * 0.7 + wobble * 1.3 ), sin( uTime * 0.6 + wobble * 0.7 ) ) * 0.22;
  if ( uWay.x < 0.5 ) { done = smoothstep( 0.0, 1.0, since / max( uBeat.w, 0.01 ) ); return mix( a, b, done ) + wind; }
  // they do not leave all at once, and on their way they pass through a figure in space that turns
  float t = clamp( ( since - uBeat.w * 0.24 * ( 0.5 + 0.5 * sin( k * 6.2832 - 1.57 ) ) ) / ( uBeat.w * 0.76 ), 0.0, 1.0 ), leave = smoothstep( 0.0, 0.62, t ), come = smoothstep( 0.4, 1.0, t ); done = come;
  float s = uTime * 0.9; vec3 c;
  if ( uWay.x < 1.5 ) { float h = 2.0 * k - 1.0, w = k * 6.2832 * 11.0 + s, r = sqrt( max( 0.0, 1.0 - h * h ) ); c = vec3( r * cos( w ), h, r * sin( w ) ) * 44.0; }
  else if ( uWay.x < 2.5 ) { float h = ( k - 0.5 ) * 96.0, w = h * 0.11 + s + 3.1416 * mod( id, 2.0 ); c = vec3( cos( w ) * 30.0, h, sin( w ) * 30.0 ); }
  else { float w = k * 6.2832 * 9.0 + s, r = 14.0 + 52.0 * k; c = vec3( cos( w ) * r, sin( w * 3.0 + s ) * 5.0 + sin( w ) * r * 0.38, sin( w ) * r ); }
  // every one of them keeps away from the others
  c += ( fract( sin( vec3( id, id + 0.37, id + 0.71 ) * 12.9898 ) * 43758.5453 ) - 0.5 ) * 21.0;
  return a * ( 1.0 - leave ) + c * ( leave - come ) + b * come + wind;
}
vec3 paint( float id, float row ) { float v = texelFetch( uPlaces, ivec2( int( id ), int( row ) ), 0 ).w, edge = step( 65535.5, v ); v -= edge * 65536.0;
  vec3 c = vec3( floor( v / 2048.0 ) / 31.0, floor( mod( v, 2048.0 ) / 32.0 ) / 63.0, mod( v, 32.0 ) / 31.0 ); return pow( max( c, 0.0 ), vec3( 2.2 ) ) * mix( 0.5, 1.25, edge ); }
void main() {
  float id = float( gl_InstanceID ), done, before; vec3 now = place( id, uBeat.z, done ), then = place( id, uBeat.z - 0.13, before );
  float c = cos( uWay.y ), s = sin( uWay.y ); mat3 spin = mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c );
  mat4 m = projectionMatrix * modelViewMatrix; vec4 p = m * vec4( spin * now, 1.0 ), q = m * vec4( spin * then, 1.0 );
  float d = length( ( modelViewMatrix * vec4( now, 1.0 ) ).xyz ), high = projectionMatrix[ 1 ][ 1 ], wide = high / projectionMatrix[ 0 ][ 0 ];
  // a lamp is never smaller than a few pixels; where it flies fast it leaves a trace
  float own = 2.0 * high / d, r = max( own, 0.0088 );
  vec2 a = p.xy / p.w, b = q.xy / q.w, way = ( a - b ) * vec2( wide, 1.0 ); float l = length( way ); way = l > 1e-5 ? way / l : vec2( 1.0, 0.0 );
  vHalf = 0.5 * l / r; vAt = vec2( position.x * ( vHalf + 1.0 ), position.y );
  vec2 at = ( a * vec2( wide, 1.0 ) - way * l * 0.5 ) + ( way * vAt.x + vec2( - way.y, way.x ) * vAt.y ) * r;
  vec3 from = paint( id, uBeat.x ), to = paint( id, uBeat.y ); float fly = uWay.x > 0.5 ? smoothstep( 0.0, 0.15, uBeat.z / uBeat.w ) * ( 1.0 - done ) : 0.0;
  vC = mix( mix( from, to, done ), mix( vec3( 0.05, 0.5, 0.9 ), vec3( 0.9, 0.12, 0.5 ), 0.5 + 0.5 * sin( id / uCrew * 6.2832 * 2.0 + uTime ) ) * 0.34, fly * 0.85 );
  // a gleam runs over the finished figure
  vC *= 1.0 + 0.9 * ( 1.0 - fly ) * smoothstep( 0.93, 1.0, sin( now.x * 0.03 - now.y * 0.018 - uTime * 1.1 ) );
  vC *= 1.9 * pow( max( own / r, 0.0 ), 0.7 ) / ( 1.0 + vHalf * 0.35 ) * clearAt( d ) * ( 1.0 - uCalm );
  gl_Position = p.w < 1.0 || q.w < 1.0 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : vec4( at / vec2( wide, 1.0 ), p.z / p.w, 1.0 );
}`;

/** A swarm of drones that draws in the night sky. All of them are moved by the graphics chip; here is only counted which figure it is. */
export class ShowDrones {
  readonly mesh: Mesh;
  private readonly shape = new InstancedBufferGeometry();
  private readonly beat = { value: new Float32Array(4) }; private readonly way = { value: new Float32Array(2) };
  private readonly places: { value: DataTexture | null } = { value: null }; private readonly crew = { value: 0 };
  /** what is being prepared: a number of drones, and the way to their places */
  private next: { n: number; data: Float32Array; work: Generator<void> } | null = null;
  private i = 0; private since = 0; private turn = 0; private last = 0;

  constructor(d: Disposer, { uniforms: { uTime, uCalm } }: Shared) {
    const { shape } = this;
    shape.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); shape.setIndex([0, 1, 2, 0, 2, 3]); shape.boundingSphere = new Sphere(new Vector3(), 170);
    this.mesh = new Mesh(d.add(shape), d.add(new ShaderMaterial({
      uniforms: { uTime, uCalm, uPlaces: this.places, uCrew: this.crew, uBeat: this.beat, uWay: this.way }, vertexShader: DANCE_V, transparent: true, depthWrite: false, blending: AdditiveBlending,
      fragmentShader: /* glsl */`varying vec2 vAt; varying float vHalf; varying vec3 vC;
        void main() {
          float r = length( vec2( max( 0.0, abs( vAt.x ) - vHalf ), vAt.y ) ), tail = mix( 1.0, 0.5 + 0.5 * vAt.x / ( vHalf + 1.0 ), smoothstep( 0.2, 1.5, vHalf ) );
          gl_FragColor = vec4( ( vC * ( pow( max( 0.0, 1.0 - r ), 2.4 ) * 0.42 + 1.5 * exp( - r * r * 17.0 ) ) + dot( vC, vec3( 0.3 ) ) * exp( - r * r * 42.0 ) * 0.45 ) * tail * tail, 1.0 );
        }`,
    })));
    this.mesh.position.set(STAGE.x, STAGE.y, STAGE.z); this.mesh.rotation.order = 'YXZ'; this.mesh.renderOrder = 17; this.mesh.visible = false;
  }

  /** Another number of them needs other places. Until those are found the old ones go on. */
  quality(q: QualityProfile) {
    const n = CREW[q.id];
    if (n === (this.next?.n ?? this.crew.value)) return;
    const data = new Float32Array(n * ALL_ROWS * 4); this.next = n === this.crew.value ? null : { n, data, work: rehearse(n, data) };
  }

  update({ time, dt, lens }: Frame) {
    const { mesh, beat, way, next } = this;
    if (next && spend(next.work).done) {
      const t = new DataTexture(next.data, next.n, ALL_ROWS, RGBAFormat, FloatType); t.needsUpdate = true;
      this.places.value?.dispose(); this.places.value = t; this.crew.value = this.shape.instanceCount = next.n; this.next = null;
      // the time of everybody may begin anew
      if (!mesh.visible || time < this.since) { mesh.visible = true; this.since = time; this.face(lens.position, 10); }
    }
    if (!mesh.visible) return;
    this.face(lens.position, dt);
    let b = PLAN[this.i];
    // whoever wants it calm sees one figure that stays
    while (!uStill.value && time - this.since > b.move + b.stay) { this.since += b.move + b.stay; this.last = b.row; this.i = (this.i + 1) % PLAN.length; b = PLAN[this.i]; }
    const t = time - this.since, round = b.turn ? MathUtils.clamp((t - b.move - 0.8) / b.turn, 0, 1) : 0;
    beat.value[0] = this.last; beat.value[1] = b.row; beat.value[2] = t; beat.value[3] = b.move; way.value[0] = b.flight; way.value[1] = round * round * (3 - 2 * round) * Math.PI * 2;
  }
  /** The figures are flat. So that they can be read from the gate as well as from the lawn, the whole swarm turns slowly towards whoever looks. */
  private face(eye: Vector3, dt: number) {
    const x = eye.x - STAGE.x, z = eye.z - STAGE.z, far = Math.hypot(x, z), to = Math.atan2(x, z), off = MathUtils.euclideanModulo(to - this.turn + Math.PI, Math.PI * 2) - Math.PI, most = 0.5 * dt * Math.min(1, far / 60);
    this.turn += MathUtils.clamp(off * Math.min(1, dt * 1.6), -most, most); this.mesh.rotation.y = this.turn; this.mesh.rotation.x = Math.min(0.5, 0.45 * Math.atan2(STAGE.y - eye.y, Math.max(far, 40)));
  }
  dispose() { this.places.value?.dispose(); }
}
