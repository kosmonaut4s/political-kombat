import {
  BoxGeometry, CircleGeometry, Color, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, SphereGeometry, Vector3,
} from 'three';
import { makeReflective } from '@/game/rendering/PlanarReflection';
import { Rng } from '@/utils/random';
import { ambient, bakeEnvironment, beam, Builder, canvasTexture, card, Disposer, glowing, haze, instances, plain, surface, trees, uplight } from './kit';
import { arcBox, Assembly, bystanders, calmSpecular, drapedFlag, type Extra, flashField, glowField, horn, ledScreen, microphone, polar, RAD, slab, softbox, spotHead, truss, tvCamera } from './kitInterior';
import type { ArenaFactory, ArenaInstance } from './types';
import { tr } from '@/i18n';

/** Stage and backdrop are curved around this point behind the camera. */
const CZ = 8;
const WALL = 20.5;
const FONT = '"Arial Narrow", "Helvetica Neue Condensed", Arial, sans-serif';

/** Own emblem: a speech bubble with a microphone that looks a little like a raised fist. */
function emblem(c: CanvasRenderingContext2D, x: number, y: number, s: number, ink: string, hole: string) {
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = ink;
  c.beginPath(); c.roundRect(-50, -42, 100, 74, 20); c.fill(); c.beginPath(); c.moveTo(-26, 28); c.lineTo(-34, 56); c.lineTo(2, 30); c.fill();
  c.fillStyle = hole; c.beginPath(); c.roundRect(-13, -33, 26, 38, 13); c.fill();
  c.strokeStyle = hole; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.arc(0, -8, 22, 0.12 * Math.PI, 0.88 * Math.PI); c.moveTo(0, 14); c.lineTo(0, 23); c.moveTo(-11, 24); c.lineTo(11, 24); c.stroke();
  c.restore();
}

export const create: ArenaFactory = async ({ renderer, q, reflection }) => {
  const d = new Disposer(), root = new Group(), rng = new Rng(47);
  const [noise, floorMat, carpet, wood] = await Promise.all([
    d.env('noise', { srgb: false }),
    surface(d, 'marble', { tile: 2.6, rough: true, color: '#262a33' }),
    surface(d, 'carpet', { tile: 1.6, normal: q.detail, color: '#23365f', roughness: 0.96 }),
    surface(d, 'wood', { tile: 2.2, normal: q.detail, color: '#574a44', roughness: 0.6 }),
  ]);
  delete carpet.userData.tile; delete wood.userData.tile;
  const dark = plain(d, { color: '#14171e', roughness: 0.48, metalness: 0.35 }), black = plain(d, { color: '#0b0c10', roughness: 0.62 }), metal = plain(d, { color: '#6d7481', roughness: 0.32, metalness: 0.9 }), chrome = plain(d, { color: '#c6cedb', roughness: 0.2, metalness: 0.95 });
  const lacquer = plain(d, { color: '#12356f', roughness: 0.3, metalness: 0.15 }), foam = plain(d, { color: '#191a1f', roughness: 0.95 });
  const cyan = glowing(d, '#3fa9ff', 2.1), white = glowing(d, '#e9f3ff', 2.3), tally = glowing(d, '#ff2a1e', 4), lens = plain(d, { color: '#0a0f1e', roughness: 0.05, metalness: 0.6 });

  // ---------------------------------------------------------------- floor
  makeReflective(floorMat, reflection, 1.2, 0.008);
  calmSpecular(floorMat, 0.2, !reflection ? 0.22 : q.reflectWorld ? 1 : 0.35);
  const ground = new Mesh(d.add(new PlaneGeometry(40, 34).rotateX(-Math.PI / 2)), floorMat);
  { const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 15.4, uv.getY(i) * 13.1); }
  ground.position.z = 1; ground.receiveShadow = true;
  root.add(ground);
  const b = new Builder(d);

  // ---------------------------------------------------------------- stage
  b.add(carpet, arcBox(13.5, WALL, 0, 0.26, -27, 27, { cz: CZ, tile: 1.6 })).add(dark, arcBox(13.44, 13.5, 0, 0.27, -27.2, 27.2, { cz: CZ, seg: 18 })).add(cyan, arcBox(13.425, 13.44, 0.17, 0.2, -27, 27, { cz: CZ, seg: 18 }));
  b.add(dark, arcBox(13.0, 13.44, 0, 0.13, -8, 8, { cz: CZ, seg: 6 })).add(cyan, arcBox(12.985, 13.0, 0.085, 0.105, -8, 8, { cz: CZ, seg: 6 }));

  // ---------------------------------------------------------------- blue backdrop
  const art = canvasTexture(d, 1024, 640, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h * 0.52, 40, w / 2, h * 0.52, w * 0.62); g.addColorStop(0, '#2468c8'); g.addColorStop(0.45, '#103f8c'); g.addColorStop(1, '#061c48');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalAlpha = 0.07; c.fillStyle = '#fff';
    for (const [x, k] of [[-120, 130], [90, 46], [180, 210], [520, 90], [690, 260], [1000, 60]]) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + k, h); c.lineTo(x + k + 300, 0); c.lineTo(x + 300, 0); c.fill(); }
    c.fillStyle = '#9fd0ff';
    for (let y = 0; y < 40; y++) for (let x = 0; x < 64; x++) { const e = Math.abs(x / 63 - 0.5) * 2; c.globalAlpha = 0.16 * e * e; c.beginPath(); c.arc(x * 16 + (y % 2) * 8 + 4, y * 16 + 8, 1.2 + 4.2 * e, 0, 7); c.fill(); }
    c.globalAlpha = 1; c.strokeStyle = 'rgba(2,10,30,.55)'; c.lineWidth = 2; for (const x of [0.2, 0.4, 0.6, 0.8]) { c.beginPath(); c.moveTo(w * x, 0); c.lineTo(w * x, h); c.stroke(); }
  });
  b.add(d.add(new MeshStandardMaterial({ map: art, emissiveMap: art, emissive: '#ffffff', emissiveIntensity: 0.34, color: '#7d8798', roughness: 0.5 })), arcBox(WALL, WALL + 0.2, 0.26, 7.6, -16, 16, { cz: CZ, seg: 24 }));
  const panel = uplight(plain(d, { color: '#0f3470', roughness: 0.5 }), '#3f9dff', 2.4, 0.2, 1.7);
  // `uplight` calms a texture; panels are untextured, so give them a neutral one
  panel.map = canvasTexture(d, 4, 4, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 4, 4); });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) { const a = 16.35 + k * 3.1; b.add(panel, arcBox(WALL - 0.12, WALL + 0.2, 0.26, 7.6, s * a, s * (a + 2.75), { cz: CZ, seg: 2 })).add(cyan, arcBox(WALL + 0.05, WALL + 0.12, 0.26, 7.6, s * (a - 0.35), s * a, { cz: CZ, seg: 1 })); }
    b.add(wood, arcBox(WALL - 0.05, WALL + 0.3, 0, 8.6, s * 34.7, s * 62, { cz: CZ, seg: 12, tile: 2.2 }));
    for (let a = 36; a < 62; a += 1.6) { const p = polar(WALL - 0.1, s * a, CZ); b.box(black, 0.09, 8.4, 0.16, { x: p.x, z: p.z, ry: p.ry }); }
  }
  b.add(black, arcBox(WALL - 0.1, WALL + 0.3, 7.6, 8.6, -35, 35, { cz: CZ, seg: 24, bottom: true }));

  const sign = canvasTexture(d, 2048, 640, (c, w, h) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = 'rgba(70,160,255,.9)';
    c.fillStyle = '#fff'; c.shadowBlur = 34; c.font = `800 236px ${FONT}`; c.letterSpacing = '16px'; c.fillText(tr('PRESSEKONFERENZ'), w / 2 + 8, h * 0.58, w - 90); c.shadowBlur = 8; c.fillText(tr('PRESSEKONFERENZ'), w / 2 + 8, h * 0.58, w - 90);
    c.shadowBlur = 14; c.fillStyle = '#a9d4ff'; c.font = `600 64px ${FONT}`; c.letterSpacing = '13px'; c.fillText(tr('SAAL 1   ·   ALLE ANGABEN OHNE GEWÄHR'), w / 2, h * 0.86, w - 260);
    c.shadowBlur = 20; emblem(c, w / 2, h * 0.2, 1.55, '#ffffff', '#1a5fc0');
  });
  const signMat = glowing(d, '#f2f8ff', 1.25, sign); signMat.transparent = true; signMat.depthWrite = false;
  const letters = new Mesh(d.add(arcBox(WALL - 0.16, WALL - 0.158, 3.25, 6.5, -14.6, 14.6, { cz: CZ, seg: 24 })), signMat); letters.renderOrder = 2;
  root.add(letters);

  // ---------------------------------------------------------------- lecterns with bouquets of microphones
  const tag = (text: string, color: string) => d.add(new MeshStandardMaterial({ roughness: 0.5, map: canvasTexture(d, 96, 80, (c, w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `800 ${text.length > 4 ? 28 : 38}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 2); }) }));
  const tags = [tag('TV X', '#c8202c'), tag('K7', '#0f74c8'), tag('0815', '#23824a'), tag('RADIO', '#e08a00')];
  const front = canvasTexture(d, 256, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1d57b4'); g.addColorStop(1, '#0a2350'); c.fillStyle = g; c.fillRect(0, 0, w, h); emblem(c, w / 2, h * 0.36, 1.5, '#e9f3ff', '#1a4fa4'); c.fillStyle = '#cfe4ff'; c.font = `700 25px ${FONT}`; c.textAlign = 'center'; c.letterSpacing = '4px'; c.fillText(tr('KEINE FRAGEN'), w / 2, h * 0.6); });
  const frontMat = d.add(new MeshStandardMaterial({ map: front, emissiveMap: front, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.3 }));
  const lectern = new Assembly();
  lectern.box(dark, 0.72, 0.045, 0.5).add(lacquer, slab(0.56, 1.02, 0.07, 0.04, 0.012), { y: 0.55, z: 0.12 }).box(dark, 0.36, 1.0, 0.2, { y: 0.04, z: -0.02 });
  lectern.add(frontMat, new PlaneGeometry(0.48, 0.96), { y: 0.55, z: 0.205 });
  for (const s of [-1, 1]) lectern.box(cyan, 0.014, 1.0, 0.014, { x: s * 0.3, y: 0.05, z: 0.17 });
  lectern.add(lacquer, slab(0.78, 0.52, 0.045, 0.06, 0.012), { y: 1.1, z: -0.02, rx: -Math.PI / 2 + 0.2 }).box(chrome, 0.8, 0.02, 0.03, { y: 1.15, z: 0.25 });
  for (let i = 0; i < 9; i++) { const u = i / 8 - 0.5; microphone(lectern, metal, foam, { x: u * 0.52, y: 1.13, z: 0.2 - (i % 2) * 0.07, len: 0.27 + (i % 3) * 0.055, lean: 0.15 + (i % 2) * 0.04, side: -u * 0.2, r: i % 3 === 0 ? 0.034 : 0.027, tag: i % 2 ? undefined : tags[(i / 2) % 4] }); }
  for (const a of [-13.5, 0, 13.5]) lectern.stamp(b, { ...polar(15.1, a, CZ), y: 0.26 });

  // ---------------------------------------------------------------- monitors
  const live = canvasTexture(d, 768, 432, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#0d2f6b'); g.addColorStop(1, '#07142f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(80,170,255,.16)'; for (let i = 0; i < 9; i++) c.fillRect(i * 96 - 20, 0, 34, h);
    c.fillStyle = '#d8ebff';
    for (const [x, m] of [[270, 1], [498, -1]]) { // two pictogram boxers
      c.save(); c.translate(x, 122); c.scale(m, 1); c.beginPath(); c.arc(8, 0, 27, 0, 7); c.fill(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#d8ebff'; c.lineWidth = 40; c.beginPath(); c.moveTo(0, 62); c.lineTo(-10, 128); c.stroke();
      c.lineWidth = 19; c.beginPath(); c.moveTo(10, 54); c.lineTo(46, 74); c.lineTo(84, 44); c.moveTo(-4, 60); c.lineTo(26, 92); c.lineTo(52, 66); c.moveTo(-14, 136); c.lineTo(20, 168); c.lineTo(8, 212); c.moveTo(-18, 136); c.lineTo(-44, 172); c.lineTo(-62, 212); c.stroke(); c.restore();
    }
    c.fillStyle = '#d5202c'; c.fillRect(34, 28, 120, 46); c.fillStyle = '#fff'; c.font = `800 36px ${FONT}`; c.textBaseline = 'middle'; c.fillText('LIVE', 60, 53); c.font = `800 44px ${FONT}`; c.textAlign = 'right'; c.fillText(tr('SACHLICHER DIALOG'), w - 34, 54);
  });
  const poll = canvasTexture(d, 768, 432, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#07142f'); g.addColorStop(1, '#0d2f6b'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = `800 50px ${FONT}`; c.textBaseline = 'middle'; c.fillText(tr('BLITZUMFRAGE: WER GEWINNT?'), 34, 52, w - 68);
    for (const [i, [name, v, col]] of ([['Kämpfer 1', 50, '#2f8dff'], ['Kämpfer 2', 50, '#ff5a3c'], ['weiß nicht', 12, '#9fb2cc']] as const).entries()) {
      const y = 132 + i * 72; c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(250, y - 21, 390, 42); c.fillStyle = col; c.fillRect(250, y - 21, 7.4 * v, 42); c.fillStyle = '#e6f1ff'; c.font = `600 38px ${FONT}`; c.fillText(tr(name), 34, y); c.fillText(`${v} %`, 658, y);
    }
  });
  const ticker = canvasTexture(d, 2048, 64, (c, w, h) => {
    c.fillStyle = '#d5202c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `700 44px ${FONT}`; c.textBaseline = 'middle'; c.fillText(tr('+++ STATEMENT VERZÖGERT SICH +++ NACHFRAGEN BITTE SCHRIFTLICH +++ ALLE ANGABEN OHNE GEWÄHR +++ DIES IST SATIRE '), 0, h / 2 + 2, w);
  }, true);
  const screens = [[-6.45, live], [6.45, poll]].map(([x, map]) => {
    const s = ledScreen(d, map as typeof live, 3.8, 2.14, { power: 1.35, ticker, tickerHeight: 0.13, tickerRepeat: 0.42, speed: 0.035 }), px = x as number;
    s.mesh.position.set(px, 4.55, CZ - Math.sqrt(18.7 ** 2 - px * px)); s.mesh.lookAt(px * 0.3, 1.8, 5); root.add(s.mesh);
    const k = new Mesh(d.add(new BoxGeometry(3.94, 2.28, 0.14)), black); k.position.copy(s.mesh.position); k.quaternion.copy(s.mesh.quaternion); k.translateZ(-0.085); root.add(k);
    for (const e of [-1.2, 1.2]) { const f = new Vector3(e, 0, -0.24).applyQuaternion(s.mesh.quaternion).add(s.mesh.position); b.cyl(metal, 0.035, 0.035, 3.6, 7, { x: f.x, y: 0.26, z: f.z }).box(metal, 0.7, 0.05, 0.7, { x: f.x, y: 0.26, z: f.z, ry: 0.4 }); }
    return s;
  });

  // ---------------------------------------------------------------- lighting rig
  const rig = truss(metal, 21, 0.36, 0.62), head = spotHead(dark, white), headsAt = [-9.2, -7.7, -3.55, -1.35, 1.35, 3.55, 7.7, 9.2];
  rig.stamp(b, { y: 5.42, z: -7.3 }); rig.stamp(b, { y: 7.3, z: -1.2 });
  for (const x of headsAt) head.stamp(b, { x, y: 5.24, z: -7.3, rx: -0.42 });
  const beams = headsAt.map((x, i) => { const m = beam(d, i % 2 ? '#6fbcff' : '#d4e6ff', 0.2, 8.4, 1.2); m.position.set(x, 4.7, -7.06); m.rotation.set(-0.42, 0, -x * 0.018); m.renderOrder = 7; root.add(m); return m; });
  const halos: Parameters<typeof glowField>[1] = headsAt.map((x) => ({ x, y: 4.68, z: -6.98, size: 1.1, color: '#cfe6ff', power: 0.9 }));

  // ---------------------------------------------------------------- press pit left and right
  const cam = tvCamera(black, metal, lens, tally, 1.42), box = softbox(black, metal, glowing(d, '#f4f8ff', 1.7, canvasTexture(d, 64, 64, (c) => { const g = c.createRadialGradient(32, 32, 4, 32, 32, 44); g.addColorStop(0, '#fff'); g.addColorStop(1, '#5b6a80'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); })), 3.1);
  const aim = (x: number, z: number, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z);
  const cams: [number, number, number][] = [[4.55, -3.5, 1], [5.75, -2.7, 1.05], [8.2, -2.4, 1.08]];
  for (const s of [-1, 1]) {
    for (const [x, z, k] of cams) cam.stamp(b, { x: s * x, z, ry: aim(s * x, z), s: k });
    for (const [x, z] of [[9.4, -2.7], [12.8, -2.3]]) { box.stamp(b, { x: s * x, z, ry: aim(s * x, z) }); halos.push({ x: s * x + Math.sin(aim(s * x, z)) * 0.35, y: 3.05, z: z + Math.cos(aim(s * x, z)) * 0.35, size: 3.2, color: '#dcebff', power: 0.36 }); }
    for (const [r, y] of [[10.9, 0.35], [12.2, 0.7], [13.5, 1.05]]) b.add(dark, arcBox(r - 0.6, r + 0.7, 0, y, s * 49, s * (Math.acos(3.7 / r) / RAD), { cz: 2, seg: 6 })).add(cyan, arcBox(r - 0.612, r - 0.6, y - 0.05, y - 0.03, s * 49, s * (Math.acos(3.7 / r) / RAD), { cz: 2, seg: 6 }));
    // cables taped to the floor
    for (const [i, [x, z]] of cams.entries()) b.add(black, horn([[s * x, 0.012, z], [s * (x + 0.8), 0.012, z - 0.5 - i * 0.2], [s * (x + 1.6), 0.012, z + 0.15], [s * (x + 3.4), 0.012, z - 0.35], [s * 15, 0.012, z - 0.9]], [0.013, 0.013], 26, 5));
  }
  const pot = plain(d, { color: '#d9dde4', roughness: 0.35 }), green = new Group(); green.position.y = 0.6;
  for (const x of [-5.55, 5.55]) b.cyl(pot, 0.27, 0.2, 0.46, 18, { x, y: 0.26, z: -6.05 });
  trees(d, green, [{ x: -5.55, z: -6.05, s: 0.3 }, { x: 5.55, z: -6.05, s: 0.3 }], { leaf: '#3f6a35', trunk: '#3a2c20', cards: Math.round(90 * q.density) + 20 });
  root.add(green);
  root.add(drapedFlag(d, b, chrome, chrome, 'de', { ...polar(18.6, -8.6, CZ), y: 0.26, ry: 0.15 }, 2.75), drapedFlag(d, b, chrome, chrome, 'eu', { ...polar(18.6, 7.4, CZ), y: 0.26, ry: 0.05 }, 2.75));

  // ---------------------------------------------------------------- shell of the hall
  const booth = glowing(d, '#ffcf96', 0.55), ceiling = plain(d, { color: '#1a1e29', roughness: 0.95, emissive: '#070b14' });
  for (const s of [-1, 1]) {
    b.box(wood, 0.3, 8.6, 17, { x: s * 18.2, z: 6.9 });
    for (let z = -1; z < 15; z += 0.55) b.box(black, 0.16, 8.4, 0.09, { x: s * 18, z });
    // interpreters' booths
    for (const z of [1, 4.6, 8.2]) {
      b.box(black, 0.5, 2.6, 3.1, { x: s * 17.95, y: 2.8, z }).box(booth, 0.06, 1.45, 2.8, { x: s * 17.7, y: 3.75, z }).box(dark, 0.12, 1.1, 3.1, { x: s * 17.15, y: 2.8, z }).box(dark, 0.7, 0.14, 3.1, { x: s * 17.4, y: 5.25, z }).box(dark, 0.7, 0.1, 3.1, { x: s * 17.4, y: 2.75, z });
      for (const e of [-1.5, 1.5]) b.box(dark, 0.62, 2.5, 0.08, { x: s * 17.4, y: 2.8, z: z + e });
    }
  }
  b.box(black, 40, 8.6, 0.3, { z: 15.2 }).add(ceiling, new PlaneGeometry(44, 34).rotateX(Math.PI / 2), { y: 8.55, z: 1 });
  const lamps = glowing(d, '#a9cfff', 0.75);
  for (let x = -5; x <= 5; x++) for (let z = 0; z < 8; z++) { const e = (x + z) % 2 === 0; b.box(lamps, e ? 1.4 : 0.14, 0.05, e ? 0.14 : 1.4, { x: x * 2.4, y: 8.46, z: -10.6 + z * 2.4 }); }
  b.build(root);

  // ---------------------------------------------------------------- photographers and their flashes
  const extras: Extra[] = [], tips: [number, number, number][] = [];
  const person = (x: number, y: number, z: number, flash: number, kind: Extra['kind'] = rng.chance(0.72) ? 'photo' : rng.chance(0.5) ? 'ask' : 'write') => {
    const ry = aim(x, z, rng.range(-1.5, 1.5)), k = 0.93 + rng.next() * 0.13, flashes = kind === 'photo' && rng.chance(flash);
    // whoever does not take a picture right now looks at the last one
    extras.push({ x, y, z, ry, s: k, kind: kind === 'photo' && !flashes ? 'check' : kind });
    if (flashes) tips.push([x + Math.sin(ry) * 0.24, y + 1.76 * k, z + Math.cos(ry) * 0.24]);
  };
  for (const s of [-1, 1]) {
    for (const [i, [x, z]] of [[3.9, -4.4], [4.75, -4.7], [5.4, -4.15], [6.1, -4.75], [6.6, -3.75], [7.3, -4.3], [7.7, -3.3]].entries()) person(s * (x + rng.range(-0.1, 0.1)), 0, z, 0.9, i < 2 ? 'photo' : undefined);
    for (const [r, y] of [[10.9, 0.35], [12.2, 0.7], [13.5, 1.05]]) for (let a = 50.5; a < Math.acos(3.9 / r) / RAD; a += 4.1 / Math.max(0.45, q.density)) { const p = polar(r, s * (a + rng.range(-0.6, 0.6)), 2); person(p.x, y, p.z, 0.7); }
    if (q.density > 0.5) for (const z of [0.4, 1.7, 4, 5.3, 7.6, 8.9]) extras.push({ x: s * 17.45, y: 2.9, z, ry: (-s * Math.PI) / 2, kind: 'watch' });
  }
  const crowdBuilder = new Builder(d), press = bystanders(d, crowdBuilder, extras), pressMeshes = crowdBuilder.build(root);
  const field = flashField(d, tips, '#dfeeff', 1.55), lampGlow = glowField(d, halos);
  root.add(field.mesh, lampGlow);

  // notes nobody read
  const sheet = plain(d, { color: '#c9d2e0', roughness: 0.7, side: DoubleSide });
  instances(d, root, new PlaneGeometry(0.21, 0.297).rotateX(-Math.PI / 2), sheet, Math.round(16 * q.density), (_, o) => { o.position.set(rng.range(-8, 8), 0.006 + rng.next() * 0.005, rng.range(-4.6, 2.4)); o.rotation.y = rng.next() * 6; }).receiveShadow = true;
  // tape marks for the speakers
  const tape = plain(d, { color: '#d9b400', roughness: 0.7 });
  instances(d, root, new PlaneGeometry(0.34, 0.05).rotateX(-Math.PI / 2), tape, 6, (i, o) => { o.position.set([-2.6, 0, 2.6][i >> 1], 0.004 + (i % 2) * 0.001, -2.6); o.rotation.y = i % 2 ? 0.785 : -0.785; });

  const dust = ambient(d, { kind: 'dust', count: 180 * q.particles, box: [15, 5, 8], at: [0, 2.6, -3], velocity: [0.06, -0.03, 0.02], size: 0.02, color: '#cfe4ff', opacity: 0.45, turbulence: 0.35 });
  const air = [haze(d, noise, '#25528f', 36, 7, [0, 0, -9.4], 0.3, 0.006), ...(q.density > 0.5 ? [haze(d, noise, '#2b4a78', 26, 3.6, [0, 0, -4.9], 0.26, 0.01)] : [])];
  root.add(dust.mesh);
  for (const h of air) root.add(h.mesh);

  // ---------------------------------------------------------------- light
  const key = new DirectionalLight('#fff6ec', 4.8);
  const rimL = new DirectionalLight('#58b4ff', 7); rimL.position.set(-6.7, 3.6, -4.6);
  const rimR = new DirectionalLight('#d9ecff', 5.6); rimR.position.set(6.7, 3.8, -4.8);
  const hemi = new HemisphereLight('#a9ccff', '#1b2233', 0.75);
  root.add(key, key.target, rimL, rimR, hemi);
  if (q.detail) { const l = new PointLight('#5fb2ff', 26, 11, 1.7); l.position.set(0, 3.4, -9.8); root.add(l); }

  const environment = bakeEnvironment(d, renderer, (s) => {
    s.add(new Mesh(d.add(new SphereGeometry(30, 20, 12)), plain(d, { color: '#000', emissive: '#0d1626', side: DoubleSide })));
    const g = new Mesh(d.add(new CircleGeometry(28, 24).rotateX(-Math.PI / 2)), plain(d, { color: '#000', emissive: '#090c13' })); g.position.y = -1; s.add(g);
    s.add(card('#2f8dff', 2.6, 22, 7, 0, 4, -13), card('#e6f1ff', 9, 2.4, 2.4, -8, 4.5, -4), card('#e6f1ff', 9, 2.4, 2.4, 8, 4.5, -4), card('#fff2e2', 3, 6, 3.6, -6, 7, 9), card('#b9d8ff', 1.6, 14, 10, 0, 9, 1));
  });

  const bodyPan = new Vector3();
  let next = 0.6, left = 0, right = 0, quiet = 0;
  const arena: ArenaInstance = {
    // people, light cones and dust stay out of the mirror image to save time
    root, floor: [ground, ...pressMeshes, ...beams, dust.mesh, green], environment, envIntensity: 0.72, background: new Color('#070a11'), fog: new FogExp2('#122038', 0.012), key, keyOffset: [-3.2, 6.4, 5.4],
    post: { exposure: 1.02, bloom: 0.62, threshold: 0.95, contrast: 1.05, saturation: 1.06, vignette: 0.5, shadowTint: new Color(0, 0.004, 0.016), highTint: new Color(0.99, 1, 1.02) },
    camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 },
    onSound: null,
    update({ t, dt, excitement }) {
      dust.update(t); press.update(t, excitement);
      for (const h of air) h.update(t);
      for (const s of screens) s.update(t);
      for (const [i, m] of beams.entries()) m.rotation.z = -headsAt[i] * 0.018 + Math.sin(t * 0.35 + i * 1.3) * 0.05;
      field.update(dt);
      quiet -= dt;
      if (t > next && field.count) {
        for (let n = 1 + Math.floor(rng.next() * (1 + excitement * 3.5)); n > 0; n--) {
          const i = rng.int(field.count), x = tips[i][0];
          field.fire(i, 0.65 + rng.next() * 0.6);
          if (Math.abs(x) < 10) { if (x < 0) left = 1; else right = 1; }
          bodyPan.x = x;
        }
        if (quiet <= 0) { arena.onSound?.('cameraFlash', 0.12 + excitement * 0.4 + rng.next() * 0.1, Math.max(-1, Math.min(1, bodyPan.x / 8))); quiet = 0.07; }
        next = t - Math.log(1 - rng.next() * 0.98) * (0.95 - Math.min(1, excitement) * 0.87);
      }
      left *= Math.exp(-dt * 15); right *= Math.exp(-dt * 15);
      rimL.intensity = 7 + left * 9; rimR.intensity = 5.6 + right * 9; hemi.intensity = 0.75 + (left + right) * 0.35;
    },
    dispose() { for (const a of [lectern, rig, head, cam, box]) a.dispose(); key.dispose(); d.dispose(); root.clear(); },
  };
  return arena;
};
