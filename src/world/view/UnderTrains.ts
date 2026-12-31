import { CanvasTexture, Color, CustomBlending, DoubleSide, Group, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, SRGBColorSpace, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { LINES, STATIONS } from '../under/net';
import { CAR, fromCar, type Train } from '../under/trains';
import { pieces } from './city/Pieces';
import { Copies } from './city/SkyDrones';
import { signs } from './UnderSigns';
import { SIGN } from './UnderShape';

/** What a corner of the train is made of, as tools/under/train.py writes it down. */
const KINDS = ['paint', 'dark', 'metal', 'rubber', 'cloth', 'trim', 'glass', 'eye', 'neon', 'line', 'sign', 'plan', 'floor', 'lamp', 'roof', 'edge', 'screen'].map((k, i) => `const int ${k.toUpperCase()} = ${i};`).join(' ');
/** For each copy: where it is and its turn; colour of its line, and whether its nose is ahead (1) or behind (-1); where it goes, what comes next, its line, its own number; how far along the car it lies, whether it is turned around, how far the doors are open (below 0 on the right), and where on the plan of the line the next stop is. */
const ROW = ['iAt', 'iLine', 'iSay', 'iLeaf'] as const, EACH = ROW.length * 4;
/** Metres up to which a car has all of its details, and how many have them at once. */
const NEAR: Readonly<Record<QualityId, [number, number]>> = { LOW: [16, 1], MEDIUM: [24, 2], HIGH: [38, 4], ULTRA: [52, 6] };
const MOST = 20, LEAVES = 12;

/** Every line with the names of its stops, as it hangs over the windows. */
function plans(): CanvasTexture {
  const c = document.createElement('canvas'), W = 2048, H = 128; c.width = W; c.height = H * 4; const g = c.getContext('2d')!; g.fillStyle = '#05070d'; g.fillRect(0, 0, W, H * 4); g.textAlign = 'center'; g.textBaseline = 'middle';
  LINES.forEach(({ id, colour, stops }, i) => {
    const y = i * H, w = W / stops.length; g.fillStyle = colour; g.fillRect(w / 2, y + 88, W - w, 12); g.font = '800 34px system-ui, sans-serif'; g.fillRect(14, y + 12, 84, 44); g.fillStyle = '#fff'; g.fillText(id, 56, y + 36);
    stops.forEach((s, k) => { const x = (k + 0.5) * w; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y + 94, 15, 0, 7); g.fill(); g.fillStyle = '#05070d'; g.beginPath(); g.arc(x, y + 94, 8, 0, 7); g.fill(); g.fillStyle = '#e8ecf6'; g.font = '600 32px system-ui, sans-serif'; g.fillText(STATIONS.find((e) => e.id === s)!.name, x + (k ? 0 : 52), y + 42, w - 24 - (k ? 0 : 104)); });
  });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The light of a train that shines ahead: where it comes from and how strong it is, and its direction. */
export interface Beam { at: Vector3; to: Vector3; power: number }
export const beams: readonly Beam[] = Array.from({ length: 3 }, () => ({ at: new Vector3(), to: new Vector3(0, 0, 1), power: 0 }));

function look(d: Disposer, clear: boolean, time: { value: number }, room: { value: Color }, plan: CanvasTexture): MeshStandardMaterial {
  const m = d.add(new MeshStandardMaterial({ roughness: 0.5, metalness: 0, side: DoubleSide, ...(clear && { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }) }));
  m.defines = { ...m.defines, ...(clear && { CLEAR: 1 }) }; m.customProgramCacheKey = () => `train ${clear}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uRoom: room, uSigns: { value: signs() }, uPlans: { value: plan } });
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
attribute vec4 _part, ${ROW.join(', ')}; flat varying int vKind; flat varying vec4 vLine, vSay; flat varying float vOpen, vNext; varying float vFree, vDoor; varying vec2 vAt; varying vec3 vP, vL, vSpot, vAcross;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`float side = iLeaf.y > 0.5 ? -1.0 : 1.0, cy = cos( iAt.w ), sy = sin( iAt.w ); mat3 lie = mat3( cy, 0.0, - sy, 0.0, 1.0, 0.0, sy, 0.0, cy );
vL = normal * vec3( side, 1.0, side ); vec3 objectNormal = lie * vL;`)
      .replace('#include <begin_vertex>', /* glsl */`vKind = int( _part.x + 0.5 ); vFree = _part.y / 255.0; vLine = iLine; vSay = iSay; vOpen = iLeaf.z; vNext = iLeaf.w; vAt = uv / 2048.0;
vDoor = iLeaf.x != 0.0 ? position.z : 9.0; vP = position * vec3( side, 1.0, side ); if ( iLeaf.x != 0.0 ) vP += vec3( side * smoothstep( 0.0, 0.14, abs( iLeaf.z ) ) * 0.055, 0.0, iLeaf.x ); vec3 transformed = lie * vP + iAt.xyz; vSpot = transformed; vAcross = lie[ 0 ];`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
flat varying int vKind; flat varying vec4 vLine, vSay; flat varying float vOpen, vNext; varying float vFree, vDoor; varying vec2 vAt; varying vec3 vP, vL, vSpot, vAcross; uniform float uTime; uniform vec3 uRoom; uniform sampler2D uSigns, uPlans;
${KINDS}
float dice( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float grain( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( dice( i ), dice( i + vec2( 1, 0 ) ), f.x ), mix( dice( i + vec2( 0, 1 ) ), dice( i + 1.0 ), f.x ), f.y ); }
float band( float v, float a, float b ) { float w = fwidth( v ) + 1e-4; return smoothstep( a - w, a + w, v ) * ( 1.0 - smoothstep( b - w, b + w, v ) ); }
/** The name of a station, with the line in front of it. */
vec3 says( float n, vec2 p ) { return texture2D( uSigns, vec2( ( n >= ${SIGN.rows}.0 ? 0.5 : 0.0 ) + clamp( p.x, 0.0, 1.0 ) * 0.5, 1.0 - ( mod( n, ${SIGN.rows}.0 ) + 1.0 - clamp( p.y, 0.02, 0.98 ) ) / ${SIGN.rows}.0 ) ).rgb; }
/** What lies around the train: the lights in the ceiling of the place, which run over it as it goes, and the glow of the walls. */
vec3 around( vec3 r, float soft ) {
  float along = dot( vSpot.xz + r.xz * 3.2 / max( 0.12, abs( r.y ) ), vec2( - vAcross.z, vAcross.x ) ), lamp = 1.0 - smoothstep( 0.1, 0.2 + soft, abs( fract( along / 4.0 ) - 0.5 ) );
  return uRoom * ( 0.1 + 0.32 * exp( - abs( r.y - 0.12 ) * 5.0 ) ) + mix( vec3( 1.0, 0.94, 0.84 ), uRoom, 0.45 ) * lamp * smoothstep( 0.12, 0.5, r.y ) * 0.8 / ( 1.0 + soft * 2.0 );
}
/** A picture at the end of the car, a different one every few seconds, and what the driver sees. */
vec3 shows( vec2 p ) {
  if ( p.x < 1.0 ) { float on = step( abs( p.y - 0.5 - 0.22 * sin( p.x * 16.0 + uTime ) * sin( uTime * 0.7 + p.x * 3.0 ) ), 0.03 ); return vec3( 0.02, 0.09, 0.14 ) + vec3( 0.1, 0.8, 1.0 ) * on + vec3( 0.7, 0.3, 0.05 ) * step( p.y, 0.16 ) * step( fract( p.x * 9.0 ), 0.7 ) * step( p.x, 0.75 ); }
  p.x -= 1.0; float n = floor( uTime / 9.0 + vSay.w * 3.0 ), kind = mod( n, 3.0 ); vec3 a = 0.5 + 0.5 * cos( vec3( 0.0, 2.1, 4.2 ) + n * 1.7 ), b = 0.5 + 0.5 * cos( vec3( 1.0, 3.3, 5.1 ) + n * 2.3 ), c;
  if ( kind < 0.5 ) { float h = 0.16 + 0.34 * dice( vec2( floor( p.x * 11.0 ), n ) ), up = step( p.y, h ); c = mix( mix( a * 0.5, b * 0.12, p.y ), vec3( 0.008, 0.01, 0.02 ), up ) + up * step( 0.62, dice( floor( p * vec2( 44.0, 58.0 ) ) + n ) ) * vec3( 1.0, 0.72, 0.35 ) * 0.7; float moon = length( ( p - vec2( 0.68, 0.74 ) ) * vec2( 1.0, 1.5 ) ); c += ( 1.0 - smoothstep( 0.09, 0.1, moon ) ) * a * 1.4 + b * 0.2 * exp( - moon * 7.0 ); }
  else if ( kind < 1.5 ) { float col = floor( p.x * 12.0 ), h = 0.12 + 0.7 * abs( sin( uTime * ( 1.6 + dice( vec2( col, 3.0 ) ) * 3.0 ) + col ) ) * ( 0.4 + 0.6 * dice( vec2( col, n ) ) ); c = mix( a, b, p.y ) * step( p.y, h ) * step( fract( p.x * 12.0 ), 0.76 ) * step( fract( p.y * 22.0 ), 0.72 ) + a * 0.03; }
  else { vec2 q = ( p - vec2( 0.5, 0.52 ) ) * vec2( 1.0, 1.5 ); float r = length( q ), w = atan( q.y, q.x ); c = mix( a, b, 0.5 + 0.5 * sin( w * 3.0 + uTime ) ) * ( band( r, 0.26, 0.29 ) + band( abs( sin( w * 4.0 - uTime * 0.6 ) ) * 0.2 + 0.05, r - 0.012, r + 0.012 ) ) * 1.3 + b * 0.06; }
  return c * ( 0.85 + 0.15 * sin( p.y * 420.0 ) );
}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
vec3 shine = vec3( 0.0 ), tone = vec3( 0.03 ), eye = normalize( cameraPosition - vSpot ); float rough = 0.5, metal = 0.0, gloss = 0.0, dirt = grain( vP.zy * 1.3 ) * 0.6 + grain( vP.zy * 5.1 + 7.0 ) * 0.4, far = distance( cameraPosition, vSpot ), close = 1.0 - smoothstep( 5.0, 16.0, far ); bool within = abs( vP.x ) < 1.3 && vP.y > 0.93 && vP.y < 3.2;
float run = fwidth( vP.z ), open = vOpen * sign( vP.x ); vec3 face = normalize( vL ), warm = vec3( 1.0, 0.94, 0.85 );
// the light along the edges of the doors is as thick as a finger. Further away than a few metres that is less than a point, and it would come and go: there the door itself shines along its edge
float afar = smoothstep( 8.0, 18.0, far ), soft = max( 0.008, fwidth( vDoor ) ); vec3 edge = open > 0.001 ? mix( vec3( 1.0, 0.35, 0.03 ) * ( 0.35 + 0.65 * step( 0.5, fract( uTime * 2.5 ) ) ), vec3( 0.12, 1.0, 0.5 ), step( 0.985, open ) ) * 1.5 : vec3( 0.12 );
if ( vKind == PAINT ) {
  // it lies in the light of the lamps over the platform, which are white wherever the walls glow
  tone = vec3( 0.95, 0.6, 0.02 ) * ( 0.86 + 0.2 * dirt ) * mix( 0.7, 1.0, smoothstep( 0.9, 1.25, vP.y ) ); gloss = 0.55; rough = 0.32;
  // a stripe in the colour of the line that breaks up towards the doors
  float stripe = band( vP.y, 1.5, 1.6 ) + band( vP.y, 1.44, 1.47 ) * step( 0.35, dice( vec2( floor( vP.z * 5.0 ), 3.0 ) ) ); tone = mix( tone, vLine.rgb * 0.7, clamp( stripe, 0.0, 1.0 ) * step( abs( vP.z ), 7.3 ) ); shine += vLine.rgb * stripe * step( abs( vP.z ), 7.3 ) * 0.16 + tone * warm * ( 0.14 + 0.22 * smoothstep( 0.9, 3.4, vP.y ) );
} else if ( vKind == GLASS ) { tone = vec3( 0.008, 0.011, 0.016 ); gloss = 1.0; rough = 0.08;
#ifndef CLEAR
  // from far away one sees the light behind it, and that somebody sits there
  float some = step( 0.45, dice( vec2( floor( vP.z * 1.8 ), vSay.w * 9.0 + floor( vP.x ) ) ) ) * ( 1.0 - smoothstep( 0.1, 0.24, length( vec2( fract( vP.z * 1.8 ) - 0.5, ( vP.y - 2.02 ) * 0.9 ) ) ) ); if ( abs( vP.z ) < 7.3 ) shine += warm * mix( 0.42, 0.95, smoothstep( 1.75, 2.65, vP.y ) ) * ( 1.0 - 0.85 * some );
#endif
} else if ( vKind == DARK ) { tone = vec3( 0.022, 0.023, 0.028 ) * ( 0.7 + 0.6 * dirt ); gloss = vP.y > 0.92 ? 0.3 : 0.05; rough = 0.4;
} else if ( vKind == ROOF ) { tone = vec3( 0.1, 0.1, 0.11 ) * ( 0.6 + 0.7 * dirt ); rough = 0.7;
} else if ( vKind == METAL ) { tone = vec3( 0.55, 0.56, 0.6 ); metal = 0.55; rough = 0.3; gloss = 0.35;
} else if ( vKind == RUBBER ) { tone = vec3( 0.02 ); rough = 0.8;
} else if ( vKind == TRIM ) { tone = vec3( 0.5, 0.52, 0.56 ) * ( 0.9 + 0.12 * dirt ); rough = 0.55; if ( vP.y < 1.02 ) tone *= 0.5; if ( vP.y < 1.8 ) tone *= 0.72;
} else if ( vKind == CLOTH ) {
  // the pattern of the seats: shapes of the city in blue and black, with threads that glow
  vec2 q = vec2( vP.z, vP.y + abs( vP.x ) ) * 9.0; float a = grain( q ), b = grain( q * 1.7 + 11.0 ), thread = band( abs( a - 0.5 ), 0.0, 0.018 ); tone = mix( vec3( 0.03, 0.045, 0.12 ), vec3( 0.012 ), smoothstep( 0.46, 0.5, b ) ); tone = mix( tone, vec3( 0.09, 0.14, 0.32 ), smoothstep( 0.6, 0.63, a ) ); tone *= 1.0 - 0.3 * close * dice( floor( vec2( vP.z, vP.y - abs( vP.x ) ) * 260.0 ) ); shine += vLine.rgb * thread * 0.22 * ( 0.3 + 0.7 * close ); rough = 0.95;
} else if ( vKind == FLOOR ) {
  float speck = step( 0.93, dice( floor( vP.xz * 70.0 ) ) ) * close, way = band( abs( vP.x ), 0.6, 0.615 ); tone = vec3( 0.045, 0.047, 0.055 ) * ( 0.8 + 0.4 * dirt ) + speck * 0.12; rough = 0.28 + 0.3 * dirt; gloss = 0.3; shine += vLine.rgb * way * 0.55;
  // where the doors are the floor shows whether one can go
  float door = min( min( abs( vP.z ), abs( vP.z - 5.1 ) ), abs( vP.z + 5.1 ) ); shine += mix( vec3( 1.0, 0.12, 0.05 ), vec3( 0.1, 1.0, 0.45 ), step( 0.02, open ) ) * band( door, 0.66, 0.69 ) * step( 0.78, abs( vP.x ) ) * 0.8;
} else if ( vKind == EYE ) { shine += vLine.w > 0.0 ? vec3( 1.0, 0.96, 0.88 ) * 4.2 : vec3( 1.0, 0.02, 0.02 ) * 2.6;
} else if ( vKind == NEON ) { shine += vLine.rgb * ( 1.9 + 0.5 * sin( vP.z * 0.8 - uTime * 3.0 ) );
} else if ( vKind == LINE ) { shine += vLine.rgb * 1.25;
} else if ( vKind == LAMP ) { shine += warm * 1.75;
} else if ( vKind == EDGE ) { shine += edge * ( 1.0 - 0.9 * afar );
} else if ( vKind == SIGN ) { vec3 t = vAt.x > 1.5 ? says( vSay.y, vAt - vec2( 2.0, 0.0 ) ) : vLine.w == 0.0 ? vec3( 0.0 ) : says( vSay.x, vAt ); tone = vec3( 0.01 ); shine += t * 1.1; gloss = 0.3;
} else if ( vKind == PLAN ) { vec3 t = texture2D( uPlans, vec2( vAt.x, 1.0 - ( vSay.z + 1.0 - vAt.y ) / 4.0 ) ).rgb; tone = vec3( 0.01 ); shine += t * 0.9; gloss = 0.2;
  vec2 q = vec2( ( vAt.x - vNext ) * 15.8, vAt.y - 0.266 ); shine += vec3( 0.2, 1.0, 0.5 ) * ( 1.0 - smoothstep( 0.05, 0.11, length( q ) ) ) * ( 0.5 + 0.5 * sin( uTime * 5.0 ) ) * 1.6;
} else if ( vKind == SCREEN ) { tone = vec3( 0.01 ); shine += shows( vAt ) * 1.1; gloss = 0.35; }
#ifndef CLEAR
// far ahead, seen at a flat angle, several windows with the wall between them share one point: there both take the same mean, or they would jump from one to the other
if ( vKind == GLASS || ( abs( vP.x ) > 1.18 && abs( face.x ) > 0.6 && vP.y > 1.42 && vP.y < 2.56 && ( vKind == PAINT || vKind == DARK || vKind == TRIM || vKind == METAL || vKind == RUBBER ) ) ) {
  float share = smoothstep( 0.3, 1.2, run ); vec3 wall = vec3( 0.95, 0.6, 0.02 ) * 0.38;
  tone = mix( tone, wall, share ); shine = mix( shine, warm * ( mix( 0.42, 0.95, smoothstep( 1.75, 2.65, vP.y ) ) * 0.5 + wall * 0.25 ), share ); gloss = mix( gloss, 0.8, share ); rough = mix( rough, 0.2, share ); metal *= 1.0 - share;
}
#endif
if ( vKind != EDGE && abs( vDoor ) < 1.0 ) shine += edge * afar * ( 1.0 - smoothstep( 0.008, 0.008 + soft, abs( abs( vDoor ) - 0.366 ) ) ) * 0.04 / ( 0.016 + soft );
// in the car it is its own lamps that give the light
if ( within && vKind != GLASS ) { vec2 l = vec2( abs( vP.x ) - 0.62, 3.16 - vP.y ); float d = length( l ), fall = 1.0 / ( 0.55 + d * d * 0.5 ), to = max( 0.0, dot( normalize( vec2( - l.x * sign( vP.x ), l.y ) ), face.xy ) ); shine += tone * warm * ( 0.42 + 1.15 * to * fall ) * ( 0.25 + 0.75 * vFree ); }
diffuseColor.rgb = tone * ( 0.45 + 0.55 * vFree );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
vec3 up = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), ray = reflect( - eye, up ); float rim = pow( clamp( 1.0 - abs( dot( eye, up ) ), 0.0, 1.0 ), 4.0 );
if ( gloss > 0.0 ) shine += around( ray, rough ) * gloss * ( 0.07 + 0.85 * rim ) * ( within ? 0.25 : 1.0 ) * ( 0.4 + 0.6 * vFree );
totalEmissiveRadiance += shine;`);
    if (clear) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4( totalEmissiveRadiance, 0.14 + 0.5 * rim );');
  };
  return m;
}

/** The trains that are close enough to be seen: with doors, seats and lamps, or, further away, in few pieces. */
export class UnderTrains {
  readonly group = new Group();
  private readonly rows = new Map<string, { copies: Copies; n: number }>(); private asked = false; private gone = false; private near = NEAR.HIGH;
  constructor(private readonly d: Disposer, private readonly time: { value: number }, private readonly room: { value: Color }) { d.add({ dispose: () => { this.gone = true; } }); this.group.matrixAutoUpdate = false; }
  quality(q: QualityId) { this.near = NEAR[q]; }
  get here(): boolean { return this.rows.size > 0; }
  /** Called when somebody comes near: nobody needs it in the city. */
  load() {
    if (this.asked) return; this.asked = true;
    pieces('assets/under/train.glb').then((of) => {
      if (this.gone) return; const { d } = this, plan = d.add(plans()), solid = look(d, false, this.time, this.room, plan), clear = look(d, true, this.time, this.room, plan);
      const put = (name: string, own: MeshStandardMaterial, room: number) => { const copies = new Copies(d, of(name).clone(), own, ROW, room); copies.mesh.receiveShadow = own === solid; if (own === clear) copies.mesh.renderOrder = 3; this.rows.set(name, { copies, n: 0 }); this.group.add(copies.mesh); };
      for (const k of ['mid', 'end']) { put(`near_${k}body`, solid, MOST); put(`near_${k}glass`, clear, MOST); put(`far_${k}body`, solid, MOST); }
      put('near_leaf', solid, MOST * LEAVES); put('near_pane', clear, MOST * LEAVES); put('far_leaf', solid, MOST * LEAVES);
    }).catch((e: unknown) => { this.asked = false; console.warn('Die Züge ließen sich nicht laden.', e); });
  }
  private readonly row = new Float32Array(EACH);
  private add(name: string) { const r = this.rows.get(name)!; r.copies.data.set(this.row, r.n++ * EACH); }

  /** One picture of all of them, for somebody who looks from there. */
  show(trains: readonly Train[], eye: Vector3) {
    for (const b of beams) b.power = 0; if (!this.rows.size) return; for (const r of this.rows.values()) r.n = 0; const { row } = this;
    const all = trains.flatMap((t) => t.cars.map((c, i) => ({ t, c, i, far: Math.hypot(c.x - eye.x, c.z - eye.z) }))).sort((a, b) => a.far - b.far).slice(0, MOST); let few = 0, lit = 0;
    for (const { t, c, i, far } of all) {
      const line = LINES.findIndex((l) => l.id === t.line), { stops, colour } = LINES[line], last = i === CAR.cars - 1, end = !i || last, turned = last ? -1 : 1, ahead = !i === !t.back, next = t.next ?? t.to, close = far < this.near[0] + CAR.long && few < this.near[1]; if (close) few++;
      TINT.set(colour).lerp(WHITE, 0.08); const name = (id: string) => STATIONS.findIndex((s) => s.id === id);
      row.set([c.x, c.y, c.z, c.yaw + (last ? Math.PI : 0), TINT.r, TINT.g, TINT.b, end ? (ahead ? 1 : -1) : 0, name(t.to), name(next), line, ((t.k * 7 + i * 3) % 17) / 17, 0, 0, t.open * t.side * turned, (stops.indexOf(next) + 0.5) / stops.length]);
      const kind = end ? 'end' : 'mid'; if (close) { this.add(`near_${kind}body`); this.add(`near_${kind}glass`); } else this.add(`far_${kind}body`);
      row[3] = c.yaw; for (const d of CAR.doors) for (const s of [1, -1]) for (const e of [1, -1]) { const open = s === t.side ? t.open : 0; row[12] = d + e * (CAR.gap / 2 + open * (CAR.gap - 0.03)); row[13] = s < 0 ? 1 : 0; row[14] = open * s; if (close) { this.add('near_leaf'); this.add('near_pane'); } else this.add('far_leaf'); }
      if (end && ahead && lit < beams.length) { const b = beams[lit++], [x, z] = fromCar(c, 0, i ? -8.4 : 8.4); b.at.set(x, c.y + 1.3, z); b.to.set(x - c.x, -0.35, z - c.z).normalize(); b.power = 0.3 + 0.7 * Math.min(1, t.v / 12); }
    }
    for (const { copies, n } of this.rows.values()) copies.show(n);
  }
}
const TINT = new Color(), WHITE = new Color('#fff');
