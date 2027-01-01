import { LIFE_GLSL, uLife } from './LifeField';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import type { QualityId } from '@/game/rendering/quality';
import { NEON, SIGN } from '../../city/format';
import { AIR, type Flash } from '../../guide/headlines';
import { CELLS as SQUARES, CHUNK, type Chunk, chunkOf, keyOf } from '../../core/chunk';
import { CELLS, drawInk, type Ink, INK_GLSL, inkReady } from './MediaArt';
import { print, sheet } from './MediaNews';
import { ribbonLook, ribbonMesh, ribbons } from './MediaRibbon';
import { DEEP_F, FLAT_F, NEWS_F, SHOW_V, SHOWS } from './MediaShows';
import { Press } from './Press';
import type { Aim } from '../press';
import { type Frame, type Layer, type Shared, uStill } from './shared';
import { Hangings, type Hung, Sideways } from './SignsPlace';
import { type End, SignShape } from './SignsShape';

/** Room for the small pictures of the walls on the large one. There are never more than 23 walls loaded at once; one more would stay dark. */
const ACROSS = 6, DOWN = 4, MOST = ACROSS * DOWN, EDGE = 4;
/** Lamps along the longer side of a wall with the edge around it, and every how many pictures of the game it gets a new one. */
const LAMPS: Readonly<Record<QualityId, readonly [number, number]>> = { LOW: [160, 3], MEDIUM: [208, 2], HIGH: [256, 1], ULTRA: [320, 1] };
const WIDE = 16, CUTS = 16;
/** Metres that a wall of lamps stands off the house: past its balconies, which would cut through the picture otherwise. */
const OUT = 1.2;
/** Metres in front of a wall and beside it that its light reaches on the ground. */
const REACH = 24, ASIDE = 9;
/** Shows that also look good on a very wide wall. */
const PANORAMA = [6, 7, 11, 13, 0];

/** One wall that is there: how it is mounted, its room on the large picture, and what it shows. */
interface Wall extends Hung { room: number; show: number; bend: number; luck: number; nx2: number; ny2: number }

/** The screen (part 0), the box behind it (1), the frame (2), tubes above and below (3) and the gangway for whoever changes the lamps (4). A depth of -1 means: at the wall of the house. */
function body(): BufferGeometry {
  const s = new SignShape(), L = (m: number): End => [-0.5, -m], R = (m: number): End => [0.5, m];
  for (let i = 0; i < CUTS; i++) { const a: End = [-0.5 + i / CUTS, 0], b: End = [-0.5 + (i + 1) / CUTS, 0]; s.face(0, [0, 0, 1], [[a, [-0.5, 0], 0], [b, [-0.5, 0], 0], [b, [0.5, 0], 0], [a, [0.5, 0], 0]]); }
  // without a front: nobody sees it behind the screen, and from afar the two would flicker through each other
  s.block(1, L(0.2), R(0.2), L(0.2), R(0.2), -1, -0.03, -1, CUTS);
  s.block(2, L(0.24), R(0.24), [0.5, 0], [0.5, 0.24], -0.06, 0.16, 2, CUTS).block(2, L(0.24), R(0.24), [-0.5, -0.24], [-0.5, 0], -0.06, 0.16, 2, CUTS).block(2, L(0.24), L(0), L(0), R(0), -0.06, 0.16).block(2, R(0), R(0.24), L(0), R(0), -0.06, 0.16);
  s.block(3, L(0.2), R(0.2), [0.5, 0.27], [0.5, 0.34], 0.02, 0.1, 3, CUTS).block(3, L(0.2), R(0.2), [-0.5, -0.34], [-0.5, -0.27], 0.02, 0.1, 3, CUTS);
  s.block(4, L(0.5), R(0.5), [-0.5, -1.62], [-0.5, -1.54], -1, 0.95, 4, CUTS); for (const y of [-0.98, -0.6]) s.block(4, L(0.5), R(0.5), [-0.5, y - 0.02], [-0.5, y + 0.02], 0.9, 0.94, 4, CUTS);
  for (let i = 0; i <= 12; i++) { const x = i / 12 - 0.5; s.block(4, [x, -0.02], [x, 0.02], [-0.5, -1.55], [-0.5, -0.58], 0.9, 0.94); }
  for (const x of [-0.45, -0.15, 0.15, 0.45]) { s.block(4, [x, -0.05], [x, 0.05], [-0.5, -1.72], [-0.5, -1.62], -1, 0.8).block(1, [x, -0.9], [x, 0.9], [0.5, 0.2], [0.5, 0.62], -0.24, 0.02); s.cable(4, [[[x, 0], [-0.5, -1.7], 0.5], [[x, 0], [-0.5, -2.9], -1]], 0.05); }
  s.cable(1, [[[0.5, 0.05], [-0.5, 0.4], -0.2], [[0.5, 0.42], [-0.5, -0.6], -0.2], [[0.5, 0.3], [-0.5, -2.6], -0.24], [[0.5, 0.36], [-0.5, -4.2], -0.26]], 0.035);
  return s.done();
}

const PLACE = /* glsl */`
uniform vec2 uAll; flat varying vec4 vTile; flat varying vec3 vHue; mat3 about( float a ) { float c = cos( a ), s = sin( a ); return mat3( c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c ); }
uniform vec3 uNeon[ 6 ]; flat varying float vPower; ${LIFE_GLSL}`;
/** The matrix of an instance: middle and turn | width, height, bend, chance | corner on the large picture and size, in lamps | depth of the box, hue. */
const BODY_V = /* glsl */`${PLACE}
#include <fog_pars_vertex>
attribute vec3 aOff; attribute float aPart; flat varying float vPart, vLuck; varying vec2 vAt; varying vec3 vN, vE; varying float vZ;
void main() {
  vPower = woken( lifeAt( instanceMatrix[ 0 ].xz ).r, 0.35 + 0.6 * luckAt( instanceMatrix[ 0 ].xz ) ); vec4 at = instanceMatrix[ 0 ], s = instanceMatrix[ 1 ], w = instanceMatrix[ 3 ]; vTile = instanceMatrix[ 2 ]; vHue = uNeon[ int( w.y ) ]; vPart = aPart; vLuck = s.w;
  vec3 p = vec3( position.xy * s.xy, 0.0 ) + aOff, n = normal; float x = clamp( p.x / s.x * 2.0, -1.0, 1.0 ); vAt = p.xy / s.xy + 0.5; vZ = aOff.z;
  // it bulges, or it runs in two waves; at both ends it is back at the wall
  float out_ = s.z > 0.0 ? s.z * ( 1.0 - x * x ) : - s.z * ( 0.5 - 0.5 * cos( 6.2832 * ( x + 1.0 ) ) ), slope = ( s.z > 0.0 ? -2.0 * s.z * x : - s.z * 3.1416 * sin( 6.2832 * ( x + 1.0 ) ) ) / ( s.x * 0.5 );
  p.z = aOff.z < -0.9 ? - w.x : p.z + out_; if ( abs( n.z ) > 0.5 ) n = normalize( vec3( - slope * n.z, 0.0, n.z ) );
  mat3 turn = about( at.w ); vec4 mvPosition = modelViewMatrix * vec4( at.xyz + turn * p, 1.0 ); vN = n; vE = transpose( turn ) * ( transpose( mat3( modelViewMatrix ) ) * - mvPosition.xyz );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BODY_F = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uPicture; uniform vec2 uAll; uniform float uCalm, uGain, uTime;
flat varying vec4 vTile; flat varying vec3 vHue; flat varying float vPart, vLuck; varying vec2 vAt; varying vec3 vN, vE; varying float vZ; flat varying float vPower;
void main() {
  vec3 c, n = normalize( vN ), v = normalize( vE ); float power = ( 1.0 - uCalm ) * vPower;
  if ( vPart < 0.5 ) {
    vec2 g = vAt * vTile.zw, lamp = clamp( floor( g ), vec2( 0.0 ), vTile.zw - 1.0 ), d = fract( g ) - 0.5; float wide = max( length( dFdx( g ) ), length( dFdy( g ) ) ), melt = smoothstep( 0.28, 0.7, wide );
    // from close by every lamp by itself, from afar the smaller pictures: what is finer than a pixel would only shimmer
    vec3 all = texture2D( uPicture, ( vTile.xy + g ) / uAll ).rgb, one = texelFetch( uPicture, ivec2( vTile.xy + lamp ), 0 ).rgb;
    float dot_ = 1.0 - smoothstep( 0.37 - wide * 0.6, 0.41 + wide * 0.6, length( d ) ); one *= dot_ * 1.62 + 0.16;
    vec2 m = abs( fract( g / 32.0 ) - 0.5 ) * 32.0; float seam = 1.0 - 0.4 * smoothstep( 15.55 - wide, 15.95, max( m.x, m.y ) ) / ( 1.0 + wide * 2.0 );
    // the same cabinet has been out of order for years
    vec2 box = floor( g / 32.0 ); float dead = step( 0.5, vLuck ) * step( abs( box.x - floor( fract( vLuck * 37.0 ) * 7.0 ) ) + box.y, 0.1 );
    c = vec3( 0.006, 0.006, 0.012 ) + mix( one, all, melt ) * seam * ( 0.55 + 0.45 * abs( dot( n, v ) ) ) * uGain * power * ( 1.0 - 0.7 * dead );
  } else {
    // metal that is lit by the picture next to it, by the sky and by the street
    vec2 q = clamp( vAt, vec2( 0.06 ), vec2( 0.94 ) ); vec3 glow = textureLod( uPicture, ( vTile.xy + q * vTile.zw ) / uAll, 4.0 ).rgb * power;
    c = vec3( 0.028, 0.028, 0.045 ) * ( 0.6 + 0.4 * n.y ) + vHue * 0.012;
    if ( vPart < 1.5 ) c *= 0.7 + 0.3 * step( 0.16, fract( vAt.y * 40.0 ) );
    else if ( vPart < 2.5 ) c += glow * ( n.z > 0.5 ? 0.05 : 0.3 );
    else if ( vPart < 3.5 ) c = vHue * 1.7 * power + 0.03;
    else c = c * 1.4 + glow * ( abs( n.y ) > 0.5 ? 0.22 : 0.1 );
  }
  gl_FragColor = vec4( c, 1.0 );
  #include <fog_fragment>
}`;
/** The light on the front of the house around a wall: every place takes the colour of the edge next to it. */
const WASH_V = /* glsl */`${PLACE}
uniform float fogDensity; varying vec2 vQ; flat varying vec3 vHalf; varying float vFade;
void main() {
  vPower = woken( lifeAt( instanceMatrix[ 0 ].xz ).r, 0.35 + 0.6 * luckAt( instanceMatrix[ 0 ].xz ) ); vec4 at = instanceMatrix[ 0 ], s = instanceMatrix[ 1 ]; vTile = instanceMatrix[ 2 ]; vHue = uNeon[ int( instanceMatrix[ 3 ].y ) ]; vHalf = vec3( s.xy * 0.5, min( 5.0, 1.6 + s.x * 0.17 ) ); vQ = position.xy * 2.0 * ( vHalf.xy + vHalf.z );
  vec4 mv = modelViewMatrix * vec4( at.xyz + about( at.w ) * vec3( vQ, 0.06 - instanceMatrix[ 3 ].x ), 1.0 ); vFade = exp( - fogDensity * fogDensity * mv.z * mv.z ); gl_Position = projectionMatrix * mv;
}`;
const WASH_F = /* glsl */`uniform sampler2D uPicture; uniform vec2 uAll; uniform float uCalm;
flat varying vec4 vTile; flat varying vec3 vHue; varying vec2 vQ; flat varying vec3 vHalf; varying float vFade; flat varying float vPower;
void main() {
  vec2 q = clamp( vQ, - vHalf.xy, vHalf.xy ); float d = length( vQ - q ) / vHalf.z, fall = max( 1.0 - d, 0.0 );
  gl_FragColor = vec4( ( textureLod( uPicture, ( vTile.xy + clamp( q / vHalf.xy * 0.5 + 0.5, vec2( 0.09 ), vec2( 0.91 ) ) * vTile.zw ) / uAll, 4.6 ).rgb + vHue * 0.06 ) * fall * fall * fall * vFade * vPower * 0.75 * ( 1.0 - uCalm ), 1.0 );
}`;
/** The light on the ground in front of it, blurred so far that only the movement and the colours are left. */
const SPILL_V = /* glsl */`${LIFE_GLSL} uniform float fogDensity; attribute vec4 aAt, aTile; flat varying vec4 vTile; varying vec4 vAt; varying float vFade;
void main() { vTile = aTile; vAt = aAt; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vFade = pow( max( 0.0, lifeAt( position.xz ).r ), 3.0 ) * exp( - fogDensity * fogDensity * mv.z * mv.z ); gl_Position = projectionMatrix * mv; }`;
const SPILL_F = /* glsl */`uniform sampler2D uPicture; uniform vec2 uAll; uniform float uCalm; flat varying vec4 vTile; varying vec4 vAt; varying float vFade;
void main() {
  float side = max( abs( vAt.x ) - vAt.z * 0.5, 0.0 ), u = clamp( vAt.x / vAt.z + 0.5, 0.14, 0.86 ), v = clamp( 0.12 + vAt.y / ${REACH}.0 * 0.7, 0.14, 0.86 ); vec2 far = vec2( side / ${ASIDE}.0, max( vAt.y, 0.0 ) / ${REACH}.0 );
  vec3 c = textureLod( uPicture, ( vTile.xy + vec2( u, v ) * vTile.zw ) / uAll, 5.0 ).rgb * 0.7 + textureLod( uPicture, ( vTile.xy + 0.5 * vTile.zw ) / uAll, 6.0 ).rgb * 0.4;
  float l = max( 0.0, 1.0 - dot( far, far ) ); gl_FragColor = vec4( c * l * l * smoothstep( -1.0, 3.0, vAt.y ) * 0.34 * vFade * ( 1.0 - uCalm ), 1.0 );
}`;

/** Which show runs where. With these numbers the same one never hangs twice within 260 metres; they were found by trying all of them on the walls that there are. */
const showAt = (x: number, z: number, many: number) => { const k = (Math.floor(x / 40) + 5 * Math.floor(z / 40) + 6) % SHOWS.all; return ((k + SHOWS.all) % SHOWS.all) % many; };
const chance = (x: number, z: number) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Walls of lamps on the large fronts and bands of them around the towers. The shows are painted small, one point for each lamp; walls, frames, house and street then only look it up. */
export class Media implements Layer {
  private readonly root = new Group();
  private readonly pieces = new Hangings();
  private readonly ground = new Map<string, Chunk>();
  private readonly bands = new Map<string, Mesh>();
  private readonly uniforms;
  private readonly screens: InstancedMesh;
  private readonly wash: InstancedMesh;
  private readonly spill: Mesh;
  private readonly ribbon: ShaderMaterial;
  /** what paints the shows: a scene of its own, without depth and light */
  private readonly stage = new Scene();
  private readonly lens = new OrthographicCamera();
  private readonly shows: InstancedMesh[];
  private readonly picture = new WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, colorSpace: SRGBColorSpace });
  private readonly view = new Sideways();
  private readonly rooms = new Map<string, number>();
  private walls: Wall[] = [];
  private ink: Ink | null = null;
  private size = 0;
  private every = 1;
  private turn = 0;
  private ready = false;
  /** the news: what is written in them, the camera that looks at the player, and how it is told where */
  private readonly paper = sheet(); readonly press = new Press(); private aim: ((seconds: number) => Aim) | null = null;
  private gone = false;

  constructor(private readonly s: Shared) {
    const u = this.uniforms = {
      ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime, uCalm: s.uniforms.uCalm, uLife, uStill, uPicture: { value: this.picture.texture }, uAll: { value: new Vector2(1, 1) }, uGain: { value: 2 },
      uInk: { value: null as Ink['texture'] | null }, uCell: { value: Array.from({ length: CELLS }, () => new Vector4()) }, uWide: { value: Array.from({ length: CELLS }, () => 1) }, uNeon: { value: NEON.map((c) => new Vector3(...c)) },
      uFlash: { value: new Vector4(0, AIR, 0, 0) }, uHead: { value: this.paper.head }, uUrgent: { value: this.paper.flash }, uPlace: { value: this.paper.place }, uTape: { value: this.paper.tape }, uPaper: { value: this.paper.texture }, uPress: { value: this.press.target.texture },
    };
    const light = { uniforms: u, fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending } as const, many = (g: BufferGeometry, m: ShaderMaterial, order = 0) => { const mesh = new InstancedMesh(g, m, MOST); mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = order; return mesh; };
    this.screens = many(body(), new ShaderMaterial({ uniforms: u, fog: true, vertexShader: BODY_V, fragmentShader: BODY_F }));
    this.wash = many(new PlaneGeometry(1, 1), new ShaderMaterial({ ...light, vertexShader: WASH_V, fragmentShader: WASH_F }), 9); this.wash.instanceMatrix = this.screens.instanceMatrix;
    this.spill = new Mesh(new BufferGeometry(), new ShaderMaterial({ ...light, vertexShader: SPILL_V, fragmentShader: SPILL_F, side: DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.spill.renderOrder = 8; this.spill.frustumCulled = false; this.spill.visible = false;
    this.ribbon = ribbonLook(u, Number(/STRIP = (\d+)/.exec(INK_GLSL)![1]));
    this.root.userData.layer = true; this.root.add(this.screens, this.wash, this.spill); s.world.add(this.root);
    const paper = new PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
    this.shows = [FLAT_F, DEEP_F, NEWS_F].map((fragmentShader) => many(paper, new ShaderMaterial({ uniforms: u, vertexShader: SHOW_V, fragmentShader, depthTest: false, depthWrite: false })));
    this.stage.add(...this.shows); this.stage.matrixWorldAutoUpdate = false;
    this.quality(s);
    const begin = () => {
      if (this.gone) return;
      const ink = this.ink = drawInk(1); u.uInk.value = ink.texture; u.uCell.value = ink.cells; u.uWide.value = ink.wide; this.ribbon.uniforms.uInk.value = ink.texture; this.ribbon.uniforms.uCell.value = ink.cells;
      // both programs are large; the walls stay dark until the driver has them, instead of stopping the game
      const { gl } = s.gr, old = gl.getRenderTarget(); gl.setRenderTarget(this.picture); const wait = s.gr.prepare(this.stage, this.lens as never); gl.setRenderTarget(old);
      void wait.then(() => { this.ready = true; });
    };
    inkReady().then(begin, begin);
  }

  quality({ q }: Shared) {
    const [size, every] = LAMPS[q.id]; this.every = every; this.press.quality(q.id); this.uniforms.uGain.value = q.bloom ? 1.9 : 1.6; this.picture.texture.anisotropy = q.anisotropy;
    // phones do without the large transparent sheets on the ground
    this.spill.userData.on = q.id !== 'LOW'; this.spill.visible = q.id !== 'LOW' && this.walls.length > 0;
    if (size !== this.size) { this.size = size; this.picture.setSize(ACROSS * size, DOWN * size); this.uniforms.uAll.value.set(ACROSS * size, DOWN * size); this.gather(); }
  }

  add(c: Chunk, key: string) {
    if (!c.city) return;
    this.pieces.add(c, key); this.ground.set(key, c); this.gather();
    const g = ribbons(c); if (g) { const m = ribbonMesh(g, this.ribbon); this.bands.set(key, m); this.root.add(m); }
  }
  remove(key: string) {
    if (!this.ground.delete(key)) return;
    this.pieces.remove(key); this.gather();
    const m = this.bands.get(key); if (m) { m.removeFromParent(); m.geometry.dispose(); this.bands.delete(key); }
  }

  /** Finds out which walls there are, gives each of them a room on the large picture for as long as it stays, and puts their light on the ground. */
  private gather() {
    const name = (g: Hung) => `${g.x.toFixed(1)} ${g.z.toFixed(1)}`, all = [...this.pieces.all()].filter((g) => g.type === SIGN.wall), names = new Set(all.map(name));
    for (const n of this.rooms.keys()) if (!names.has(n)) this.rooms.delete(n);
    const taken = new Set(this.rooms.values()), free = Array.from({ length: MOST }, (_, i) => i).filter((i) => !taken.has(i));
    this.walls = all.flatMap((g): Wall[] => {
      const n = name(g), room = this.rooms.get(n) ?? free.shift(); if (room === undefined) return [];
      this.rooms.set(n, room); const most = this.size - 2 * EDGE, luck = chance(g.x, g.z), wide = g.w / g.h;
      return [{ ...g, room, luck, show: wide > 1.9 ? PANORAMA[showAt(g.x, g.z, PANORAMA.length)] : showAt(g.x, g.z, SHOWS.all), bend: luck < 0.36 ? Math.min(1.7, g.w * 0.085) : luck < 0.56 ? -Math.min(1.1, g.w * 0.06) : 0, nx2: wide > 1 ? most : Math.round(most * wide), ny2: wide > 1 ? Math.round(most / wide) : most }];
    });
    this.light();
  }

  private height(x: number, z: number, own: Chunk): number {
    const c = this.ground.get(keyOf(chunkOf(x), chunkOf(z))) ?? own, side = CHUNK / SQUARES, at = (v: number) => Math.min(SQUARES, Math.max(0, Math.round(v / side)));
    return c.heights[at(z - c.cz * CHUNK) * (SQUARES + 1) + at(x - c.cx * CHUNK)];
  }
  /** The squares of the ground in front of the walls once more, a finger's breadth higher. */
  private light() {
    const pos: number[] = [], at: number[] = [], tile: number[] = [], idx: number[] = [], side = CHUNK / SQUARES;
    for (const w of this.walls) {
      const own = this.ground.get(keyOf(chunkOf(w.x), chunkOf(w.z))); if (!own) continue;
      const half = w.w / 2 + ASIDE, mx = w.x + (w.nx * REACH) / 2, mz = w.z + (w.nz * REACH) / 2, rx = Math.abs(w.nz) * half + (Math.abs(w.nx) * REACH) / 2, rz = Math.abs(w.nx) * half + (Math.abs(w.nz) * REACH) / 2, x0 = Math.floor((mx - rx) / side), z0 = Math.floor((mz - rz) / side), nx = Math.ceil((mx + rx) / side) - x0 + 1, nz = Math.ceil((mz + rz) / side) - z0 + 1, first = pos.length / 3, corner = this.corner(w);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (x0 + i) * side, z = (z0 + j) * side, dx = x - w.x, dz = z - w.z; pos.push(x, this.height(x, z, own) + 0.03, z); at.push(dx * w.nz - dz * w.nx, dx * w.nx + dz * w.nz, w.w, w.h); tile.push(...corner, w.nx2, w.ny2); }
      const near = (i: number, j: number) => { const o = (first + j * nx + i) * 4; return at[o + 1] > -side && at[o + 1] < REACH + side && Math.abs(at[o]) < half + side; };
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) if (near(i, j) || near(i + 1, j + 1) || near(i + 1, j) || near(i, j + 1)) { const nw = first + j * nx + i, sw = nw + nx; idx.push(nw, sw, nw + 1, nw + 1, sw, sw + 1); }
    }
    const g = new BufferGeometry(); for (const [n, a, k] of [['position', pos, 3], ['aAt', at, 4], ['aTile', tile, 4]] as const) g.setAttribute(n, new BufferAttribute(new Float32Array(a), k));
    g.setIndex(idx); this.spill.geometry.dispose(); this.spill.geometry = g; this.spill.visible = this.spill.userData.on === true && idx.length > 0;
  }
  private corner(w: Wall): [number, number] { return [(w.room % ACROSS) * this.size + EDGE, Math.floor(w.room / ACROSS) * this.size + EDGE]; }

  /** All walls break off what they show and report this for AIR seconds. `aim`: how the camera looks at the player then. */
  report(news: Flash, aim: (seconds: number) => Aim) { print(this.paper, news); this.uniforms.uFlash.value.set(0, AIR, 1, 0); this.press.point(null); this.aim = aim; }
  /** The walls that are there. */
  get fronts(): readonly Hung[] { return this.walls; }
  private tell(dt: number, seen: boolean) {
    const f = this.uniforms.uFlash.value; if (!f.z) return;
    f.x += dt; if (f.x >= f.y) { f.z = 0; this.aim = null; this.press.point(null); return; }
    // the camera is only there for somebody who can see a wall; the picture it has made before stays
    f.w = this.press.there ? 1 : 0; if (seen && this.aim) this.press.point(this.aim(f.x)); else if (this.press.on) this.press.rest();
  }

  update({ lens, dt }: Frame) {
    const { walls, screens, wash, shows, view, size } = this, to = screens.instanceMatrix.array, { x: ex, y: ey, z: ez } = lens.position, news = this.uniforms.uFlash.value.z > 0; let n = 0, seen = false;
    view.look(lens, this.s.rear?.on); this.turn++; for (const m of shows) m.count = 0;
    for (const w of walls) {
      if (!view.sees(w.x, w.z, w.w * 0.5 + 6)) continue;
      const cx = (w.room % ACROSS) * size + EDGE, cy = Math.floor(w.room / ACROSS) * size + EDGE, dx = ex - w.x, dz = ez - w.z, ahead = dx * w.nx + dz * w.nz, o = n++ * WIDE;
      to[o] = w.x + w.nx * OUT; to[o + 1] = w.y; to[o + 2] = w.z + w.nz * OUT; to[o + 3] = w.turn; to[o + 4] = w.w; to[o + 5] = w.h; to[o + 6] = w.bend; to[o + 7] = w.luck; to[o + 8] = cx; to[o + 9] = cy; to[o + 10] = w.nx2; to[o + 11] = w.ny2; to[o + 12] = 0.33 + OUT + w.far; to[o + 13] = w.hue;
      seen ||= ahead > 0;
      // seen from behind it only needs to be there; one far away gets a new picture less often
      if (!this.ready || ahead < 0 || (this.turn + w.room) % (this.every * (dx * dx + dz * dz > 40000 ? 3 : 1))) continue;
      const m = shows[news ? 2 : w.show < SHOWS.flat ? 0 : 1], a = m.instanceMatrix.array, k = m.count++ * WIDE, half = w.h / 2, far = Math.min(14, Math.max(1.9, ahead / half)), side = (dx * w.nz - dz * w.nx) / half;
      // the eye is raised almost to the middle of the wall: from the street one would only see the ceilings of the rooms behind it
      a[k] = cx; a[k + 1] = cy; a[k + 2] = w.nx2; a[k + 3] = w.ny2; a[k + 4] = w.show; a[k + 5] = w.hue; a[k + 8] = Math.min(far, Math.max(-far, side * 0.8)); a[k + 9] = Math.min(1, Math.max(-0.5, ((ey - w.y) / half) * 0.2)); a[k + 10] = far; a[k + 11] = w.luck * 90;
    }
    this.tell(dt, seen); screens.count = wash.count = n; screens.visible = wash.visible = n > 0; screens.instanceMatrix.needsUpdate = true;
    let some = false; for (const m of shows) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.visible; some ||= m.visible; }
    if (!some) return;
    const { gl } = this.s.gr, old = gl.getRenderTarget(), clear = gl.autoClear;
    gl.autoClear = false; gl.setRenderTarget(this.picture); gl.render(this.stage, this.lens); gl.setRenderTarget(old); gl.autoClear = clear;
  }
  hidden() { return [this.spill]; }

  dispose() {
    this.gone = true;
    for (const m of [this.screens, this.wash, ...this.shows]) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); m.dispose(); }
    for (const m of this.bands.values()) m.geometry.dispose();
    this.spill.geometry.dispose(); (this.spill.material as ShaderMaterial).dispose(); this.ribbon.dispose(); this.picture.dispose(); this.ink?.texture.dispose(); this.paper.texture.dispose(); this.press.dispose(); this.pieces.clear(); this.root.removeFromParent();
  }
}
