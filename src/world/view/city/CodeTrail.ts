import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, DataUtils, HalfFloatType, LinearFilter, Matrix4, Points, RepeatWrapping, RGFormat, ShaderMaterial, Vector2, Vector4 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { districtAt, within } from '../../city/life';
import { FACE_GLSL, life, span } from './LifeField';
import { type Frame, type Shared, uStill } from './shared';
import { HAZE } from './SkyDome';

/** Metres between two points of the picture that says when the pattern gets where, and how many of them it has to each side; after so many metres it repeats itself. */
const POINT = 4, SIDE = 128, SPAN = POINT * SIDE;
/** Seconds the pattern stays at a place, and after which it may come there again; metres it climbs up a wall in each second; how far away it is seen. */
export const LASTS = 7.5, AGAIN = 14; const CLIMB = 15, SEEN = 240;
/** Signs that whirl up behind whoever runs, and how many places of their way are remembered for that. */
const SIGNS: Readonly<Record<QualityId, number>> = { LOW: 260, MEDIUM: 600, HIGH: 1300, ULTRA: 1800 }, MOST = 1800, WAY = 40;
/** What the city is written in. */
const CODE = '0123456789ABCDEF{}[]<>()/;:=+*#%&§$?!~^|_-01BERLIN10AMTÄÖÜ011001';
/** And what the budget is written in, where that is what it was dark for. */
const BUDGET = '§%€§%€+-+-=≠≤≥?!ROTGELBGRÜNJEINHAUSHALT§%€0123456789§%€+-=?!ROTGR';

/** And forms, where nobody has filled in the one for light. */
const FORMS = '§27B/LICHT✓FORMBLATT§GENEHMIGT✓ANTRAG✗☐✓§0123456789/-.ZUSTÄNDIG✓';

/** Who of the story talks is not written on, or one could not see their face: where they stand in the city and how wide they are, -1 for nobody. */
export const SPARED = { lantern: new Vector4(0, 0, 0, -1), fuse: new Vector4(0, 0, 0, -1), clerk: new Vector4(0, 0, 0, -1), /** the briefcase that is nearest */ bag: new Vector4(0, 0, 0, -1) }; const ALL = Object.values(SPARED);

const letters = (text: string) => (c: CanvasRenderingContext2D): void => {
  c.fillStyle = '#000'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#fff'; c.font = "700 50px Consolas, 'Courier New', monospace"; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < 64; i++) c.fillText(text[i], (i % 8) * 64 + 32, (i >> 3) * 64 + 35);
};
/** Conductors as on a board, without a seam at its edges: red is the line, green how far along it one is, blue where it ends. */
function board(c: CanvasRenderingContext2D): void {
  const N = 40, S = 1024 / N, rng = new Rng(64), used = new Uint8Array(N * N), way = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], at = (i: number, j: number) => ((j % N) + N) % N * N + ((i % N) + N) % N;
  c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.globalCompositeOperation = 'lighter'; c.lineCap = 'butt';
  const everywhere = (draw: () => void) => { for (const x of [-1024, 0, 1024]) for (const y of [-1024, 0, 1024]) { c.setTransform(1, 0, 0, 1, x, y); draw(); } };
  for (let n = 0; n < 420; n++) {
    let i = rng.int(N), j = rng.int(N), d = rng.int(8); if (used[at(i, j)]) continue;
    const line = [[i, j]]; used[at(i, j)] = 1; const long = 4 + rng.int(18);
    while (line.length < long) { if (rng.next() < 0.22) d = (d + (rng.next() < 0.5 ? 1 : 7)) % 8; const [a, b] = way[d]; if (used[at(i + a, j + b)]) break; i += a; j += b; used[at(i, j)] = 1; line.push([i, j]); }
    if (line.length < 3) continue; const wide = rng.next() < 0.2 ? 7 : 3.6; let l = rng.next() * 16;
    everywhere(() => {
      let s = l; for (let k = 1; k < line.length; k++) { const [a, b] = line[k - 1], [e, f] = line[k]; for (let q = 0; q < 4; q++) { c.strokeStyle = `rgb(255 ${Math.round(((s / 16) % 1) * 255)} 0)`; c.lineWidth = wide; c.beginPath(); c.moveTo((a + (e - a) * q / 4 + 0.5) * S, (b + (f - b) * q / 4 + 0.5) * S); c.lineTo((a + (e - a) * (q + 1) / 4 + 0.5) * S, (b + (f - b) * (q + 1) / 4 + 0.5) * S); c.stroke(); s += 0.25; } }
      c.strokeStyle = '#00f'; c.lineWidth = 3; for (const [a, b] of [line[0], line[line.length - 1]]) { c.beginPath(); c.arc((a + 0.5) * S, (b + 0.5) * S, wide + 2.6, 0, 7); c.stroke(); }
    }); l = 0;
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
}

const DICE = 'float dice( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }';
/** Laid over the finished picture: from its depth it knows where in the city every point is, so the pattern runs over everything that stands there, whatever that is made of. */
const OVER = /* glsl */`
varying vec2 vUv; uniform sampler2D tScene, tDepth, tWhen, tCode, tBoard; uniform vec2 uClip, uRay; uniform mat4 uCamera; uniform vec4 uMe, uSpared[ ${ALL.length} ]; uniform float uNow, uTime, uStill, uRush; ${DICE}${FACE_GLSL}
float around( vec4 me, vec3 p ) { return ( 1.0 - smoothstep( me.w, me.w + 0.4, distance( p.xz, me.xz ) ) ) * step( me.y + 0.07, p.y ) * step( p.y, me.y + 1.1 + me.w * 2.2 ); }
float sign_( vec2 q, vec2 gx, vec2 gy, float size, float pace, out vec2 id ) {
  q /= size; id = floor( q ); float own = dice( id ), n = floor( dice( id + floor( uTime * pace * ( 0.4 + own ) + own * 17.0 ) * 0.37 ) * 64.0 );
  return textureGrad( tCode, ( vec2( mod( n, 8.0 ), floor( n / 8.0 ) ) + q - id ) / 8.0, gx / ( size * 8.0 ), gy / ( size * 8.0 ) ).r;
}
void main() {
  vec3 c = texture2D( tScene, vUv ).rgb; float z = uClip.x * uClip.y / ( uClip.y - texture2D( tDepth, vUv ).r * ( uClip.y - uClip.x ) );
  vec3 ray = mat3( uCamera ) * vec3( ( vUv * 2.0 - 1.0 ) * uRay, - 1.0 ), p = uCamera[ 3 ].xyz + ray * z, px = dFdx( p ), py = dFdy( p ); gl_FragColor = vec4( c, 1.0 );
  if ( z > ${SEEN + 80}.0 || distance( p.xz, uMe.xz ) > ${SEEN}.0 ) return;
  vec2 when = texture2D( tWhen, p.xz / ${SPAN}.0 ).rg; float s = when.y * ( 1.0 - smoothstep( ${SEEN - 60}.0, ${SEEN}.0, distance( p.xz, uMe.xz ) ) ); if ( s < 0.01 ) return;
  float v = uNow - when.x - max( 0.0, p.y ) / ${CLIMB}.0; if ( v < 0.0 || v > ${LASTS} ) return;
  // whoever runs, or what they drive, is not written on
  s *= 1.0 - around( uMe, p ); for ( int i = 0; i < ${ALL.length}; i ++ ) s *= 1.0 - around( uSpared[ i ], p );
  vec3 n = normalize( cross( px, py ) ); if ( dot( n, ray ) > 0.0 ) n = - n; bool flat_ = abs( n.y ) > 0.72;
  vec2 q, gx, gy; if ( flat_ ) { vec2 k = vec2( 1.0, - sign( n.y ) ); q = p.xz * k; gx = px.xz * k; gy = py.xz * k; }
  // along the wall in one of eight directions: with only four, every wall that stands at 45 degrees, as around Alexanderplatz, would change between two of them from point to point
  else { vec2 o = normalize( n.xz ), a = abs( o ); o = sign( o ) * ( min( a.x, a.y ) > 0.3827 ? vec2( 0.7071 ) : step( a.yx, a ) ); o = vec2( o.y, - o.x ); q = vec2( dot( p.xz, o ), p.y ); gx = vec2( dot( px.xz, o ), px.y ); gy = vec2( dot( py.xz, o ), py.y ); }
  float own = dice( floor( p.xz / 22.0 ) + 7.0 ), wild = clamp( uRush * 0.2, 0.0, 1.0 ), dark = smoothstep( 0.55, 0.95, s ), out_ = 1.0 - smoothstep( ${(LASTS - 3).toFixed(1)}, ${LASTS}, v );
  vec3 hue = mix( vec3( 0.06, 0.8, 1.25 ), own < 0.35 ? vec3( 1.35, 0.7, 0.16 ) : own < 0.7 ? vec3( 1.3, 0.16, 0.8 ) : vec3( 0.35, 1.25, 0.4 ), wild * step( dice( floor( p.xz / 22.0 ) ), 0.25 + 0.5 * wild ) );
  // or it stops, waits and goes like a signal, red in front, green where it has been; or it is stamped, and the ink dries behind it
  float face = faceAt( p.xz ); if ( face > 0.5 ) hue = mix( faceHue( face, v * 0.62 ), vec3( 1.1, 1.2, 1.15 ), 0.45 * wild * step( own, 0.3 ) );
  if ( uStill > 0.5 ) { gl_FragColor.rgb = c + mix( hue, vec3( 1.2, 0.8, 0.35 ), 0.6 ) * 0.13 * smoothstep( 0.0, 1.5, v ) * out_ * s; return; }
  // at its soft edge a line is as far along as in its middle, or dots would run down both of its sides
  vec4 lines = textureGrad( tBoard, q / 9.0, gx / 9.0, gy / 9.0 ); float runs = smoothstep( 0.62, 1.0, fract( lines.g / max( lines.r, 0.02 ) * 2.0 - uTime * 0.8 + dice( floor( q / 9.0 ) ) ) );
  float board = ( lines.r * ( 0.22 + 1.5 * runs ) + lines.b * 0.9 ) * smoothstep( 0.1, 0.7, v ) * out_;
  vec2 id; float a = sign_( q, gx, gy, flat_ ? 0.62 : 0.55, 5.0, id ), much, code;
  if ( flat_ ) { much = ( 1.0 - smoothstep( 0.3, 3.4, v ) ) * 0.75 + 0.1; code = a * step( dice( id * 1.7 + 3.0 ), much ) * ( 0.35 + 1.1 * dice( id + 11.0 ) ); }
  else { float col = dice( vec2( id.x, 5.0 ) ), head = fract( ( id.y * 0.55 ) / 16.0 - uTime * ( 0.35 + 0.5 * col ) + col * 7.0 ); much = 1.0 - smoothstep( 1.2, 4.2, v ); code = a * ( 0.12 + 2.1 * pow( abs( head ), 5.0 ) ) * step( col, 0.25 + 0.75 * much ); }
  code *= 1.0 - smoothstep( 3.0, 5.0, v );
  // a net first, then signs, then conductors, and what was dark below them comes out whole
  vec2 cell = flat_ ? vec2( 2.5 ) : vec2( 1.65, 3.3 ), far = abs( fract( q / cell + 0.5 ) - 0.5 ) * cell, thin = max( abs( gx ) + abs( gy ), vec2( 0.012 ) ); vec2 grid = ( 1.0 - smoothstep( thin, thin * 2.2, far ) ) * min( vec2( 1.0 ), 0.05 / thin ); float net = max( grid.x, grid.y ) * ( 1.0 - smoothstep( 0.5, 1.9, v ) ) * 0.8;
  float rim = 1.5 * exp( - v * 9.0 ) + 0.5 * exp( - abs( v - 0.5 ) * 12.0 ), born = exp( - pow( abs( ( v - 1.7 ) * 1.6 ), 2.0 ) );
  c *= 1.0 - 0.62 * dark * smoothstep( 0.0, 0.2, v ) * ( 1.0 - smoothstep( 0.9, 2.1, v ) ); c *= 1.0 + 0.9 * born * dark;
  gl_FragColor.rgb = c + hue * ( rim + net + code * 1.25 + board * 1.15 ) * s * ( 0.8 + 0.12 * uRush ) * exp( - pow( abs( z * ${(HAZE * 1.1).toFixed(5)} ), 2.0 ) );
}`;

/**
 * The trail of whoever brings the light: code, conductors and a net run away from their way over the ground, climb the walls and turn what is dark into what it is meant to be.
 * A picture says for every place when the pattern gets there; everything else is worked out from it, once for each point of the screen, and nothing at all when nobody has run.
 */
export class CodeTrail {
  private readonly d = new Disposer();
  private readonly when = new Uint16Array(SIDE * SIDE * 2); private readonly at = new Float64Array(SIDE * SIDE).fill(-1e6); private readonly is = new Int32Array(SIDE * SIDE).fill(-1); private readonly much = new Float32Array(SIDE * SIDE); private readonly full = new Float32Array(SIDE * SIDE);
  private readonly texture = this.d.add(new DataTexture(this.when, SIDE, SIDE, RGFormat, HalfFloatType));
  /** the seconds of this trail, and those from which the picture counts: it only has room for small numbers */
  private clock = 0; private from = 0; private until = -1; private n = 0; private drawn = 0;
  private readonly way = Array.from({ length: WAY }, () => new Vector4(0, 0, 0, -1e3)); private readonly points: Points; private readonly over: ShaderMaterial; private readonly code: { value: CanvasTexture }; private readonly texts: Readonly<Record<'code' | 'ampel' | 'akte', CanvasTexture>>;
  private readonly u = { uNow: { value: 0 }, uTime: { value: 0 }, uRush: { value: 0 }, uMe: { value: new Vector4(0, 0, 0, 0.6) }, uSpared: { value: ALL.map((a) => a.clone()) }, uStill };
  /** nothing of it is in the picture of a film */
  hidden = false;

  constructor(private readonly s: Shared) {
    const { d, texture, u } = this; texture.wrapS = texture.wrapT = RepeatWrapping; texture.magFilter = texture.minFilter = LinearFilter; texture.needsUpdate = true;
    const picture = (side: number, draw: (c: CanvasRenderingContext2D) => void) => { const el = document.createElement('canvas'); el.width = el.height = side; draw(el.getContext('2d')!); const t = d.add(new CanvasTexture(el)); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = s.q.anisotropy; return t; }, tCode = this.code = { value: picture(512, letters(CODE)) }; this.texts = { code: tCode.value, ampel: picture(512, letters(BUDGET)), akte: picture(512, letters(FORMS)) };
    this.over = d.add(new ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: OVER, uniforms: { ...u, tScene: { value: null }, tDepth: { value: null }, uClip: { value: new Vector2() }, uRay: { value: new Vector2() }, uCamera: { value: new Matrix4() }, tWhen: { value: texture }, tCode, tBoard: { value: picture(1024, board) } } }));
    const rng = new Rng(23), own = new Float32Array(MOST * 4); for (let i = 0; i < own.length; i++) own[i] = rng.next();
    const g = d.add(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(MOST * 3), 3)); g.setAttribute('aOwn', new BufferAttribute(own, 4)); g.setDrawRange(0, SIGNS[s.q.id]);
    this.points = new Points(g, d.add(new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...u, tCode, uWay: { value: this.way } }, vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform vec4 uWay[ ${WAY} ]; uniform float uNow, uTime, uRush, uStill; varying vec3 vC; flat varying vec2 vSign; ${DICE}${FACE_GLSL}
      void main() {
        // each place of the way sends some of them up, which turn around it and go out
        int i = gl_VertexID % ${WAY}; vec4 at = uWay[ i ]; float t = ( uNow - at.w - aOwn.x * 0.5 ) / ( 1.5 + 1.4 * aOwn.y ), a = aOwn.z * 6.2832 + t * 1.6, r = ( 0.7 + 1.6 * t ) * ( 0.8 + 2.2 * aOwn.w ) * ( 1.0 + 0.35 * uRush );
        vec3 p = at.xyz + vec3( cos( a ) * r, 0.1 + t * ( 0.8 + ( 2.4 + 1.1 * uRush ) * aOwn.y ) + 0.2 * sin( t * 5.0 + a ), sin( a ) * r ); vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        bool there = t > 0.0 && t < 1.0 && uStill < 0.5 && aOwn.w < 0.55 + 0.09 * uRush; gl_Position = there ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 ); gl_PointSize = clamp( ( 150.0 + 130.0 * aOwn.z ) / max( 0.6, - mv.z ), 3.0, 34.0 );
        float n = floor( dice( vec2( float( gl_VertexID ), floor( uTime * 6.0 * ( 0.3 + aOwn.y ) ) ) ) * 64.0 ); vSign = vec2( mod( n, 8.0 ), floor( n / 8.0 ) );
        vC = ( aOwn.x * 5.0 < uRush * 0.8 ? ( aOwn.y < 0.5 ? vec3( 1.6, 0.85, 0.2 ) : vec3( 1.5, 0.25, 0.9 ) ) : vec3( 0.12, 1.0, 1.5 ) ); float face = faceAt( at.xz ); if ( face > 0.5 ) vC = faceHue( face, t * 2.6 - 0.3 + aOwn.x * 0.5 ); vC *= sin( clamp( t, 0.0, 1.0 ) * 3.1416 ) * smoothstep( 1.2, 3.0, - mv.z );
      }`, fragmentShader: 'varying vec3 vC; flat varying vec2 vSign; uniform sampler2D tCode; void main() { gl_FragColor = vec4( vC * texture2D( tCode, ( vSign + vec2( gl_PointCoord.x, 1.0 - gl_PointCoord.y ) ) / 8.0 ).r, 1.0 ); }' })));
    this.points.frustumCulled = false; this.points.visible = false; this.points.matrixAutoUpdate = false; this.points.renderOrder = 12; s.world.add(this.points);
  }
  quality(s: Shared): void { this.points.geometry.setDrawRange(0, SIGNS[s.q.id]); }
  /** Whether the pattern may come to a place, because it has not been there for a while. */
  rested(x: number, z: number): boolean { const i = Math.round(x / POINT - 0.5), j = Math.round(z / POINT - 0.5), k = this.slot(i, j); return this.is[k] !== i * 4096 + j || this.clock - this.at[k] > AGAIN; }
  private slot(i: number, j: number): number { return (((j % SIDE) + SIDE) % SIDE) * SIDE + (((i % SIDE) + SIDE) % SIDE); }
  /** Somebody is at `x`, `z`, `y` metres above the city: from there it runs `far` metres to all sides, at `pace` metres each second. What is dark gets all of it, what is light already only half. */
  touch(x: number, y: number, z: number, far: number, pace: number, hx = 0, hz = 0): void {
    const d = districtAt(x, z); if (!d) return; this.code.value = this.texts[d.face ?? 'code']; const { at, is, much, full, clock } = this, over = far + 2 * POINT; // around it lie points that know the time but have no strength, so it fades without an edge
    for (let j = Math.floor((z - over) / POINT); j <= (z + over) / POINT; j++) for (let i = Math.floor((x - over) / POINT); i <= (x + over) / POINT; i++) {
      const px = (i + 0.5) * POINT, pz = (j + 0.5) * POINT, l = span(px - x, pz - z, hx, hz); if (l > over) continue;
      const k = this.slot(i, j), me = i * 4096 + j, t = clock + l / pace, old = is[k] === me && clock - at[k] < AGAIN, w = within(d, px, pz) * Math.max(0, Math.min(1, (far - l) / (far * 0.3)));
      if (!old) { full[k] = 1 - 0.5 * life.power(px, pz); much[k] = 0; is[k] = me; at[k] = t; } else if (!much[k] || (at[k] > clock && t < at[k])) at[k] = t; else if (much[k] >= w * full[k]) continue;
      much[k] = Math.max(much[k], w * full[k]); this.write(k);
    }
    this.texture.needsUpdate = true; this.until = Math.max(this.until, clock + far / pace + LASTS + 4); this.way[this.n++ % WAY].set(x, y, z, clock - this.from);
  }
  private write(k: number) { this.when[k * 2] = DataUtils.toHalfFloat(Math.max(-60, this.at[k] - this.from)); this.when[k * 2 + 1] = DataUtils.toHalfFloat(this.much[k]); }
  /** How large the wave is that somebody has built up, 0 to 5, and how wide they are. */
  set(rush: number, wide: number): void { const { uRush, uMe } = this.u; uRush.value += (rush - uRush.value) * 0.08; uMe.value.w = wide; }
  /** `on`: somebody is around who could see it. */
  update({ dt, x, y, z, floor }: Frame, on: boolean): void {
    // the first pictures have it, so that nothing has to be compiled when somebody sets out
    const first = this.drawn < 3; if (first) this.drawn++; this.clock += dt; const { u } = this, live = first || (on && !this.hidden && this.clock < this.until);
    if (this.clock - this.from > 20) { this.from += 16; for (const w of this.way) w.w -= 16; for (let k = 0; k < this.is.length; k++) this.write(k); this.texture.needsUpdate = true; }
    u.uNow.value = this.clock - this.from; u.uTime.value = this.clock % 1000; u.uMe.value.set(x, y - floor, z, u.uMe.value.w); ALL.forEach((a, i) => { u.uSpared.value[i].copy(a).y -= floor; }); this.points.visible = live; if (live) this.s.gr.post.over = this.over;
  }
  dispose(): void { this.points.removeFromParent(); this.d.dispose(); }
}
