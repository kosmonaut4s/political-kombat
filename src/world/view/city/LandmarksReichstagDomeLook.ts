import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { DOME } from '../../city/dome';
import { REICHSTAG } from '../../city/places';
import { DOME_LOOK } from './LandmarksReichstagDome';
import { LOOK } from './LandmarksShape';
import { LIFE_GLSL, uLife } from './LifeField';
import { AROUND_GLSL, type Shared } from './shared';
import { SKY_GLSL } from './SkyDome';

const f = (v: number) => v.toFixed(4), is = (k: keyof typeof DOME_LOOK) => `vKind == ${LOOK[DOME_LOOK[k]]}`, { y: Y, high, r, bend, open, turns, start, climb, wide, deck, ring, ribs } = DOME, UP = Y + 0.08 + climb;
/** Shape of the glass and of the ramps for a shader, the same as in dome.ts. */
const PLAN = /* glsl */`
const float TAU = 6.2831853, Y = ${f(Y)}, UP = ${f(UP)};
float domeAt( float y ) { return ${f(r)} * sqrt( max( 0.0, 1.0 - pow( max( 0.0, ( y - Y ) * ${f(open / high)} ), ${f(bend)} ) ) ); }
float rampOut( float y ) { return min( domeAt( y ) - 1.2, domeAt( y + 2.1 ) - 0.55 ); }`;

/** What is left of all that light where nobody has brought it back. Everything stands on one house. */
const AWAKE = /* glsl */`${LIFE_GLSL}
float awakeAt( float y ) { return mix( 0.035, 1.0, flooded( vec2( ${f(REICHSTAG.x)}, ${f(REICHSTAG.z)} ), y ) ); }`;

/** The light in there at night: the chamber shines up through the glass floor, the mirrors of the cone throw it outwards, and small lamps stand along the ramps. */
const INSIDE = /* glsl */`
vec3 inside( vec3 p, vec3 n ) {
  vec3 d = vec3( 0.0, Y - 1.0, 0.0 ) - p; float l = dot( d, d ), far = max( 0.1, length( p.xz ) ), up = max( 0.0, p.y - Y ); vec2 axis = - p.xz / far;
  float beam = max( 0.0, dot( n, d ) ) * inversesqrt( l ), cone = max( 0.0, dot( n.xz, axis ) ) * smoothstep( Y - 1.0, Y + 5.0, p.y ), room = smoothstep( ${f(r + 0.6)}, ${f(r - 1)}, far );
  return room * ( vec3( 1.0, 0.86, 0.66 ) * ( beam * 260.0 / ( l + 95.0 ) + 0.95 * max( 0.0, - n.y ) * exp( - up * 0.085 ) ) + vec3( 0.88, 0.95, 1.0 ) * cone * 0.95 / ( 1.0 + far * 0.045 ) + vec3( 1.0, 0.88, 0.72 ) * ( max( 0.0, n.y ) * ( 0.2 + 0.75 * exp( - max( 0.0, far - ${f(ring)} ) * 0.16 - up * 0.3 ) ) + 0.1 ) );
}
/** a direction of the house in the world */
vec3 world( vec3 v ) { const float c = ${f(Math.cos(REICHSTAG.turn))}, s = ${f(Math.sin(REICHSTAG.turn))}; return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }
float line( float x, float w, float soft ) { float d = abs( fract( x + 0.5 ) - 0.5 ); return 1.0 - smoothstep( w, w + soft, d ); }`;

const NIGHT = /* glsl */`${SKY_GLSL}
/** the night outside as polished things show it: darker and with less colour than the sky itself, and the lamps of the city along its edge */
vec3 night( vec3 k ) { vec3 c = skyAt( k ); float w = atan( k.z, k.x ), edge = exp( - k.y * k.y * 420.0 ) * pow( max( 0.0, 0.5 + 0.5 * sin( w * 61.0 ) * sin( w * 23.0 ) ), 3.0 ); return mix( c, vec3( dot( c, vec3( 0.3, 0.5, 0.2 ) ) ), 0.45 ) + vec3( 1.0, 0.6, 0.28 ) * edge * 0.5; }`;

/** Steel, ramps, floor and mirrors. What is seen in a mirror is worked out from the plan: the floor, the two ramps, the ribs, and the night behind them. */
export function domeLook(d: Disposer, s: Shared): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime, uLife }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`attribute vec4 aLook; flat varying int vKind; flat varying vec3 vLit; varying vec3 vN, vAt, vEye; varying vec2 vM; uniform float uTime;
      #include <fog_pars_vertex>
      void main() {
        vKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vM = uv; vec3 p = position, n = normal;
        // the sun shield goes round once in half an hour, as it follows the sun by day
        if ( ${is('shade')} || ( ${is('steel')} && aLook.y > 2.5 ) ) { float w = 2.2 + uTime * 0.0035, c = cos( w ), q = sin( w ); p.xz = vec2( p.x * c - p.z * q, p.x * q + p.z * c ); n.xz = vec2( n.x * c - n.z * q, n.x * q + n.z * c ); }
        vAt = p; vN = n; vec4 at = modelMatrix * vec4( p, 1.0 ), mvPosition = viewMatrix * at; vEye = ( cameraPosition - at.xyz ) * mat3( modelMatrix ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`flat varying int vKind; flat varying vec3 vLit; varying vec3 vN, vAt, vEye; varying vec2 vM; uniform float uTime;
      #include <fog_pars_fragment>
      ${NIGHT} ${PLAN} ${INSIDE} ${AWAKE}
      float dice( vec2 p ) { return fract( sin( dot( p, vec2( 12.99, 78.23 ) ) ) * 437.5 ); }
      vec3 paved( vec2 p, float soft ) { vec2 q = p / 0.9, g = 0.5 - abs( fract( q ) - 0.5 ); return vec3( 0.62, 0.56, 0.47 ) * ( 0.9 + 0.16 * dice( floor( q ) ) ) * ( 1.0 - 0.4 * ( 1.0 - smoothstep( 0.012, 0.02 + soft, min( g.x, g.y ) ) ) / ( 1.0 + soft * 12.0 ) ); }
      /** the glass over the chamber: beams that run to the middle, and the bright hall below */
      vec3 chamber( float w, float r, float soft ) { float beam = max( line( w * 24.0, 0.06, 0.03 + soft * 4.0 / max( r, 1.0 ) ), line( r / 1.35, 0.05, 0.03 + soft ) ); return mix( vec3( 1.0, 0.9, 0.74 ) * ( 0.75 + 0.4 * dice( vec2( floor( w * 24.0 ), floor( r / 1.35 ) ) ) ), vec3( 0.05, 0.055, 0.065 ), beam * 0.9 ); }
      vec3 seen( vec3 p, vec3 r, float soft ) {
        float a = dot( r.xz, r.xz ) + 1e-4, b = dot( p.xz, r.xz ), t = ( - b + sqrt( max( 0.0, b * b - a * ( dot( p.xz, p.xz ) - 240.0 ) ) ) ) / a, down = r.y < -1e-3 ? ( Y - p.y ) / r.y : 1e4; vec3 q = p + r * min( t, down );
        if ( down < t ) { float l = length( q.xz ); return l < ${f(ring - 0.4)} ? chamber( atan( q.z, q.x ) / TAU, l, soft ) * 1.3 : paved( q.xz, soft * 2.0 ) * inside( q, vec3( 0.0, 1.0, 0.0 ) ) * 1.3; }
        float w = atan( q.z, q.x ), h = ( q.y - Y - 0.08 ) / ${f(climb)}, way = fract( ( w - ${f(start)} ) / TAU * 2.0 - h * ${f(turns * 2)} + 0.5 ) - 0.5, tall = ${f(climb / turns / 2)}; way *= tall; // metres above (-) or below (+) the nearest ramp
        vec3 c = night( world( r ) ); float rib = line( w * ${f(ribs / (Math.PI * 2))} + 0.5, 0.03, 0.02 + soft ), bar = line( ( q.y - Y ) / 1.5, 0.03, 0.02 + soft ); c = mix( c, vec3( 0.3, 0.3, 0.31 ), max( rib, bar ) * 0.8 );
        if ( h > 0.0 && h < 1.05 ) { float e = 0.05 + soft, band = smoothstep( - 0.3 - e, - 0.3, way ) * ( 1.0 - smoothstep( 0.12, 0.12 + e, way ) ), rails = 0.35 * smoothstep( - 1.1 - e, - 1.1, way ) * ( 1.0 - smoothstep( - 0.3, - 0.3 + e, way ) ); c = mix( c, vec3( 0.3, 0.33, 0.35 ), rails ); c = mix( c, inside( q, normalize( vec3( - q.x, - 7.0, - q.z ) ) ) * vec3( 0.95, 0.92, 0.86 ), band ); }
        return c;
      }
      void main() {
        vec3 v = normalize( vEye ), n = normalize( vN ); if ( dot( n, v ) < 0.0 ) n = - n; float wide = length( fwidth( vAt ) ), rim = pow( max( 0.0, 1.0 - max( 0.0, dot( n, v ) ) ), 5.0 ), r = length( vAt.xz ); vec3 c;
        if ( ${is('mirror')} ) { // each one hangs a little differently
          vec3 m = normalize( n + ( vec3( dice( vLit.xy ), dice( vLit.yx + 3.1 ), dice( vLit.xy + 7.7 ) ) - 0.5 ) * 0.045 ), k = reflect( - v, m ); c = seen( vAt + m * 0.05, k, min( 0.5, wide * 0.8 ) ) * ( 0.86 + 0.14 * rim ) + vec3( 1.0, 0.88, 0.7 ) * 0.9 * pow( max( 0.0, dot( k, normalize( vec3( 0.0, Y - 2.0, 0.0 ) - vAt ) ) ), 60.0 ); }
        else if ( ${is('lamp')} ) c = mix( vec3( 1.0, 0.83, 0.6 ), vec3( 0.8, 0.92, 1.0 ), step( vLit.x, 1.5 ) ) * vLit.z * 2.2;
        else if ( ${is('chamber')} ) c = chamber( vM.x, vM.y, wide ) * 1.25 + skyAt( world( reflect( - v, n ) ) ) * ( 0.06 + rim );
        else if ( ${is('board')} ) { float k = fract( vM.x / 1.5 ), at = floor( vM.x / 1.5 ), text = step( 0.4, k ) * step( k, 0.92 ) * step( 0.5, fract( vM.y * 9.0 ) ) * step( fract( vM.y * 9.0 ), 0.82 ) * step( k, 0.55 + 0.36 * dice( vec2( at, floor( vM.y * 9.0 ) ) ) ), photo = step( 0.06, k ) * step( k, 0.35 ) * step( 0.18, vM.y ) * step( vM.y, 0.84 ); c = vec3( 0.75, 0.8, 0.84 ) * 0.55; c = mix( c, vec3( 0.12, 0.13, 0.16 ), text * ( 1.0 - smoothstep( 0.02, 0.09, wide ) ) * 0.8 ); c = mix( c, mix( vec3( 0.16, 0.12, 0.09 ), vec3( 0.55, 0.5, 0.42 ), dice( floor( vec2( k * 60.0, vM.y * 18.0 ) ) + at ) * 0.5 + 0.5 * vM.y ), photo ); }
        else if ( ${is('dark')} ) c = vec3( 0.012, 0.013, 0.016 ) + vec3( 0.03 ) * line( r / 0.12, 0.2, 0.1 + wide * 4.0 ) * step( ${f(r - 0.3)}, r );
        else {
          vec3 base = ${is('floor')} ? ( vLit.x > 0.5 ? vec3( 0.5, 0.49, 0.47 ) * ( 0.95 + 0.1 * dice( floor( vAt.xz * 40.0 ) ) ) : paved( vAt.xz, wide ) ) : ${is('white')} ? vec3( 0.86, 0.83, 0.77 ) : ${is('shade')} ? vec3( 0.62, 0.66, 0.7 ) : vec3( 0.42, 0.43, 0.45 );
          vec3 light = inside( vAt, n ); float gloss = ${is('floor')} ? 0.05 : ${is('white')} ? 0.07 : 0.2;
          // the lamps below the handrails make pools of light on the ramps
          if ( ${is('floor')} && vLit.x > 0.5 && r > ${f(deck)} ) light += vec3( 1.0, 0.8, 0.55 ) * 0.34 * ( 0.5 + 0.5 * exp( - 8.0 * abs( abs( vM.y - 0.5 ) - 0.5 ) ) );
          if ( r > ${f(ring)} && vAt.y < Y + 0.3 ) { float h = Y + 3.9 - vAt.y; light *= r > ${f(r)} ? 1.0 : 0.72 + 0.28 * smoothstep( ${f(r - 0.8)}, ${f(r - 3.4)}, r ); if ( r > ${f(r - 0.2)} ) light += vec3( 1.0, 0.88, 0.7 ) * 0.5 * exp( ( ${f(r)} - r ) * 0.55 ); }
          c = base * light + ( night( world( reflect( - v, n ) ) ) + inside( vAt, reflect( - v, n ) ) * 0.5 ) * ( gloss + 0.6 * rim ) + base * hazeAt( world( n ) ) * ( ${is('steel')} ? 0.08 : 0.2 );
        }
        gl_FragColor = vec4( c * awakeAt( vAt.y ), 1.0 );
        #include <fog_fragment>
      }`,
  }));
}

/** The visitors: they walk up one ramp and down the other, or stand at a rail and look. */
export function guestLook(d: Disposer, s: Shared): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime, uLife }, fog: true,
    vertexShader: /* glsl */`attribute vec4 aWay, aAt; varying vec3 vN, vAt, vC; uniform float uTime;
      #include <fog_pars_vertex>
      ${PLAN}
      float dice( float v ) { return fract( sin( v * 91.7 ) * 437.5 ); }
      void main() {
        vec3 p = position, n = normal, at = aAt.xyz; float turn = aAt.w, own = aWay.w, size = 0.93 + 0.14 * dice( own );
        if ( aWay.y != 0.0 ) {
          float which = floor( aWay.x ), t = fract( aWay.x + uTime * aWay.y / 190.0 ), y = Y + 0.08 + ${f(climb)} * t, w = ${f(start)} + which * 3.14159265 + t * ${f(turns * Math.PI * 2)}, r = rampOut( y ) - ${f(wide)} * ( 1.0 - aWay.z ), pace = uTime * 5.2 + own * 40.0, high = p.y;
          at = vec3( r * cos( w ), y, r * sin( w ) ); turn = aWay.y > 0.0 ? - w : 3.14159265 - w; size *= smoothstep( 0.0, 0.004, t ) * ( 1.0 - smoothstep( 0.996, 1.0, t ) );
          // arms against legs, and the body rises with every step
          p.z += sign( p.x ) * sin( pace ) * ( abs( p.x ) > 0.17 && high > 0.8 ? - ( 1.42 - min( high, 1.42 ) ) * 0.5 : ( 0.86 - min( high, 0.86 ) ) * 0.46 ); p.y += 0.025 * abs( cos( pace ) );
        } else { float idle = uTime * 0.5 + own * 30.0; p.x += sin( idle ) * 0.02 * p.y; turn += sin( idle * 0.37 ) * 0.25; }
        float c = cos( turn ), q = sin( turn ); p = vec3( p.x * c + p.z * q, p.y, p.z * c - p.x * q ) * size; vN = vec3( n.x * c + n.z * q, n.y, n.z * c - n.x * q ); vAt = at + p;
        float hue = dice( own + 1.3 ); vec3 coat = hue < 0.2 ? vec3( 0.55, 0.06, 0.07 ) : hue < 0.36 ? vec3( 0.75, 0.5, 0.08 ) : hue < 0.52 ? vec3( 0.06, 0.24, 0.5 ) : hue < 0.66 ? vec3( 0.65, 0.63, 0.6 ) : hue < 0.8 ? vec3( 0.07, 0.3, 0.22 ) : vec3( 0.06, 0.06, 0.08 );
        vec3 skin = mix( vec3( 0.62, 0.4, 0.29 ), vec3( 0.22, 0.12, 0.08 ), dice( own + 5.7 ) ), hair = mix( vec3( 0.03, 0.02, 0.018 ), vec3( 0.3, 0.2, 0.1 ), dice( own + 8.1 ) );
        vC = position.y < 0.12 ? vec3( 0.03 ) : position.y < 0.86 && abs( position.x ) < 0.2 ? mix( vec3( 0.03, 0.04, 0.08 ), vec3( 0.2, 0.17, 0.13 ), dice( own + 2.2 ) ) : position.y > 1.65 || ( position.y > 1.55 && position.z < - 0.02 ) ? hair : position.y > 1.5 || position.y < 0.84 ? skin : coat;
        vec4 mvPosition = modelViewMatrix * vec4( vAt, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`varying vec3 vN, vAt, vC;
      #include <fog_pars_fragment>
      ${PLAN} ${INSIDE} ${AWAKE}
      void main() { vec3 n = normalize( vN ); float far = max( 0.1, length( vAt.xz ) ); // on the roof the light comes from the dome and from the floor
        gl_FragColor = vec4( vC * awakeAt( vAt.y ) * ( inside( vAt, n ) * 1.2 + 0.06 + smoothstep( ${f(r - 0.5)}, ${f(r + 1)}, far ) * vec3( 1.0, 0.86, 0.68 ) * ( 0.22 + 0.75 * max( 0.0, dot( n.xz, - vAt.xz / far ) ) * exp( ( ${f(r)} - far ) * 0.03 ) ) ), 1.0 );
        #include <fog_fragment>
      }`,
  }));
}

/** The glass: it takes away a little of what is behind it and shows the night in front of it, each pane at a slightly different angle, with the light from below in its edges. */
export function paneLook(d: Disposer, s: Shared): ShaderMaterial {
  const city = s.q.detail;
  return d.add(new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime, uLife, ...(city && s.around) }, fog: true, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`attribute vec4 aLook; flat varying int vKind; flat varying vec3 vPane; flat varying float vOwn; varying vec3 vN, vAt, vTo, vSpot; varying vec2 vM; varying float vFar;
      void main() { vKind = int( aLook.x + 0.5 ); vPane = aLook.yzw; vM = uv; vAt = position; vOwn = fract( sin( dot( normal, vec3( 12.99, 78.23, 37.7 ) ) ) * 437.5 ); vec4 at = modelMatrix * vec4( position, 1.0 ), p = viewMatrix * at; vSpot = at.xyz; vN = mat3( modelMatrix ) * normal; vTo = cameraPosition - at.xyz; vFar = - p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */`flat varying int vKind; flat varying vec3 vPane; flat varying float vOwn; varying vec3 vN, vAt, vTo, vSpot; varying vec2 vM; varying float vFar; uniform float uTime, fogDensity;
      ${SKY_GLSL} ${PLAN} ${AWAKE} ${city ? AROUND_GLSL : ''}
      void main() {
        vec3 v = normalize( vTo ), n = normalize( vN ); if ( dot( n, v ) < 0.0 ) n = - n;
        float px = max( length( dFdx( vM ) ), length( dFdy( vM ) ) ), low = exp( ( Y - vAt.y ) * 0.13 ), awake = awakeAt( vAt.y ); vec3 c; float a;
        if ( vKind == ${LOOK.relief} ) { float f = pow( max( 0.0, 1.0 - abs( dot( n, v ) ) ), 4.0 ); c = vec3( 0.7, 0.86, 0.88 ) * ( 0.018 + 0.22 * f ); a = 0.05 + 0.3 * f; }
        else {
          // no pane is quite flat: what one sees in it bends a little
          vec3 m = normalize( n + ( vec3( fract( vOwn * 7.3 ), fract( vOwn * 13.7 ), fract( vOwn * 29.1 ) ) - 0.5 ) * 0.05 + 0.006 * vec3( sin( vAt.y * 2.1 + vOwn * 40.0 ), 0.0, cos( vAt.x * 1.7 + vAt.z * 1.3 ) ) );
          float f = 0.09 + 0.91 * pow( max( 0.0, 1.0 - max( 0.0, dot( m, v ) ) ), 5.0 ); vec3 k = reflect( - v, m ), sky = skyAt( k ) * 1.5;
          ${city ? 'vec4 town = cityIn( vSpot, k, 0.8 ); sky = mix( sky, town.rgb * 1.8, town.a );' : 'sky += vec3( 0.5, 0.55, 0.7 ) * pow( max( 0.0, dot( k, normalize( vec3( -0.78, 0.36, 0.42 ) ) ) ), 400.0 );'}
          // rain and dust on the panes catch the light of the chamber
          vec3 dust = vec3( 1.0, 0.93, 0.82 ) * ( 0.014 + 0.05 * low ) * ( 0.75 + 0.5 * vOwn ) * ( 1.0 + 3.6 * smoothstep( 40.0, 260.0, vFar ) ); // from afar the whole dome glows
          c = sky * f + dust * awake; a = f * 0.85 + 0.045;
          // the polished edge at the foot of each scale glows green-white, and there is a dark joint to the next one
          float half_ = mix( vPane.x, vPane.y, vM.y / vPane.z ), side = half_ - abs( vM.x ), foot = min( vM.y, 1e3 ), soft = px * 1.2, thin = min( 1.0, 0.03 / ( px + 1e-4 ) );
          float edge = ( 1.0 - smoothstep( 0.025, 0.025 + soft, foot ) ) * thin, joint = ( 1.0 - smoothstep( 0.02, 0.02 + soft, side ) ) * thin; c += vec3( 0.62, 0.95, 0.86 ) * edge * ( 0.1 + 0.5 * low ) * awake; a = max( a, max( edge * 0.5, joint * 0.8 ) ); c *= 1.0 - 0.8 * joint;
        }
        float fog = exp( - fogDensity * fogDensity * vFar * vFar ); gl_FragColor = vec4( c * fog, a );
      }`,
  }));
}
