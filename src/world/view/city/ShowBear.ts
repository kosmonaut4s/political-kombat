import { AdditiveBlending, BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, Mesh, ShaderMaterial, Sphere } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { life } from './LifeField';
import { HEAD, NECK, sculpt, SKIN, spend } from './ShowSculpt';
import { type Shared, uStill } from './shared';

/** Where it stands: between the towers, with a street's width to the nearest house on every side. `ground` is the height of the square there, `ring` that of the disc of light under its feet. */
export const BEAR = { x: -198, z: 1085, ground: 1.1, ring: 8, scale: 40 };
/** Light that is only added is not mixed with the haze but swallowed by it, more slowly than the houses are: a show is meant to be seen from afar. */
export const CLEAR_GLSL = 'float clearAt( float d ) { return exp( - d * d * 0.95e-6 ); }';
export const DICE_GLSL = 'float dice( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); } float dice3( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }';

/** Moves the joints. Which part a corner belongs to follows from where it is when the bear stands still. */
const POSE = /* glsl */`
uniform vec4 uHead, uArms; uniform float uTime, uSway, uStill;
mat3 aboutX( float a ) { float c = cos( a ), s = sin( a ); return mat3( 1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c ); }
mat3 aboutY( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c ); }
mat3 aboutZ( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0 ); }
void bend( inout vec3 p, inout vec3 n, vec3 joint, mat3 m ) { p = joint + m * ( p - joint ); n = m * n; }
void pose( inout vec3 p, inout vec3 n, float skin ) {
  vec3 r = p, f = vec3( 0.0, ${NECK.toFixed(2)}, 0.0 ) + ( r - vec3( 0.0, ${NECK.toFixed(2)}, 0.0 ) ) / ${HEAD.toFixed(2)}; float side = abs( r.x );
  float head = smoothstep( 1.5, 1.7, r.y ) * ( 1.0 - smoothstep( 0.26, 0.4, side ) ), jaw = ( 1.0 - smoothstep( -0.012, 0.004, f.y - 1.672 + f.z * 0.13 ) ) * smoothstep( 0.05, 0.15, f.z ) * step( 1.5, r.y ) * step( side, 0.16 );
  jaw = skin > ${SKIN.tooth}.5 ? 1.0 : skin > ${SKIN.fur}.5 ? 0.0 : jaw;
  float right = smoothstep( 0.26, 0.44, r.x ) * smoothstep( 1.1, 1.22, r.y ), fore = right * smoothstep( 1.46, 1.62, r.y ), paw = right * smoothstep( 1.82, 1.9, r.y );
  float left = smoothstep( 0.24, 0.42, max( 0.0, r.z - 0.3 ) * 1.3 - r.x ) * smoothstep( 0.9, 1.02, r.y ) * ( 1.0 - head ), hand = left * smoothstep( 0.1, 0.26, r.z );
  bend( p, n, vec3( 0.0, 1.655, 0.08 ), aboutX( uHead.z * jaw ) );
  bend( p, n, vec3( 0.0, 1.58, -0.03 ), aboutY( uHead.x * head ) * aboutX( uHead.y * head ) );
  bend( p, n, vec3( 0.65, 1.86, 0.17 ), aboutZ( uArms.x * 0.55 * paw ) );
  bend( p, n, vec3( 0.565, 1.49, 0.06 ), aboutZ( uArms.x * fore ) * aboutX( uArms.y * 0.5 * fore ) );
  bend( p, n, vec3( 0.27, 1.36, 0.0 ), aboutZ( uArms.x * 0.22 * right - uArms.y * 0.3 * right ) );
  bend( p, n, vec3( -0.5, 1.09, 0.1 ), aboutX( - uArms.z * hand ) * aboutY( uArms.z * 0.5 * hand ) );
  bend( p, n, vec3( -0.27, 1.36, 0.0 ), aboutX( - uArms.z * 0.6 * left ) );
  // breath in belly and chest, and the weight goes from one leg to the other
  p += n * uHead.w * smoothstep( 0.6, 0.95, r.y ) * ( 1.0 - smoothstep( 1.25, 1.5, r.y ) ) * ( 1.0 - max( left, right ) ); p.y += uHead.w * 0.7 * smoothstep( 0.9, 1.3, r.y );
  float up = smoothstep( 0.3, 1.5, r.y ); bend( p, n, vec3( 0.0, 0.6, 0.0 ), aboutZ( uSway * 0.45 * up ) * aboutY( - uSway * 1.4 * up ) );
  p.x += uSway * 0.35 * smoothstep( 0.1, 0.8, r.y );
}
${DICE_GLSL} ${CLEAR_GLSL}
// now and then slices of the picture slip aside
float slip( float y ) { float s = floor( y * 13.0 ), when = floor( uTime * 0.31 ); return ( 1.0 - uStill ) * step( 0.72, dice( s + floor( uTime * 6.0 ) * 1.7 ) ) * step( 0.6, dice( when ) ) * step( fract( uTime * 0.31 ), 0.13 ) * ( dice( s * 3.1 + when ) - 0.5 ) * 0.16; }`;

const FUR_V = /* glsl */`attribute float aSkin; varying vec3 vRest, vN, vTo; varying float vHigh, vClear; flat varying float vSkin; ${POSE}
void main() {
  vec3 p = position, n = normal; vRest = position; vSkin = aSkin; pose( p, n, aSkin ); p.x += slip( p.y ); vHigh = p.y;
  vec4 w = modelMatrix * vec4( p, 1.0 ); vTo = w.xyz - cameraPosition; vN = mat3( modelMatrix ) * n; vClear = clearAt( length( vTo ) );
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FUR_F = /* glsl */`uniform float uTime, uCalm, uAwake; uniform vec4 uHead; varying vec3 vRest, vN, vTo; varying float vHigh, vClear; flat varying float vSkin; ${DICE_GLSL}
float soft( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( dice3( i ), dice3( i + vec3( 1, 0, 0 ) ), f.x ), mix( dice3( i + vec3( 0, 1, 0 ) ), dice3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( dice3( i + vec3( 0, 0, 1 ) ), dice3( i + vec3( 1, 0, 1 ) ), f.x ), mix( dice3( i + vec3( 0, 1, 1 ) ), dice3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float line( float v, float thick ) { float w = fwidth( v ) + 1e-4; return mix( 1.0 - smoothstep( thick - w, thick + w, abs( fract( v ) - 0.5 ) * 2.0 ), thick, smoothstep( 0.3, 0.8, w ) ); }
const vec3 CYAN = vec3( 0.03, 0.66, 1.0 ), PINK = vec3( 1.0, 0.05, 0.5 );
void main() {
  vec3 e = - normalize( vTo ), n = normalize( vN ); if ( dot( n, e ) < 0.0 ) n = - n;
  // tufts of fur, long along the body
  float fur = soft( vRest * vec3( 58.0, 15.0, 58.0 ) ) * 0.6 + soft( vRest * vec3( 120.0, 34.0, 120.0 ) ) * 0.4;
  vec3 across = normalize( vec3( e.z, 0.0, - e.x ) ); if ( vSkin < 0.5 ) n = normalize( n + across * ( fur - 0.5 ) * 0.55 );
  float edge = 1.0 - max( dot( n, e ), 0.0 ), rim = pow( max( edge, 0.0 ), 2.6 ), to = dot( n, across );
  vec3 hue = mix( CYAN, PINK, smoothstep( 0.05, 0.75, to ) );
  // a cool light from above and the side gives it a body
  float key = max( 0.0, dot( n, normalize( vec3( 0.0, 0.75, 0.0 ) - across * 0.75 + e * 0.45 ) ) );
  float scan = line( vHigh * 74.0 - uTime * 0.6, 0.42 ), level = line( vRest.y * 15.0 + ( fur - 0.5 ) * 0.12, 0.08 );
  float pass = fract( uTime * 0.075 - vHigh / 2.5 ), sweep = exp( - pass * 9.0 ) * 0.5 + exp( - pass * 90.0 ) * 1.6;
  vec3 c = hue * rim * 1.9 + CYAN * ( 0.05 + 0.5 * key * key * ( 0.55 + 0.75 * fur ) ) * ( 0.35 + 0.9 * scan ) + hue * level * ( 0.1 + 0.7 * edge ) + mix( CYAN, PINK, 0.25 ) * sweep * ( 0.12 + 0.5 * scan * ( 0.3 + edge ) );
  // points that flash up in it
  vec3 g = vRest * 34.0, cell = floor( g ); float seed = dice3( cell + 7.0 ), size = max( 0.16, length( fwidth( g ) ) * 0.6 );
  c += mix( CYAN, vec3( 1.0 ), 0.55 ) * step( 0.86, seed ) * ( 1.0 - smoothstep( size * 0.4, size, length( fract( g ) - 0.5 ) ) ) * pow( max( 0.0, 0.5 + 0.5 * sin( uTime * ( 1.0 + seed ) * 1.4 + seed * 700.0 ) ), 5.0 ) * 2.2;
  // when it growls the sound runs through it from its mouth
  float wave = distance( vRest, vec3( 0.0, 1.66, 0.3 ) ); c += hue * smoothstep( 0.25, 0.5, uHead.z ) * pow( max( 0.0, 0.5 + 0.5 * sin( wave * 21.0 - uTime * 11.0 ) ), 6.0 ) * exp( - wave * 1.6 ) * ( 0.5 + edge );
  float body = 0.8;
  if ( vSkin > 4.5 && abs( vSkin - ${SKIN.tongue}.0 ) > 0.5 ) { c = vec3( 0.75, 0.95, 1.0 ) * ( 0.7 + key ); body = 1.0; }
  // amber eyes with a pupil that looks where the head looks
  else if ( abs( vSkin - ${SKIN.eye}.0 ) < 0.5 ) { float iris = length( vRest.xy - vec2( sign( vRest.x ) * ${(0.0715 * HEAD).toFixed(4)}, ${(NECK + 0.191 * HEAD).toFixed(4)} ) ) * 90.0; c = mix( vec3( 0.05, 0.015, 0.0 ), vec3( 1.0, 0.5, 0.08 ) * 2.6, smoothstep( 0.42, 0.62, iris ) ); body = 1.0; }
  else if ( abs( vSkin - ${SKIN.nose}.0 ) < 0.5 ) { c = hue * ( 0.03 + 1.2 * rim + pow( max( key, 0.0 ), 5.0 ) * 1.2 ); body = 1.0; }
  else if ( vSkin > 1.5 ) { c = PINK * ( 0.65 + 0.5 * scan + rim ) + sweep * PINK * 0.4; body = 0.85; }
  else if ( vSkin > 0.5 ) { c = mix( PINK, vec3( 1.0, 0.5, 0.8 ), key ) * ( 0.75 + 1.1 * rim + 0.9 * key ); body = 0.85; }
  // its feet stand in the light of the ring
  c += CYAN * exp( - vHigh * 9.0 ) * 0.5;
  float on = vClear * ( 1.0 - uCalm ) * ( 0.94 + 0.06 * sin( uTime * 2.3 ) ) * mix( 0.05 + 0.03 * sin( uTime * 0.9 ), 1.0, uAwake );
  gl_FragColor = vec4( c * on, body * on );
}`;

/** Sparks that come off it: they start on its skin, rise and go out. */
const MOTE_V = /* glsl */`attribute vec3 aAt, aOut; attribute float aSeed; uniform float uCalm, uAwake; varying vec2 vUv; varying vec3 vC; ${POSE}
void main() {
  float life = fract( uTime * ( 0.09 + 0.08 * dice( aSeed ) ) + dice( aSeed + 3.0 ) ); vec3 p = aAt, n = aOut; pose( p, n, 0.0 );
  p += n * life * 0.13 + vec3( sin( uTime * 0.7 + aSeed ) * 0.05, 0.3 * life, cos( uTime * 0.6 + aSeed * 1.3 ) * 0.05 ) * life;
  vec4 v = viewMatrix * modelMatrix * vec4( p, 1.0 ); float d = - v.z, size = max( 0.3 * ( 1.0 - 0.6 * life ), d * 0.0017 );
  vUv = position.xy; vC = mix( vec3( 0.1, 0.8, 1.0 ), vec3( 1.0, 0.1, 0.55 ), step( 0.7, dice( aSeed + 9.0 ) ) ) * smoothstep( 0.0, 0.06, life ) * ( 1.0 - life ) * 1.5 * clearAt( d ) * ( 1.0 - uCalm ) * uAwake;
  v.xy += position.xy * size; gl_Position = projectionMatrix * v;
}`;

const MOTES = 900;
const during = (t: number, from: number, to: number, soft: number) => MathUtils.smoothstep(t, from, from + soft) * (1 - MathUtils.smoothstep(t, to - soft, to));

/** The bear of Berlin as a hologram, eighty metres high. It breathes, looks around, waves, and growls when it has waited too long. */
export class ShowBear {
  readonly body: Mesh; readonly sparks: Mesh;
  /** The nearest skin only, without a colour: otherwise its arms would shine through its back. */
  readonly depth: Mesh;
  private readonly head = { value: new Float32Array(4) }; private readonly arms = { value: new Float32Array(4) }; private readonly sway = { value: 0 }; /** 0 while it sleeps, because nobody has answered its request yet */ readonly awake = { value: 1 };
  private readonly motes = new InstancedBufferGeometry();
  /** It is modelled during the first pictures, and anew when another level needs a finer or coarser one. */
  private work: Generator<void, BufferGeometry> | null = null;
  private skin: BufferGeometry | null = null;
  private cell = 0; private fine = false;

  constructor(d: Disposer, { uniforms: { uTime, uCalm } }: Shared) {
    const g = d.add(new BufferGeometry()), uniforms = { uTime, uCalm, uStill, uHead: this.head, uArms: this.arms, uSway: this.sway, uAwake: this.awake };
    this.depth = new Mesh(g, d.add(new ShaderMaterial({ uniforms, vertexShader: FUR_V, fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }', colorWrite: false })));
    // what is behind it is a little darker, so that it stands out from lit windows
    this.body = new Mesh(g, d.add(new ShaderMaterial({ uniforms, vertexShader: FUR_V, fragmentShader: FUR_F, transparent: true, premultipliedAlpha: true, depthWrite: false })));
    this.sparks = new Mesh(d.add(this.motes), d.add(new ShaderMaterial({ uniforms, vertexShader: MOTE_V, fragmentShader: 'varying vec2 vUv; varying vec3 vC; void main() { float r = length( vUv ); gl_FragColor = vec4( vC * ( pow( max( 0.0, 1.0 - r ), 2.5 ) * 0.7 + exp( - r * r * 26.0 ) ), 1.0 ); }', transparent: true, depthWrite: false, blending: AdditiveBlending })));
    this.depth.renderOrder = 20; this.body.renderOrder = 21; this.sparks.renderOrder = 22;
    for (const m of [this.depth, this.body, this.sparks]) { m.position.set(BEAR.x, BEAR.ground + BEAR.ring, BEAR.z); m.scale.setScalar(BEAR.scale); m.visible = false; }
  }
  /** The places on the first skin do for every later one. */
  private dust(g: BufferGeometry) {
    const { motes } = this, { position: p, normal: n, aSkin } = g.attributes, at = new Float32Array(MOTES * 3), out = new Float32Array(MOTES * 3);
    for (let i = 0, j = 0; i < MOTES; j++) {
      const k = Math.floor(((j * 0.618034) % 1) * p.count); if (aSkin.getX(k) !== SKIN.fur) continue;
      for (let c = 0; c < 3; c++) { at[i * 3 + c] = p.getComponent(k, c); out[i * 3 + c] = n.getComponent(k, c); }
      i++;
    }
    motes.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); motes.setIndex([0, 1, 2, 0, 2, 3]);
    motes.setAttribute('aAt', new InstancedBufferAttribute(at, 3)); motes.setAttribute('aOut', new InstancedBufferAttribute(out, 3)); motes.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: MOTES }, (_, i) => i * 1.37), 1));
    motes.boundingSphere = new Sphere().copy(g.boundingSphere!);
  }

  private show() { this.body.visible = !!this.skin; this.depth.visible = this.sparks.visible = !!this.skin && this.fine; }
  quality(q: QualityProfile) {
    this.fine = q.id !== 'LOW'; this.show();
    const cell = this.fine ? 0.0205 : 0.031; if (cell !== this.cell) { this.cell = cell; this.work = sculpt(cell); }
    this.motes.instanceCount = Math.round(MOTES * Math.min(1, q.density));
  }

  update(time: number) {
    const step = this.work && spend(this.work);
    if (step?.done) { this.work = null; this.skin?.dispose(); this.skin = this.depth.geometry = this.body.geometry = step.value; if (!this.motes.boundingSphere) this.dust(step.value); this.show(); }
    if (!this.skin) return;
    const { head, arms, depth, body, sparks } = this, t = time % 24, wave = during(t, 1, 10, 1.4) * life.at(BEAR.x, BEAR.z, 'klang', true), on = this.awake.value = life.at(BEAR.x, BEAR.z, 'klang', true), growl = during(t, 14, 18.6, 0.8) * (1 - uStill.value) * on;
    head.value[0] = Math.sin(time * 0.31) * 0.5 * (1 - 0.8 * growl); head.value[1] = 0.1 + Math.sin(time * 0.53) * 0.06 - 0.36 * growl + 0.42 * (1 - on);
    head.value[2] = 0.06 + 0.05 * Math.sin(time * 1.1) + growl * (0.5 + 0.035 * Math.sin(time * 11)); head.value[3] = 0.012 * Math.sin(time * 1.15) + 0.012 * growl;
    arms.value[0] = wave * 0.4 * Math.sin(time * 2.7) + (1 - wave) * 0.06 * Math.sin(time * 0.8); arms.value[1] = 0.1 * Math.sin(time * 0.6) - 0.3 * growl; arms.value[2] = 0.14 * Math.sin(time * 0.75) + 0.3 * growl;
    this.sway.value = 0.055 * Math.sin(time * 0.62);
    // from the way to Leipziger Platz over to Ebertstrasse and back
    const turn = 2.42 + 0.5 * Math.sin(time * 0.085); for (const m of [depth, body, sparks]) m.rotation.y = turn;
  }
  dispose() { this.skin?.dispose(); }
}
