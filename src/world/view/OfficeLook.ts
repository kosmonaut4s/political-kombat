import { AdditiveBlending, type CanvasTexture, CircleGeometry, type Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, type Texture, TextureLoader, Vector3 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { LETTERS, OFFICES, SHEET } from '../guide/office';
import { STEPS } from '../guide/ladder';
import { fog } from './city/LifeShape';
import { AROUND_GLSL, GLOW_GLSL, type Shared } from './city/shared';
import { read } from './FestLook';

/** All places on the paper are counted in its dots. */
const { w: W, h: H, seal: SEAL, line: LINE } = SHEET;
const SERIF = 'Georgia, "Times New Roman", serif', GOLD = '#9a6a14', INK = '#2a2018';

/** A line of writing with feet, never wider than `most`. */
function serif(c: CanvasRenderingContext2D, text: string, y: number, high: number, ink: string, thick = 700, most = W * 0.78, edge = ''): void { c.font = `${thick} ${high}px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; if (edge) { c.strokeStyle = edge; c.lineWidth = high * 0.12; c.lineJoin = 'round'; c.strokeText(text, W / 2, y, most); } c.fillStyle = ink; c.fillText(text, W / 2, y, most); }
/** The stamp: a horseshoe with a paragraph in it, and words all around. */
export function seal(c: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string): void {
  c.save(); c.translate(x, y); c.strokeStyle = c.fillStyle = ink; c.lineWidth = r * 0.045; for (const k of [0.97, 0.66]) { c.beginPath(); c.arc(0, 0, r * k, 0, Math.PI * 2); c.stroke(); } c.lineWidth = r * 0.012; for (const k of [0.915, 0.71]) { c.beginPath(); c.arc(0, 0, r * k, 0, Math.PI * 2); c.stroke(); }
  const words = [...`${tr('GENEHMIGT')} · ${tr('GESTEMPELT')} · ${tr('ABGEHEFTET')} · `]; c.font = `800 ${r * 0.17}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const wide = words.map((w) => c.measureText(w).width), all = wide.reduce((a, b) => a + b, 0); let at = 0;
  words.forEach((w, i) => { const a = ((at + wide[i] / 2) / all) * Math.PI * 2; at += wide[i]; c.save(); c.rotate(a); c.fillText(w, 0, -r * 0.812); c.restore(); });
  // the shoe is open below, and has three nails on each side
  c.lineWidth = r * 0.15; c.beginPath(); c.arc(0, -r * 0.06, r * 0.4, Math.PI * 0.68, Math.PI * 2.32); c.stroke(); c.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) for (const a of [0.1, 0.5, 0.9]) { c.beginPath(); c.arc(s * Math.cos(a - 0.45) * r * 0.4, -r * 0.06 - Math.sin(a - 0.45) * r * 0.4, r * 0.026, 0, Math.PI * 2); c.fill(); }
  c.globalCompositeOperation = 'source-over'; c.font = `700 ${r * 0.58}px ${SERIF}`; c.fillText('§', 0, -r * 0.05); c.restore();
}
/** Fine lines that nobody can copy, as on money. */
function lace(c: CanvasRenderingContext2D, x: number, y: number, r: number, petals: number, ink: string): void {
  c.strokeStyle = ink; c.lineWidth = 1.1; for (let k = 0; k < 16; k++) { c.beginPath(); for (let i = 0; i <= 360; i++) { const a = (i / 360) * Math.PI * 2, d = r * (0.62 + 0.26 * Math.sin(a * petals + k * 0.39) + 0.1 * Math.sin(a * petals * 2 - k * 0.39)); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.stroke(); }
}
/** What is printed: on the paper in ink and gold, or (`mask`) in red where there is gold and in green where the stamp goes. */
function print(c: CanvasRenderingContext2D, n: number, mask: boolean): void {
  const gold = mask ? '#f00' : GOLD, ink = mask ? '#000' : INK, edge = mask ? '#000' : '#3a2206', { task } = OFFICES[n];
  if (mask) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); } else {
    const g = c.createRadialGradient(W / 2, H * 0.45, 80, W / 2, H / 2, H * 0.72); g.addColorStop(0, '#ecdcb2'); g.addColorStop(0.7, '#dcc28a'); g.addColorStop(1, '#a87d3c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    lace(c, W / 2, H * 0.46, 450, 12, 'rgba(150,96,24,0.15)'); lace(c, W / 2, H * 0.46, 250, 8, 'rgba(40,110,130,0.14)'); for (const [x, y] of [[110, 110], [W - 110, 110], [110, H - 110], [W - 110, H - 110]]) lace(c, x, y, 120, 9, 'rgba(150,96,24,0.3)');
  }
  c.strokeStyle = gold; for (const [at, thick] of [[34, 7], [48, 2], [88, 2]]) { c.lineWidth = thick; c.strokeRect(at, at, W - at * 2, H - at * 2); }
  // a braid runs between the lines
  c.lineWidth = 2.4; for (const k of [0, Math.PI]) for (const [from, to, side, flat] of [[90, W - 90, 68, true], [90, W - 90, H - 68, true], [90, H - 90, 68, false], [90, H - 90, W - 68, false]] as const) { c.beginPath(); for (let i = from; i <= to; i += 4) { const d = side + 13 * Math.sin((i - from) * 0.11 + k); if (flat) c.lineTo(i, d); else c.lineTo(d, i); } c.stroke(); }
  serif(c, tr('URKUNDE'), 186, 122, gold, 700, W * 0.7, edge); serif(c, tr('Im Namen der Zuständigkeit'), 274, 36, ink, 400); serif(c, tr(n ? 'bekommst Du ab sofort das Amt' : 'hast Du noch gar kein Amt:'), 322, 36, ink, 400);
  serif(c, tr(STEPS[n].name), 424, 128, gold, 700, W * 0.8, edge); serif(c, tr('Deine Aufgabe:'), 524, 34, ink, 400); serif(c, tr(task), LINE, LETTERS[n], ink, 700, W * 0.8);
  if (mask) { c.globalCompositeOperation = 'lighter'; seal(c, SEAL.x, SEAL.y, SEAL.r, '#0f0'); c.globalCompositeOperation = 'source-over'; } else { c.fillStyle = 'rgba(42,32,24,0.5)'; serif(c, tr(n ? 'Ohne Stempel ungültig. Mit Stempel auch nicht einfacher.' : 'Hier ist Platz für einen Stempel.'), H - 128, 21, 'rgba(42,32,24,0.75)', 400); }
}

/** `hot`: how much the fresh stamp glows; `inked`: whether it is there; `lit`: how far down the gold is lit, 0 to 1; `power`: how bright that is; `warm`: light of the candles */
export interface Deed { paper: ShaderMaterial; hot: { value: number }; inked: { value: number }; lit: { value: number }; power: { value: number }; warm: { value: number } }
/** Paper with the light of the night and of the candles on it, and gold that mirrors the city. */
export function deedLook(d: Disposer, { uniforms: { uTime, uGlow, uHaze }, around }: Shared, n: number, dots: number): Deed {
  const draw = (mask: boolean) => { const t = canvasTexture(d, dots, Math.round((dots * H) / W), (c) => { c.scale(dots / W, dots / W); print(c, n, mask); }); t.anisotropy = 8; return t; };
  const hot = { value: 0 }, inked = { value: 0 }, lit = { value: 0 }, power = { value: 1 }, warm = { value: 0 }, mask: CanvasTexture = draw(true); mask.colorSpace = '';
  const paper = d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uHot: hot, uInked: inked, uLit: lit, uPower: power, uWarm: warm, tArt: { value: draw(false) }, tMask: { value: mask }, ...around, ...fog() }, fog: true,
    vertexShader: /* glsl */`
      varying vec3 vN, vSpot; varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() { vUv = uv; vN = mat3( modelMatrix ) * normal; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHaze; uniform float uTime, uHot, uInked, uLit, uPower, uWarm; uniform sampler2D tArt, tMask; varying vec3 vN, vSpot; varying vec2 vUv;
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${AROUND_GLSL}
      void main() {
        vec3 t = texture2D( tArt, vUv ).rgb, n = normalize( vN ), to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ), g = glowAt( vSpot.xz + n.xz ); vec2 m = texture2D( tMask, vUv ).rg;
        vec3 light = vec3( 0.3, 0.28, 0.4 ) + 0.5 * g + uWarm * vec3( 0.95, 0.68, 0.38 ) * ( 0.72 + 0.28 * n.y ), c = t * light;
        // the gold is lit from above downwards, and a light runs over it now and then
        float down = 1.0 - vUv.y, on = 1.0 - smoothstep( uLit * 1.15 - 0.12, uLit * 1.15, down + 0.001 ), edge = on * smoothstep( uLit * 1.15 - 0.2, uLit * 1.15 - 0.1, down ) * step( uLit, 0.999 ), run = exp( - 90.0 * pow( abs( fract( ( vUv.x + vUv.y * 0.6 ) * 0.4 - uTime * 0.09 ) - 0.5 ), 2.0 ) ); vec4 city = cityIn( vSpot, r, 2.2 );
        c += m.r * ( vec3( 0.5, 0.3, 0.06 ) * mix( uHaze, city.rgb, city.a ) + vec3( 1.5, 0.84, 0.2 ) * ( 0.42 * on + 1.3 * run * on + 2.6 * edge ) * uPower );
        float ink = m.g * uInked; c = mix( c, vec3( 0.5, 0.02, 0.03 ) * light * 1.25, ink * 0.94 ); c += ink * uHot * vec3( 2.6, 0.42, 0.1 );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  }));
  return { paper, hot, inked, lit, power, warm };
}
/** What is cut into the foot of the stamp: everything the other way round, as it has to be, and glowing. In metres of the file of the horse, and it looks down. */
export function die(d: Disposer): { shape: CircleGeometry; look: MeshBasicMaterial } {
  const art = canvasTexture(d, 512, 512, (c, w) => { c.fillStyle = '#180204'; c.fillRect(0, 0, w, w); seal(c, w / 2, w / 2, w * 0.49, '#ff5a30'); });
  const shape = d.add(new CircleGeometry(0.0585, 48).rotateX(Math.PI / 2).translate(0, -0.0006, 0)); return { shape: shape as CircleGeometry, look: d.add(new MeshBasicMaterial({ map: art })) };
}
/** A wave of light that runs over the ground. `uv.y` of the disc is not needed: `grown` says how far it has come, in parts of its size. */
export function waveLook(d: Disposer, grown: { value: number }): ShaderMaterial {
  return d.add(new ShaderMaterial({ uniforms: { uGrown: grown }, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform float uGrown; varying vec2 vP; void main() { float r = length( vP ), back = uGrown - r; if ( uGrown <= 0.0 || uGrown >= 1.0 || r > 1.0 ) discard; float front = exp( - 900.0 * back * back ), tail = step( 0.0, back ) * exp( - 9.0 * back ) * ( 0.6 + 0.4 * sin( r * 90.0 ) ); gl_FragColor = vec4( ( vec3( 2.6, 1.5, 0.5 ) * front + vec3( 1.0, 0.25, 0.5 ) * tail * 0.5 ) * ( 1.0 - uGrown ) * ( 1.0 - uGrown ), 1.0 ); }' }));
}
export const disc = (d: Disposer, r: number): PlaneGeometry => d.add(new PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2)) as PlaneGeometry;

type Art = readonly [Texture, Texture];
const ART = ['lamp', 'frame', 'horse'] as const;
export interface Pieces { lamp: Mesh; far: Mesh; tips: Mesh; frame: Mesh; horse: Mesh; art: Record<(typeof ART)[number], Art> }
/** The files of it. The pictures are read anew each time and given back with it; `low` is a quarter of their size, and has fewer corners. */
export async function piecesOf(d: Disposer, low: boolean, gone: () => boolean): Promise<Pieces | null> {
  const load = (name: string) => new TextureLoader().loadAsync(assetUrl(`assets/office/${name}${low ? '-low' : ''}.webp`));
  const [all, ...pictures] = await Promise.all([read('assets/office/office.glb'), ...ART.flatMap((n) => [load(n), load(`${n}-n`)])]); if (gone()) { for (const t of pictures) t.dispose(); return null; }
  pictures.forEach((t, i) => { if (i % 2 === 0) t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = low ? 2 : 8; t.needsUpdate = true; d.add(t); });
  const from = (name: string) => { const m = all.get(name); if (!m) throw new Error(`Modell fehlt: ${name}`); return m; }, end = low ? '-far' : '';
  return { lamp: from('lamp'), far: from('lamp-far'), tips: from('tips'), frame: from(`frame${end}`), horse: from(`horse${end}`), art: Object.fromEntries(ART.map((n, i) => [n, [pictures[i * 2], pictures[i * 2 + 1]] as const])) as unknown as Pieces['art'] };
}
/** The middle of the flames of a candleholder in its file, in metres, and its height. */
export const FLAMES = new Vector3(0, 0.74, 0), TALL = 0.82;
