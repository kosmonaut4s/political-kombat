import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, ShaderMaterial, Vector4 } from 'three';
import type { Ground } from '../core/Ground';
import type { Stop } from '../guide/jobs';
import { uStill } from './city/shared';

/** Metres: how wide a checkpoint is, how high the light around it stands, and from where on its thing is worth drawing. */
const WIDE = 1.1, WALL = 3.4, SEEN = 120;
/** Metres within which it notices somebody, and how high its thing floats: before a face, and over the head of whoever stands in it. */
const NOTICES = 7, LOW = 1.5, HIGH = 2.75;
/** Seconds in which it comes up, and in which it bursts once somebody has been there. */
const COMES = 0.7, BURSTS = 0.9;
/** Of the light: corners around the wall, and sparks that rise in it. */
const ROUND = 48, SPARKS = 34;

/** Everything of a checkpoint that is light, in one piece: a wall, the signs on the ground, sparks, and a beam that is seen from far away. `aKind` says which of them a corner belongs to. */
function lightShape(): BufferGeometry {
  const at: number[] = [], own: number[] = [], index: number[] = [], quad = (kind: number, a: number, b: number) => { const n = at.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(x, y, 0); own.push(kind, a, b); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (let i = 0; i <= ROUND; i++) for (const y of [0, 1]) { const a = (i / ROUND) * Math.PI * 2; at.push(Math.sin(a), y, Math.cos(a)); own.push(0, i / ROUND, 0); }
  for (let i = 0; i < ROUND; i++) { const n = i * 2; index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
  quad(1, 0, 0); for (let i = 0; i < SPARKS; i++) quad(2, (i * 0.618034) % 1, (i * 0.754877) % 1); quad(3, 0, 0);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aKind', new BufferAttribute(new Float32Array(own), 3)); g.setIndex(index); return g;
}

const LIGHT_VERTEX = /* glsl */`
attribute vec3 aKind; uniform float uTime, uTall; /* radius, somebody is near, it has come up, it bursts */ uniform vec4 uIs;
varying vec3 vKind; varying vec2 vAt; varying float vEdge, vFar;
void main() {
  float r = uIs.x, come = uIs.z, gone = uIs.w, wide = r * ( 1.0 + 0.5 * gone ); vec3 p = position; vKind = aKind; vAt = position.xy; vEdge = 0.0;
  vec4 mid = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); vFar = length( cameraPosition.xz - mid.xz );
  if ( aKind.x < 0.5 ) {
    float tall = ${WALL.toFixed(1)} * come * ( 1.0 + 0.7 * gone ); vec3 n = vec3( position.x, 0.0, position.z ); p = vec3( position.x * wide, position.y * tall, position.z * wide ); vAt = vec2( aKind.y, position.y );
    vec3 w = ( modelMatrix * vec4( p, 1.0 ) ).xyz; vEdge = 1.0 - abs( dot( normalize( ( cameraPosition - w ).xz ), normalize( ( mat3( modelMatrix ) * n ).xz ) ) );
  } else if ( aKind.x < 1.5 ) { float s = r * ( 1.35 + 1.6 * gone ); p = vec3( position.x * s, 0.0, - position.y * s ); vAt = position.xy * s; }
  else if ( aKind.x < 2.5 ) {
    float t = fract( aKind.y + uTime * ( 0.1 + 0.1 * aKind.z ) ), a = aKind.z * 39.0 + t * 2.2 + uTime * 0.15, d = r * ( 0.25 + 0.7 * fract( aKind.z * 7.3 ) ) * ( 1.0 + 1.4 * gone );
    p = vec3( cos( a ) * d, 0.05 + t * ${WALL.toFixed(1)} * ( 1.1 + gone ), sin( a ) * d ); vEdge = smoothstep( 0.0, 0.12, t ) * ( 1.0 - smoothstep( 0.55, 1.0, t ) );
  } else {
    // seen from far away it stays as wide as a few pixels
    float s = max( 0.16 + r * 0.12, vFar * 0.0055 ); vec2 side = normalize( vec2( mid.z - cameraPosition.z, cameraPosition.x - mid.x ) + 1e-4 ); p = vec3( side.x * position.x * s, ( position.y * 0.5 + 0.5 ) * uTall * come, side.y * position.x * s ); vAt = vec2( position.x, position.y * 0.5 + 0.5 );
  }
  vec4 v = modelViewMatrix * vec4( p, 1.0 );
  if ( aKind.x > 1.5 && aKind.x < 2.5 ) v.xy += position.xy * ( 0.014 + 0.022 * fract( aKind.y * 5.7 ) ) * ( 1.0 + gone );
  gl_Position = projectionMatrix * v;
}`;
const LIGHT_FRAGMENT = /* glsl */`
uniform vec3 uOne, uTwo; uniform float uTime; uniform vec4 uIs;
varying vec3 vKind; varying vec2 vAt; varying float vEdge, vFar;
float hash( float n ) { return fract( sin( n * 91.3458 ) * 47453.5453 ); }
/** 1 on a line around the middle, as fine as a pixel allows. */
float ring( float d, float at, float w ) { float e = max( fwidth( d ), 0.004 ); return 1.0 - smoothstep( w, w + e * 1.5, abs( d - at ) ); }
/** Pieces of a ring with gaps between them: how many, how much of each is there, and by how much they have turned. */
float pieces( float a, float n, float full, float turn ) { float k = abs( fract( ( a / 6.2831853 + turn ) * n ) - 0.5 ) * 2.0, e = max( fwidth( k ), 0.01 ); return 1.0 - smoothstep( full, full + e, k ); }
void main() {
  float r = uIs.x, near = uIs.y, left = 1.0 - uIs.w, come = uIs.z, a; vec3 c = vec3( 0.0 );
  if ( vKind.x < 0.5 ) {
    // a curtain of fine rays that is dense at its edges and at the ground, and open where one looks through it
    float up = max( 0.0, 1.0 - vAt.y ), n = max( 24.0, floor( r * 46.0 ) ), u = vAt.x * n, id = mod( floor( u ), n ), ray = hash( id ), l = 1.0 - smoothstep( 0.1, 0.5, abs( fract( u ) - 0.5 ) );
    float tip = 0.35 + 0.65 * ray * ( 0.75 + 0.25 * sin( uTime * ( 1.0 + 2.0 * ray ) + ray * 40.0 ) ), rays = l * ( 1.0 - smoothstep( tip * 0.3, tip, vAt.y ) ) * ( 0.35 + 0.65 * ray ), edge = pow( max( 0.0, vEdge ), 6.0 );
    float h = fract( uTime * 0.28 ), scan = exp( - 900.0 * ( vAt.y - h ) * ( vAt.y - h ) ) * ( 1.0 - h );
    a = up * up * ( 0.03 + 0.16 * edge ) + rays * up * ( 0.12 + 0.4 * edge ) + scan * ( 0.22 + 0.5 * edge ) + exp( - vAt.y * 34.0 ) * 0.65;
    c = mix( uOne, uTwo, smoothstep( 0.0, 0.75, vAt.y ) ) * a * mix( 1.0, 0.5, near ) * left * left; c += vec3( 1.0 ) * ( scan * edge * 0.25 + rays * edge * 0.12 ) * left;
  } else if ( vKind.x < 1.5 ) {
    float d = length( vAt ), t = uTime * ( 1.0 + near ), w = clamp( r * 0.02, 0.018, 0.05 ), many = max( 1.0, floor( r + 0.4 ) ), g = uIs.w; a = atan( vAt.y, vAt.x );
    if ( d > r * ( 1.35 + 1.6 * g ) ) discard;
    float lines = ring( d, r, w ) * 1.2 + ring( d, r * 0.9, w * 1.9 ) * pieces( a, 12.0 * many, 0.62, t * 0.03 ) * 0.6 + ring( d, r * 0.8, w * 0.35 ) * 0.5 + ring( d, r * 0.74, w * 1.1 ) * pieces( a, 60.0 * many, 0.3, - t * 0.012 ) * 0.7;
    // four signs that point to the middle, and a wave that runs outwards
    vec2 q = vAt / r; q = abs( q.x ) > abs( q.y ) ? vec2( q.y, abs( q.x ) ) : vec2( q.x, abs( q.y ) ); float tip = q.y - 1.12 - abs( q.x ) * 0.9 - 0.035 * sin( uTime * 3.0 ), e = max( fwidth( tip ), 0.004 ), mark = smoothstep( 0.0, e, tip ) * ( 1.0 - smoothstep( 0.05, 0.05 + e, tip ) ) * step( abs( q.x ), 0.13 );
    float k = fract( uTime * 0.45 ), wave = exp( - 160.0 * ( d / r - k ) * ( d / r - k ) ) * ( 1.0 - k );
    float inside = 1.0 - smoothstep( 0.0, r, d ), glow = r < 3.0 ? inside * inside * 0.3 + exp( - 5.0 * abs( d - r ) ) * 0.16 : exp( - 3.0 * abs( d - r ) ) * 0.2;
    c = uOne * ( lines * ( 0.8 + 0.7 * near ) + glow + wave * 0.35 ) + uTwo * mark * 1.3 + vec3( 1.0 ) * ring( d, r, w * 0.35 ) * 0.7; c *= left * come;
    // somebody has been there: one ring runs away
    float far = r * ( 1.0 + 1.8 * g ); c += ( uTwo + 0.5 ) * exp( - 60.0 * ( d - far ) * ( d - far ) / ( r * r ) ) * left * left * step( 0.001, g ) * 1.6;
  } else if ( vKind.x < 2.5 ) { float d = length( vAt ), s = max( 0.0, 1.0 - d ); c = ( mix( uOne, uTwo, vKind.y ) * s * s * 1.6 + s * s * s * s * 0.9 ) * vEdge * left * come * ( 1.0 - smoothstep( 40.0, 70.0, vFar ) ); }
  else {
    float x = abs( vAt.x ), up = max( 0.0, 1.0 - vAt.y ), k = smoothstep( 7.0, 26.0, vFar ) * ( 1.0 - smoothstep( 420.0, 900.0, vFar ) ), run = exp( - 260.0 * pow( max( 0.0, fract( vAt.y * 1.0 - uTime * 0.16 ) ), 2.0 ) );
    c = ( mix( uOne, uTwo, vAt.y ) * ( exp( - 9.0 * x * x ) * 0.34 + exp( - 120.0 * x * x ) * 0.5 ) + vec3( 1.0 ) * exp( - 160.0 * x * x ) * ( 0.12 + 0.6 * run ) ) * up * k * ( 1.0 - smoothstep( 0.75, 1.0, x ) ) * left;
  }
  gl_FragColor = vec4( c, 1.0 );
}`;
const THING_VERTEX = /* glsl */`
attribute vec3 color; attribute vec2 aWhat; varying vec3 vC, vN, vW; varying vec2 vWhat;
void main() { vC = color; vWhat = aWhat; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = mat3( modelMatrix ) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const THING_FRAGMENT = /* glsl */`
uniform vec3 uOne, uTwo; uniform vec4 uIs; varying vec3 vC, vN, vW; varying vec2 vWhat;
/** A small studio in the middle of the night: a dark sky, the neon of a street all around, and two lamps with soft edges. */
vec3 studio( vec3 r ) {
  float a = atan( r.z, r.x ), low = 1.0 - smoothstep( 0.02, 0.4, abs( r.y + 0.06 ) );
  vec3 c = mix( vec3( 0.03, 0.02, 0.06 ), vec3( 0.17, 0.2, 0.42 ), smoothstep( -0.4, 0.9, r.y ) );
  c += ( mix( uOne, vec3( 1.0, 0.25, 0.65 ), 0.45 ) * ( 0.5 + 0.5 * sin( a * 2.0 ) ) + mix( uTwo, vec3( 0.2, 0.75, 1.0 ), 0.45 ) * ( 0.5 - 0.5 * sin( a * 3.0 + 1.0 ) ) ) * low * 0.9;
  c += vec3( 1.0, 0.96, 0.9 ) * 3.0 * smoothstep( 0.8, 0.92, dot( r, vec3( -0.49, 0.76, 0.43 ) ) ) + vec3( 0.75, 0.88, 1.0 ) * 1.7 * smoothstep( 0.86, 0.95, dot( r, vec3( 0.66, 0.44, -0.61 ) ) );
  return c;
}
void main() {
  vec3 n = normalize( vN ), v = normalize( cameraPosition - vW ), r = reflect( - v, n ); float f = pow( clamp( 1.0 - dot( n, v ), 0.0, 1.0 ), 5.0 ), metal = vWhat.y;
  vec3 base = mix( vec3( 0.05 ), vC, metal ), light = mix( vec3( 0.2, 0.15, 0.28 ), vec3( 0.42, 0.48, 0.7 ), n.y * 0.5 + 0.5 ) + max( 0.0, dot( n, vec3( -0.49, 0.76, 0.43 ) ) ) * vec3( 0.9, 0.88, 0.95 );
  vec3 c = vC * light * ( 1.0 - metal * 0.85 ) + studio( r ) * ( base + ( 1.0 - base ) * f ) + vC * vWhat.x + mix( uOne, uTwo, 0.5 ) * f * 0.7;
  gl_FragColor = vec4( c * ( 1.0 + 0.25 * uIs.y + 2.5 * uIs.w ), 1.0 );
}`;

// One of each for all checkpoints, and they are never put away: a graphics chip needs a while for their shaders, and jobs, missions and repairs come and go all the time.
const time = { value: 0 }, tints = () => ({ uTime: time, uTall: { value: 60 }, uOne: { value: new Color() }, uTwo: { value: new Color() }, uIs: { value: new Vector4() } });
export const CHECK_LIGHT = new ShaderMaterial({ uniforms: tints(), side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: LIGHT_VERTEX, fragmentShader: LIGHT_FRAGMENT });
export const CHECK_THING = new ShaderMaterial({ uniforms: tints(), vertexShader: THING_VERTEX, fragmentShader: THING_FRAGMENT });
const soft = (k: number) => k * k * (3 - 2 * k);

interface Shown { group: Group; thing: Mesh | null; make: (() => BufferGeometry) | null; /** see `uIs` */ is: Vector4; age: number }
/** `faces`: the thing is a gate that looks at the player and stays where it is. `slim`: how wide it is, for many on one square. `tall`: metres of the beam that is seen from far away. */
export interface Kind { faces?: boolean; slim?: number; tall?: number }

/** Checkpoints: light on the ground and around a place somebody is on the way to, with a thing that floats in it. It notices who comes, and bursts once they have been there. */
export class Columns {
  /** a layer of the city, so that it does not look for new figures in here */
  readonly group = new Group();
  private readonly shown = new Map<Stop, Shown>(); private readonly going: Shown[] = []; private readonly made = new Map<() => BufferGeometry, BufferGeometry>();
  private readonly shape = lightShape(); private readonly one: Color; private readonly two: Color;
  constructor(colours: readonly [string, string], private readonly thing: () => BufferGeometry, private readonly ground: Ground, private readonly kind: Kind = {}) {
    this.group.userData.layer = true; [this.one, this.two] = colours.map((c) => new Color(c)) as [Color, Color];
  }
  /** `r`: only an area of so many metres, with nothing in its middle */
  add(s: Stop, r = 0, thing = this.thing) {
    const group = new Group(), is = new Vector4(r || WIDE * (this.kind.slim ?? 1), 0, 0, 0), light = new Mesh(this.shape, CHECK_LIGHT);
    light.renderOrder = 2; light.frustumCulled = false; light.onBeforeRender = this.tint(CHECK_LIGHT, is); group.add(light); group.position.set(s.x, this.ground.height(s.x, s.z) ?? 1, s.z);
    this.shown.set(s, { group, thing: null, make: r ? null : () => { let g = this.made.get(thing); if (!g) this.made.set(thing, g = thing()); return g; }, is, age: 0 }); this.group.add(group);
  }
  /** Everything else goes. */
  keep(left: readonly Stop[]) { for (const [s, c] of this.shown) if (!left.includes(s)) { this.shown.delete(s); this.going.push(c); } }
  /** `rank`: where something comes in an order: 0 is the next one, 1 the one after it, which is smaller, and the rest waits. */
  update(dt: number, x: number, z: number, rank: (s: Stop) => number) {
    time.value = (time.value + dt * (uStill.value ? 0.15 : 1)) % 3600; const { faces } = this.kind;
    for (const [s, c] of this.shown) {
      const k = rank(s), away = Math.hypot(s.x - x, s.z - z), { group, is } = c; group.visible = k < 2; group.scale.setScalar(k === 1 ? 0.6 : 1);
      const y = this.ground.height(s.x, s.z); if (y !== null) group.position.y = y + 0.03;
      if (!group.visible) continue;
      c.age += dt; is.z = uStill.value ? 1 : soft(Math.min(1, c.age / COMES)); is.y += (Number(away < NOTICES + is.x) * Math.max(0, Math.min(1, (NOTICES + is.x - away) / 3)) - is.y) * Math.min(1, dt * 6);
      if (!c.thing && c.make && away < SEEN) { c.thing = new Mesh(c.make(), CHECK_THING); c.thing.onBeforeRender = this.tint(CHECK_THING, is); group.add(c.thing); }
      const t = c.thing; if (!t) continue; t.visible = away < SEEN; const turn = time.value;
      t.position.y = (faces ? LOW : LOW + (HIGH - LOW) * is.y) + Math.sin(turn * 1.8 + s.x) * 0.07; t.rotation.y = faces ? Math.atan2(x - s.x, z - s.z) : turn * 0.9 + s.z; t.scale.setScalar(is.z * (faces ? 1 : 1 - 0.15 * is.y));
    }
    for (let i = this.going.length; i--;) {
      const c = this.going[i], g = c.is.w = Math.min(1, c.is.w + dt / BURSTS); if (g === 1) { c.group.removeFromParent(); this.going.splice(i, 1); continue; }
      if (c.thing) { c.thing.rotation.y += dt * 9; c.thing.position.y += dt * 2.2; c.thing.scale.setScalar(Math.max(0.001, (1 + 0.6 * Math.sin(Math.min(1, g * 2.2) * Math.PI)) * (1 - soft(g)))); }
    }
  }
  /** All of them share a look: each says what is its own just before it is drawn. */
  private tint(look: ShaderMaterial, is: Vector4) { return () => { const { uOne, uTwo, uIs, uTall } = look.uniforms; uOne.value.copy(this.one); uTwo.value.copy(this.two); uIs.value.copy(is); uTall.value = this.kind.tall ?? 60; look.uniformsNeedUpdate = true; }; }
  dispose() { this.group.removeFromParent(); for (const g of this.made.values()) g.dispose(); this.shape.dispose(); }
}
