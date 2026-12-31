import { AdditiveBlending, BufferGeometry, CanvasTexture, Color, Euler, Float32BufferAttribute, Group, type InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import type { Extra } from '../WorldSession';
import { type Shared, uStill } from './city/shared';
import { Scaffold } from './site/Scaffold';
import { loadKit } from './site/SiteFiles';
import { type Kit, LAMPS, lampsOf, netLook, siteLook, Stock } from './site/SiteKit';
import { type Bay, BAY, DEEP, GAP, LEVEL, wrap } from './site/Wrap';

// Only for development: it stands where somebody works on the game right now, see components/site/Site.tsx.

/** Where one stands to watch, and where one looks from there. `whole`: all of what one looks at is worked on and not only a piece of its wall. */
interface Look { x: number; z: number; heading: number; whole?: boolean }
export interface Work { title: string; step: string; /** steps that are done, of how many */ done: number; of: number }
/** Metres a wall is looked for, and floors of a scaffold in front of a piece of it. */
const FAR = 45, FLOORS = 6;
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
const AMBER: V3 = [1, 0.42, 0.05], CYAN: V3 = [0.1, 0.75, 1], LAMP: V3 = [1, 0.9, 0.72], RED: V3 = [1, 0.08, 0.05], ARC: V3 = [0.45, 0.7, 1];
const SPARKS = 90, DRONES = 3, FOOT = 0.32, ARMS = 7, LONG = 0.45 + ARMS * 2.8;
/** Metres from the player from which on only what is large is still shown, and within which somebody could run into something. */
const NEAR = 130, REACH = 15;
const at3 = (x: number, y: number, z: number, yaw = 0, tilt = 0, roll = 0, k = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(tilt, yaw, roll, 'YXZ')), new Vector3(k, k, k));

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

/** Everything the parts of a site are put up with. Places are those of the plan: x along the wall, z towards whoever watches. */
interface Yard {
  p: Plan; far: Stock; near: Stock; /** the scaffold in places of the site, and how high it is */ bays: readonly Bay[]; high: number;
  floor(x: number, z: number): number;
  /** in the way of somebody: a box that is turned by `yaw` */
  stop(x: number, z: number, w: number, d: number, top: number, yaw?: number): void;
  /** whether nothing of the city and of the site is within r metres */
  free(x: number, z: number, r: number): boolean;
  /** rays round a lamp: 0 and 1 take turns, 2 always shines */
  rays(k: 0 | 1 | 2, x: number, y: number, z: number, c: V3): void;
  /** a lamp that lights up what stands near it, or only what lies in the direction of `to`, and a pool of its light on the ground */
  lamp(x: number, y: number, z: number, c: V3, power: number, to?: V3): void; pool(x: number, z: number, r: number, c: V3, power: number): void;
}

/** A building site in the middle of the city: fence, warning lights, a board that says what is being done, machines, a crane, small drones that weld, and a scaffold where there is a wall. */
export class SiteWorks implements Extra {
  readonly group = new Group(); /** a film or a fight has the city for itself */ hidden = false;
  private plan: Plan | null = null; private kit: Kit | null = null; private gone = false; private work: Work | null = null; private wait = 0; private t = 0;
  private readonly walls: Solid[] = []; private readonly small = new Group();
  private readonly lamps = lampsOf(); private readonly lit: { at: Vector3; power: number; c: V3; to?: Vector3 }[] = []; private look: Record<'own' | 'raw', Material> | null = null; private net: Material | null = null;
  private readonly dot = halo(); private readonly rays = [0, 1, 2].map(() => this.shine(2.1)); private readonly arc = this.shine(3.4); private readonly spark = this.shine(0.13);
  private readonly wet = new MeshBasicMaterial({ map: this.dot, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
  private readonly paper = document.createElement('canvas'); private readonly print = new CanvasTexture(this.paper); private readonly board = new MeshBasicMaterial({ map: this.print, color: '#d8d8d8' });
  private readonly drones: Group[] = []; private readonly posts: Vector3[] = []; private arm: Group | null = null; private cat: Group | null = null; private rope: Mesh | null = null; private load: Group | null = null; private drum: Group | null = null; private digger: { top: Mesh; to: number } | null = null; private poles: Scaffold | null = null; private masts = 9;
  private readonly weld = new Vector3(); private sparks: Points | null = null; private flash: Points | null = null;

  constructor(private readonly ground: Ground, private readonly at: Look, private readonly s: Shared) {
    this.group.userData.layer = true; this.group.add(this.small); this.paper.width = 1024; this.paper.height = 576; this.print.colorSpace = SRGBColorSpace; this.print.anisotropy = 8;
    void loadKit().then((k) => { if (!this.gone) this.kit = k; }).catch((e: unknown) => console.error('Baustelle: Modelle fehlen', e));
  }
  private shine(size: number) { return new PointsMaterial({ map: this.dot, size, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true, fog: false }); }

  /** What stands on the board. */
  tell(w: Work) {
    if (JSON.stringify(w) === JSON.stringify(this.work)) return;
    this.work = w; const g = this.paper.getContext('2d')!, { width: a, height: b } = this.paper, font = (n: number, k = 700) => { g.font = `${k} ${n}px "Barlow Condensed", "Arial Narrow", sans-serif`; };
    g.fillStyle = '#ffc21a'; g.fillRect(0, 0, a, b); g.fillStyle = '#15161c'; for (let i = -1; i < 24; i++) for (const y of [0, b - 32]) { g.beginPath(); g.moveTo(i * 56, y + 32); g.lineTo(i * 56 + 28, y + 32); g.lineTo(i * 56 + 60, y); g.lineTo(i * 56 + 32, y); g.fill(); }
    g.textBaseline = 'middle'; g.fillStyle = '#15161c'; font(92); g.fillText('BALD BIN ICH NEU', 56, 88); font(38); g.textAlign = 'right'; g.fillText('HIER WIRD GEBAUT', a - 52, 92); g.textAlign = 'left';
    g.fillRect(20, 142, a - 40, b - 142 - 44); g.textBaseline = 'top';
    g.fillStyle = '#ffffff'; font(76); write(g, w.title, 56, 162, a - 112, 76, 2);
    g.fillStyle = '#8fe6ff'; font(42, 500); write(g, w.step, 56, 330, a - 112, 48, 2);
    if (w.of) { const done = Math.min(w.done, w.of), wide = (a - 112 - (w.of - 1) * 8) / w.of; for (let i = 0; i < w.of; i++) { g.fillStyle = i < done ? '#38c172' : i === done ? '#ffc21a' : '#3a3c48'; g.fillRect(56 + i * (wide + 8), 486, wide, 30); } g.fillStyle = '#ffffff'; font(36); g.fillText(`${done} von ${w.of} Schritten fertig`, 56, 442); }
    this.print.needsUpdate = true;
  }
  /** All that is in the way; it stays the same list once it is built. */
  get stands(): readonly Solid[] | null { return this.plan && this.walls; }
  /** What somebody would run into. */
  solids(x: number, z: number): readonly Solid[] { return this.walls.filter(({ ring }) => Math.abs(ring[0] - x) < REACH && Math.abs(ring[1] - z) < REACH); }

  /** The fields of the scaffold: around all of it, or only in front of the piece of wall that is looked at. Null as long as the ground is not loaded. */
  private bays(p: Plan): Bay[] | null {
    if (!p.levels) return []; const s = Math.sin(p.turn), c = Math.cos(p.turn);
    if (this.at.whole) { const all = wrap(this.ground, p.x - s * 0.5, p.z - c * 0.5, ++this.tries > 12); if (!all) return null; if (all.length > p.bays) return all.map((b) => { const x = b.x - p.x, z = b.z - p.z; return { ...b, x: c * x - s * z, z: s * x + c * z, low: b.low - p.y, turn: b.turn - p.turn }; }); }
    return Array.from({ length: p.bays }, (_, i) => ({ x: (i - p.bays / 2) * BAY, z: 0, turn: 0, wide: BAY, low: 0, levels: p.levels, end: i === p.bays - 1 }));
  }
  private build(p: Plan, kit: Kit, bays: Bay[]) {
    const { group, ground, at } = this, s = Math.sin(p.turn), c = Math.cos(p.turn), taken: [number, number, number][] = [], shine: number[][] = [[], [], []], tint: number[][] = [[], [], []], pools: [number[], number[], number[], number[]] = [[], [], [], []];
    group.position.set(p.x, p.y, p.z); group.rotation.y = p.turn; this.look = { own: siteLook(this.s, kit.sheets.own, this.lamps), raw: siteLook(this.s, kit.sheets.raw, this.lamps) }; this.net = netLook(this.s, this.lamps);
    const out = (x: number, z: number): [number, number] => [p.x + c * x + s * z, p.z - s * x + c * z], floor = (x: number, z: number) => { const h = ground.height(...out(x, z)); return h === null || Math.abs(h - p.y) > 2.5 ? 0 : h - p.y; };
    const y: Yard = {
      p, far: new Stock(), near: new Stock(), bays, high: Math.max(0, ...bays.map((b) => b.low + b.levels * LEVEL)), floor,
      stop: (x, z, w, d, top, yaw = 0) => { const h = p.y + floor(x, z), a = Math.sin(yaw) / 2, b = Math.cos(yaw) / 2; this.walls.push({ ring: [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([u, v]) => out(x + u * b + v * a, z - u * a + v * b)), base: h - 0.5, top: h + top }); },
      free: (x, z, r) => {
        const [wx, wz] = out(x, z), h = ground.height(wx, wz); if (h === null || Math.abs(h - p.y) > 0.7 || Math.hypot(wx - at.x, wz - at.z) < r + 2.2 || taken.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r)) return false;
        let free = true; ground.near(wx, wz, r, () => { free = false; }); if (free) taken.push([x, z, r]); return free;
      },
      rays: (k, x, h, z, [r, g, b]) => { shine[k].push(x, h, z); tint[k].push(r * 0.8, g * 0.8, b * 0.8); },
      lamp: (x, h, z, c3, power, to) => { if (this.lit.length < LAMPS - 1) this.lit.push({ at: new Vector3(x, h, z), power, c: c3, to: to && new Vector3(...to).normalize() }); },
      pool: (x, z, r, [a, b, e], power) => {
        const [pos, col, uv, idx] = pools, n = 9, first = pos.length / 3; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = i / (n - 1), v = j / (n - 1), px = x + (u - 0.5) * 2 * r, pz = z + (v - 0.5) * 2 * r; pos.push(px, floor(px, pz) + 0.035, pz); col.push(a * power, b * power, e * power); uv.push(u, v); if (i && j) { const q = first + i * n + j; idx.push(q, q - 1, q - n, q - 1, q - n - 1, q - n); } }
      },
    };
    this.fence(y); this.sign(y); if (bays.length) this.scaffold(y, kit); this.crane(y, kit); this.machines(y, kit);
    y.far.into(group, kit, this.look); y.near.into(this.small, kit, this.look);
    shine.forEach((v, i) => { if (v.length) group.add(new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(v, 3)).setAttribute('color', new Float32BufferAttribute(tint[i], 3)), this.rays[i])); });
    if (pools[3].length) { const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pools[0], 3)).setAttribute('color', new Float32BufferAttribute(pools[1], 3)).setAttribute('uv', new Float32BufferAttribute(pools[2], 2)); g.setIndex(pools[3]); const m = new Mesh(g, this.wet); m.renderOrder = 1; this.small.add(m); }
    this.fly(kit);
  }

  /** Red and white boards on rubber feet, every second one with a lamp that takes turns with the next, and cones at the corners. */
  private fence({ p, near, far, floor, stop, rays }: Yard) {
    if (!p.front) return;
    const n = Math.floor((p.bays * BAY) / 2 + 1.6); let i = 0;
    const rail = (x: number, z: number, along: boolean) => { const h = floor(x, z), yaw = along ? 0 : Math.PI / 2; far.put('fence', at3(x, h, z, yaw)); if (i % 2 === 0) { far.put('lamp', at3(x, h + 1.14, z, yaw)); rays(((i / 2) % 2) as 0 | 1, x, h + 1.41, z, AMBER); } i++; stop(x, z, 2, 0.18, 1.2, yaw); };
    for (let k = -n; k <= n; k += 2) rail(k, p.front, true);
    // the sides stay open next to the wall, so that nobody is locked in
    for (const side of [-1, 1]) for (let z = p.front - 1.1; z > 2.6; z -= 2) rail(side * (n + 1.05), z, false);
    for (const side of [-1, 1]) for (const k of [0, 1, 2]) { const x = side * (n + 1.75 + k * 0.75), z = p.front + 0.55 - k * k * 0.22; near.put('cone', at3(x, floor(x, z), z, k * 1.3 + side)); stop(x, z, 0.3, 0.3, 0.7); }
  }

  /** The board, larger where one looks at it from further away. */
  private sign({ p, near, far, floor, lamp, stop, pool }: Yard) {
    const k = Math.max(1, Math.min(2.2, Math.hypot(this.at.x - p.x, this.at.z - p.z) / 9)), x = -(p.bays * BAY) / 2 - 1.6 + 1.7 * k, z = (p.front || DEEP + 0.6) + 0.35, h = floor(x, z), mid = h + 1.35 * k + 0.9, print = new Mesh(new PlaneGeometry(3.2 * k, 1.8 * k), this.board);
    print.position.set(x, mid, z + 0.006); this.group.add(print); far.put('board', at3(x, mid, z, 0, 0, 0, k)); lamp(x, mid + 1.3 * k, z + 0.9 * k, LAMP, 3); pool(x, z + 1.6 * k, 2.6 * k, LAMP, 0.16);
    for (const side of [-1, 1]) { const u = x + side * 1.15 * k, v = z - 0.14 * k - 0.45; near.put('weight', at3(u, floor(u, v), v)); stop(u, v, 0.8, 1.1, 0.5); }
  }

  /** Poles with couplings on wooden feet, planks, rails and crosses on every floor, ladders, floodlights, and nets that move in the wind in front of some of it. */
  private scaffold({ p, bays, rays, lamp }: Yard, kit: Kit) {
    const all = this.poles = new Scaffold(bays, kit, this.look!, this.net!, this.s.q.detail ? 24 : 13, this.s.q.shadow > 0), before = ({ turn, at }: { turn: number; at: Vector3 }) => Math.cos(turn) > 0.9 && Math.abs(at.x) < 16 && Math.abs(at.z) < 4 && at.y < FLOORS * LEVEL + 1; this.group.add(all.group);
    for (const { at } of all.spots) rays(2, at.x, at.y, at.z, [0.6, 0.54, 0.43]);
    for (const { at } of all.spots.filter(before).sort((a, b) => a.at.length() - b.at.length()).slice(0, 4)) lamp(at.x, at.y, at.z + 0.2, LAMP, 1.8, [0, -0.6, 0.8]);
    this.posts.push(...all.fields.filter(before).map((f) => f.at)); if (!this.posts.length) this.posts.push(...all.fields.slice(0, 1).map((f) => f.at));
    // only what stands on the ground is in somebody's way
    const s = Math.sin(p.turn), c = Math.cos(p.turn); for (const b of bays) for (const u of b.end ? [0, b.wide] : [0]) for (const v of [GAP, GAP + DEEP]) {
      const x = b.x + Math.cos(b.turn) * u + Math.sin(b.turn) * v, z = b.z - Math.sin(b.turn) * u + Math.cos(b.turn) * v, wx = p.x + c * x + s * z, wz = p.z - s * x + c * z, h = this.ground.height(wx, wz), y = p.y + b.low, t = 0.07; if (h === null || y > h + 1.5) continue;
      this.walls.push({ ring: [wx - t, wz - t, wx + t, wz - t, wx + t, wz + t, wx - t, wz + t], base: h - 0.5, top: y + 2, thin: true });
    }
  }

  /** A crane next to it, where there is room for its foot. */
  private crane({ p, high, far, near, floor, stop, free, rays, lamp }: Yard, kit: Kit) {
    const edge = (p.bays * BAY) / 2 + 1.6, spot = [3.4, 6, 10].flatMap((more) => [2.6, 5.5, 9].flatMap((z) => [[edge + more, z], [-edge - more, z]] as [number, number][])).find(([a, b]) => free(a, b, 2.1)); if (!spot) return;
    const [x, z] = spot, y = floor(x, z), look = this.look!, masts = this.masts = Math.max(9, Math.min(26, Math.ceil((high + 7) / 3))), tower = masts * 3; far.put('foot-crane', at3(x, y, z)); stop(x, z, 3.3, 3.3, 6); for (let i = 0; i < masts; i++) far.put('mast', at3(x, y + FOOT + i * 3, z)); near.put('toolbox', at3(x + 1.9, floor(x + 1.9, z + 0.4), z + 0.4, 1.2));
    // what turns up there: the long arm with a car and a hook on it, and the short one with its weights
    const arm = this.arm = new Group(), up = new Stock(), cat = this.cat = new Group(), one = (n: string, to: Group) => { const q = kit.pieces.get(n)!, m = new Mesh(q.shape, look[q.sheet]); m.castShadow = true; to.add(m); return m; };
    arm.position.set(x, y + FOOT + tower, z); one('slew', arm); for (let i = 0; i < ARMS; i++) up.put('jib', at3(0, 0, 0.45 + i * 2.8)); up.into(arm, kit, look); one('tip', arm).position.z = LONG; one('trolley', cat); this.rope = one('rope', cat);
    const load = this.load = new Group(); one('hook', load); one('sling', load); const beams = one('rebar', load); beams.position.y = -2.88; beams.rotation.y = Math.PI / 2; cat.add(load); arm.add(cat); this.group.add(arm);
    const glow = (at: V3, k: number, c: V3) => { const m = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('color', new Float32BufferAttribute(c, 3)), this.rays[k]); arm.add(m); }; glow([0, 5.65, 0], 0, RED); glow([0, 2.1, LONG], 0, RED); glow([1.42, 2.2, 1.05], 2, LAMP);
    for (let h = 3; h < tower; h += 6) rays(2, x + 0.6, y + FOOT + h, z + 0.72, CYAN); lamp(x + 0.6, y + 3, z + 1.6, CYAN, 1.2);
  }

  /** Machines, material and tools: whatever there is room for, the most important first. */
  private machines({ p, near, far, floor, stop, free, rays, lamp, pool }: Yard, kit: Kit) {
    const half = (p.bays * BAY) / 2, edge = half + 1.6, k = half / 6, look = this.look!;
    /** Puts something down at the first place that is free, and gives back where. */
    const lay = (name: string, r: number, spots: readonly (readonly [number, number, number?])[], solid: V3 | null, lift = 0): { x: number; y: number; z: number; yaw: number } | null => {
      const to = spots.find(([x, z]) => free(x, z, r)); if (!to) return null;
      const [x, z, yaw = 0] = to, y = floor(x, z) + lift; (r > 1.4 ? far : near).put(name, at3(x, y, z, yaw)); if (solid) stop(x, z, solid[0], solid[1], solid[2], yaw); return { x, y, z, yaw };
    };
    /** both sides of the site, further and further out */
    const beside = (yaw: number, from = 0): [number, number, number][] => [2.2, 4.6, 7.2, 10, 13].flatMap((x) => [p.front ? 3 : 4.5, 5.6, 8.2, 1.6].flatMap((z) => [1, -1].map((s): [number, number, number] => [s * (edge + x + from), z, yaw * s])));
    const inner = p.front >= 4.2 && p.levels > 0, z0 = p.levels ? 2.9 : 0;

    // a tower with floodlights that look at the work
    for (const s of [1, -1]) { const t = lay('lights', 1.5, beside(0).filter(([x]) => x * s > 0).map(([x, z]) => [x, z, Math.PI + Math.atan2(x, z) * 0.75]), [1.5, 3, 1.6]); if (!t) continue; const [a, b] = [Math.sin(t.yaw), Math.cos(t.yaw)]; for (const e of [-0.45, 0.45]) rays(2, t.x + e * b + a * 0.25, t.y + 4.15, t.z - e * a + b * 0.25, LAMP); lamp(t.x + a * 0.5, t.y + 4.1, t.z + b * 0.5, LAMP, 7, [a, -0.42, b]); pool(t.x + a * 4.2, t.z + b * 4.2, 4.6, LAMP, 0.2); }
    const dig = lay('digger', 2.6, beside(-1.2, 0.8), [1.9, 2.4, 2]);
    if (dig) { const q = kit.pieces.get('digger-top')!, top = new Mesh(q.shape, look.raw), [a, b, c] = q.at!, s = Math.sin(dig.yaw), o = Math.cos(dig.yaw); top.position.set(dig.x + a * o + c * s, dig.y + b, dig.z - a * s + c * o); top.castShadow = top.receiveShadow = true; this.group.add(top); this.digger = { top, to: dig.yaw }; }
    lay('skip', 1.6, beside(0.2), [2.1, 2.1, 1.7]); lay('spool', 0.8, [[half - 0.9, z0 + 1.6, 0.5], ...beside(0.5)], [1.2, 1.1, 1.1]);
    // where they mix: everything for it stands together
    const mix = lay('mixer', 0.8, inner ? [[0.9 * k, 3, 0.25], [1.6 * k, 3.6, 0.25]] : beside(0.3), [1.2, 0.7, 1.4]);
    if (mix) {
      const q = kit.pieces.get('mixer-drum')!, drum = this.drum = new Group(), m = new Mesh(q.shape, look.raw), [a, b, c] = q.at!, s = Math.sin(mix.yaw), o = Math.cos(mix.yaw); m.castShadow = m.receiveShadow = true; drum.add(m); drum.rotation.set(q.tilt!, mix.yaw, 0, 'YXZ'); drum.position.set(mix.x + a * o + c * s, mix.y + b, mix.z - a * s + c * o); this.group.add(drum);
      const by = (x: number, z: number): [number, number] => [mix.x + x, mix.z + z]; lay('gravel', 1.35, [by(2.3, 0.5), by(-2.3, 0.6), by(0.4, 2.4)], [2.1, 2.1, 0.8]);
      const bags = [by(-1.4, -0.2), by(1.4, -0.4), by(-1.3, 0.9)].find(([x, z]) => free(x, z, 0.5)); if (bags) { const [x, z] = bags, y = floor(x, z); for (let i = 0; i < 9; i++) near.put('cement', at3(x + ((i % 3) - 1) * 0.02 * i, y + Math.floor(i / 2) * 0.165, z + (i % 2 ? 0.24 : -0.24), Math.PI / 2 + Math.sin(i * 7) * 0.09)); stop(x, z, 0.75, 1, 0.8); }
      lay('barrow', 0.75, [by(-0.6, 1.5), by(0.9, 1.4), by(-2.4, 0.9), by(2.6, 1.6)].map(([x, z]): [number, number, number] => [x, z, 2.5]), [0.7, 1.3, 0.7]);
    }
    lay('lumber', 1.45, inner ? [[-half + 1.5, p.front - 1.75, 0.04], [-half + 1.5, 3.6, 0.04], ...beside(0.1)] : p.levels ? beside(0.1) : [[1.5, -0.4, 0.5]], [2.5, 1.4, 0.85]); lay('bricks', 0.75, inner ? [[-2.6 * k, 3, 0.12], [2.9 * k, 3, 0.12], ...beside(0.2)] : beside(0.2), [1.1, 1.1, 1]);
    lay('rebar', 1.5, p.levels ? beside(1.35) : [[-1.5, -0.3, -0.35]], [2.9, 1.4, 0.9]); lay('generator', 0.55, [[half - 0.9, 2.5, 0.3], [-half + 0.8, 2.5, 0.3], ...beside(0.4)], [0.8, 0.55, 0.6]); lay('welder', 0.5, [[half - 2.2, 2.35, 0.5], [-half + 2, 2.4, 0.5], [0, -1.6, 0.5]], [0.7, 0.6, 1.5]);
    lay('rammer', 0.45, [[half - 1.8, p.front - 1.2, 2.2], [half * 0.4, p.front - 1.2, 2.2]], [0.5, 0.55, 1]); lay('toolbox', 0.3, [[half - 3.1, 2.2, -0.4], [-half + 3, 2.3, -0.4], [0.5, 1.4, 0.4]], null);
    for (const [x, z, yaw] of beside(1.45, 1.4)) if (free(x, z, 0.85)) { near.put('barrier', at3(x, floor(x, z), z, yaw)); stop(x, z, 1.5, 0.45, 1.1, yaw); if (++this.blocks > 3) break; }
    if (!p.levels) this.posts.push(new Vector3(-1.5, floor(-1.5, 0) + 1, 0), new Vector3(1.4, floor(1.4, 0) + 1, 0), new Vector3(0, floor(0, 0) + 1.3, 0));
  }
  private blocks = 0; /** how often the ground around the building was not there yet: some of a very large one never is */ private tries = 0;

  /** The drones and what flies off when they weld. */
  private fly({ pieces }: Kit) {
    for (let i = 0; i < DRONES; i++) { const g = new Group(), body = new Mesh(pieces.get('drone')!.shape, this.look!.own); body.castShadow = true; g.add(body); for (const a of [-1, 1]) for (const b of [-1, 1]) { const r = new Mesh(pieces.get('rotor')!.shape, this.look!.own); r.position.set(a * 0.36, 0.105, b * 0.3); g.add(r); } this.drones.push(g); this.group.add(g); }
    const dots = (n: number, m: PointsMaterial) => { const p = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3)).setAttribute('color', new Float32BufferAttribute(new Float32Array(n * 3), 3)), m); p.frustumCulled = false; this.group.add(p); return p; };
    this.sparks = dots(SPARKS, this.spark); this.flash = dots(1, this.arc);
  }

  update(dt: number, x: number, z: number) {
    const { at, group, lamps } = this, still = !!uStill.value, away = Math.hypot(x - at.x, z - at.z); group.visible = !this.hidden && away < 620; this.small.visible = away < NEAR;
    if (!this.plan) { this.wait -= dt; if (this.wait > 0 || !group.visible || !this.kit) return; this.wait = 0.5; const plan = survey(this.ground, at), bays = plan && this.bays(plan); if (!plan || !bays) return; this.plan = plan; this.build(plan, this.kit, bays); group.updateMatrixWorld(true); }
    if (!group.visible) return; this.poles?.see();
    const t = this.t += dt * (still ? 0.25 : 1), on = (k: number) => 0.08 + 0.92 * Math.max(0, Math.sin((t * 1.1 + k * 0.5) * Math.PI * 2)) ** 0.6;
    for (const k of [0, 1]) { const v = on(k); lamps.uBlink.value[k] = v; this.rays[k].color.setScalar(v); } this.rays[2].color.setScalar(0.8);
    if (this.arm && this.cat && this.rope && this.load) {
      this.arm.rotation.y = 0.4 + Math.sin(t * 0.07) * 1.3; const long = this.masts * 3 - 16 + 6 * Math.sin(t * 0.11), swing = Math.sin(t * 0.9) * 0.025;
      this.cat.position.z = 10 + 6 * Math.sin(t * 0.083 + 1); this.rope.position.y = this.load.position.y = 0.8; this.rope.scale.y = long; this.load.position.y -= long; this.load.rotation.set(swing, Math.sin(t * 0.13) * 0.5, swing * 0.6);
    }
    if (this.drum) (this.drum.children[0] as Mesh).rotation.y = t * 1.9;
    if (this.digger) this.digger.top.rotation.y = this.digger.to + 0.42 * Math.sin(t * 0.33) + 0.12 * Math.sin(t * 0.9);
    // each of them flies to a place, works there for a while and goes on to another
    let welds = false; this.drones.forEach((g, i) => {
      const STAY = 7, turn = t / STAY + i / DRONES, n = Math.floor(turn), f = turn - n, spot = (k: number) => this.posts[(k * 7 + i * 5 + ((k * k) % 3)) % this.posts.length], a = spot(n), b = spot(n + 1), go = Math.max(0, (f - 0.7) / 0.3), e = go * go * (3 - 2 * go), off = 1.15 + 0.9 * Math.sin(e * Math.PI) + (this.plan!.levels ? DEEP : 0), way = Math.sin(e * Math.PI);
      g.position.set(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e + 0.24 + Math.sin(t * 2.3 + i * 2) * 0.05, a.z + off - 0.3); g.rotation.set(-0.16 * way, 0, Math.max(-0.35, Math.min(0.35, (a.x - b.x) * 0.12)) * way + Math.sin(t * 1.7 + i) * 0.03);
      g.children.forEach((r, k) => { if (k) r.rotation.y = t * 47 * (k % 2 ? 1 : -1) + k; });
      if (!welds && f > 0.12 && f < 0.66 && (t * 0.8 + i) % 1.6 < 1.1) { welds = true; this.weld.set(a.x, g.position.y - 0.24, g.position.z - 0.54); }
    });
    const { sparks, flash, weld: w } = this, beat = 0.75 + 0.25 * Math.sin(t * 9), v = new Vector3(); welds &&= !still;
    // the last lamp belongs to whoever is welding
    this.lit.forEach((l, i) => { lamps.uLampAt.value[i].set(...v.copy(l.at).applyMatrix4(group.matrixWorld).toArray(), l.power); lamps.uLampHue.value[i].setRGB(...l.c); if (l.to) lamps.uLampWay.value[i].set(...v.copy(l.to).transformDirection(group.matrixWorld).toArray(), 0.35); });
    lamps.uLampAt.value[LAMPS - 1].set(...v.copy(w).add(new Vector3(0, 0, 0.15)).applyMatrix4(group.matrixWorld).toArray(), welds ? 3.2 * beat : 0); lamps.uLampHue.value[LAMPS - 1].copy(new Color(...ARC));
    if (!sparks || !flash) return;
    const pos = sparks.geometry.attributes.position, col = sparks.geometry.attributes.color; sparks.visible = flash.visible = welds; if (!welds) return;
    for (let i = 0; i < SPARKS; i++) { const u = (i * 0.61803) % 1, k = (i * 0.75488) % 1, q = (t * (1.1 + u * 0.7) + k) % 1, s = q * 0.9; pos.setXYZ(i, w.x + (u - 0.5) * 3 * s, w.y + (0.4 + k * 1.6) * s - 4.9 * s * s, w.z + (0.3 + ((i * 0.37) % 1) * 1.4) * s); const l = (1 - q) * 2.2; col.setXYZ(i, l * 1.6, l * 0.75, l * 0.2); }
    pos.needsUpdate = col.needsUpdate = true; flash.geometry.attributes.position.setXYZ(0, w.x, w.y, w.z); flash.geometry.attributes.color.setXYZ(0, 0.7 * beat, 1.1 * beat, 1.8 * beat); flash.geometry.attributes.position.needsUpdate = flash.geometry.attributes.color.needsUpdate = true;
  }

  /** The shapes and sheets of the kit stay: the next site takes them. Whatever of them lies on the graphics chip is given back. */
  dispose() {
    this.gone = true; this.group.removeFromParent(); this.group.traverse((o) => { (o as Mesh).geometry?.dispose(); (o as InstancedMesh).isInstancedMesh && (o as InstancedMesh).dispose(); });
    for (const m of [...Object.values(this.look ?? {}), this.net, this.wet, ...this.rays, this.arc, this.spark, this.board, this.dot, this.print]) m?.dispose(); this.walls.length = 0;
  }
}
