import { LIFE_GLSL, uLife, uVeil } from './LifeField';
import { tr } from '@/i18n';
import {
  BoxGeometry, type BufferGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, LatheGeometry, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, RGBADepthPacking, RingGeometry, Shape, ShapeGeometry, SphereGeometry, type Texture, TubeGeometry, Vector2, Vector3, type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { strut } from '@/game/arenas/kitCity';
import { NEON } from '../../city/format';
import { HEAD, ROUND } from './PropsNear';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './shared';

/** What a part of a thing does when it is dark: nothing, or one of these. The fragment shader below has the same numbers. */
export const GLOWS = { none: 0, glass: 1, led: 2, red: 3, amber: 4, green: 5, poster: 6, cyan: 7, white: 8, stop: 9, walk: 10, blink: 11, magenta: 12, deep: 13, holo: 14, fungus: 15, board: 16, front: 17, warn: 18, lime: 19, grate: 20, wheel: 21, dial: 22 } as const;
type Rgb = readonly [number, number, number];
export const DARK: Rgb = [0.012, 0.013, 0.017];
const IRON: Rgb = [0.035, 0.05, 0.052], STEEL: Rgb = [0.12, 0.13, 0.15], WOOD: Rgb = [0.13, 0.065, 0.035], STONE: Rgb = [0.11, 0.11, 0.125], YELLOW: Rgb = [0.45, 0.24, 0.01];

export const part = (g: BufferGeometry, color: Rgb, glow: number = GLOWS.none): BufferGeometry => {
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
    // a grate over a shaft: an iron collar, bars across the hole, and the glow at the bottom that is seen between them
    lid: whole([
      part(pipe(0.43, 0.49, 0.082, -0.06, 24, true), IRON), part(new RingGeometry(0.36, 0.43, 24).rotateX(-Math.PI / 2).translate(0, 0.022, 0), IRON), part(pipe(0.36, 0.36, 0.02, 0.002, 24, true), DARK),
      part(new CircleGeometry(0.36, 20).rotateX(-Math.PI / 2).translate(0, 0.002, 0), DARK, GLOWS.grate),
      ...[-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].map((x) => part(box(0.03, 0.018, 2 * Math.sqrt(0.1296 - x * x), x, 0.011, 0), IRON)), ...[-0.17, 0, 0.17].map((z) => part(box(2 * Math.sqrt(0.1296 - z * z), 0.016, 0.026, 0, 0.01, z), IRON)),
    ]),
  };
}

/** What stands at walls and lies about, only where there is time to draw it. */
export function leftovers() {
  const WHITE: Rgb = [0.5, 0.5, 0.52], RED: Rgb = [0.42, 0.02, 0.02], plane = (w: number, h: number, x: number, y: number, z: number) => new PlaneGeometry(w, h).translate(x, y, z), rail = (x: number, y: number, z: number, long: number) => Array.from({ length: 8 }, (_, i) => part(box(long / 8, 0.17, 0.03, x + (i - 3.5) * (long / 8), y, z), i % 2 ? WHITE : RED));
  const vending = [
    part(box(0.96, 1.86, 0.66, 0, 1, 0.34), STEEL), part(box(0.8, 0.1, 0.5, 0, 0.05, 0.34), DARK), part(plane(0.84, 1.62, 0, 1.04, 0.675), DARK, GLOWS.front),
    ...[-0.455, 0.455].map((x) => part(box(0.03, 1.74, 0.03, x, 1.03, 0.68), DARK, GLOWS.cyan)), part(box(0.94, 0.03, 0.03, 0, 1.9, 0.68), DARK, GLOWS.magenta),
  ];
  const bins = ([[-0.66, [0.02, 0.07, 0.24], GLOWS.cyan], [0, [0.4, 0.25, 0.01], GLOWS.deep], [0.66, [0.02, 0.13, 0.05], GLOWS.lime]] as const).flatMap(([x, color, glow]) => [
    part(new CylinderGeometry(0.4, 0.33, 0.98, 4, 1).rotateY(Math.PI / 4).translate(x, 0.55, 0.36), color), part(box(0.6, 0.06, 0.62, 0, 0, 0).rotateX(0.12).translate(x, 1.09, 0.36), color), part(box(0.34, 0.035, 0.02, x, 0.86, 0.645), DARK, glow),
    part(new CylinderGeometry(0.08, 0.08, 0.05, 8).rotateZ(Math.PI / 2).translate(x - 0.22, 0.08, 0.12), DARK), part(new CylinderGeometry(0.08, 0.08, 0.05, 8).rotateZ(Math.PI / 2).translate(x + 0.22, 0.08, 0.12), DARK),
  ]);
  const site = [
    ...rail(0, 0.98, 0.82, 2.4), ...rail(0, 0.5, 0.82, 2.4), ...[-1.05, 1.05].flatMap((x) => [part(box(0.05, 1.12, 0.05, x, 0.6, 0.79), STEEL), part(box(0.24, 0.07, 0.5, x, 0.035, 0.72), DARK), part(new CylinderGeometry(0.085, 0.085, 0.07, 12).rotateX(Math.PI / 2).translate(x, 1.24, 0.82), DARK, GLOWS.warn), part(box(0.1, 0.06, 0.09, x, 1.13, 0.82), YELLOW)]),
    ...[-0.6, 0.6].map((x) => part(box(0.05, 2.2, 0.05, x, 1.1, 0.12), STEEL)), part(box(1.56, 1, 0.03, 0, 1.76, 0.16), DARK), part(plane(1.5, 0.94, 0, 1.76, 0.18), DARK, GLOWS.board),
    ...[-0.5, 0.35].flatMap((x, i) => [part(new ConeGeometry(0.13, 0.46, 9).translate(x, 0.25, 0.42 + i * 0.1), [0.5, 0.12, 0.01]), part(box(0.32, 0.03, 0.32, x, 0.015, 0.42 + i * 0.1), DARK), part(pipe(0.075, 0.098, 0.1, 0.22, 9, true).translate(x, 0, 0.42 + i * 0.1), WHITE)]),
    part(new SphereGeometry(0.5, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.8, 0.8, 0.45).translate(0.1, 0, 0.32), [0.1, 0.075, 0.05]),
  ];
  const scooter = whole([
    part(box(0.17, 0.05, 0.62, 0, 0.15, -0.02), DARK), part(box(0.175, 0.018, 0.58, 0, 0.12, -0.02), DARK, GLOWS.magenta), ...[-0.44, 0.44].map((z) => part(new CylinderGeometry(0.115, 0.115, 0.05, 12).rotateZ(Math.PI / 2).translate(0, 0.115, z), DARK)),
    part(strut([0, 0.13, 0.44], [0, 1.1, 0.3], 0.028, 0.024, 6), STEEL), part(strut([-0.25, 1.1, 0.3], [0.25, 1.1, 0.3], 0.017, 0.017, 5), DARK), part(new SphereGeometry(0.04, 7, 5).translate(0, 1.0, 0.35), DARK, GLOWS.white), part(box(0.06, 0.02, 0.09, 0, 0.27, -0.42), DARK, GLOWS.blink),
  ]).rotateZ(1.36).translate(0.5, 0.13, 0);
  const noentry = [
    part(new RingGeometry(0.31, 0.355, 32).translate(0, 1.55, 0), [1, 0.04, 0.05], GLOWS.holo), part(new RingGeometry(0, 0.29, 32).translate(0, 1.55, 0), [0.5, 0.012, 0.03], GLOWS.holo),
    // the bar on both sides: a red disc without it is a balloon
    ...[-0.012, 0.012].map((z) => part(plane(0.44, 0.11, 0, 1.55, z), [0.75, 0.85, 1], GLOWS.holo)),
  ];
  const fungi = [
    ...([[0, 0, 0.3, 0.13], [0.2, 0.1, 0.2, 0.09], [-0.17, 0.14, 0.24, 0.1], [0.08, -0.22, 0.15, 0.08], [-0.25, -0.12, 0.13, 0.07], [0.33, -0.1, 0.1, 0.055], [0.02, 0.32, 0.12, 0.06]] as const).flatMap(([x, z, h, r]) => [
      part(new CylinderGeometry(r * 0.17, r * 0.3, h, 5, 1, true).translate(x, h / 2, z), [0.16, 0.17, 0.2]), part(new SphereGeometry(r, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1).translate(x, h, z), DARK, GLOWS.fungus), part(new RingGeometry(r * 0.2, r, 9).rotateX(Math.PI / 2).translate(x, h + 0.002, z), DARK, GLOWS.fungus),
    ]),
    ...Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, l = 0.34 + (i % 3) * 0.1; return part(new ConeGeometry(0.035, l, 3).translate(0, l / 2, 0).rotateX(0.5 + (i % 4) * 0.14).rotateY(a).translate(Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28), [0.07, 0.4, 0.3]); }),
  ];
  // a tub of rough stone with earth in it and one thin line of light at its foot
  const planter = [part(box(1.4, 0.38, 0.54, 0, 0.23, 0), STONE), part(box(1.46, 0.05, 0.6, 0, 0.42, 0), [0.075, 0.075, 0.085]), part(box(1.3, 0.03, 0.44, 0, 0.435, 0), [0.016, 0.011, 0.008]), part(box(1.32, 0.4, 0.46, 0, -0.16, 0), DARK), part(box(1.41, 0.008, 0.55, 0, 0.075, 0), DARK, GLOWS.cyan)];
  return { planter: whole(planter), vending: whole(vending), bins: whole(bins), site: whole(site), scooter, noentry: whole(noentry), fungi: whole(fungi).scale(1.35, 1.35, 1.35) };
}

/** What stands on the boards of the building sites, and what the machines sell. */
const BOARDS: readonly (readonly [string, string, string])[] = [['BAUENDE:', '2071', 'Vorläufig. Wie immer.'], ['HIER ENTSTEHT', 'EINE BAUSTELLE', 'Bauzeit: ja'], ['UMLEITUNG', 'DER UMLEITUNG', 'Bitte folgen Sie sich selbst'], ['WIR BAUEN', 'FÜR SIE', 'Fragen Sie nicht, was']];
const GOODS: readonly (readonly [string, string, number])[] = [['FORMULARE', 'Alle Größen. Keins passt.', 1], ['TERMINE', 'ausverkauft bis 2081', 0], ['GEDULD', '2,50 je Dose', 4], ['STEMPEL', 'heiß und fettig', 3]];
/** Four boards in the upper row, the fronts of four machines in the lower one. */
function boards(d: Disposer, size: number): Texture {
  const css = (hue: number, k = 1) => `rgb(${NEON[hue].map((v) => Math.round(255 * Math.min(1, Math.pow(v, 0.4545) * k))).join(',')})`;
  return canvasTexture(d, size, size / 2, (c, w, h) => {
    const s = w / 4; c.textAlign = 'center'; c.textBaseline = 'middle';
    const line = (text: string, x: number, y: number, px: number, most: number) => { text = tr(text); c.font = `900 ${px}px ${FONT}`; const k = Math.min(1, most / c.measureText(text).width); c.save(); c.translate(x, y); c.scale(k, 1); c.fillText(text, 0, 0); c.restore(); };
    BOARDS.forEach(([top, big, small], i) => {
      c.save(); c.translate(i * s, 0); c.scale(s / 150, s / 94); // units of a centimetre
      c.fillStyle = '#e8a200'; c.fillRect(0, 0, 150, 94); c.fillStyle = '#0a0a0e'; c.fillRect(4, 14, 142, 66);
      for (let x = -10; x < 160; x += 16) for (const y of [0, 82]) { c.beginPath(); c.moveTo(x, y + 12); c.lineTo(x + 8, y + 12); c.lineTo(x + 16, y); c.lineTo(x + 8, y); c.fill(); }
      c.fillStyle = '#ffb21f'; line(top, 75, 26, 15, 130); c.fillStyle = '#fff3d6'; line(big, 75, 46, 27, 132); c.fillStyle = '#ffb21f'; line(small, 75, 69, 10, 130); c.restore();
    });
    GOODS.forEach(([name, small, hue], i) => {
      c.save(); c.translate(i * s, h / 2); c.scale(s / 84, s / 162);
      const g = c.createLinearGradient(0, 0, 0, 162); g.addColorStop(0, css(hue, 0.5)); g.addColorStop(0.3, '#070912'); g.addColorStop(1, css(hue, 0.22)); c.fillStyle = g; c.fillRect(0, 0, 84, 162);
      c.fillStyle = '#ffffff'; line(name, 42, 15, 15, 74); c.fillStyle = css(hue, 1.3); line(small, 42, 28, 7, 74);
      // shelves with goods and a slot below them
      for (let r = 0; r < 5; r++) for (let q = 0; q < 6; q++) { const x = 7 + q * 9.6, y = 38 + r * 17, k = (r * 7 + q * 3 + i * 5) % 6; c.fillStyle = css((hue + k) % 6, 0.62 + 0.1 * k); if (k % 3) c.fillRect(x, y + 3, 7.4, 10); else { c.beginPath(); c.arc(x + 3.7, y + 8, 4, 0, 7); c.fill(); } c.fillStyle = '#c9d6ff'; c.fillRect(x - 1, y + 13.6, 9.6, 1); }
      c.fillStyle = css(hue); c.fillRect(68, 42, 10, 16); c.fillStyle = '#0a0d18'; for (let k = 0; k < 6; k++) c.fillRect(69.5 + (k % 2) * 4, 44 + Math.floor(k / 2) * 4.5, 3, 3);
      c.fillStyle = '#020308'; c.fillRect(10, 130, 54, 20); c.strokeStyle = css(hue); c.lineWidth = 1.2; c.strokeRect(10, 130, 54, 20); c.restore();
    });
  }, true);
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
    POSTERS.map(([big, small, hue]) => [tr(big), tr(small), hue] as const).forEach(([big, small, hue], i) => {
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

/** What the road leaves on everything that is driven: x mud from below (`low` metres high), y scratches, z drops of rain that catch the light, w the joints between two sheets. */
export const WEAR_GLSL = /* glsl */`
float wearHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float wearNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( wearHash( i ), wearHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wearHash( i + vec2( 0.0, 1.0 ) ), wearHash( i + 1.0 ), f.x ), f.y ); }
/** the side of a body one looks at, laid flat */
vec2 flatOf( vec3 p ) { vec3 n = abs( cross( dFdx( p ), dFdy( p ) ) ); return n.x > max( n.y, n.z ) ? p.zy : n.y > n.z ? p.zx : p.xy; }
vec4 wear( vec3 p, float low ) {
  vec2 q = flatOf( p ), w = fwidth( q ) + 1e-5; float wide = max( w.x, w.y ), spots = wearNoise( q * 7.0 ) * 0.6 + wearNoise( q * 23.0 ) * 0.4;
  float mud = smoothstep( 0.42, 0.95, spots + ( low - p.y ) * 1.3 ) * 0.75;
  vec2 g = q * vec2( 2.3, 7.0 ), i = floor( g ), f = fract( g ) - 0.5; float h = wearHash( i ), d = abs( f.y - f.x * ( h - 0.5 ) * 1.6 ) / 7.0;
  float scratch = step( 0.66, wearHash( i + 9.0 ) ) * ( 1.0 - smoothstep( 0.35, 0.5, abs( f.x ) + h * 0.2 ) ) * ( 1.0 - smoothstep( max( 0.0012, wide * 0.6 ), max( 0.0024, wide * 1.4 ), d ) ) * min( 1.0, 0.0024 / wide );
  g = q * 34.0; i = floor( g ); f = fract( g ) - 0.5 - ( vec2( wearHash( i ), wearHash( i + 5.0 ) ) - 0.5 ) * 0.5; float r = 0.1 + 0.16 * wearHash( i + 2.0 ), l = length( f );
  float drop = step( 0.5, wearHash( i + 7.0 ) ) * ( 1.0 - smoothstep( r * 0.8, r, l ) ) * smoothstep( - 0.2 * r, r, f.y ) * ( 1.0 - smoothstep( 0.01, 0.025, wide ) );
  g = q / vec2( 0.86, 0.47 ) + vec2( 0.31, 0.12 ); f = abs( fract( g ) - 0.5 ) * vec2( 0.86, 0.47 ); f = vec2( 0.43, 0.235 ) - f;
  float seam = ( 1.0 - smoothstep( max( 0.004, wide * 0.6 ), max( 0.008, wide * 1.4 ), min( f.x, f.y ) ) ) * min( 1.0, 0.008 / wide );
  return vec4( mud, scratch, drop, seam );
}`;

/** One material for everything that is made of iron, wood and stone, and one for its shadow. */
export function makeSolid(d: Disposer, s: Shared): { solid: MeshStandardMaterial; shade: MeshDepthMaterial } {
  const solid = d.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, side: DoubleSide })), shade = d.add(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }));
  const place = (sh: WebGLProgramParametersWithUniforms) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAt, aBy; attribute vec3 aSteer;\nvec3 turned( vec3 v ) { float c = cos( aAt.w ), s = sin( aAt.w ); return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }')
      .replace('#include <begin_vertex>', /* what can be steered turns with the bars */ 'vec3 held = position, transformed; /* a brake lever: its outer end comes towards the fingers */ if ( aSteer.z > 9.0 ) held.z -= 0.16 * floor( aBy.w / 10.0 ) / 20.0 * max( 0.0, abs( held.x ) - mod( aSteer.z, 10.0 ) ); transformed = held; if ( aSteer.x > 0.0 ) { float a = ( 1.0 - aBy.y ) * 0.42 * aSteer.x, c = cos( a ), s = sin( a ), z = held.z - aSteer.y; transformed = vec3( held.x * c + z * s, held.y, aSteer.y + z * c - held.x * s ); } transformed = turned( transformed ) + aAt.xyz;');
  };
  shade.onBeforeCompile = place; shade.customProgramCacheKey = () => 'props-shade';
  const tPoster = { value: posters(d, s.q.texture) }, tBoard = { value: s.q.density > 0.5 ? boards(d, s.q.texture) : null };
  solid.customProgramCacheKey = () => 'props-solid';
  solid.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { ...s.around, uTime: s.uniforms.uTime, uGlow: s.uniforms.uGlow, uLife, uVeil, uStill, tPoster, tBoard }); place(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying vec4 vOwn; varying vec3 vSpot; varying vec2 vFace; varying float vGlow, vHigh; varying vec3 vBody; flat varying float vHue; flat varying vec2 vRoot;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turned( normal );').replace('#include <project_vertex>', '#include <project_vertex>\nvOwn = aBy; vSpot = transformed; vHigh = position.y; vGlow = aGlow; vFace = uv; vBody = position; vHue = aSteer.z > 9.0 ? floor( aSteer.z / 10.0 ) : aSteer.z; vRoot = aAt.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vOwn; varying vec3 vSpot; varying vec2 vFace; varying float vGlow, vHigh; varying vec3 vBody; flat varying float vHue; flat varying vec2 vRoot; uniform sampler2D tPoster, tBoard; uniform float uTime, uStill;
      ${GLOW_GLSL} ${SIGNAL_GLSL} ${WEAR_GLSL} ${AROUND_GLSL} ${LIFE_GLSL}`).replace('#include <emissivemap_fragment>', /* glsl */`
      {
        vec3 wn = inverseTransformDirection( normal, viewMatrix );
        totalEmissiveRadiance += diffuseColor.rgb * glowAt( vSpot.xz + wn.xz * 0.8 ) * ( 0.62 - 0.3 * wn.y ) / ( 1.0 + vHigh * vHigh * 0.05 );
        // what is ridden: woven carbon, scratches, mud from the road, and an outline in its own light
        if ( vHue > 0.5 ) {
          float dirty = 0.0, far = length( vViewPosition ), near = 1.0 - smoothstep( 6.0, 18.0, far ); vec3 hue = vHue < 1.5 ? vec3( 0.03, 0.7, 1.0 ) : vec3( 1.0, 0.05, 0.42 );
          if ( near > 0.0 ) {
            vec4 w = wear( vBody, 0.42 ); vec2 q = flatOf( vBody ) * 62.0, id = floor( q ); float weave = mod( id.x + id.y, 2.0 ), fine = 1.0 - smoothstep( 0.2, 0.7, max( fwidth( q.x ), fwidth( q.y ) ) ), thread = weave > 0.5 ? fract( q.x * 3.0 ) : fract( q.y * 3.0 );
            diffuseColor.rgb *= 1.0 - near * fine * ( 0.3 * weave + 0.16 * thread ); roughnessFactor = mix( roughnessFactor, 0.24 + 0.3 * weave, near * fine );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.11, 0.095, 0.085 ), w.x * near ); roughnessFactor = mix( roughnessFactor, 0.95, w.x * near ); dirty = w.x * near; totalEmissiveRadiance += ( glowAt( vSpot.xz ) + 0.25 ) * ( w.y * 0.12 + w.z * 0.1 ) * near;
          }
          float rim = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ); totalEmissiveRadiance += hue * rim * rim * rim * 0.2 * ( 1.0 - uStill );
          // lacquer and metal show the city around them
          vec3 to = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), at = cameraPosition - to * far, rr = reflect( - to, wn );
          totalEmissiveRadiance += ( cityIn( at, rr, 1.4 ).rgb * ( 0.07 + 0.9 * rim * rim * rim * rim * rim ) + cityIn( at, rr, 4.4 ).rgb * diffuseColor.rgb * 1.1 ) * ( 1.0 - 0.85 * dirty );
        }
        float k = floor( vGlow + 0.5 ), calm = vOwn.z; vec3 light = vec3( 0.0 ), on = signal( vOwn.w );
        if ( k == 1.0 ) { float f = fract( vFace.x * 6.0 ), e = min( f, 1.0 - f ); light = mix( vec3( 1.25, 2.0, 2.6 ), vec3( 0.75, 0.62, 0.42 ), calm ) * smoothstep( 0.05, 0.1, e ) * smoothstep( 0.0, 0.08, vFace.y ) * ( 0.45 + 0.75 * exp( - pow( abs( ( vFace.y - 0.5 ) * 2.6 ), 2.0 ) - pow( abs( ( f - 0.5 ) * 2.2 ), 2.0 ) ) ); }
        else if ( k == 2.0 ) light = mix( vec3( 1.1, 2.1, 2.8 ), vec3( 0.95, 0.8, 0.56 ), calm ) * step( wn.y, 0.0 );
        else if ( k == 3.0 ) light = vec3( 3.2, 0.1, 0.05 ) * on.r;
        else if ( k == 4.0 ) light = vec3( 3.0, 1.05, 0.04 ) * on.g;
        else if ( k == 5.0 ) light = vec3( 0.08, 2.7, 1.1 ) * on.b;
        else if ( k == 6.0 && calm < 0.5 ) {
          vec2 at = vec2( vFace.x + uTime * 0.012 + vOwn.w, ( floor( vOwn.w * ${ROWS}.0 ) + vFace.y ) / ${ROWS}.0 );
          float slip = ( 1.0 - uStill ) * step( 0.985, fract( sin( floor( vFace.y * 24.0 ) * 12.9 + floor( uTime * 7.0 ) * 78.2 ) * 43758.5 ) ); at.x += slip * 0.012;
          light = texture2D( tPoster, at ).rgb * 1.25 * ( 0.86 + 0.14 * sin( vFace.y * 420.0 - uTime * 6.0 ) ) * ( 0.94 + 0.06 * sin( uTime * 13.0 + vOwn.w * 9.0 ) );
        }
        else if ( k == 7.0 ) light = vec3( 0.03, 0.8, 1.1 ) * ( 1.0 - calm );
        else if ( k == 8.0 ) light = vec3( 1.3, 1.45, 1.7 ) * mix( 1.0, 0.4, calm );
        else if ( k == 9.0 ) light = vec3( 2.6, 0.08, 0.05 ) * ( 1.0 - walking( vOwn.w ) );
        else if ( k == 10.0 ) light = vec3( 0.06, 2.2, 0.9 ) * walking( vOwn.w );
        else if ( k == 11.0 ) light = vec3( 2.6, 0.05, 0.05 ) * step( 0.86, fract( uTime * 0.5 + vOwn.w ) ) * ( 1.0 - calm );
        else if ( k == 12.0 ) light = vec3( 1.1, 0.04, 0.5 ) * ( 1.0 - calm );
        else if ( k == 13.0 ) light = vec3( 1.9, 0.62, 0.07 );
        // a sign made of light: lines that wander upwards with gaps between them
        else if ( k == 14.0 ) { if ( fract( vHigh * 26.0 - uTime * 0.35 ) > 0.74 ) discard; light = diffuseColor.rgb * 2.3 * ( 0.82 + 0.18 * sin( uTime * 1.9 + vOwn.w * 40.0 ) ); }
        else if ( k == 15.0 ) light = ( vOwn.w < 3.5 ? vec3( 0.06, 0.75, 1.1 ) : vOwn.w < 4.5 ? vec3( 0.42, 0.16, 1.5 ) : vec3( 1.2, 0.1, 0.75 ) ) * ( wn.y < -0.5 ? 1.5 : 0.35 + 0.7 * pow( max( 1.0 - abs( wn.y ), 0.0 ), 2.0 ) ) * ( 0.75 + 0.25 * sin( uTime * 0.8 + vSpot.x * 3.0 ) );
        else if ( k == 16.0 || k == 17.0 ) light = texture2D( tBoard, vec2( floor( fract( vOwn.w * 7.0 ) * 4.0 ) + vFace.x, vFace.y + 17.0 - k ) / vec2( 4.0, 2.0 ) ).rgb * ( k == 16.0 ? 0.62 : 1.35 );
        else if ( k == 18.0 ) light = vec3( 3.2, 1.15, 0.04 ) * ( 0.12 + 0.88 * smoothstep( 0.1, 0.8, sin( uTime * 4.4 + vOwn.w * 9.0 + sign( vFace.x - 0.5 ) ) ) );
        else if ( k == 19.0 ) light = vec3( 0.2, 1.6, 0.4 );
        // the bottom of a shaft below a grate: the light is strongest in the middle and breathes
        else if ( k == 20.0 ) { float r = length( vFace - 0.5 ) * 2.0; light = vec3( 1.25, 0.36, 0.045 ) * ( 0.06 + 0.94 * exp( - r * r * 3.2 ) ) * ( 0.6 + 0.22 * sin( uTime * 1.3 + vOwn.w * 40.0 ) + 0.1 * sin( uTime * 3.7 + vOwn.w * 17.0 ) ); }
        // the rim of a wheel: arcs of light that roll with it
        // the instruments of what is ridden: ten bars for its speed, which comes as 2 to 3, and a line that says that it is on
        else if ( k == 22.0 ) { vec3 own = vHue < 1.5 ? vec3( 0.05, 1.3, 1.7 ) : vec3( 1.7, 0.12, 0.8 ); float on = step( 1.5, vOwn.w ), b = vFace.x * 10.0, f = abs( fract( b ) - 0.5 ), full = step( floor( b ) + 0.5, ( mod( vOwn.w, 10.0 ) - 2.0 ) * 10.0 ) * on, tall = 0.3 + 0.045 * floor( b );
          light = own * ( 0.05 + ( 1.0 - step( 0.36, f ) ) * step( 0.2, vFace.y ) * step( vFace.y, 0.2 + tall ) * ( 0.14 + 1.3 * full ) + on * step( vFace.y, 0.1 ) * step( 0.04, vFace.y ) * 0.8 ); if ( full > 0.5 && b > 8.0 ) light = light.zyx * vec3( 1.6, 0.5, 0.3 ); }
        else if ( k == 21.0 ) { float a = fract( vFace.x * 5.0 - vOwn.x * 0.7958 ); light = ( vHue < 1.5 ? vec3( 0.03, 0.9, 1.25 ) : vec3( 1.25, 0.05, 0.56 ) ) * ( 0.3 + 1.5 * smoothstep( 0.0, 0.12, a ) * ( 1.0 - smoothstep( 0.55, 0.7, a ) ) ) * ( 1.0 - calm ); }
        totalEmissiveRadiance += light * ( vHue > 0.5 ? 1.0 : woken( lifeAt( vRoot ).r, luckAt( vRoot ) ) );
      }`);
  };
  return { solid, shade };
}
