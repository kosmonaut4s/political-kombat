import { AdditiveBlending, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { DRUM } from '../../city/worldClock';
import { MIRROR_GLSL } from './FountainLook';
import { fog } from './LifeShape';
import { DUSK_GLSL } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uFine, uStill } from './shared';

const f = (v: number) => v.toFixed(3);
/** Radius of the picture in the paving, and how far the light of the clock gets on the ground. */
export const ROSE = 3.5, LIT = 27;

/** What all lamps of the clock do. `uClock`: seconds since somebody has wound it up; `uBroken`: 1 while it only flickers now and then; `uShow`: how strong the great show is, and its two colours. */
export const LAMPS_GLSL = /* glsl */`
uniform mediump sampler2DArray uFine; uniform float uClock, uBroken, uTime, uStill, uMinute, uAsk, uShow; uniform vec3 uHueA, uHueB, uBeam;
float fieldAt( float a ) { return mod( ( 1.439897 - a ) / 0.2617994, 24.0 ); }
/** how many fields it is from b to a, the shorter way round */
float apart( float a, float b ) { return mod( a - b + 36.0, 24.0 ) - 12.0; }
float luck( float n ) { return fract( sin( n * 12.9898 ) * 43758.547 ); }
/** The lamps behind the edge of the drum go on from Berlin around both sides, each a little too bright at first. */
float gapAt( float field ) {
  float t = uClock - 0.3 - abs( apart( field, 1.0 ) ) * 0.14;
  return smoothstep( 0.0, 0.5, t ) * ( 1.0 + 1.3 * exp( - max( 0.0, t - 0.3 ) * 2.2 ) ) + uBroken * step( 0.72, luck( floor( field + 0.5 ) + 7.0 * floor( uTime * 11.0 ) ) ) * 0.8;
}
float underAt( float a, float r ) { float t = uClock - 1.6 - r * 0.25; return smoothstep( 0.0, 0.8, t ) * ( 1.0 + 0.8 * exp( - max( 0.0, t - 0.5 ) * 2.0 ) ) + uBroken * 0.22 * step( 0.8, luck( floor( a * 1.9 ) + 3.0 * floor( uTime * 7.0 ) ) ); }
/** Each full minute a wave of light runs through the fields, in the great show they chase each other, and the field of a city that somebody asks for stands out. */
vec3 waveAt( float field ) {
  float d = abs( apart( field, 1.0 ) ), w = uMinute * 6.5 - d, wave = exp( - w * w * 0.35 ) + 0.5 * exp( - ( w - 5.0 ) * ( w - 5.0 ) * 0.3 ); wave *= step( uMinute, 5.0 ) * smoothstep( 3.0, 4.0, uClock ) * ( 1.0 - 0.7 * uStill );
  float run = 0.5 + 0.5 * sin( field * 0.7854 - uTime * mix( 5.2, 0.6, uStill ) ), ask = uAsk < 0.0 ? 0.0 : exp( - pow( max( 0.0, abs( apart( field, uAsk ) ) ), 4.0 ) * 4.0 ) * ( 0.75 + 0.25 * sin( uTime * 6.0 ) );
  return vec3( 0.15, 0.95, 1.5 ) * wave * 1.5 + mix( uHueA, uHueB, run ) * uShow * ( 0.35 + run * run ) * 1.5 + vec3( 1.6, 0.85, 0.2 ) * ask * 1.4;
}`;

/** The clock itself, the ring with its hours and the wires with the planets. The sheet has the light of the lamps in the gap in red, of the sky in green, and in blue that of the lamps below and of the earth of light above, each as its root. */
export const metalAndEnamel = (d: Disposer, s: Shared, own: Record<string, { value: unknown }>): ShaderMaterial => d.add(new ShaderMaterial({
  uniforms: { ...fog(), ...s.around, ...own, uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, uHaze: s.uniforms.uHaze, uStill, uFine }, fog: true,
  vertexShader: /* glsl */`
    attribute vec4 color; attribute vec2 uv1; varying vec3 vP, vN, vSpot; varying vec4 vKind; varying vec2 vPic, vLit;
    #include <fog_pars_vertex>
    void main() {
      vec4 at = modelMatrix * vec4( position, 1.0 ); vSpot = at.xyz; vP = mat3( modelMatrix ) * position; vN = mat3( modelMatrix ) * normal; vKind = color; vPic = uv; vLit = uv1;
      vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D uLight, uNames; uniform vec3 uHaze, uFoot; uniform float uHour; varying vec3 vP, vN, vSpot; varying vec4 vKind; varying vec2 vPic, vLit;
    #include <fog_pars_fragment>
    ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${LAMPS_GLSL} ${MIRROR_GLSL}
    /** Rusty enamel, orange in the late morning, red in the afternoon, then over violet to the blue of the night, and over green back to the yellow of the morning. */
    vec3 enamel( float h ) {
      vec3 c = mix( vec3( 0.035, 0.05, 0.26 ), vec3( 0.02, 0.17, 0.15 ), smoothstep( 0.0, 1.5, h ) ); c = mix( c, vec3( 0.05, 0.27, 0.07 ), smoothstep( 1.5, 3.5, h ) ); c = mix( c, vec3( 0.26, 0.38, 0.04 ), smoothstep( 4.0, 6.5, h ) ); c = mix( c, vec3( 0.72, 0.44, 0.03 ), smoothstep( 6.5, 9.0, h ) );
      c = mix( c, vec3( 0.75, 0.24, 0.025 ), smoothstep( 9.0, 11.5, h ) ); c = mix( c, vec3( 0.58, 0.075, 0.025 ), smoothstep( 12.0, 14.0, h ) ); c = mix( c, vec3( 0.34, 0.025, 0.03 ), smoothstep( 15.0, 17.5, h ) ); c = mix( c, vec3( 0.17, 0.025, 0.14 ), smoothstep( 18.0, 20.5, h ) ); return mix( c, vec3( 0.04, 0.045, 0.26 ), smoothstep( 21.0, 23.5, h ) );
    }
    /** A hand from the middle outwards, \`turn\` in rounds from the top. */
    float hand( vec2 p, float turn, float reach, float wide ) { float a = turn * 6.28319; vec2 d = vec2( sin( a ), cos( a ) ); float l = dot( p, d ), o = abs( dot( p, vec2( d.y, - d.x ) ) ), w = fwidth( p.x ) * 1.2; return ( 1.0 - smoothstep( wide - w, wide + w, o ) ) * step( - 0.12, l ) * step( l, reach ); }
    void main() {
      vec3 n = normalize( vN ), v = normalize( cameraPosition - vSpot ), lamps = texture2D( uLight, vLit ).rgb; lamps *= lamps; int kind = int( vKind.r * 7.0 + 0.5 ); float high = vP.y;
      float around = atan( vP.z, vP.x ), field = fieldAt( around ), far = length( vP.xz ), open = lamps.g, worn = vKind.b; bool above = high > ${f(DRUM.top - 0.15)}; vec3 wave = waveAt( field );
      vec2 m = abs( n.y ) > 0.7 ? vP.xz : vec2( around * far, high ); vec4 big = texture( uFine, vec3( m / 2.3, 0.0 ) ), small = texture( uFine, vec3( m / 0.47, 0.0 ) );
      vec3 night = dusk( n, glowAt( uFoot.xz + vP.xz + n.xz * 0.8 ), max( 0.0, high ), open ) * ( 0.25 + 0.75 * open );
      vec3 gap = ( vec3( 1.0, 0.95, 0.82 ) * gapAt( field ) + wave * 0.8 ) * lamps.r * 1.25, low = above ? uBeam * ( lamps.b + 0.25 * open ) : ( vec3( 1.0, 0.92, 0.76 ) * underAt( around, far ) + ( uHueA + uHueB ) * uShow * 0.25 ) * lamps.b * 1.3, all = gap + low + night;
      vec3 r = reflect( - v, n ), c; float edge = pow( max( 0.0, 1.0 - max( 0.0, dot( n, v ) ) ), 5.0 );
      if ( kind == 0 ) {
        // brushed aluminium with the map of the world etched into it; the names are cut through, and behind them there is light
        vec3 metal = vec3( 0.4, 0.41, 0.42 ) * ( 0.9 + 0.1 * texture( uFine, vec3( m.x / 1.3, m.y / 0.31, 0.0 ) ).b + 0.3 * ( big.g - 0.5 ) ) * ( 0.88 + 0.24 * vKind.g ); float gloss = 0.95, cut = 0.0; vec3 inside = vec3( 0.0 );
        if ( vKind.a > 0.5 ) {
          vec3 right = normalize( vec3( n.z, 0.0, - n.x ) ); vec2 t = texture2D( uNames, vPic ).rg, way = vec2( dot( v, right ), v.y ) / max( 0.25, dot( v, n ) ), deep = vec2( - way.x / ( 12.0 * 0.8163 ), way.y / 4.0 );
          float land = smoothstep( 0.4, 0.6, t.g + ( small.b - 0.5 ) * 0.25 ); metal *= mix( 1.0, 0.52, land ); gloss *= mix( 1.0, 0.45, land ); cut = smoothstep( 0.35, 0.65, t.r );
          #ifdef FINE
          float through = smoothstep( 0.3, 0.7, texture2D( uNames, vPic + deep * 0.012 ).r );
          #else
          float through = 1.0;
          #endif
          // the lamps stand near the gap, so whatever is close to it shines most
          float near = exp( - abs( high - ${f((DRUM.gap + DRUM.band) / 2)} ) * 0.75 ), spots = 0.72 + 0.5 * texture( uFine, vec3( ( vPic + deep * 0.3 ) * vec2( 5.0, 1.4 ), 0.0 ) ).r; vec3 lit = ( vec3( 1.7, 1.42, 0.92 ) * gapAt( field ) * 1.15 + wave * 1.9 ) * near * spots; inside = mix( metal * lit * 0.55, lit + 0.012, through );
        }
        // the light in the gap also creeps over the edge
        float creep = exp( - abs( high - ( high > ${f(DRUM.band - 0.05)} ? ${f(DRUM.band)} : ${f(DRUM.gap)} ) ) * 7.0 );
        c = metal * ( night * 1.15 + ( gap + low ) * 1.1 + ( vec3( 1.0, 0.95, 0.82 ) * gapAt( field ) * 0.16 + wave * 0.3 ) * creep + wave * 0.05 + uBeam * 0.03 * max( 0.0, high - 3.0 ) / 2.6 ) + mirrored( r, 3.5 ) * metal * gloss * ( 0.4 + 0.9 * edge ) * ( 0.3 + 0.7 * open );
        c = mix( c, inside, cut );
      } else if ( kind == 3 ) {
        vec3 paint = enamel( vKind.a * 25.0 ) * ( 0.62 + 0.75 * big.r ); float rust = smoothstep( 0.66, 0.86, small.g * 0.7 + 0.3 * big.b ); paint = mix( paint, vec3( 0.09, 0.05, 0.035 ) + paint * 0.25, rust ); paint = mix( paint, vec3( 0.62, 0.55, 0.45 ), smoothstep( 0.93, 0.99, small.a ) * 0.5 );
        c = paint * all * 1.25 + mirrored( r, 2.5 ) * ( 1.0 - rust ) * ( 0.03 + 0.5 * edge ) + ( vec3( 1.0, 0.95, 0.82 ) * gapAt( field ) + wave ) * ( 1.0 - rust ) * 0.05 * smoothstep( 0.28, 0.36, abs( high - ${f((DRUM.gap + DRUM.band) / 2)} ) );
      } else if ( kind == 4 ) {
        // brass that shines where the lamps above and below hit its edges
        vec3 bare = vec3( 1.0, 0.68, 0.27 ) * ( 0.8 + 0.3 * small.r ); float rim = pow( max( 0.0, abs( r.y ) ), 3.0 );
        c = bare * ( gap * ( 0.75 + 1.6 * rim ) + night * 0.5 ) + bare * mirrored( r, 2.0 ) * 0.5 + bare * wave * 0.06;
      } else if ( kind == 5 ) {
        c = vKind.a > 0.5 ? vec3( 1.7, 1.6, 1.36 ) * gapAt( field ) + wave * 1.6 + 0.02 : ( vec3( 1.7, 1.52, 1.2 ) * underAt( around, far ) + mix( uHueA, uHueB, 0.5 + 0.5 * sin( around * 6.0 + uTime * 3.0 ) ) * uShow * 1.4 ) * ( 0.75 + 0.6 * pow( max( 0.0, dot( n, v ) ), 3.0 ) ) + 0.02;
      } else if ( kind == 6 ) {
        // the small clocks on the column: a light face, twelve strokes, two hands
        vec2 p = vPic * 2.0 - 1.0; float l = length( p ), a = atan( p.x, p.y ) / 6.28319, w = fwidth( p.x ), stroke = abs( fract( a * 12.0 + 0.5 ) - 0.5 ) / 12.0 * 6.28319 * l, q = abs( fract( a * 4.0 + 0.5 ) - 0.5 ); float ink = ( 1.0 - smoothstep( 0.022, 0.022 + w * 1.5, stroke ) ) * step( q < 0.1 ? 0.7 : 0.8, l ) * step( l, 0.93 );
        ink = max( ink, max( hand( p, uHour / 12.0, 0.52, 0.05 ), hand( p, fract( uHour ), 0.8, 0.035 ) ) ); ink = max( ink, 1.0 - smoothstep( 0.07, 0.09, l ) );
        c = mix( vec3( 0.75, 0.73, 0.64 ), vec3( 0.015 ), ink ) * ( all + vec3( 1.0, 0.93, 0.75 ) * underAt( around, 1.0 ) * 0.55 ) + mirrored( r, 0.5 ) * ( 0.04 + 0.7 * edge );
      } else if ( kind == 2 ) {
        // plates of light metal around the column, weathered: rain has run down on them
        float seam = abs( fract( around / 6.28319 * 4.0 + 0.3 ) - 0.5 ) * 6.28319 * far / 4.0, joint = min( seam, min( abs( high - 0.72 ), abs( high - 1.38 ) ) ), run = texture( uFine, vec3( around * 1.7, high * 0.07, 0.0 ) ).r; vec3 stone = vec3( 0.33, 0.34, 0.32 ) * ( 0.72 + 0.42 * run ) * ( 0.85 + 0.3 * small.b ); stone *= mix( 0.45, 1.0, smoothstep( 0.003, 0.009 + fwidth( seam ), joint ) ); stone *= mix( 0.6, 1.0, smoothstep( 0.0, 0.35, high ) );
        c = stone * all * 1.1 + mirrored( r, 4.0 ) * ( 0.05 + 0.5 * edge ) * ( 0.3 + 0.7 * open );
      } else {
        bool black = kind == 7, sheets = kind == 1 && vKind.a > 0.5 && ! above; vec3 metal = black ? vec3( 0.055, 0.058, 0.065 ) : vec3( 0.56, 0.57, 0.58 ) * ( 0.8 + 0.3 * small.r ); float gloss = black ? 0.35 : 0.8;
        if ( sheets ) { // the underside is made of long sheets that meet at the column
          float part = abs( fract( field ) - 0.5 ) * 0.2618 * far, ring = abs( far - 1.95 ), line = min( abs( 0.1309 * far - part ), ring ); metal = vec3( 0.36, 0.355, 0.34 ) * ( 0.75 + 0.4 * big.r ) * mix( 0.4, 1.0, smoothstep( 0.004, 0.012 + fwidth( part ), line ) ); gloss = 0.35; all += vec3( 1.0, 0.92, 0.76 ) * underAt( around, far ) * 0.07 + gap;
        }
        c = metal * all * ( worn > 0.5 ? 0.75 : 1.0 ) + mirrored( r, worn > 0.5 ? 0.6 : 3.0 ) * mix( vec3( 1.0 ), metal, 0.6 ) * gloss * ( 0.3 + 0.7 * edge );
        // the balls mirror the earth above them
        if ( above ) c += uBeam * ( black ? 0.05 : 0.4 ) * pow( max( 0.0, r.y ), 6.0 ) * ( worn > 0.5 ? 1.6 : 1.0 );
      }
      gl_FragColor = vec4( c, 1.0 );
      #include <fog_fragment>
    }`,
}));

/** The windrose that is laid into the paving below the clock, and all the light that falls onto the square from it. */
export const rose = (d: Disposer, s: Shared, own: Record<string, { value: unknown }>): ShaderMaterial => d.add(new ShaderMaterial({
  uniforms: { ...own, uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, uStill, uFine }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: 'uniform vec3 uFoot; varying vec2 vP; varying float vFar; varying vec3 vSpot; void main() { vP = position.xz - uFoot.xz; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vFar = - p.z; gl_Position = projectionMatrix * p; }',
  fragmentShader: /* glsl */`uniform vec3 uFoot; uniform float uSpin; varying vec2 vP; varying float vFar; varying vec3 vSpot; ${GLOW_GLSL} ${DUSK_GLSL} ${LAMPS_GLSL}
    /** \`n\` points around the middle, each as long as \`r1\` and as wide as \`w\` where it is widest, at \`r0\` */
    float star( float r, float a, float n, float shift, float r0, float r1, float w, float soft ) { float k = abs( fract( a / 6.28319 * n + shift + 0.5 ) - 0.5 ) / n * 6.28319 * r, wide = w * ( r < r0 ? r / r0 : ( r1 - r ) / ( r1 - r0 ) ); return ( 1.0 - smoothstep( wide - soft, wide + soft, k ) ) * step( r, r1 ); }
    float band( float r, float a, float b, float soft ) { return smoothstep( a - soft, a + soft, r ) * ( 1.0 - smoothstep( b - soft, b + soft, r ) ); }
    void main() {
      float r = length( vP ), a = atan( vP.y, vP.x ), field = fieldAt( a ), soft = max( 0.006, fwidth( r ) * 0.8 ), in_ = 1.0 - smoothstep( ${f(ROSE)} - soft, ${f(ROSE)}, r ); vec3 wave = waveAt( field ); vec3 up = vec3( 0.0, 1.0, 0.0 ), v = normalize( cameraPosition - vSpot );
      vec4 grain = texture( uFine, vec3( vP / 0.55, 0.0 ) ), big = texture( uFine, vec3( vP / 2.6, 0.0 ) );
      float points = max( star( r, a, 8.0, 0.0, 0.62, 2.02, 0.13, soft ), star( r, a, 16.0, 0.5, 0.62, 1.78, 0.06, soft ) ), rings = max( band( r, 2.08, 2.2, soft ), band( r, 3.02, 3.14, soft ) ), seg = band( r, 2.42, 2.86, soft ), part = mod( floor( field + 0.5 ), 2.0 ), split = smoothstep( 0.004, 0.01 + soft, abs( fract( field ) - 0.5 ) * 0.2618 * r );
      vec3 stone = vec3( 0.052, 0.056, 0.066 ); stone = mix( stone, mix( vec3( 0.2, 0.085, 0.07 ), vec3( 0.25, 0.24, 0.22 ), part ), seg * split ); stone = mix( stone, vec3( 0.36, 0.35, 0.32 ), max( points, rings ) ); stone *= ( 0.7 + 0.5 * big.r ) * ( 0.65 + 0.7 * grain.b );
      float wet = 0.35 + 0.65 * smoothstep( 0.35, 0.7, big.g ), lampsBelow = underAt( a, r ), pool = exp( - r * r * 0.1 ) * smoothstep( 0.5, 0.95, r ); vec3 warm = vec3( 1.0, 0.92, 0.76 ) * lampsBelow, lit = warm * pool * 1.5 + ( uHueA + uHueB ) * uShow * 0.35 * pool;
      vec3 c = stone * ( dusk( up, glowAt( uFoot.xz + vP ), 0.0, smoothstep( 0.4, 3.6, r ) ) + lit ) * in_;
      // the stone shines a little: what stands above it is seen in it, more so far away
      vec3 look = reflect( - v, up ); float low = pow( max( 0.0, 1.0 - v.y ), 3.0 ), end = 1.0 - smoothstep( ${f(LIT - 8)}, ${f(LIT)}, r ), dull = 0.5 + 0.6 * grain.a;
      c += warm * wet * in_ * ( 0.03 + 0.25 * low ) * exp( - max( 0.0, r - 0.8 ) * 0.7 );
      // outside of it: the lamps below the drum, and the earth above, whose light wanders over the square
      float out_ = step( ${f(ROSE)}, r ) * dull * end; c += ( warm * 0.16 * exp( - r * r * 0.055 ) + ( gapAt( field ) * vec3( 1.0, 0.95, 0.82 ) * 0.035 + wave * 0.16 ) * exp( - abs( r - 6.0 ) * 0.3 ) ) * out_;
      float turn = a + uSpin, net = smoothstep( 0.86, 1.0, abs( cos( turn * 6.0 ) ) ) * 0.6 + smoothstep( 0.9, 1.0, abs( cos( r * 0.9 ) ) ) * 0.5; c += uBeam * ( 0.035 + 0.045 * net ) * exp( - r * r * 0.0065 ) * dull * end;
      // each full minute a ring runs over the square; in the great show the windrose grows, and its points turn over the whole square like hands
      float go = uMinute * 9.0, ring = exp( - abs( r - go ) * 2.2 ) * step( uMinute, 3.2 ) * smoothstep( 3.0, 4.0, uClock ); c += vec3( 0.12, 0.8, 1.2 ) * ring * 0.5 * end * dull * ( 1.0 - 0.7 * uStill );
      float t = uTime * mix( 0.16, 0.02, uStill ), rays = star( r, a + t, 8.0, 0.0, 4.0, 26.0, 0.8, 0.2 ), thin = star( r, a - t * 1.6, 24.0, 0.0, 5.0, 23.0, 0.22, 0.12 ), beat = 0.7 + 0.3 * sin( r * 1.4 - uTime * mix( 7.0, 0.5, uStill ) );
      c += ( uHueA * rays * beat + uHueB * thin * 0.8 + mix( uHueA, uHueB, 0.5 + 0.5 * sin( r * 0.5 - uTime ) ) * ( band( r, 11.8, 12.1, 0.12 ) + band( r, 19.6, 20.0, 0.15 ) + max( points, rings ) * 1.5 ) ) * uShow * 0.55 * dull * ( 1.0 - smoothstep( 20.0, 26.0, r ) );
      float air = exp( - vFar * vFar * 0.0000044 ); gl_FragColor = vec4( c * air, in_ * air );
    }`,
}));

/** Beams out of the 24 fields, and the light out of the roof that the earth is made of (the last one). */
export const BEAMS = 24;
export const beams = (d: Disposer, s: Shared, own: Record<string, { value: unknown }>): ShaderMaterial => d.add(new ShaderMaterial({
  uniforms: { ...own, uTime: s.uniforms.uTime, uStill, uFine }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2,
  vertexShader: /* glsl */`
    attribute float aN; uniform float uTime, uStill; varying float vOf; varying vec2 vUv; varying vec3 vSide, vV; varying float vFar;
    void main() {
      vOf = aN; vUv = uv; vec3 p = position, n = normal;
      if ( aN < ${BEAMS}.0 - 0.5 ) {
        float a = 1.439897 - aN * 0.2617994, t = uTime * ( 1.0 - 0.9 * uStill ), up = 0.62 + 0.34 * sin( t * 0.9 + aN * 0.7854 ) + 0.12 * sin( t * 2.1 + aN * 2.1 ), turn = 0.22 * sin( t * 0.6 + aN * 0.5236 ), b = a + turn;
        vec3 ahead = vec3( cos( b ) * cos( up ), sin( up ), sin( b ) * cos( up ) ), side = vec3( - sin( b ), 0.0, cos( b ) ), over = cross( side, ahead );
        p = vec3( cos( a ) * 3.0, ${f((DRUM.gap + DRUM.band) / 2)}, sin( a ) * 3.0 ) + side * position.x + ahead * position.y + over * position.z; n = side * normal.x + ahead * normal.y + over * normal.z;
      }
      vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vV = - mv.xyz; vSide = normalMatrix * n; vFar = - mv.z; gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    varying float vOf; varying vec2 vUv; varying vec3 vSide, vV; varying float vFar; uniform float uGain; ${LAMPS_GLSL}
    void main() {
      float f = abs( dot( normalize( vSide ), normalize( vV ) ) ), dust = 0.65 + 0.7 * texture( uFine, vec3( vUv * vec2( 0.8, 2.2 ) + vec2( vOf * 0.37, - uTime * 0.045 ), 0.0 ) ).r; vec3 c;
      if ( vOf < ${BEAMS}.0 - 0.5 ) { float k = mod( vOf, 3.0 ); c = ( k < 1.0 ? uHueA : k < 2.0 ? uHueB : ( uHueA + uHueB ) * 0.5 ) * uShow * pow( max( 0.0, f ), 1.8 ) * pow( max( 0.0, 1.0 - vUv.y ), 1.6 ) * 0.42; }
      else { float ribs = 0.55 + 0.45 * smoothstep( 0.3, 1.0, sin( vUv.x * 150.796 + uTime * 0.5 ) * sin( vUv.x * 87.9646 - uTime * 0.37 ) ); c = uBeam * f * ( 0.1 + 0.32 * exp( - vUv.y * 5.0 ) ) * ribs * ( 1.0 - smoothstep( 0.55, 1.0, vUv.y ) ); }
      gl_FragColor = vec4( c * dust * smoothstep( 1.5, 7.0, vFar ), 1.0 );
    }`,
}));
