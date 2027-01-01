import { ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { BASIN, SHELLS } from '../../city/fountain';
import { fog } from './LifeShape';
import { DUSK_GLSL } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uFine, uStill } from './shared';

const f = (v: number) => v.toFixed(3), { inner, yInner } = BASIN;
/** Seconds after the valve was opened: from when each shell has water, one after the other down the spiral, how long both basins take to fill, and when all of it is on. */
export const STARTS = SHELLS.map((_, i) => 0.8 + i * 0.42), FILL = { inner: [2, 9], outer: [5, 12] } as const, FLOWERS_FROM = 9, ALL_ON = 14;

/** For everything that belongs to the fountain: how far it has woken up, what the coloured lamps in the water do, and how light dances that comes through moving water. Places are in metres around the middle. */
export const SPRING_GLSL = /* glsl */`
uniform float uClock, uTime, uStill; uniform mediump sampler2DArray uFine;
/** The lamps below the shells go on from the top to the bottom, each a little too bright at first; those in the water run around both sides of the ring and meet. */
float lampAt( float y ) { float t = uClock - 0.8 - ( 6.3 - clamp( y, ${f(yInner)}, 6.3 ) ) * 1.35; return smoothstep( 0.0, 1.4, t ) * ( 1.0 + 0.9 * exp( - max( 0.0, t - 0.5 ) * 1.6 ) ); }
float seaAt( float a ) { float t = uClock - 7.0 - abs( a ) * 1.1; return smoothstep( 0.0, 1.0, t ) * ( 1.0 + 0.9 * exp( - max( 0.0, t - 0.4 ) * 1.6 ) ); }
vec3 tint( float a ) {
  float t = uTime * mix( 0.16, 0.05, uStill ); vec3 c = mix( vec3( 0.03, 0.62, 0.95 ), vec3( 0.02, 0.85, 0.62 ), 0.5 + 0.5 * sin( a * 3.0 - t * 1.3 ) );
  return mix( c, vec3( 0.95, 0.08, 0.62 ), smoothstep( 0.55, 1.0, 0.5 + 0.5 * sin( a * 2.0 + t ) ) * 0.85 );
}
float dance( vec2 p ) {
  float a = texture( uFine, vec3( p * 0.31 + vec2( 0.021, 0.013 ) * uTime, 0.0 ) ).r, b = texture( uFine, vec3( p.yx * 0.37 - vec2( 0.017, 0.024 ) * uTime, 0.0 ) ).r, c = max( 0.0, 1.0 - abs( a - b ) * 3.2 );
  return c * c * c * c;
}`;
/** The picture on the band is stored as four quarters below each other. \`u\` goes around the ring, seen from outside from left to right, \`v\` upwards. */
export const BAND_GLSL = /* glsl */`
uniform sampler2D uBand;
vec2 bandUv( float u, float v ) { u = fract( u ) * 4.0; float q = min( 3.0, floor( u ) ); return vec2( ( 8.0 + ( u - q ) * 4080.0 ) / 4096.0, ( q * 512.0 + 6.0 + ( 1.0 - clamp( v, 0.0, 1.0 ) ) * 500.0 ) / 2048.0 ); }`;

/** What something that shines shows of the night around it; it needs vP, vSpot, uFoot, uHaze and the light and the picture of the surroundings. */
export const MIRROR_GLSL = /* glsl */`
vec3 mirrored( vec3 r, float soft ) {
  vec3 seen = mix( vec3( 0.05, 0.04, 0.13 ) + uHaze * 0.7, vec3( 0.02, 0.025, 0.07 ), smoothstep( 0.0, 0.6, r.y ) ) + step( r.y, 0.0 ) * glowAt( uFoot.xz + vP.xz + r.xz * 6.0 ) * 0.35;
  #ifdef FINE
  vec4 city = cityIn( vSpot, r, soft ); seen = mix( seen, seen * 0.35 + city.rgb, city.a );
  #endif
  return seen;
}`;

/** All that does not move. The sheet has the light of the lamps below the shells in red, of the sky in green and of the lamps in the water in blue, each as its root. */
export const stoneAndCopper = (d: Disposer, s: Shared, own: Record<string, { value: unknown }>): ShaderMaterial => d.add(new ShaderMaterial({
  uniforms: { ...fog(), ...s.around, ...own, uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, uHaze: s.uniforms.uHaze, uStill, uFine }, fog: true,
  vertexShader: /* glsl */`
    attribute vec4 color; attribute vec2 uv1; uniform vec4 uFit; varying vec3 vP, vN, vSpot; varying vec4 vKind; varying vec2 vPic, vLit;
    #include <fog_pars_vertex>
    void main() {
      vP = position * uFit.w + uFit.xyz; vN = normal; vKind = color; vPic = uv; vLit = uv1; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
      vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D uLight, uBandFine, uDents; uniform vec3 uHaze, uFoot; varying vec3 vP, vN, vSpot; varying vec4 vKind; varying vec2 vPic, vLit;
    #include <fog_pars_fragment>
    ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${SPRING_GLSL} ${BAND_GLSL}
    ${MIRROR_GLSL}
    void main() {
      vec3 n = normalize( vN ), v = normalize( cameraPosition - vSpot ), lamps = texture2D( uLight, vLit ).rgb; lamps *= lamps; int kind = int( vKind.r * 7.0 + 0.5 );
      float around = atan( vP.z, vP.x ), far = length( vP.xz ), open = lamps.g, worn = vKind.b; vec2 m = vLit * 70.74;
      vec4 big = texture( uFine, vec3( m / 2.9, 0.0 ) ), small = texture( uFine, vec3( m / 0.62, 0.0 ) );
      #ifdef FINE
      if ( kind >= 3 && kind != 5 ) { // beaten by hand: the slopes of the dents, in the frame that the sheet has on the surface
        vec2 dent = ( texture2D( uDents, m / 0.9 ).rg * 2.0 - 1.0 ) * ( kind == 3 ? 0.34 : 0.2 ) * ( 1.0 - 0.7 * worn ); vec3 px = dFdx( vSpot ), py = dFdy( vSpot ); vec2 ux = dFdx( vLit ), uy = dFdy( vLit );
        vec3 a = cross( py, n ), b = cross( n, px ), t = a * ux.x + b * uy.x, w = a * ux.y + b * uy.y; float l = inversesqrt( max( 1e-20, max( dot( t, t ), dot( w, w ) ) ) ); n = normalize( n - ( t * dent.x + w * dent.y ) * l );
      }
      #endif
      vec3 night = dusk( n, glowAt( uFoot.xz + vP.xz + n.xz * 0.8 ), max( 0.0, vP.y ), open ) * ( 0.25 + 0.75 * open );
      vec3 gold = vec3( 1.0, 0.66, 0.27 ) * lamps.r * 3.063 * lampAt( vP.y ) * ( 0.72 + 0.75 * dance( vP.xz * 0.9 + vP.y * 0.4 ) );
      float sea = lamps.b * 1.109 * seaAt( around ) * ( 0.8 + 0.5 * dance( vec2( around * ${f(inner)}, vP.y * 1.3 ) ) ); vec3 hue = tint( around );
      vec3 r = reflect( - v, n ), c; float edge = pow( max( 0.0, 1.0 - max( 0.0, dot( n, v ) ) ), 5.0 );
      if ( kind == 5 ) {
        // enamel on steel, two rows of plates
        float u = 1.0 - vPic.x; vec2 at = bandUv( u, vPic.y ), scale = vec2( 4.0 * 4080.0 / 4096.0, -500.0 / 2048.0 ), way = vec2( vPic.x, vPic.y ), dx = dFdx( way ) * scale, dy = dFdy( way ) * scale; vec3 paint = textureGrad( uBand, at, dx, dy ).rgb; float shine = 0.7;
        #ifdef FINE
        vec3 fine = textureGrad( uBandFine, at, dx, dy ).rgb; shine = fine.b; vec3 right = vec3( sin( around ), 0.0, - cos( around ) ); n = normalize( n + right * ( fine.r - 0.502 ) * 1.1 - vec3( 0.0, ( fine.g - 0.502 ) * 1.1, 0.0 ) ); r = reflect( - v, n ); edge = pow( max( 0.0, 1.0 - max( 0.0, dot( n, v ) ) ), 5.0 );
        #endif
        vec3 light = night * 0.9 + ( hue * 0.3 + vec3( 0.7, 0.72, 0.7 ) ) * sea * 0.8 + gold * 0.6; paint *= paint * 0.45 + 0.62;
        c = paint * light + mirrored( r, 2.0 + 3.0 * ( 1.0 - shine ) ) * shine * ( 0.05 + 0.85 * edge ) + hue * sea * shine * ( 0.01 + 0.16 * pow( max( 0.0, 1.0 - abs( n.y + 0.25 ) ), 6.0 ) );
      } else if ( kind < 2 ) {
        vec3 stone; float gloss = 0.55;
        if ( kind == 0 ) { // granite: grains of black and white in grey, laid in blocks, and always wet on its inner side
          vec2 polar = vec2( around * far, n.y > 0.7 ? far : vP.y ); vec4 grain = texture( uFine, vec3( polar / 0.55, 0.0 ) ); stone = vec3( 0.23, 0.225, 0.235 ) * ( 0.75 + 0.5 * big.r ) * ( 0.55 + 0.9 * grain.b ) + vec3( 0.2 ) * smoothstep( 0.82, 0.95, grain.a );
          float block = around / 6.28319 * ( far > ${f(BASIN.seat + 0.02)} ? 36.0 : 30.0 ), gap = abs( fract( block ) - 0.5 ) * 6.28319 * far / 32.0, w = fwidth( block ) * 2.2; stone *= mix( 0.3, 1.0, smoothstep( 0.006, 0.014 + w, 0.098 * far - gap ) );
          float splash = smoothstep( ${f(BASIN.seat)}, ${f(BASIN.pool)}, far ) * smoothstep( 8.0, 12.0, uClock ); stone *= 1.0 - 0.35 * splash; gloss = 0.35 + 0.65 * max( splash, big.g );
        } else { vec2 b = vec2( around * 26.0, vP.y / 0.075 ); b.x += 0.5 * floor( b.y ); vec2 e = abs( fract( b ) - 0.5 ), id = floor( b ); stone = mix( vec3( 0.02, 0.09, 0.22 ), vec3( 0.03, 0.25, 0.3 ), fract( sin( dot( id, vec2( 12.99, 78.23 ) ) ) * 437.5 ) ) * ( 1.0 - 0.6 * smoothstep( 0.42, 0.48, max( e.x, e.y ) ) ); }
        c = stone * ( night + gold + ( hue * 0.8 + 0.2 ) * sea * 1.3 ) + mirrored( r, 4.5 - 2.5 * gloss ) * gloss * ( 0.035 + 0.75 * edge );
      } else if ( vKind.a > 0.1 ) {
        // glass, lit from behind as soon as the water runs
        vec3 glass = vKind.a < 0.3 ? vec3( 1.0, 0.06, 0.04 ) : vKind.a < 0.5 ? vec3( 1.0, 0.48, 0.05 ) : vKind.a < 0.7 ? vec3( 0.05, 0.25, 1.0 ) : vec3( 0.02, 0.8, 0.7 ); float cut = pow( max( 0.0, dot( n, v ) ), 3.0 );
        c = glass * ( night * 0.7 + lampAt( vP.y ) * ( 0.7 + 2.4 * cut + 0.5 * sin( uTime * 0.9 + vKind.g * 40.0 ) * ( 1.0 - uStill ) ) ) + mirrored( r, 1.0 ) * ( 0.06 + 0.9 * edge );
      } else {
        // copper and bronze: bare where water and hands get to it, green where it has been left alone
        float left = kind == 2 ? 0.0 : smoothstep( 0.66, 1.0, big.g * 0.55 + small.r * 0.35 + ( kind == 4 ? 0.1 : 0.0 ) + 0.16 * max( 0.0, n.y ) - 0.3 * worn - 0.1 * open ) * 0.7, run = smoothstep( 0.62, 0.95, texture( uFine, vec3( around * 2.3 + vKind.g, vP.y * 0.09, 0.0 ) ).r );
        vec3 bare = kind == 2 ? vec3( 0.52, 0.53, 0.55 ) : mix( vec3( 0.5, 0.22, 0.1 ), vec3( 0.88, 0.5, 0.26 ), big.r * 0.45 + 0.55 * vKind.g ) * ( kind == 4 ? 0.8 : 1.0 ); bare = mix( bare, bare * vec3( 0.42, 0.36, 0.4 ), run * 0.6 * ( 1.0 - worn ) ); bare += worn * 0.12;
        vec3 verd = mix( vec3( 0.06, 0.26, 0.22 ), vec3( 0.2, 0.5, 0.42 ), small.b ), all = gold + ( hue * 0.75 + 0.15 ) * sea; float rough = mix( 0.25, 0.9, small.a );
        // lamps from below on something that is bent and beaten: a soft half and a half that shines back
        vec3 half_ = bare * ( all * ( 0.42 + 0.95 * pow( max( 0.0, dot( n, v ) ), 1.5 ) ) + night * 0.45 ) + ( bare + ( 1.0 - bare ) * edge ) * mirrored( r, 3.0 + 3.0 * rough ) * 0.6 * ( 0.2 + 0.8 * open );
        c = mix( half_, verd * ( all * 0.9 + night ) + mirrored( r, 5.0 ) * edge * 0.3, left );
      }
      gl_FragColor = vec4( c, 1.0 );
      #include <fog_fragment>
    }`,
}));
