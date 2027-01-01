import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, type Group, type IUniform, InstancedMesh, type Material, type Matrix4, type Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture, Vector4 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { readSheet } from '@/game/engine/assets';
import { AROUND_GLSL, GLOW_GLSL, type Shared } from '../city/shared';

/** What a corner of the model does at night, as tools/site/build.py writes it down. */
const GLOW = { amber: 1, white: 2, cyan: 3, red: 4, glass: 5, strip: 6 } as const;
/** How many lamps shine on the site. */
export const LAMPS = 8;
/** `at`, `tilt`: where something that turns belongs, and how far its axis leans forward. */
export interface Piece { shape: BufferGeometry; sheet: 'own' | 'raw'; at?: readonly [number, number, number]; tilt?: number }
export interface Kit { pieces: ReadonlyMap<string, Piece>; sheets: Record<Piece['sheet'], readonly [Texture, Texture]> }

/** Reads a file with models, and the sheets with their paint (first) and their slopes and roughness (second). Without `raw` there is only one pair of sheets. */
export async function readKit(models: string, own: readonly [string, string], raw?: readonly [string, string]): Promise<Kit> {
  const sheet = async ([color, fine]: readonly [string, string]) => { const [a, b] = await Promise.all([readSheet(color), readSheet(fine)]); a.colorSpace = SRGBColorSpace; a.anisotropy = b.anisotropy = 8; return [a, b] as const; };
  const [{ scene }, one, two] = await Promise.all([new GLTFLoader().loadAsync(models), sheet(own), raw && sheet(raw)]);
  const pieces = new Map<string, Piece>(); scene.traverse((o) => { if ((o as Mesh).isMesh) pieces.set(o.name, { ...(o.userData as Omit<Piece, 'shape'>), shape: whole((o as Mesh).geometry, o.scale.x) }); });
  return { pieces, sheets: { own: one, raw: two ?? one } };
}
/** The file has whole numbers of half a millimetre: many copies of a shape cannot have a size of their own for that. */
function whole(g: BufferGeometry, unit: number): BufferGeometry {
  const { position: p, normal: n, uv, _part: part } = g.attributes, at = new Float32Array(p.count * 3), up = new Float32Array(p.count * 3), what = new Float32Array(p.count * 2), all = new BufferGeometry();
  for (let i = 0; i < p.count; i++) { at.set([p.getX(i) * unit, p.getY(i) * unit, p.getZ(i) * unit], i * 3); up.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3); what.set([part.getX(i), part.getY(i) / 255], i * 2); }
  all.setIndex(g.index); all.setAttribute('position', new BufferAttribute(at, 3)); all.setAttribute('normal', new BufferAttribute(up, 3)); all.setAttribute('uv', uv); all.setAttribute('aWhat', new BufferAttribute(what, 2)); return all;
}

/** The lamps of one site: where they are in the world and how strong (w), which way they shine and from which cosine on (w, below -1 to all sides), and their colour; and how bright each half of the warning lights is. */
export const lampsOf = () => ({ uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector4()) }, uLampWay: { value: Array.from({ length: LAMPS }, () => new Vector4(0, 1, 0, -9)) }, uLampHue: { value: Array.from({ length: LAMPS }, () => new Color(0)) }, uBlink: { value: [1, 1] } });
export type Lamps = ReturnType<typeof lampsOf>;

const LAMP_GLSL = /* glsl */`
uniform vec4 uLampAt[ ${LAMPS} ], uLampWay[ ${LAMPS} ]; uniform vec3 uLampHue[ ${LAMPS} ];
/** What the lamps of the site do on something that is painted like this, looks to n and is seen from \`to\`. */
vec3 lampLight( vec3 p, vec3 n, vec3 to, vec3 paint, vec3 f, float rough ) {
  vec3 sum = vec3( 0.0 );
  for ( int i = 0; i < ${LAMPS}; i++ ) {
    vec3 d = uLampAt[ i ].xyz - p; float far = dot( d, d ) + 0.05; vec3 way = d / sqrt( far ); float face = max( 0.0, dot( n, way ) ) * smoothstep( uLampWay[ i ].w, uLampWay[ i ].w + 0.3, - dot( way, uLampWay[ i ].xyz ) ) * uLampAt[ i ].w / ( 1.0 + far * 0.12 );
    float sharp = mix( 220.0, 6.0, rough );
    sum += uLampHue[ i ] * face * ( paint + f * pow( max( 0.001, dot( n, normalize( way + to ) ) ), sharp ) * ( 0.4 + sharp * 0.05 ) );
  }
  return sum;
}`;
const SPOT = /* glsl */`#include <project_vertex>
  vec4 spot = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    spot = instanceMatrix * spot; vOdd = float( gl_InstanceID % 2 );
  #endif
  vSpot = ( modelMatrix * spot ).xyz;`;

/** What its corners do at night: k is one of GLOW. */
const NIGHT = /* glsl */`if ( k == ${GLOW.amber} ) { float l = length( vOwn.xy - vec2( 0.0, 0.27 ) ); light = vec3( 3.4, 1.25, 0.08 ) * uBlink[ int( vOdd + 0.5 ) ] * ( 0.5 + 0.5 * ( 1.0 - smoothstep( 0.0, 0.1, l ) ) + 0.18 * sin( l * 420.0 ) ); }
        else if ( k == ${GLOW.white} ) light = vec3( 2.9, 2.75, 2.35 );
        else if ( k == ${GLOW.cyan} ) light = vec3( 0.2, 1.7, 2.2 );
        else if ( k == ${GLOW.red} ) light = vec3( 3.4, 0.14, 0.08 ) * uBlink[ 0 ];
        else if ( k == ${GLOW.glass} ) light = vec3( 0.03, 0.09, 0.12 );
        else if ( k == ${GLOW.strip} ) light = vec3( 1.9, 0.75, 0.08 ) * ( 0.55 + 0.45 * smoothstep( 0.6, 1.0, fract( vOwn.z * 0.357 - uTime * 0.5 ) ) );`;
/** What everything on the site is made of: its sheet, what the lamps and the city put on it, and what glows by itself. `own`: something else that is built in the same way, what its corners do at night, and how they move. */
export function siteLook(s: Shared, [map, fine]: readonly [Texture, Texture], lamps: Lamps, own?: { key: string; pars: string; light: string; uniforms: Record<string, IUniform>; move?: string }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map, normalMap: fine, roughness: 1, metalness: 1, side: DoubleSide }); m.customProgramCacheKey = () => own?.key ?? 'site';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { ...s.around, ...lamps, uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, uHaze: s.uniforms.uHaze, ...own?.uniforms });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${own?.move ? 'uniform float uTime, uStill;' : ''} attribute vec2 aWhat; varying vec3 vSpot, vOwn; varying float vMetal; flat varying float vGlow, vOdd;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = aWhat.x; vMetal = aWhat.y; vOwn = position; vOdd = 0.0; ${own?.move ?? ''}`).replace('#include <project_vertex>', SPOT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot, vOwn; varying float vMetal; flat varying float vGlow, vOdd; uniform float uTime, uBlink[ 2 ]; uniform vec3 uHaze;\n${GLOW_GLSL} ${AROUND_GLSL} ${LAMP_GLSL} ${own?.pars ?? ''}`)
      // the sheet has the slopes in red and green and how rough it is in blue
      .replace('#include <roughnessmap_fragment>', 'vec3 fine = texture2D( normalMap, vNormalMapUv ).xyz; float roughnessFactor = clamp( fine.b, 0.08, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal;')
      .replace('#include <normal_fragment_maps>', 'fine.xy = fine.xy * 2.0 - 1.0; normal = normalize( tbn * vec3( fine.xy, sqrt( max( 0.0, 1.0 - dot( fine.xy, fine.xy ) ) ) ) );')
      .replace('#include <emissivemap_fragment>', /* glsl */`{
        vec3 n = inverseTransformDirection( normal, viewMatrix ), to = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), r = reflect( - to, n ), paint = diffuseColor.rgb * ( 1.0 - 0.8 * vMetal ), f = mix( vec3( 0.04 ), diffuseColor.rgb, vMetal ); float rim = pow( 1.0 - saturate( dot( n, to ) ), 5.0 );
        f += ( max( vec3( 1.0 - roughnessFactor ), f ) - f ) * rim; vec3 ground = glowAt( vSpot.xz + n.xz * 0.8 ); float high = max( 0.0, vSpot.y );
        totalEmissiveRadiance += paint * ground * ( 0.62 - 0.3 * n.y ) / ( 1.0 + high * high * 0.05 );
        vec4 city = cityIn( vSpot, r, 0.6 + roughnessFactor * 5.0 ); totalEmissiveRadiance += f * mix( mix( ground * 0.5 + uHaze * 0.6, vec3( 0.05, 0.045, 0.14 ) + uHaze * 0.8, smoothstep( -0.2, 0.5, r.y ) ), city.rgb, city.a );
        totalEmissiveRadiance += lampLight( vSpot, n, to, paint, f, roughnessFactor );
        int k = int( vGlow + 0.5 ); vec3 light = vec3( 0.0 );
        ${own?.light ?? NIGHT}
        totalEmissiveRadiance += light;
      }`);
  };
  return m;
}

/** The net in front of a scaffold: woven, with a hem and rings, and it moves in the wind. One piece is a field wide and a floor high. */
export function netLook(s: Shared, lamps: Lamps): MeshStandardMaterial {
  const c = document.createElement('canvas'), w = c.width = 512, h = c.height = 448, g = c.getContext('2d')!; g.fillStyle = 'rgba(24,104,132,.6)'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(10,52,70,.75)'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1.5, h); for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.5);
  g.fillStyle = 'rgba(16,74,98,.95)'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h); g.fillStyle = '#d8dee2'; for (let x = 24; x < w; x += 58) for (const y of [7, h - 7]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(214,240,248,.62)'; g.font = '700 60px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.fillText('POLITICAL', w / 2, h / 2 - 10); g.fillText('KOMBAT', w / 2, h / 2 + 50);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8; map.wrapS = map.wrapT = RepeatWrapping;
  const m = new MeshStandardMaterial({ map, transparent: true, side: DoubleSide, depthWrite: false, roughness: 0.95 }); m.customProgramCacheKey = () => 'site-net'; m.addEventListener('dispose', () => map.dispose());
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { ...lamps, uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vSpot; flat varying float vOdd;')
      // it is held at its rings, and in between it hangs in folds that the wind pushes along
      .replace('#include <begin_vertex>', 'vec3 transformed = position; { float own = instanceMatrix[ 3 ].x * 1.7 + instanceMatrix[ 3 ].y, a = position.x * 7.0 + own, q = uv.y * 2.0 - 1.0, held = 1.0 - q * q * q * q; transformed.z += held * ( 0.045 * sin( a + 0.6 * sin( uTime * 0.7 + own ) ) + 0.05 * sin( uTime * 1.3 + position.y * 2.0 + own ) * sin( uv.x * 3.1416 ) ); vNormal = normalize( normalMatrix * vec3( -0.32 * held * cos( a ), 0.0, 1.0 ) ); }').replace('#include <project_vertex>', SPOT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${GLOW_GLSL} ${LAMP_GLSL}`).replace('#include <emissivemap_fragment>', /* glsl */`{
        vec3 n = inverseTransformDirection( normal, viewMatrix ), to = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ); float high = max( 0.0, vSpot.y );
        // light that comes through from behind counts as well
        totalEmissiveRadiance += diffuseColor.rgb * glowAt( vSpot.xz ) * 0.6 / ( 1.0 + high * high * 0.05 ) + lampLight( vSpot, n, to, diffuseColor.rgb, vec3( 0.0 ), 1.0 ) + 0.7 * lampLight( vSpot, - n, to, diffuseColor.rgb, vec3( 0.0 ), 1.0 );
      }`);
  };
  return m;
}

/** Collects where every piece stands, and makes one object of all that are the same. */
export class Stock {
  private readonly all = new Map<string, Matrix4[]>();
  put(name: string, m: Matrix4) { const l = this.all.get(name); if (l) l.push(m); else this.all.set(name, [m]); }
  into(group: Group, { pieces }: Kit, look: Record<Piece['sheet'], Material>) {
    for (const [name, at] of this.all) {
      const p = pieces.get(name); if (!p) throw new Error(`Modell fehlt: ${name}`);
      const mesh = new InstancedMesh(p.shape, look[p.sheet], at.length); at.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    }
    this.all.clear();
  }
}
