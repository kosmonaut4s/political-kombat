import { type CanvasTexture, DataTexture, DoubleSide, FloatType, type Group, type InstancedBufferAttribute, type InstancedBufferGeometry, Matrix4, Mesh, NearestFilter, RGBAFormat, ShaderMaterial, SRGBColorSpace, type Texture } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { readSheet } from '@/game/engine/assets';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { GIFT_IDS, GIFTS, type GiftId, HEADLINES, LIGHT_PICTURES, ROOF_NOTES, SCREENS } from '../../guide/droneTexts';
import { fog, warm } from './LifeShape';
import { DUSK_GLSL } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './shared';
import { lettersReady } from './SignsArt';
import { BODY_GLSL, BODY_VERTEX, COMMON, LIT_GLSL, RELIEF_GLSL } from './WorkerLook';
import { readWorker, shapeWorker } from './WorkerModel';
import { PART, SELF, wide } from './WorkerMoves';

/** The models of the drones, of their port and of what they bring, see tools/drones/build.mjs. */
export type GearName = 'film' | 'press' | 'parcel' | 'box' | 'pad' | 'desk' | 'spark' | `gift-${GiftId}`;
type Spot = readonly [x: number, y: number, z: number];
const four = (x: number, y: number, z: number): Record<string, Spot> => ({ rotorFL: [x, y, z], rotorFR: [-x, y, z], rotorBL: [x, y, -z], rotorBR: [-x, y, -z] });
/** Where the parts that turn are held, in the metres of the model; how many of a kind there are at most; its second picture; and what shines on it: everything of strong colour, everything white, or what the shader knows of it. */
interface Plan { at?: Readonly<Record<string, Spot>>; many: number; art?: string; more?: string; lit: readonly [colour: number, white: number]; kind?: number }
const PLANS: Readonly<Record<string, Plan>> = {
  film: { at: { ...four(0.637, 0.28, 0.483), eye: [0, -0.05, 0.19] }, many: 8, lit: [1, 1] }, press: { at: { ...four(0.637, 0.28, 0.483), eye: [0, -0.045, 0.19] }, many: 3, art: 'film', more: 'tv', lit: [1, 1] },
  parcel: { at: four(0.545, 0.37, 0.56), many: 3, lit: [1, 0] }, box: { at: { flapL: [0.55, 0.447, 0], flapR: [-0.55, 0.447, 0], flapF: [0, 0.447, 0.55], flapB: [0, 0.447, -0.55] }, many: 3, lit: [0, 0], kind: 3 },
  pad: { many: 3, lit: [1, 0], kind: 1 }, desk: { many: 3, lit: [1, 0], kind: 2 }, spark: { many: 40, lit: [1, 0] },
};
const GIFT: Plan = { many: 2, lit: [0, 0] }, BULB: Plan = { ...GIFT, kind: 4 }, planOf = (name: GearName): Plan => PLANS[name] ?? (name === 'gift-bulb' ? BULB : GIFT);
/** How large each of them is: metres for a metre of the model. */
export const SCALE: Readonly<Record<'film' | 'press' | 'parcel' | 'box' | 'pad' | 'desk' | 'spark', number>> = { film: 0.62, press: 1.02, parcel: 0.95, box: 0.46 / 1.1, pad: 1.38, desk: 0.78, spark: 0.3 };
/** What a copy tells the shader: how bright its lamps are, whether it is made of gold, how much of it is there, a number of its own; for the desk which page it shows and how far that is; light that falls on it, and a flash. */
export interface Tells { lamps?: number; gold?: number; there?: number; own?: number; page?: number; goes?: number; spot?: number; flash?: number; ground: number }

/** For each level: metres up to which something is drawn in full. */
const FINE = { LOW: 7, MEDIUM: 14, HIGH: 26, ULTRA: 40 } as const;

// --- what is written
type Cell = readonly [x: number, y: number, w: number, h: number];
const ROW = 64, GIFTS_AT = SCREENS.length * ROW, HEADS_AT = GIFTS_AT + GIFT_IDS.length * ROW, LIGHTS_AT = HEADS_AT + HEADLINES.length * ROW, ROOFS_AT = LIGHTS_AT + LIGHT_PICTURES.length * ROW, NOTED = Object.keys(ROOF_NOTES), SHEET = { w: 1024, h: ROOFS_AT + NOTED.length * ROW };
const pageCell = (page: number, line: number): Cell => [line * 512, page * ROW, 512, ROW], giftCell = (i: number): Cell => [0, GIFTS_AT + i * ROW, 1024, ROW], headCell = (i: number): Cell => [0, HEADS_AT + i * ROW, 1024, ROW], lightCell = (i: number): Cell => [0, LIGHTS_AT + i * ROW, 1024, ROW];
/** Where a cell lies in the picture: its lower left corner and its size. */
const inSheet = ([x, y, w, h]: Cell): [number, number, number, number] => [x / SHEET.w, 1 - (y + h) / SHEET.h, w / SHEET.w, h / SHEET.h];
export const pageText = (page: number, line: number) => inSheet(pageCell(page, line)), giftText = (i: number) => inSheet(giftCell(i)), headText = (i: number) => inSheet(headCell(i)), lightText = (i: number) => inSheet(lightCell(i)), roofText = (port: string, line: number) => inSheet(pageCell(ROOFS_AT / ROW + NOTED.indexOf(port), line));
function write(c: CanvasRenderingContext2D) {
  c.fillStyle = '#000'; c.fillRect(0, 0, SHEET.w, SHEET.h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const text = (words: string, [x, y, w, h]: Cell) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.font = '700 62px "Barlow Condensed", "Arial Narrow", sans-serif'; c.translate(x + w / 2, y + h / 2 + 2); c.scale(Math.min(1, (w * 0.96) / c.measureText(words).width), 1); c.fillText(words, 0, 0); c.restore(); };
  SCREENS.forEach((s, i) => s.forEach((words, line) => text(tr(words), pageCell(i, line)))); GIFT_IDS.forEach((id, i) => text(tr(GIFTS[id].name), giftCell(i))); HEADLINES.forEach((h, i) => text(tr(h), headCell(i))); LIGHT_PICTURES.forEach((l, i) => text(tr(l.name), lightCell(i))); NOTED.forEach((id, i) => ROOF_NOTES[id].lines.forEach((words, line) => text(tr(words), pageCell(ROOFS_AT / ROW + i, line))));
}
/** Drawn once more when the letters are there. */
export function gearWords(d: Disposer): CanvasTexture {
  const t = canvasTexture(d, SHEET.w, SHEET.h, write), again = () => { const c = (t.image as HTMLCanvasElement).getContext('2d'); if (c) { write(c); t.needsUpdate = true; } }; t.anisotropy = 8; lettersReady().then(again, again); return t;
}

/** One program for all of them. */
export function gearLook(s: Shared, d: Disposer, moves: DataTexture, letters: Texture, [body, fine, body2 = body, fine2 = fine]: readonly Texture[], row: number, { lit, kind = 0 }: Plan): ShaderMaterial {
  const { uTime, uGlow, uHaze } = s.uniforms, f = (v: number) => v.toFixed(5);
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, ...s.around, tMoves: { value: moves }, tLetters: { value: letters }, tBody: { value: body }, tFine: { value: fine }, tBody2: { value: body2 }, tFine2: { value: fine2 }, uRow: { value: row }, uKind: { value: kind }, uLit: { value: lit }, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: BODY_VERTEX,
    fragmentShader: /* glsl */`
      uniform sampler2D tBody, tFine, tBody2, tFine2, tLetters; uniform float uTime, uStill, uKind; uniform vec2 uLit; uniform vec3 uHaze; ${BODY_GLSL}
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${COMMON}
      const vec3 MOON = vec3( -0.465, 0.788, 0.404 );
      float page( float line, vec2 u ) { vec2 in_ = step( vec2( 0.0 ), u ) * step( u, vec2( 1.0 ) ); return texture2D( tLetters, vec2( ( line + clamp( u.x, 0.004, 0.996 ) ) * 0.5, 1.0 - ( floor( vHow.x + 0.5 ) + 1.0 - clamp( u.y, 0.03, 0.97 ) ) * ${f(ROW / SHEET.h)} ) ).r * in_.x * in_.y; }
      float letters_( vec2 u ) { vec2 in_ = step( vec2( 0.0 ), u ) * step( u, vec2( 1.0 ) ); return texture2D( tLetters, vec2( ( 1.0 + clamp( u.x, 0.004, 0.996 ) ) * 0.5, 1.0 - ( 2.0 - clamp( u.y, 0.03, 0.97 ) ) * ${f(ROW / SHEET.h)} ) ).r * in_.x * in_.y; }
      /** A drone as a sign: four circles at the ends of a cross, with something that turns in each. */
      float sign_( vec2 p, float turn, float w ) { vec2 q = abs( p ) - 0.5; float arm = ink( abs( abs( p.x ) - abs( p.y ) ) - 0.05, w ) * step( max( abs( p.x ), abs( p.y ) ), 0.42 ), d = length( q ), a = atan( q.y * sign( p.y ), q.x * sign( p.x ) ); return max( max( arm, ink( abs( d - 0.27 ) - 0.03, w ) ), ink( box( p, vec2( 0.15 ), 0.05 ), w ) ) + 0.7 * ink( d - 0.25, w ) * smoothstep( 0.75, 1.0, cos( 2.0 * a - turn ) ); }
      void main() {
        bool other = vWhich > 1.5, joint = vWhich > 0.5 && vWhich < 1.5; float front = gl_FrontFacing ? 1.0 : -1.0, run = 1.0 - uStill, seconds = uTime * run; vec3 n = normalize( vN ) * front, m = normalize( vM ), to = normalize( cameraPosition - vSpot ), L = vL, glow = vec3( 0.0 ), hue = mix( CYAN, WARM, vDoes.y );
        float there = vDoes.z, grain = dice( floor( L * 46.0 ) + 7.0 ); if ( there < 0.999 && grain > there ) discard;
        vec3 albedo = joint ? vec3( 0.035 ) : other ? texture2D( tBody2, vUv ).rgb : texture2D( tBody, vUv ).rgb, t = joint ? vec3( 0.5, 0.5, 0.14 ) : other ? texture2D( tFine2, vUv ).xyz : texture2D( tFine, vUv ).xyz;
        float metal = step( 0.5, t.z ), rough = clamp( ( t.z * 255.0 - metal * 146.0 ) / 109.0, 0.05, 1.0 ), px = max( fwidth( L.y ), max( fwidth( L.x ), fwidth( L.z ) ) ) + 1e-5, close = 1.0 - smoothstep( 0.004, 0.02, px ); vec2 bump = t.xy * 2.0 - 1.0;
        ${RELIEF_GLSL}
        // what is lit on the picture is lit here; on what is black anyway everything white is a lamp as well
        float high_ = max( albedo.r, max( albedo.g, albedo.b ) ), low_ = min( albedo.r, min( albedo.g, albedo.b ) ), lamp = max( uLit.x * smoothstep( 0.2, 0.5, high_ - low_ ) * smoothstep( 0.2, 0.55, high_ ), uLit.y * smoothstep( 0.55, 0.8, high_ ) ) * ( other || joint ? 0.0 : 1.0 ); vec3 tint = albedo / max( high_, 0.01 );
        float pale = dot( albedo, vec3( 0.3, 0.6, 0.1 ) ), paint = smoothstep( 0.45, 0.7, pale ) * ( 1.0 - metal ) * ( 1.0 - lamp ), glass = 0.0, fresh = vHow.w; albedo *= mix( 1.7, 0.72, smoothstep( 0.05, 0.5, pale ) );
        // the golden one: whoever has every present gets it
        float gold = vDoes.y * smoothstep( 0.12, 0.3, pale ) * ( 1.0 - lamp ); albedo = mix( albedo, vec3( 1.0, 0.6, 0.17 ) * ( 0.25 + pale * 0.5 ), gold ); metal = max( metal, step( 0.5, gold ) ); rough = mix( rough, 0.22, gold );
        glow += tint * tint * lamp * vDoes.x * 2.1;
        if ( uKind > 3.5 ) {
          // the idea: now and then it almost lights up, until somebody objects
          float beat = fract( seconds * 0.31 ), on = ( beat < 0.16 ? step( 0.35, dice( vec3( floor( seconds * 17.0 ), 1.0, 2.0 ) ) ) : 0.0 ) * step( -0.45, L.y ), core = exp( - length( L - vec3( 0.0, 0.2, 0.0 ) ) * 1.4 ); glow += WARM * on * ( 0.35 + 1.5 * core ); glass = step( -0.45, L.y ) * 0.6;
        } else if ( uKind > 2.5 ) {
          // the parcel: a ribbon of light around it, and what it is printed on two of its sides
          float band = min( abs( L.x ), abs( L.z ) ), w = px * 1.2, edge = ink( abs( band - 0.052 ) - 0.006, w ), in_ = ink( band - 0.05, w ), side = 1.0 - smoothstep( 0.3, 0.6, abs( m.y ) ), face = abs( m.x ) > abs( m.z ) ? - L.z * sign( m.x ) : L.x * sign( m.z );
          float says = letters_( vec2( 0.5 + face / 0.86, ( L.y + 0.5 ) / 0.11 ) ) * side * step( vPart, 0.5 ); albedo = mix( albedo, vec3( 0.16, 0.02, 0.07 ), in_ * 0.85 ); albedo *= 1.0 - 0.9 * says * ( 1.0 - in_ );
          glow += vDoes.x * ( PINK * in_ * ( 0.34 + 0.5 * pow( max( fract( ( L.y + abs( L.x ) + abs( L.z ) ) * 0.8 - seconds * 0.5 ), 0.0 ), 8.0 ) ) + PINK * 0.9 * edge );
        } else if ( uKind > 1.5 ) {
          // the desk: a screen with what goes on, and a keyboard that lights up in waves
          vec2 p = vec2( L.x, L.y - 0.637 ); float pane = ink( box( p, vec2( 0.343, 0.228 ), 0.02 ), px ) * smoothstep( 0.55, 0.75, m.z ) * step( L.z, 0.16 ); glass = pane; albedo = mix( albedo, vec3( 0.006, 0.009, 0.014 ), pane );
          float w = px * 1.2, goes = vHow.y, big = page( 0.0, vec2( 0.5 + p.x / 0.62, ( p.y - 0.062 ) / 0.105 ) ), small = page( 1.0, vec2( 0.5 + p.x / 0.5, ( p.y + 0.028 ) / 0.07 ) ); vec3 tone = vHow.x < 0.5 ? CYAN : vHow.x < 1.5 ? MINT : vHow.x < 2.5 ? WARM : PINK;
          float lines = 0.78 + 0.22 * sin( L.y * 620.0 ) * close, icon = sign_( ( p - vec2( -0.235, -0.13 ) ) / 0.125, seconds * 9.0, w / 0.125 ), bar = step( abs( p.y + 0.13 ), 0.022 ) * step( -0.12, p.x ) * step( p.x, 0.3 ), cell = step( 0.25, fract( ( p.x + 0.12 ) / 0.021 ) ), fill = step( ( p.x + 0.12 ) / 0.42, goes > 0.0 ? goes : 0.5 + 0.5 * sin( seconds * 1.1 ) );
          glow += pane * lines * ( tone * 1.15 * big + WHITE * 0.45 * small * ( 0.65 + 0.35 * sin( seconds * 3.0 ) ) + tone * 0.8 * icon + tone * bar * cell * ( 0.1 + 0.85 * fill ) + tone * ( 0.02 + 0.05 * step( 0.94, fract( L.y * 26.0 ) ) + 0.7 * ink( abs( box( p, vec2( 0.335, 0.22 ), 0.02 ) ) - 0.0022, w ) ) + tone * 0.14 * exp( - abs( fract( seconds * 0.23 ) * 0.7 - 0.35 - p.y ) * 40.0 ) ); lamp *= 1.0 - pane;
          float keys = smoothstep( 0.4, 0.7, m.y ) * step( 0.2, L.z ) * step( abs( L.x ), 0.4 ) * step( - 0.02, L.y ) * smoothstep( 0.5, 0.75, pale ); glow += tone * keys * ( 0.06 + 0.35 * pow( max( sin( L.x * 9.0 - seconds * 2.2 + L.z * 5.0 ), 0.0 ), 6.0 ) );
        } else if ( uKind > 0.5 ) {
          // the pad: rings that run to its middle, and four arrows which say where to come down
          float r = length( L.xz ), up = smoothstep( 0.6, 0.9, m.y ), calls = vHow.y, ring = pow( max( fract( r * 2.6 + seconds * ( 0.35 + calls ) ), 0.0 ), 5.0 ); vec2 q = abs( L.x ) > abs( L.z ) ? vec2( L.z, abs( L.x ) ) : vec2( L.x, abs( L.z ) ); float arrow = 0.0; for ( int i = 0; i < 3; i++ ) { float at = 0.13 + float( i ) * 0.085; arrow = max( arrow, ink( abs( q.y - abs( q.x ) * 0.8 - at ) - 0.014, px ) * step( abs( q.x ), 0.085 ) * ( 0.25 + 0.75 * step( 0.5, fract( seconds * 1.4 + float( i ) * 0.33 ) ) ) ); }
          float disc = up * ( 1.0 - smoothstep( 0.405, 0.425, r ) ); glow *= 1.0 - disc; albedo = mix( albedo, vec3( 0.01, 0.02, 0.03 ), disc ); glass = disc; vec3 tone = mix( CYAN, WARM, vHow.x ); glow += tone * disc * ( 0.1 + 0.45 * ring + 1.1 * arrow + 1.2 * ink( abs( r - 0.4 ) - 0.008, px ) ) * ( 1.0 + calls ) + tone * lamp * 0.5 * pow( max( cos( atan( L.x, L.z ) * 2.0 - seconds * 1.6 ), 0.0 ), 3.0 );
        }
        ${LIT_GLSL}
        vec3 from = normalize( to + vec3( 0.0, 0.9, 0.0 ) + 0.75 * normalize( cross( to, vec3( 0.0, 1.0, 0.0 ) ) ) ); c += albedo * vHow.z * ( 0.1 + 1.15 * max( dot( n, from ), 0.0 ) + 0.25 * vec3( 1.0, 0.62, 0.3 ) * max( - n.y, 0.0 ) ) + vHow.z * ( 1.0 - rough ) * 0.55 * pow( max( dot( r, from ), 0.0 ), mix( 60.0, 12.0, rough ) ) + hue * vHow.z * 0.35 * rim;
        // what comes out of light or goes back into it burns along its edge
        glow += hue * 1.6 * step( there, 0.998 ) * ( 1.0 - smoothstep( 0.0, 0.1, there - grain ) ) + hue * fresh * ( 0.25 + 1.3 * rim );
        gl_FragColor = vec4( c + glow, 1.0 );
        #include <fog_fragment>
      }`,
  }));
}

interface Gear { parts: readonly string[]; told: Float32Array; row: number; moves: DataTexture; levels: readonly { mesh: Mesh<InstancedBufferGeometry>; row: InstancedBufferAttribute; n: number }[]; n: number }

/** Every model is fetched when it is needed for the first time, and all copies of it are drawn in one go. */
export class Gears {
  private readonly all = new Map<GearName, Gear | 'comes'>(); private readonly one = new Matrix4(); private readonly two = new Matrix4();
  constructor(private readonly s: Shared, private readonly d: Disposer, private readonly root: Group, private readonly letters: Texture, private readonly gone: () => boolean) {}
  ready(name: GearName): boolean { const g = this.all.get(name); return !!g && g !== 'comes'; }
  need(name: GearName) { if (!this.all.has(name)) void this.fetch(name).catch((e: unknown) => { console.warn(`drone ${name}`, e); }); }
  private async fetch(name: GearName) {
    this.all.set(name, 'comes'); const { s, d, gone } = this, plan = planOf(name), size = s.q.id === 'LOW' ? 0.5 : 1, art = plan.art ?? name, sheet = async (file: string, color: boolean) => { const t = await readSheet(assetUrl(`assets/drones/${file}.webp`), false, size); if (color) t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, s.q.anisotropy); return t; };
    const [pack, ...pictures] = await Promise.all([readWorker(name, 'drones'), ...[art, ...(plan.more ? [plan.more] : [])].flatMap((k) => [sheet(k, true), sheet(`${k}-n`, false)])]); if (gone()) { for (const t of pictures) t.dispose(); return; }
    for (const t of pictures) d.add(t); await s.gr.upload(pictures); if (gone()) return;
    const { parts } = pack.info, row = wide(parts.length) * 4, told = new Float32Array(row * plan.many), moves = d.add(new DataTexture(told, row / 4, plan.many, RGBAFormat, FloatType)); moves.minFilter = moves.magFilter = NearestFilter; moves.generateMipmaps = false; moves.needsUpdate = true;
    const look = gearLook(s, d, moves, this.letters, pictures, (parts.length + 1) * 3, plan), levels = pack.levels.map((l) => { const { geometry, row: of } = shapeWorker(l, plan.many), mesh = new Mesh(d.add(geometry), look); mesh.frustumCulled = false; mesh.visible = false; return { mesh, row: of, n: 0 }; });
    await warm(s, this.root, levels[1].mesh); if (gone()) return; for (const l of levels) this.root.add(l.mesh); this.all.set(name, { parts, told, row, moves, levels, n: 0 });
  }
  begin() { for (const g of this.all.values()) if (g !== 'comes') { g.n = 0; for (const l of g.levels) l.n = 0; } }
  /** `m`: where it is, with its size; `turns`: how each part is turned around the place that holds it; `away`: metres from the camera. False as long as it is not there. */
  put(name: GearName, m: Matrix4, away: number, tells: Tells, turns?: Readonly<Record<string, Matrix4>>): boolean {
    this.need(name); const g = this.all.get(name); if (!g || g === 'comes') return false; const plan = planOf(name); if (g.n === plan.many) return false;
    const { one, two } = this, i = g.n++, o = i * g.row, level = g.levels[away < FINE[this.s.q.id] ? 0 : 1]; level.row.array[level.n++] = i;
    g.parts.forEach((part, k) => { const turn = turns?.[part], at = plan.at?.[part]; one.copy(m); if (turn && at) one.multiply(two.makeTranslation(...at)).multiply(turn).multiply(two.makeTranslation(-at[0], -at[1], -at[2])); const e = one.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.told[o + k * PART + r * 4 + c] = e[c * 4 + r]; });
    const { lamps = 1, gold = 0, there = 1, own = 0, page = 0, goes = 0, spot = 0, flash = 0, ground } = tells; g.told.set([lamps, gold, there, own, page, goes, spot, flash, ground, 0, 0, 0].slice(0, SELF), o + (g.parts.length + 1) * PART); return true;
  }
  end() { for (const g of this.all.values()) if (g !== 'comes') { for (const { mesh, row, n } of g.levels) { mesh.visible = n > 0; mesh.geometry.instanceCount = n; if (n) row.needsUpdate = true; } if (g.n) g.moves.needsUpdate = true; } }
}
