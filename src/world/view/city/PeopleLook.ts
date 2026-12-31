import { BoxGeometry, BufferGeometry, CanvasTexture, Color, CustomBlending, DoubleSide, Float32BufferAttribute, type IUniform, MeshDepthMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RGBADepthPacking, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, type Texture, Vector3, type Vector4 } from 'three';
import { NEON } from '../../city/format';
import { SIDE, WIDE } from './PeopleBake';
import { DUSK_GLSL, fog } from './PropsTrees';
import { uVeil } from './LifeField';
import { GLOW_GLSL, type Shared } from './shared';

/** Seen through a fine grid somebody comes and goes without being see-through. */
const THIN_GLSL = /* glsl */`void thin( float there ) { if ( there < 0.995 && there < fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) + 0.004 ) discard; }`;
/** Light that is laid over what is behind it, and how much of that it takes away: a shadow and a glow in one go. */
const OVER = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

/** Four numbers each: place and heading; two moments of the table, how far between them, and how much this counts next to what they did before; the same for that, and how much of them is there; light of the umbrella and of the telephone; own number, nothing, size, and what is special about them (see styleOf in People.ts). */
export const BODY = ['iAt', 'iNow', 'iWas', 'iLamp', 'iOwn'] as const;

/** The matrix that moves a corner of the skin, out of the table that has been worked out before: what somebody does now, and what is left of what they did. */
const MOVED_GLSL = /* glsl */`
      mat3x4 bone( float row, float b ) {
        ivec2 o = ivec2( mod( row, ${SIDE}.0 ) * ${WIDE}.0 + b * 3.0 + 0.5, floor( row / ${SIDE}.0 ) );
        return mat3x4( texelFetch( uTable, o, 0 ), texelFetch( uTable, o + ivec2( 1, 0 ), 0 ), texelFetch( uTable, o + ivec2( 2, 0 ), 0 ) );
      }
      mat3x4 body( float row ) {
        mat3x4 m = bone( row, skinIndex.x ) * skinWeight.x;
        if ( skinWeight.y > 0.0 ) m += bone( row, skinIndex.y ) * skinWeight.y;
        if ( skinWeight.z > 0.0 ) m += bone( row, skinIndex.z ) * skinWeight.z;
        if ( skinWeight.w > 0.0 ) m += bone( row, skinIndex.w ) * skinWeight.w;
        return m;
      }
      mat3x4 between( vec3 f ) { return body( f.x ) * ( 1.0 - f.z ) + body( f.y ) * f.z; }
      mat3x4 moved() { mat3x4 m = between( iNow.xyz ); return iNow.w < 0.999 ? m * iNow.w + between( iWas.xyz ) * ( 1.0 - iNow.w ) : m; }`;
/**
 * Somebody in the rain between neon signs. The skin is moved with the matrices that have been worked out before. The light is that of AirHero, looked
 * up where they stand: from behind on both sides in the colour of the signs there, which draws the outline, and a weak one from the front for the face.
 * `uUnder`: the light of the lamps below the city, and 1 for whoever is there, where it does not rain.
 */
export function bodyLook({ uniforms: { uTime, uGlow, uCalm, uUnder } }: Shared & { uniforms: { uUnder: IUniform<Vector4> } }, skin: Texture, table: IUniform<Texture>): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...fog(), uTime, uGlow, uVeil, uCalm, uUnder, uTable: table, uSkin: { value: skin } }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`
      ${GLOW_GLSL}
      #include <fog_pars_vertex>
      uniform highp sampler2D uTable; uniform float uCalm;
      attribute vec4 skinIndex, skinWeight, iAt, iNow, iWas, iLamp, iOwn; attribute vec2 aBare;
      varying vec2 vUv, vBare; varying vec3 vN, vEye, vRest; varying float vHigh; flat varying vec3 vGlow, vLeft, vRight, vFront; flat varying vec4 vLamp; flat varying vec2 vOwn, vAhead; flat varying vec4 vStyle;
      ${MOVED_GLSL}
      /** neon keeps its colour; the white light of lamps takes on that of the night, and in the dark there is only that, weakly, and green over a lawn (the same as AirHero.ts) */
      vec3 key( vec2 at, vec2 to, vec3 night ) {
        vec3 g = glowAt( at + to * 4.0 ) + glowAt( at + to * 11.0 ) * 0.9; night = mix( mix( night, vec3( 0.16, 0.42, 0.36 ), 0.6 * ( 1.0 - pavedAt( at ) ) ), vec3( 0.4, 0.46, 0.62 ), uCalm * 0.8 );
        float most = max( max( g.r, g.g ), max( g.b, 1e-4 ) ), power = min( 0.8, sqrt( most ) * 0.6 ), plain = min( g.r, min( g.g, g.b ) ) / most;
        return g / most * power * mix( vec3( 1.0 ), night * 1.25, plain ) * 0.85 + night * ( 0.34 - 0.25 * power );
      }
      void main() {
        mat3x4 m = moved();
        vec3 p = vec4( position, 1.0 ) * m, n = vec4( normal, 0.0 ) * m; float c = cos( iAt.w ), s = sin( iAt.w );
        p *= iOwn.z;
        // dyed hair is green to blue: pink would look like the light of a sign
        vStyle = vec4( ( iOwn.w > 0.5 && iOwn.w < 1.5 ? mix( vec3( 0.12, 0.75, 0.6 ), vec3( 0.2, 0.42, 1.05 ), fract( iOwn.x * 11.0 ) ) : 0.55 + 0.5 * cos( 6.2832 * ( iOwn.x * 11.0 + vec3( 0.0, 0.33, 0.67 ) ) ) ) * ( 1.0 - uCalm ), iOwn.w );
        vec3 at = iAt.xyz + vec3( p.x * c + p.z * s, p.y, p.z * c - p.x * s ); vN = vec3( n.x * c + n.z * s, n.y, n.z * c - n.x * s );
        vEye = cameraPosition - ( modelMatrix * vec4( at, 1.0 ) ).xyz; vHigh = p.y; vRest = position; vUv = uv; vBare = aBare; vOwn = vec2( iOwn.x, iWas.w ); vAhead = vec2( s, c );
        vec2 right = normalize( vec2( viewMatrix[ 0 ][ 0 ], viewMatrix[ 2 ][ 0 ] ) ), deep = vec2( right.y, - right.x ) * 0.35;
        vGlow = glowAt( iAt.xz ); vLamp = vec4( iLamp.rgb * ( 1.0 - uCalm ), iLamp.w );
        vLeft = key( iAt.xz, deep - right, vec3( 0.3, 0.4, 0.62 ) ); vRight = key( iAt.xz, deep + right, vec3( 0.34, 0.3, 0.52 ) ); vFront = key( iAt.xz, - deep * 2.0, vec3( 0.26, 0.27, 0.42 ) );
        vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      ${DUSK_GLSL} ${THIN_GLSL}
      #include <fog_pars_fragment>
      uniform sampler2D uSkin; uniform float uTime; uniform vec4 uUnder;
      varying vec2 vUv, vBare; varying vec3 vN, vEye, vRest; varying float vHigh; flat varying vec3 vGlow, vLeft, vRight, vFront; flat varying vec4 vLamp; flat varying vec2 vOwn, vAhead; flat varying vec4 vStyle;
      float hash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
      /** as bright, but with hardly any colour of its own */
      vec3 plain( vec3 light, float hair ) { return mix( light, vec3( dot( light, vec3( 0.3, 0.55, 0.15 ) ) ), 0.8 * hair ); }
      void main() {
        thin( vOwn.y );
        // hair gets thinner in the smaller pictures of it, and would be gone from afar
        vec4 t = texture2D( uSkin, vUv ); vec2 px = fwidth( vUv ) * vec2( textureSize( uSkin, 0 ) );
        if ( t.a * ( 1.0 + 0.3 * max( 0.0, log2( max( px.x, px.y ) + 1e-4 ) ) ) < 0.5 ) discard;
        vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : - 1.0 ), e = normalize( vEye ), v = mat3( viewMatrix ) * n, w = mat3( viewMatrix ) * e, c = t.rgb;
        // whoever looks alike wears something else: only cloth changes, neither hands and faces nor what looks like skin
        float gr = c.r / max( c.g, 1e-3 ), gb = c.g / max( c.b, 1e-3 ), skin = max( min( 1.0, vBare.x + vBare.y ), smoothstep( 1.15, 1.4, gr ) * ( 1.0 - smoothstep( 2.6, 3.4, gr ) ) * smoothstep( 1.1, 1.3, gb ) * smoothstep( 0.1, 0.22, c.r ) );
        vec3 hue = 0.62 + 0.5 * cos( 6.2832 * ( vOwn.x * 3.0 + vec3( 0.0, 0.33, 0.67 ) ) );
        // strong colours stay: a safety vest is no matter of taste
        float most = max( c.r, max( c.g, c.b ) ), strong = smoothstep( 0.45, 0.85, ( most - min( c.r, min( c.g, c.b ) ) ) / max( most, 1e-3 ) ) * smoothstep( 0.05, 0.2, most );
        c = mix( mix( c, dot( c, vec3( 0.3, 0.55, 0.15 ) ) * hue * 1.5, 0.6 ) * ( 0.6 + 0.8 * fract( vOwn.x * 7.3 ) ), c, max( skin, strong ) );
        // some have dyed their hair: what is dark at the top and the back of a head
        if ( vStyle.w > 0.5 && vStyle.w < 1.5 ) c = mix( c, vStyle.rgb * ( 0.12 + most * 1.6 ), 0.85 * vBare.x * smoothstep( 1.6, 1.68, vRest.y - vRest.z * 0.9 ) * ( 1.0 - smoothstep( 0.2, 0.42, most ) ) );
        // hair: the strands have the lower right of the skin to themselves (tools/people/pack.py), and below them it is painted on the head. Every strand would draw an outline of its own in the colour of the signs, so what falls on it is nearly white and weaker
        float hair = max( step( 0.6667, vUv.x ) * step( 0.5, vUv.y ), vBare.x * smoothstep( 1.6, 1.68, vRest.y - vRest.z * 0.9 ) * ( 1.0 - smoothstep( 0.2, 0.42, most ) * smoothstep( 1.1, 1.3, gr ) ) ), calm = 1.0 - 0.85 * hair;
        // rain lies on whatever looks up, unless there is an umbrella: dark cloth that shines
        float roof = min( 1.0, dot( vLamp.rgb, vec3( 1.0 ) ) * 2.0 ), wet = smoothstep( 0.15, 0.85, n.y ) * ( 1.0 - 0.75 * vBare.x ) * ( 1.0 - 0.8 * roof ) * ( 1.0 - uUnder.a ) * calm, gloss = 0.1 + 0.9 * wet;
        c *= 1.0 - 0.3 * wet;
        float far = length( vEye ), front = dot( n, e ), edge = pow( max( 0.0, 1.0 - max( 0.0, front ) ), 2.2 ) * smoothstep( - 0.12, 0.05, front ), low = smoothstep( 0.0, 0.5, vHigh );
        vec3 light = c * dusk( n, plain( vGlow, hair ), vHigh, 0.35 + 0.65 * low ), cloth = c * 0.62 + 0.016;
        vec3 key[ 3 ] = vec3[ 3 ]( plain( vLeft, hair ), plain( vRight, hair ), plain( vFront, hair ) * ( 1.0 + 0.8 * vBare.x ) ), from[ 3 ] = vec3[ 3 ]( vec3( - 0.74, 0.4, - 0.54 ), vec3( 0.88, 0.16, - 0.45 ), vec3( - 0.4, 0.62, 0.68 ) );
        light += c * uUnder.rgb * ( 0.66 + 0.34 * n.y ) * ( 0.5 + 0.5 * low );
        for ( int i = 0; i < 3; i ++ ) {
          float d = dot( v, from[ i ] ), wide = clamp( d * 0.8 + 0.2, 0.0, 1.0 ), shine = pow( max( 0.0, dot( v, normalize( from[ i ] + w ) ) ), 24.0 + 60.0 * wet );
          light += key[ i ] * ( cloth * wide * wide + ( i < 2 ? edge * smoothstep( 0.0, 0.6, d ) * 0.85 * calm : 0.0 ) + shine * gloss * calm * ( i < 2 ? 0.5 : 0.22 ) );
        }
        // what stands around shows in the wet shoulders
        vec3 r = reflect( - w, v ); light += mix( vLeft, vRight, smoothstep( - 0.5, 0.5, r.x ) ) * wet * ( 0.05 + 0.4 * edge );
        // drops, as long as there is a pixel for each
        vec3 q = vRest * 260.0; float fine = 1.0 - smoothstep( 0.3, 1.0, fwidth( q.x ) + fwidth( q.y ) + fwidth( q.z ) ), drop = step( 0.965, hash( floor( q ) + floor( uTime * 1.3 + hash( floor( q.yzx ) ) * 5.0 ) ) );
        light += ( vLeft + vRight + vGlow * 0.4 ) * drop * fine * wet * wet * ( 1.0 - roof ) * 0.7;
        // the umbrella lights up head and shoulders from above, the telephone the face from below
        light += plain( vLamp.rgb, hair ) * ( 1.0 - 0.4 * hair ) * ( c * 1.1 + 0.05 * edge + 0.02 ) * clamp( n.y * 0.6 + 0.5, 0.0, 1.0 ) * smoothstep( 0.7, 1.75, vHigh );
        vec3 hand = normalize( vec3( vAhead.x, - 0.55, vAhead.y ) );
        light += vec3( 0.42, 0.75, 1.25 ) * vLamp.w * ( c * 1.5 + 0.03 ) * max( 0.0, dot( n, hand ) ) * smoothstep( 1.0, 1.5, vHigh );
        // others wear light: a band across the chest and the hem, or glowing soles
        if ( vStyle.w > 1.5 ) { float h = vRest.y, line = vStyle.w < 2.5 ? ( 1.0 - smoothstep( 0.006, 0.014, abs( h - 1.27 ) ) ) + ( 1.0 - smoothstep( 0.005, 0.012, abs( h - 1.02 ) ) ) : ( 1.0 - smoothstep( 0.03, 0.05, h ) ); light += vStyle.rgb * line * ( 1.0 - vBare.x ) * ( 1.0 - vBare.y ) * 1.5; }
        gl_FragColor = vec4( light, 1.0 );
        #include <fog_fragment>
      }`,
  });
}

/** Somebody as the moon sees them, for the shadow they throw. Who is hardly there yet throws none. */
export function bodyShade(table: IUniform<Texture>): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  m.customProgramCacheKey = () => 'people-shade';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTable = table;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform highp sampler2D uTable; attribute vec4 skinIndex, skinWeight, iAt, iNow, iWas, iOwn;
      ${MOVED_GLSL}`).replace('#include <begin_vertex>', `
      vec3 p = vec4( position, 1.0 ) * moved() * iOwn.z * step( 0.5, iWas.w ); float c = cos( iAt.w ), s = sin( iAt.w );
      vec3 transformed = iAt.xyz + vec3( p.x * c + p.z * s, p.y, p.z * c - p.x * s );`);
  };
  return m;
}
/** Four numbers each: place and how much of it is there; both feet, beside the place; how much each of them is in the air; the light of the umbrella. */
export const SPOT = ['iAt', 'iFeet', 'iRise', 'iLamp'] as const;
const SPREAD = 1.5;
/** What lies on the ground under somebody: a small shadow under each foot, the shade of the body, and the light that falls through an umbrella. */
export function spotLook({ uniforms: { uCalm } }: Shared): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...fog(), uCalm }, ...OVER, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute vec4 iAt, iFeet, iRise, iLamp; varying vec2 vAt; flat varying vec4 vFeet, vLamp; flat varying vec2 vRise; uniform float uCalm;
      void main() {
        // only as large as it has to be: most have no umbrella
        float r = iLamp.r + iLamp.g + iLamp.b > 0.0 ? ${SPREAD.toFixed(1)} : 0.62; vAt = position.xy * r; vFeet = iFeet; vRise = iRise.xy; vLamp = vec4( iLamp.rgb * ( 1.0 - uCalm ), iAt.w );
        vec4 mvPosition = modelViewMatrix * vec4( iAt.x + vAt.x, iAt.y + 0.025, iAt.z + vAt.y, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      varying vec2 vAt; flat varying vec4 vFeet, vLamp; flat varying vec2 vRise;
      float foot( vec2 at, float rise ) { vec2 d = vAt - at; return exp( - dot( d, d ) / ( 0.012 + rise * 0.1 ) ) / ( 1.0 + rise * 14.0 ); }
      void main() {
        float r = length( vAt ), dark = 1.0 - ( 1.0 - 0.8 * foot( vFeet.xy, vRise.x ) ) * ( 1.0 - 0.8 * foot( vFeet.zw, vRise.y ) ) * ( 1.0 - 0.5 * exp( - r * r * 9.0 ) );
        dark *= 1.0 - smoothstep( 0.4, 0.62, r );
        // a ring where the rim is, softened on the way down
        float ring = ( r - 0.62 ) / 0.36, lit = ( exp( - ring * ring ) * 0.5 + 0.28 * exp( - r * r * 1.5 ) ) * ( 1.0 - smoothstep( 0.9, ${SPREAD.toFixed(1)}, r ) );
        float air = 1.0; vec3 c = vLamp.rgb * lit * 0.75;
        #ifdef USE_FOG
        air = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
        #endif
        gl_FragColor = vec4( c * air, dark * air ) * vLamp.w;
      }`,
  });
}
export const spot = (): BufferGeometry => new PlaneGeometry(2, 2);

/** Four numbers each: the fist that holds it, and how much of it is there; how it leans, how it is turned and an own number; its light, and how far it is open. */
export const UMBRELLA = ['iAt', 'iLean', 'iLamp'] as const;
const RIBS = 8, WIDTH = 0.57, TOP = 0.93, DEEP = 0.21;
/** Of thin foil: `aWhere` is the place between the ribs, from 0 to 8, and from the tip to the rim, from 0 to 1; -1 for the stick, whose hook ends below the fist. */
export function umbrella(fine: boolean): BufferGeometry {
  const g = new BufferGeometry(), pos: number[] = [], normal: number[] = [], where: number[] = [], index: number[] = [], rings = fine ? 6 : 3, per = fine ? 3 : 2, round = RIBS * per;
  const stick: readonly (readonly [number, number])[] = [[0, TOP + 0.07], [0, -0.1], [0.012, -0.135], [0.04, -0.15], [0.066, -0.13], [0.07, -0.1]];
  for (const [i, [z, y]] of stick.entries()) for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, r = i ? 0.011 : 0.005; pos.push(Math.cos(a) * r, y, z + Math.sin(a) * r); normal.push(Math.cos(a), 0, Math.sin(a)); where.push(0, -1); if (i) { const o = (i - 1) * 4, l = (k + 1) % 4; index.push(o + k, o + l, o + 4 + k, o + l, o + 4 + l, o + 4 + k); } }
  const first = pos.length / 3;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= round; i++) {
    // between two ribs the foil hangs down a little and does not reach as far out
    const q = j / rings, a = (i / round) * Math.PI * 2, loose = Math.sin(((i % per) / per) * Math.PI) * q, r = WIDTH * Math.sin(q * 1.32) / Math.sin(1.32) * (1 - 0.055 * loose);
    pos.push(Math.sin(a) * r, TOP - DEEP * (q * q * 0.85 + 0.15 * q) - 0.012 * loose, Math.cos(a) * r); normal.push(Math.sin(a) * q * 0.8, 1 - 0.45 * q, Math.cos(a) * q * 0.8); where.push((i / round) * RIBS, q);
    if (j && i) { const o = first + j * (round + 1) + i, u = o - round - 1; index.push(u - 1, o - 1, o, u - 1, o, u); }
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(normal, 3)); g.setAttribute('aWhere', new Float32BufferAttribute(where, 2)); g.setIndex(index);
  return g;
}
export function umbrellaLook({ uniforms: { uTime, uGlow, uCalm } }: Shared): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...fog(), uTime, uGlow, uCalm }, ...OVER, fog: true, side: DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */`
      ${GLOW_GLSL}
      #include <fog_pars_vertex>
      attribute vec2 aWhere; attribute vec4 iAt, iLean, iLamp; uniform float uCalm;
      varying vec2 vWhere; varying vec3 vN, vEye; flat varying vec4 vLamp; flat varying float vSeed; varying vec3 vGlow;
      void main() {
        vec3 up = normalize( vec3( iLean.x, 1.0, iLean.y ) ), a = normalize( cross( up, vec3( sin( iLean.z ), 0.0, cos( iLean.z ) ) ) ), b = cross( a, up );
        // closed the foil hangs down along the stick
        vec3 p = position; float shut = aWhere.y < - 0.5 ? 0.0 : 1.0 - iLamp.w; p.xz *= 1.0 - 0.92 * shut; p.y -= length( position.xz ) * 0.8 * shut;
        mat3 m = mat3( a, up, b ); vec3 at = iAt.xyz + m * p; vN = m * normal; vWhere = aWhere; vSeed = iLean.w; vLamp = vec4( iLamp.rgb * ( 1.0 - uCalm ), iAt.w );
        vGlow = glowAt( at.xz + vN.xz * 5.0 ); vEye = cameraPosition - ( modelMatrix * vec4( at, 1.0 ) ).xyz;
        vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform float uTime; varying vec2 vWhere; varying vec3 vN, vEye; flat varying vec4 vLamp; flat varying float vSeed; varying vec3 vGlow;
      float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      /** never thinner than a pixel, but weaker for it */
      float line( float d, float wide ) { float f = fwidth( d ) + 1e-4, s = max( wide, f * 0.7 ); return ( 1.0 - smoothstep( s * 0.5, s * 1.5, d ) ) * min( 1.0, wide / s ); }
      void main() {
        vec3 n = normalize( vN ), e = normalize( vEye ), c; float a, q = vWhere.y, rim = pow( max( 0.0, 1.0 - abs( dot( n, e ) ) ), 3.0 );
        if ( q < - 0.5 ) { c = vec3( 0.012, 0.013, 0.02 ) + vLamp.rgb * 0.12 + vGlow * 0.08 * rim; a = 1.0; }
        else {
          q = max( q, 0.0 ); float rib = abs( fract( vWhere.x + 0.5 ) - 0.5 ) * q * ${(WIDTH * 0.785).toFixed(3)}, edge = ( 1.0 - q ) * ${WIDTH}, ribs = line( rib, 0.0035 ), tube = line( edge, 0.0065 );
          c = vLamp.rgb * ( 4.6 * tube + 0.75 * exp( - edge * 24.0 ) + ribs * ( 0.45 + 1.1 * q ) + 0.14 * exp( - rib * 60.0 ) + 0.035 + 0.05 * q * q );
          a = 0.05 + 0.3 * ribs + 0.6 * tube + 0.12 * rim;
          // foil: the street shows in it where it is seen from the side
          c += ( vGlow * 0.34 + vec3( 0.03, 0.035, 0.07 ) ) * ( rim + 0.05 );
          #ifdef DETAIL
          // drops that stay and drops that run down between the ribs, each with a tail
          vec2 g = vec2( vWhere.x * floor( 4.0 + q * 12.0 ), q * 28.0 ), id = floor( g ), f = fract( g ) - 0.5; float h = hash( id + vSeed * 91.0 ), near = 1.0 - smoothstep( 0.3, 0.9, fwidth( g.x ) + fwidth( g.y ) );
          float bead = ( 1.0 - smoothstep( 0.1, 0.3, length( f + vec2( h - 0.5, fract( h * 7.0 ) - 0.5 ) * 0.4 ) ) ) * step( 0.62, h );
          float lane = floor( vWhere.x * 4.0 ), l = hash( vec2( lane, vSeed * 57.0 ) ), run = fract( uTime * ( 0.22 + 0.3 * l ) + l * 9.0 ), tail = run * run * 1.15 - q, side = abs( fract( vWhere.x * 4.0 ) - 0.3 - 0.4 * l );
          float streak = ( 1.0 - smoothstep( 0.05, 0.16, side ) ) * ( tail > 0.0 ? exp( - tail * 9.0 ) : 0.0 );
          c += ( vGlow * 0.5 + vLamp.rgb * 0.7 + 0.1 ) * ( bead * near * 0.6 + streak * 0.45 ); a += 0.08 * bead * near;
          #endif
        }
        float air = 1.0;
        #ifdef USE_FOG
        air = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); c += fogColor * a * ( 1.0 / max( air, 0.02 ) - 1.0 );
        #endif
        gl_FragColor = vec4( c * air, min( 1.0, a ) ) * vLamp.w;
      }`,
  });
}

/** Four numbers each: its middle, and how much of it is there; the way the screen looks; its long side. */
export const PHONE = ['iAt', 'iFace', 'iLong'] as const;
export const phone = (): BufferGeometry => new BoxGeometry(0.075, 0.152, 0.009);
/** A telephone: something is written on the screen, and a small light shines at the back. */
export function phoneLook({ uniforms: { uTime } }: Shared): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...fog(), uTime }, fog: true,
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      attribute vec4 iAt, iFace, iLong; varying vec2 vUv; varying float vSide; flat varying vec2 vOwn;
      void main() {
        vec3 x = cross( iLong.xyz, iFace.xyz ), at = iAt.xyz + x * position.x + iLong.xyz * position.y + iFace.xyz * position.z; vUv = uv; vSide = normal.z; vOwn = vec2( iAt.w, iLong.w );
        vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      ${THIN_GLSL}
      #include <fog_pars_fragment>
      uniform float uTime; varying vec2 vUv; varying float vSide; flat varying vec2 vOwn;
      void main() {
        thin( vOwn.x ); vec3 c = vec3( 0.012, 0.013, 0.018 );
        if ( vSide > 0.5 ) {
          // messages from both sides, which move up all the time
          float y = ( 1.0 - vUv.y ) * 9.0 + floor( uTime * 0.4 + vOwn.y * 9.0 ), k = floor( y ), s = fract( sin( k * 12.9898 + vOwn.y * 4.1 ) * 43758.5453 ), wide = 0.3 + 0.45 * s, x = mod( k, 2.0 ) < 0.5 ? vUv.x : 1.0 - vUv.x;
          float bar = step( 0.08, x ) * step( x, 0.08 + wide ) * step( 0.2, fract( y ) ) * step( fract( y ), 0.8 ), frame = step( 0.05, vUv.x ) * step( vUv.x, 0.95 ) * step( 0.025, vUv.y ) * step( vUv.y, 0.975 );
          c = frame * mix( vec3( 0.32, 0.62, 1.1 ), mod( k, 2.0 ) < 0.5 ? vec3( 1.1, 1.3, 1.6 ) : vec3( 0.25, 1.3, 0.75 ), bar ) * 1.15;
        } else if ( vSide < - 0.5 ) c += vec3( 1.6, 1.7, 2.0 ) * ( 1.0 - smoothstep( 0.05, 0.09, length( ( vUv - vec2( 0.78, 0.9 ) ) * vec2( 0.5, 1.0 ) ) ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  });
}

const W = 1024, H = 256, LINE = 104, FONT = "italic 800 84px 'Barlow Condensed', 'Arial Narrow', sans-serif";
/** Splits a text into at most two lines that are as equal as they can be; `wide` measures. */
export function lines(text: string, wide: (s: string) => number, most: number): string[] {
  const words = text.split(' '); if (words.length < 2 || wide(text) <= most * 0.6) return [text];
  const cut = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  return cut.reduce((a, b) => (Math.max(...b.map(wide)) < Math.max(...a.map(wide)) ? b : a));
}
/** What somebody says, as neon writing over their head. There is one sheet for everything that is ever said. */
export class Saying {
  readonly sprite: Sprite; private readonly map: CanvasTexture; private readonly el = document.createElement('canvas'); private text = '';
  constructor() {
    this.el.width = W; this.el.height = H; this.map = new CanvasTexture(this.el); this.map.colorSpace = SRGBColorSpace; this.map.anisotropy = 4;
    this.sprite = new Sprite(new SpriteMaterial({ map: this.map, depthWrite: false, fog: false, transparent: true })); this.sprite.center.set(0.5, 0); this.sprite.visible = false; this.sprite.renderOrder = 14;
  }
  private write(text: string, own: number) {
    const c = this.el.getContext('2d')!, colour = `#${new Color(...NEON[Math.floor(own * 997) % 5]).getHexString()}`; this.text = text;
    c.clearRect(0, 0, W, H); Object.assign(c, { font: FONT, letterSpacing: '4px', textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', shadowColor: colour, shadowBlur: 26, strokeStyle: '#0a0b12', lineWidth: 15, fillStyle: '#eef2ff' });
    const list = lines(text, (s) => c.measureText(s).width, W - 70), fit = Math.min(1, (W - 60) / Math.max(...list.map((s) => c.measureText(s).width)));
    // the last line is always at the lower edge, right over the head
    c.setTransform(fit, 0, 0, fit, W / 2, H - 62 - (list.length - 1) * LINE * fit);
    // the glow lies around a dark edge: without it the bloom makes one bright spot of all letters
    for (const [i, s] of list.entries()) { c.shadowBlur = 26; for (let k = 0; k < 3; k++) c.strokeText(s, 0, i * LINE); c.shadowBlur = 0; c.fillText(s, 0, i * LINE); }
    c.setTransform(1, 0, 0, 1, 0, 0); this.map.needsUpdate = true;
  }
  /** `far`: metres to whoever reads it. From close by it is drawn smaller, or it would fill the picture. */
  show(text: string, own: number, left: number, at: Vector3, far: number) {
    if (text !== this.text) this.write(text, own);
    const k = Math.max(0.34, Math.min(1.5, far / 6)); this.sprite.position.copy(at); this.sprite.scale.set(2.6 * k, (2.6 * k * H) / W, 1);
    this.sprite.material.opacity = Math.min(1, Math.max(0, left * 2.5)); this.sprite.visible = true;
  }
  dispose() { this.map.dispose(); this.sprite.material.dispose(); }
}
