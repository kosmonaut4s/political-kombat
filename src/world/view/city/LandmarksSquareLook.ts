import { type CanvasTexture, MeshStandardMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { type Shared, uStill } from './shared';

/** Sandstone, columns, dark figures, old copper, red tiles, glass, light, gold, marble, dark glass, and a row of teeth below a cornice: the order of LOOK in LandmarksShape.ts. */
const COLORS = /* glsl */`const vec3 LM[11] = vec3[11]( vec3( 0.36, 0.3, 0.225 ), vec3( 0.38, 0.325, 0.245 ), vec3( 0.15, 0.125, 0.1 ), vec3( 0.045, 0.125, 0.105 ), vec3( 0.2, 0.062, 0.038 ), vec3( 0.02 ), vec3( 0.0 ), vec3( 0.5, 0.31, 0.08 ), vec3( 0.02 ), vec3( 0.55, 0.53, 0.5 ), vec3( 0.36, 0.3, 0.225 ) );`;

/**
 * The stone of the three great houses on Gendarmenmarkt at night. What a corner is made of comes with it, and so does its light: from which height it shines up,
 * how far and how strong (see Shape). Lamps stand close to the walls, so everything that hangs over is bright from below and the light lies on the wall in
 * cones; columns stand before that light and are dark in front and golden behind. No colours and nothing that moves: churches are places of silence.
 * `show`: only the concert hall between them has a light show. Four pictures take turns and lie on its stone like the light of a projector.
 */
const SHOW = /* glsl */`uniform float uShow, uStill; float roll( vec2 p ){ return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
  vec3 staves( vec2 p, float t ){ // five lines that swing, and notes that run along them
    float y = p.y - 11.6 - 1.5 * sin( p.x * 0.16 + t * 0.5 ), w = fwidth( y ) + 0.02, l = ( 1.0 - smoothstep( 0.06, 0.06 + w, abs( fract( y / 1.05 + 0.5 ) - 0.5 ) * 1.05 ) ) * step( abs( y ), 2.6 ); float x = p.x / 3.4 + t * 0.55, id = floor( x ), at = floor( roll( vec2( id, 3.0 ) ) * 9.0 - 4.0 ) * 0.525;
    vec2 q = vec2( ( fract( x ) - 0.5 ) * 3.4, y - at ); float head = 1.0 - smoothstep( 0.85, 1.0, length( vec2( q.x + q.y * 0.3, q.y * 1.35 ) / 0.62 ) ), stem = step( abs( q.x - 0.5 ), 0.09 ) * step( 0.0, q.y ) * step( q.y, 3.0 ), flag = step( 0.45, roll( vec2( id, 5.0 ) ) ) * step( abs( q.x - 0.95 ), 0.5 ) * step( abs( q.y - 2.8 + ( q.x - 0.5 ) * 0.6 ), 0.2 );
    return vec3( 1.0, 0.62, 0.2 ) * l * 0.8 + mix( vec3( 0.1, 0.8, 1.0 ), vec3( 1.0, 0.2, 0.75 ), roll( vec2( id, 8.0 ) ) ) * max( head, max( stem, flag ) ) * 1.7; }
  vec3 levels( vec2 p, float t ){ // every bay is a bar of an equaliser
    float x = p.x / 1.29, id = floor( x ), high = 5.0 + 23.0 * pow( max( 0.0, 0.5 + 0.25 * sin( t * ( 2.1 + roll( vec2( id, 1.0 ) ) * 2.0 ) + id ) + 0.25 * sin( t * 3.3 + id * 0.7 ) ), 1.6 ) * ( 0.55 + 0.45 * cos( id * 0.21 ) ), on = step( p.y, high ) * step( 0.16, fract( p.y / 0.82 ) ) * step( abs( fract( x ) - 0.5 ), 0.4 );
    return mix( vec3( 0.02, 0.75, 1.0 ), vec3( 1.0, 0.12, 0.6 ), smoothstep( 6.0, 22.0, p.y ) ) * on * ( 0.75 + 1.2 * exp( - max( 0.0, high - p.y ) * 0.9 ) ); }
  vec3 papers( vec2 p, float t ){ // the files that fall on this square lie down on the house as well
    vec3 c = vec3( 0.0 ); for ( float k = 0.0; k < 2.0; k ++ ) { float x = p.x / 3.1 + k * 0.5, id = floor( x ) + k * 40.0, y = p.y / 5.2 + t * ( 0.28 + 0.2 * roll( vec2( id, 2.0 ) ) ) + roll( vec2( id, 4.0 ) ), row = floor( y ), a = sin( t * 0.9 + row * 2.0 + id ) * 0.6; vec2 q = vec2( ( fract( x ) - 0.5 ) * 3.1, ( fract( y ) - 0.5 ) * 5.2 ); q = vec2( cos( a ) * q.x - sin( a ) * q.y, sin( a ) * q.x + cos( a ) * q.y );
      float page = step( abs( q.x ), 0.72 ) * step( abs( q.y ), 1.02 ), text = step( abs( q.x ), 0.52 ) * step( abs( q.y - 0.05 ), 0.75 ) * step( 0.5, fract( q.y / 0.26 ) ), seal = 1.0 - step( 0.2, length( q - vec2( 0.36, -0.72 ) ) ); c = max( c, page * mix( mix( vec3( 1.0, 0.9, 0.72 ), vec3( 0.12, 0.3, 0.5 ), text ), vec3( 1.3, 0.08, 0.1 ), seal ) ); }
    return c * 1.15; }
  vec3 waves( vec3 at, float t ){ float r = length( at - vec3( 24.6, 37.0, -0.25 ) ), w = fract( r / 8.5 - t * 0.3 ); return mix( vec3( 1.0, 0.55, 0.12 ), vec3( 0.5, 0.2, 1.0 ), smoothstep( 6.0, 38.0, r ) ) * pow( max( 0.0, w ), 5.0 ) * 1.9 * exp( - r / 60.0 ); }
  vec3 concert( vec3 at, vec3 n ){
    vec2 p = vec2( at.x > 25.2 || n.x > 0.6 ? - at.z : n.x < -0.6 ? at.z : at.x * sign( n.z ), at.y ); /* the way along the wall, from the left to the right */ float go = uTime * ( 1.0 - uStill ) + 3.0 * uStill, k = go / 15.0, now = mod( floor( k ), 4.0 ), f = fract( k ), t = go; float fade = smoothstep( 0.0, 0.08, f ) * ( 1.0 - smoothstep( 0.92, 1.0, f ) ) * ( 1.0 - uStill ) + uStill;
    return ( now < 0.5 ? staves( p, t ) : now < 1.5 ? levels( p, t ) : now < 2.5 ? papers( p, t ) : waves( at, t ) ) * fade * smoothstep( 4.6, 5.4, at.y ) * step( abs( n.y ), 0.5 ); }`;

export function squareLook(d: Disposer, s: Shared, map: CanvasTexture, show = false): MeshStandardMaterial {
  const mat = d.add(new MeshStandardMaterial({ map, roughness: 0.8 }));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = s.uniforms.uTime; sh.uniforms.uStill = uStill; sh.uniforms.uShow = { value: show ? 1 : 0 }; // one program for all of them
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLook; flat varying int vKind; varying vec3 vLit, vAt, vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vAt = position; vOut = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nflat varying int vKind; varying vec3 vLit, vAt, vOut; float high = 0.0; uniform float uTime; ${COLORS} ${SHOW}`)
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
          if ( vKind == 3 && vOut.y > 0.5 && vOut.y < 0.985 && length( fwidth( vOut ) ) < 0.0001 ) { // a roof: long sheets from the ridge down, folded into a standing seam where they meet, none as old as the next one
            float q = vMapUv.y / 0.62, w = fwidth( q ), id = floor( q ), near = 1.0 - smoothstep( 0.2, 0.6, w ), p = fract( q ) - 0.5, r = vMapUv.x / 2.7 + 0.37 * id, own = fract( sin( dot( vec2( id, floor( r ) ), vec2( 12.99, 78.23 ) ) ) * 437.5 ), crest = 1.0 - smoothstep( 0.04, 0.05 + w, abs( p ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.10, 0.27, 0.23 ), 0.28 * near * own ) * mix( 1.0, 0.92 + 0.16 * own, near ) * ( 1.0 + near * ( 0.7 * crest - 0.4 * step( 0.0, p ) * ( 1.0 - smoothstep( 0.05, 0.24, p ) ) - 0.25 * smoothstep( 0.975, 1.0, fract( r ) ) ) );
          } else if ( vKind == 3 ) { float p = fract( vMapUv.y / 1.1 ), far = 1.0 - smoothstep( 0.2, 0.6, fwidth( vMapUv.y / 1.1 ) ); diffuseColor.rgb *= 1.0 - 0.4 * far * smoothstep( 0.93, 1.0, p ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.12, 0.3, 0.25 ), 0.35 * smoothstep( 0.55, 0.85, runs ) ); }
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
        if ( uShow > 0.5 && vAt.y > 4.9 ) flood *= 0.55; // darker behind the pictures of the show
        if ( wall || vKind == 0 ) flood *= 1.0 + 0.5 * ( dFdx( high ) + dFdy( high ) );
        vec3 cool = vec3( 0.14, 0.2, 0.7 ) * edge * ( 0.6 + 0.4 * n.y ) + vec3( 0.22, 0.07, 0.36 ) * exp( - abs( sky ) * 5.0 ) * 0.3;
        if ( vKind < 5 || vKind > 8 ) totalEmissiveRadiance += diffuseColor.rgb * ( ( vKind == 3 ? vec3( dot( flood, vec3( 0.5 ) ) ) : flood ) + cool * 1.5 );
        if ( uShow > 0.5 && ( vKind < 2 || vKind == 10 || vKind == 5 ) ) totalEmissiveRadiance += concert( vAt, n ) * ( vKind == 5 ? vec3( 0.16 ) : diffuseColor.rgb * 3.6 + 0.12 );
        if ( vKind == 3 ) totalEmissiveRadiance += vec3( 0.015, 0.07, 0.075 ) * edge;
        else if ( vKind == 5 ) { // warm rooms behind small panes, brighter towards the top where the chandeliers hang
          vec2 p = vMapUv / vec2( 0.42, 0.62 ), wider = fwidth( p ) + 0.04; p = smoothstep( 0.475 - wider, vec2( 0.475 ), abs( fract( p ) - 0.5 ) ) * min( vec2( 1.0 ), 0.11 / wider );
          totalEmissiveRadiance += vec3( 1.0, 0.5, 0.15 ) * vLit.z * ( 0.3 + 0.8 * worn ) * ( 0.55 + 0.17 * min( vMapUv.y, 5.0 ) ) * ( 1.0 - 0.82 * max( p.x, p.y ) ); }
        else if ( vKind == 6 || vKind == 8 ) totalEmissiveRadiance += vec3( 1.0, 0.66, 0.32 ) * vLit.z * 1.6;
        else if ( vKind == 7 ) { // the dark sky is mirrored in what looks up, the lit stone and the lamps in what looks down
          vec3 r = inverseTransformDirection( reflect( - e, normal ), viewMatrix ); float lamp = max( 0.0, dot( r, normalize( vec3( from.x, -1.1, from.y ) ) ) );
          totalEmissiveRadiance += vec3( 1.0, 0.62, 0.2 ) * vLit.z * ( mix( vec3( 0.42, 0.3, 0.2 ), vec3( 0.05, 0.06, 0.13 ), smoothstep( -0.35, 0.55, r.y ) ) + 1.5 * pow( max( 0.0, lamp ), 14.0 ) + 0.35 * edge ); }
      }`);
  };
  mat.customProgramCacheKey = () => 'landmarks-square';
  return mat;
}
