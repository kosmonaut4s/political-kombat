import {
  type BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight, Mesh, MeshStandardMaterial, Path, PlaneGeometry, PointLight, type ShaderMaterial, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { makeReflective } from '@/game/rendering/PlanarReflection';
import { Rng } from '@/utils/random';
import { ambient, bakeEnvironment, Builder, canvasTexture, card, Disposer, flags, glow, glowing, haze, instances, plain, skyDome, surface, trees, worldUV } from './kit';
import { archHole, calmFloor, facadeMaps, glowField, limousine, merged, patch, plate, rectShape, uplit } from './kitCity';
import type { ArenaFactory, ArenaInstance } from './types';

const Z = -88; // front of the cube
const W = 47, H = 24;
/** Direction towards the low sun behind the building, on the right. */
const SUN = new Vector3(0.3, 0.19, -0.95).normalize();

/** Free-standing concrete stele: a bean-shaped plan, drawn upwards in a slow wave. */
function stele(height: number, r: number, wave: number, seed: number): BufferGeometry {
  const s = new Shape(), n = 14;
  const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 + 0.42 * Math.cos(a * 2 + seed) + 0.16 * Math.sin(a * 3 + seed * 2); return new Vector2(Math.cos(a) * r * k, Math.sin(a) * r * 0.62 * k); });
  s.moveTo(pts[0].x, pts[0].y); s.splineThru([...pts.slice(1), pts[0]]);
  const g = plate(s, height, { steps: 12, curve: 26 }).translate(0, 0, height / 2).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / height, k = 1 + 0.35 * (1 - t) ** 2; p.setX(i, p.getX(i) * k + Math.sin(t * 3.6 + seed) * wave); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
}

export const create: ArenaFactory = async ({ renderer, q, reflection }) => {
  const d = new Disposer(), root = new Group(), rng = new Rng(44);
  const [sky, noise, floorMat, concrete, white, lawn, carpet] = await Promise.all([
    d.env('sky_dusk'), d.env('noise', { srgb: false }),
    surface(d, 'marble', { tile: 5, normal: true, roughness: 0.46, normalScale: new Vector2(0.6, 0.6), color: '#77716d' }),
    surface(d, 'concrete', { tile: 7, normal: q.detail, color: '#b9b2ab', roughness: 0.88 }),
    surface(d, 'concrete', { tile: 9, normal: q.detail, color: '#a19894', roughness: 0.85 }),
    surface(d, 'grass', { tile: 5, color: '#5b6238', roughness: 1 }),
    surface(d, 'carpet', { tile: 2, normal: true, color: '#b3141c', roughness: 0.95 }),
  ]);
  uplit(white, '#ff9f50', 0.75, 0, 7);
  const pale = uplit(plain(d, { color: '#756c67', roughness: 0.82 }), '#ffa65a', 0.5, 0, 7);
  const dark = plain(d, { color: '#17191d', roughness: 0.45, metalness: 0.6 }), brass = plain(d, { color: '#c79a4a', roughness: 0.28, metalness: 0.9 }), rope = plain(d, { color: '#5e0f16', roughness: 0.8 });
  const lit = glowing(d, '#ffbf73', 1.5), glass = plain(d, { color: '#11161d', roughness: 0.1, metalness: 0.5 });
  const rustMap = canvasTexture(d, 256, 256, (c, w, h) => {
    const r = new Rng(6);
    c.fillStyle = '#8c4a28'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { c.fillStyle = ['rgba(60,24,12,.12)', 'rgba(190,96,44,.12)', 'rgba(120,56,30,.14)', 'rgba(30,14,10,.1)'][r.int(4)]; const s = 2 + r.next() * 14; c.beginPath(); c.ellipse(r.next() * w, r.next() * h, s, s * (0.3 + r.next()), r.next() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(40,16,8,.12)'; c.fillRect(r.next() * w, 0, 1 + r.next() * 5, h); }
  }, true);
  const rust = d.add(new MeshStandardMaterial({ map: rustMap, roughness: 0.82, metalness: 0.25 }));
  rust.userData.tile = 3;

  const dome = skyDome(d, sky, 1.15, 0);
  root.add(dome.mesh);

  // ---------------------------------------------------------------- floor with long evening shadows
  makeReflective(floorMat, reflection, 0.9, 0.02, '#3f3336');
  const casters: Vector3[] = [[-15.4, -62, 1.2], [-9.4, -68, 1.1], [9.8, -66, 1.1], [15.6, -58, 1.3], [-12.4, -25, 1.9], [12.2, -31, 0.14], [15.4, -31, 0.14], [18.6, -31, 0.14], [24, -44, 6], [2.5, -70, 0.9]].map(([x, z, r]) => new Vector3(x, z, r));
  calmFloor(floorMat, 0.13, q.reflectWorld ? '#ffffff' : '#a39a94');
  patch(floorMat, 'sun', (sh) => {
    sh.uniforms.uCast = { value: casters };
    sh.uniforms.uSunDir = { value: new Vector2(-SUN.x, -SUN.z).normalize() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSunP;').replace('#include <project_vertex>', '#include <project_vertex>\nvSunP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSunP; uniform vec3 uCast[ ${casters.length} ]; uniform vec2 uSunDir;`)
      .replace('#include <opaque_fragment>', `{
          float shade = 0.0;
          for ( int i = 0; i < ${casters.length}; i ++ ) { vec2 e = vSunP.xz - uCast[ i ].xy; float along = dot( e, uSunDir ), side = abs( e.x * uSunDir.y - e.y * uSunDir.x ), w = 0.04 + max( along, 0.0 ) * 0.011; shade = max( shade, step( 0.0, along ) * ( 1.0 - smoothstep( uCast[ i ].z - w, uCast[ i ].z + w, side ) ) * ( 1.0 - smoothstep( 20.0, 90.0, along ) ) ); }
          outgoingLight *= mix( vec3( 1.12, 1.04, 0.94 ), vec3( 0.5, 0.54, 0.68 ), shade );
        }
        #include <opaque_fragment>`);
  });
  const ground = new Mesh(d.add(new PlaneGeometry(110, 56).rotateX(-Math.PI / 2)), floorMat);
  { const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 22, uv.getY(i) * 11.2); }
  ground.position.z = -8; ground.receiveShadow = true;
  root.add(ground);
  const b = new Builder(d);
  b.box(concrete, 70, 0.1, 80, { z: -76, y: -0.1 }).box(concrete, 240, 0.1, 60, { z: 50, y: -0.14 }).box(lawn, 240, 0.08, 220, { z: -90, y: -0.2 });
  for (const s of [-1, 1]) b.box(lawn, 11, 0.16, 46, { x: s * 16.5, z: -59 }).box(white, 11.5, 0.12, 46.5, { x: s * 16.5, z: -59 });

  // ---------------------------------------------------------------- the cube
  const facade = rectShape(-W / 2, 0, W / 2, H);
  facade.holes.push(new Path().setFromPoints([new Vector2(-9.6, 0.02), new Vector2(-9.6, 19.4), new Vector2(9.6, 19.4), new Vector2(9.6, 0.02)]));
  for (const s of [-1, 1]) { const p = new Path(); p.moveTo(s * 11.9, 3.6); p.absarc(s * 11.9, 11.9, 8.3, -Math.PI / 2, Math.PI / 2, s < 0); p.closePath(); facade.holes.push(p); }
  b.add(white, plate(facade, 3.2, { curve: 28 }), { z: Z });
  b.box(white, W, H, 1, { z: Z - 34 }).box(white, W + 3.4, 1.3, 40, { y: H, z: Z - 16 });
  for (const s of [-1, 1]) b.box(white, 2.4, H, 34, { x: s * (W / 2 - 1.2), z: Z - 17 });
  // glazed hall behind the openings
  const hall = canvasTexture(d, 1024, 512, (c, w, h) => {
    const r = new Rng(3), cols = 34, rows = 6;
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#b87434'); g.addColorStop(0.55, '#e09a4c'); g.addColorStop(1, '#ffc87e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const k = r.next(); c.fillStyle = k < 0.3 ? `rgba(30,16,8,${0.25 + r.next() * 0.4})` : `rgba(255,226,170,${r.next() * 0.35})`; c.fillRect((x * w) / cols, (y * h) / rows, w / cols, h / rows); }
    for (let i = 0; i < 90; i++) { c.fillStyle = 'rgba(255,246,220,.85)'; c.beginPath(); c.arc(r.next() * w, (Math.floor(r.next() * rows) + 0.13) * (h / rows), 1.6 + r.next() * 1.6, 0, 7); c.fill(); }
    for (let i = 0; i < 30; i++) { const x = r.next() * w, y = (Math.floor(r.next() * rows) + 1) * (h / rows); c.fillStyle = 'rgba(26,14,8,.75)'; c.fillRect(x, y - 24, 7, 22); c.beginPath(); c.arc(x + 3.5, y - 28, 4.2, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(38,24,16,.95)'; for (let x = 0; x <= cols; x++) c.fillRect((x * w) / cols - 1.5, 0, 3, h);
    c.fillStyle = 'rgba(60,44,34,.96)'; for (let y = 0; y <= rows; y++) c.fillRect(0, (y * h) / rows - 5, w, 9);
  });
  const hallMat = glowing(d, '#fff0dc', 1.0, hall);
  b.add(hallMat, new PlaneGeometry(W - 5, H - 0.6), { y: H / 2, z: Z - 6.2 });
  for (let i = 1; i < 6; i++) b.box(white, W - 5, 0.42, 3.4, { y: (i * (H - 0.6)) / 6 - 0.1, z: Z - 4.4 });
  for (const x of [-7, -2.35, 2.35, 7]) b.cyl(white, 0.38, 0.38, 19.4, 14, { x, z: Z - 2.6 });
  b.box(glowing(d, '#ffc684', 1.05), 5.2, 4.2, 0.2, { z: Z - 5.9 }).box(white, 8.6, 0.5, 7, { y: 4.5, z: Z + 3.2 }).box(glass, 19, 1.1, 0.1, { y: 9.1, z: Z + 1.5 });
  for (const x of [-3.9, 3.9]) b.cyl(white, 0.22, 0.22, 4.5, 10, { x, z: Z + 6 });
  for (let i = 0; i < 6; i++) b.box(concrete, 13 + i * 1.1, 0.15, 0.7, { y: 0.75 - i * 0.15, z: Z + 7 + i * 0.7 });

  // stelae with trees on top
  const crowns: { x: number; z: number; s: number; y: number }[] = [];
  for (const [i, [x, z, h]] of ([[-15.4, -62, 14.5], [-9.4, -68, 11.5], [9.8, -66, 12.5], [15.6, -58, 15.5]] as const).entries()) {
    b.add(pale, stele(h, 1.08, 1.0, i * 1.7), { x, z });
    crowns.push({ x: x + Math.sin(3.6 + i * 1.7), z, s: 0.95, y: h - 2.6 });
  }

  // ---------------------------------------------------------------- long side wings
  const bay = rectShape(-3.6, 0, 3.6, 12.6);
  bay.holes.push(archHole(0, 0.55, 5.4, 10.8));
  const bays = 15;
  instances(d, root, worldUV(plate(bay, 1.5, { curve: 12 }), 9), white, bays * 2, (i, o) => { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2); o.position.set(s * 25.5, 0, 14.4 - k * 7.2); o.rotation.y = Math.PI / 2; });
  const loggia = facadeMaps(d, { cols: 4, rows: 3, wall: '#1a1714', trim: '#39332d', ratio: 0.72, w: 0.94, h: 0.94, seed: 17, bars: false }).emissive;
  const loggiaMat = glowing(d, '#ffffff', 1.15, loggia);
  loggiaMat.userData.tile = 7.2;
  for (const s of [-1, 1]) {
    b.box(loggiaMat, 0.3, 12.4, 108, { x: s * 28.2, z: -36 }).box(white, 9, 0.7, 109, { x: s * 29.4, y: 12.6, z: -36 }).box(white, 8, 12.6, 0.8, { x: s * 29.8, z: 18.2 });
    for (let k = 0; k < bays; k++) b.box(white, 2.6, 0.3, 7.2, { x: s * 26.8, y: 4.3, z: 14.4 - k * 7.2 }).box(white, 2.6, 0.3, 7.2, { x: s * 26.8, y: 8.3, z: 14.4 - k * 7.2 });
    b.box(glass, 6.4, 2.6, 100, { x: s * 30, y: 13.3, z: -36 }).box(white, 7.4, 0.3, 101, { x: s * 30, y: 15.9, z: -36 });
  }

  // ---------------------------------------------------------------- red carpet with rope barrier
  b.box(carpet, 4.4, 0.025, 74, { z: -43.5 });
  const post = merged([new CylinderGeometry(0.022, 0.022, 0.92, 8).translate(0, 0.46, 0), new CylinderGeometry(0.15, 0.17, 0.035, 14).translate(0, 0.018, 0), new SphereGeometry(0.045, 10, 8).translate(0, 0.95, 0)]);
  const posts = 11;
  instances(d, root, post, brass, posts * 2, (i, o) => { o.position.set(i % 2 ? 2.6 : -2.6, 0, -8 - Math.floor(i / 2) * 3); });
  const sag = new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0.88, 0), new Vector3(0, 0.66, -0.75), new Vector3(0, 0.58, -1.5), new Vector3(0, 0.66, -2.25), new Vector3(0, 0.88, -3)]), 12, 0.022, 6);
  instances(d, root, sag, rope, (posts - 1) * 2, (i, o) => { o.position.set(i % 2 ? 2.6 : -2.6, 0, -8 - Math.floor(i / 2) * 3); });

  // ---------------------------------------------------------------- sculpture: three leaning steel arcs
  const arc = (r: number, w: number, a0: number, a1: number) => { const s = new Shape(); s.absarc(0, 0, r, a0, a1, false); s.absarc(0, 0, r - w, a1, a0, true); s.closePath(); return s; };
  const art = new Builder(d);
  art.add(rust, plate(arc(2.9, 0.75, -0.35, 2.75), 0.95, { curve: 24, bevel: 0.03 }).rotateZ(0.2), { y: 2.0, ry: 0.35 }).add(rust, plate(arc(2.5, 0.7, 0.5, 3.7), 0.9, { curve: 24, bevel: 0.03 }).rotateX(-0.24), { x: 0.5, y: 2.6, z: 0.3, ry: 1.5 }).add(rust, plate(arc(2.1, 0.66, -0.2, 2.5), 0.85, { curve: 24, bevel: 0.03 }).rotateX(0.3), { x: -0.6, y: 1.6, z: -0.3, ry: -0.75 });
  art.box(rust, 0.9, 2.3, 0.95, { x: -2.5, ry: 0.35, z: 0.7 }).box(rust, 0.8, 1.5, 0.9, { x: 2.2, z: -0.7, ry: 0.35 }).box(concrete, 7, 0.24, 4.6, {});
  const sculpture = new Group(); sculpture.position.set(-12.4, 0, -25); root.add(sculpture);
  art.build(sculpture);

  // ---------------------------------------------------------------- motorcade
  const halos: Parameters<typeof glowField>[1] = [];
  const body = plain(d, { color: '#0d1016', roughness: 0.09, metalness: 0.15 }), tyre = plain(d, { color: '#0a0a0a', roughness: 0.9 }), rim = plain(d, { color: '#a8adb5', roughness: 0.25, metalness: 0.9 });
  const parts = { body, glass, tyre, rim, front: glowing(d, '#e8f0ff', 3.2), rear: glowing(d, '#ff1b10', 1.6) };
  for (const [x, z, ry] of [[8.6, -13.2, -2.62], [13.6, -18.4, -2.5], [19, -24, -2.42]] as const) {
    limousine(b, parts, { x, z, ry });
    for (const e of [-0.68, 0.68]) halos.push({ at: [x + Math.cos(ry) * 2.68 + Math.sin(ry) * e, 0.68, z - Math.sin(ry) * 2.68 + Math.cos(ry) * e], color: '#dfe9ff', size: 1.1, power: 0.8 });
  }
  // bollard lights along the court
  const stick = plain(d, { color: '#3a3d42', roughness: 0.5, metalness: 0.4 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = s * 8.2, z = -20 - i * 7.4; b.cyl(stick, 0.09, 0.09, 0.85, 10, { x, z }).cyl(lit, 0.095, 0.095, 0.12, 10, { x, y: 0.85, z }).cyl(stick, 0.1, 0.1, 0.05, 10, { x, y: 0.97, z }); halos.push({ at: [x, 0.9, z + 0.12], color: '#ffb765', size: 1.5, power: 0.5 }); }
  root.add(glowField(d, halos));
  b.build(root);

  const banners = flags(d, [
    { kind: 'de', x: 12.2, z: -31, pole: 9.2, w: 3.3 }, { kind: 'eu', x: 15.4, z: -31, pole: 9.2, w: 3.3 }, { kind: 'berlin', x: 18.6, z: -31, pole: 9.2, w: 3.3 },
    { kind: 'eu', x: -20.5, z: -36, pole: 9.2, w: 3.3 }, { kind: 'de', x: -17.2, z: -36, pole: 9.2, w: 3.3 },
  ], dark, 0.8);
  root.add(banners.group);

  // trees: along the wings and on top of the stelae
  const cards = Math.round(70 * q.density) + 24, avenue: { x: number; z: number; s: number }[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) avenue.push({ x: s * (20.6 + rng.range(-0.6, 0.6)), z: -40 - i * 7.6, s: rng.range(1.05, 1.35) });
  trees(d, root, avenue, { leaf: '#6d6a2e', trunk: '#2c241c', cards });
  for (const c of crowns) { const g = new Group(); g.position.set(c.x, c.y, c.z); trees(d, g, [{ x: 0, z: 0, s: c.s }], { leaf: '#7a6d2e', trunk: '#2c241c', cards: Math.round(cards * 0.7) }); root.add(g); }

  // ---------------------------------------------------------------- atmosphere
  const sun = new Vector3().copy(SUN).multiplyScalar(180);
  const flare = [glow(d, '#ff9a48', 40, 0.36, [sun.x * 0.27, sun.y * 0.27, sun.z * 0.27]), glow(d, '#ffe6b8', 34, 2.6, [sun.x, sun.y, sun.z])];
  root.add(...flare);
  const layers = [haze(d, noise, '#d98244', 200, 30, [30, 0, Z + 8], 0.16, 0.004), haze(d, noise, '#c97a44', 110, 10, [8, -0.3, -44], 0.16, 0.007), ...(q.density > 0.5 ? [haze(d, noise, '#b87a50', 60, 4, [0, -0.2, -11], 0.14, 0.012)] : [])];
  for (const l of layers) root.add(l.mesh);
  const leaves = ambient(d, { kind: 'leaf', count: 34 * q.particles, box: [24, 5.5, 10], at: [0, 2.6, -5], velocity: [-0.9, -0.42, 0.12], size: 0.11, color: '#c0641a', opacity: 1, turbulence: 0.8 });
  { const m = leaves.mesh.material as ShaderMaterial; m.fragmentShader = m.fragmentShader.replace('step( abs( vUv.x ), 0.8 )', 'step( length( vUv * vec2( 1.5 + 0.7 * vUv.y, 1.0 ) ), 0.95 )'); }
  const motes = ambient(d, { kind: 'dust', count: 130 * q.particles, box: [18, 5, 9], at: [0, 2.2, -3], velocity: [-0.12, 0.05, 0.03], size: 0.022, color: '#ffd6a0', opacity: 0.75, turbulence: 0.5, seed: 9 });
  root.add(leaves.mesh, motes.mesh);
  instances(d, root, new CircleGeometry(0.055, 6).scale(1, 0.6, 1).rotateX(-Math.PI / 2), plain(d, { color: '#a5591c', roughness: 0.8, side: DoubleSide }), Math.round(90 * q.density), (_, o, tint) => { o.position.set(rng.range(-13, 13), 0.012, rng.range(-12, 3)); o.rotation.set(rng.range(-0.15, 0.15), rng.next() * 6, 0); tint.setScalar(rng.range(0.5, 1.2)); }, true);

  // ---------------------------------------------------------------- light
  const key = new DirectionalLight('#fff1e2', 4.0);
  const rimWarm = new DirectionalLight('#ff9a42', 9.5); rimWarm.position.set(5, 2.9, -6.5);
  const rimCool = new DirectionalLight('#8fb2ff', 5); rimCool.position.set(-7, 4.4, -4.5);
  const hemi = new HemisphereLight('#8496cc', '#7a5238', 0.68);
  root.add(key, key.target, rimWarm, rimCool, hemi);
  if (q.detail) { const l = new PointLight('#ffb765', 260, 44, 1.6); l.position.set(0, 7, Z + 9); root.add(l); }

  const environment = bakeEnvironment(d, renderer, (s) => {
    s.add(skyDome(d, sky, 1.25).mesh);
    const g = new Mesh(d.add(new CircleGeometry(60, 24).rotateX(-Math.PI / 2)), plain(d, { color: '#4a3d34' })); g.position.y = -1; s.add(g);
    s.add(card('#ffb466', 16, 7, 6, 11, 6, -20), card('#ffd6a0', 2.2, 18, 9, -2, 5, -24), card('#a9c0ff', 2.6, 9, 5, -9, 8, 9));
  });

  const arena: ArenaInstance = {
    root, floor: [ground], environment, envIntensity: 0.62, background: null, fog: new FogExp2('#8f5a3c', 0.0048), key, keyOffset: [-3.2, 6.4, 5.4],
    post: { exposure: 1.0, bloom: 0.62, threshold: 1, contrast: 1.12, saturation: 1.08, vignette: 0.48, shadowTint: new Color(0.008, 0.004, 0.014), highTint: new Color(1.04, 1, 0.94) },
    camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 },
    onSound: null,
    update({ t, excitement }) {
      banners.update(t); leaves.update(t); motes.update(t);
      for (const l of layers) l.update(t);
      rimWarm.intensity = 9.5 + excitement * 1.5 * (0.5 + 0.5 * Math.sin(t * 5));
    },
    dispose() { key.dispose(); d.dispose(); root.clear(); },
  };
  return arena;
};
