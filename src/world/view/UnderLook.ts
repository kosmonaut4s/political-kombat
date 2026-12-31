import { Color, MeshStandardMaterial, type Texture, Vector4 } from 'three';
import type { StationId } from '../under/net';
import { FALL, RAILS, RUN, STAIR } from '../under/area';
import { beams } from './UnderTrains';
import { PART, SIGN } from './UnderShape';

/** How a station looks: its tiles, its light, and what its ceiling shows. 0: beams of light, 1: a sky full of stars, 2: a net of neon. */
export interface Look { tile: string; glow: string; sky: 0 | 1 | 2 }
export const LOOKS: Readonly<Record<StationId, Look>> = {
  hauptbahnhof: { tile: '#8fa3b5', glow: '#39d5ff', sky: 0 }, bundestag: { tile: '#b9bcc2', glow: '#ffd27a', sky: 0 }, 'brandenburger-tor': { tile: '#d0c29c', glow: '#ff9a3c', sky: 0 }, 'unter-den-linden': { tile: '#7fae8a', glow: '#5dffb0', sky: 2 },
  museumsinsel: { tile: '#4a5f9c', glow: '#8fb4ff', sky: 1 }, 'rotes-rathaus': { tile: '#c2563f', glow: '#ff6a4a', sky: 0 }, alexanderplatz: { tile: '#4f9a94', glow: '#35fff0', sky: 2 }, 'oranienburger-tor': { tile: '#c9b24a', glow: '#ffe14a', sky: 0 },
  friedrichstrasse: { tile: '#c7b36b', glow: '#ff4fd8', sky: 2 }, stadtmitte: { tile: '#9a86bd', glow: '#c47bff', sky: 0 }, kochstrasse: { tile: '#5f8fae', glow: '#4aa8ff', sky: 2 }, 'hallesches-tor': { tile: '#a9b58c', glow: '#b8ff4a', sky: 0 },
  'potsdamer-platz': { tile: '#aeb8c4', glow: '#ff3fa4', sky: 2 }, wilhelmstrasse: { tile: '#8f3f45', glow: '#ff5a6a', sky: 0 }, hausvogteiplatz: { tile: '#6f7fa8', glow: '#a8c8ff', sky: 1 }, spittelmarkt: { tile: '#5fa8b5', glow: '#4affea', sky: 0 },
  'maerkisches-museum': { tile: '#b88f6a', glow: '#ffb04a', sky: 0 }, klosterstrasse: { tile: '#b58a5a', glow: '#ff8a3c', sky: 0 },
};
/** For the tunnels: bare concrete, and the light of their line. */
export const tunnelLook = (colour: string): Look => ({ tile: '#5d6068', glow: colour, sky: 0 });

const is = (p: number) => `abs( vPart - ${p}.0 ) < 0.5`;
/** One look for everything below the city. All light comes from lamps whose places are known, so the shader works out by itself what they do to walls and floors. */
export function underLook({ tile, glow, sky }: Look, tube: boolean, time: { value: number }, signs: Texture, /** what hangs on the walls, where there are any */ posters: Texture | null = null, /** for both directions the seconds until the next train is there, or below 0 while it stands there; and the numbers of the stations they go to */ due = { value: new Vector4() }, /** the moving stairs: the middle of the hall and the way along it, how high the platform is, and how far the steps have gone on */ stairs = { hall: { value: new Vector4() }, foot: { value: 0 }, step: { value: 0 } }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
  m.defines = { ...m.defines, SKY: sky, LIFT: tube ? '0.3' : sky === 1 ? '0.12' : '0.38', ...(tube && { TUBE: 1 }) };
  m.customProgramCacheKey = () => `under ${sky} ${tube}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTile: { value: new Color(tile) }, uGlow: { value: new Color(glow) }, uTime: time, uSigns: { value: signs }, uPosters: { value: posters }, uBeams: { value: beams }, uDue: due, uHall: stairs.hall, uFoot: stairs.foot, uStep: stairs.step });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart, aShade; uniform vec4 uHall; uniform float uFoot, uStep; varying float vPart, vShade; varying vec2 vAt; varying vec3 vSpot, vUp, vFrom;').replace('#include <begin_vertex>', `#include <begin_vertex>
if ( abs( aPart - ${PART.up}.5 ) < 0.75 ) {
  // a step goes on, rises out of the floor at its foot, and lies down in the one above
  float a = dot( transformed.xz - uHall.xy, uHall.zw ), s = sign( a ), u = abs( a ) - ${STAIR.from.toFixed(2)}, k = aPart < ${PART.up}.5 ? uStep : 1.0 - uStep;
  transformed.xz += uHall.zw * s * ( clamp( u + k * ${STAIR.run.toFixed(3)}, 0.0, ${RUN.toFixed(3)} ) - u ); transformed.y = uFoot + clamp( transformed.y - uFoot + k * ${STAIR.rise.toFixed(3)}, 0.0, ${FALL.toFixed(3)} );
}
vPart = aPart; vShade = aShade; vAt = uv; vSpot = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vFrom = vSpot - cameraPosition; vUp = mat3( modelMatrix ) * normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying float vPart, vShade; varying vec2 vAt; uniform sampler2D uPosters; varying vec3 vSpot, vUp, vFrom; uniform vec3 uTile, uGlow; uniform float uTime; uniform sampler2D uSigns; struct Beam { vec3 at; vec3 to; float power; }; uniform Beam uBeams[ 3 ]; uniform vec4 uDue; uniform float uStep;
/** One of the seven strokes of a figure. */
float stroke( vec2 p, vec2 a, vec2 b ) { vec2 d = b - a, q = p - a; float l = length( q - d * clamp( dot( q, d ) / dot( d, d ), 0.0, 1.0 ) ), e = fwidth( p.y ) + 1e-4; return 1.0 - smoothstep( 0.05, 0.05 + e, l ); }
float figure( vec2 p, float n ) {
  int k = int( n + 0.5 ), on = k == 0 ? 119 : k == 1 ? 36 : k == 2 ? 93 : k == 3 ? 109 : k == 4 ? 46 : k == 5 ? 107 : k == 6 ? 123 : k == 7 ? 37 : k == 8 ? 127 : 111; float v = 0.0;
  if ( ( on & 1 ) > 0 ) v = max( v, stroke( p, vec2( 0.1, 0.94 ), vec2( 0.4, 0.94 ) ) ); if ( ( on & 2 ) > 0 ) v = max( v, stroke( p, vec2( 0.05, 0.89 ), vec2( 0.05, 0.55 ) ) ); if ( ( on & 4 ) > 0 ) v = max( v, stroke( p, vec2( 0.45, 0.89 ), vec2( 0.45, 0.55 ) ) ); if ( ( on & 8 ) > 0 ) v = max( v, stroke( p, vec2( 0.1, 0.5 ), vec2( 0.4, 0.5 ) ) );
  if ( ( on & 16 ) > 0 ) v = max( v, stroke( p, vec2( 0.05, 0.45 ), vec2( 0.05, 0.11 ) ) ); if ( ( on & 32 ) > 0 ) v = max( v, stroke( p, vec2( 0.45, 0.45 ), vec2( 0.45, 0.11 ) ) ); if ( ( on & 64 ) > 0 ) v = max( v, stroke( p, vec2( 0.1, 0.06 ), vec2( 0.4, 0.06 ) ) ); return v;
}
float dice( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 43.7 ); }
float grain( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( dice( i ), dice( i + vec2( 1, 0 ) ), f.x ), mix( dice( i + vec2( 0, 1 ) ), dice( i + 1.0 ), f.x ), f.y ); }
/** 1 on a line of this half width at every whole number, as soft as the picture is coarse there */
float line( float v, float w ) { float d = abs( fract( v + 0.5 ) - 0.5 ), e = fwidth( v ) + 1e-5; return ( 1.0 - smoothstep( w, w + e, d ) ) * min( 1.0, w * 4.0 / e + 0.15 ); }
/** A thread of light, bright up to a and gone at b beside its middle. Where the picture is coarser than that it gets as wide as a point and as much paler, or it would come and go. */
float thread( float v, float a, float b ) { float e = max( b - a, fwidth( v ) ); return ( 1.0 - smoothstep( a, a + e, abs( v ) ) ) * ( a + b ) / ( 2.0 * a + e ); }
/** What shines in the ceiling, so far along and across. */
vec3 above( vec2 p, float soft ) {
#ifdef TUBE
  float ring = 1.0 - smoothstep( 0.05, 0.11 + soft, abs( fract( p.x / 12.0 + 0.5 ) - 0.5 ) * 12.0 );
  return uGlow * ring * 1.5;
#elif SKY == 1
  // in a floor that is not quite smooth single stars run into one soft light
  if ( soft > 0.0 ) return mix( vec3( 0.8, 0.85, 1.0 ), uGlow, 0.5 ) * ( 0.12 + 0.75 * pow( max( 0.0, grain( p * 0.9 ) ), 3.0 ) );
  vec2 c = floor( p * 1.6 ), f = fract( p * 1.6 ) - 0.5, o = vec2( dice( c + 3.0 ), dice( c + 9.0 ) ) - 0.5; float d = length( f - o * 0.7 ), on = step( 0.45, dice( c ) ), pulse = 0.65 + 0.35 * sin( uTime * ( 0.6 + dice( c + 5.0 ) ) + dice( c + 1.0 ) * 40.0 );
  return mix( vec3( 1.0, 0.94, 0.8 ), uGlow, dice( c + 7.0 ) ) * on * pulse * ( 1.0 - smoothstep( 0.03, 0.09 + soft, d ) ) * 2.4 + uGlow * 0.05;
#elif SKY == 2
  vec2 q = vec2( p.x + p.y, p.x - p.y ) / 3.0; float n = max( 1.0 - smoothstep( 0.012, 0.03 + soft * 0.3, abs( fract( q.x ) - 0.5 ) ), 1.0 - smoothstep( 0.012, 0.03 + soft * 0.3, abs( fract( q.y ) - 0.5 ) ) ), run = 0.45 + 0.55 * smoothstep( 0.55, 1.0, sin( p.x * 0.12 - uTime * 1.1 ) );
  return uGlow * n * run * 2.0;
#else
  float beam = 1.0 - smoothstep( 0.1, 0.16 + soft, abs( fract( p.x / 4.0 ) - 0.5 ) * 4.0 ), part = 1.0 - smoothstep( 7.6, 8.4, abs( p.y ) );
  return mix( vec3( 1.0, 0.95, 0.86 ), uGlow, smoothstep( 2.0, 7.0, abs( p.y ) ) ) * beam * part * 1.5;
#endif
}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
vec3 shine = vec3( 0.0 ); float wet = 0.0, rough = 0.75, metal = 0.0, dirt = grain( vAt * 0.7 ) * 0.6 + grain( vAt * 3.1 ) * 0.4;
if ( ${is(PART.wall)} ) {
  // tiles twice as long as high, a band in the colour of the station and a line of light above it
  vec2 t = vec2( vAt.x / 0.4, vAt.y / 0.2 ); float seam = max( line( t.x, 0.01 ), line( t.y, 0.02 ) ), k = dice( floor( t ) );
  diffuseColor.rgb = mix( uTile, vec3( 0.62 ), 0.12 ) * ( 0.8 + 0.22 * k ) * ( 1.0 - 0.55 * seam ); rough = 0.24 + 0.5 * seam; float band = step( 2.2, vAt.y ) * step( vAt.y, 3.5 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.035, 0.04, 0.055 ), band );
  shine += uGlow * ( thread( vAt.y - 3.62, 0.02, 0.045 ) * 2.2 + exp( - abs( vAt.y - 3.62 ) * 2.6 ) * 0.16 );
  diffuseColor.rgb *= mix( 0.55, 1.0, smoothstep( 0.0, 1.1, vAt.y ) ) * ( 0.8 + 0.3 * dirt ); wet = 0.22 * ( 1.0 - seam );
} else if ( ${is(PART.tube)} ) {
  float plate = max( line( vAt.x / 3.0, 0.006 ), line( vAt.y / 1.45, 0.01 ) ), cable = max( line( ( vAt.y - 1.9 ) / 0.22, 0.12 ) * step( 1.75, vAt.y ) * step( vAt.y, 2.5 ), 0.0 );
  shine += uTile * uGlow * 0.05; diffuseColor.rgb = uTile * ( 0.7 + 0.6 * dirt ) * ( 1.0 - 0.6 * plate ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03 ), cable ); diffuseColor.rgb *= 1.0 - 0.45 * smoothstep( 0.55, 0.9, grain( vec2( vAt.x * 1.7, vAt.y * 0.25 ) ) );
  shine += uGlow * exp( - abs( vAt.y - 2.94 ) * 2.2 ) * 0.2; rough = 0.85;
} else if ( ${is(PART.vault)} || ${is(PART.arch)} ) {
  diffuseColor.rgb = mix( uTile, vec3( 0.42 ), 0.5 ) * ( 0.55 + 0.3 * dirt ) * ( 1.0 - 0.4 * line( vAt.x / 4.0, 0.006 ) ); shine += above( vAt, 0.0 ) + diffuseColor.rgb * mix( vec3( 0.5 ), uGlow, 0.45 ) * LIFT; rough = 0.8;
} else if ( ${is(PART.top)} ) {
  // polished stone, a white line and knobs at the edge, for those who cannot see it
  vec2 t = vAt / 0.8; float seam = max( line( t.x, 0.006 ), line( t.y, 0.006 ) ), c = abs( vAt.y ), edge = smoothstep( 3.2, 3.22, c ) * ( 1.0 - smoothstep( 3.6, 3.62, c ) );
  diffuseColor.rgb = vec3( 0.16, 0.165, 0.18 ) * ( 0.75 + 0.35 * dice( floor( t ) ) + 0.2 * dirt ) * ( 1.0 - 0.4 * seam );
  vec2 b = fract( vAt / 0.1 ) - 0.5; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62 ) * ( 0.75 + 0.35 * step( length( b ), 0.32 ) ), edge );
  shine += uGlow * thread( c - 3.93, 0.025, 0.05 ) * 1.8; wet = 0.62 * ( 1.0 - edge ); rough = 0.22 + 0.3 * dirt;
} else if ( ${is(PART.side)} ) { diffuseColor.rgb = vec3( 0.1 ) * ( 0.7 + 0.5 * dirt ); shine += uGlow * smoothstep( 0.0, 0.95, vAt.y ) * 0.07;
} else if ( ${is(PART.column)} ) {
  float seam = line( vAt.y / 0.3, 0.02 ); diffuseColor.rgb = uTile * 0.7 * ( 1.0 - 0.5 * seam ) * ( 0.8 + 0.3 * dice( vec2( floor( vAt.y / 0.3 ), 4.0 ) ) ); rough = 0.3;
  shine += uGlow * thread( vAt.x, 0.018, 0.03 ) * step( 1.2, vAt.y ) * 1.7; wet = 0.15;
} else if ( ${is(PART.bed)} ) {
  float c = abs( abs( vAt.y ) - ${RAILS} ), on = 1.0 - smoothstep( 1.25, 1.32, c ), tie = 1.0 - smoothstep( 0.12, 0.14, abs( fract( vAt.x / 0.65 ) - 0.5 ) * 0.65 );
  diffuseColor.rgb = vec3( 0.075, 0.072, 0.07 ) * ( 0.5 + 0.9 * grain( vAt * 9.0 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.15, 0.14, 0.13 ) * ( 0.7 + 0.5 * dirt ), on * tie );
#ifdef TUBE
  float way = 1.0 - smoothstep( 3.3, 3.35, abs( vAt.y ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13 ) * ( 0.7 + 0.5 * dirt ) * ( 1.0 - 0.5 * max( line( vAt.x / 1.5, 0.006 ), line( vAt.y / 1.65, 0.006 ) ) ), way );
  shine += uGlow * thread( abs( vAt.y ) - 3.3, 0.03, 0.06 ) * 0.9; wet = way * smoothstep( 0.42, 0.7, grain( vAt * 0.45 ) ) * 0.7;
#else
  wet = ( 1.0 - on ) * 0.12;
#endif
} else if ( ${is(PART.rail)} ) { diffuseColor.rgb = vec3( 0.5, 0.48, 0.46 ); rough = 0.25; metal = 0.9; shine += uGlow * 0.05;
} else if ( ${is(PART.lamp)} ) {
#ifdef TUBE
  shine += uGlow * 1.7;
#else
  shine += vec3( 1.0, 0.95, 0.86 ) * 2.3;
#endif
} else if ( ${is(PART.neon)} ) { shine += uGlow * 2.1;
} else if ( ${is(PART.step)} ) {
  // dark stone with a thread of light at every edge
  diffuseColor.rgb = vec3( 0.13, 0.135, 0.15 ) * ( 0.7 + 0.5 * dirt ); rough = 0.35 + 0.3 * dirt; if ( vUp.y > 0.5 ) shine += uGlow * line( vAt.x / 0.3, 0.035 ) * 0.9; else { diffuseColor.rgb *= 0.55; shine += uGlow * 0.012; }
} else if ( ${is(PART.floor)} ) {
  float seam = max( line( vAt.x / 0.6, 0.008 ), line( vAt.y / 0.6, 0.008 ) ); diffuseColor.rgb = vec3( 0.085, 0.08, 0.075 ) * ( 0.75 + 0.4 * dirt ) * ( 1.0 - 0.4 * seam ); rough = 0.25 + 0.3 * dirt; shine += vec3( 0.03, 0.029, 0.03 ) * ( 0.75 + 0.4 * dirt ) * ( 1.0 - 0.5 * seam );
  shine += vec3( 1.0, 0.95, 0.86 ) * ( 1.0 - smoothstep( 0.1, 0.7, abs( vAt.y ) ) ) * 0.09;
} else if ( ${is(PART.ceiling)} ) {
  diffuseColor.rgb = vec3( 0.2 ) * ( 1.0 - 0.5 * line( vAt.x / 1.25, 0.01 ) ); shine += vec3( 1.0, 0.95, 0.86 ) * thread( vAt.y, 0.2, 0.26 ) * 1.5 + uGlow * thread( abs( vAt.y ) - 1.5, 0.02, 0.05 ) * 1.4;
} else if ( ${is(PART.stair)} ) {
  // the tiles of the station, and light where the steps meet the wall
  vec2 t = vec2( vAt.x / 0.4, vAt.y / 0.2 ); float seam = max( line( t.x, 0.012 ), line( t.y, 0.024 ) ); diffuseColor.rgb = mix( uTile, vec3( 0.62 ), 0.12 ) * ( 0.78 + 0.24 * dice( floor( t ) ) ) * ( 1.0 - 0.55 * seam ) * ( 0.8 + 0.3 * dirt ); rough = 0.26 + 0.5 * seam;
  shine += uGlow * ( thread( vAt.y - 0.34, 0.012, 0.03 ) * 1.3 + exp( - max( 0.0, vAt.y - 0.2 ) * 1.6 ) * 0.1 ) + diffuseColor.rgb * 0.12;
} else if ( ${is(PART.letter)} ) {
  float bend = vAt.y > -0.08 ? abs( vAt.x ) : length( vAt - vec2( 0.0, -0.08 ) ), e = fwidth( bend ) + 1e-4, u = ( 1.0 - smoothstep( 0.1, 0.1 + e, abs( bend - 0.27 ) ) ) * ( 1.0 - smoothstep( 0.4, 0.4 + e, vAt.y ) ), rim = smoothstep( 0.57, 0.57 + e, max( abs( vAt.x ), abs( vAt.y ) ) );
  diffuseColor.rgb = vec3( 0.02, 0.06, 0.2 ); shine += mix( vec3( 0.015, 0.1, 0.62 ), vec3( 1.15 ), max( u, rim * 0.8 ) );
} else if ( ${is(PART.end)} ) {
  // a wall of light, on which arrows run
  float way = vAt.y * 1.1 - abs( vAt.x ) * 0.9, e = fwidth( way ); way = fract( way - uTime * 0.45 ); float arrow = smoothstep( 0.0, 0.06 + e, way ) * ( 1.0 - smoothstep( 0.24, 0.3 + e, way ) ) * ( 1.0 - smoothstep( 1.05, 1.1 + e, abs( vAt.x ) ) ), frame = thread( max( abs( vAt.x ) - 1.45, abs( vAt.y - 1.15 ) - 0.95 ), 0.02, 0.05 );
  diffuseColor.rgb = vec3( 0.03 ); shine += uGlow * ( 0.07 + arrow * 0.85 + frame * 1.5 ) + vec3( 0.5 ) * arrow * 0.35;
} else if ( ${is(PART.shell)} ) {
  float seam = max( line( vAt.x / 1.35, 0.006 ), line( vAt.y / 0.85, 0.008 ) ); diffuseColor.rgb = mix( vec3( 0.075, 0.08, 0.1 ), uTile * 0.25, 0.4 ) * ( 0.75 + 0.35 * dirt ) * ( 1.0 - 0.6 * seam ); rough = 0.32 + 0.25 * dirt; metal = 0.35; shine += uGlow * ( 0.018 + 0.05 * exp( - max( 0.0, vAt.y ) * 1.8 ) );
} else if ( ${is(PART.board)} ) {
  // the name on the left, and on the right the seconds, or arrows while it stands there
  float back = step( 1.5, vAt.x ), due = back > 0.5 ? uDue.y : uDue.x, n = back > 0.5 ? uDue.w : uDue.z; vec2 p = vec2( vAt.x - back * 2.0, vAt.y ), q = p * vec2( 3.0, 0.4 ); vec3 amber = vec3( 1.0, 0.55, 0.1 ), t = vec3( 0.0 );
  if ( q.x < 2.3 ) { vec2 u = vec2( q.x / 2.3, ( q.y - 0.07 ) / 0.26 ); if ( u.y > 0.03 && u.y < 0.97 ) t = texture2D( uSigns, vec2( ( n >= ${SIGN.rows}.0 ? 0.5 : 0.0 ) + u.x * 0.5, 1.0 - ( mod( n, ${SIGN.rows}.0 ) + 1.0 - u.y ) / ${SIGN.rows}.0 ) ).rgb; }
  else if ( due < 0.0 ) { float way = fract( ( q.x - 2.36 ) * 5.0 - abs( q.y - 0.2 ) * 5.0 - uTime * 1.4 ); t = vec3( 0.15, 1.0, 0.5 ) * step( way, 0.42 ) * step( abs( q.y - 0.2 ), 0.12 ) * step( 2.36, q.x ) * step( q.x, 2.94 ); }
  else { vec2 f = ( q - vec2( 2.4, 0.08 ) ) / 0.24; float tens = floor( due / 10.0 ); if ( tens > 0.5 ) t += amber * figure( f, tens ); t += amber * figure( f - vec2( 0.72, 0.0 ), mod( floor( due ), 10.0 ) ); vec2 s = f - vec2( 1.42, 0.0 ); t += amber * max( max( stroke( s, vec2( 0.05, 0.5 ), vec2( 0.3, 0.5 ) ), stroke( s, vec2( 0.05, 0.28 ), vec2( 0.3, 0.28 ) ) ), max( max( stroke( s, vec2( 0.05, 0.06 ), vec2( 0.3, 0.06 ) ), stroke( s, vec2( 0.05, 0.5 ), vec2( 0.05, 0.28 ) ) ), stroke( s, vec2( 0.3, 0.28 ), vec2( 0.3, 0.06 ) ) ) ); }
  diffuseColor.rgb = vec3( 0.012 ); shine += t * 1.15; rough = 0.3;
} else if ( ${is(PART.sign)} ) { vec3 t = texture2D( uSigns, vAt ).rgb; diffuseColor.rgb = t * 0.4; shine += t * 0.85;
} else if ( ${is(PART.slat)} ) {
  // wood under lacquer, its grain along the slats
  float vein = grain( vec2( vSpot.x + vSpot.z, vSpot.y * 9.0 ) * vec2( 2.2, 30.0 ) ) * 0.6 + grain( ( vSpot.xz + vSpot.y ) * 40.0 ) * 0.4; diffuseColor.rgb = mix( vec3( 0.34, 0.15, 0.055 ), vec3( 0.6, 0.3, 0.12 ), vein ) * 0.8; rough = 0.42; wet = 0.12; shine += diffuseColor.rgb * mix( vec3( 1.0, 0.9, 0.8 ), uGlow, 0.35 ) * 0.1 * ( 1.0 - vShade );
} else if ( ${is(PART.coat)} ) { diffuseColor.rgb = mix( vec3( 0.045, 0.05, 0.075 ), uTile * 0.5, 0.45 ) * ( 0.9 + 0.2 * dirt ); rough = 0.28; metal = 0.25; wet = 0.3; shine += diffuseColor.rgb * uGlow * 0.12;
} else if ( ${is(PART.goods)} ) {
  // each in colours of its own, with a label around it; the shelves light them
  float own = floor( vAt.x * 64.0 + 0.5 ), hue = dice( vec2( own, 3.0 ) ), tag = smoothstep( 0.2, 0.21, vAt.y ) * ( 1.0 - smoothstep( 0.5, 0.51, vAt.y ) ); vec3 a = 0.5 + 0.5 * cos( 6.2832 * ( hue + vec3( 0.0, 0.33, 0.67 ) ) ), b = 0.5 + 0.5 * cos( 6.2832 * ( hue + 0.45 + vec3( 0.0, 0.33, 0.67 ) ) );
  a = mix( vec3( dot( a, vec3( 0.33 ) ) ), a, 0.85 ) * mix( 0.35, 1.0, dice( vec2( own, 8.0 ) ) ); vec3 t = mix( a, mix( vec3( 0.95 ), b, step( 0.5, dice( vec2( own, 5.0 ) ) ) ), tag ); t = mix( t, a * 0.3, tag * ( 1.0 - smoothstep( 0.02, 0.035, abs( vAt.y - 0.35 ) ) ) );
  diffuseColor.rgb = t * 0.7; rough = 0.25; shine += t * vec3( 1.0, 0.94, 0.85 ) * 0.42 * ( 1.0 - 0.75 * vShade );
} else if ( ${is(PART.poster)} ) {
  // a light runs over it now and then
  vec3 t = texture2D( uPosters, vAt ).rgb; float run = fract( uTime * 0.09 + vSpot.x * 0.013 + vSpot.z * 0.017 ) * 5.0 - 1.0; diffuseColor.rgb = t * 0.3; rough = 0.2; shine += t * ( 0.72 + 0.5 * exp( - 40.0 * pow( max( 0.0, abs( fract( vAt.x * 4.0 ) + vAt.y * 0.4 - run ) ), 2.0 ) ) );
} else if ( ${is(PART.up)} || ${is(PART.down)} ) {
  // ribbed metal; every step has a yellow line where it ends, and light comes through between two of them
  float a = fract( vAt.x / 0.3 + 1e-3 ), c = abs( vAt.y ), ea = fwidth( vAt.x / 0.3 ), ec = fwidth( vAt.y ), edge = max( vUp.y > 0.5 ? mix( 1.0 - smoothstep( 0.1, 0.12 + ea, a ), 0.11, smoothstep( 0.3, 0.8, ea ) ) : 0.0, max( 1.0 - smoothstep( ${(STAIR.mid + 0.035).toFixed(3)} - ec, ${(STAIR.mid + 0.045).toFixed(3)} + ec, c ), smoothstep( ${(STAIR.half - STAIR.skirt - 0.045).toFixed(3)} - ec, ${(STAIR.half - STAIR.skirt - 0.035).toFixed(3)} + ec, c ) ) * step( 0.5, vUp.y ) ), rib = line( vAt.y * 28.0, 0.24 );
  diffuseColor.rgb = vec3( 0.24, 0.25, 0.27 ) * ( 0.55 + 0.45 * rib ) * ( 0.75 + 0.4 * dirt ); metal = 0.5; rough = 0.42; if ( vUp.y < 0.5 ) { diffuseColor.rgb *= 0.5; shine += uGlow * ( 1.0 - smoothstep( 0.0, 0.05, fract( vAt.y ) ) ) * 0.0 + uGlow * 0.03; }
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.85, 0.55, 0.03 ), edge * 0.9 ); shine += vec3( 1.0, 0.6, 0.04 ) * edge * 0.16;
} else if ( ${is(PART.beltUp)} || ${is(PART.beltDown)} ) {
  // rubber, with a spark every step that goes along with it
  float d = abs( fract( vAt.x / 0.3 + ( vPart < ${PART.beltUp}.5 ? - uStep : uStep ) ) - 0.5 ) * 0.3; diffuseColor.rgb = vec3( 0.02, 0.021, 0.025 ); rough = 0.3; if ( vAt.y < 8.0 ) { float e = fwidth( vAt.x ); shine += uGlow * mix( ( 1.0 - smoothstep( 0.012, 0.022 + e, d ) ) * 0.034 / ( 0.034 + e ), 0.113, smoothstep( 0.08, 0.2, e ) ) * 1.1; }
} else if ( ${is(PART.comb)} ) {
  bool off = vAt.x > 1.5; float a = off ? vAt.x - 2.0 : vAt.x, rib = line( vAt.y * 24.0, 0.25 ), lip = smoothstep( 0.54, 0.55, a ); diffuseColor.rgb = mix( vec3( 0.2, 0.21, 0.22 ) * ( 0.6 + 0.4 * rib ), vec3( 0.85, 0.55, 0.03 ), lip ); metal = 0.6 * ( 1.0 - lip ); rough = 0.4;
  // green arrows that run towards the steps, or a red bar
  float way = fract( ( a - abs( vAt.y ) * 0.5 ) * 4.0 - uTime * 1.2 ), arrow = step( way, 0.4 ) * step( abs( vAt.y ), 0.3 ) * step( 0.06, a ) * step( a, 0.5 ), bar = step( abs( a - 0.28 ), 0.045 ) * step( abs( vAt.y ), 0.3 );
  shine += off ? vec3( 1.0, 0.04, 0.03 ) * bar * 1.5 : vec3( 0.05, 1.0, 0.35 ) * arrow * 1.3;
} else if ( ${is(PART.brass)} ) { diffuseColor.rgb = vec3( 0.86, 0.56, 0.17 ) * ( 0.72 + 0.4 * dirt ); rough = 0.24 + 0.16 * dirt; metal = 0.85; shine += vec3( 0.20, 0.11, 0.025 ) * ( 0.25 + 0.75 * vShade ) * 0.6 + uGlow * vec3( 0.9, 0.6, 0.3 ) * 0.07;
} else if ( ${is(PART.skin)} ) {
  // the skins light up with the beat, two of them in a second
  float hit = exp( - 5.0 * fract( uTime * 2.0 ) ); diffuseColor.rgb = vec3( 0.78, 0.77, 0.74 ) * ( 0.8 + 0.3 * dirt ); rough = 0.6; shine += ( uGlow * 0.5 + 0.1 ) * hit;
} else if ( ${is(PART.face)} ) {
  // bars that go with the beat, and two eyes above them that blink
  vec2 p = vAt; float n = floor( p.x * 14.0 ), beat = uTime * 2.0, high = 0.10 + 0.42 * exp( - 3.0 * fract( beat ) ) * ( 0.4 + 0.6 * dice( vec2( n, floor( beat ) ) ) ) + 0.16 * dice( vec2( n, floor( beat * 4.0 ) + 9.0 ) ), cell = step( 0.18, fract( p.x * 14.0 ) ) * step( 0.25, fract( p.y * 16.0 ) );
  float open = 1.0 - step( 0.965, fract( uTime * 0.23 ) ), eye = 0.0; for ( float s = -1.0; s < 2.0; s += 2.0 ) { vec2 q = ( p - vec2( 0.5 + s * 0.2, 0.76 ) ) * vec2( 2.05, 1.0 ); eye = max( eye, 1.0 - smoothstep( 0.085, 0.1, length( vec2( q.x, q.y / max( 0.12, open ) ) ) ) ); }
  diffuseColor.rgb = vec3( 0.006, 0.012, 0.016 ); rough = 0.12; shine += mix( uGlow, vec3( 1.0, 0.75, 0.2 ), smoothstep( 0.2, 0.6, p.y ) ) * cell * step( p.y, high ) * 1.1 + vec3( 0.55, 1.0, 0.9 ) * eye * 1.3;
} else if ( ${is(PART.dark)} || ${is(PART.flank)} ) { diffuseColor.rgb = vec3( 0.022, 0.024, 0.03 ); rough = 0.4;
  // the bars of light are as thin as a finger: from afar they would come and go, and there the side they lie on shines in their place
  if ( ${is(PART.flank)} ) shine += uGlow * 2.1 * smoothstep( 6.0, 14.0, length( vFrom ) ) * ( thread( vAt.y - 0.4375, 0.0175, 0.018 ) + thread( vAt.y - 0.77, 0.01, 0.0105 ) );
} else if ( ${is(PART.strip)} ) { shine += uGlow * 2.1 * ( 1.0 - 0.95 * smoothstep( 6.0, 14.0, length( vFrom ) ) );
} else { diffuseColor.rgb = vec3( 0.2, 0.21, 0.23 ); rough = 0.35; metal = 0.7; }
diffuseColor.rgb *= 1.0 - 0.7 * vShade;
// the lamps of a train that comes: long before one sees it they run along the walls and the rails
for ( int i = 0; i < 3; i++ ) if ( uBeams[ i ].power > 0.0 ) {
  vec3 to = vSpot - uBeams[ i ].at; float l = length( to ), cone = smoothstep( 0.35, 0.98, dot( to, uBeams[ i ].to ) / max( l, 0.01 ) ); to /= max( l, 0.01 );
  shine += ( diffuseColor.rgb + metal * 0.6 ) * vec3( 1.0, 0.95, 0.86 ) * cone * cone * uBeams[ i ].power * ( 0.2 + max( 0.0, - dot( to, vUp ) ) + metal * 0.8 ) * 5.0 / ( 4.0 + l * 0.3 + l * l * 0.005 ) * ( 1.0 - smoothstep( 110.0, 170.0, l ) );
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
if ( wet > 0.0 ) {
  // where the ray goes on to from the floor it meets the ceiling: along is known from how the picture changes there
  vec3 eye = normalize( vSpot - cameraPosition ), ray = reflect( eye, vUp ); float low = pow( clamp( 1.0 - abs( dot( eye, vUp ) ), 0.0, 1.0 ), 3.0 ) * 0.9 + 0.1;
  if ( vUp.y > 0.5 ) {
    // the hall is only turned against the city: that one angle, taken from both ways together, is steady, while a full inverse trembled at every pixel
    vec2 gx = dFdx( vFrom.xz ), gz = dFdy( vFrom.xz ), ux = dFdx( vAt ), uz = dFdy( vAt ), way = vec2( dot( gx, ux ) + dot( gz, uz ), gx.y * ux.x - gx.x * ux.y + gz.y * uz.x - gz.x * uz.y ); float l = length( way );
    if ( l > 0.0 ) { way /= l; float t = 5.6 / max( 0.06, ray.y ); vec2 g = ray.xz * t, hit = vAt + vec2( way.x * g.x + way.y * g.y, way.x * g.y - way.y * g.x ); shine += above( hit, 0.35 + t * 0.03 ) * wet * low * ( 1.0 - smoothstep( 8.4, 9.3, abs( hit.y ) ) ); }
  }
  else shine += uGlow * wet * low * 0.25;
}
totalEmissiveRadiance += shine;`);
  };
  return m;
}
