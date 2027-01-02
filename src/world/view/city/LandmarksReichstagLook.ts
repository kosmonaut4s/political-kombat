import { type CanvasTexture, MeshStandardMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { DOME } from '../../city/dome';
import { type Festival, festivalLight } from './LandmarksFestival';
import { LIFE_GLSL, uLife } from './LifeField';
import { AROUND_GLSL, type Shared, uStill } from './shared';
import { SKY_GLSL } from './SkyDome';

/** What the parts of the parliament are made of, on the numbers of LOOK in LandmarksShape.ts. A window carries its width, its height and how bright the room behind it is. */
export const HOUSE_LOOK = { stone: 'stone', shaft: 'shaft', relief: 'relief', metal: 'copper', solar: 'roof', window: 'lamp', line: 'line', rustic: 'gold', lamp: 'white', paving: 'pale', teeth: 'green' } as const;

const COLORS = /* glsl */`const vec3 LM[11] = vec3[11]( vec3( 0.42, 0.365, 0.285 ), vec3( 0.42, 0.37, 0.295 ), vec3( 0.24, 0.21, 0.17 ), vec3( 0.074, 0.066, 0.056 ), vec3( 0.012, 0.02, 0.055 ), vec3( 0.012 ), vec3( 0.0 ), vec3( 0.37, 0.32, 0.25 ), vec3( 0.02 ), vec3( 0.23, 0.2, 0.155 ), vec3( 0.42, 0.365, 0.285 ) );`;

/** A room behind a window: the ray from the eye goes on to its floor, its walls or its lamps. `at` and `size` in metres from the lower left corner of the glass, `way` along the wall, up and inwards. */
const ROOM = /* glsl */`
vec3 room( vec2 at, vec2 size, vec3 way, float own, float light ) {
  float far = size.y > 9.0 ? 13.0 : 4.6; vec3 lo = vec3( -1.1, size.y > 9.0 ? 0.0 : -0.85, 0.0 ), hi = vec3( size.x + 1.1, size.y + 0.4, far ), p = vec3( at, 0.0 ); way += vec3( 1e-4, 1e-4, 1e-3 );
  vec3 t = ( mix( lo, hi, step( 0.0, way ) ) - p ) / way; float k = min( t.z, min( t.x, t.y ) ); vec3 q = p + way * k, c = vec3( 0.52, 0.45, 0.36 );
  vec3 tint = own < 0.5 ? vec3( 1.0, 0.7, 0.4 ) : own < 0.82 ? vec3( 1.0, 0.85, 0.64 ) : vec3( 0.78, 0.9, 1.0 );
  if ( k == t.y ) { vec2 l = abs( fract( vec2( q.x / 1.7 + 0.2, q.z / 1.6 ) ) - 0.5 ); c = way.y > 0.0 ? vec3( 0.7 ) + 3.4 * step( l.x, 0.3 ) * step( l.y, 0.1 ) : vec3( 0.2, 0.14, 0.1 ); }
  else if ( k == t.z ) { // shelves full of files, or a picture on the wall
    vec2 s = vec2( q.x / 0.09, ( q.y + 0.85 ) / 0.42 ); float file = fract( sin( dot( floor( s ), vec2( 12.99, 78.23 ) ) + own * 40.0 ) * 437.5 ), in_ = step( 0.14, fract( s.y ) ) * step( fract( s.y ), 0.4 + 0.5 * file );
    if ( own < 0.6 && far < 9.0 && light < 1.05 ) c = q.y < 1.9 ? mix( vec3( 0.12, 0.075, 0.045 ), mix( vec3( 0.42, 0.34, 0.24 ), file < 0.14 ? vec3( 0.3, 0.08, 0.05 ) : vec3( 0.14, 0.15, 0.16 ), step( file, 0.4 ) ), in_ ) : c;
    else { vec2 b = abs( q.xy - vec2( size.x * 0.5, 1.1 ) ); c = b.x < 0.62 && b.y < 0.42 ? mix( vec3( 0.55, 0.3, 0.12 ), vec3( 0.1, 0.25, 0.4 ), smoothstep( 0.8, 1.4, q.y + 0.3 * sin( q.x * 3.0 ) ) ) : c; } }
  c *= tint * light * ( 1.2 - 0.6 * q.z / far ) * ( k == t.y ? 1.0 : 0.3 + 0.85 * smoothstep( -0.8, hi.y, q.y ) ) * ( 0.65 + 0.6 * fract( own * 5.1 ) );
  float side = min( at.x, size.x - at.x ) / size.x; // half of them have curtains, drawn to the sides
  return fract( own * 3.7 ) < 0.5 && side < 0.2 - 0.05 * at.y / size.y ? vec3( 1.0, 0.76, 0.5 ) * light * ( 0.1 + 0.16 * ( 0.5 + 0.5 * sin( at.x * 44.0 + 2.0 * sin( at.y * 0.7 ) ) ) ) * ( 0.6 + 0.6 * at.y / size.y ) : c;
}`;

/**
 * The stone of the parliament at night. What a corner is made of comes with it, and so does its light: from which height it shines up, how far and how strong (see Shape).
 * Lamps stand to both sides of every pillar, so the light lies on the wall in cones and everything that hangs over is bright from below; what lies on the roof gets the light of the dome.
 * The festival of lights plays on it as on the porch before.
 */
export function parliamentLook(d: Disposer, s: Shared, map: CanvasTexture, festival: Festival): MeshStandardMaterial {
  const mat = d.add(new MeshStandardMaterial({ map, roughness: 0.8 })), city = s.q.detail && !!s.around;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: s.uniforms.uTime, uNow: festival.house, uFest: festival.on, uStill, uLife });
    if (city) { const { uNow, ...rest } = s.around as Record<string, { value: unknown }>; Object.assign(sh.uniforms, rest, { uTown: uNow }); }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLook; flat varying int vKind; varying vec3 vLit, vAt, vOut, vWay, vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vAt = position; vOut = normal; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vWay = ( vec4( vSpot - cameraPosition, 0.0 ) * modelMatrix ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nflat varying int vKind; varying vec3 vLit, vAt, vOut, vSpot; uniform float uTime; float high = 0.0;\n${COLORS}\n${SKY_GLSL}\n${LIFE_GLSL}\n${city ? AROUND_GLSL.replace(/\buNow\b/g, 'uTown') : ''}\n${ROOM}`)
      .replace('#include <uv_pars_fragment>', `#include <uv_pars_fragment>\n${festivalLight(true)}`)
      .replace('#include <map_fragment>', `
        float worn = texture2D( map, vMapUv * 0.12 ).r, grain = texture2D( map, vMapUv * 0.55 ).r, runs = texture2D( map, vMapUv * vec2( 0.31, 0.021 ) ).r; float near = 1.0 - smoothstep( 0.02, 0.11, length( fwidth( vMapUv ) ) ); bool upright = abs( vOut.y ) < 0.5, mineral = vKind < 3 || vKind == 7 || vKind > 8;
        diffuseColor.rgb = LM[ vKind ]; if ( mineral ) diffuseColor.rgb *= ( 0.42 + 0.9 * worn ) * ( 0.5 + 0.78 * mix( 0.62, grain, 0.35 + 0.65 * near ) ) * ( vKind == 9 ? 1.15 : upright ? 0.6 + 0.76 * runs : 1.0 ); high = grain * 0.32 + worn * 0.3;
        #ifdef FINE
          if ( ( vKind < 2 || vKind == 7 ) && upright ) { // courses of stone, on a column only the joints between its drums; at the foot of the house blocks as thick as a cushion
            bool block = vKind == 7; vec2 size = block ? vec2( 1.6, 0.82 ) : vec2( 1.35, 0.6 ), p = vMapUv / size, wide = fwidth( p ); if ( vKind == 1 ) p.y *= 0.3; p.x += 0.5 * mod( floor( p.y ), 2.0 );
            vec2 off = abs( fract( p ) - 0.5 ), cut = smoothstep( 0.5 - ( block ? vec2( 0.03, 0.06 ) : vec2( 0.006, 0.014 ) ) - wide, vec2( 0.5 ), off ) * ( 1.0 - smoothstep( 0.12, 0.4, wide ) ); if ( vKind == 1 ) cut.x = 0.0;
            float own = fract( sin( dot( floor( p ), vec2( 12.99, 78.23 ) ) ) * 437.5 ), joint = max( cut.x, cut.y ); diffuseColor.rgb *= ( 1.0 - ( vKind == 1 ? 0.2 : block ? 0.5 : 0.28 ) * joint ) * ( vKind == 1 ? 1.0 : 1.0 + ( 0.24 * own - 0.12 ) * ( 0.3 + 0.7 * near ) ) * mix( vec3( 1.0 ), own > 0.6 ? vec3( 1.04, 0.97, 0.86 ) : vec3( 0.97, 1.0, 1.02 ), 0.6 * near );
            high -= joint * 0.6; if ( block ) { vec2 e = smoothstep( vec2( 0.5 ), 0.5 - vec2( 0.09, 0.17 ), off ); high += 1.7 * min( e.x, e.y ) * ( 1.0 - smoothstep( 0.05, 0.2, wide.y ) ) + 0.6 * grain; }
          }
          if ( vKind == 9 ) { vec2 p = vMapUv / vec2( 1.5, 0.9 ), wide = fwidth( p ), off = abs( fract( p ) - 0.5 ), cut = smoothstep( 0.5 - vec2( 0.006, 0.01 ) - wide, vec2( 0.5 ), off ) * ( 1.0 - smoothstep( 0.15, 0.6, wide ) ); float own = fract( sin( dot( floor( p ), vec2( 12.99, 78.23 ) ) ) * 437.5 ); diffuseColor.rgb *= ( 1.0 - 0.4 * max( cut.x, cut.y ) ) * ( 0.94 + 0.12 * own ); high = -0.3 * max( cut.x, cut.y ); }
          if ( vKind == 3 && ! upright ) { float p = fract( vMapUv.x / 0.62 ) - 0.5, w = fwidth( vMapUv.x / 0.62 ); diffuseColor.rgb *= 1.0 + ( 0.8 * ( 1.0 - smoothstep( 0.03, 0.05 + w, abs( p ) ) ) - 0.4 * step( 0.0, p ) * ( 1.0 - smoothstep( 0.05, 0.22, p ) ) ) * ( 1.0 - smoothstep( 0.2, 0.6, w ) ); }
        #endif
        if ( vKind == 4 ) { // cells of a solar panel with their fine wires, and the frame round each panel
          vec2 p = vMapUv / 0.166, w = fwidth( p ), a = abs( fract( p ) - 0.5 ), b = abs( fract( vMapUv / vec2( 1.0, 1.66 ) ) - 0.5 ), v = fwidth( vMapUv / vec2( 1.0, 1.66 ) ); vec2 wire = smoothstep( 0.47 - w, vec2( 0.49 ), a ) * ( 1.0 - smoothstep( 0.2, 0.7, w ) ), rim = smoothstep( 0.475 - v, vec2( 0.485 ), b );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.12, 0.14, 0.17 ), 0.5 * max( wire.x, wire.y ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.21, 0.22 ), max( rim.x, rim.y ) * ( 1.0 - smoothstep( 0.2, 0.7, v.x ) ) ); }
        if ( vKind == 10 ) { float w = fwidth( vMapUv.x / 0.56 ), tooth = mix( smoothstep( 0.27 - w, 0.27 + w, abs( fract( vMapUv.x / 0.56 ) - 0.5 ) ), 0.5, smoothstep( 0.3, 0.8, w ) ); diffuseColor.rgb *= 1.0 - 0.8 * tooth; }`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef FINE
          if ( mineral ) { vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx ); float det = dot( sx, r1 ) * faceDirection; vec3 bent = abs( det ) * normal - sign( det ) * ( dFdx( high ) * r1 + dFdy( high ) * r2 ) * 0.04 * near; if ( dot( bent, bent ) > 0.0 ) normal = normalize( bent ); }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind == 3 ? 0.38 : vKind == 4 ? 0.16 : vKind == 5 ? 0.12 : vKind == 9 ? mix( 0.28, 0.7, worn ) : mix( 0.6, 0.98, worn );')
      .replace('#include <emissivemap_fragment>', `{
        vec3 n = normalize( vOut ), e = normalize( vViewPosition ), up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), k = inverseTransformDirection( reflect( - e, normal ), viewMatrix );
        float rise = max( 0.0, vAt.y - vLit.x ), edge = pow( 1.0 - saturate( dot( normal, e ) ), 3.0 ), sky = dot( reflect( - e, normal ), up ), below = max( 0.0, - n.y ), front = vAt.z < 0.0 ? -1.0 : 1.0;
        float off = abs( fract( vMapUv.x / 2.84 ) - 0.5 ) * 2.84, wide = 0.5 + rise * 0.17, cone = ( vKind == 0 || vKind == 7 ) && upright ? exp( - off * off / ( wide * wide ) ) : 0.6;
        float fall = exp( - rise / vLit.y ) + 0.5 * exp( - rise * 5.0 / vLit.y ), lit = 0.36 + 0.64 * cone; if ( vKind == 1 ) lit = 0.72; else if ( vKind == 2 ) lit = 0.6;
        vec3 flood = vLit.z * ( vec3( 1.0, 0.68, 0.36 ) * lit * fall * ( n.y > 0.5 ? 0.18 : 1.0 ) + vec3( 1.0, 0.6, 0.28 ) * below * 0.85 * exp( - rise / ( vLit.y * 2.5 ) ) );
        vec3 cool = vec3( 0.14, 0.2, 0.7 ) * edge * ( 0.6 + 0.4 * n.y ) + vec3( 0.22, 0.07, 0.36 ) * exp( - abs( sky ) * 5.0 ) * 0.3;
        // the dome stands in the middle and shines on everything around it that looks its way
        float l = length( vAt.xz ); flood += vec3( 1.0, 0.9, 0.74 ) * step( ${(DOME.y - 0.2).toFixed(1)}, vAt.y ) * exp( - max( 0.0, l - ${DOME.r.toFixed(1)} ) * 0.045 ) * ( 2.6 * max( 0.0, n.y ) + 1.7 * max( 0.0, dot( n.xz, - vAt.xz ) / max( l, 1.0 ) ) );
        Show show = Show( vec3( 0.0 ), vec3( 0.0 ), 1.0 ); if ( uFest > 0.001 ) { // the festival belongs to the porch, the wings only get a breath of its colours and keep their warm lamps
          show = festival( n, front, edge ); float stage = step( 40.5, vAt.z ) * ( 1.0 - smoothstep( 16.4, 17.4, abs( vAt.x ) ) ); show.light *= mix( 0.3, 0.8, stage ); show.keep = max( show.keep, mix( 0.88, 0.4, stage ) ); }
        flood *= show.keep;
        if ( mineral ) { flood *= 1.0 + 0.6 * near * clamp( dFdx( high ) + dFdy( high ), -0.7, 0.7 ); totalEmissiveRadiance += diffuseColor.rgb * ( flood + cool * 0.8 ) + mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.4 ) ) ), 0.7 ) * show.light + ( vKind < 3 ? show.own : vec3( 0.0 ) ); }
        if ( vKind == 9 ) totalEmissiveRadiance += skyAt( k ) * ( 0.025 + 0.5 * edge ) * ( 1.1 - worn ); // wet slabs
        else if ( vKind == 3 ) totalEmissiveRadiance += diffuseColor.rgb * flood + skyAt( k ) * ( 0.03 + 0.4 * edge );
        else if ( vKind == 4 ) totalEmissiveRadiance += diffuseColor.rgb * flood + skyAt( k ) * ( 0.16 + 0.75 * edge ) + vec3( 0.0, 0.012, 0.03 );
        else if ( vKind == 6 ) totalEmissiveRadiance += ( uFest > 0.001 ? mix( vec3( 1.0, 0.72, 0.4 ), max( show.own, vec3( 0.02 ) ), uFest ) : vec3( 1.0, 0.72, 0.4 ) ) * vLit.z;
        else if ( vKind == 8 ) totalEmissiveRadiance += vec3( 1.0, 0.8, 0.52 ) * vLit.z * 1.8;
        else if ( vKind == 5 ) {
          vec2 size = vLit.xy, grid = max( vec2( 1.0 ), floor( size / vec2( size.y > 9.0 ? 1.9 : 1.25, size.y > 9.0 ? 2.2 : 1.6 ) + 0.4 ) ), p = vMapUv / size * grid, px = fwidth( p ) + 1e-4, rim = ( 0.5 - abs( fract( p ) - 0.5 ) ) * size / grid, soft = px * size / grid;
          vec2 bar = ( 1.0 - smoothstep( vec2( 0.045 ), 0.045 + soft, rim ) ) * min( vec2( 1.0 ), 0.09 / soft ); float steel = max( bar.x, bar.y );
          vec3 along = vec3( n.z, 0.0, - n.x ), way = vec3( dot( vWay, along ), vWay.y, max( 0.02 * length( vWay ), - dot( vWay, n ) ) ); float middle = floor( dot( vAt, along ) - vMapUv.x + size.x * 0.5 + 0.5 ), own = fract( sin( middle * 12.99 + floor( vAt.y - vMapUv.y + 0.5 ) * 78.23 + n.x * 3.0 + n.z * 7.0 ) * 437.5 );
          #ifdef FINE
            vec3 c = room( vMapUv, size, normalize( way ), own, vLit.z ) * ( 1.15 + 0.75 * smoothstep( 40.0, 160.0, length( vWay ) ) ); float down = ( fract( own * 7.3 ) - 0.55 ) * 1.6; // some have their blinds half down
            if ( size.y < 9.0 && vMapUv.y / size.y > 1.0 - down ) c = vec3( 1.0, 0.78, 0.5 ) * vLit.z * ( 0.3 + 0.16 * smoothstep( 0.2, 0.5, abs( fract( vMapUv.y / 0.09 ) - 0.5 ) ) );
            vec2 pane = floor( p ); vec3 bent = normalize( normal + ( vec3( fract( sin( dot( pane, vec2( 7.1, 3.7 ) ) + own * 90.0 ) * 91.3 ), fract( sin( dot( pane, vec2( 2.9, 8.3 ) ) + own * 50.0 ) * 73.1 ), 0.5 ) - 0.5 ) * 0.03 ), r = inverseTransformDirection( reflect( - e, bent ), viewMatrix ), seen = skyAt( r ) * 1.6;
            ${city ? 'vec4 town = cityIn( vSpot, r, 1.0 ); seen = mix( seen, town.rgb * 1.5, town.a );' : ''}
            float f = 0.07 + 0.93 * pow( 1.0 - saturate( dot( bent, e ) ), 5.0 ); c = c * ( 1.0 - f ) + seen * f;
          #else
            vec3 c = ( own < 0.5 ? vec3( 1.0, 0.6, 0.28 ) : vec3( 1.0, 0.78, 0.5 ) ) * vLit.z * ( 0.35 + 0.3 * vMapUv.y / size.y ) + skyAt( k ) * ( 0.08 + 0.7 * edge );
          #endif
          totalEmissiveRadiance += mix( c, vec3( 0.03, 0.032, 0.035 ) + vec3( 0.12, 0.08, 0.045 ) * vLit.z, steel * 0.92 );
        }
        // where nobody has brought the light back there is only the night on it, and its windows are black glass
        float awake = flooded( vec2( min( vSpot.x, -200.0 ), vSpot.z ), vAt.y ) /* its back stands beyond the district */; if ( awake < 1.0 ) totalEmissiveRadiance = mix( vKind == 5 || vKind == 3 || vKind == 4 ? skyAt( k ) * ( 0.05 + 0.6 * edge ) : mineral ? diffuseColor.rgb * ( cool * 0.8 + vec3( 0.03, 0.035, 0.06 ) ) : vec3( 0.0 ), totalEmissiveRadiance, awake );
      }`);
  };
  mat.customProgramCacheKey = () => `landmarks-parliament-${city}`;
  return mat;
}
