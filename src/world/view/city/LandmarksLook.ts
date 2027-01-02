import { type CanvasTexture, MeshStandardMaterial } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { type Festival, festivalLight } from './LandmarksFestival';
import { LIFE_GLSL, uLife } from './LifeField';
import { type Shared, uStill } from './shared';

/** Weather on stone: dark runs and pale spots, seen twice in different sizes. Repeats itself without a seam. */
export const weather = (d: Disposer): CanvasTexture => canvasTexture(d, 256, 256, (c, w, h) => {
  const r = new Rng(7);
  c.fillStyle = '#b4b4b4'; c.fillRect(0, 0, w, h);
  const spot = (x: number, y: number, a: number, b: number, style: string) => { c.fillStyle = style; for (const i of [-w, 0, w]) for (const j of [-h, 0, h]) { c.beginPath(); c.ellipse(x + i, y + j, a, b, 0, 0, 7); c.fill(); } };
  for (let i = 0; i < 240; i++) { const dark = r.chance(0.55), run = r.chance(0.4), a = 3 + r.next() * 15; spot(r.next() * w, r.next() * h, run ? a * 0.3 : a, run ? a * 3.4 : a, `rgba(${dark ? '20,20,20' : '255,255,255'},${0.05 + r.next() * 0.07})`); }
  for (let i = 0; i < 1500; i++) spot(r.next() * w, r.next() * h, 0.8, 0.8, r.chance(0.5) ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.2)');
}, true);

const COLORS = /* glsl */`const vec3 LM[11] = vec3[11]( vec3( 0.33, 0.275, 0.21 ), vec3( 0.36, 0.3, 0.23 ), vec3( 0.22, 0.175, 0.125 ), vec3( 0.045, 0.16, 0.125 ), vec3( 0.045, 0.075, 0.08 ), vec3( 0.02 ), vec3( 0.0 ), vec3( 0.5, 0.31, 0.08 ), vec3( 0.03 ), vec3( 0.36, 0.35, 0.34 ), vec3( 0.03, 0.17, 0.09 ) );`;

/**
 * One material for all the models of our own: what a corner is made of and how it is lit comes with it (see Shape). Floodlights shine up from the
 * front and the back, warmer from the side, so that round and fluted things keep their form; seen from the side everything has a cool rim.
 * With `show` the festival of lights plays on it, which only the gate has to pay for.
 */
export function landmarkLook(d: Disposer, s: Shared, map: CanvasTexture, show?: Festival): MeshStandardMaterial {
  const mat = d.add(new MeshStandardMaterial({ map, roughness: 0.7 })), lamp = (plain: string) => (show ? `( ${plain} * show.keep + show.own )` : plain);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: s.uniforms.uTime, uLife }); if (show) Object.assign(sh.uniforms, { uNow: show.gate, uFest: show.on, uStill });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLook; flat varying int vKind; varying vec3 vLit, vAt, vOut, vWay; varying vec2 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vAt = position; vOut = normal; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xz; vWay = ( vec4( ( modelMatrix * vec4( position, 1.0 ) ).xyz - cameraPosition, 0.0 ) * modelMatrix ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nflat varying int vKind; varying vec3 vLit, vAt, vOut; varying vec2 vSpot; uniform float uTime;\n${COLORS}\n${LIFE_GLSL}`)
      .replace('#include <uv_pars_fragment>', `#include <uv_pars_fragment>\n${show ? festivalLight(false) : ''}`)
      .replace('#include <map_fragment>', `
        float worn = texture2D( map, vMapUv * 0.12 ).r, grain = texture2D( map, vMapUv * 0.55 ).r;
        diffuseColor.rgb = LM[ vKind ] * ( vKind < 5 || vKind > 8 ? ( 0.35 + worn ) * ( 0.45 + 0.85 * grain ) : 1.0 );
        #ifdef FINE
          if ( vKind < 2 && abs( vOut.y ) < 0.5 ) { // courses of stone; on a column only the joints between its drums
            vec2 p = vMapUv / vec2( 1.7, 0.86 ), wide = fwidth( p ); if ( vKind == 1 ) p.y *= 0.42; p.x += 0.5 * mod( floor( p.y ), 2.0 );
            vec2 off = abs( fract( p ) - 0.5 ), cut = smoothstep( 0.5 - vec2( 0.005, 0.01 ) - wide, vec2( 0.5 ), off ) * ( 1.0 - smoothstep( 0.12, 0.4, wide ) ); if ( vKind == 1 ) cut.x = 0.0;
            float block = fract( sin( dot( floor( p ), vec2( 12.99, 78.23 ) ) ) * 437.5 ); diffuseColor.rgb *= ( 1.0 - ( vKind == 1 ? 0.24 : 0.38 ) * max( cut.x, cut.y ) ) * ( vKind == 1 ? 1.0 : 0.86 + 0.24 * block );
          }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind == 3 || vKind == 7 ? 0.42 : vKind == 4 ? 0.34 : mix( 0.42, 0.95, worn );')
      .replace('#include <emissivemap_fragment>', `{
        vec3 n = normalize( vOut ), e = normalize( vViewPosition ), up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
        float front = vKind != 3 && ( abs( vAt.z ) < 3.8 ? n.z : vAt.z ) < 0.0 ? -1.0 : 1.0 /* in the passages it comes from both ends */, high = max( 0.0, vAt.y - vLit.x ), edge = pow( 1.0 - saturate( dot( normal, e ) ), 3.0 ), sky = dot( reflect( - e, normal ), up );
        float key = max( 0.0, dot( n.xz, vec2( 0.42, 0.91 * front ) ) ), side = max( 0.0, dot( n.xz, vec2( -0.8, 0.6 * front ) ) ), below = max( 0.0, - n.y );
        float fall = 0.8 * exp( - high / vLit.y ) + 0.75 * exp( - high * 4.5 / vLit.y ), far = exp( - high / ( vLit.y * 2.6 ) );
        vec3 flood = vLit.z * ( vec3( 1.0, 0.6, 0.27 ) * ( key + 0.06 ) * fall + vec3( 1.0, 0.36, 0.12 ) * ( side * 0.6 * fall + below * 0.3 * far ) );
        vec3 cool = vec3( 0.16, 0.2, 0.85 ) * edge * ( 0.6 + 0.4 * n.y ) + vec3( 0.3, 0.07, 0.42 ) * exp( - abs( sky ) * 5.0 ) * 0.35;
        ${show ? 'Show show = festival( n, front, edge ); flood *= show.keep; cool *= 0.35 + 0.65 * show.keep; if ( vKind < 3 ) totalEmissiveRadiance += mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.45 ) ) ), 0.7 ) * show.light + show.own;' : ''}
        if ( vKind > 8 ) flood = dot( flood, vec3( 0.34 ) ) * vec3( 1.35, 1.12, 0.92 );
        if ( vKind < 5 || vKind > 8 ) totalEmissiveRadiance += diffuseColor.rgb * ( vKind == 3 ? vec3( dot( flood, vec3( 0.34 ) ) ) : flood ); // green copper stays green in warm light
        if ( vKind < 3 || vKind > 8 ) totalEmissiveRadiance += diffuseColor.rgb * cool * 1.6;
        else if ( vKind == 3 ) totalEmissiveRadiance += ${lamp('vec3( 0.02, 0.62, 0.8 )')} * mix( pow( max( edge, 0.0 ), 1.35 ) * 2.8, 0.3, saturate( length( fwidth( normal ) ) * 1.2 ) ) + cool * 0.12; // a contour finer than a pixel would only flicker: from far away all of it glows a little
        else if ( vKind == 4 ) totalEmissiveRadiance += cool * 0.3;
        else if ( vKind == 5 ) { vec2 p = vMapUv / vec2( 0.575, 1.0 ), wide = fwidth( p ) + 0.03; p = smoothstep( 0.47 - wide, vec2( 0.47 ), abs( fract( p ) - 0.5 ) ) * min( vec2( 1.0 ), 0.12 / wide ); totalEmissiveRadiance += vec3( 1.0, 0.46, 0.13 ) * vLit.z * ( 0.6 + 0.5 * grain ) * ( vLit.x > 0.5 ? 1.0 - 0.75 * max( p.x, p.y ) : 1.0 ); }
        else if ( vKind == 6 ) { float p = fract( vMapUv.x * 0.031 - uTime * 0.11 ); totalEmissiveRadiance += ${lamp('vec3( 0.02, 0.62, 1.0 )')} * vLit.z * ( 1.0 + 2.2 * smoothstep( 0.82, 0.98, p ) * ( 1.0 - smoothstep( 0.98, 1.0, p ) ) ); }
        else if ( vKind == 7 ) totalEmissiveRadiance += vec3( 1.0, 0.56, 0.12 ) * ( 0.35 + 0.65 * key + edge ) * vLit.z;
        else if ( vLit.x < 0.5 ) totalEmissiveRadiance += vec3( 0.62, 0.9, 1.0 ) * vLit.z;
        else totalEmissiveRadiance += ( vLit.x < 1.5 ? vec3( 1.0, 0.04, 0.02 ) : vLit.x < 2.5 ? vec3( 1.0, 0.5, 0.03 ) : vec3( 0.05, 1.0, 0.3 ) ) * vLit.z * ( abs( floor( mod( uTime / 5.0, 3.0 ) ) - vLit.x + 1.0 ) < 0.5 ? 1.0 : 0.07 ); // traffic lights: one of the three is on
        float awake = flooded( vSpot, vAt.y ); if ( awake < 1.0 ) totalEmissiveRadiance = mix( diffuseColor.rgb * ( cool * 1.2 + vec3( 0.03, 0.035, 0.06 ) ), totalEmissiveRadiance, awake ); // nobody has brought the light back yet
      }`);
  };
  mat.customProgramCacheKey = () => `landmarks-${!!show}`;
  return mat;
}
