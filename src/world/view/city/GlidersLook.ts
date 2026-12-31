import { tr } from '@/i18n';
import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { DUSK_GLSL } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './shared';

/** What a corner of the hover car or of the airship is made of or how it glows, as tools/sky/glider.py and tools/sky/airship.py write it down. */
const KIND = { paint: 0, dark: 1, metal: 2, rubber: 3, cloth: 4, trim: 5, glass: 6, lamp: 7, tail: 8, neon: 9, blade: 10, jet: 11, burn: 12, screen: 13, suit: 14, visor: 15, sign: 16, line: 17, wood: 18, warm: 19, face: 20 } as const;
const KINDS = Object.entries(KIND).map(([k, v]) => `const int ${k.toUpperCase()} = ${v};`).join(' ');
const f = (v: number) => v.toFixed(5);
/** What is different from one of them to the other. */
export interface Form {
  /** how many of the numbers in the file are 1 in the picture coordinates */ grain: number; /** the rings that carry it: metres to the side, up, and ahead or behind; degrees they lean out */ pod: readonly [number, number, number, number] | null;
  /** what is inside, and the light that is there: `dull` is what falls on it from outside */ inside: string; light: string; /** metres within which whoever sits in it looks through its glass */ reach: number; /** what shines out of the windows from far away */ glow: string; /** it goes dark for whoever stands at a memorial */ calm: boolean;
}
const CAR: Form = {
  grain: 8192, pod: [0.84, 0.37, 1.5, 14], inside: 'abs( vP.x ) < 0.8 && vP.y > 0.33 && vP.z > -1.6 && vP.z < 1.04', reach: 2.2, glow: 'vec3( 0.0 )', calm: false,
  // it is the board that gives light, a lamp over the heads, and the lines along the doors
  light: 'vec3 d = vec3( clamp( vP.x, -0.5, 0.6 ), 0.92, 0.52 ) - vP; dull = dull * 0.45 + vec3( 0.1, 0.42, 0.75 ) * 0.34 / ( 0.3 + dot( d, d ) * 1.6 ) + vec3( 0.95, 0.66, 0.42 ) * ( 0.1 + 0.13 * max( 0.0, normalize( vL ).y ) ) + neon * 0.06;',
};
/** The cabin below the airship: two rows of lamps and one on every table in the lounge, and a bridge that is darker, so that one sees out of it. */
export const SHIP: Form = {
  grain: 1024, pod: null, inside: 'vIn > 0.5', reach: 9, glow: 'vec3( 1.0, 0.56, 0.24 ) * 0.7', calm: true,
  light: `vec3 l = normalize( vL ), d = vec3( clamp( vP.x, -1.5, 1.5 ), 2.05, 18.3 ) - vP, t = vec3( abs( vP.x ) - 1.95, vP.y - 1.9, mod( vP.z + 0.175, 2.95 ) - 1.475 ); float lounge = 1.0 - smoothstep( 13.3, 13.7, vP.z ), over = abs( abs( vP.x ) - 1.35 );
          dull = dull * 0.3 + vec3( 0.1, 0.4, 0.72 ) * 0.42 / ( 0.4 + dot( d, d ) * 0.9 ) + vec3( 1.0, 0.66, 0.38 ) * ( mix( 0.05, 0.24, lounge ) + mix( 0.05, 0.6, lounge ) * max( 0.0, l.y ) / ( 1.0 + over * over * 0.7 ) + lounge * step( -0.2, vP.z ) * step( vP.z, 11.7 ) * 0.09 / ( 0.12 + dot( t, t ) * 1.6 ) );`,
};

/** What is stored for each copy of each piece, four numbers each: where it is and its turn; pitch, bank, how much of it is there, its own number; paint and whether it is a taxi; neon and the turbo; how the piece is turned, and where it goes then. */
export const ROW = ['iAt', 'iTilt', 'iPaint', 'iNeon', 'iTurn', 'iShift'] as const;

/** The solid parts, and the panes that one looks through. */
export function gliderLook(d: Disposer, s: Shared, glass: boolean, { grain, pod, inside, light, reach, glow, calm }: Form = CAR): ShaderMaterial {
  const { uTime, uGlow, uHaze, uCalm } = s.uniforms;
  const sign = canvasTexture(d, 512, 80, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${h * 0.86}px "Arial Narrow", Arial, sans-serif`; c.fillText(tr('FLUGTAXI'), w / 2, h * 0.54, w * 0.92); });
  return d.add(new ShaderMaterial({
    defines: glass ? { CLEAR: 1 } : {}, uniforms: { uTime, uGlow, uHaze, uCalm, uStill, ...s.around, uSign: { value: sign }, /* height of the ground below whoever looks, and 1 while they sit in it */ uFoot: { value: new Vector2() } }, side: DoubleSide,
    ...(glass ? { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } : {}),
    vertexShader: /* glsl */`
      attribute vec4 _part, ${ROW.join(', ')}; uniform float uTime; varying vec3 vP, vL, vN, vSpot; varying vec2 vUv; varying float vOpen; flat varying float vIn; flat varying int vKind; flat varying vec4 vPaint, vNeon; flat varying vec2 vLife;
      vec3 spun( vec3 p, vec4 q ) { return p + 2.0 * cross( q.xyz, cross( q.xyz, p ) + q.w * p ); }
      mat3 lying() {
        float cy = cos( iAt.w ), sy = sin( iAt.w ), cp = cos( iTilt.x ), sp = sin( iTilt.x ), cb = cos( iTilt.y ), sb = sin( iTilt.y );
        return mat3( cy, 0.0, - sy, 0.0, 1.0, 0.0, sy, 0.0, cy ) * mat3( 1.0, 0.0, 0.0, 0.0, cp, - sp, 0.0, sp, cp ) * mat3( cb, - sb, 0.0, sb, cb, 0.0, 0.0, 0.0, 1.0 );
      }
      void main() {
        vKind = int( _part.x + 0.5 ); vOpen = _part.y / 255.0; vIn = iShift.w; vUv = uv / ${f(grain)}; vPaint = iPaint; vNeon = iNeon; vLife = iTilt.zw; vec3 p = position, n = normal;
        ${!pod ? '' : `if ( vKind == ${KIND.blade} ) { vec3 c = vec3( vUv.x * ${f(pod[0])}, ${f(pod[1])}, vUv.y * ${f(pod[2])} ); float a = vUv.x * mod( uTime * ( 7.0 + 5.0 * iNeon.w ) + iTilt.w * 9.0, 6.2831853 ); vec4 q = vec4( vec3( vUv.x * ${f(Math.sin((pod[3] * Math.PI) / 180))}, ${f(Math.cos((pod[3] * Math.PI) / 180))}, 0.0 ) * sin( a ), cos( a ) ); p = c + spun( p - c, q ); n = spun( n, q ); }`}
        p = spun( p, iTurn ) + iShift.xyz; n = spun( n, iTurn ); mat3 m = lying(); vP = p; vL = n; vN = mat3( modelMatrix ) * ( m * n ); vec4 w = modelMatrix * vec4( iAt.xyz + m * p, 1.0 ); vSpot = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uCalm, uStill; uniform vec3 uHaze; uniform vec2 uFoot; uniform sampler2D uSign; varying vec3 vP, vL, vN, vSpot; varying vec2 vUv; varying float vOpen; flat varying float vIn; flat varying int vKind; flat varying vec4 vPaint, vNeon; flat varying vec2 vLife;
      ${KINDS} ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
      float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float within( float v, float a, float b ) { float w = fwidth( v ) + 1e-4; return smoothstep( a - w, a + w, v ) * ( 1.0 - smoothstep( b - w, b + w, v ) ); }
      /** What is shown on the board: 0 to 1 in front of the driver, 1 to 2 the map in the middle, 2 to 3 the number plate. */
      vec3 screen( vec2 p ) {
        vec3 blue = vec3( 0.05, 0.55, 1.0 ); vec2 q = vec2( fract( p.x ), p.y ); int k = int( p.x );
        if ( k == 2 ) return vec3( 0.5, 0.62, 0.7 ) * ( 1.0 - within( q.y, 0.2, 0.8 ) * step( hash( vec2( floor( q.x * 9.0 ), floor( vLife.y * 97.0 ) ) ), 0.8 ) * within( fract( q.x * 9.0 ), 0.15, 0.85 ) * ( 0.5 + 0.5 * step( 0.4, hash( floor( q * vec2( 27.0, 4.0 ) ) + vLife.y ) ) ) );
        if ( k == 0 ) { float v = floor( q.x * 24.0 ) / 24.0, on = step( v, 0.35 + 0.25 * vNeon.w + 0.05 * sin( uTime * 1.7 ) ); return blue * 0.1 + mix( blue, vec3( 1.0, 0.25, 0.1 ), step( 0.7, v ) ) * on * within( fract( q.x * 24.0 ), 0.2, 0.8 ) * within( q.y, 0.15, 0.25 + 0.5 * v ); }
        // the streets below, the way through them, and a line that goes around
        vec2 c = ( q - 0.5 ) * vec2( 1.5, 1.0 ), g = c * 9.0 + vec2( 0.0, uTime * 0.35 ); float a = atan( c.x, c.y ), r = length( c ), turn = fract( a / 6.2831853 - uTime * 0.16 );
        float road = max( within( abs( fract( g.x + 0.3 * floor( g.y * 0.5 ) ) - 0.5 ), 0.0, 0.07 ), within( abs( fract( g.y * 0.7 ) - 0.5 ), 0.0, 0.05 ) ), way = within( abs( c.x - 0.06 * sin( c.y * 9.0 + uTime * 0.3 ) ), 0.0, 0.016 ) * step( 0.0, c.y ), you = 1.0 - smoothstep( 0.02, 0.035, r );
        return blue * ( 0.05 + 0.34 * road + 0.28 * ( 1.0 - turn ) * ( 1.0 - turn ) * step( r, 0.47 ) ) + vec3( 1.0, 0.35, 0.05 ) * way * 1.3 + vec3( 1.2 ) * you;
      }
      void main() {
        if ( vLife.x < 0.999 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) > vLife.x ) discard;
        vec3 to = cameraPosition - vSpot; float far = length( to ); to /= far; vec3 n = normalize( vN ); if ( dot( n, to ) < 0.0 && ! gl_FrontFacing ) n = - n;
        float rim = pow( clamp( 1.0 - abs( dot( n, to ) ), 0.0, 1.0 ), 5.0 ), high = max( 0.0, vSpot.y - uFoot.x ), near = 1.0 - smoothstep( 2.0, 9.0, far ); vec3 g = glowAt( vSpot.xz + n.xz * 0.8 ), r = reflect( - to, n ), neon = vNeon.rgb;
        float soft = vKind == PAINT || vKind == GLASS || vKind == VISOR ? 0.6 : vKind == METAL || vKind == BLADE ? 2.4 : 4.0; vec4 city = cityIn( vSpot, r, soft );
        // high over the roofs it is the sky and the glow of the streets that lie on it
        vec3 seen = mix( mix( g * 0.5 / ( 1.0 + high * high * 0.004 ) + uHaze * 0.8, vec3( 0.05, 0.055, 0.15 ) + uHaze * 0.6, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a * ( 1.0 - smoothstep( 14.0, 34.0, high ) ) );
        float at = ( r.y - 0.1 ) * 5.0, line = 0.5 * exp( - at * at ) + 0.1 * smoothstep( -0.1, 0.9, r.y ), moon = pow( max( dot( r, vec3( -0.465, 0.788, 0.404 ) ), 0.0 ), 90.0 );
        #ifdef CLEAR
        // from outside the city lies on it, from the seat it is hardly there
        float mine = 1.0 - 0.75 * uFoot.y * step( far, ${f(reach)} ); gl_FragColor = vec4( ( ( seen + line * vec3( 0.55, 0.6, 0.85 ) ) * ( 0.05 + 0.85 * rim ) + moon * moon * moon * 1.4 ) * mine, ( 0.1 + 0.42 * rim ) * mine );
        #else
        vec3 dull = dusk( n, g, high, vOpen ) * 1.9, c; bool in_ = ${inside};
        if ( vKind != PAINT && in_ ) {
          ${light} dull *= 0.35 + 0.65 * vOpen; seen = seen * 0.4 + dull * 0.25;
        }
        if ( vKind == PAINT ) {
          vec3 tone = vPaint.rgb; float fleck = hash( floor( ( vP.xz + vP.yy * vec2( 1.0, 0.7 ) ) * 420.0 ) );
          // taxis have a row of checks along the doors
          if ( vPaint.w > 0.5 && abs( vL.x ) > 0.6 && vP.z > -1.08 && vP.z < 1.06 ) { vec2 q = vec2( vP.z, vP.y - 0.555 ) / 0.036; float on = step( 0.0, q.y ) * step( q.y, 2.0 ), odd = mod( floor( q.x ) + floor( q.y ), 2.0 ); tone = mix( tone, mix( vec3( 0.012 ), vec3( 0.6, 0.55, 0.42 ), odd ), on ); }
          c = tone * dull * 1.15 + ( tone * 2.0 + 0.015 ) * ( seen * 0.5 + line * vec3( 0.6, 0.62, 0.9 ) ) * ( 1.0 + near * ( fleck - 0.5 ) * 0.35 ) * ( 0.4 + 0.6 * vOpen );
          // and the clear coat over all of it
          c += ( seen + line * 0.9 * vec3( 0.7, 0.75, 1.0 ) ) * ( 0.045 + 0.9 * rim ) * ( 0.3 + 0.7 * vOpen ) + moon * vec3( 0.8, 0.9, 1.2 ) * 1.6;
        } else if ( vKind == GLASS ) c = vec3( 0.012, 0.018, 0.026 ) + ( seen + line * 0.8 ) * ( 0.07 + 0.88 * rim ) + moon * 1.2 + vec3( 0.0, 0.03, 0.05 ) * ( 1.0 - rim ) + ${glow} * ( 1.0 - rim ) * ( in_ ? 0.0 : 1.0 );
        else if ( vKind == METAL || vKind == BLADE ) c = vec3( 0.07, 0.072, 0.08 ) * dull * 1.6 + vec3( 0.62, 0.65, 0.72 ) * ( seen * 0.8 + line * 0.7 ) * ( 0.3 + 0.7 * vOpen ) + moon * 0.8 + ( vKind == BLADE ? neon * 0.12 : vec3( 0.0 ) );
        else if ( vKind == VISOR ) c = vec3( 1.0, 0.62, 0.2 ) * ( seen * 1.1 + line * 0.8 + 0.05 ) + moon;
        else if ( vKind == WARM ) c = vec3( 1.9, 1.15, 0.5 ) * 1.1;
        else if ( vKind == LAMP ) c = vec3( 1.5, 1.85, 2.4 ) * 1.5;
        else if ( vKind == TAIL ) c = vec3( 2.7, 0.06, 0.1 ) * 1.2;
        else if ( vKind == NEON ) c = neon * ( 1.5 + 1.2 * vNeon.w ) * ( 0.88 + 0.12 * sin( uTime * 2.1 + vP.z * 3.0 ) );
        else if ( vKind == LINE ) c = mix( vec3( 0.1, 0.8, 1.3 ), neon * 1.6, 0.45 ) * 0.85;
        else if ( vKind == JET ) { float q = length( vUv ), a = atan( vUv.y, vUv.x ), run = 0.5 + 0.5 * sin( a * 7.0 - uTime * mix( 13.0, 2.0, uStill ) + q * 5.0 ); c = neon * ( 0.35 + 0.5 * run * q + 0.9 * q * q ) * ( 1.0 + 1.6 * vNeon.w ) + 0.06; }
        else if ( vKind == BURN ) { float q = min( 1.0, length( vUv ) ), core = 1.0 - q; c = mix( mix( vec3( 0.02, 0.05, 0.09 ), vec3( 0.1, 0.6, 1.3 ), 0.25 + 0.75 * q * q ) * 0.8, vec3( 2.6, 1.0, 0.3 ) * ( 0.5 + 1.7 * core ) + vec3( 0.2, 0.5, 1.6 ) * core * core, clamp( vNeon.w, 0.0, 1.0 ) ); }
        else if ( vKind == SCREEN ) c = screen( vUv ) * 1.15;
        else if ( vKind == SIGN ) c = vec3( 1.7, 1.25, 0.5 ) * mix( 1.0, 0.03, texture2D( uSign, vUv ).r );
        else {
          vec3 tone = vKind == CLOTH ? mix( vec3( 0.26, 0.05, 0.055 ), vec3( 0.075, 0.085, 0.12 ), step( 0.5, fract( vLife.y * 7.3 ) ) ) : vKind == SUIT ? vec3( 0.06, 0.066, 0.09 ) : vKind == DARK ? vec3( 0.022, 0.022, 0.027 ) : vKind == TRIM ? vec3( 0.05, 0.051, 0.062 ) : vKind == FACE ? vec3( 0.36, 0.2, 0.14 ) : vec3( 0.018 );
          // planks along the ship, each a little different
          if ( vKind == WOOD ) { vec2 q = vec2( vP.x / 0.15, vP.z / 1.9 ); q.y += hash( vec2( floor( q.x ), 7.0 ) ); float own = hash( floor( q ) ), grain = hash( vec2( floor( vP.x * 260.0 ), floor( vP.z * 5.0 + own * 9.0 ) ) ); tone = vec3( 0.16, 0.075, 0.035 ) * ( 0.7 + 0.5 * own + near * 0.25 * ( grain - 0.5 ) ) * ( 1.0 - 0.6 * near * max( within( abs( fract( q.x ) - 0.5 ), 0.47, 0.6 ), within( abs( fract( q.y ) - 0.5 ), 0.496, 0.6 ) ) ); }
          // seams of the quilted seats, the weave of the carbon
          if ( vKind == CLOTH ) tone *= 1.0 - 0.45 * near * within( abs( fract( vP.x * 14.0 ) - 0.5 ), 0.0, 0.05 );
          c = tone * dull * 2.1 + ( seen + line * 0.4 ) * ( vKind == DARK || vKind == WOOD ? 0.035 + 0.5 * rim : 0.012 + 0.12 * rim ) * ( 0.25 + 0.75 * vOpen );
        }
        ${calm ? 'if ( vKind == LAMP || vKind == TAIL || vKind == NEON || vKind == LINE || vKind == WARM || vKind == JET || vKind == SCREEN || vKind == GLASS || in_ ) c *= 1.0 - uCalm;' : ''}
        gl_FragColor = vec4( c, 1.0 );
        #endif
        float clear = exp( - far * far * 0.9e-6 ); gl_FragColor.rgb = mix( uHaze * 1.4 * gl_FragColor.a, gl_FragColor.rgb, clear );
      }`,
  }));
}
