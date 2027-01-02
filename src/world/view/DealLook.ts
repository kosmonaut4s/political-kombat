import { AdditiveBlending, type BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, FrontSide, type InterleavedBufferAttribute, type Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Texture, TextureLoader, TubeGeometry, Vector3 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { fog, whole } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './city/shared';
import { write } from './EggKit';
import { read } from './FestLook';
import { neon, RELIEF } from './VoteLook';

/** What everything around one table shares. `hue`: of the candles; `at`: their middle in the world; `mood`: how many arms are lit, which one blinks (1 the next, -1 the last one that is lit), and a flash. */
export interface Glow { hue: { value: [number, number, number] }; at: { value: Vector3 }; mood: { value: Vector3 } }
/** Of an arm with the number `a` in sixths: how much it is lit. A number below 0.5 belongs to no arm. */
const ARM = /* glsl */`
uniform vec3 uMood; uniform float uTime, uStill;
float armOf( float a ) {
  float n = floor( a * 6.0 + 0.5 ), on = smoothstep( n - 1.0, n - 0.35, uMood.x ), full = floor( uMood.x + 0.5 ), pulse = 0.5 + 0.5 * sin( uTime * 9.0 ) * ( 1.0 - 0.7 * uStill );
  if ( uMood.y > 0.5 && n == full + 1.0 ) on = max( on, 0.15 + 0.5 * pulse ); if ( uMood.y < - 0.5 && n == full ) on *= 0.2 + 0.6 * pulse;
  return n < 0.5 ? 0.0 : on * ( 0.94 + 0.06 * sin( uTime * 11.0 + n * 2.3 ) * ( 1.0 - uStill ) );
}`;

/** Wood, leather, brass and paper out of pictures, in the light of the candles above and with the city in all that is polished. `tint`: of the picture; `gloss`: how polished what is not metal is. */
export function pieceLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze }, around }: Shared, [colour, more]: readonly [Texture, Texture], glow: Glow, tint: readonly [number, number, number] = [1, 1, 1], gloss = 1): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, uHue: glow.hue, uMid: glow.at, uMood: glow.mood, uTint: { value: tint }, tColour: { value: colour }, tMore: { value: more }, ...around, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 _lamp; varying vec3 vN, vSpot, vP; varying vec2 vUv; varying vec4 vLamp;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv; vP = position * 1e-4; vN = normal; vLamp = _lamp; vec4 own = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
        own = instanceMatrix * own; vP = own.xyz; vN = normalize( mat3( instanceMatrix ) * normal );
        #endif
        vSpot = ( modelMatrix * own ).xyz; vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform mat4 modelMatrix; uniform vec3 uHaze, uHue, uMid, uTint; uniform sampler2D tColour, tMore; varying vec3 vN, vSpot, vP; varying vec2 vUv; varying vec4 vLamp;
      #include <fog_pars_fragment>
      ${ARM} ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${RELIEF}
      void main() {
        vec4 t = texture2D( tColour, vUv ), more = texture2D( tMore, vUv ); float metal = clamp( ( 1.0 - t.a ) * 1.335, 0.0, 1.0 ), ao = clamp( more.a * 1.335 - 0.335, 0.0, 1.0 ), rough = more.b, front = gl_FrontFacing ? 1.0 : -1.0; vec3 skin = t.rgb * uTint, m = vec3( more.rg * 2.0 - 1.0, 0.0 );
        // the pages of the treaty
        if ( vLamp.z > 0.5 ) { float leaf = 0.5 + 0.5 * sin( vP.x * 5200.0 ); skin = vec3( 0.82, 0.74, 0.56 ) * mix( 0.9, 0.62 + 0.38 * leaf, 1.0 - smoothstep( 0.6, 2.4, fwidth( vP.x ) * 5200.0 ) ); metal = 0.0; rough = 0.9; ao = 1.0; m = vec3( 0.0 ); }
        vec3 n = normalize( mat3( modelMatrix ) * relief( normalize( vN ) * front, m.xy * front ) ), to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ), g = glowAt( vSpot.xz + n.xz * 0.8 );
        float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 5.0 ), polish = ( 1.0 - rough ) * ${gloss.toFixed(2)};
        vec3 tint = mix( vec3( ( 0.035 + 0.5 * rim ) * ( 0.25 + polish ) ), skin * 1.35 + 0.05, metal ), paint = skin * ( 1.0 - 0.75 * metal );
        vec4 city = cityIn( vSpot, r, 1.2 + 4.0 * rough ); vec3 seen = mix( mix( g * 0.6 + uHaze * 0.5, vec3( 0.07, 0.06, 0.15 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        float line = ( r.y - 0.14 ) * 4.5; vec3 c = paint * dusk( n, g, max( 0.0, vP.y ), ao ) * 1.9 + tint * ( seen + 0.4 * exp( - line * line ) * ( 1.0 - 0.6 * rough ) ) * ao;
        // the candles are a ring of light and no point: they reach round the edges, and stand as soft spots in the polish
        float lit = ( uMood.x / 6.0 ) * 0.9 + 0.1 + uMood.z * 0.7; vec3 way = uMid - vSpot; float far = dot( way, way ), close = inversesqrt( max( far, 0.01 ) ), on = armOf( vLamp.x );
        c += uHue * lit * ao * ( paint * 2.6 * max( 0.0, dot( n, way ) * close * 0.75 + 0.25 ) + tint * 7.0 * pow( max( 0.0, dot( r, way ) * close ), mix( 220.0, 7.0, rough ) ) * ( 0.3 + polish + metal ) ) / ( 1.0 + far * 0.3 );
        c += tint * uHue * on * 0.55 * ( 0.35 + 0.65 * ao ); c = mix( c, uHue * ( 1.25 + uMood.z ) + 0.42, vLamp.y * on * ( 0.55 + 0.45 * abs( dot( n, to ) ) ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  }));
}

/** The cups below the candles: nothing but their edges, what they mirror, and the light that is caught in them. */
export function glassLook(d: Disposer, { uniforms: { uTime, uHaze }, around }: Shared, glow: Glow): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uHaze, uStill, uHue: glow.hue, uMood: glow.mood, ...around }, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'attribute vec4 _lamp; varying vec3 vN, vSpot; varying float vArm; void main() { vArm = _lamp.x; vN = mat3( modelMatrix ) * normal; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vSpot, 1.0 ); }',
    fragmentShader: /* glsl */`
      uniform vec3 uHaze, uHue; varying vec3 vN, vSpot; varying float vArm; ${ARM} ${AROUND_GLSL}
      void main() {
        vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ); float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 2.2 ); vec4 city = cityIn( vSpot, r, 1.5 );
        gl_FragColor = vec4( mix( uHaze * 0.5 + vec3( 0.05, 0.06, 0.1 ), city.rgb, city.a ) * ( 0.1 + 0.6 * rim ) + uHue * armOf( vArm ) * ( 0.05 + 0.42 * rim ), 1.0 );
      }`,
  }));
}

/** The shine around every flame, always towards the camera. `tips`: where they are, in the numbers of the file. */
export function flames(d: Disposer, tips: BufferGeometry, glow: Glow, time: { value: number }, size: number): { shape: BufferGeometry; look: ShaderMaterial } {
  const from = tips.attributes.position, arm = tips.attributes._lamp, n = from.count, at: number[] = [], own: number[] = [], index: number[] = [];
  for (let i = 0; i < n; i++) { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(from.getX(i), from.getY(i), from.getZ(i)); own.push(u, v, arm.getX(i)); } index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const shape = d.add(new BufferGeometry()); shape.setAttribute('position', new Float32BufferAttribute(at, 3)); shape.setAttribute('aOwn', new Float32BufferAttribute(own, 3)); shape.setIndex(index);
  const look = d.add(new ShaderMaterial({
    uniforms: { uTime: time, uStill, uHue: glow.hue, uMood: glow.mood, uSize: { value: size } }, side: FrontSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'attribute vec3 aOwn; uniform float uSize; varying vec3 vOwn; void main() { vOwn = aOwn; vec4 p = modelViewMatrix * vec4( position, 1.0 ); p.xy += aOwn.xy * uSize; p.z += 0.12; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */`
      uniform vec3 uHue; varying vec3 vOwn; ${ARM}
      void main() { float r = length( vOwn.xy ), on = armOf( vOwn.z ); if ( r > 1.0 || on < 0.01 ) discard; float core = exp( - 26.0 * r * r ), wide = ( 1.0 - r ) * ( 1.0 - r ), streak = exp( - 260.0 * vOwn.y * vOwn.y ) * ( 1.0 - abs( vOwn.x ) ); gl_FragColor = vec4( ( uHue * ( 0.2 * wide + 0.16 * streak ) + ( uHue + 0.6 ) * 0.7 * core ) * on * ( 1.0 + uMood.z ), 1.0 ); }`,
  }));
  return { shape, look };
}

/** Metres of the top of a table above the ground. */
const TABLE = 0.764;
type Line = readonly (readonly [number, number])[];
/** How each of them signs: in great loops with a line below, with one stroke, and with three dots, because the rest comes later. */
const SIGNS: readonly (readonly Line[])[] = [
  [[[-0.8, 0], [-0.68, 0.34], [-0.56, 0.02], [-0.44, 0.36], [-0.32, 0], [-0.2, 0.13], [-0.08, 0.02], [0, 0.34], [0.07, -0.06], [0.16, 0.16], [0.28, 0], [0.4, 0.4], [0.3, 0.2], [0.5, 0.02], [0.66, 0.22], [0.86, 0.3]], [[0.9, -0.1], [0.3, -0.19], [-0.5, -0.17], [-0.76, -0.1], [-0.3, -0.13], [0.7, -0.24]]],
  [[[-0.42, 0], [-0.1, 0.03], [0.2, 0.05], [0.44, 0.1]]],
  [[[-0.34, 0], [-0.3, 0.02]], [[0, 0], [0.04, 0.02]], [[0.34, 0], [0.38, 0.02]]],
];
/** Ink of light that writes itself. `drawn`: how much of it is there, 0 to 1, and how bright it is. */
export function signature(d: Disposer, who: number, hue: readonly [number, number, number]): { shape: BufferGeometry; look: ShaderMaterial; drawn: { value: number }; power: { value: number } } {
  const drawn = { value: 0 }, power = { value: 0 }, lines = SIGNS[who], n = lines.length;
  const shape = d.add(whole(lines.map((line, i) => { const g = new TubeGeometry(new CatmullRomCurve3(line.map(([x, y]) => new Vector3(x, y, 0))), n === 3 ? 4 : 90, n === 3 ? 0.045 : 0.021, 8), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / n); return g; })));
  const look = d.add(new ShaderMaterial({ uniforms: { uDrawn: drawn, uPower: power, uHue: { value: hue } }, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: 'varying float vAt; void main() { vAt = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform float uDrawn, uPower; uniform vec3 uHue; varying float vAt; void main() { if ( vAt > uDrawn || uPower < 0.01 ) discard; gl_FragColor = vec4( ( uHue * 1.3 + 0.45 + 2.5 * smoothstep( uDrawn - 0.06, uDrawn, vAt ) * step( uDrawn, 0.995 ) ) * uPower, 1.0 ); }' }));
  return { shape, look, drawn, power };
}

/** Light that falls from a chandelier: a cone of it in the damp air, and a pool on the ground. Both have the colour of its candles and grow with their number. `uv.y`: 0 at the candles and in the middle of the pool. */
export function fallLook(d: Disposer, glow: Glow, time: { value: number }, pool: boolean): ShaderMaterial {
  return d.add(new ShaderMaterial({ uniforms: { uHue: glow.hue, uMood: glow.mood, uTime: time, uStill }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, polygonOffset: pool, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: 'varying vec3 vV, vN; varying vec2 vUv; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vV = - p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* glsl */`
      uniform vec3 uHue, uMood; uniform float uTime, uStill; varying vec3 vV, vN; varying vec2 vUv;
      void main() {
        float a = vUv.x * 6.28318, t = uTime * ( 1.0 - 0.85 * uStill ), much = 0.12 + 0.88 * uMood.x / 6.0 + 0.5 * uMood.z, d = vUv.y;
        ${pool ? 'float k = pow( max( 0.0, 1.0 - d ), 1.6 ) * ( 0.86 + 0.14 * sin( a * 18.0 + sin( d * 9.0 - t * 0.6 ) * 2.0 ) ) * 0.34;'
    : 'float face = abs( dot( normalize( vV ), normalize( vN ) ) ), k = pow( max( 0.0, 1.0 - d ), 1.5 ) * smoothstep( 0.0, 0.12, d ) * ( 0.7 + 0.3 * sin( a * 9.0 + t * 0.5 ) * sin( a * 5.0 - t * 0.35 ) ) * face * face * smoothstep( 2.2, 8.0, length( vV ) ) * 0.2;'}
        gl_FragColor = vec4( uHue * k * much, 1.0 );
      }` }));
}

/** Stacks of volumes that lie on their sides, each a little turned: to the left and right of whoever sits there, a low one in front, and the rest on the floor. */
const STACKS = [[-0.5, 0.1, 8, TABLE], [0.5, 0.02, 6, TABLE], [0.08, 0.5, 2, TABLE], [-1.15, -0.75, 13, 0], [-1.5, -0.45, 7, 0], [1.2, -0.85, 10, 0], [-1.2, -1.2, 9, 0]] as const, VOLUME = { size: 1.45, thick: 0.0355 } as const;
export function piles(d: Disposer, { geometry: g, scale: { x: unit } }: Mesh): BufferGeometry {
  const { position: p, normal: m, uv, _lamp: lamp } = g.attributes, order = g.index!, all: Record<'position' | 'normal' | 'uv' | '_lamp', number[]> = { position: [], normal: [], uv: [], _lamp: [] }, index: number[] = [], k = (VOLUME.size * unit) / 1e-4; let n = 0;
  for (const [x, z, many, y] of STACKS) for (let i = 0; i < many; i++) {
    const dice = (s: number) => { const v = Math.sin(n * 91.7 + s * 47.3) * 43758.5453; return v - Math.floor(v) - 0.5; }, a = dice(1) * 0.55 + (y ? 0 : 0.5) + (i % 2) * Math.PI, c = Math.cos(a), s = Math.sin(a), lie = (at: BufferAttribute | InterleavedBufferAttribute, j: number, by: number): number[] => { const u = at.getY(j) * by, v = at.getZ(j) * by; return [u * c + v * s, at.getX(j) * by, v * c - u * s]; };
    for (let j = 0; j < p.count; j++) { const q = lie(p, j, k); all.position.push(q[0] + (x + dice(2) * 0.03) / 1e-4, q[1] + (y + VOLUME.thick * VOLUME.size * (i + 0.5)) / 1e-4, q[2] + (z + dice(3) * 0.03) / 1e-4); all.normal.push(...lie(m, j, 1)); all.uv.push(uv.getX(j), uv.getY(j)); all._lamp.push(lamp.getX(j), lamp.getY(j), lamp.getZ(j), 0); }
    // laid on its side it is a mirror image
    for (let j = 0; j < order.count; j += 3) index.push(n * p.count + order.getX(j), n * p.count + order.getX(j + 2), n * p.count + order.getX(j + 1)); n++;
  }
  const out = d.add(new BufferGeometry()); for (const [name, v] of Object.entries(all)) out.setAttribute(name, new Float32BufferAttribute(v, name === 'uv' ? 2 : name === '_lamp' ? 4 : 3)); out.setIndex(index); return out;
}

/** What is written in gold on both sides of the treaty, in metres of the file; and the only page that somebody else needs. */
export function covers(d: Disposer): { shape: BufferGeometry; look: ShaderMaterial; lit: { value: number } } {
  const art = canvasTexture(d, 512, 744, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffc24d'; c.lineWidth = 7; c.strokeRect(34, 34, w - 68, h - 68); c.lineWidth = 2; c.strokeRect(50, 50, w - 100, h - 100); for (const [x, y] of [[50, 50], [w - 50, 50], [50, h - 50], [w - 50, h - 50]]) { c.beginPath(); c.arc(x, y, 26, 0, Math.PI * 2); c.stroke(); }
    neon(c, tr('KOALITIONS'), w / 2, h * 0.24, 78, w * 0.74, '#ffc24d', 900); neon(c, tr('VERTRAG'), w / 2, h * 0.345, 78, w * 0.74, '#ffc24d', 900); c.lineWidth = 4; for (const [x, y] of [[0, -44], [-42, 30], [42, 30]]) { c.beginPath(); c.arc(w / 2 + x, h * 0.58 + y, 58, 0, Math.PI * 2); c.stroke(); } write(c, tr('Band 1: Die Einleitung'), w / 2, h * 0.83, 34, w * 0.7, '#ffdf9a', 700);
  }, true), lit = { value: 1 }; art.anisotropy = 8;
  const side = (x: number) => new PlaneGeometry(0.158, 0.23).rotateY((Math.PI / 2) * Math.sign(x)).translate(x, 0, 0), look = d.add(new ShaderMaterial({ uniforms: { tArt: { value: art }, uLit: lit }, transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'uniform sampler2D tArt; uniform float uLit; varying vec2 vUv; void main() { gl_FragColor = vec4( texture2D( tArt, vUv ).rgb * 1.5 * uLit, 1.0 ); }' }));
  return { shape: d.add(whole([side(0.0186), side(-0.0186)])), look, lit };
}

/** How high each of them is in the file, in metres; where the hands of the clock turn. */
export const TALL = { lamp: 1.041, table: TABLE } as const, AXIS = [0, 1.7319, 0.1255] as const;
type Art = readonly [Texture, Texture];
export interface Pieces { table: Mesh; chair: Mesh; lamp: Mesh; glass: Mesh; plain: { lamp: Mesh; glass: Mesh }; tips: Mesh; clock: Mesh; hour: Mesh; minute: Mesh; book: Mesh; thin: Mesh; art: Record<(typeof ART)[number], Art> }
const ART = ['table', 'chair', 'lamp', 'clock', 'book'] as const;
async function fetched(d: Disposer, low: boolean, gone: () => boolean, names: readonly (typeof ART)[number][]): Promise<{ from(name: string): Mesh; pictures: Texture[] } | null> {
  const load = (name: string) => new TextureLoader().loadAsync(assetUrl(`assets/deal/${name}${low ? '-low' : ''}.webp`));
  const [all, ...pictures] = await Promise.all([read('assets/deal/deal.glb'), ...names.flatMap((n) => [load(n), load(`${n}-n`)])]); if (gone()) { for (const t of pictures) t.dispose(); return null; }
  pictures.forEach((t, i) => { if (i % 2 === 0) t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = low ? 2 : 8; t.needsUpdate = true; d.add(t); });
  return { from: (name) => { const m = all.get(name); if (!m) throw new Error(`Modell fehlt: ${name}`); return m; }, pictures };
}
/** Only the chair of it, for those who sit elsewhere. */
export async function chairOf(d: Disposer, low: boolean, gone: () => boolean): Promise<{ chair: Mesh; art: Art } | null> { const got = await fetched(d, low, gone, ['chair']); return got && { chair: got.from('chair'), art: [got.pictures[0], got.pictures[1]] }; }
/** The files of it. The pictures are read anew each time and given back with it; `low` is a quarter of their size. */
export async function piecesOf(d: Disposer, low: boolean, gone: () => boolean): Promise<Pieces | null> {
  const got = await fetched(d, low, gone, ART); if (!got) return null; const { from, pictures } = got;
  return { table: from('table'), chair: from('chair'), lamp: from('lamp'), glass: from('glass'), plain: { lamp: from('lamp-far'), glass: from('glass-far') }, tips: from('tips'), clock: from('clock'), hour: from('hour'), minute: from('minute'), book: from('book'), thin: from('thin'), art: Object.fromEntries(ART.map((n, i) => [n, [pictures[i * 2], pictures[i * 2 + 1]] as const])) as unknown as Pieces['art'] };
}
