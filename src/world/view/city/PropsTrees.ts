import { LIFE_GLSL, uLife, uVeil } from './LifeField';
import { AdditiveBlending, type BufferGeometry, Color, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture, WebGLRenderTarget } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { copies } from './PropsNear';
import { later } from './bake';
import { barks, chain, foliage, type FrameId, FRAMES, frameOf, leaves, SECOND, season, skeleton, SPECIES, wood } from './PropsTreesShape';
import { GLOW_GLSL, type Shared } from './shared';

/** What the shaders of this layer share: where the player is, and whether this is the mirror image, in which even near trees are flat pictures. */
export interface Own { uAt: { value: { x: number; y: number } }; uMirror: { value: number } }
export const fog = () => ({ fogColor: { value: new Color() }, fogDensity: { value: 0 } });

/** Light of the night on something dull: the sky, the moon and what the lamps and the neon throw up from the ground. The numbers are those of the lights in CityView. */
export const DUSK_GLSL = /* glsl */`
vec3 dusk( vec3 n, vec3 g, float h, float ao ) {
  vec3 sky = mix( vec3( 0.144, 0.058, 0.188 ), vec3( 0.292, 0.371, 0.791 ), n.y * 0.5 + 0.5 ) * 2.1;
  vec3 moon = vec3( 0.397, 0.503, 1.0 ) * 1.7 * max( 0.0, dot( n, vec3( -0.465, 0.788, 0.404 ) ) * 0.72 + 0.28 );
  return ( ( sky + moon ) * ( 0.3 + 0.7 * ao ) + g * ( 2.3 - 1.3 * n.y ) * ( 0.35 + 0.65 * ao ) / ( 1.0 + h * h * 0.022 ) ) * 0.318;
}`;
/** The wind blows from the west over the whole city, and its gusts walk along with it: whatever grows bends in the same wave. Needs the uniform `uTime`. */
export const WIND_GLSL = /* glsl */`
const vec2 WIND = vec2( 0.87, 0.49 );
float gust( vec2 p ) { float u = dot( p, WIND ), v = dot( p, vec2( -0.49, 0.87 ) ); float g = 0.5 + 0.5 * sin( u * 0.12 - uTime * 1.05 + 1.7 * sin( v * 0.06 + u * 0.021 - uTime * 0.17 ) ); return g * g; }`;
/** A tree is stored in a space of its own: the crown reaches from -1 to 1 and from 0 to 1 in height, the trunk below it from -1 to 0. This gives it its real size and one of four forms; the fraction of the form says which of its two kinds it is. From the fourth on it is a bush, which has no trunk. */
const TREE_GLSL = /* glsl */`
attribute vec4 aAt, aBy;
uniform vec2 uAt; uniform float uTime;
${WIND_GLSL}${LIFE_GLSL}
/** 0 for a tree that has given up and is only wood, 1 for one with all of its leaves */
float living() { return clamp( ( lifeAt( aAt.xz ).b - 0.55 * luckAt( aAt.xz ) ) / 0.4, 0.0, 1.0 ); }
int kind() { return int( aBy.z ) * 2 + ( fract( aBy.z ) > 0.1 ? 1 : 0 ); }
vec3 turned( vec3 v ) { float c = cos( aAt.w ), s = sin( aAt.w ); return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }
float bare() { return aBy.z > 3.9 ? 0.0 : max( aBy.x * ( aBy.z < 1.5 ? 0.3 : 0.14 ), min( 2.3, aBy.x * 0.5 ) ); }
vec2 sway( float h ) { float g = gust( aAt.xz ); return smoothstep( 2.0, 18.0, h ) * ( WIND * ( 0.34 * g - 0.05 ) + 0.06 * vec2( sin( uTime * 1.1 + aAt.x * 0.3 ), cos( uTime * 0.83 + aAt.z * 0.3 ) ) ) + ( aBy.z > 3.9 ? WIND * 0.09 * g * h : vec2( 0.0 ) ); }
vec3 grown( vec3 u ) {
  float b = bare(), y = clamp( u.y, 0.0, 1.0 ), s = aBy.z;
  float w = s < 0.5 || s > 3.9 ? 1.0 : s < 1.5 ? 1.16 - 0.4 * y : s < 2.5 ? 0.9 - 0.3 * y : min( 2.0, ( 1.05 - y ) / ( 0.16 + 2.0 * sqrt( y * ( 1.0 - y ) ) ) );
  u += y * vec3( 0.2, 0.09, 0.2 ) * sin( aAt.w * vec3( 7.0, 3.0, 5.0 ) + u.yzx * vec3( 4.0, 3.1, 3.6 ) );
  vec3 p = turned( vec3( u.x * aBy.y * w, 0.0, u.z * aBy.y * w ) );
  p.y = u.y < 0.0 ? ( 1.0 + u.y ) * b : b + u.y * ( aBy.x - b );
  p.xz += sway( p.y );
  // and every branch by itself, the more the further out
  p += y * ( 0.012 + 0.035 * gust( aAt.xz + p.xz ) ) * aBy.y * length( u.xz ) * sin( uTime * vec3( 1.7, 2.1, 1.5 ) + aAt.x + u.zxy * vec3( 4.0, 5.0, 3.0 ) );
  return p;
}
vec3 tint() { return woken( lifeAt( aAt.xz ).r, luckAt( aAt.xz ) ) * ( aBy.w < 0.5 ? vec3( 0.0 ) : aBy.w < 1.5 ? vec3( 1.5, 0.72, 0.2 ) : aBy.w < 2.5 ? vec3( 0.1, 0.9, 1.3 ) : aBy.w < 3.5 ? vec3( 0.2, 1.3, 2.6 ) : aBy.w < 4.5 ? vec3( 1.5, 0.4, 4.2 ) : vec3( 2.5, 0.22, 2.1 ) ); }
/** Light of a lamp at the foot of the tree, or of the chain in it. */
vec3 accent( float h, vec3 n ) {
  float b = bare(), up = exp( - max( 0.0, h - b * 0.6 ) / ( 0.42 * ( aBy.x - b ) ) ) * ( 0.62 - 0.38 * n.y );
  return tint() * up * ( aBy.w > 2.5 ? 0.55 + 0.6 * dot( n, turned( vec3( 0.0, 0.0, 1.0 ) ) ) : 1.0 );
}`;
/** The colour of the leaves of every kind, no two trees quite the same; and how far each of them turns in autumn, those of the needles hardly at all. */
const KIND_GLSL = /* glsl */`
uniform vec2 uSeason;
const vec4 KIND[ ${SPECIES} ] = vec4[]( vec4( 1.0, 1.06, 0.8, 1.0 ), vec4( 1.12, 1.0, 0.7, 1.0 ), vec4( 0.86, 0.96, 0.66, 0.9 ), vec4( 0.88, 0.88, 0.62, 0.7 ), vec4( 0.94, 1.08, 0.72, 0.8 ), vec4( 1.3, 1.24, 0.78, 1.0 ), vec4( 0.6, 0.78, 0.82, 0.05 ), vec4( 0.78, 0.9, 0.74, 0.08 ),
  vec4( 0.72, 0.94, 0.6, 0.1 ), vec4( 1.1, 1.12, 0.74, 0.7 ), vec4( 0.6, 0.95, 0.74, 0.0 ), vec4( 0.62, 0.78, 0.66, 0.05 ) );
vec3 colour() {
  vec4 k = KIND[ kind() ]; float own = fract( aAt.w * 11.3 ), turn = uSeason.x * k.w * smoothstep( 0.05, 0.9, fract( aAt.w * 5.3 ) * 0.7 + uSeason.x * 0.4 );
  return k.rgb * ( 0.82 + 0.36 * own ) * mix( mix( vec3( 1.0 ), vec3( 1.12, 1.16, 0.86 ), uSeason.y * k.w ), mix( vec3( 2.1, 1.05, 0.5 ), vec3( 2.2, 0.62, 0.42 ), step( 0.7, own ) ), turn );
}`;
/** `murk` is what the air between the leaves takes from the glowing sky: without it a wood at night is a black wall. */
const LEAF_GLSL = 'const vec3 murk = vec3( 0.006, 0.0105, 0.025 ); vec3 leaf( float bright, float hue ) { return mix( vec3( 0.022, 0.044, 0.03 ), vec3( 0.19, 0.26, 0.135 ), bright ) * mix( vec3( 0.82, 1.0, 1.15 ), vec3( 1.35, 0.98, 0.72 ), hue ); }';

export interface Trees { /** one shape for each kind of crown; on weak devices all trees share the first, and bushes are only pictures */ frames: { id: FrameId; near: BufferGeometry; middle: BufferGeometry; wood: BufferGeometry | null }[]; chain: BufferGeometry; far: BufferGeometry; leaf: ShaderMaterial; bark: ShaderMaterial; lamp: ShaderMaterial; pool: ShaderMaterial; picture: ShaderMaterial; leafShade: ShaderMaterial; barkShade: ShaderMaterial }
/** Half the width of the picture of a tree in crowns, and its height in trees. */
const FRAME = 1.4, TALL = 1.1;

/** A bush is so much smaller than a tree that it needs its leaves only up to this part of the distance. */
export const BUSHES = 0.5;

/** `close` and `reach` are the metres up to which a tree has all of its leaves, and any at all. */
export function makeTrees(d: Disposer, s: Shared, own: Own, close: number, reach: number): Trees {
  const { q } = s, fine = q.density > 0.5, all = Math.round((fine ? 900 : 640) * q.density), few = Math.round(230 * q.density), smooth = q.msaa > 0, turned = season(new Date().getMonth()), common = { uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, uLife, uVeil, uAt: own.uAt, uSeason: { value: [turned.autumn, turned.fresh] } }, tLeaf = { value: foliage(d, q.texture) }, uBark = { value: fine ? d.add(later(barks(q.texture / 4, null), 'bark', q.texture / 4)) : null };
  const define = { CLOSE: close.toFixed(1), REACH: reach.toFixed(1), BUSHES: BUSHES.toFixed(2), SWAP: (reach * 0.84).toFixed(1), FEW: (few / all).toFixed(4), GROW: Math.pow(all / few, 0.42).toFixed(3), CARD: (0.205 * Math.pow(440 / all, 0.42)).toFixed(4), ...(smooth ? { SMOOTH: 1 } : {}), ...(fine ? { FINE: 1 } : {}) };
  const leafVertex = /* glsl */`
    attribute vec3 aEdge; attribute vec2 aRank; varying vec2 vUv; varying vec3 vLight, vN, vEye, vKind; varying float vAo, vHue, vCyber;
    ${TREE_GLSL} ${KIND_GLSL} ${GLOW_GLSL} ${DUSK_GLSL}
    #include <fog_pars_vertex>
    void main() {
      #define NEARER ( aBy.z > 3.9 ? BUSHES : 1.0 )
      #ifdef PORTRAIT
      float d = 0.0, gone = 0.0, alive = 1.0;
      #else
      float d = distance( aAt.xz, uAt ), gone = smoothstep( SWAP, REACH, d / NEARER ), alive = living();
      #endif
      float far = smoothstep( CLOSE * 0.62, CLOSE, d / NEARER ), size = CARD * pow( max( aBy.y * aBy.y * aBy.x, 0.0 ), 0.3333 ) * mix( 1.0, GROW, far ) * clamp( ( mix( 1.1, FEW, far ) * ( 1.0 - gone ) * mix( 0.05, 1.0, alive ) - aRank.x ) * 12.0, 0.0, 1.0 );
      // the last leaves draw back into the picture that takes over from them
      vec3 p = grown( mix( position, vec3( 0.0, 0.45, 0.0 ), gone * 0.5 ) ), n = turned( normal ), e = turned( aEdge );
      float g = 0.45 + gust( aAt.xz + p.xz );
      e += cross( e, n ) * 0.13 * g * sin( uTime * 2.1 + position.x * 20.0 + aAt.z ) + n * 0.11 * g * sin( uTime * 2.9 + position.z * 17.0 + aAt.x );
      vec3 at = aAt.xyz + p;
      vec3 eye = cameraPosition - ( modelMatrix * vec4( at, 1.0 ) ).xyz;
      size *= smoothstep( aBy.z > 3.9 ? 0.3 : 0.7, aBy.z > 3.9 ? 1.2 : 2.4, length( eye ) );
      at += e * size;
      int own = kind(), tile = own < 8 ? own : own == 8 ? 4 : own == 9 ? 0 : own == 10 ? 7 : 6; vKind = mix( vec3( 1.9, 0.95, 0.4 ), colour(), smoothstep( 0.1, 0.7, alive ) ); vCyber = own == 10 ? alive : 0.0;
      vUv = ( vec2( float( tile % 4 ), float( 1 - tile / 4 ) ) + uv * 0.98 + 0.01 ) / vec2( 4.0, 2.0 ); vN = n; vAo = aRank.y; vHue = fract( aAt.w * 5.3 ) - 0.5;
      #if !defined( SHADE ) && !defined( PORTRAIT )
      vEye = eye - e * size;
      vLight = dusk( n, glowAt( at.xz + n.xz * 1.5 ), p.y, aRank.y ) + accent( p.y, n ) * ( 0.25 + 0.75 * aRank.y ) + vec3( 0.1, 0.06, 0.26 ) * pow( max( 0.0, 1.0 - abs( dot( n, normalize( eye ) ) ) ), 3.0 );
      #endif
      vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`, leafFragment = /* glsl */`
    uniform sampler2D tLeaf; varying vec2 vUv; varying vec3 vLight, vN, vEye, vKind; varying float vAo, vHue, vCyber;
    ${LEAF_GLSL}
    #include <fog_pars_fragment>
    void main() {
      vec4 t = texture2D( tLeaf, vUv ); float a = t.r;
      #if !defined( SHADE ) && !defined( PORTRAIT )
      // a card that is seen from its edge would be a line
      a *= smoothstep( 0.05, 0.3, abs( dot( normalize( cross( dFdx( vEye ), dFdy( vEye ) ) ), normalize( vEye ) ) ) );
      #endif
      #ifdef SMOOTH
      a = ( a - 0.42 ) / max( fwidth( a ), 0.01 ) + 0.5; if ( a < 0.05 ) discard;
      #else
      if ( a < 0.42 ) discard; a = 1.0;
      #endif
      #if defined( SHADE )
      gl_FragColor = vec4( 1.0 );
      #elif defined( PORTRAIT )
      gl_FragColor = vec4( vN.xy * 0.5 + 0.5, vAo * ( 0.45 + 0.55 * t.g ), 1.0 );
      #else
      vec3 c = leaf( t.g, t.b + vHue * 0.6 ) * vKind * vLight;
      #ifdef FINE
      // every leaf hangs a little differently, and the wet ones that look the right way have a glint of the moon and of the sky on them
      vec3 eye = normalize( vEye ), n = normalize( normalize( vN ) + ( vec3( t.b, t.g, fract( t.b * 7.3 ) ) - 0.5 ) * 1.3 );
      const vec3 MOON = vec3( -0.465, 0.788, 0.404 );
      c += leaf( t.g, t.b ) * vKind * vec3( 0.13, 0.17, 0.22 ) * ( 0.35 + 0.65 * vAo ); float open = vAo * vAo, back = max( 0.0, dot( -eye, MOON ) ); c *= 0.8 + 0.75 * max( 0.0, dot( n, MOON ) ) + 0.5 * back * back * open;
      c += open * ( vec3( 0.2, 0.34, 0.5 ) * 0.42 * pow( max( 0.0, dot( reflect( -eye, n ), MOON ) ), 18.0 ) + ( vec3( 0.006, 0.02, 0.034 ) + vLight * 0.02 ) * pow( max( 0.0, 1.0 - abs( dot( eye, n ) ) ), 3.0 ) );
      #endif
      c += vCyber * vec3( 0.0, 0.06, 0.1 ) * t.g * t.g * vAo;
      gl_FragColor = vec4( c + murk * ( 0.25 + t.g ), clamp( a, 0.0, 1.0 ) );
      #include <fog_fragment>
      #endif
    }`;
  const barkVertex = /* glsl */`
    attribute float aThick; varying vec2 vUv; varying vec3 vN, vLit; varying vec4 vAt; flat varying vec4 vSkin;
    ${TREE_GLSL} ${GLOW_GLSL}
    #include <fog_pars_vertex>
    void main() {
      vec3 p = grown( position ), n = turned( normal ); p += n * aThick * ( 0.07 + 0.0105 * aBy.x );
      #ifdef PORTRAIT
      p.y = max( p.y, 0.05 ); // the roots would reach into the picture below
      #endif
      int own = kind(); vSkin = vec4( own == 5 ? 2.0 : own == 1 || own == 2 || own > 5 ? 1.0 : 0.0, fract( aAt.w * 7.1 ), own == 5 ? 1.0 : 0.0, own == 7 ? 1.0 : 0.8 + 0.4 * fract( aAt.w * 3.3 ) );
      vUv = uv; vN = n; vAt = vec4( aAt.xyz + p, p.y ); vLit = glowAt( vAt.xz + n.xz * 1.5 ) + accent( p.y, n - vec3( 0.0, 0.6, 0.0 ) ) * 0.8;
      vec4 mvPosition = modelViewMatrix * vec4( vAt.xyz, 1.0 ); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`, barkFragment = /* glsl */`
    varying vec2 vUv; varying vec3 vN, vLit; varying vec4 vAt; flat varying vec4 vSkin;
    #ifdef FINE
    uniform mediump sampler2DArray uBark;
    #endif
    ${DUSK_GLSL} ${LEAF_GLSL}
    #include <fog_pars_fragment>
    void main() {
      vec3 n = normalize( vN );
      #if defined( SHADE )
      gl_FragColor = vec4( 1.0 );
      #elif defined( PORTRAIT )
      gl_FragColor = vec4( n.xy * 0.5 + 0.5, 0.16, 1.0 );
      #else
      #ifdef FINE
      vec4 t = texture( uBark, vec3( vUv.x * 2.0 + vSkin.y, vAt.w / 1.6 + vSkin.y * 3.7, vSkin.x ) );
      vec3 side = normalize( cross( vec3( 0.02, 1.0, 0.0 ), n ) + 1e-4 ), lie = cross( n, side ); vec2 s = t.rg * 2.0 - 1.0; n = normalize( n + ( side * s.x + lie * s.y ) * 1.15 );
      vec3 skin = mix( mix( vec3( 0.02, 0.0165, 0.015 ), vec3( 0.13, 0.108, 0.09 ) * vSkin.w, t.a ), mix( vec3( 0.022, 0.02, 0.02 ), vec3( 0.36, 0.36, 0.34 ), t.a ), vSkin.z );
      // moss on the side that never sees the sun, and lichen in patches; the foot is dark and wet
      float moss = smoothstep( 0.1, 0.9, -n.z ) * ( 1.0 - smoothstep( 0.6, 4.5, vAt.w ) ) * smoothstep( 0.25, 0.6, t.b ) * ( 1.0 - 0.7 * vSkin.z ); skin = mix( skin, vec3( 0.045, 0.075, 0.026 ) * ( 0.4 + t.a ), moss * 0.75 );
      float r = t.b * ( 0.35 + 0.65 * smoothstep( -0.05, 0.6, vAt.w ) ); vec3 c = skin * dusk( n, vLit, vAt.w, 0.3 + 0.7 * r );
      // rain that runs down in the cracks
      vec3 eye = normalize( cameraPosition - vAt.xyz ); c += vec3( 0.03, 0.045, 0.06 ) * pow( max( 0.0, dot( reflect( -eye, n ), vec3( -0.465, 0.788, 0.404 ) ) ), 12.0 );
      gl_FragColor = vec4( c + murk * ( 0.2 + 0.5 * r ), 1.0 );
      #else
      // long plates with cracks between them
      float w = vUv.x * 75.4 + sin( vAt.w * 6.0 + vUv.x * 25.1 ) * 1.6 + sin( vAt.w * 17.0 ) * 0.5, r = smoothstep( 0.0, 0.8, abs( sin( w * 0.5 ) ) ) * ( 0.75 + 0.25 * sin( vAt.w * 9.0 + floor( w / 6.2832 ) * 2.4 ) );
      r = mix( r, 0.55, smoothstep( 0.7, 2.2, fwidth( w ) ) );
      gl_FragColor = vec4( mix( vec3( 0.03, 0.025, 0.026 ), mix( vec3( 0.085, 0.07, 0.06 ) * vSkin.w, vec3( 0.28 ), vSkin.z ), r ) * dusk( n, vLit, vAt.w, 0.55 + 0.45 * r ) + murk * ( 0.25 + 0.5 * r ), 1.0 );
      #endif
      #include <fog_fragment>
      #endif
    }`;
  const make = (vertexShader: string, fragmentShader: string, defines: Record<string, string | number>, more = {}) => d.add(new ShaderMaterial({ vertexShader, fragmentShader, defines: { ...define, ...defines }, uniforms: { ...common, ...fog(), tLeaf, uBark, ...more }, fog: !defines.SHADE && !defines.PORTRAIT, side: DoubleSide, alphaToCoverage: smooth && !defines.SHADE && !defines.PORTRAIT }));
  const leaf = make(leafVertex, leafFragment, {}), bark = make(barkVertex, barkFragment, {});
  bark.alphaToCoverage = false;

  const bones = Object.fromEntries(FRAMES.map((id) => [id, skeleton(id)])) as Record<FrameId, ReturnType<typeof skeleton>>, far = new PlaneGeometry(2, 1).translate(0, 0.5, 0);
  // a bush has fewer and, for its size, larger leaves
  const frames = (fine ? FRAMES : ['broad', 'mound', 'spray'] as const).map((id) => { const bush = id === 'mound' || id === 'spray', k = bush ? 0.34 : 1, n = Math.round(all * k), wide = bush ? 1.35 : 1; return { id, near: leaves(bones[id], n, n, wide), middle: leaves(bones[id], n, Math.round(few * k), wide), wood: bush ? null : wood(bones[id], fine) }; });
  const tTree = { value: portraits(d, s, frames, make(leafVertex, leafFragment, { PORTRAIT: 1 }), make(barkVertex, barkFragment, { PORTRAIT: 1 })) };
  const picture = make(/* glsl */`
    uniform float uMirror; varying vec2 vUv; varying vec3 vRight, vTo, vGlow, vUp, vKind; varying float vH, vHue, vAlive;
    ${TREE_GLSL} ${KIND_GLSL} ${GLOW_GLSL}
    #include <fog_pars_vertex>
    void main() {
      float d = distance( aAt.xz, uAt ), flip = fract( aAt.w * 3.7 ) > 0.5 ? 1.0 : -1.0;
      vec2 to = normalize( cameraPosition.xz - aAt.xz ); vTo = vec3( to.x, 0.0, to.y ); vRight = vec3( to.y, 0.0, -to.x );
      // the cards of a slender tree are wide for it
      float wide = aBy.y * ( 0.95 + CARD * GROW * pow( max( aBy.x / aBy.y, 0.0 ), 0.3333 ) ) / ( 0.95 + CARD * 1.494 );
      vec3 p = vRight * position.x * wide * ${FRAME.toFixed(2)}; p.y = position.y * aBy.x * ${TALL.toFixed(2)};
      vH = p.y; vHue = fract( aAt.w * 5.3 ) - 0.5; vGlow = glowAt( aAt.xz + p.xz + vTo.xz * 2.0 ); vUp = accent( p.y, vTo * 0.6 + vRight * position.x * 0.6 - vec3( 0.0, 0.2, 0.0 ) );
      vAlive = living(); p.xz += sway( p.y ); vKind = mix( vec3( 1.9, 0.95, 0.4 ), colour(), smoothstep( 0.1, 0.7, vAlive ) );
      vUv = vec2( ( float( kind() ) + position.x * flip * 0.499 + 0.5 ) / ${SPECIES}.0, ( position.y + ( fract( aAt.w * 1.9 ) > 0.5 ? 1.0 : 0.0 ) ) / 2.0 ); vRight *= flip;
      vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + p, 1.0 ); gl_Position = projectionMatrix * mvPosition;
      // it is there before the last leaves in front of it are gone
      if ( uMirror < 0.5 && d < SWAP * ${fine ? '( aBy.z > 3.9 ? BUSHES : 1.0 )' : '( aBy.z > 3.9 ? 0.0 : 1.0 )'} ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
      #include <fog_vertex>
    }`, /* glsl */`
    uniform sampler2D tTree, tLeaf; varying vec2 vUv; varying vec3 vRight, vTo, vGlow, vUp, vKind; varying float vH, vHue, vAlive;
    ${DUSK_GLSL} ${LEAF_GLSL}
    #include <fog_pars_fragment>
    void main() {
      // wood stays, leaves are there as far as the tree is
      vec4 t = texture2D( tTree, vUv ); float a = t.a; if ( vAlive < 1.0 && ! ( t.z > 0.15 && t.z < 0.175 ) ) a *= step( texture2D( tLeaf, vUv * vec2( 7.0, 3.0 ) ).g * 0.6 + 0.4 * fract( sin( dot( floor( vUv * vec2( 220.0, 60.0 ) ), vec2( 12.9, 78.2 ) ) ) * 4375.5 ), mix( 0.12, 1.0, vAlive ) );
      #ifdef FINE
      // single leaves again where the small picture has only the bunches
      vec4 l = texture2D( tLeaf, vUv * vec2( 13.0, 5.0 ) ); float dense = l.r * ( 0.35 + 0.65 * l.g ); a -= 0.3 * ( 1.0 - l.r ) * ( 1.0 - smoothstep( 0.75, 1.0, a ) ); t.z *= step( t.z, 0.175 ) > 0.5 && t.z > 0.15 ? 1.0 : 0.66 + 0.75 * dense;
      #endif
      #ifdef SMOOTH
      a = ( a - 0.4 ) / max( fwidth( a ), 0.01 ) + 0.5; if ( a < 0.05 ) discard;
      #else
      if ( a < 0.4 ) discard; a = 1.0;
      #endif
      vec2 e = t.xy * 2.0 - 1.0; vec3 n = normalize( vRight * e.x + vec3( 0.0, e.y, 0.0 ) + vTo * sqrt( max( 0.05, 1.0 - dot( e, e ) ) ) );
      float ao = min( 1.0, t.z * 1.32 );
      gl_FragColor = vec4( leaf( 0.2 + 0.5 * t.z, 0.45 + vHue * 0.6 ) * vKind * ( dusk( n, vGlow, vH, ao ) * 1.15 + vec3( 0.13, 0.17, 0.22 ) * ( 0.35 + 0.65 * ao ) + vUp * ( 0.25 + 0.75 * ao ) ) + murk * ( 0.5 + 0.8 * t.z ), clamp( a, 0.0, 1.0 ) );
      #include <fog_fragment>
    }`, {}, { tTree, uMirror: own.uMirror });
  picture.side = DoubleSide;

  const lamp = d.add(new ShaderMaterial({
    uniforms: { ...common, ...fog() }, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true, defines: define,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      ${TREE_GLSL}
      #include <fog_pars_vertex>
      void main() {
        vec3 p = grown( position ); p += turned( vec3( normal.x, 0.0, normal.z ) ) * ( 0.09 + 0.0098 * aBy.x );
        vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + p, 1.0 );
        float need = - mvPosition.z * 0.0024, size = max( 0.04, need ), own = fract( normal.y * 61.7 + aAt.w );
        mvPosition.xy += uv * size; vUv = uv;
        vC = mix( vec3( 1.0, 0.5, 0.13 ), vec3( 0.06, 0.72, 1.0 ), step( 1.5, aBy.w ) ) * woken( lifeAt( aAt.xz ).r, luckAt( aAt.xz ) ) * ( 2.1 + 0.9 * sin( uTime * ( 0.6 + own ) + own * 40.0 ) ) * min( 1.0, 0.04 / size + 0.25 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      #include <fog_pars_fragment>
      void main() { float r = dot( vUv, vUv ); gl_FragColor = vec4( vC * max( 0.0, exp( - r * 4.0 ) - 0.02 ) * exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 1.0 ); }`,
  }));
  // what the lamps at the feet of some trees throw on the grass, a little in front of it because it is not flat
  const pool = d.add(new ShaderMaterial({
    uniforms: { ...common, ...fog() }, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true, defines: define,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      ${TREE_GLSL}
      #include <fog_pars_vertex>
      void main() {
        vUv = position.xy; vC = tint() * 0.12;
        vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz + turned( vec3( 0.0, 0.0, 0.5 ) ) + vec3( position.x * 4.2, 0.08, position.y * 4.2 ), 1.0 );
        mvPosition.xyz *= 0.985; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC;
      #include <fog_pars_fragment>
      void main() { float r = 1.0 - min( 1.0, length( vUv ) ); gl_FragColor = vec4( vC * r * r * ( 0.5 + 2.0 * r * r * r ) * exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 1.0 ); }`,
  }));
  pool.side = DoubleSide;
  return { frames, chain: chain(bones.broad, fine ? 150 : 56), far, leaf, bark, lamp, pool, picture, leafShade: make(leafVertex, leafFragment, { SHADE: 1 }), barkShade: make(barkVertex, barkFragment, { SHADE: 1 }) };
}

/** Takes a picture of every kind of plant, twice: which way its leaves look in red and green, how much light gets to them in blue. */
function portraits(d: Disposer, s: Shared, frames: Trees['frames'], leafMat: ShaderMaterial, barkMat: ShaderMaterial): Texture {
  const { gl } = s.gr, high = s.q.density > 0.5 ? 1024 : 512, H = 12, R = 3.6, w = 2 * R * FRAME, h = H * TALL, scene = new Scene(), old = gl.getRenderTarget(), color = gl.getClearColor(new Color()), alpha = gl.getClearAlpha();
  const list = Array.from({ length: SPECIES * 2 }, (_, i) => { const k = i % SPECIES; return [k * w, i < SPECIES ? 0 : h, 0, i < SPECIES ? 0.4 : 2.9, H, R, (k >> 1) + (k % 2) * SECOND, 0]; });
  const shapes = frames.flatMap((f, i) => { const at = new Float32Array(list.filter((t) => (frames.find((e) => e.id === frameOf(t[6])) ?? frames[0]) === frames[i]).flat()); return [f.near, f.wood].flatMap((g, k) => { if (!g || !at.length) return []; const m = new Mesh(copies(g, at).geometry, k ? barkMat : leafMat); m.frustumCulled = false; scene.add(m); return [m.geometry]; }); });
  const lens = new OrthographicCamera(-w / 2, (SPECIES - 0.5) * w, 2 * h, 0, 0.1, 60); lens.position.z = 30;
  const target = d.add(new WebGLRenderTarget(high * 3, high, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }));
  target.texture.anisotropy = 4;
  gl.setRenderTarget(target); gl.setClearColor(new Color(0.5, 0.6, 0.35), 0); gl.clear(); gl.render(scene, lens);
  gl.setRenderTarget(old); gl.setClearColor(color, alpha);
  for (const g of shapes) g.dispose();
  return target.texture;
}

/** Which records of a list belong to one of the shapes: on a weak device the first one stands in for the trees whose own it does not have. */
export const belongs = (frames: Trees['frames'], id: FrameId) => (list: Float32Array, i: number): boolean => { const own = frameOf(list[i + 6]); return own === id || (id === 'broad' && !frames.some((f) => f.id === own)); };
