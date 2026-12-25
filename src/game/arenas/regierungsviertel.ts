import {
  CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2,
} from 'three';
import { makeReflective } from '@/game/rendering/PlanarReflection';
import { Rng } from '@/utils/random';
import { ambient, bakeEnvironment, Builder, canvasTexture, card, Disposer, fire, flags, glow, glowing, haze, instances, plain, skyDome, surface, trees, uplight, windowMaps } from './kit';
import type { ArenaFactory, ArenaInstance } from './types';

const Z = -108; // front of the parliament building

/** Glass dome: steel ribs and rings drawn in the shader, lit from inside. */
function dome(d: Disposer): Group {
  const g = new Group(), prof: Vector2[] = [];
  for (let i = 0; i <= 22; i++) { const t = i / 22; prof.push(new Vector2(14.5 * Math.sqrt(1 - (t * 0.965) ** 2.1), t * 17)); }
  const mat = d.add(new ShaderMaterial({
    side: DoubleSide, transparent: true,
    uniforms: { uIn: { value: new Color('#ffd9a0') }, uGlass: { value: new Color('#3d4c60') } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform vec3 uIn, uGlass;
      float line( float x, float w ){ float f = abs( fract( x - 0.5 ) - 0.5 ); float a = fwidth( x ) + 1e-4; return 1.0 - smoothstep( w, w + a * 1.2, f ); }
      void main(){ float nv = abs( dot( normalize( vN ), normalize( vV ) ) ); float ribs = line( vUv.x * 24.0, 0.05 ), rings = line( vUv.y * 17.0, 0.06 );
        float ramp = line( vUv.x * 2.0 + vUv.y * 3.2, 0.055 ) * step( vUv.y, 0.86 );
        float inner = pow( max( 0.0, nv ), 1.4 ) * mix( 1.5, 0.35, vUv.y );
        vec3 c = uGlass * ( 0.35 + 0.9 * pow( max( 0.0, 1.0 - nv ), 2.0 ) ) + uIn * inner * 0.75; c += uIn * ramp * 0.55 * nv;
        c = mix( c, vec3( 0.16, 0.18, 0.21 ) + uIn * 0.12, max( ribs, rings * 0.85 ) );
        gl_FragColor = vec4( c, 0.96 ); }`,
  }));
  // by its name a scene of the story finds it and puts the light out
  const glass = new Mesh(d.add(new LatheGeometry(prof, 64)), mat); glass.name = 'cupola'; g.add(glass);
  const steel = plain(d, { color: '#565d66', roughness: 0.45, metalness: 0.7 });
  const ring = new Mesh(d.add(new TorusGeometry(14.6, 0.45, 8, 64)), steel); ring.rotation.x = Math.PI / 2; g.add(ring);
  const top = new Mesh(d.add(new CylinderGeometry(4.0, 4.4, 0.8, 32)), steel); top.position.y = 17; g.add(top);
  return g;
}

export const create: ArenaFactory = async ({ renderer, q, reflection }) => {
  const d = new Disposer(), root = new Group(), rng = new Rng(12);
  const [sky, noise, paving, stone, lawn] = await Promise.all([
    d.env('sky_storm'), d.env('noise', { srgb: false }),
    surface(d, 'paving', { tile: 4, normal: true, rough: true, normalScale: new Vector2(0.9, 0.9), color: '#7f838c' }),
    surface(d, 'stone', { tile: 5.4, normal: q.detail, color: '#c4b59c', roughness: 0.92 }),
    surface(d, 'grass', { tile: 5, color: '#4a5140', roughness: 1 }),
  ]);
  uplight(stone, '#ffa050', 1.9, 1, 8, 0.45);
  const dark = plain(d, { color: '#1a1c20', roughness: 0.55, metalness: 0.6 });
  const glass = plain(d, { color: '#0c1118', roughness: 0.12, metalness: 0.4 });
  const lit = glowing(d, '#ffb765', 1.35), roof = plain(d, { color: '#4b5a57', roughness: 0.7 });
  const granite = plain(d, { color: '#50535a', roughness: 0.62 });

  // ---------------------------------------------------------------- sky
  const dome1 = skyDome(d, sky, 1.15);
  root.add(dome1.mesh);

  // ---------------------------------------------------------------- ground
  makeReflective(paving, reflection, 1.25, 0.035, '#5a3018');
  const ground = new Mesh(d.add(new PlaneGeometry(90, 34).rotateX(-Math.PI / 2)), paving);
  { const uv = ground.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 22.5, uv.getY(i) * 8.5); }
  ground.position.z = 1; ground.receiveShadow = true;
  root.add(ground);
  const b = new Builder(d);
  b.box(lawn, 260, 0.1, 86, { z: -59, y: -0.12 });
  b.box(granite, 13, 0.12, 86, { z: -59, y: -0.1 });
  b.box(granite, 90, 0.16, 0.5, { z: -16.2 });

  // ---------------------------------------------------------------- parliament building
  const W = 100, half = W / 2, bays = 7, bw = 4.6;
  b.box(stone, W, 3.2, 40, { z: Z - 20 }).box(stone, W - 2, 15.2, 38, { y: 3.2, z: Z - 20 }).box(stone, W + 1, 0.9, 40.6, { y: 7.6, z: Z - 20 }).box(stone, W + 1.6, 1.1, 41, { y: 18.4, z: Z - 20 });
  b.box(stone, W - 1, 1.7, 39, { y: 19.5, z: Z - 20 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < bays; i++) {
      const x = side * (17.4 + i * bw), on = rng.next();
      b.box(on < 0.4 ? lit : glass, 1.9, 2.5, 0.3, { x, y: 4.1, z: Z + 0.95 });
      b.box(on > 0.62 ? lit : glass, 2.1, 5.6, 0.3, { x, y: 9.4, z: Z - 0.92 });
      b.add(on > 0.62 ? lit : glass, new CylinderGeometry(1.05, 1.05, 0.3, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), { x, y: 15, z: Z - 0.92 });
      b.box(stone, 2.7, 0.35, 0.8, { x, y: 9, z: Z - 0.6 });
      b.cyl(stone, 0.52, 0.6, 9.6, 10, { x: x + (side * bw) / 2, y: 8.6, z: Z - 0.6 });
      b.box(stone, 0.9, 1.9, 0.9, { x: x + (side * bw) / 2, y: 20.4, z: Z + 0.2 });
    }
    // corner towers
    const tx = side * (half - 5.5);
    b.box(stone, 13, 26, 13, { x: tx, z: Z - 5.4 }).box(stone, 14.2, 1.2, 14.2, { x: tx, y: 18.4, z: Z - 5.4 }).box(stone, 14.2, 1.3, 14.2, { x: tx, y: 26, z: Z - 5.4 });
    for (const k of [-1, 0, 1]) {
      b.box(k === 0 ? lit : glass, 1.9, 5.8, 0.4, { x: tx + k * 3.6, y: 9.4, z: Z + 1.1 }).box(glass, 1.7, 3.2, 0.4, { x: tx + k * 3.6, y: 21, z: Z + 1.1 }).box(glass, 1.8, 2.6, 0.4, { x: tx + k * 3.6, y: 4, z: Z + 1.1 });
      for (const e of [-1, 1]) b.cyl(stone, 0.5, 0.58, 9.6, 10, { x: tx + k * 3.6 + e * 1.8, y: 8.6, z: Z + 1.3 });
    }
    for (const [ox, oz] of [[-5.8, 0], [5.8, 0], [-5.8, -11], [5.8, -11]]) b.box(stone, 1.2, 2.6, 1.2, { x: tx + ox, y: 27.3, z: Z + 0.5 + oz }).add(stone, new SphereGeometry(0.75, 10, 8), { x: tx + ox, y: 30.4, z: Z + 0.5 + oz });
  }
  // portico
  b.box(stone, 31, 4.2, 12, { z: Z + 4 }).box(stone, 30, 14.8, 3, { y: 4.2, z: Z - 0.6 });
  for (let i = 0; i < 6; i++) {
    const x = -12.4 + i * 4.96;
    b.cyl(stone, 0.88, 1.05, 11.8, 20, { x, y: 4.9, z: Z + 7.6 }).box(stone, 2.4, 0.7, 2.4, { x, y: 4.2, z: Z + 7.6 }).cyl(stone, 1.35, 0.9, 1.3, 12, { x, y: 16.5, z: Z + 7.6 });
    if (i < 5) b.box(i === 2 ? lit : glass, 2.2, 7.8, 0.3, { x: x + 2.48, y: 5, z: Z + 1.05 });
  }
  b.box(stone, 31.4, 2.9, 11.4, { y: 17.8, z: Z + 4 }).box(stone, 32.6, 0.7, 12.4, { y: 20.7, z: Z + 4 });
  b.gable(stone, 32.6, 5.4, 11.6, { y: 21.4, z: Z + 4 }).gable(plain(d, { color: '#8d7f69', roughness: 1 }), 25, 3.9, 0.4, { y: 22, z: Z + 9.7 });
  for (let i = 0; i < 12; i++) b.box(stone, 27 + i * 0.75, 0.36, 0.95, { y: 4.2 - (i + 1) * 0.35, z: Z + 10.4 + i * 0.9 });
  const words = canvasTexture(d, 1024, 64, (c, w, h) => { c.fillStyle = '#8f7f68'; c.fillRect(0, 0, w, h); c.fillStyle = '#17120c'; c.font = '600 50px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '14px'; c.fillText('DEM DEUTSCHEN VOLKE', w / 2, h / 2 + 4); });
  const frieze = new Mesh(d.add(new PlaneGeometry(27, 1.7)), d.add(new MeshStandardMaterial({ map: words, roughness: 0.95 }))); frieze.position.set(0, 19.25, Z + 9.75); root.add(frieze);
  // roof and dome
  b.box(roof, 34, 1.6, 30, { y: 20.6, z: Z - 20 }).cyl(roof, 16, 17, 2, 40, { y: 21.2, z: Z - 20 });
  const cupola = dome(d); cupola.position.set(0, 23.2, Z - 20); root.add(cupola);
  root.add(glow(d, '#ffb870', 52, 0.32, [0, 30, Z - 17]));
  for (const x of [-9, 9, -30, 30]) { const l = glow(d, '#ffb060', 13, 0.5, [x, 5, Z + 13]); root.add(l); }

  // ---------------------------------------------------------------- neighbours and skyline
  const office = windowMaps(d, { cols: 14, rows: 8, wall: '#5d6168', glass: '#141a22', lit: '#ffd59a', ratio: 0.3, w: 0.74, h: 0.62 });
  const officeMat = d.add(new MeshStandardMaterial({ map: office.map, emissiveMap: office.emissive, emissive: '#ffffff', emissiveIntensity: 1.3, roughness: 0.6 }));
  officeMat.userData.tile = 28;
  b.box(officeMat, 40, 22, 60, { x: -92, z: -96 }).box(officeMat, 44, 19, 70, { x: 94, z: -92 }).box(granite, 42, 1, 62, { x: -92, y: 22, z: -96 }).box(granite, 46, 1, 72, { x: 94, y: 19, z: -92 });
  const far = plain(d, { color: '#23262e', roughness: 1 });
  for (let i = 0; i < 26; i++) b.box(far, 10 + rng.next() * 18, 14 + rng.next() * 26, 12, { x: -190 + i * 15.5, z: -225 - rng.next() * 30 });
  b.cyl(far, 1.1, 3.6, 120, 10, { x: 96, z: -250 }).add(far, new SphereGeometry(8, 18, 12), { x: 96, y: 124, z: -250 }).cyl(far, 0.3, 1, 60, 6, { x: 96, y: 130, z: -250 });

  // ---------------------------------------------------------------- plaza furniture
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (10.4 + i * 0.4), z = -9 - i * 13;
      b.cyl(dark, 0.07, 0.1, 5.2, 8, { x, z }).cyl(dark, 0.17, 0.24, 0.5, 10, { x, z }).box(dark, 1.5, 0.07, 0.07, { x, y: 4.9, z });
      for (const e of [-1, 1]) { b.add(lit, new SphereGeometry(0.19, 12, 10), { x: x + e * 0.72, y: 4.72, z }); root.add(glow(d, '#ffbb70', 2.7, 0.75, [x + e * 0.72, 4.72, z])); }
    }
    b.box(granite, 3.4, 0.46, 0.7, { x: side * 6.4, z: -7.4 }).box(granite, 3.1, 0.12, 0.62, { x: side * 6.4, y: 0.46, z: -7.4 });
    // fire bowls give the warm rim light a visible source
    const fx = side * 4.7, fz = -4.6;
    b.cyl(dark, 0.5, 0.2, 0.34, 18, { x: fx, y: 0.78, z: fz }).cyl(dark, 0.05, 0.05, 0.8, 6, { x: fx, z: fz }).cyl(dark, 0.34, 0.42, 0.07, 14, { x: fx, z: fz });
    for (let k = 0; k < 3; k++) b.box(dark, 0.05, 0.95, 0.05, { x: fx + Math.cos(k * 2.1) * 0.3, z: fz + Math.sin(k * 2.1) * 0.3, rz: Math.cos(k * 2.1) * 0.22, rx: -Math.sin(k * 2.1) * 0.22 });
  }
  b.build(root, { receive: false });
  const fires = [-4.7, 4.7].map((x) => fire(d, noise, 1.15, 1.7, [x, 0.98, -4.6], 3.2));
  for (const f of fires) root.add(f.mesh);
  const fireGlow = [-4.7, 4.7].map((x) => glow(d, '#ff7a28', 4.4, 0.5, [x, 1.4, -4.5]));
  root.add(...fireGlow);
  const bollards = instances(d, root, new CylinderGeometry(0.1, 0.13, 0.75, 10).translate(0, 0.375, 0), dark, 18, (i, o) => { o.position.set((i - 8.5) * 2.4, 0, -14.6); });
  bollards.castShadow = false;

  const treeSpots: { x: number; z: number; s: number }[] = [];
  const rows = Math.round(7 * q.density) + 2;
  for (const side of [-1, 1]) for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) treeSpots.push({ x: side * (23 + c * 8 + rng.range(-1, 1)), z: -20 - r * 10 + rng.range(-2, 2), s: rng.range(1.7, 2.4) });
  trees(d, root, treeSpots, { leaf: '#4c5136', trunk: '#2a231d', cards: Math.round(70 * q.density) + 24 });

  const banners = flags(d, [
    { kind: 'de', x: -7.6, z: -11, pole: 6.1, w: 3.1 }, { kind: 'eu', x: 7.6, z: -11, pole: 6.1, w: 3.1 },
    { kind: 'eu', x: -13.2, z: -18, pole: 7.4, w: 3.2 }, { kind: 'de', x: 13.2, z: -18, pole: 7.4, w: 3.2 },
    { kind: 'de', x: -44.5, z: Z - 5, y: 27, pole: 12, w: 9 }, { kind: 'eu', x: 44.5, z: Z - 5, y: 27, pole: 12, w: 9 },
  ], dark, 1.25);
  root.add(banners.group);

  // wet leaflets lying on the stones
  const sheet = plain(d, { color: '#b8b4a8', roughness: 0.6, side: DoubleSide });
  instances(d, root, new PlaneGeometry(0.21, 0.297).rotateX(-Math.PI / 2), sheet, Math.round(34 * q.density), (_, o) => { o.position.set(rng.range(-12, 12), 0.008 + rng.next() * 0.006, rng.range(-9, 2.6)); o.rotation.y = rng.next() * 6; }).receiveShadow = true;

  // ---------------------------------------------------------------- atmosphere
  const layers = [
    haze(d, noise, '#7d4a33', 210, 30, [0, -1, -92], 0.8, 0.006), haze(d, noise, '#6a4436', 130, 13, [0, -0.5, -50], 0.6, 0.009),
    ...(q.density > 0.5 ? [haze(d, noise, '#5a4540', 64, 5, [0, -0.2, -17], 0.5, 0.014)] : []),
  ];
  for (const l of layers) root.add(l.mesh);
  const embers = ambient(d, { kind: 'ember', count: 150 * q.particles, box: [20, 7, 12], at: [0, 3.2, -3], velocity: [0.55, 0.85, 0.12], size: 0.035, color: '#ff8a35', opacity: 2.6, turbulence: 0.5 });
  const rain = ambient(d, { kind: 'rain', count: 700 * q.particles, box: [22, 9, 14], at: [0, 4, -3], velocity: [-1.6, -11, 0.4], size: 0.55, color: '#8fa6c4', opacity: 0.17, turbulence: 0 });
  const papers = ambient(d, { kind: 'paper', count: 16 * q.particles, box: [26, 5, 10], at: [0, 2.4, -7], velocity: [2.1, -0.12, 0.2], size: 0.24, color: '#8d8a84', opacity: 0.9, turbulence: 0.9 });
  root.add(embers.mesh, rain.mesh, papers.mesh);

  // ---------------------------------------------------------------- light
  const key = new DirectionalLight('#e8edff', 4.6);
  const rimWarm = new DirectionalLight('#ff7f35', 7); rimWarm.position.set(6, 3.4, -5);
  const rimCool = new DirectionalLight('#6f9dff', 4.6); rimCool.position.set(-7, 4.2, -4.5);
  const hemi = new HemisphereLight('#8f9dba', '#59402f', 0.9);
  root.add(key, key.target, rimWarm, rimCool, hemi);
  const lamps = q.detail ? [-4.7, 4.7].map((x) => { const l = new PointLight('#ff7a2a', 9, 9, 1.8); l.position.set(x, 1.7, -4.2); root.add(l); return l; }) : [];

  const environment = bakeEnvironment(d, renderer, (s) => {
    s.add(skyDome(d, sky, 1.3).mesh);
    const g = new Mesh(d.add(new CircleGeometry(60, 24)).rotateX(-Math.PI / 2), plain(d, { color: '#24262b' })); g.position.y = -1; s.add(g);
    s.add(card('#ff8540', 5, 22, 5, 6, 3, -20), card('#a8c4ff', 3.2, 9, 5, -9, 8, 9));
  });

  let nextBolt = 5, bolt = 0;
  const arena: ArenaInstance = {
    root, floor: [ground], environment, envIntensity: 0.62, background: null, fog: new FogExp2('#5a3a30', 0.0072), key, keyOffset: [-3.2, 6.4, 5.4],
    post: { exposure: 1.02, bloom: 0.62, threshold: 0.95, contrast: 1.03, saturation: 1.06, vignette: 0.5, shadowTint: new Color(0.004, 0.006, 0.02), highTint: new Color(1.03, 1, 0.96) },
    camera: { height: 1.05, look: 0, minDist: 4.5, fov: 33 },
    onSound: null,
    update({ t, dt, excitement }) {
      dome1.uniforms.uTurn.value = t * 0.0006;
      banners.update(t); embers.update(t); rain.update(t); papers.update(t);
      for (const l of layers) l.update(t);
      for (const f of fires) f.update(t);
      const fl = 0.82 + 0.18 * Math.sin(t * 11) * Math.sin(t * 7.3 + 1) + 0.1 * Math.sin(t * 23);
      for (const l of lamps) l.intensity = 9 * fl;
      rimWarm.intensity = 6.2 + fl;
      // lightning
      if (t > nextBolt) { bolt = 1; nextBolt = t + 7 + rng.next() * 11 - excitement * 4; arena.onSound?.('thunder', 0.5 + rng.next() * 0.4, rng.range(-0.6, 0.6)); }
      bolt = Math.max(0, bolt - dt * 1.9);
      const k = bolt > 0 ? bolt * (0.55 + 0.45 * Math.sin(bolt * 34)) : 0;
      dome1.uniforms.uFlash.value.setRGB(0.55 * k, 0.65 * k, 0.95 * k);
      rimCool.intensity = 4.6 + k * 7;
      hemi.intensity = 0.9 + k * 1.2;
    },
    dispose() { d.dispose(); root.clear(); },
  };
  return arena;
};
