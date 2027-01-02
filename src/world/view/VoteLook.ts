import { AdditiveBlending, BufferGeometry, type CanvasTexture, DoubleSide, Float32BufferAttribute, FrontSide, type IUniform, Mesh, PlaneGeometry, ShaderMaterial, type Side, SphereGeometry, SRGBColorSpace, type Texture, TextureLoader, Vector3, Vector4 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { assetUrl } from '@/services/assetUrl';
import { fog } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';
import { write } from './EggKit';
import { read } from './FestLook';

export type Hue = readonly [number, number, number];
/** The light of yes, of no and of abstention, and that of the ram itself. Nobody has to know the colours: the word stands over every door. */
export const HUES: readonly Hue[] = [[0.1, 1.35, 2.3], [2.5, 0.2, 1.3], [2.5, 1.6, 0.5], [3, 1.5, 0.32]];
export const INKS = ['#4fe3ff', '#ff5fc4', '#ffd98a'] as const;
const LIST = `const vec3 HUE[ 4 ] = vec3[]( ${HUES.map((h) => `vec3( ${h.map((v) => v.toFixed(2)).join(', ')} )`).join(', ')} );`;
export const DICE = 'float dice( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }';

/** The door of Poly Haven, as tools/vote/door.py writes it down: how many times as large it stands here, its middle, and the hinges of its wings. The opening is an arch: half its width, where the arch begins, and its radius. */
export const DOOR = { size: 1.89, mid: -0.045, hinges: { right: [0.896, 1.1645, 0.0214], left: [-0.987, 1.1648, 0.0221] } } as const;
export const ARCH = { inner: { half: 0.875, from: 2.42, r: 1.157, top: 2.82 }, outer: { half: 1.006, from: 2.45, r: 1.285, top: 2.935 } } as const;
/** Metres of the statue above its feet: shoulders and hips of the ram, from its middle. */
const JOINT = { shoulder: [0.86, 0.56], hip: [0.88, -0.56], neck: [1, 0.62] } as const;

/** What the legs and the neck do, written for both who use it: `w` are the shares of a corner, `a` the angles of front legs, hind legs and neck. */
const BONES = /* glsl */`
void bend( inout vec3 p, inout vec3 n, vec2 at, float a ) { float c = cos( a ), s = sin( a ); p.yz -= at; p.yz = vec2( p.y * c - p.z * s, p.y * s + p.z * c ) + at; n.yz = vec2( n.y * c - n.z * s, n.y * s + n.z * c ); }
void posed( inout vec3 p, inout vec3 n, vec3 w, vec3 a ) { bend( p, n, vec2( ${JOINT.shoulder.join(', ')} ), w.x * a.x ); bend( p, n, vec2( ${JOINT.hip.join(', ')} ), w.y * a.y ); bend( p, n, vec2( ${JOINT.neck.join(', ')} ), w.z * a.z ); }`;

export interface Cast { look: ShaderMaterial; hue: { value: Hue }; /** how bright the light in its grooves is */ lit: { value: number }; kick: { value: number }; pose: { value: Vector3 } }
/** Gold and marble, lit as everything in the city is, with the city in the gold. `_part`: 0 gold or 1 marble, how much of the sky a corner sees, 1 in a hollow, and 1 where it shines. `unit`: metres of one of the numbers of its file. */
export function castLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze }, around }: Shared, unit = 1, hue: Hue = HUES[3]): Cast {
  const own = { uHue: { value: hue }, uLit: { value: 1 }, uKick: { value: 0 }, uPose: { value: new Vector3() } };
  const look = d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, uUnit: { value: unit }, ...around, ...own, ...fog() }, fog: true, side: unit === 1 ? DoubleSide : FrontSide,
    vertexShader: /* glsl */`
      attribute vec4 _part, _bone; uniform float uUnit; uniform vec3 uPose; varying vec3 vN, vSpot, vP; varying vec4 vPart;
      #include <fog_pars_vertex>
      ${BONES}
      void main() {
        vec3 p = position * uUnit, n = normal; vP = p; posed( p, n, _bone.xyz, uPose ); vPart = _part; vN = mat3( modelMatrix ) * n; vSpot = ( modelMatrix * vec4( p / uUnit, 1.0 ) ).xyz;
        vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStill, uLit, uKick; uniform vec3 uHaze, uHue; varying vec3 vN, vSpot, vP; varying vec4 vPart;
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
      /** Veins as in marble: lines that were bent again and again. */
      float veins( vec3 p ) { vec3 q = p; float v = 0.0; for ( int i = 0; i < 4; i++ ) { q += 0.55 * sin( q.yzx * 2.1 + vec3( 1.3, 4.1, 2.2 ) ); q *= 1.25; } v = abs( sin( q.x + q.y * 0.7 + q.z * 0.4 ) ); return ( 1.0 - smoothstep( 0.0, 0.2, v ) ) * 0.6 + 0.16 * sin( q.z * 1.7 ); }
      void main() {
        vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ), g = glowAt( vSpot.xz + n.xz * 0.8 );
        // what was made here is a little uneven, as if beaten; what was scanned is so already
        ${unit === 1 ? 'n = normalize( n + ( 1.0 - vPart.x ) * 0.022 * sin( vP.yzx * vec3( 31.0, 37.0, 34.0 ) + 1.6 * sin( vP.zxy * vec3( 7.0, 5.0, 6.0 ) ) ) ); r = reflect( - to, n );' : ''}
        float stone = vPart.x, ao = vPart.y, hollow = vPart.z, rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ), high = max( 0.0, vP.y );
        vec3 paint = mix( vec3( 0.3, 0.135, 0.018 ), vec3( 0.66, 0.64, 0.61 ) * ( 1.0 - 0.34 * veins( vP * 1.4 ) ), stone ), tint = mix( vec3( 1.0, 0.66, 0.2 ), vec3( 0.07 + 0.3 * rim ), stone );
        vec4 city = cityIn( vSpot, r, mix( 2.6, 4.2, stone ) ); vec3 seen = mix( mix( g * 0.6 + uHaze * 0.5, vec3( 0.07, 0.06, 0.15 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        float line = ( r.y - 0.14 ) * 4.5, lights = 0.6 * exp( - line * line ) + 0.17 * smoothstep( -0.2, 0.9, r.y ) + 0.03;
        vec3 c = ( paint * dusk( n, g, high, ao ) * mix( 1.9, 1.35, stone ) + tint * ( seen * mix( 0.85, 1.1, rim ) + lights ) * mix( 0.3, 1.0, ao ) ) * ( 1.24 - 0.55 * hollow )
          + tint * vec3( 0.8, 0.85, 1.0 ) * 2.2 * pow( max( dot( r, vec3( -0.465, 0.788, 0.404 ) ), 0.0 ), mix( 60.0, 24.0, stone ) );
        // the light of its own ring comes from below
        c += paint * uHue * uLit * 0.5 * max( 0.0, 0.6 - 0.4 * n.y ) * mix( 0.4, 1.0, ao ) * exp( - high * 0.5 ) + ( tint * 0.9 + paint ) * uHue * uKick * ( 0.16 + rim );
        gl_FragColor = vec4( mix( c, uHue * uLit * ( 0.9 + 0.25 * sin( uTime * 2.1 + vP.y * 2.4 ) * ( 1.0 - uStill ) ) + uHue * uKick, step( 0.5, vPart.w ) ), 1.0 );
        #include <fog_fragment>
      }`,
  }));
  return { look, hue: own.uHue, lit: own.uLit, kick: own.uKick, pose: own.uPose };
}

/** Needs `vUv` and `vP`, the place in metres in the space of the thing itself. */
export const RELIEF = /* glsl */`
/** The fine relief of the picture on a face without tangents. It is worked out in the space of the door: in the world the numbers would be too large to be so fine. */
vec3 relief( vec3 n, vec2 m ) { vec3 a = dFdx( vP ), b = dFdy( vP ), p = cross( b, n ), q = cross( n, a ); vec2 s = dFdx( vUv ), t = dFdy( vUv ); vec3 x = p * s.x + q * t.x, y = p * s.y + q * t.y; float l = max( dot( x, x ), dot( y, y ) ), k = l > 0.0 ? inversesqrt( l ) : 0.0; return normalize( ( x * m.x - y * m.y ) * k + n * sqrt( max( 0.04, 1.0 - dot( m, m ) ) ) ); }`;

export interface Oak { look: ShaderMaterial; lit: { value: number } }
/** Old oak and iron. The light behind the door comes through its joints and falls on the wings that stand open. `mid`: the middle of the opening in the world. */
export function oakLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze }, around }: Shared, [colour, more]: readonly [Texture, Texture], hue: Hue, mid: Vector3): Oak {
  const lit = { value: 0 };
  return { lit, look: d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, uLit: lit, uHue: { value: hue }, uMid: { value: mid }, tColour: { value: colour }, tMore: { value: more }, ...around, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 vN, vSpot, vP; varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv; vP = position * 1e-4; vN = normal; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform mat4 modelMatrix; uniform float uTime, uStill, uLit; uniform vec3 uHaze, uHue, uMid; uniform sampler2D tColour, tMore; varying vec3 vN, vSpot, vP; varying vec2 vUv;
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL}
      ${RELIEF}
      void main() {
        vec4 t = texture2D( tColour, vUv ), more = texture2D( tMore, vUv ); float metal = clamp( ( 1.0 - t.a ) * 1.335, 0.0, 1.0 ), ao = clamp( more.a * 1.335 - 0.335, 0.0, 1.0 ), rough = more.b, front = gl_FrontFacing ? 1.0 : -1.0;
        vec3 n = normalize( mat3( modelMatrix ) * relief( normalize( vN ) * front, ( more.rg * 2.0 - 1.0 ) * front ) ), to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ), g = glowAt( vSpot.xz + n.xz * 0.8 );
        float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 5.0 ), high = max( 0.0, vSpot.y - uMid.y + 2.6 );
        // oak that is dark with age, and iron that was touched by many
        vec3 paint = mix( t.rgb * vec3( 0.92, 0.68, 0.5 ), t.rgb * 0.35, metal ), tint = mix( vec3( 0.035 + 0.4 * rim * ( 1.0 - rough ) ), t.rgb * 1.5 + 0.12, metal );
        vec4 city = cityIn( vSpot, r, 1.5 + 4.0 * rough ); vec3 seen = mix( mix( g * 0.6 + uHaze * 0.5, vec3( 0.07, 0.06, 0.15 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        float line = ( r.y - 0.14 ) * 4.5; vec3 c = paint * dusk( n, g, high, ao ) * 2.1 + tint * ( seen + 0.4 * exp( - line * line ) ) * ao;
        vec3 way = uMid - vSpot; float far = dot( way, way ); c += ( paint * 1.5 + tint * 0.4 ) * uHue * uLit * max( 0.0, dot( n, way ) * inversesqrt( max( far, 0.01 ) ) + 0.15 ) * 2.4 / ( 1.0 + far * 0.55 ) * mix( 0.45, 1.0, ao );
        // thin light in every joint of the boards, as if the door could hardly hold it back
        float joint = ( 1.0 - smoothstep( 0.3, 0.62, ao ) ) * ( 1.0 - metal ); c += uHue * joint * uLit * ( 0.55 + 0.3 * sin( uTime * 1.7 + vP.y * 5.0 + vP.x * 3.0 ) * ( 1.0 - uStill ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  })) };
}

/** Rams of light. `aAt`: where it is, and where it looks to; `aBy`: nose up, legs stretched, how much of it is there, and which of the HUES it has. */
export function lightLook(d: Disposer, { uniforms: { uTime } }: Shared, unit: number, size: number): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uStill, uUnit: { value: unit }, uSize: { value: size }, ...fog() }, fog: true, transparent: true, side: FrontSide,
    vertexShader: /* glsl */`
      attribute vec4 _part, _bone, aAt, aBy; uniform float uUnit, uSize; varying vec3 vN, vSpot, vP; varying vec4 vPart, vBy;
      #include <fog_pars_vertex>
      ${BONES}
      void main() {
        vec3 p = position * uUnit, n = normal; vP = p; posed( p, n, _bone.xyz, vec3( -1.05, 0.95, -0.25 ) * aBy.y ); bend( p, n, vec2( 0.95, 0.0 ), - aBy.x ); vPart = _part; vBy = aBy;
        float c = cos( aAt.w ), s = sin( aAt.w ); p *= uSize; p = vec3( p.x * c + p.z * s, p.y, p.z * c - p.x * s ); n = vec3( n.x * c + n.z * s, n.y, n.z * c - n.x * s );
        vN = mat3( modelMatrix ) * n; vSpot = ( modelMatrix * vec4( p + aAt.xyz, 1.0 ) ).xyz; vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStill; varying vec3 vN, vSpot, vP; varying vec4 vPart, vBy;
      #include <fog_pars_fragment>
      ${LIST} ${DICE}
      void main() {
        vec3 n = normalize( vN ), to = normalize( cameraPosition - vSpot ), hue = HUE[ int( vBy.w + 0.5 ) ]; float face = clamp( dot( n, to ), 0.0, 1.0 ), rim = pow( max( 0.0, 1.0 - face ), 2.2 );
        // it comes and goes in small grains, from the tail on
        float grain = dice( floor( vP.xy * 46.0 ) + floor( vP.z * 46.0 ) * 7.3 ); if ( grain > vBy.z * 1.02 ) discard; float edge = smoothstep( vBy.z - 0.22, vBy.z, grain ) * step( vBy.z, 0.985 );
        float lines = 0.5 + 0.5 * sin( vP.y * 92.0 - uTime * 7.0 * ( 1.0 - uStill ) ); lines = mix( 0.5, lines, 1.0 - smoothstep( 0.4, 1.4, fwidth( vP.y ) * 92.0 ) );
        vec3 c = hue * ( 0.1 + 0.85 * rim + 0.34 * smoothstep( 0.45, 0.95, vPart.z ) + 0.1 * lines + 0.2 * max( 0.0, n.y ) ) + mix( hue, vec3( 2.2 ), 0.55 ) * ( pow( max( 0.0, rim ), 3.0 ) + 1.4 * edge );
        gl_FragColor = vec4( c, clamp( 0.5 + 0.5 * rim + edge, 0.0, 1.0 ) );
        #include <fog_fragment>
      }`,
  }));
}

const light = (d: Disposer, uniforms: Record<string, IUniform>, vertex: string, fragment: string, side: Side = DoubleSide) => d.add(new ShaderMaterial({ uniforms: { uStill, ...uniforms }, transparent: true, depthWrite: false, blending: AdditiveBlending, side, vertexShader: vertex, fragmentShader: fragment }));
const FLAT = 'varying vec2 vUv, vP; void main() { vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';

const GLYPHS = ['§', '§', '%', '1', '§', '0', 'Abs.', '§'];
/** What is behind a door: light in which paragraphs fall like rain. The plane is in metres, with the ground at 0. */
export function rainOf(d: Disposer, time: { value: number }, hue: Hue): { mesh: Mesh; lit: { value: number } } {
  const lit = { value: 0 }, { inner: a } = ARCH, k = DOOR.size, art = canvasTexture(d, 64 * GLYPHS.length, 64, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; GLYPHS.forEach((g, i) => { c.font = `700 ${g.length > 1 ? 27 : 54}px Arial, sans-serif`; c.fillText(g, 64 * i + 32, 34); }); });
  const look = light(d, { uTime: time, uLit: lit, uHue: { value: hue }, tArt: { value: art } }, FLAT, /* glsl */`
    uniform float uTime, uStill, uLit; uniform vec3 uHue; uniform sampler2D tArt; varying vec2 vUv, vP; ${DICE}
    void main() {
      float x = abs( vP.x ), rise = ${(a.top * k).toFixed(3)} - ${(a.r * k).toFixed(3)} + sqrt( max( 0.0, ${((a.r * k) ** 2).toFixed(3)} - x * x ) ); if ( vP.y > rise || uLit < 0.004 ) discard;
      float way = ${(a.half * k).toFixed(3)} - x, edge = exp( - way * 3.2 ) + exp( - max( 0.0, rise - vP.y ) * 3.2 ) + 1.2 * exp( - vP.y * 2.6 ), t = uTime * mix( 1.0, 0.12, uStill );
      vec2 cell = vP * vec2( 5.4, 4.6 ), id = floor( cell ), in1 = fract( cell ); float own = dice( vec2( id.x, 3.0 ) ), fall = fract( id.y / 15.0 + t * ( 0.22 + 0.3 * own ) + own * 7.0 ), bright = pow( max( 0.0, 1.0 - fall ), 3.0 ), head = smoothstep( 0.93, 1.0, 1.0 - fall );
      float which = floor( dice( id + floor( t * ( 0.6 + own ) ) ) * ${GLYPHS.length}.0 ), fine = 1.0 - smoothstep( 0.25, 0.9, fwidth( cell.y ) ), ink = mix( 0.3, texture2D( tArt, vec2( ( which + clamp( in1.x, 0.03, 0.97 ) ) / ${GLYPHS.length}.0, in1.y ) ).r, fine );
      vec3 c = uHue * ( 0.1 + 0.34 * edge ) + ( uHue * bright + vec3( 1.6 ) * head ) * ink * 0.75; gl_FragColor = vec4( c * uLit, 1.0 );
    }`);
  const mesh = new Mesh(d.add(new PlaneGeometry(a.half * 2 * k, a.top * k).translate(0, (a.top * k) / 2, 0)), look); mesh.renderOrder = 3; return { mesh, lit };
}

/** A board of light in the air, to be read from both sides. */
export interface Board { mesh: Mesh; power: { value: number }; put(state: string): void }
export function boardOf(d: Disposer, time: { value: number }, w: number, h: number, dots: number, draw: (c: CanvasRenderingContext2D, w: number, h: number, state: string) => void, /* lines across it, on a small one closer together */ rows = 90): Board {
  const high = Math.round((dots * h) / w), power = { value: 0 }, paint = (c: CanvasRenderingContext2D, state: string) => { c.setTransform(1, 0, 0, 1, 0, 0); c.shadowBlur = 0; c.fillStyle = '#000'; c.fillRect(0, 0, dots, high); draw(c, dots, high, state); }; let now: string | null = null;
  const art: CanvasTexture = canvasTexture(d, dots, high, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, dots, high); });
  const look = light(d, { uTime: time, uPower: power, tArt: { value: art } }, FLAT, /* glsl */`
    uniform float uTime, uStill, uPower; uniform sampler2D tArt; varying vec2 vUv, vP; ${DICE}
    void main() {
      vec2 p = gl_FrontFacing ? vUv : vec2( 1.0 - vUv.x, vUv.y ); float moves = 1.0 - uStill, slip = moves * step( 0.985, dice( vec2( floor( uTime * 5.0 ), 1.0 ) ) ) * ( dice( vec2( floor( p.y * 24.0 ), floor( uTime * 20.0 ) ) ) - 0.5 ) * 0.02;
      vec3 t = texture2D( tArt, p + vec2( slip, 0.0 ) ).rgb; float w = fwidth( vP.y ) * ${rows.toFixed(1)}, lines = mix( 0.86, 0.72 + 0.28 * sin( vP.y * ${rows.toFixed(1)} ), 1.0 - smoothstep( 0.8, 2.6, w ) ), sweep = exp( - 60.0 * pow( abs( fract( p.y + uTime * 0.16 * moves ) - 0.5 ), 2.0 ) );
      vec2 e = min( p, 1.0 - p ); gl_FragColor = vec4( ( t * ( 1.9 + 0.5 * sweep ) * lines + vec3( 0.014, 0.03, 0.05 ) * ( 0.5 + sweep ) * lines ) * smoothstep( 0.0, 0.03, e.x ) * smoothstep( 0.0, 0.08, e.y ) * uPower, 1.0 );
    }`);
  const mesh = new Mesh(d.add(new PlaneGeometry(w, h)), look); mesh.renderOrder = 4; mesh.visible = false;
  return { mesh, power, put: (state) => { if (state === now) return; now = state; paint((art.image as HTMLCanvasElement).getContext('2d')!, state); art.needsUpdate = true; } };
}
/** Writing as a tube of light: a wide shine, a narrow one, and the tube itself. */
export function neon(c: CanvasRenderingContext2D, text: string, x: number, y: number, high: number, most: number, ink: string, thick = 800): void {
  c.shadowColor = ink; c.shadowBlur = high * 0.34; write(c, text, x, y, high, most, ink, thick); c.shadowBlur = high * 0.1; write(c, text, x, y, high, most, ink, thick); c.shadowBlur = 0; c.globalAlpha = 0.55; write(c, text, x, y, high, most, '#ffffff', thick); c.globalAlpha = 1;
}

/** The light on the ground: the ring of the lobby with its words, and a way of arrows to every door. `aWay`: 0 to 2 for a way, 3 for the ring. */
export function groundLook(d: Disposer, time: { value: number }, words: string, /** whose light the ring has, and how often the words go round */ ring = 3, times = 3): { look: ShaderMaterial; /** of the three ways and of the ring */ power: { value: Vector4 } } {
  const power = { value: new Vector4() }, art = canvasTexture(d, 1408, 112, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); neon(c, words, w / 2, h * 0.53, h * 0.62, w * 0.94, INKS[ring] ?? '#ffc860'); }, true); art.anisotropy = 8;
  const look = light(d, { uTime: time, uPower: power, tArt: { value: art } }, 'attribute float aWay; varying vec2 vUv; flat varying int vWay; void main() { vUv = uv; vWay = int( aWay + 0.5 ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', /* glsl */`
    uniform float uTime, uStill; uniform vec4 uPower; uniform sampler2D tArt; varying vec2 vUv; flat varying int vWay; ${LIST}
    void main() {
      float across = abs( vUv.x * 2.0 - 1.0 ), t = uTime * mix( 1.0, 0.15, uStill ); vec3 c;
      if ( vWay > 2 ) c = texture2D( tArt, vec2( vUv.y * ${times.toFixed(1)} - t * 0.012, 1.0 - vUv.x ) ).rgb * 1.2 + HUE[ ${ring} ] * ( 0.5 * smoothstep( 0.9, 0.97, across ) + 0.03 );
      else { float a = fract( vUv.y * 0.85 + across * 0.42 - t * 0.9 ), w = fwidth( vUv.y ) * 0.9, arrow = smoothstep( 0.5 - w, 0.56 + w, a ) * ( 1.0 - smoothstep( 0.94 - w, 1.0, a ) ), ends = smoothstep( 0.0, 1.2, vUv.y ); c = HUE[ vWay ] * ( 0.34 * arrow * ( 1.0 - 0.6 * across ) + 0.5 * smoothstep( 0.9, 0.97, across ) + 0.05 ) * ends; }
      gl_FragColor = vec4( c * uPower[ vWay ], 1.0 );
    }`);
  look.polygonOffset = true; look.polygonOffsetFactor = -2; look.polygonOffsetUnits = -2; return { look, power };
}
/** A strip that lies on the ground along a line; `uv`: across, and metres along, or 0 to 1 once around. */
export function strip(line: readonly (readonly [x: number, z: number])[], wide: number, way: number, floor: (x: number, z: number) => number, round = false): BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [], n = line.length; let along = 0;
  line.forEach(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(n - 1, i + 1)], tx = round ? -z : bx - ax, tz = round ? x : bz - az, l = Math.hypot(tx, tz) || 1; if (i) along += Math.hypot(x - ax, z - az);
    for (const s of [-1, 1]) { const px = x + ((tz / l) * s * wide) / 2, pz = z - ((tx / l) * s * wide) / 2; at.push(px, floor(px, pz), pz); uv.push(s < 0 ? 0 : 1, round ? i / (n - 1) : along); } if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('aWay', new Float32BufferAttribute(new Float32Array(n * 2).fill(way), 1)); g.setIndex(index); return g;
}

/** What castLook has to know of a shape that was made here: gold or marble, and how much of it shines. */
export function told(g: BufferGeometry, stone: number, glow = 0): BufferGeometry {
  const n = g.attributes.position.count; g.deleteAttribute('uv'); g.setAttribute('_part', new Float32BufferAttribute(Array.from({ length: n }, () => [stone, 0.92, 0.5, glow]).flat(), 4)); g.setAttribute('_bone', new Float32BufferAttribute(new Float32Array(n * 4), 4)); return g;
}
/** A point of a line: its place, where it moves to for every metre to the outside, and where it looks to, if that is not the same. */
export type Bend = readonly [x: number, y: number, ox: number, oy: number, nx?: number, ny?: number];
/** A profile that is drawn along a line, as plasterers do it. `profile`: metres to the outside and across the plane of the line, with what is solid to the right of its way; `put` turns the three into a place. Edges up to 40 degrees are round. */
export function moulded(line: readonly Bend[], profile: readonly (readonly [number, number])[], put: (x: number, y: number, z: number) => [number, number, number]): BufferGeometry {
  const at: number[] = [], normal: number[] = [], index: number[] = [], sides = profile.slice(1).map(([a, b], i) => { const [p, q] = profile[i], l = Math.hypot(a - p, b - q) || 1; return [-(b - q) / l, (a - p) / l] as const; });
  const at2 = (i: number, j: number) => { const a = sides[i], b = sides[j]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.766) return a; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l] as const; };
  sides.forEach((_, i) => {
    const ends = [[profile[i], at2(i, i - 1)], [profile[i + 1], at2(i, i + 1)]] as const, from = at.length / 3;
    for (const [x, y, ox, oy, nx = ox, ny = oy] of line) for (const [[out, deep], [no, nd]] of ends) { const l = Math.hypot(nx, ny) || 1; at.push(...put(x + ox * out, y + oy * out, deep)); normal.push(...put((nx / l) * no, (ny / l) * no, nd)); }
    for (let k = 0; k < line.length - 1; k++) { const a = from + k * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  });
  // every face has to look where its corners look to
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], e = [0, 1, 2].map((k) => at[b + k] - at[a + k]), f = [0, 1, 2].map((k) => at[c + k] - at[a + k]), up = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    if (up.reduce((s, v, k) => s + v * (normal[a + k] + normal[b + k] + normal[c + k]), 0) < 0) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('normal', new Float32BufferAttribute(normal, 3)); g.setIndex(index); return g;
}
/** The outline of the door in metres, from the ground up, over the arch and down again; where the arch begins both lines meet in a mitre. */
export function outline(steps: number): Bend[] {
  const { half, from, r, top } = ARCH.outer, k = DOOR.size, mid = top - r, a = Math.atan2(half, from - mid), nx = Math.sin(a), ny = Math.cos(a), up = ny / (1 + nx);
  const arch: Bend[] = []; for (let i = 1; i < steps; i++) { const b = a * (1 - (2 * i) / steps); arch.push([Math.sin(b) * r * k, (mid + Math.cos(b) * r) * k, Math.sin(b), Math.cos(b)]); }
  return [[half * k, -0.4, 1, 0], [half * k, from * k, 1, up, 1, 0], [half * k, from * k, 1, up, nx, ny], ...arch, [-half * k, from * k, -1, up, -nx, ny], [-half * k, from * k, -1, up, -1, 0], [-half * k, -0.4, -1, 0]];
}

/** A string of beads along a line, `out` metres to the outside of it and `deep` in front: a long one, two thin ones, a long one. `r`: metres of the thick of it. */
export function beads(line: readonly Bend[], out: number, deep: number, r: number): BufferGeometry[] {
  const way = line.map(([x, y, ox, oy]) => [x + ox * out, y + oy * out] as const), all: BufferGeometry[] = [], unit = r * 4.3; let left = unit / 2;
  const bead = (x: number, y: number, a: number, long: number, thick: number, n: number) => all.push(new SphereGeometry(1, n, Math.round(n * 0.7)).scale(thick, long, thick).rotateZ(a).translate(x, y, deep));
  for (let i = 1; i < way.length; i++) { const [a, b] = [way[i - 1], way[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / (l || 1), dy = (b[1] - a[1]) / (l || 1), turn = Math.atan2(dy, dx) - Math.PI / 2; for (; left < l; left += unit) { bead(a[0] + dx * left, a[1] + dy * left, turn, r * 1.3, r, 8); for (const s of [1.75, 2.45]) bead(a[0] + dx * (left + r * s), a[1] + dy * (left + r * s), turn, r * 0.3, r * 0.92, 6); } left -= l; }
  return all;
}

export interface Parts { door: Record<'frame' | 'right' | 'left', Mesh>; ram: Record<'near' | 'far', Mesh>; art: readonly [Texture, Texture] }
/** The files of it. The pictures are read anew for every show and given back with it; `low` is a quarter of their size. */
export async function partsOf(d: Disposer, low: boolean, gone: () => boolean): Promise<Parts | null> {
  const load = (name: string) => new TextureLoader().loadAsync(assetUrl(`assets/vote/${name}${low ? '-low' : ''}.webp`)), [door, ram, colour, more] = await Promise.all([read('assets/vote/door.glb'), read('assets/vote/ram.glb'), load('door'), load('door-n')]);
  if (gone()) { colour.dispose(); more.dispose(); return null; }
  colour.colorSpace = SRGBColorSpace; for (const t of [colour, more]) { t.flipY = false; t.anisotropy = low ? 2 : 8; t.needsUpdate = true; d.add(t); }
  const from = (all: Map<string, Mesh>, name: string) => { const m = all.get(name); if (!m) throw new Error(`Modell fehlt: ${name}`); return m; };
  return { door: { frame: from(door, 'frame'), right: from(door, 'right'), left: from(door, 'left') }, ram: { near: from(ram, 'near'), far: from(ram, 'far') }, art: [colour, more] };
}
