import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Euler, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import type { Extra } from '../WorldSession';
import { uStill } from './city/shared';
import { Columns } from './Columns';

// Only for development: it stands where somebody works on the game right now, see components/site/Site.tsx.

/** Where one stands to watch, and where one looks from there. */
interface Look { x: number; z: number; heading: number }
export interface Work { title: string; step: string; /** steps that are done, of how many */ done: number; of: number }
/** Metres of a floor and of a field of the scaffold, its depth, and how far a wall is looked for. */
const LEVEL = 2.1, BAY = 2.4, DEEP = 1.25, FAR = 45, FLOORS = 6;
/** The middle of the site at the foot of the wall that is worked on, with +z towards whoever watches; `levels` 0 without a wall. `front`: metres from there to the fence, 0 where there is no room for one. */
export interface Plan { x: number; y: number; z: number; turn: number; bays: number; levels: number; front: number }

/** Looks for the wall somebody is looking at. Null as long as the ground is not loaded. */
export function survey(g: Ground, at: Look): Plan | null {
  const y = g.height(at.x, at.z), s = Math.sin(at.heading), c = Math.cos(at.heading); if (y === null) return null;
  const to = (side: number, up = 1.2, most = FAR) => g.sweep(at.x + c * side, y + up, at.z - s * side, s, 0, c, most, 0.2), d = to(0);
  if (d > FAR - 1) { const x = at.x + s * 8, z = at.z + c * 8; return { x, y: g.height(x, z) ?? y, z, turn: at.heading + Math.PI, bays: 3, levels: 0, front: 2.6 }; }
  const a = to(-1.5), b = to(1.5), skew = Math.abs(b - a) < 2.5 ? Math.atan2(b - a, 3) : 0, far = (side: number) => Math.abs(to(side) - d - Math.tan(skew) * side) < 0.8;
  let levels = 1; while (levels < FLOORS && to(0, 1.2 + levels * LEVEL, d + 2) < d + 1.5) levels++;
  const x = at.x + s * d, z = at.z + c * d;
  return { x, y: g.height(x - s * 0.6, z - c * 0.6) ?? y, z, turn: at.heading + Math.PI - skew, bays: far(-6) && far(6) ? 5 : 3, levels, front: d > DEEP + 2.6 ? Math.min(6, d - 1.4) : 0 };
}

type V3 = readonly [number, number, number];
const STEEL: V3 = [0.42, 0.45, 0.5], WOOD: V3 = [0.42, 0.26, 0.12], WHITE: V3 = [0.8, 0.8, 0.78], RED: V3 = [0.72, 0.05, 0.04], YELLOW: V3 = [0.85, 0.5, 0.03], DARK: V3 = [0.05, 0.055, 0.07];
const AMBER: V3 = [2.6, 1.1, 0.12], CYAN: V3 = [0.25, 1.9, 2.4], LAMP: V3 = [2.4, 2.2, 1.8];

/** Boxes and bars that become one mesh. */
class Bits {
  private readonly all: BufferGeometry[] = [];
  put(g: BufferGeometry, c: V3) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new Float32BufferAttribute(a, 3)); g.deleteAttribute('uv'); this.all.push(g); }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: V3, turn: V3 = [0, 0, 0]) { this.put(new BoxGeometry(w, h, d).applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...turn))).translate(x, y, z), c); }
  bar(a: V3, b: V3, t: number, c: V3) {
    const from = new Vector3(...a), way = new Vector3(...b).sub(from), l = way.length();
    this.put(new BoxGeometry(t, l, t).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.divideScalar(l))).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c);
  }
  done(): BufferGeometry { const g = mergeGeometries(this.all); for (const e of this.all) e.dispose(); return g; }
}

const SPARKS = 70, DRONES = 3, TOWER = 27;
/** The rays round every lamp. */
function halo(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new CanvasTexture(c);
}
/** Writes in as many lines as it needs, at most `most`. */
function write(g: CanvasRenderingContext2D, text: string, x: number, y: number, wide: number, line: number, most: number) {
  const rows = ['']; for (const word of text.split(' ')) { const last = rows.length - 1, next = rows[last] ? `${rows[last]} ${word}` : word; if (g.measureText(next).width <= wide || !rows[last]) rows[last] = next; else rows.push(word); }
  rows.slice(0, most).forEach((r, i) => g.fillText(i === most - 1 && rows.length > most ? `${r} …` : r, x, y + i * line));
}

/** A building site in the middle of the city: fence, warning lights, a board that says what is being done, a crane, small drones that weld, and a scaffold where there is a wall. */
export class SiteWorks implements Extra {
  readonly group = new Group(); /** a film or a fight has the city for itself */ hidden = false;
  private plan: Plan | null = null; private work: Work | null = null; private wait = 0; private t = 0;
  private readonly walls: Solid[] = [];
  private readonly solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }); private readonly bright = new MeshBasicMaterial({ vertexColors: true });
  private readonly net = new MeshBasicMaterial({ color: '#1f6f8f', transparent: true, opacity: 0.22, side: 2, depthWrite: false }); private readonly blink = [0, 1].map(() => new MeshBasicMaterial({ vertexColors: true }));
  private readonly dot = halo(); private readonly rays = [0, 1, 2].map(() => this.shine(2.4)); private readonly arc = this.shine(3.4); private readonly spark = this.shine(0.16);
  private readonly paper = document.createElement('canvas'); private readonly print = new CanvasTexture(this.paper); private readonly board = new MeshBasicMaterial({ map: this.print });
  private readonly columns: Columns; private readonly drones: Group[] = []; private readonly posts: Vector3[] = []; private jib: Group | null = null; private hook: Group | null = null;
  private readonly weld = new Vector3(); private sparks: Points | null = null; private flash: Points | null = null;

  constructor(private readonly ground: Ground, private readonly at: Look) {
    this.group.userData.layer = true; this.paper.width = 1024; this.paper.height = 576; this.print.colorSpace = SRGBColorSpace; this.print.anisotropy = 4;
    this.columns = new Columns(['#ff9a2e', '#ffd23f'], new ConeGeometry(0.34, 0.8, 12), ground);
  }
  private shine(size: number) { return new PointsMaterial({ map: this.dot, size, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true, fog: false }); }

  /** What stands on the board. */
  tell(w: Work) {
    if (JSON.stringify(w) === JSON.stringify(this.work)) return;
    this.work = w; const g = this.paper.getContext('2d')!, { width: a, height: b } = this.paper;
    g.fillStyle = '#ffc21a'; g.fillRect(0, 0, a, b); g.fillStyle = '#15161c'; for (let i = -1; i < 24; i++) for (const y of [0, b - 44]) { g.beginPath(); g.moveTo(i * 56, y + 44); g.lineTo(i * 56 + 28, y + 44); g.lineTo(i * 56 + 72, y); g.lineTo(i * 56 + 44, y); g.fill(); }
    g.fillRect(24, 44, a - 48, b - 88); g.textBaseline = 'top';
    g.fillStyle = '#ffc21a'; g.font = '700 46px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('BAUSTELLE · HIER WIRD GERADE GEBAUT', 56, 66);
    g.fillStyle = '#ffffff'; g.font = '700 74px "Barlow Condensed", "Arial Narrow", sans-serif'; write(g, w.title, 56, 130, a - 112, 78, 2);
    g.fillStyle = '#7fe9ff'; g.font = '500 44px "Barlow Condensed", "Arial Narrow", sans-serif'; write(g, w.step, 56, 306, a - 112, 50, 2);
    if (w.of) { g.fillStyle = '#3a3c48'; g.fillRect(56, 434, a - 112, 50); g.fillStyle = '#c96a10'; g.fillRect(56, 434, ((a - 112) * Math.min(w.done, w.of)) / w.of, 50); g.fillStyle = '#ffffff'; g.font = '700 40px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(`${Math.min(w.done, w.of)} von ${w.of} Schritten fertig`, 72, 440); }
    this.print.needsUpdate = true;
  }
  /** What somebody would run into. */
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(x - this.at.x, z - this.at.z) < 90 ? this.walls : []; }

  private build(p: Plan) {
    const { group, ground } = this, body = new Bits(), glow = new Bits(), lamps = [new Bits(), new Bits()], shine: number[][] = [[], [], []], tint: number[][] = [[], [], []], s = Math.sin(p.turn), c = Math.cos(p.turn);
    group.position.set(p.x, p.y, p.z); group.rotation.y = p.turn;
    const out = (x: number, z: number): [number, number] => [p.x + c * x + s * z, p.z - s * x + c * z], floor = (x: number, z: number) => { const h = ground.height(...out(x, z)); return h === null || Math.abs(h - p.y) > 2.5 ? 0 : h - p.y; };
    const light = (k: number, x: number, y: number, z: number, [r, g, b]: V3) => { shine[k].push(x, y, z); tint[k].push(r * 0.3, g * 0.3, b * 0.3); };
    const stop = (x: number, z: number, w: number, d: number, top: number) => { const y = p.y + floor(x, z); this.walls.push({ ring: [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([a, b]) => out(x + a / 2, z + b / 2)), base: y - 0.5, top: y + top }); };
    const half = (p.bays * BAY) / 2, edge = half + 1.6;

    // the fence: red and white boards on feet, every second one with a lamp that takes turns with the next
    const rail = (x: number, z: number, along: boolean, i: number) => {
      const y = floor(x, z), at = (l: number, u: number): V3 => (along ? [x + l, y + u, z] : [x, y + u, z + l]);
      for (let k = 0; k < 5; k++) { const [a, , b] = at((k - 2) * 0.37, 0), size: V3 = along ? [0.37, 0.24, 0.045] : [0.045, 0.24, 0.37]; for (const u of [0.92, 0.5]) body.box(...size, a, y + u, b, (k + i) % 2 ? RED : WHITE); }
      for (const l of [-0.8, 0.8]) { const [a, , b] = at(l, 0); body.box(0.05, 1.06, 0.05, a, y + 0.53, b, STEEL); body.box(along ? 0.12 : 0.6, 0.07, along ? 0.6 : 0.12, a, y + 0.035, b, DARK); }
      if (i % 2 === 0) { const [a, , b] = at(0, 0), k = (i / 2) % 2; body.box(0.1, 0.1, 0.1, a, y + 1.08, b, DARK); lamps[k].put(new CylinderGeometry(0.09, 0.09, 0.16, 10).translate(a, y + 1.2, b), AMBER); light(k, a, y + 1.2, b, AMBER); }
      stop(x, z, along ? 1.9 : 0.16, along ? 0.16 : 1.9, 1.15);
    };
    if (p.front) {
      const n = Math.floor(edge); let i = 0; for (let k = -n; k <= n; k += 2) rail(k, p.front, true, i++);
      // the sides stay open next to the wall, so that nobody is locked in
      for (const side of [-1, 1]) for (let z = p.front - 1.1; z > 2.6; z -= 2) rail(side * (n + 1.05), z, false, i++);
      for (const side of [-1, 1]) for (const k of [0, 1]) { const x = side * (n + 1.9 + k * 0.7), z = p.front + 0.5 - k * 0.3, y = floor(x, z); body.put(new CylinderGeometry(0.03, 0.17, 0.62, 12).translate(x, y + 0.33, z), AMBER.map((v) => v * 0.33) as unknown as V3); body.put(new CylinderGeometry(0.1, 0.125, 0.12, 12).translate(x, y + 0.34, z), WHITE); body.box(0.4, 0.04, 0.4, x, y + 0.02, z, DARK); }
    }

    // the board, larger where one looks at it from further away
    const seen = Math.hypot(this.at.x - p.x, this.at.z - p.z), k = Math.max(1, Math.min(2.2, seen / 9)), bx = -edge + 1.6 * k, bz = (p.front || DEEP + 0.4) + 0.35, by = floor(bx, bz), print = new Mesh(new PlaneGeometry(3.2 * k, 1.8 * k), this.board);
    print.position.set(bx, by + 1.35 * k + 0.9, bz + 0.07); group.add(print); body.box(3.34 * k, 1.94 * k, 0.08, bx, by + 1.35 * k + 0.9, bz, DARK);
    for (const side of [-1, 1]) { body.box(0.09, 2.2 * k + 0.9, 0.09, bx + side * 1.3 * k, by + 1.1 * k + 0.45, bz - 0.08, STEEL); glow.box(0.18, 0.08, 0.12, bx + side * 1.1 * k, by + 2.36 * k + 0.95, bz + 0.3, LAMP); light(2, bx + side * 1.1 * k, by + 2.36 * k + 0.95, bz + 0.32, LAMP); }

    // the scaffold: two rows of poles, boards on every floor, rails, crosses, ladders and a net in front of some of it
    for (let l = 0; l < p.levels; l++) {
      const y = l * LEVEL, up = y + LEVEL;
      for (let b = 0; b <= p.bays; b++) { const x = -half + b * BAY; for (const z of [0.3, 0.3 + DEEP]) body.bar([x, y - (l ? 0 : 0.3), z], [x, up + (l === p.levels - 1 && z > 1 ? 1.1 : 0), z], 0.06, STEEL); body.bar([x, up, 0.3], [x, up, 0.3 + DEEP], 0.05, STEEL); }
      for (const z of [0.3, 0.3 + DEEP]) body.bar([-half, up, z], [half, up, z], 0.05, STEEL);
      body.box(p.bays * BAY, 0.05, DEEP - 0.1, 0, up + 0.04, 0.3 + DEEP / 2, WOOD); for (const u of [0.5, 1]) body.bar([-half, up + u, 0.3 + DEEP], [half, up + u, 0.3 + DEEP], 0.04, YELLOW);
      for (let b = l % 2; b < p.bays; b += 2) { const x = -half + b * BAY; body.bar([x, y, 0.34 + DEEP], [x + BAY, up, 0.34 + DEEP], 0.04, STEEL); }
      const x = half - BAY * 0.7 - (l % 2) * BAY; for (const e of [-0.2, 0.2]) body.bar([x + e, y, 1.2], [x + e, up + 0.3, 0.6], 0.04, YELLOW); for (let r = 1; r < 7; r++) { const q = r / 7; body.bar([x - 0.2, y + q * LEVEL, 1.2 - 0.52 * q], [x + 0.2, y + q * LEVEL, 1.2 - 0.52 * q], 0.03, YELLOW); }
      glow.box(p.bays * BAY, 0.035, 0.035, 0, up - 0.02, 0.36 + DEEP, l % 2 ? CYAN : AMBER);
      if (l) for (const e of [-1, 1]) { const u = e * (half - BAY / 2); glow.box(0.22, 0.12, 0.06, u, up - 0.2, 0.34, LAMP); light(2, u, up - 0.2, 0.42, LAMP); }
      for (let b = (l * 2) % 3; b < p.bays; b += 3) { const m = new Mesh(new PlaneGeometry(BAY, LEVEL), this.net); m.position.set(-half + (b + 0.5) * BAY, y + LEVEL / 2, 0.38 + DEEP); m.renderOrder = 1; group.add(m); }
      for (let b = 0; b < p.bays; b++) this.posts.push(new Vector3(-half + (b + 0.5) * BAY, up - 0.7, 0.1));
    }
    // without a wall they work on a heap of beams in the middle
    if (!p.levels) for (let b = 0; b < 5; b++) { const x = (b - 2) * 0.9, y = floor(x, 0); body.box(0.22, 0.22, 3, x * 0.4, y + 0.14 + (b % 2) * 0.24, 0, b % 2 ? STEEL : WOOD, [0, b * 0.21, 0]); this.posts.push(new Vector3(x, y + 0.6, 0)); }

    this.crane(p, body, lamps[0], light, out, floor, stop, edge);
    for (const [g, m, shade] of [[body, this.solid, true], [glow, this.bright, false], [lamps[0], this.blink[0], false], [lamps[1], this.blink[1], false]] as const) { if (g === lamps[1] && !p.front) continue; const mesh = new Mesh(g.done(), m); mesh.castShadow = mesh.receiveShadow = shade; group.add(mesh); }
    shine.forEach((at, i) => { if (at.length) group.add(new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('color', new Float32BufferAttribute(tint[i], 3)), this.rays[i])); });
    this.fly(); const [x, z] = out(edge - 0.6, (p.front || 2) - 0.9); this.columns.add({ x, z }); this.columns.group.children[0].children[0].scale.set(0.4, 2, 0.4); group.parent?.add(this.columns.group);
  }

  /** A crane next to it, where there is room for its foot. */
  private crane(p: Plan, body: Bits, lamps: Bits, light: (k: number, x: number, y: number, z: number, c: V3) => void, out: (x: number, z: number) => [number, number], floor: (x: number, z: number) => number, stop: (x: number, z: number, w: number, d: number, top: number) => void, edge: number) {
    const spots = [3, 6, 10].flatMap((more) => [2.4, 5.5, 9].flatMap((z) => [[edge + more, z], [-edge - more, z]] as [number, number][])), spot = spots.find(([a, b]) => {
      const [wx, wz] = out(a, b), h = this.ground.height(wx, wz); if (h === null || Math.abs(h - p.y) > 1 || Math.hypot(wx - this.at.x, wz - this.at.z) < 4) return false;
      let free = true; this.ground.near(wx, wz, 1.6, () => { free = false; }); return free;
    }); if (!spot) return;
    const [x, z] = spot, y = floor(x, z), r = 0.62; body.box(2.6, 0.5, 2.6, x, y + 0.25, z, [0.3, 0.3, 0.31]); stop(x, z, 2.6, 2.6, 6);
    for (const [a, b] of [[-r, -r], [r, -r], [r, r], [-r, r]]) body.bar([x + a, y, z + b], [x + a, y + TOWER, z + b], 0.13, YELLOW);
    for (let h = 0.5, i = 0; h < TOWER - 1; h += 1.5, i++) for (const [a, b, e, f] of [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]]) body.bar([x + (i % 2 ? a : e), y + h, z + (i % 2 ? b : f)], [x + (i % 2 ? e : a), y + h + 1.5, z + (i % 2 ? f : b)], 0.06, YELLOW);
    for (let h = 4; h < TOWER; h += 5) light(2, x, y + h, z + r, CYAN);
    lamps.box(0.24, 0.3, 0.24, x, y + TOWER + 5.4, z, [3, 0.16, 0.1]); light(0, x, y + TOWER + 5.4, z, [4, 0.3, 0.2]);
    // what turns up there: the long arm with a car and a hook on it, and the short one with its weights
    const jib = this.jib = new Group(), top = new Bits(), lit = new Bits(), long = 19; jib.position.set(x, y + TOWER, z);
    top.box(1.6, 1.7, 1.6, 0.9, 0.4, 0.6, WHITE); lit.box(1.3, 0.7, 0.05, 0.9, 0.6, 1.42, [0.9, 1.3, 1.4]); top.bar([0, 0, 0], [0, 5.2, 0], 0.3, YELLOW); top.box(2, 0.3, 2, 0, 0, 0, STEEL);
    for (const [a, b] of [[-0.45, 1], [0.45, 1], [0, 1.9]]) top.bar([a, b, -7], [a, b, long], 0.1, YELLOW);
    for (let l = -7, i = 0; l < long - 1; l += 1.4, i++) { const e = i % 2 ? 0.45 : -0.45; top.bar([e, 1, l], [0, 1.9, l + 0.7], 0.05, YELLOW); top.bar([0, 1.9, l + 0.7], [-e, 1, l + 1.4], 0.05, YELLOW); }
    top.bar([0, 5.2, 0], [0, 1.9, long * 0.7], 0.05, STEEL); top.bar([0, 5.2, 0], [0, 1.9, -6.4], 0.05, STEEL); top.box(1.5, 1.7, 1.5, 0, 0.4, -6.2, [0.3, 0.3, 0.31]); lit.box(0.05, 0.05, long, 0, 0.92, long / 2, AMBER); lit.box(0.2, 0.2, 0.2, 0, 2.05, long, [3, 0.16, 0.1]);
    const hook = this.hook = new Group(), rope = new Bits(), load = new Bits(); rope.box(0.05, 1, 0.05, 0, -0.5, 0, DARK); for (const e of [-0.3, 0, 0.3]) load.box(0.2, 0.2, 3.4, e, -0.9, 0, STEEL); for (const e of [-1.2, 1.2]) load.bar([0, 0, 0], [0, -0.8, e], 0.04, DARK);
    const line = new Mesh(rope.done(), this.solid), beams = new Mesh(load.done(), this.solid); line.name = 'rope'; beams.name = 'load'; hook.add(line, beams); jib.add(new Mesh(top.done(), this.solid), new Mesh(lit.done(), this.bright), hook); this.group.add(jib);
  }

  /** The drones and what flies off when they weld. */
  private fly() {
    const body = new Bits(), lit = new Bits(); body.box(0.46, 0.16, 0.34, 0, 0, 0, WHITE); body.box(0.3, 0.1, 0.24, 0, 0.12, 0, DARK); lit.box(0.3, 0.04, 0.02, 0, 0.02, 0.18, CYAN); lit.box(0.06, 0.06, 0.06, 0, 0.2, 0, AMBER);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { body.bar([0, 0.04, 0], [a * 0.36, 0.08, b * 0.32], 0.035, DARK); lit.put(new CylinderGeometry(0.17, 0.17, 0.01, 14).translate(a * 0.36, 0.12, b * 0.32), [0.12, 0.3, 0.36]); }
    body.bar([0, 0, 0.1], [0, -0.12, 0.42], 0.04, STEEL);
    const one = body.done(), two = lit.done(); for (let i = 0; i < DRONES; i++) { const g = new Group(); g.add(new Mesh(one, this.solid), new Mesh(two, this.bright)); this.drones.push(g); this.group.add(g); }
    const dots = (n: number, m: PointsMaterial) => { const p = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3)).setAttribute('color', new Float32BufferAttribute(new Float32Array(n * 3), 3)), m); p.frustumCulled = false; this.group.add(p); return p; };
    this.sparks = dots(SPARKS, this.spark); this.flash = dots(1, this.arc);
  }

  update(dt: number, x: number, z: number) {
    const { at, group } = this, still = !!uStill.value; group.visible = !this.hidden && Math.hypot(x - at.x, z - at.z) < 620;
    if (!this.plan) { this.wait -= dt; if (this.wait > 0 || !group.visible) return; this.wait = 0.5; this.plan = survey(this.ground, at); if (!this.plan) return; this.build(this.plan); }
    this.columns.group.visible = group.visible; if (!group.visible) return;
    this.columns.update(dt, x, z, () => 0);
    const t = this.t += dt * (still ? 0.25 : 1), on = (k: number) => 0.12 + 0.88 * Math.max(0, Math.sin((t * 1.1 + k * 0.5) * Math.PI * 2)) ** 0.6;
    for (const k of [0, 1]) { const v = on(k); this.blink[k].color.setScalar(v); this.rays[k].color.setScalar(v); }
    if (this.jib && this.hook) {
      this.jib.rotation.y = 0.4 + Math.sin(t * 0.07) * 1.3; const rope = 10 + 6 * Math.sin(t * 0.11), swing = Math.sin(t * 0.9) * 0.025;
      this.hook.position.set(0, 0.85, 9.5 + 5.5 * Math.sin(t * 0.083 + 1)); this.hook.rotation.set(swing, 0, swing * 0.6); this.hook.getObjectByName('rope')!.scale.y = rope; this.hook.getObjectByName('load')!.position.y = -rope;
    }
    // each of them flies to a place, works there for a while and goes on to another
    let welds = 0; this.drones.forEach((g, i) => {
      const STAY = 7, turn = t / STAY + i / DRONES, n = Math.floor(turn), f = turn - n, spot = (k: number) => this.posts[(k * 7 + i * 5 + ((k * k) % 3)) % this.posts.length], a = spot(n), b = spot(n + 1), go = Math.max(0, (f - 0.7) / 0.3), e = go * go * (3 - 2 * go), away = 1.15 + 0.9 * Math.sin(e * Math.PI) + (this.plan!.levels ? DEEP : 0);
      g.position.set(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e + 0.16 + Math.sin(t * 2.3 + i * 2) * 0.05, a.z + away - 0.6); g.rotation.set(0.16 * Math.sin(e * Math.PI), Math.PI, Math.max(-0.35, Math.min(0.35, (b.x - a.x) * 0.12)) * Math.sin(e * Math.PI));
      if (!welds && f > 0.12 && f < 0.66 && (t * 0.8 + i) % 1.6 < 1.1) { welds = 1; this.weld.set(a.x, a.y, g.position.z - 0.45); }
    });
    const { sparks, flash, weld: w } = this; if (!sparks || !flash) return;
    const pos = sparks.geometry.attributes.position, col = sparks.geometry.attributes.color; sparks.visible = flash.visible = !!welds && !still; if (!sparks.visible) return;
    for (let i = 0; i < SPARKS; i++) { const u = (i * 0.61803) % 1, v = (i * 0.75488) % 1, q = (t * (1.1 + u * 0.7) + v) % 1, s = q * 0.9; pos.setXYZ(i, w.x + (u - 0.5) * 3 * s, w.y + (0.4 + v * 1.6) * s - 4.9 * s * s, w.z + (0.3 + ((i * 0.37) % 1) * 1.4) * s); const l = (1 - q) * 2.2; col.setXYZ(i, l * 1.6, l * 0.75, l * 0.2); }
    pos.needsUpdate = col.needsUpdate = true; const l = 0.75 + 0.25 * Math.sin(t * 9); flash.geometry.attributes.position.setXYZ(0, w.x, w.y, w.z); flash.geometry.attributes.color.setXYZ(0, 0.7 * l, 1.1 * l, 1.8 * l); flash.geometry.attributes.position.needsUpdate = flash.geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent(); this.columns.dispose(); this.group.traverse((o) => { (o as Mesh).geometry?.dispose(); });
    for (const m of [this.solid, this.bright, this.net, ...this.blink, ...this.rays, this.arc, this.spark, this.board, this.dot, this.print]) m.dispose(); this.walls.length = 0;
  }
}
