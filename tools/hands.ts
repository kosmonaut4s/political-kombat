/** Development tool: contact sheets of standing figures and close-ups of their hands, moved by the same chain as in the menu. */
import { ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadMotion } from '@/game/animation/motion';
import { Performer } from '@/game/cinematic/Performer';
import { PROFILES, type QualityId } from '@/game/rendering/quality';

/** Where the camera looks: at a joint or at a point above the feet; angles in degrees around the figure, 0 is in front of it. */
interface View { at: string | [number, number, number]; yaw: number; pitch?: number; dist: number; shift?: [number, number, number]; /** in the frame of the hand: from the back of the hand, the palm, the thumb or the little finger */ from?: 'back' | 'palm' | 'thumb' | 'little' | 'tips'; /** metres towards the fingertips, negative towards the elbow */ along?: number }
interface Job { ids: string[]; /** ways to stand; every one gets a row of its own */ clips: string[]; seconds?: number; /** every row goes on where the one above has stopped instead of starting anew: shows the way from one posture to the next */ flow?: boolean; frame?: number; guard?: boolean; views: View[]; w: number; h: number; fov?: number; quality?: QualityId; heading?: number; /** -1: the way they stand when they look to the left */ facing?: 1 | -1; bg?: string; /** bones that are turned by hand after everything else, as Euler angles in degrees; `flat` straightens all fingers */ turn?: Record<string, [number, number, number]>; flat?: boolean; /** meshes that are not drawn, so a hand can be seen from behind the body */ hide?: string[]; /** to find out where a mark comes from: no shadows, no relief, only the mesh */ without?: ('shadow' | 'relief' | 'picture')[] }

const canvas = document.getElementById('c') as HTMLCanvasElement;
const gl = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap;
const scene = new Scene();
scene.environment = new PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.4;
const key = new DirectionalLight('#fff1e0', 2.6); key.position.set(2.2, 4, 4); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.008;
Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.6, bottom: -1.6, near: 0.5, far: 12 }); key.target.position.set(0, 0.95, 0);
const rim = new DirectionalLight('#8ab4ff', 1.2); rim.position.set(-3, 3, -4);
scene.add(key, key.target, rim, new AmbientLight('#8090b0', 0.3));
const floor = new Mesh(new PlaneGeometry(30, 30), new MeshStandardMaterial({ color: '#4a4d55', roughness: 0.8 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const camera = new PerspectiveCamera(30, 1, 0.02, 40), D = Math.PI / 180;
/** one time for everything: a figure that is shown twice goes on where it was */
let clock = 100;
const cast = new Map<string, Performer>(), p = new Vector3(), at = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), dir = new Vector3();

async function actor(id: string, q: QualityId): Promise<Performer> {
  const k = `${id} ${q}`; let m = cast.get(k);
  if (!m) { m = await Performer.load(id, 0, PROFILES[q]); cast.set(k, m); }
  return m;
}
function aim(f: Performer, v: View, fov: number, heading: number) {
  const joint = (n: string, out: Vector3) => f.view.model.bone(n).getWorldPosition(out);
  if (typeof v.at === 'string') joint(v.at, at); else at.set(...v.at);
  if (v.from && typeof v.at === 'string') {
    // the frame of a hand: along the fingers, from the little finger to the index finger, and out of the back of the hand
    const s = v.at.slice(-1); joint(`hand_${s}`, a); const m = joint(`middle_01_${s}`, b).clone(), along = m.clone().sub(a).normalize(), across = joint(`index_01_${s}`, b).clone().sub(joint(`pinky_01_${s}`, c)).normalize();
    const back = along.clone().cross(across).multiplyScalar(s === 'l' ? -1 : 1).normalize();
    at.copy(m).addScaledVector(along, v.along ?? 0.01);
    dir.copy(v.from === 'back' ? back : v.from === 'palm' ? back.clone().negate() : v.from === 'thumb' ? across : v.from === 'little' ? across.clone().negate() : along);
    dir.applyAxisAngle(along, v.yaw * D); camera.up.copy(v.from === 'tips' ? back : along);
    if (camera.up.y < 0) camera.up.negate();
  } else {
    const y = v.yaw * D + heading, t = (v.pitch ?? 0) * D; dir.set(Math.sin(y) * Math.cos(t), Math.sin(t), Math.cos(y) * Math.cos(t)); camera.up.set(0, 1, 0);
  }
  if (v.shift) at.add(p.set(...v.shift));
  camera.position.copy(at).addScaledVector(dir, v.dist); camera.fov = fov; camera.lookAt(at); camera.updateProjectionMatrix();
}
async function hands(o: Job): Promise<{ url: string; info: string[] }> {
  await loadMotion();
  const sheet = document.createElement('canvas'), rows = o.ids.length * o.clips.length, cols = o.views.length, g = sheet.getContext('2d')!, info: string[] = [];
  sheet.width = cols * o.w; sheet.height = rows * o.h; scene.background = new Color(o.bg ?? '#7d828c');
  gl.setPixelRatio(1); gl.setSize(o.w, o.h); camera.aspect = o.w / o.h;
  let row = 0;
  for (const id of o.ids) for (const clip of o.clips) {
    const f = await actor(id, o.quality ?? 'HIGH'), heading = o.heading ?? 0, [name, sec] = clip.split('@'), rest = name === 'rest' ? f.rests[0] : name;
    f.addTo(scene); if (!o.flow || row === 0) f.place(0, 0, heading); (f as unknown as { idle: { facing: number } }).idle.facing = o.facing ?? 1; f.guard = !!o.guard || name === 'guard'; f.settle(rest); f.gaze = new Vector3(Math.sin(heading) * 4, f.eye, Math.cos(heading) * 4);
    const until = clock + (sec ? +sec : o.seconds ?? 2.5);
    for (; clock < until; clock += 1 / 60) f.update(1 / 60, clock, []);
    if (o.flat) for (const s of 'lr') for (const n of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (const k of [1, 2, 3]) f.view.model.bone(`${n}_0${k}_${s}`).quaternion.identity();
    for (const [n, [x, y, z]] of Object.entries(o.turn ?? {})) f.view.model.bone(n).rotation.set(x * D, y * D, z * D);
    f.view.model.root.traverse((x) => {
      if (/^m_/.test(x.name)) x.visible = !o.hide?.includes(x.name);
      if (x instanceof Mesh && o.without) { const m = x.material as MeshStandardMaterial; x.castShadow = x.receiveShadow = !o.without.includes('shadow'); if (o.without.includes('relief')) m.normalMap = null; if (o.without.includes('picture')) { m.map = null; m.wireframe = true; } m.needsUpdate = true; }
    });
    scene.updateMatrixWorld(true);
    for (const [i, v] of o.views.entries()) {
      aim(f, v, o.fov ?? 24, heading); f.view.model.updateMotion(p.copy(camera.position), 0, 0, 0);
      gl.render(scene, camera);
      g.drawImage(canvas, 0, 0, o.w, o.h, i * o.w, row * o.h, o.w, o.h);
      if (i === 0) { g.fillStyle = '#fff'; g.font = 'bold 15px sans-serif'; g.shadowColor = '#000'; g.shadowBlur = 3; g.fillText(`${id} ${clip === 'rest' ? rest : clip}`, 6, row * o.h + 18); g.shadowBlur = 0; }
    }
    f.view.group.removeFromParent(); info.push(`${id} ${rest}`); row++;
  }
  return { url: sheet.toDataURL('image/jpeg', 0.92), info };
}
declare global { interface Window { hands: typeof hands; handsReady: boolean } }
window.hands = hands; window.handsReady = true;
