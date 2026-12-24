/**
 * Development tool: contact sheets and turntable of the special-attack props, drawn through the real
 * post pipeline with the light of the default arena. Open /tools/props.html in the dev server.
 */
import { AmbientLight, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, NoToneMapping, PerspectiveCamera, PMREMGenerator, Scene, SphereGeometry, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { PropId } from '@/game/combat/types';
import { createProp, HELD, type PropInstance } from '@/game/effects/props';
import { defaultPost, PostPipeline } from '@/game/rendering/PostPipeline';
import { PROFILES } from '@/game/rendering/quality';

const IDS: [PropId, string][] = [
  ['raute', '#3f82ff'], ['soundwave', '#3a8dff'], ['spiral', '#7ddc1f'], ['hammer', '#3a8dff'], ['pretzel', '#38a9ff'], ['mug', '#38a9ff'], ['stars', '#2fa3ff'], ['chart', '#2fa3ff'],
  ['passport', '#22c58b'], ['files', '#ff3d6e'], ['salt', '#5de0e6'], ['crate', '#c2a35a'], ['brake', '#ffd400'], ['zero', '#ffd400'], ['rock', '#7f8ea8'], ['trafficlight', '#ef3340'],
  ['turbine', '#7ddc1f'], ['heatpump', '#7ddc1f'], ['coin', '#ffcf4a'], ['mic', '#ff7a1a'], ['wave', '#5de0e6'], ['shield', '#38a9ff'], ['speech', '#ff7a1a'], ['syringe', '#7ff5d0'],
  ['barrier', '#ffb52e'], ['club', '#ffb52e'], ['goldbar', '#ffb52e'], ['puck', '#9fdcff'], ['stick', '#c2304a'], ['longtable', '#c2304a'], ['piano', '#ffd400'], ['spotlight', '#ffd400'],
];

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, preserveDrawingBuffer: true });
renderer.toneMapping = NoToneMapping;
const pipe = new PostPipeline(renderer);
const post = { ...defaultPost(), exposure: 1.02, bloom: 0.62, threshold: 0.95, contrast: 1.12, saturation: 1.05, vignette: 0, grain: 0 };
const scene = new Scene();
scene.background = new Color('#4a5060');
scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;
const key = new DirectionalLight('#dce6ff', 2.7); key.position.set(-3.2, 6.4, 5.4);
const warm = new DirectionalLight('#ff8a3c', 3.4); warm.position.set(5, 3.2, -7);
const cool = new DirectionalLight('#6f9dff', 1.8); cool.position.set(-6, 4.5, -6);
scene.add(key, warm, cool, new HemisphereLight('#7f8ea8', '#3c2d26', 0.55), new AmbientLight('#ffffff', 0.05));
const holder = new Group(); scene.add(holder);
const camera = new PerspectiveCamera(10, 1, 20, 60);
/** stands in for the hand when the mounts from HELD are checked */
const fist = new Mesh(new SphereGeometry(0.048, 16, 12), new MeshStandardMaterial({ color: '#d89a72', roughness: 0.6 }));

export interface Sheet { w: number; cols: number; ids?: PropId[]; rot?: [number, number, number]; t?: number; zoom?: number; color?: string; back?: string; look?: [number, number]; held?: boolean }
let live: PropInstance[] = [];
function sheet(o: Sheet): string {
  const list = o.ids ? o.ids.map((id) => IDS.find((e) => e[0] === id)!) : IDS;
  const rows = Math.ceil(list.length / o.cols), h = Math.round((o.w * rows) / o.cols);
  renderer.setPixelRatio(1); renderer.setSize(o.w, h); pipe.resize(o.w, h, PROFILES.HIGH);
  (scene.background as Color).set(o.back ?? '#4a5060');
  holder.clear(); live = [];
  const cell = 1.3 / (o.zoom ?? 1), info: string[] = [];
  for (const [i, [id, color]] of list.entries()) {
    const p = createProp(id, o.color ?? color), g = new Group(), mount = HELD[id];
    if (o.held && mount) { p.object.scale.setScalar(mount.scale); p.object.rotation.set(...mount.rotation); p.object.position.set(...mount.position); g.add(fist.clone()); }
    g.add(p.object); g.rotation.set(...(o.rot ?? [0.3, -0.6, 0]));
    g.position.set(((i % o.cols) - (o.cols - 1) / 2) * cell, ((rows - 1) / 2 - Math.floor(i / o.cols)) * cell, 0);
    holder.add(g); live.push(p); p.update?.(o.t ?? 0.4);
    let tris = 0, calls = 0;
    p.object.traverse((m) => { const gm = (m as Mesh).geometry; if (gm) { tris += (gm.index ? gm.index.count : gm.getAttribute('position').count) / 3; calls++; } });
    info.push(`${id}:${tris}/${calls}`);
  }
  const d = 40, [lx, ly] = o.look ?? [0, 0];
  camera.fov = (Math.atan((cell * rows) / 2 / d) * 360) / Math.PI; camera.aspect = o.w / h; camera.position.set(lx, ly, d); camera.lookAt(lx, ly, 0); camera.updateProjectionMatrix();
  pipe.render(scene, camera, post, 0, camera.aspect);
  return info.join(' ');
}
declare global { interface Window { sheet: typeof sheet; propsReady: boolean } }
window.sheet = sheet;
window.propsReady = true;
if (!navigator.webdriver) {
  sheet({ w: innerWidth, cols: 8 });
  renderer.setAnimationLoop((ms) => { const t = ms / 1000; for (const p of live) p.update?.(t); for (const g of holder.children) g.rotation.y = t * 0.6; pipe.render(scene, camera, post, t, camera.aspect); });
}
