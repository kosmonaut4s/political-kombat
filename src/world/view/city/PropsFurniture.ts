import {
  BoxGeometry, type BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, LatheGeometry, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, RingGeometry, Shape, ShapeGeometry, SphereGeometry, type Texture, TubeGeometry, Vector2, Vector3, type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { strut } from '@/game/arenas/kitCity';
import { NEON } from '../../city/format';
import { HEAD, ROUND } from './PropsNear';
import { GLOW_GLSL, type Shared } from './shared';

/** What a part of a thing does when it is dark: nothing, or one of these. The fragment shader below has the same numbers. */
const GLOWS = { none: 0, glass: 1, led: 2, red: 3, amber: 4, green: 5, poster: 6, cyan: 7, white: 8, stop: 9, walk: 10, blink: 11, magenta: 12, deep: 13 } as const;
type Rgb = readonly [number, number, number];
const IRON: Rgb = [0.035, 0.05, 0.052], STEEL: Rgb = [0.12, 0.13, 0.15], DARK: Rgb = [0.012, 0.013, 0.017], WOOD: Rgb = [0.13, 0.065, 0.035], STONE: Rgb = [0.11, 0.11, 0.125], YELLOW: Rgb = [0.45, 0.24, 0.01];

const part = (g: BufferGeometry, color: Rgb, glow: number = GLOWS.none): BufferGeometry => {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(color, i * 3);
  g.setAttribute('color', new Float32BufferAttribute(c, 3)); g.setAttribute('aGlow', new Float32BufferAttribute(new Float32Array(n).fill(glow), 1));
  return g;
};
const whole = (parts: BufferGeometry[]): BufferGeometry => { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
const pipe = (top: number, bottom: number, h: number, y: number, sides: number, open = false) => new CylinderGeometry(top, bottom, h, sides, 1, open).translate(0, y + h / 2, 0);
const lathe = (points: [number, number][], sides: number) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), sides);

/** The shapes, all with their feet at 0 and looking to +z. `fine` is false on weak devices. */
export function furniture(fine: boolean) {
  const n = fine ? 10 : 6, lantern = [
    part(lathe([[0.2, -0.1], [0.2, 0.1], [0.135, 0.2], [0.125, 0.72], [0.165, 0.78], [0.085, 0.9], [0.058, 1.15], [0.044, 3.0], [0.085, 3.06], [0.045, 3.14], [0.05, 3.42], [0.15, 3.56]], n), IRON),
    part(box(0.62, 0.03, 0.03, 0, 3.1, 0), IRON), part(new SphereGeometry(0.032, 6, 4).translate(-0.31, 3.1, 0), IRON), part(new SphereGeometry(0.032, 6, 4).translate(0.31, 3.1, 0), IRON),
    // the six panes of the old gas lanterns, wider at the top, below a little roof with a chimney
    part(pipe(0.235, 0.14, 0.5, 3.57, 6, true), IRON, GLOWS.glass), part(new ConeGeometry(0.29, 0.2, 6).translate(0, 4.17, 0), IRON), part(pipe(0.07, 0.085, 0.13, 4.24, 6), IRON), part(new SphereGeometry(0.045, 6, 5).translate(0, 4.42, 0), IRON),
    part(pipe(0.062, 0.062, 0.035, 2.72, n), DARK, GLOWS.cyan),
  ];
  const { whip: H, reach: Z } = HEAD, whip = [
    part(pipe(0.085, 0.1, 1.3, -0.1, n), STEEL), part(pipe(0.105, 0.105, 0.05, 1.2, n), DARK, GLOWS.cyan),
    part(new TubeGeometry(new CatmullRomCurve3([[1, 0], [4, 0], [6.3, 0.04], [7.35, 0.32], [7.86, 0.95], [7.94, 1.75]].map(([y, z]) => new Vector3(0, y, z))), fine ? 14 : 8, 0.055, fine ? 7 : 4), STEEL),
    part(new SphereGeometry(1, n, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.16, 0.1, 0.44).translate(0, H + 0.02, Z), STEEL), part(new CylinderGeometry(1, 1, 0.03, n).scale(0.145, 1, 0.41).translate(0, H + 0.005, Z), DARK, GLOWS.led),
  ];
  const slat = (y: number, z: number, tilt: number) => part(new BoxGeometry(1.8, 0.035, 0.115).rotateX(tilt).translate(0, y, z), WOOD), bench = [
    ...[-0.13, 0, 0.13].map((z) => slat(0.45, z, 0)), slat(0.62, -0.235, 1.35), slat(0.77, -0.27, 1.35),
    ...[-0.72, 0.72].flatMap((x) => [part(strut([x, 0, 0.17], [x, 0.44, 0.13], 0.025, 0.02, 4), IRON), part(strut([x, 0, -0.24], [x, 0.44, -0.17], 0.025, 0.02, 4), IRON), part(strut([x, 0.43, -0.17], [x, 0.86, -0.31], 0.022, 0.016, 4), IRON), part(box(0.035, 0.03, 0.38, x, 0.42, 0), IRON)]),
    part(box(1.5, 0.018, 0.03, 0, 0.405, 0.16), DARK, GLOWS.magenta),
  ];
  const column = [
    part(lathe([[0.72, -0.2], [0.72, 0.16], [0.66, 0.24], [0.64, 0.62], [0.67, 0.68], [0.6, 0.72]], fine ? 24 : 12), STONE), part(pipe(0.63, 0.63, 2.08, 0.76, fine ? 28 : 14, true), DARK, GLOWS.poster),
    part(lathe([[0.6, 2.88], [0.72, 2.92], [0.76, 3.04], [0.7, 3.1], [0.62, 3.13], [0.4, 3.34], [0.14, 3.5], [0.05, 3.56], [0.06, 3.68], [0, 3.76]], fine ? 24 : 12), STONE),
    part(pipe(0.665, 0.665, 0.03, 0.725, fine ? 24 : 12, true), DARK, GLOWS.magenta), part(pipe(0.665, 0.665, 0.03, 2.85, fine ? 24 : 12, true), DARK, GLOWS.cyan),
  ];
  const lens = (y: number, glow: number, r = 0.095) => [part(new CylinderGeometry(r, r, 0.02, fine ? 12 : 8).rotateX(Math.PI / 2).translate(0, y, 0.255), DARK, glow), part(new CylinderGeometry(r * 1.12, r * 1.12, 0.15, 8, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, y, 0.32), DARK)];
  // people on foot look at it from the side of the road, so theirs is turned by a quarter
  const small = (points: [number, number][], y: number, glow: number) => part(new ShapeGeometry(new Shape(points.map(([a, b]) => new Vector2(a, b)))).scale(0.085, 0.085, 1).translate(0, y, 0.205).rotateY(-Math.PI / 2), DARK, glow);
  const signal = [
    part(pipe(0.055, 0.06, 3.5, -0.1, n), STEEL), part(box(0.27, 0.92, 0.2, 0, 2.98, 0.14), DARK), part(box(0.4, 1.06, 0.015, 0, 2.98, 0.05), DARK), ...lens(3.27, GLOWS.red), ...lens(2.98, GLOWS.amber), ...lens(2.69, GLOWS.green),
    part(box(0.18, 0.5, 0.25, -0.11, 2.28, 0), DARK), part(box(0.09, 0.17, 0.1, 0, 1.02, 0.08), YELLOW),
    small([[-0.28, -1], [-0.28, -0.15], [-1, -0.12], [-1, 0.14], [-0.3, 0.22], [-0.2, 0.42], [-0.52, 0.5], [-0.52, 0.6], [-0.26, 0.64], [-0.22, 0.95], [0.22, 0.95], [0.26, 0.64], [0.52, 0.6], [0.52, 0.5], [0.2, 0.42], [0.3, 0.22], [1, 0.14], [1, -0.12], [0.28, -0.15], [0.28, -1]], 2.4, GLOWS.stop),
    small([[-0.75, -0.95], [-0.3, -0.35], [-0.22, 0.02], [-0.62, -0.12], [-0.72, 0.06], [-0.16, 0.34], [-0.1, 0.46], [-0.4, 0.54], [-0.38, 0.64], [-0.12, 0.66], [-0.04, 0.96], [0.36, 0.92], [0.34, 0.64], [0.62, 0.58], [0.6, 0.48], [0.26, 0.42], [0.3, 0.2], [0.8, -0.02], [0.72, -0.2], [0.28, -0.04], [0.24, -0.34], [0.62, -0.62], [0.72, -0.98], [0.44, -0.98], [0.36, -0.74], [0, -0.42], [-0.48, -1]], 2.16, GLOWS.walk),
  ];
  const mast = [
    part(pipe(0.045, 0.075, 6.1, -0.1, n), STEEL), part(strut([-0.5, 5.7, 0], [0.5, 5.7, 0], 0.025, 0.025, 4), STEEL), part(pipe(0.085, 0.085, 0.04, 2.2, n), DARK, GLOWS.cyan), part(box(0.2, 0.3, 0.14, 0, 2.6, 0.1), STEEL),
    ...[-0.5, 0.5].flatMap((x) => [part(box(0.11, 0.12, 0.3, 0, 0, 0).rotateX(0.35).rotateY(x).translate(x, 5.58, 0.08), STEEL), part(new SphereGeometry(0.02, 5, 4).translate(x * 1.16, 5.5, 0.23), DARK, GLOWS.blink)]),
  ];
  return {
    lantern: whole(lantern), whip: whole(whip), bench: whole(bench), column: whole(column), signal: whole(signal), mast: whole(mast),
    bollard: whole([part(lathe([[0.075, -0.1], [0.07, 0.62], [0.082, 0.64], [0.082, 0.7], [0.066, 0.72], [0.066, 0.8], [0.04, 0.86], [0, 0.87]], fine ? 9 : 6), IRON), part(pipe(0.084, 0.084, 0.03, 0.655, fine ? 9 : 6, true), DARK, GLOWS.cyan)]),
    flagpole: whole([part(pipe(0.03, 0.06, 9.1, -0.1, 7), STEEL), part(pipe(0.12, 0.14, 0.2, -0.1, 8), STEEL), part(new SphereGeometry(0.07, 8, 6).translate(0, 9.04, 0), STEEL, GLOWS.white)]),
    lid: whole([part(new CylinderGeometry(0.3, 0.32, 0.03, 16), STEEL), part(new RingGeometry(0.31, 0.36, 24).rotateX(-Math.PI / 2).translate(0, 0.004, 0), DARK, GLOWS.deep), part(new RingGeometry(0.36, 0.43, 24).rotateX(-Math.PI / 2).translate(0, 0.006, 0), IRON)]),
  };
}

const POSTERS: readonly [string, string, number][] = [
  ['Bürgeramt', 'Nächster freier Termin: März 2081', 1], ['Bitte eine Nummer ziehen', 'Für die Nummer.', 0], ['Digital jetzt!', 'Antrag bitte per Fax', 4],
  ['Der Flughafen ist fertig', 'Der Weg dorthin nicht', 3], ['Koalition sucht Mehrheit', 'Zuschriften anonym', 1], ['Rücktritt', 'Jetzt auch in bequemen Raten', 0],
  ['Wohnung frei!', '11 m², Blick auf die Warteschlange', 2], ['Haushalts-loch', 'Besichtigung nur nach Anmeldung', 1], ['Formular F-404', 'nicht gefunden', 5],
  ['Ersatz-verkehr', 'Schwebebus. Hält überall, fährt nie.', 3], ['Volks-begehren', 'gegen Volksbegehren', 4], ['Haltung', 'Gebraucht, drei Vorbesitzer', 0],
];
const ROWS = 4, FONT = '"Arial Narrow", "Helvetica Neue Condensed", Arial, sans-serif';
/** Three posters for each of four columns, one below the other. */
function posters(d: Disposer, size: number): Texture {
  const t = canvasTexture(d, size / 2, size, (c, w, h) => {
    const pw = w / 3, ph = h / ROWS;
    c.fillStyle = '#05060c'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.lineJoin = 'round';
    POSTERS.forEach(([big, small, hue], i) => {
      const css = (k: number) => `rgb(${NEON[hue].map((v) => Math.round(255 * Math.min(1, Math.pow(v, 0.4545) * k))).join(',')})`, x = (i % 3) * pw, y = Math.floor(i / 3) * ph, u = pw / 100;
      c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, pw, ph); c.clip();
      const g = c.createLinearGradient(0, 0, 0, ph); g.addColorStop(0, css(0.12)); g.addColorStop(0.55, css(0.34)); g.addColorStop(1, css(0.1)); c.fillStyle = g; c.fillRect(2 * u, 2 * u, 96 * u, ph - 4 * u);
      c.strokeStyle = css(0.85); c.lineWidth = 1.3 * u; c.strokeRect(6 * u, 6 * u, 88 * u, ph - 12 * u);
      // a sign of its own for each: circles, stripes or a stamp
      c.globalAlpha = 0.55; c.lineWidth = 2 * u;
      if (i % 3 === 0) for (let k = 1; k < 6; k++) { c.beginPath(); c.arc(50 * u, ph * 0.76, k * 6 * u, Math.PI, 0); c.stroke(); } else if (i % 3 === 1) for (let k = 0; k < 9; k++) { c.fillStyle = css(0.8); c.fillRect((14 + k * 8.4) * u, ph * 0.76 - (6 + ((k * 7) % 5) * 5) * u, 4 * u, (6 + ((k * 7) % 5) * 5) * u); } else { c.strokeRect(24 * u, ph * 0.6, 52 * u, ph * 0.15); c.beginPath(); c.moveTo(24 * u, ph * 0.75); c.lineTo(76 * u, ph * 0.6); c.stroke(); }
      c.globalAlpha = 1;
      const lines = (big.includes(' ') ? big.split(' ') : big.split('-')).map((l, k, all) => (big.includes('-') && !big.includes(' ') && k < all.length - 1 ? `${l}-` : l)).reduce<string[]>((o, l) => { if (o.length && `${o.at(-1)} ${l}`.length < 10) o[o.length - 1] += ` ${l}`; else o.push(l); return o; }, []);
      let at = 14 * u;
      for (const l of lines) { c.font = `900 40px ${FONT}`; const px = Math.min(24 * u, (40 * 80 * u) / c.measureText(l.toUpperCase()).width); at += px * 0.98; c.font = `900 ${px}px ${FONT}`; c.fillStyle = '#eef3ff'; c.shadowColor = css(1); c.shadowBlur = 5 * u; c.fillText(l.toUpperCase(), 50 * u, at); }
      c.shadowBlur = 0; c.font = `700 ${8.4 * u}px ${FONT}`; c.fillStyle = css(1.25);
      const words = small.split(' '), text: string[] = ['']; for (const v of words) { if (c.measureText(`${text.at(-1)} ${v}`).width > 80 * u) text.push(v); else text[text.length - 1] = `${text.at(-1)} ${v}`.trim(); }
      text.forEach((l, k) => c.fillText(l, 50 * u, ph * 0.84 + (k - text.length / 2 + 0.8) * 9.6 * u));
      c.restore();
    });
  }, true);
  return t;
}

/** The lamp of a traffic light that is on, in the German order: red, red and amber, green, amber. Also for the glow around it, see PropsLights. */
export const SIGNAL_GLSL = /* glsl */`
vec3 signal( float own ) {
  float t = mod( uTime + own, ${ROUND}.0 );
  return vec3( t < 13.2 || t >= 26.0 ? 1.0 : 0.0, ( t >= 12.0 && t < 13.2 ) || ( t >= 23.0 && t < 26.0 ) ? 1.0 : 0.0, t >= 13.2 && t < 23.0 ? 1.0 : 0.0 );
}
float walking( float own ) { float t = mod( uTime + own, ${ROUND}.0 ); return t > 1.0 && t < 9.5 ? 1.0 : 0.0; }`;

/** One material for everything that is made of iron, wood and stone, and one for its shadow. */
export function makeSolid(d: Disposer, s: Shared): { solid: MeshStandardMaterial; shade: MeshDepthMaterial } {
  const solid = d.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, side: DoubleSide })), shade = d.add(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
  const place = (sh: WebGLProgramParametersWithUniforms) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAt, aBy;\nvec3 turned( vec3 v ) { float c = cos( aAt.w ), s = sin( aAt.w ); return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }')
      .replace('#include <begin_vertex>', 'vec3 transformed = turned( position ) + aAt.xyz;');
  };
  shade.onBeforeCompile = place; shade.customProgramCacheKey = () => 'props-shade';
  const tPoster = { value: posters(d, s.q.texture) };
  solid.customProgramCacheKey = () => 'props-solid';
  solid.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, tPoster }); place(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying vec4 vOwn; varying vec3 vSpot; varying vec2 vFace; varying float vGlow, vHigh;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turned( normal );').replace('#include <project_vertex>', '#include <project_vertex>\nvOwn = aBy; vSpot = transformed; vHigh = position.y; vGlow = aGlow; vFace = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vOwn; varying vec3 vSpot; varying vec2 vFace; varying float vGlow, vHigh; uniform sampler2D tPoster; uniform float uTime;
      ${GLOW_GLSL} ${SIGNAL_GLSL}`).replace('#include <emissivemap_fragment>', /* glsl */`
      {
        vec3 wn = inverseTransformDirection( normal, viewMatrix );
        totalEmissiveRadiance += diffuseColor.rgb * glowAt( vSpot.xz + wn.xz * 0.8 ) * ( 0.62 - 0.3 * wn.y ) / ( 1.0 + vHigh * vHigh * 0.05 );
        float k = floor( vGlow + 0.5 ), calm = vOwn.z; vec3 light = vec3( 0.0 ), on = signal( vOwn.w );
        if ( k == 1.0 ) { float f = fract( vFace.x * 6.0 ), e = min( f, 1.0 - f ); light = mix( vec3( 1.25, 2.0, 2.6 ), vec3( 0.75, 0.62, 0.42 ), calm ) * smoothstep( 0.05, 0.1, e ) * smoothstep( 0.0, 0.08, vFace.y ) * ( 0.45 + 0.75 * exp( - pow( ( vFace.y - 0.5 ) * 2.6, 2.0 ) - pow( ( f - 0.5 ) * 2.2, 2.0 ) ) ); }
        else if ( k == 2.0 ) light = mix( vec3( 1.1, 2.1, 2.8 ), vec3( 0.95, 0.8, 0.56 ), calm ) * step( wn.y, 0.0 );
        else if ( k == 3.0 ) light = vec3( 3.2, 0.1, 0.05 ) * on.r;
        else if ( k == 4.0 ) light = vec3( 3.0, 1.05, 0.04 ) * on.g;
        else if ( k == 5.0 ) light = vec3( 0.08, 2.7, 1.1 ) * on.b;
        else if ( k == 6.0 && calm < 0.5 ) {
          vec2 at = vec2( vFace.x + uTime * 0.012 + vOwn.w, ( floor( vOwn.w * ${ROWS}.0 ) + vFace.y ) / ${ROWS}.0 );
          float slip = step( 0.985, fract( sin( floor( vFace.y * 24.0 ) * 12.9 + floor( uTime * 7.0 ) * 78.2 ) * 43758.5 ) ); at.x += slip * 0.012;
          light = texture2D( tPoster, at ).rgb * 1.25 * ( 0.86 + 0.14 * sin( vFace.y * 420.0 - uTime * 6.0 ) ) * ( 0.94 + 0.06 * sin( uTime * 13.0 + vOwn.w * 9.0 ) );
        }
        else if ( k == 7.0 ) light = vec3( 0.03, 0.8, 1.1 ) * ( 1.0 - calm );
        else if ( k == 8.0 ) light = vec3( 1.3, 1.45, 1.7 ) * mix( 1.0, 0.4, calm );
        else if ( k == 9.0 ) light = vec3( 2.6, 0.08, 0.05 ) * ( 1.0 - walking( vOwn.w ) );
        else if ( k == 10.0 ) light = vec3( 0.06, 2.2, 0.9 ) * walking( vOwn.w );
        else if ( k == 11.0 ) light = vec3( 2.6, 0.05, 0.05 ) * step( 0.86, fract( uTime * 0.5 + vOwn.w ) ) * ( 1.0 - calm );
        else if ( k == 12.0 ) light = vec3( 1.1, 0.04, 0.5 ) * ( 1.0 - calm );
        else if ( k == 13.0 ) light = vec3( 1.9, 0.62, 0.07 );
        totalEmissiveRadiance += light;
      }`);
  };
  return { solid, shade };
}
