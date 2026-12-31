import { type CanvasTexture, MeshStandardMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { Shared } from './shared';

/** Sandstone, columns, dark figures, old copper, red tiles, glass, light, gold, marble, dark glass, and a row of teeth below a cornice: the order of LOOK in LandmarksShape.ts. */
const COLORS = /* glsl */`const vec3 LM[11] = vec3[11]( vec3( 0.36, 0.3, 0.225 ), vec3( 0.38, 0.325, 0.245 ), vec3( 0.15, 0.125, 0.1 ), vec3( 0.045, 0.125, 0.105 ), vec3( 0.2, 0.062, 0.038 ), vec3( 0.02 ), vec3( 0.0 ), vec3( 0.5, 0.31, 0.08 ), vec3( 0.02 ), vec3( 0.55, 0.53, 0.5 ), vec3( 0.36, 0.3, 0.225 ) );`;

/**
 * The stone of the three great houses on Gendarmenmarkt at night. What a corner is made of comes with it, and so does its light: from which height it shines up,
 * how far and how strong (see Shape). Lamps stand close to the walls, so everything that hangs over is bright from below and the light lies on the wall in
 * cones; columns stand before that light and are dark in front and golden behind. No colours and nothing that moves: churches are places of silence.
 */
export function squareLook(d: Disposer, s: Shared, map: CanvasTexture): MeshStandardMaterial {
  const mat = d.add(new MeshStandardMaterial({ map, roughness: 0.8 }));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = s.uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLook; flat varying int vKind; varying vec3 vLit, vAt, vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vAt = position; vOut = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nflat varying int vKind; varying vec3 vLit, vAt, vOut; float high = 0.0; ${COLORS}`)
      .replace('#include <map_fragment>', `
        float worn = texture2D( map, vMapUv * 0.12 ).r, grain = texture2D( map, vMapUv * 0.55 ).r, runs = texture2D( map, vMapUv * vec2( 0.31, 0.021 ) ).r; bool wall = vKind == 0 && abs( vOut.y ) < 0.5;
        diffuseColor.rgb = LM[ vKind ]; if ( vKind < 5 || vKind > 8 ) diffuseColor.rgb *= ( 0.35 + worn ) * ( 0.45 + 0.85 * grain ) * ( 0.55 + 0.85 * runs ); high = grain * 0.35 + worn * 0.3;
        #ifdef FINE
          if ( vKind < 2 && abs( vOut.y ) < 0.5 ) { // courses of stone; on a column only the joints between its drums
            vec2 p = vMapUv / vec2( 1.45, 0.62 ), wide = fwidth( p ); if ( vKind == 1 ) p.y *= 0.3; p.x += 0.5 * mod( floor( p.y ), 2.0 );
            vec2 off = abs( fract( p ) - 0.5 ), cut = smoothstep( 0.5 - vec2( 0.006, 0.014 ) - wide, vec2( 0.5 ), off ) * ( 1.0 - smoothstep( 0.12, 0.4, wide ) ); if ( vKind == 1 ) cut.x = 0.0;
            float block = fract( sin( dot( floor( p ), vec2( 12.99, 78.23 ) ) ) * 437.5 ), joint = max( cut.x, cut.y ); diffuseColor.rgb *= ( 1.0 - ( vKind == 1 ? 0.2 : 0.3 ) * joint ) * ( vKind == 1 ? 1.0 : 0.88 + 0.22 * block ); high -= joint * 0.6;
          }
          if ( vKind == 4 ) { vec2 p = vMapUv / vec2( 0.24, 0.34 ); p.x += 0.5 * mod( floor( p.y ), 2.0 ); float far = 1.0 - smoothstep( 0.2, 0.6, fwidth( p.y ) ); diffuseColor.rgb *= 1.0 - far * ( 0.55 * smoothstep( 0.6, 1.0, fract( p.y ) ) - 0.3 * fract( sin( dot( floor( p ), vec2( 12.99, 78.23 ) ) ) * 437.5 ) + 0.1 ); }
          if ( vKind == 3 ) { float p = fract( vMapUv.y / 1.1 ), far = 1.0 - smoothstep( 0.2, 0.6, fwidth( vMapUv.y / 1.1 ) ); diffuseColor.rgb *= 1.0 - 0.4 * far * smoothstep( 0.93, 1.0, p ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.12, 0.3, 0.25 ), 0.35 * smoothstep( 0.55, 0.85, runs ) ); }
        #endif
        if ( vKind == 10 ) { float w = fwidth( vMapUv.x / 0.52 ), tooth = mix( smoothstep( 0.27 - w, 0.27 + w, abs( fract( vMapUv.x / 0.52 ) - 0.5 ) ), 0.5, smoothstep( 0.3, 0.8, w ) ); diffuseColor.rgb *= 1.0 - 0.8 * tooth; }`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef FINE
          if ( vKind < 5 || vKind > 8 ) { vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx ); float det = dot( sx, r1 ) * faceDirection; vec3 bent = abs( det ) * normal - sign( det ) * ( dFdx( high ) * r1 + dFdy( high ) * r2 ) * 0.035; if ( dot( bent, bent ) > 0.0 ) normal = normalize( bent ); }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind == 3 || vKind == 7 ? 0.4 : vKind == 9 ? 0.45 : mix( 0.55, 0.98, worn );')
      .replace('#include <emissivemap_fragment>', `{
        vec3 n = normalize( vOut ), e = normalize( vViewPosition ), up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); vec2 from = normalize( vAt.xz + 0.0001 );
        float rise = max( 0.0, vAt.y - vLit.x ), edge = pow( 1.0 - saturate( dot( normal, e ) ), 3.0 ), sky = dot( reflect( - e, normal ), up ), below = max( 0.0, - n.y );
        float off = abs( fract( vMapUv.x / 2.35 + 0.5 ) - 0.5 ) * 2.35, wide = 0.42 + rise * 0.17, cone = wall ? exp( - off * off / ( wide * wide ) ) : 0.6;
        float fall = exp( - rise / vLit.y ) + 0.5 * exp( - rise * 5.0 / vLit.y ), behind = max( 0.0, - dot( n.xz, from ) ), lit = 0.3 + 0.7 * cone;
        if ( vKind == 1 ) lit = 0.26 + 1.5 * behind * behind; else if ( vKind == 2 ) lit = 0.35 + 0.5 * behind;
        vec3 flood = vLit.z * ( vec3( 1.0, 0.61, 0.27 ) * lit * fall * ( n.y > 0.5 ? 0.2 : 1.0 ) + vec3( 1.0, 0.52, 0.2 ) * below * 0.85 * exp( - rise / ( vLit.y * 2.5 ) ) );
        if ( wall || vKind == 0 ) flood *= 1.0 + 0.5 * ( dFdx( high ) + dFdy( high ) );
        vec3 cool = vec3( 0.14, 0.2, 0.7 ) * edge * ( 0.6 + 0.4 * n.y ) + vec3( 0.22, 0.07, 0.36 ) * exp( - abs( sky ) * 5.0 ) * 0.3;
        if ( vKind < 5 || vKind > 8 ) totalEmissiveRadiance += diffuseColor.rgb * ( ( vKind == 3 ? vec3( dot( flood, vec3( 0.5 ) ) ) : flood ) + cool * 1.5 );
        if ( vKind == 3 ) totalEmissiveRadiance += vec3( 0.015, 0.07, 0.075 ) * edge;
        else if ( vKind == 5 ) { // warm rooms behind small panes, brighter towards the top where the chandeliers hang
          vec2 p = vMapUv / vec2( 0.42, 0.62 ), wider = fwidth( p ) + 0.04; p = smoothstep( 0.475 - wider, vec2( 0.475 ), abs( fract( p ) - 0.5 ) ) * min( vec2( 1.0 ), 0.11 / wider );
          totalEmissiveRadiance += vec3( 1.0, 0.5, 0.15 ) * vLit.z * ( 0.3 + 0.8 * worn ) * ( 0.55 + 0.17 * min( vMapUv.y, 5.0 ) ) * ( 1.0 - 0.82 * max( p.x, p.y ) ); }
        else if ( vKind == 6 || vKind == 8 ) totalEmissiveRadiance += vec3( 1.0, 0.66, 0.32 ) * vLit.z * 1.6;
        else if ( vKind == 7 ) totalEmissiveRadiance += vec3( 1.0, 0.56, 0.12 ) * ( 0.3 + 0.7 * max( 0.0, dot( n, vec3( 0.42, -0.3, 0.8 ) ) ) + edge ) * vLit.z;
      }`);
  };
  mat.customProgramCacheKey = () => 'landmarks-square';
  return mat;
}
