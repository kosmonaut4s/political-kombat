import { BufferAttribute, Color, DynamicDrawUsage, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, type PerspectiveCamera, Sphere, type Texture, Vector4 } from 'three';
import { readFile, readSheet } from '../../../game/engine/assets';
import { assetUrl } from '../../../services/assetUrl';
import { FIT, ON_ROOF, PAINTS } from './BuildingsParts';
import { KINDS } from './BuildingsRecipe';
import { QUIET, RAILS, type Uniforms } from './BuildingsShape';
import { alsoComing } from './BuildingsStuff';
import { NIGHT_GLSL, paint } from './BuildingsWalls';
import { LIFE_GLSL, uLife, uVeil, uWake, WAKE_GLSL } from './LifeField';
import { lookOf } from './PropsNear';
import { AROUND_GLSL, type Frame, GLOW_GLSL, type Shared } from './shared';

/** How far the models are drawn, in metres around the player: with all their corners, and with few, on walls and on roofs. */
const REACH = { LOW: [0, 34, 0, 70], MEDIUM: [18, 75, 24, 170], HIGH: [26, 110, 38, 240], ULTRA: [42, 150, 60, 320] } as const;
/** They are gathered anew once the player has gone so far, and a little beyond where the plain boxes begin, so that there is never neither of the two. */
const STEP = 6, MORE = 1;
/** Of those only the ones that the picture shows are drawn, found out again once the camera has gone so far or turned by so much (radians); around the camera all stay, and at both sides there is room for both. */
const SHIFT = 1.5, TURN = 0.09, AROUND = 16, ROOM = 0.34;
/** Numbers of one model for the chip: its foot and where it looks, its size, its own number and its paint, the foot and the number of its house and its bits. */
const EACH = 12, PLATE = KINDS.indexOf('plate'), FLOWERS = KINDS.indexOf('flowers'), RAIL = KINDS.indexOf('rail');
/** Too small to be seen from the other side of the street: only in the nearest third, and then with all their corners, which saves a draw for each. */
const TINY: ReadonlySet<number> = new Set((['plate', 'bell', 'eye', 'post', 'lion'] as const).map((k) => KINDS.indexOf(k)));
/** Flat on the wall: whoever looks along the street sees them much narrower than they are. */
const FLAT: ReadonlySet<number> = new Set((['portal', 'front', 'gate', 'oak', 'glass', 'slide', 'shutter', 'rail', 'plate'] as const).map((k) => KINDS.indexOf(k)));
/** What blooms in the boxes of a house. */
const PETALS = ['#ff2a22', '#ff5aa0', '#fff2e0', '#a45cff', '#ff9a2e'] as const;

interface Entry { name: string; at: [number, number, number, number]; lod: [number, number, number, number][] }
/** parts.bin, as tools/houses/parts.mjs has written it. */
export function readParts(b: ArrayBuffer): { list: Entry[]; place: Int16Array; sheet: Uint16Array; normal: Int8Array; index: Uint16Array } {
  const [head, n] = new Uint32Array(b, 0, 2), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, head))) as Entry[]; let o = 8 + head;
  const place = new Int16Array(b, o, n * 4); o += n * 8; const sheet = new Uint16Array(b, o, n * 2); o += n * 4; const normal = new Int8Array(b, o, n * 4); o += n * 4;
  const index = new Uint16Array(b.slice(o)); for (const { lod } of list) for (const [first, , from, count] of lod) for (let i = from; i < from + count; i++) index[i] += first;
  return { list, place, sheet, normal, index };
}

const VERT_HEAD = /* glsl */`
attribute vec4 iAt, iBy, iOf; attribute vec2 aSheet; attribute vec4 aLean;
uniform vec3 uPaint[ ${PAINTS.length} ], uPetal[ 5 ]; uniform vec4 uPlate;
varying vec2 vPic; varying vec4 vAt; varying vec3 vRay; flat varying vec3 vT, vO, vX, vY, vZ, vPaint; flat varying vec4 vHome;`;
/** The side of a picture that a corner belongs to says which way is along, up and out of it: z, x, X, y, Z and the back with the front in a mirror, see parts.mjs. */
const VERT = /* glsl */`
vec3 pkO = vec3( iAt.w, 0.0, iBy.x ), pkT = vec3( iBy.x, 0.0, - iAt.w ); int side = int( aLean.w + 0.5 );
vec3 pkX = side == 1 || side == 2 ? vec3( 0.0, 0.0, -1.0 ) : side == 4 ? vec3( -1.0, 0.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ), pkY = side == 3 ? vec3( 0.0, 0.0, -1.0 ) : vec3( 0.0, 1.0, 0.0 ), pkZ = side == 1 ? vec3( 1.0, 0.0, 0.0 ) : side == 2 ? vec3( -1.0, 0.0, 0.0 ) : side == 3 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 0.0, 0.0, side > 3 ? -1.0 : 1.0 );
vec3 objectNormal = pkT * aLean.x + vec3( 0.0, aLean.y, 0.0 ) + pkO * aLean.z;
vX = pkT * pkX.x + pkO * pkX.z; vY = vec3( 0.0, pkY.y, 0.0 ) + pkO * pkY.z; vZ = pkT * pkZ.x + vec3( 0.0, pkZ.y, 0.0 ) + pkO * pkZ.z; vT = pkT; vO = pkO;`;
const PLACE = /* glsl */`
vec3 part = position * vec3( iBy.y, iBy.z, 1.0 ) / 4000.0, transformed = iAt.xyz + pkT * part.x + vec3( 0.0, part.y, 0.0 ) + pkO * part.z;
vPic = aSheet; if ( iOf.w > 9.5 && iOf.w < 10.5 ) { float n = floor( iBy.w * 63.99 ); vPic = uPlate.xy + ( ( aSheet - uPlate.xy ) + vec2( mod( n, 8.0 ), floor( n / 8.0 ) ) * uPlate.zw ) / 8.0; }
{
  int s = int( iOf.y + 0.5 ); float a = float( s & 31 ) / 31.0, b = float( ( s >> 5 ) & 31 ) / 31.0, house = fract( a * 7.31 + b * 3.17 ); vec4 life = lifeAt( iAt.xz + pkO.xz * 1.1 );
  vHome = vec4( woken( life.r, house ), woken( life.g, fract( house * 5.7 ) ), iOf.z + ( iOf.w > 10.5 ? 2.0 : 0.0 ), a ); int paint = int( iOf.w + 0.5 ); vPaint = paint > 10 ? uPetal[ min( paint - 11, 4 ) ] : uPaint[ min( paint, ${PAINTS.length - 1} ) ];
}
vAt = vec4( transformed.x, transformed.y - iOf.x, transformed.z, transformed.y - iAt.y ); vRay = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz - cameraPosition;`;
const FRAG_HEAD = /* glsl */`
uniform sampler2D uSheet, uSkin; uniform float uTime, uCalm, uRoof;
varying vec2 vPic; varying vec4 vAt; varying vec3 vRay; flat varying vec3 vT, vO, vX, vY, vZ, vPaint; flat varying vec4 vHome;
${GLOW_GLSL}${WAKE_GLSL}${NIGHT_GLSL}
#ifdef ROOMS
${AROUND_GLSL}
#endif
vec3 pkGlow, pkN;`;
const FRAG = /* glsl */`
{
  // how many metres of it one pixel is wide. A bar of a door that is thinner than a pixel and a half would come and go with each step: before that the door turns into its mean colour, and at last into the wall behind it. Lamps are made of thinner bars
  bool flat1 = vHome.z > 3.5; vec3 V = normalize( vRay ); float wide = length( dFdx( V ) ) * length( vRay ) / ( flat1 ? max( 0.06, abs( dot( V, vO ) ) ) : 1.0 ), gone = smoothstep( 0.25, 0.6, wide ), blur = smoothstep( 0.008, 0.025, flat1 ? wide : wide * 3.0 );
  // a metre is about a tenth of the sheet; a face that is seen along its plane needs more
  vec2 gx = dFdx( vPic ), gy = dFdy( vPic ); float most = max( wide * 0.1, max( length( gx ), length( gy ) ) ); gx = mix( gx, vec2( most, 0.0 ), blur ); gy = mix( gy, vec2( 0.0, most ), blur ); vec4 c = textureGrad( uSheet, vPic, gx, gy ), s = textureGrad( uSkin, vPic, gx, gy );
  // panes and the gaps of railings are holes: their edge is as soft as a dot is large, and bars that are thinner than a dot cover a part of it
  float cover = clamp( ( c.a / 0.3 - 0.5 ) * clamp( 0.0008 / ( fwidth( vPic.x ) + fwidth( vPic.y ) ), 1.0, 4.0 ) + 0.5, 0.0, 1.0 ) * ( 1.0 - gone ); if ( cover < 0.03 ) discard;
  float y = vAt.y, smooth1 = clamp( s.g * 2.0 - 0.5, 0.0, 1.0 ), shine = clamp( c.a * 1.4286 - 0.4286, 0.0, 1.0 ), still = mod( vHome.z, 2.0 ) > 0.5 ? 0.3 : 1.0; vec3 lin = c.rgb * c.rgb;
  #ifdef PLAIN
  pkN = normalize( vNormalAt );
  #else
  vec2 lean = vec2( s.b - s.g, s.r - s.g ) * 4.0 * ( 1.0 - smoothstep( 0.008, 0.03, wide ) ); pkN = normalize( vX * lean.x + vY * lean.y + vZ * sqrt( max( 0.03, 1.0 - dot( lean, lean ) ) ) );
  #endif
  // the grading of the night makes dark colours stronger than they were mixed, see paint in BuildingsWalls
  float lum = dot( lin, vec3( 0.3, 0.5, 0.2 ) ); vec3 base = pow( max( lin, vec3( 0.0 ) ), vec3( 0.6 ) ) * pow( max( lum, 0.0 ), 0.4 ) * 0.46;
  base = max( base, vec3( 0.042, 0.044, 0.05 ) ); // black paint is not a hole in the picture
  if ( mod( vHome.z, 4.0 ) > 1.5 ) base = mix( base, vPaint * lin.r * 0.75, smoothstep( 0.06, 0.2, lin.r - max( lin.g, lin.b ) ) ); // what blooms has a colour of each house
  else base = mix( base, vPaint * ( lin.g * 3.2 + 0.03 ), s.a );
  // years of nobody being in charge
  base = mix( vec3( dot( base, vec3( 0.3, 0.5, 0.2 ) ) ) * vec3( 0.75, 0.7, 0.6 ), base, 0.35 + 0.65 * vHome.y );
  base *= mix( wlFoot( y, 0.5 ), 1.0, clamp( pkN.y, 0.0, 1.0 ) );
  // the lamps of the street stand before the wall: near the pavement the light comes from above, higher up from below; on a roof there is none
  vec3 street = glowAt( vAt.xz + vO.xz * 1.2 ) * ( 1.0 - uRoof ); street = mix( vec3( dot( street, vec3( 0.3, 0.4, 0.3 ) ) ), street, 0.6 ) / ( 1.0 + 0.5 * max( street.r, max( street.g, street.b ) ) ) / ( 1.0 + y * y * 0.035 );
  float facing = clamp( 0.42 + 0.58 * dot( pkN, vO ) + 0.3 * dot( pkN, vT ) + 0.5 * pkN.y * clamp( ( 5.5 - y ) * 0.35, -1.0, 1.0 ), 0.12, 1.8 ), power = vHome.x;
  pkGlow = base * ( wlNightOn( pkN, y ) * mix( 0.62, 1.0, power ) * ( 0.7 + 0.5 * max( pkN.y, 0.0 ) + 0.3 * uRoof ) + street * 1.7 * facing );
  float graze = 1.0 - abs( dot( V, pkN ) ), fr = smooth1 * smooth1 * ( 0.06 + 0.94 * graze * graze * graze * graze );
  #ifdef ROOMS
  pkGlow += cityIn( vRay + cameraPosition, reflect( V, pkN ), 1.0 + 3.0 * ( 1.0 - smooth1 ) ).rgb * mix( vec3( 1.0 ), base * 3.0, 0.4 ) * fr * 0.8;
  #else
  pkGlow += ( street * 0.5 + vec3( 0.04, 0.05, 0.085 ) ) * fr;
  #endif
  // what shines by itself: lamps, panes, the eyes of machines. In houses that are to be silent it is weak
  pkGlow += lin * shine * 3.4 * still * power * ( 1.0 - 0.6 * uCalm );
  pkGlow = clamp( pkGlow + base * wakeWall( vAt.xz, y ), 0.0, 40.0 ); diffuseColor = vec4( base, cover );
}`;

/** One kind, with all its corners or with few. `data` are the n around the player, `held` those of them that are in the picture. */
interface Many { mesh: Mesh<InstancedBufferGeometry, MeshLambertMaterial>; data: Float32Array; held: InstancedInterleavedBuffer | null; n: number }

/** Draws the doors, lamps, machines and chimneys around the player: each kind is one shape that is put down many times. */
export class Fittings {
  readonly root = new Group();
  /** around which place, and how far on walls and on roofs; the houses leave out their plain boxes there. Nothing until the models have come. */
  readonly near = { value: new Vector4(0, 0, 0, 0) };
  private readonly pieces = new Map<string, { x: number; z: number; fits: Float32Array }>();
  private readonly wall: MeshLambertMaterial; private readonly roof: MeshLambertMaterial;
  private readonly sheets: { uSheet: { value: Texture | null }; uSkin: { value: Texture | null } } = { uSheet: { value: null }, uSkin: { value: null } };
  private sets: Many[] = []; private size = 0; private stale = true; private gone = false;
  private reach: readonly [number, number, number, number] = REACH.HIGH;
  private readonly plate = { value: new Vector4() };
  private last = { ex: 0, ez: 0, fx: 0, fz: 0, limit: 0 };

  constructor(private readonly s: Shared, around: Uniforms) {
    this.root.userData.layer = true; s.world.add(this.root);
    const shared: Uniforms = { ...around, ...this.sheets, uTime: s.uniforms.uTime, uCalm: s.uniforms.uCalm, uGlow: s.uniforms.uGlow, uLife, uVeil, uWake, uPlate: this.plate, uPetal: { value: PETALS.map((c) => new Color(c)) }, uPaint: { value: PAINTS.map((c) => { const p = paint(c); return p.multiplyScalar(0.46); }) as Color[] } };
    const make = (roof: number) => {
      const m = new MeshLambertMaterial({ color: '#ffffff', transparent: true }); // laid over the finished walls, but before all rain and light
      m.customProgramCacheKey = () => 'pk-fittings';
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, shared, { uRoof: { value: roof } });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${LIFE_GLSL}${VERT_HEAD}\nvarying vec3 vNormalAt;`).replace('#include <beginnormal_vertex>', `${VERT}\nvNormalAt = objectNormal;`).replace('#include <begin_vertex>', PLACE);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vNormalAt;${FRAG_HEAD}`).replace('#include <color_fragment>', FRAG).replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( pkN, 0.0 ) ).xyz );').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pkGlow;');
      };
      return m;
    };
    this.wall = make(0); this.roof = make(1); this.quality(s);
    alsoComing(readFile(assetUrl('assets/houses/parts.bin')).then((f) => f.arrayBuffer()).then((b) => { if (!this.gone) this.build(b); }).catch((e: unknown) => { console.warn('Die Türen und Dachaufbauten ließen sich nicht laden.', e); }));
  }
  private build(file: ArrayBuffer) {
    const { list, place, sheet, normal, index } = readParts(file), all = new BufferAttribute(index, 1);
    const shapes = [new BufferAttribute(place, 4), new BufferAttribute(sheet, 2, true), new BufferAttribute(normal, 4)];
    for (const [k, { name, at, lod }] of list.entries()) {
      const kind = KINDS.indexOf(name as never); if (kind !== k) throw new Error(`parts.bin passt nicht: ${name}`);
      if (name === 'plate') this.plate.value.set(at[0], at[1], at[2] - at[0], at[3] - at[1]);
      for (const far of [false, true]) {
        const g = new InstancedBufferGeometry(), [, , from, count] = lod[far ? 1 : 0]; g.setIndex(all); g.setAttribute('position', shapes[0]); g.setAttribute('aSheet', shapes[1]); g.setAttribute('aLean', shapes[2]); g.setAttribute('normal', shapes[2]); g.setDrawRange(from, count); g.boundingSphere = new Sphere(); // nobody asks where it is, and to work it out for each would take time
        const mesh = new Mesh(g, ON_ROOF.has(name as never) ? this.roof : this.wall); mesh.frustumCulled = mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.visible = false; mesh.renderOrder = mesh.material === this.roof ? -8 : -9; // all of them stand where the city stands
        this.sets.push({ mesh, data: new Float32Array(64 * EACH), held: null, n: 0 }); this.root.add(mesh);
      }
    }
    this.room(); this.stale = true;
  }
  /** Gives the lists that have grown their room on the chip. All kinds share their corners, and who throws one shape away takes them from the others as well: so all of them go, and come again with the next picture. */
  private room() {
    if (this.sets.every((s) => s.held?.array.length === s.data.length)) return;
    for (const { mesh } of this.sets) mesh.geometry.dispose();
    for (const s of this.sets) if (s.held?.array.length !== s.data.length) { s.held = new InstancedInterleavedBuffer(new Float32Array(s.data.length), EACH); s.held.setUsage(DynamicDrawUsage); for (const [i, name] of ['iAt', 'iBy', 'iOf'].entries()) s.mesh.geometry.setAttribute(name, new InterleavedBufferAttribute(s.held, 4, i * 4)); }
  }

  quality({ q }: Shared) {
    this.reach = REACH[q.id as keyof typeof REACH]; this.stale = true;
    const level = q.detail ? 'ROOMS' : q.id === 'LOW' ? 'PLAIN' : 'FRAMES'; for (const m of [this.wall, this.roof]) if (!m.defines || !(level in m.defines)) { m.defines = { [level]: '' }; m.needsUpdate = true; }
    this.sharpen(q.detail ? 1 : 0.5, q.anisotropy);
  }
  /** The two sheets as sharp as the level wants them; the ones that are there stay until the new ones have come. */
  private sharpen(size: number, anisotropy: number) {
    if (size <= this.size) return; const had = this.size; this.size = size;
    alsoComing(Promise.all(['parts', 'parts-skin'].map(async (name) => {
      const t = await readSheet(assetUrl(`assets/houses/${name}.webp`), false, size); t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, anisotropy); t.needsUpdate = true;
      if (!this.gone) await this.s.gr.upload([t]); return t;
    })).then(([a, b]) => {
      if (this.gone || this.size !== size) { a.dispose(); b.dispose(); return; }
      const { uSheet, uSkin } = this.sheets; uSheet.value?.dispose(); uSkin.value?.dispose(); uSheet.value = a; uSkin.value = b; this.stale = true;
    }).catch(() => { this.size = had; console.warn('Die Bilder der Türen und Dachaufbauten ließen sich nicht laden.'); }));
  }

  /** x and z are the middle of the piece. */
  add(key: string, x: number, z: number, fits: Float32Array) { this.pieces.set(key, { x, z, fits }); this.stale = true; }
  remove(key: string) { if (this.pieces.delete(key)) this.stale = true; }

  update({ lens, floor }: Frame) {
    if (!this.sets.length || !this.sheets.uSkin.value) return;
    const again = this.gather(lens, floor), { ex, ez, fx, fz, cos } = lookOf(lens, 0, 0), { last } = this, all = cos < -1 || !!this.s.rear?.on, limit = all ? -2 : Math.cos(Math.min(Math.PI, Math.acos(cos) + ROOM));
    if (!again && Math.hypot(ex - last.ex, ez - last.ez) < SHIFT && Math.abs(limit - last.limit) < 0.03 && (all || fx * last.fx + fz * last.fz > Math.cos(TURN))) return;
    this.last = { ex, ez, fx, fz, limit };
    for (const { mesh, data, held, n } of this.sets) {
      const to = held!.array; let k = 0;
      for (let i = 0; i < n * EACH; i += EACH) { const dx = data[i] - ex, dz = data[i + 2] - ez, d = Math.hypot(dx, dz); if (d > AROUND && dx * fx + dz * fz < limit * d) continue; for (let j = 0; j < EACH; j++) to[k++] = data[i + j]; }
      mesh.visible = k > 0; mesh.geometry.instanceCount = k / EACH; if (k) { held!.clearUpdateRanges(); held!.addUpdateRange(0, k); held!.needsUpdate = true; }
    }
  }
  /** Lists what is around the player, if they have gone on since the last time. */
  private gather(lens: PerspectiveCamera, floor: number): boolean {
    const { x, y, z } = lens.position, at = this.near.value, [fullWall, wall, fullRoof, roof] = this.reach, up = Math.max(0, y - floor - 12);
    // whoever flies is further away from all of it than the map says
    const low = (r: number, h: number) => (r > h ? Math.sqrt(r * r - h * h) : 0), w = low(wall, up), r = this.s.q.id === 'LOW' && !up ? 0 : low(roof, Math.max(0, up - 20)); /* from the street of the lowest level the plain boxes on the roofs are enough */ if (!this.stale && Math.hypot(at.x - x, at.y - z) < STEP && Math.abs(at.z - w) < STEP && Math.abs(at.w - r) < STEP) return false;
    this.stale = false; at.set(x, z, w, r); for (const s of this.sets) s.n = 0;
    const nearWall = low(fullWall, up), nearRoof = low(fullRoof, Math.max(0, up - 20));
    for (const { x: px, z: pz, fits } of this.pieces.values()) {
      const most = Math.max(w, r) + 140; if (Math.abs(px - x) > most || Math.abs(pz - z) > most) continue;
      for (let o = 0; o < fits.length; o += FIT) {
        const kind = fits[o], high = ON_ROOF.has(KINDS[kind]), tiny = TINY.has(kind), d = Math.hypot(fits[o + 1] + px - x, fits[o + 3] + pz - z); if (d > (high ? r : kind === RAIL ? Math.min(w, RAILS) : tiny ? w * 0.35 : w) + MORE || !(high ? r : w)) continue;
        const set = this.sets[kind * 2 + (tiny && nearWall || d < (high ? nearRoof : nearWall) * (kind === FLOWERS ? 0.45 : 1) ? 0 : 1)]; if ((set.n + 1) * EACH > set.data.length) { const more = new Float32Array(set.data.length * 2); more.set(set.data); set.data = more; }
        const to = set.data, i = set.n++ * EACH;
        to[i] = fits[o + 1] + px; to[i + 1] = fits[o + 2]; to[i + 2] = fits[o + 3] + pz; to[i + 3] = fits[o + 4]; to[i + 4] = fits[o + 5]; to[i + 5] = fits[o + 6]; to[i + 6] = fits[o + 7]; to[i + 7] = fits[o + 12];
        to[i + 8] = fits[o + 8]; to[i + 9] = fits[o + 9]; to[i + 10] = (fits[o + 10] & QUIET ? 1 : 0) + (FLAT.has(kind) ? 4 : 0); to[i + 11] = kind === PLATE ? 10 : kind === FLOWERS ? 11 + (fits[o + 9] % PETALS.length) : fits[o + 11];
      }
    }
    this.room(); return true;
  }
  dispose() {
    this.gone = true; for (const { mesh } of this.sets) mesh.geometry.dispose(); this.sets = []; this.pieces.clear();
    this.sheets.uSheet.value?.dispose(); this.sheets.uSkin.value?.dispose(); this.wall.dispose(); this.roof.dispose(); this.root.removeFromParent();
  }
}
