import { AdditiveBlending, BufferAttribute, BufferGeometry, type CanvasTexture, DoubleSide, MathUtils, Mesh, MeshStandardMaterial, ShaderMaterial, Vector4 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { COLUMN } from '../../city/places';
import { BEAMS, HIGH, STUFF, WALL } from './LandmarksColumn';
import { later } from './bake';
import { columnArt, CROWN, FRIEZE, GLASS } from './LandmarksColumnArt';
import { LOOK } from './LandmarksShape';
import { type Frame, type Shared, uStill } from './shared';

/** Seconds of one round of the show. Whatever moves in it comes back to its start in this time, so nothing jumps where it begins anew. */
export const ROUND = 90;
/** From when to when each part is on, with four seconds to come and to go: rings of light that climb the drums, the barrels one after the other, the hall in its colours, Victoria with wings of light. */
const PARTS = [[2, 28], [24, 52], [46, 76], [68, 94]] as const, FADE = 4;
/** Whoever has asked for calm pictures sees this moment and no other: the hall in colour, and Victoria shines. */
const REST = 72;

/** How strong each of the four parts is at a moment of the round. */
export function acts(t: number, out: Vector4): Vector4 {
  const [a, b, c, d] = PARTS.map(([from, to]) => { const s = (((t - from) % ROUND) + ROUND) % ROUND; return MathUtils.smoothstep(s, 0, FADE) * (1 - MathUtils.smoothstep(s, to - from - FADE, to - from)); });
  return out.set(a, b, c, d);
}

const f = (v: number) => v.toFixed(3), kind = (k: keyof typeof STUFF) => `vKind == ${LOOK[STUFF[k]]}`;
/** What the model, its picture from afar and everything that flies around it know about the show. */
export const SHOW_GLSL = /* glsl */`
uniform float uShow; uniform vec4 uAct; const float TAU = 6.2831853;
/** cyan, magenta, gold and back */
vec3 tint( float v ) { v = fract( v ) * 3.0; vec3 a = vec3( 0.03, 0.55, 1.0 ), b = vec3( 1.0, 0.05, 0.46 ), c = vec3( 1.0, 0.52, 0.1 ); return v < 1.0 ? mix( a, b, v ) : v < 2.0 ? mix( b, c, v - 1.0 ) : mix( c, a, v - 2.0 ); }
/** rings that climb the shaft, one every four and a half seconds, each with a tail below it */
vec3 climb( float y ) { float q = ( y - 20.0 ) / 16.65 - uShow / 4.5, p = fract( q ); return tint( floor( q ) / 3.0 ) * uAct.x * exp( ( p - 1.0 ) * 7.0 ) * ( 1.0 - smoothstep( 0.94, 1.0, p ) ) * smoothstep( 19.0, 23.0, y ); }
/** how bright barrel i of drum k is: one lights up after the other, then a wave goes round */
float barrel( float i, float k ) { float s = uShow - 25.0 - i * 0.32 - k * 1.7; return uAct.y * smoothstep( 0.0, 0.9, s ) * ( 0.75 + 1.7 * exp( - max( 0.0, s ) * 0.8 ) + 0.4 * sin( TAU * ( i / 20.0 - uShow / 6.0 ) ) ); }`;

/** Polished granite, sandstone, bronze, leaf gold and glass. Everything is lit by lamps that stand at the foot of each part and shine up along it; the pictures and the light of the show are in the coordinates of the model. */
const STONES = (rig: string) => /* glsl */`
flat varying int vKind; varying vec3 vLit, vAt, vOut; varying vec2 vM;
uniform mat3 normalMatrix; uniform sampler2D tFrieze, tCrown, tGlass, tStone, tWorn;
${rig}
const vec3 WARM = vec3( 1.0, 0.58, 0.25 );
float dice( vec2 p ) { return fract( sin( dot( p, vec2( 12.99, 78.23 ) ) ) * 437.5 ); }
/** what polished things see around them: the sky, the lamps and windows of the city at its edge, the wet square below. The softer, the less of it is sharp. */
vec3 town( vec3 r, float soft ) {
  float a = atan( r.z, r.x ), lamps = pow( max( 0.0, sin( a * 19.0 + 2.0 * sin( a * 7.0 ) ) ), 5.0 ), edge = exp( - r.y * r.y * mix( 90.0, 9.0, soft ) );
  vec3 sky = mix( vec3( 0.15, 0.055, 0.2 ), vec3( 0.012, 0.02, 0.07 ), smoothstep( 0.0, 0.7, r.y ) ) + vec3( 0.0, 0.1, 0.13 ) * smoothstep( 0.0, 1.0, - r.z ) * max( 0.0, 1.0 - abs( r.y ) * 1.6 ), wet = vec3( 0.07, 0.035, 0.085 ) + vec3( 0.4, 0.2, 0.08 ) * exp( - ( r.y + 0.45 ) * ( r.y + 0.45 ) * 14.0 );
  return mix( wet, sky, smoothstep( -0.05 - 0.4 * soft, 0.05 + 0.4 * soft, r.y ) ) + mix( vec3( 1.0, 0.55, 0.2 ), vec3( 0.2, 0.5, 1.0 ), 0.5 + 0.5 * sin( a * 5.0 ) ) * mix( lamps * 1.5, 0.35, soft ) * edge; }
/** leaf gold: a dark room with bright lamps in it. Six of them stand below, and where many folds share a pixel their glints get wider instead of flickering. */
vec3 gild( vec3 n, vec3 eye, float power, float folds ) {
  vec3 r = reflect( - eye, n ); float q = 1.0 / ( 1.0 + folds * 30.0 ), a = ( fract( atan( r.z, r.x ) / TAU * 6.0 ) - 0.5 ) * 1.05 * sqrt( max( 0.0, 1.0 - r.y * r.y ) ), b = r.y + 0.6, d = a * a + b * b;
  vec3 c = town( r, 1.0 - q ) * 1.7 + vec3( 1.0, 0.8, 0.5 ) * power * ( 0.42 * exp( - d * 4.0 ) + 3.4 * q * exp( - d * 80.0 * q ) + 0.16 * max( 0.0, 0.7 - n.y ) );
  return c * mix( vec3( 1.0, 0.53, 0.13 ), vec3( 1.0, 0.88, 0.62 ), pow( max( 0.0, 1.0 - dot( n, eye ) ), 4.0 ) ); }
#ifdef FINE
/** goes into a relief along the ray until it meets it; v is the way to the eye in the plane of the picture */
vec2 dig( sampler2D t, vec2 at, vec3 v, vec2 size, float deep ) {
  vec2 dx = dFdx( at ), dy = dFdy( at ), go = - v.xy / max( 0.3, v.z ) * deep / size; float was = 0.0, from = 0.0, now = 0.0;
  if ( length( dx ) > 0.02 ) return at;
  for ( int i = 0; i < 12; i ++ ) { now = float( i ) / 12.0; float h = 1.0 - textureGrad( t, at + go * now, dx, dy ).b; if ( h <= now ) { float a = was - from, b = now - h; now = mix( from, now, a / max( 1e-4, a + b ) ); break; } from = now; was = h; }
  return at + go * now; }
#endif`;

/** The material of the model. */
export function columnLook(d: Disposer, s: Shared, worn: CanvasTexture, show: ColumnShow): MeshStandardMaterial {
  const mat = d.add(new MeshStandardMaterial()), art = columnArt(d, s.q.id !== 'LOW', s.q.anisotropy, later);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, art, show.uniforms, { tWorn: { value: worn } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLook; flat varying int vKind; varying vec3 vLit, vAt, vOut; varying vec2 vM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vAt = position; vOut = normal; vM = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${STONES(SHOW_GLSL)}`).replace('#include <map_fragment>', /* glsl */`
      vec3 plain = normalize( vOut ), n = plain, eye = normalize( vViewPosition ) * normalMatrix, away = vAt.y < 10.0 && abs( plain.y ) < 0.7 ? normalize( vec3( plain.x, 0.0, plain.z ) ) : normalize( vec3( vAt.x, 1e-4, vAt.z ) );
      float y = vAt.y, turn = fract( atan( vAt.z, vAt.x ) / TAU + 1.0 ), wide = max( length( dFdx( vM ) ), length( dFdy( vM ) ) ), rough = 0.8, open = 1.0, lift = 0.0, glassy = 0.0, drum = clamp( floor( ( y - ${f(HIGH.drum)} ) / ${f(HIGH.each)} ), 0.0, 3.0 );
      vec2 lies = abs( plain.y ) > 0.6 ? vAt.xz : vM; float wear = texture2D( tWorn, abs( plain.y ) > 0.6 ? lies * 0.2 : vM * vec2( 0.31, 0.024 ) ).r, grain = texture2D( tWorn, lies * 0.6 ).r; bool gold = false;
      if ( ${kind('granite')} ) {
        // two sizes of crystals one over the other, or one would see where the picture repeats
        diffuseColor.rgb = ( texture2D( tStone, lies * 1.25 ).rgb * 0.6 + texture2D( tStone, lies.yx * 0.43 ).rgb * 0.4 ) * ( 0.7 + 0.6 * grain ); rough = 0.62; glassy = 1.0;
        #ifdef FINE
          if ( y < 10.2 ) { // slabs as large as they could be cut, with joints as thin as a finger
            vec2 p = plain.y > 0.5 ? vM / 1.65 : vec2( vM.x / 2.6, ( y - 2.64 ) / 1.315 ), size = plain.y > 0.5 ? vec2( 1.65 ) : vec2( 2.6, 1.315 ); bool wall = plain.y > 0.5 || ( y > 2.65 && y < 7.89 ); if ( ! wall ) p.y = 0.5; p.x += 0.5 * mod( floor( p.y ), 2.0 );
            vec2 off = ( 0.5 - abs( fract( p ) - 0.5 ) ) * size; float cut = ( 1.0 - smoothstep( 0.003, 0.006 + wide, min( off.x, off.y ) ) ) * ( 1.0 - smoothstep( 0.02, 0.09, wide ) );
            diffuseColor.rgb *= ( 0.86 + 0.26 * dice( floor( p ) + ( wall ? 0.0 : floor( y * 2.0 ) ) ) ) * ( 1.0 - 0.5 * cut ); lift = - 0.003 * cut; glassy = 1.0 - 0.7 * cut; }
        #endif
      }
      else if ( ${kind('sand')} || ${kind('flute')} || ${kind('eagles')} ) {
        // where the rain runs down it has washed the stone or left it black, and below every roll it stays dark
        float black = 1.0 - smoothstep( 0.2, 0.5, wear ), below = y > ${f(HIGH.drum)} && y < ${f(HIGH.crown)} ? exp( - ( ${f(HIGH.each)} - ( y - ${f(HIGH.drum)} - drum * ${f(HIGH.each)} ) ) * 0.8 ) : 0.0;
        diffuseColor.rgb = mix( vec3( 0.42, 0.37, 0.3 ), vec3( 0.17, 0.15, 0.135 ), clamp( black * 0.5 + below * 0.55, 0.0, 0.9 ) ) * ( 0.75 + 0.5 * grain );
        #ifdef FINE
          if ( ! ( ${kind('eagles')} ) && abs( plain.y ) < 0.6 ) {
            float row = y / 0.85, off = ( 0.5 - abs( fract( row ) - 0.5 ) ) * 0.85, cut = ( 1.0 - smoothstep( 0.004, 0.008 + wide * 1.2, off ) ) * ( 1.0 - smoothstep( 0.02, 0.1, wide ) );
            diffuseColor.rgb *= ( 1.0 - 0.45 * cut ) * ( 0.9 + 0.18 * dice( vec2( floor( row ), ${kind('flute')} ? floor( turn * 20.0 + 0.5 ) : 1.0 ) ) ); lift = grain * 0.006 - cut * 0.008; }
          if ( ${kind('flute')} ) { // the hollow is worked out for every pixel, with its round ends
            float lo = ${f(HIGH.drum + 0.2)} + drum * ${f(HIGH.each)}, u = ( fract( turn * 20.0 ) - 0.5 ) / 0.41, v = y < lo + 0.42 ? ( y - lo - 0.42 ) / 0.42 : max( 0.0, ( y - lo - ${f(HIGH.each - 0.94 - 0.42)} ) / 0.42 ), q = 1.0 - u * u - v * v;
            n = away; if ( q > 0.0 ) { q = max( 0.4, sqrt( q ) ); n = normalize( away - vec3( - away.z, 0.0, away.x ) * ( 0.62 * u / q ) - vec3( 0.0, 0.57 * v / q, 0.0 ) ); open = 1.1 - 0.62 * q; } else open = 1.2; }
        #endif
      }
      else if ( ${kind('patina')} ) { diffuseColor.rgb = mix( vec3( 0.05, 0.17, 0.13 ), vec3( 0.17, 0.4, 0.31 ), smoothstep( 0.3, 0.62, grain ) ) * ( 0.6 + 0.8 * wear ); rough = 0.55; lift = grain * 0.008; }
      else if ( ${kind('iron')} ) { diffuseColor.rgb = vec3( 0.022, 0.018, 0.016 ); rough = 0.35;
        if ( y < 3.6 && abs( plain.y ) < 0.5 ) { // two leaves of a door, each with four panels and a knob in the middle of them
          vec2 p = vec2( vM.x / 0.95, ( y - 1.2 ) / 0.555 ), q = abs( fract( p ) - 0.5 ); float m = max( q.x, q.y ); lift = 0.03 * smoothstep( 0.3, 0.36, m ) - 0.03 * smoothstep( 0.44, 0.49, q.x ) + 0.04 * ( 1.0 - smoothstep( 0.06, 0.1, length( q * vec2( 1.7, 1.0 ) ) ) ); diffuseColor.rgb = mix( vec3( 0.13, 0.07, 0.03 ), vec3( 0.05, 0.16, 0.12 ), smoothstep( 0.35, 0.6, grain ) ); } }
      else if ( ${kind('ceiling')} ) { // coffers with a gilded frame and a flower in the middle
        vec2 p = vec2( turn * 32.0, ( length( vAt.xz ) - ${f(WALL.r)} ) / 1.0 ), q = abs( fract( p ) - 0.5 ); float m = max( q.x, q.y ), rose = length( q ), petal = 1.0 - smoothstep( 0.1, 0.2, rose * ( 1.0 + 0.3 * sin( atan( fract( p.y ) - 0.5, fract( p.x ) - 0.4999 ) * 8.0 ) ) );
        float frame = smoothstep( 0.36, 0.39, m ); diffuseColor.rgb = mix( mix( vec3( 0.2, 0.03, 0.03 ), vec3( 0.02, 0.05, 0.16 ), mod( floor( p.x ) + floor( p.y ), 2.0 ) ), vec3( 0.34, 0.19, 0.05 ), max( frame, petal ) ) * 0.6; open = 0.5 + 0.5 * frame; lift = 0.04 * frame + 0.03 * petal; }
      else if ( ${kind('gold')} ) { gold = true; rough = 0.3; diffuseColor.rgb = vec3( 0.2, 0.1, 0.02 ); if ( vLit.y > 0.5 ) { lift = 0.02 * abs( sin( vM.x * 5.0 + vM.y * 3.0 ) ) * abs( sin( vM.y * 6.3 - vM.x * 2.0 ) ); } else lift = 0.003 * grain; }
      else diffuseColor.rgb = vec3( 0.02 );
      #ifdef FINE
        bool bronze = ${kind('bronze')}; if ( bronze || ${kind('eagles')} ) {
          // a picture in relief: seen at a slant the front hides what is behind it
          vec3 side = bronze ? vec3( n.z, 0.0, - n.x ) : vec3( away.z, 0.0, - away.x ), high = cross( n, side ), v = vec3( dot( eye, side ), dot( eye, high ), dot( eye, n ) ); vec4 t;
          if ( bronze ) t = texture2D( tFrieze, dig( tFrieze, vM / vec2( ${f(FRIEZE.long)}, ${f(FRIEZE.high)} ), v, vec2( ${f(FRIEZE.long)}, ${f(FRIEZE.high)} ), 0.24 ) );
          else t = texture2D( tCrown, dig( tCrown, vec2( - atan( vAt.z, vAt.x ) / TAU * ${f(CROWN.times)}, ( y - ${f(HIGH.crown)} ) / ${f(CROWN.high)} ), v, vec2( ${f(CROWN.long)}, ${f(CROWN.high)} ), 0.26 ) );
          vec2 g = t.xy * 2.0 - 1.0; n = normalize( side * g.x + high * g.y + n * sqrt( max( 0.05, 1.0 - dot( g, g ) ) ) ); open = 0.25 + 1.0 * t.a; if ( bronze ) { float green = smoothstep( 0.2, 0.75, 1.0 - t.a * 0.9 + ( wear - 0.45 ) * 1.4 ); diffuseColor.rgb = mix( vec3( 0.2, 0.12, 0.055 ), vec3( 0.075, 0.23, 0.165 ), green ) * ( 0.7 + 0.6 * grain ) * ( 0.3 + 0.8 * smoothstep( 0.02, 0.45, t.b ) ); rough = 0.4; glassy = 0.5 - 0.4 * green; } else diffuseColor.rgb *= 0.6 + 0.6 * t.a; }
      #else
        if ( ${kind('bronze')} ) { vec4 t = texture2D( tFrieze, vM / vec2( ${f(FRIEZE.long)}, ${f(FRIEZE.high)} ) ); vec2 g = t.xy * 2.0 - 1.0; n = normalize( vec3( n.z, 0.0, - n.x ) * g.x + vec3( 0.0, g.y, 0.0 ) + n * 0.7 ); open = ( 0.3 + t.a ) * ( 0.35 + 0.65 * t.b ); diffuseColor.rgb = vec3( 0.14, 0.16, 0.09 ); }
        else if ( ${kind('eagles')} ) { vec4 t = texture2D( tCrown, vec2( - atan( vAt.z, vAt.x ) / TAU * ${f(CROWN.times)}, ( y - ${f(HIGH.crown)} ) / ${f(CROWN.high)} ) ); open = 0.3 + t.a; }
      #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', /* glsl */`normal = normalize( normalMatrix * n );
      #ifdef FINE
        { vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), a = cross( sy, normal ), b = cross( normal, sx ); float k = dot( sx, a ); normal = normalize( abs( k ) * normal - sign( k ) * ( dFdx( lift ) * a + dFdy( lift ) * b ) ); n = normalize( normal * normalMatrix ); }
      #endif`)
      .replace('#include <emissivemap_fragment>', /* glsl */`{
        float up = max( 0.0, y - vLit.x ), graze = max( 0.0, dot( n, normalize( vec3( away.x * 0.62, -0.78, away.z * 0.62 ) ) ) ), face = max( 0.0, dot( n, away ) ), rim = pow( max( 0.0, 1.0 - dot( n, eye ) ), 5.0 ), cone = 1.0, far = length( vAt.xz ), ring = y > 19.0 ? 1.0 : 0.0; vec3 bend = fwidth( n ); float folds = dot( bend, bend );
        if ( y < 10.0 ) { float off = ( fract( ( abs( plain.x ) > abs( plain.z ) ? vAt.z : vAt.x ) / 2.6 + 0.5 ) - 0.5 ) * 2.6; cone = 0.3 + 1.1 * exp( - off * off / ( 0.12 + up * 0.32 ) ); }
        else if ( y > ${f(HIGH.drum)} ) { float off = fract( turn * 20.0 ) - 0.5; cone = 0.55 + 0.75 * exp( - off * off / ( 0.012 + up * 0.03 ) ); }
        vec3 warm = ( ${kind('granite')} ) ? vec3( 1.0, 0.72, 0.46 ) : WARM, light = warm * vLit.z * cone * ( exp( - up / vLit.y ) * ( graze * 1.35 + face * 0.2 ) + 0.03 ) * ( 1.0 - 0.6 * ring * uAct.x );
        // the hall is lit from its inside: its columns stand dark before the glow
        vec3 inner = mix( WARM * 0.8, tint( uShow / 30.0 ) * 1.5, 0.3 + 0.7 * uAct.z ) * ( 1.0 + 0.8 * uAct.z );
        if ( y > ${f(HIGH.floor - 0.05)} && y < ${f(HIGH.ceiling + 0.02)} && far < 7.75 ) light = light * ( 0.75 - 0.4 * uAct.z ) + inner * ( far > 6.0 ? max( 0.0, - dot( n, away ) ) * 1.1 + 0.1 : 0.6 * face + 0.35 * max( 0.0, n.y ) ) + inner * ( ${kind('ceiling')} ? 1.1 : 0.0 );
        light += climb( y ) * ( 0.25 + 1.3 * face );
        // red stone would swallow blue light: what the polish throws back has the colour of the lamp
        if ( y > 10.0 && y < 20.1 && ! gold ) totalEmissiveRadiance += tint( uShow / 30.0 ) * uAct.z * dot( diffuseColor.rgb, vec3( 0.7 ) ) * open * ( 0.2 + face ) * exp( ( 10.0 - y ) * 0.09 );
        if ( ( ${kind('flute')} ) && drum < 3.0 ) { float high = y - ${f(HIGH.drum)} - drum * ${f(HIGH.each)}; light += vec3( 1.0, 0.5, 0.12 ) * barrel( floor( turn * 20.0 ), drum ) * exp( - max( 0.0, high - 2.0 ) * 0.8 ) * 0.7; }
        if ( ! gold && ! ( ${kind('line')} ) && ! ( ${kind('glass')} ) ) totalEmissiveRadiance += diffuseColor.rgb * light * open;
        if ( glassy > 0.0 ) totalEmissiveRadiance += ( town( reflect( - eye, n ), ( ${kind('bronze')} ) ? 0.8 : 0.12 ) * ( ( ${kind('bronze')} ) ? vec3( 0.5, 0.32, 0.16 ) : vec3( 0.075 ) + 0.4 * rim ) + ( ( ${kind('bronze')} ) ? WARM * vec3( 1.0, 0.8, 0.5 ) * 1.2 * exp( - up / vLit.y ) * cone * pow( max( 0.0, dot( reflect( - eye, n ), normalize( vec3( away.x, -0.9, away.z ) ) ) ), 9.0 ) : vec3( 0.0 ) ) ) * glassy * open;
        if ( gold ) {
          float power = vLit.x > 1.5 ? 0.8 * exp( - max( 0.0, y - 60.0 ) * 0.045 ) + 0.35 * uAct.w : vLit.x > 0.5 ? ( vLit.y > 0.5 && drum > 2.5 ? 0.5 + 0.5 * uAct.y : 0.4 + 0.6 * barrel( floor( turn * 20.0 ), drum ) ) : 0.5 * vLit.z;
          totalEmissiveRadiance += gild( n, eye, power, folds ) * ( vLit.y > 0.5 ? 0.45 + 0.55 * smoothstep( 0.0, 0.012, lift ) : 1.0 ) + vec3( 1.0, 0.5, 0.1 ) * ( 0.05 * power + ( vLit.x > 0.5 && vLit.x < 1.5 ? 0.1 * max( 0.0, power - 0.5 ) : 0.0 ) ) + climb( y ) * vec3( 0.5, 0.4, 0.3 ) * face; }
        else if ( ${kind('line')} ) totalEmissiveRadiance += ( y < 2.5 || ( y > 10.0 && y < 11.0 ) ? vec3( 1.0, 0.72, 0.42 ) : mix( vec3( 1.0, 0.56, 0.2 ), tint( uShow / 45.0 + y * 0.012 ), 0.75 ) ) * vLit.z + climb( y ) * 2.0;
        else if ( ${kind('glass')} ) { // small cubes, no two of them quite even: each catches the light at another moment
          vec2 size = vec2( 0.028 ), p = vM / size, c = floor( p ), at = ( c + 0.5 ) * size / vec2( ${f(GLASS.long)}, 1.0 ); at.y = ( at.y - ${f(WALL.foot)} ) / ${f(GLASS.high)}; vec2 whole = vM / vec2( ${f(GLASS.long)}, ${f(GLASS.high)} );
          float near = 1.0 - smoothstep( 0.25, 0.9, wide / 0.028 ), own = dice( c ), two = dice( c + 7.0 ); vec4 t = textureGrad( tGlass, at, dFdx( whole ), dFdy( whole ) ); t.rgb *= t.rgb;
          vec3 k = normalize( n + ( vec3( - away.z, 0.0, away.x ) * ( own - 0.5 ) + vec3( 0.0, two - 0.5, 0.0 ) ) * 0.34 * near ), r = reflect( - eye, k ); float sweep = pow( max( 0.0, 0.5 + 0.5 * cos( TAU * ( turn - uShow / 15.0 ) ) ), 10.0 ), lamp = pow( max( 0.0, dot( r, normalize( vec3( away.x, 0.75, away.z ) ) ) ), 14.0 );
          vec3 metal = vec3( 1.0, 0.47, 0.09 ) * ( 0.22 + 0.24 * own + 1.8 * lamp + 0.6 * town( r, 0.4 ).r ), enamel = t.rgb * ( 0.62 + 0.4 * own + 0.6 * lamp );
          vec2 g = abs( fract( p ) - 0.5 ); float cut = smoothstep( 0.4, 0.5, max( g.x, g.y ) ) * near; totalEmissiveRadiance += mix( metal, enamel, smoothstep( 0.3, 0.7, t.a ) ) * ( 1.0 - 0.7 * cut ) * ( mix( vec3( 1.0, 0.86, 0.66 ), inner, 0.3 * uAct.z ) * ( 0.75 + 0.2 * uAct.z ) + vec3( 1.0, 0.8, 0.5 ) * sweep * 1.3 * uAct.z ); }
        else totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.12, 0.16, 0.6 ) * rim * 3.0;
      }`);
  };
  mat.customProgramCacheKey = () => 'landmarks-column';
  return mat;
}

/** From afar, in the coordinates of the world: the same stones and the same show, with less of everything. `n` looks away from the surface, `ray` goes from the eye to it. */
export const FAR_GLSL = /* glsl */`${SHOW_GLSL}
vec3 pillar( vec3 n, vec3 ray, int what ) {
  vec3 p = vAt - vec3( ${f(COLUMN.x)}, 0.0, ${f(COLUMN.z)} ), warm = vec3( 1.0, 0.58, 0.25 ), away = normalize( vec3( p.x, 1e-4, p.z ) ); float y = p.y, turn = fract( atan( p.z, p.x ) / TAU + 1.0 ), rim = pow( max( 0.0, 1.0 + dot( n, ray ) ), 3.0 ), side = 0.55 + 0.45 * dot( n, vec3( 0.55, -0.6, 0.58 ) );
  vec3 inner = mix( warm * 0.8, tint( uShow / 30.0 ) * 1.5, 0.3 + 0.7 * uAct.z ) * ( 1.0 + 0.8 * uAct.z );
  if ( what == 7 ) return vec3( 1.0, 0.5, 0.11 ) * ( 0.12 + 0.8 * side * side + 0.6 * rim ) * ( 0.7 + 0.5 * uAct.w );
  if ( what == 5 ) return inner * vec3( 0.42, 0.3, 0.22 ) * 0.75;
  if ( what == 6 ) return mix( vec3( 1.0, 0.56, 0.2 ), tint( uShow / 45.0 + y * 0.012 ), 0.75 ) + climb( y ) * 2.0;
  if ( y < 20.0 ) return vec3( 0.2, 0.075, 0.05 ) * ( warm * side * ( y < 10.0 ? 1.5 * exp( - max( 0.0, y - 1.5 ) / 7.0 ) : 0.7 ) + ( y > 11.3 && y < 18.0 ? inner * 0.5 * max( 0.0, - dot( n, away ) ) : vec3( 0.0 ) ) ) + vec3( 0.05, 0.04, 0.1 ) * ( 0.3 + rim );
  float k = floor( ( y - ${f(HIGH.drum)} ) / ${f(HIGH.each)} ), h = y - ${f(HIGH.drum)} - k * ${f(HIGH.each)}, u = fract( turn * 20.0 ) - 0.5; bool shaft = k > -0.5 && k < 3.5; if ( ! shaft ) h = mod( y - 20.0, 4.0 );
  vec3 c = vec3( 0.27, 0.24, 0.2 ) * ( vec3( 1.0, 0.72, 0.5 ) * ( 0.25 + ( shaft ? 1.6 : 1.0 ) * exp( - h / 5.0 ) ) * side * ( 1.0 - 0.6 * uAct.x ) + climb( y ) * 1.4 ) * ( shaft && h < 6.1 ? 0.72 + 1.2 * u * u : 1.0 );
  if ( shaft && h > 0.3 && h < 2.6 ) c += vec3( 1.0, 0.52, 0.12 ) * ( 1.0 - smoothstep( 0.12, 0.3, abs( u ) ) ) * ( 0.35 + 0.8 * ( k < 2.5 ? barrel( floor( turn * 20.0 ), k ) : uAct.y ) );
  return c + vec3( 0.04, 0.045, 0.09 ) * ( rim + 0.6 * side ); }`;

// ------------------------------------------------------------------ what flies around it
/** A beam, the halo behind Victoria, one of her wings of light, a spark: all of them pieces of one mesh. */
const BEAM = 0, HALO = 1, WING = 2, SPARK = 3, LONG = 190, HEART = HIGH.feet + 2.25 * HIGH.scale;
const FLYING = /* glsl */`
attribute vec4 aSeed; uniform float uCalm; flat varying int vWhat; varying vec2 vP; varying vec3 vC; varying float vFade; ${SHOW_GLSL}
void main() {
  int what = int( position.z + 0.5 ); vec2 c = position.xy; vec3 p = vec3( 0.0 ), eye = ( vec4( cameraPosition - modelMatrix[ 3 ].xyz, 0.0 ) * modelMatrix ).xyz; vWhat = what; vP = c; vC = vec3( 1.0 ); vFade = ( 1.0 - uCalm ) * ( 1.0 - smoothstep( 1700.0, 2240.0, length( eye ) ) ); vec4 e; // further away the picture ends
  if ( what == ${BEAM} ) { // the lamps turn once in a round and lean out and in; a beam that comes towards the eye is brighter
    float w = aSeed.z + TAU * uShow / ${f(ROUND)} * ( aSeed.w > 0.5 ? 1.0 : -1.0 ), lean = 0.26 + 0.12 * sin( TAU * uShow / 30.0 + aSeed.z * 2.0 ); vec3 dir = normalize( vec3( cos( w ) * lean, 1.0, sin( w ) * lean ) ), at = vec3( aSeed.x, 10.62, aSeed.y );
    float l = c.y * c.y * ${f(LONG)}; p = at + dir * l; vec3 to = eye - p; float d = length( to ), wide = 0.26 + l * 0.013; to /= max( d, 1e-3 );
    p += normalize( cross( dir, to ) + vec3( 1e-5, 0.0, 0.0 ) ) * c.x * max( wide, d * 0.0025 ) * 1.6;
    vC = mix( tint( aSeed.z / TAU + uShow / 45.0 ), vec3( 1.0, 0.72, 0.4 ), 0.35 ) * ( 0.15 + 0.07 * uAct.x + 0.07 * uAct.y + 0.3 * uAct.w ) * ( 0.8 + 2.4 * pow( max( 0.0, dot( dir, to ) ), 4.0 ) ); vFade *= smoothstep( 1.5, 12.0, d );
    e = modelViewMatrix * vec4( p, 1.0 ); }
  else if ( what == ${HALO} ) { e = modelViewMatrix * vec4( 0.0, ${f(HEART)}, 0.0, 1.0 ); float d = length( e.xyz ); e.xyz *= 1.0 + 2.4 / d; e.xy += c * 11.0; vFade *= smoothstep( 6.0, 45.0, d ); }
  else if ( what == ${WING} ) { // behind her, open to both sides for whoever looks at her
    p = vec3( 0.0, ${f(HEART - 5)} + c.y * 13.0, 0.0 ); vec2 to = normalize( eye.xz + 1e-3 ); p.xz += vec2( - to.y, to.x ) * aSeed.x * ( 0.2 + c.x * 11.0 ) - to * 1.6; vP = vec2( c.x * 11.0, c.y * 13.0 - 5.0 ); e = modelViewMatrix * vec4( p, 1.0 );
    vFade *= uAct.w * ( 1.0 - smoothstep( 0.8, 0.95, abs( normalize( eye - vec3( 0.0, ${f(HEART)}, 0.0 ) ).y ) ) ); }
  else { // sparks go up around the shaft and are gone above the wreath
    float many = 5.0 + floor( aSeed.w * 5.0 ), t = fract( aSeed.y + uShow * many / ${f(ROUND)} ), w = aSeed.x * TAU + t * 2.6 * ( aSeed.w > 0.5 ? 1.0 : -1.0 ), r = mix( 6.8, 2.4, smoothstep( 0.0, 0.9, t ) ) + 1.6 * aSeed.z + 0.35 * sin( t * 30.0 + aSeed.x * 40.0 );
    p = vec3( cos( w ) * r, 20.4 + t * 52.0, sin( w ) * r ); e = modelViewMatrix * vec4( p, 1.0 ); float size = max( 0.055 + 0.05 * aSeed.z, - e.z * 0.0013 ); e.xy += c * size;
    vC = mix( vec3( 1.0, 0.46, 0.08 ), vec3( 1.0, 0.82, 0.5 ), aSeed.z ) * 2.6; vFade *= smoothstep( 0.0, 0.08, t ) * ( 1.0 - smoothstep( 0.72, 1.0, t ) ) * ( 0.25 + 0.4 * uAct.y + 0.75 * uAct.w ) * exp( e.z * 0.006 ); }
  gl_Position = vFade < 0.003 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * e;
}`;
const SEEN = /* glsl */`
flat varying int vWhat; varying vec2 vP; varying vec3 vC; varying float vFade; ${SHOW_GLSL}
vec3 plumes( float many, float size, float off ) { // each comes to a point and has a bright quill, and bends down on its way out
  float r = length( vP ), a = atan( vP.y, vP.x + 1e-3 ) + 0.035 * r, w = ( a + 0.45 ) / 1.75 * many + off, k = floor( w ), u = fract( w ) - 0.5, v = ( k + 0.5 ) / many, reach = size * ( 5.6 + 5.0 * sin( clamp( v, 0.0, 1.0 ) * 2.4 ) ) * ( 0.35 + 0.65 * uAct.w ), t = r / reach, thin = 0.52 * pow( max( 0.0, 1.0 - t * t * t ), 0.8 );
  return mix( vec3( 1.0, 0.5, 0.12 ), tint( 0.7 + v * 0.45 ), smoothstep( 0.4, 1.0, t ) ) * ( 1.0 - smoothstep( thin * 0.3, thin + 0.001, abs( u ) ) ) * ( 0.03 + 0.16 * t * t + 0.3 * t * exp( - abs( u ) * 14.0 ) ) * smoothstep( 0.1, 0.5, t ) * step( t, 1.0 ) * step( 0.0, v ) * step( v, 1.0 ); }
void main() {
  vec3 c = vec3( 0.0 ); float r = length( vP ), a;
  if ( vWhat == ${BEAM} ) { float x = abs( vP.x ), t = vP.y * vP.y; c = vC * ( exp( - x * x * 5.5 ) - 0.0041 ) * ( 1.0 - t ) * ( 1.0 - t ) * ( 0.45 + 0.55 * exp( - t * 5.0 ) ) * smoothstep( 0.0, 0.05, vP.y ); }
  else if ( vWhat == ${HALO} ) { // a glow, and in her part of the show two fine rings with rays that turn slowly
    a = atan( vP.y, vP.x ); float rays = pow( max( 0.0, 0.5 + 0.5 * cos( a * 16.0 + TAU * uShow / 15.0 ) ), 5.0 ) + 0.6 * pow( max( 0.0, 0.5 + 0.5 * cos( a * 10.0 - TAU * uShow / 18.0 ) ), 8.0 ), fall = max( 0.0, 1.0 - r );
    c = vec3( 1.0, 0.5, 0.14 ) * fall * fall * fall * ( 0.06 + 0.1 * uAct.w ) + mix( vec3( 1.0, 0.6, 0.2 ), tint( uShow / 45.0 ), 0.4 ) * uAct.w * ( 0.5 * exp( - abs( r - 0.55 ) * 60.0 ) + 0.28 * exp( - abs( r - 0.62 ) * 110.0 ) + 0.24 * rays * smoothstep( 0.2, 0.55, r ) * fall ); }
  else if ( vWhat == ${WING} ) // feathers of light in three layers, the upper ones reach further
    c = plumes( 17.0, 1.0, 0.0 ) + plumes( 13.0, 0.66, 0.3 ) * 0.8 + plumes( 9.0, 0.38, 0.1 ) * 0.8;
  else c = vC * ( exp( - r * r * 5.0 ) - 0.0067 ) * step( r, 1.0 );
  gl_FragColor = vec4( max( vec3( 0.0 ), c ) * vFade, 1.0 );
}`;

/** The clock of the show, and the one mesh of all that is only light. */
export class ColumnShow {
  /** and whether the model is there, or its picture from afar has to stand in for it */
  readonly uniforms = { uShow: { value: 0 }, uAct: { value: new Vector4() }, uNear: { value: 0 } };
  readonly flying: Mesh;
  constructor(d: Disposer, private readonly s: Shared) {
    const at: number[] = [], seed: number[] = [], index: number[] = [], r = new Rng(67), put = (what: number, list: readonly (readonly [number, number])[], own: readonly number[], rows = 1) => { const n = at.length / 3; for (const [x, y] of list) { at.push(x, y, what); seed.push(...own); } for (let k = 0; k < rows; k++) index.push(...[0, 1, 3, 0, 3, 2].map((v) => n + k * 2 + v)); };
    const square = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
    // those on the corners first: a weak chip starts with the four in the middle of the sides
    [0, 2, 4, 6, 1, 3, 5, 7].forEach((i) => { const [x, z] = BEAMS[i]; put(BEAM, Array.from({ length: 22 }, (_, k) => [(k % 2) * 2 - 1, Math.floor(k / 2) / 10] as const), [x, z, Math.atan2(z, x), (i >> 1) % 2], 10); });
    this.few = index.length; put(HALO, square, [0, 0, 0, 0]); for (const e of [-1, 1]) put(WING, [[0, 0], [1, 0], [0, 1], [1, 1]], [e, 0, 0, 0]); for (let i = 0; i < 170; i++) put(SPARK, square, [r.next(), r.next(), r.next(), r.next()]);
    const g = d.add(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seed), 4)); g.setIndex(index);
    this.flying = new Mesh(g, d.add(new ShaderMaterial({ uniforms: { ...this.uniforms, uCalm: s.uniforms.uCalm }, vertexShader: FLYING, fragmentShader: SEEN, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending })));
    this.flying.frustumCulled = false; this.flying.renderOrder = 14; this.flying.position.set(COLUMN.x, 0, COLUMN.z); this.flying.rotation.y = COLUMN.turn;
  }
  /** where the beams end; a weak chip draws the second half of them and the halo */
  private readonly few: number;
  update({ time }: Frame) {
    const { uShow, uAct } = this.uniforms, { flying } = this; uShow.value = uStill.value ? REST : ((time % ROUND) + ROUND) % ROUND; acts(uShow.value, uAct.value);
    if (this.s.q.id === 'LOW') flying.geometry.setDrawRange(this.few / 2, this.few / 2 + 6); else flying.geometry.setDrawRange(0, Infinity);
  }
}
