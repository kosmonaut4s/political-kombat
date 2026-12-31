import { type BufferGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, type ShaderMaterial, type Texture, TorusGeometry, Vector4 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { frameOf, HATCHES, type Held, HULL_ROOMS, type Post, TRAM_CAB, TRAM_DOOR, wheelTurn } from '../../play/cabin';
import { gateAt } from '../../play/climb';
import type { Gates, Lies } from '../../play/seat';
import { Board, skinLook } from './Cabins';
import { box, cushion, type Hue, put, rest, TRIM, whole } from './CabinShape';
import { RIDE } from './RidesPlan';
import type { Shared } from './shared';

const SOFT: Hue = [0.07, 0.074, 0.09], METAL: Hue = [0.3, 0.3, 0.32], WOOD: Hue = [0.2, 0.1, 0.045], CLOTH: Hue = [0.05, 0.12, 0.2], RAIL: Hue = [0.55, 0.36, 0.04], LINE: Hue = [0.15, 1.5, 2.2], LAMP: Hue = [2, 1.7, 1.25], RED: Hue = [1.6, 0.12, 0.1], GREEN: Hue = [0.12, 1.5, 0.4];
const rod = (r: number, l: number, n = 8) => new CylinderGeometry(r, r, l, n);
/** Lamps below the roof, along all of it. */
const lamps = (roof: number, from: number, to: number, x: number) => [-1, 1].map((s) => put(box(0.09, 0.02, to - from, 0.008), LAMP, [s * x, roof - 0.05, (from + to) / 2]));
/** A row of small lights and switches. */
const switches = (n: number, x: number, y: number, z: number, step: number) => Array.from({ length: n }, (_, i) => put(box(0.022, 0.014, 0.022, 0.004), i % 5 === 1 ? RED : i % 3 === 0 ? GREEN : METAL, [x + i * step, y, z]));

/** Two seats side by side on each side of the aisle, all along the tram, with rails to hold on to. `from` and `to` along it; they look ahead. */
function saloon(floor: number, roof: number, half: number, from: number, to: number, /** no seats and poles from here on, where the doors are */ free = to): BufferGeometry[] {
  const parts = [put(box(half * 2, 0.05, to - from, 0.01), [0.075, 0.078, 0.09], [0, floor - 0.02, (from + to) / 2]), ...lamps(roof, from + 0.2, to - 0.2, 0.42)];
  for (let z = from + 0.55; z < Math.min(free, to - 0.5); z += 0.92) for (const x of [-0.98, -0.5, 0.5, 0.98]) for (const [i, g] of [...cushion(CLOTH), ...rest(CLOTH, 0.5).slice(0, 4)].entries()) { if (i > 3) g.rotateX(-0.12); g.scale(0.9, 1, 0.9); parts.push(g.translate(x * 0.96, floor + 0.55, z)); }
  for (const s of [-1, 1]) { parts.push(put(rod(0.016, to - from - 0.4), RAIL, [s * 0.3, roof - 0.32, (from + to) / 2], [90, 0, 0])); for (let z = from + 0.4; z < free; z += 1.84) parts.push(put(rod(0.016, roof - floor), RAIL, [s * 0.26, (roof + floor) / 2, z])); }
  return parts;
}
/** What is behind the windows of each kind, in its own space. `post`: where the driver sits; there is none in the rear car of the tram. */
function furnish(kind: number, post: Post): { still: BufferGeometry; screen: readonly [x: number, y: number, z: number, w: number, h: number, tilt: number] | null } {
  const [front, back, floor, roof, half] = HULL_ROOMS[kind - RIDE.front], [x, y, z] = post.hip, [, wy, wz] = post.wheel;
  if (kind === RIDE.rear) return { still: whole(saloon(floor, roof, half, back + 0.3, front)), screen: null };
  if (kind === RIDE.front) {
    const wall = z - 0.62, desk = wy - 0.12, parts = saloon(floor, roof, half, back, wall - 0.05, TRAM_DOOR.z - TRAM_DOOR.half - 0.3);
    // the wall behind the cab, with a door that has a window
    for (const s of [-1, 1]) parts.push(put(box(half - 0.4, roof - floor, 0.05, 0.01), SOFT, [s * (half + 0.4) / 2, (roof + floor) / 2, wall])); parts.push(put(box(0.8, 0.08, 0.05, 0.01), SOFT, [0, roof - 0.04, wall]));
    // the frames of the doors at both sides
    { const { half: w, low, high, z: m, side } = TRAM_DOOR; for (const s of [-1, 1]) { for (const e of [-1, 1]) parts.push(put(box(0.07, high - low, 0.05, 0.01), TRIM, [s * side, (high + low) / 2, m + e * (w + 0.015)])); parts.push(put(box(0.07, 0.05, w * 2 + 0.08, 0.01), TRIM, [s * side, high + 0.015, m]), put(box(0.09, 0.03, w * 2 + 0.08, 0.008), METAL, [s * side, low - 0.01, m]), put(box(0.012, 0.012, w * 2, 0.004), LINE, [s * (side + 0.03), high - 0.02, m])); } }
    // the floor of the cab is a step higher, so that the driver sees over the windowsill
    parts.push(put(box(half * 2, 0.14, front - wall, 0.02), TRIM, [0, floor + 0.05, (front + wall) / 2]), ...lamps(roof, wall + 0.2, front - 0.35, 0.6));
    // the desk goes around the driver: in front of them and at both sides
    const deep = front - wz + 0.02; parts.push(put(box(half * 2 - 0.12, 0.06, deep, 0.02), SOFT, [0, desk, wz + deep / 2 - 0.02], [5, 0, 0]), put(box(half * 2 - 0.2, desk - floor - 0.1, 0.06, 0.02), TRIM, [0, (desk + floor) / 2, front - 0.16]), put(box(half * 2 - 0.2, 0.01, 0.012, 0.004), LINE, [0, desk - 0.03, wz - 0.03]));
    for (const s of [-1, 1]) parts.push(put(box(0.42, 0.06, 0.62, 0.02), SOFT, [s * (half - 0.28), desk - 0.02, wz - 0.24]), put(box(0.36, desk - floor - 0.06, 0.5, 0.03), TRIM, [s * (half - 0.26), (desk + floor) / 2, wz - 0.24]), put(box(0.1, 0.02, 0.24, 0.008), TRIM, [s * post.r, wy - 0.1, wz]));
    parts.push(...switches(7, -0.96, desk + 0.03, wz + 0.1, 0.055), ...switches(6, 0.64, desk + 0.03, wz + 0.1, 0.055), ...switches(5, -0.96, desk + 0.03, wz - 0.02, 0.06), put(box(0.24, 0.15, 0.02, 0.008), TRIM, [0.62, desk + 0.13, wz + 0.2], [28, 18, 0]), put(box(0.2, 0.11, 0.022, 0.005), [0.05, 0.5, 0.62], [0.618, desk + 0.132, wz + 0.198], [28, 18, 0]));
    // a red button for emergencies, a microphone, and the dead man's pedal
    parts.push(put(rod(0.03, 0.03, 14), RED, [-0.46, desk + 0.04, wz + 0.02]), put(rod(0.006, 0.22), METAL, [-0.62, desk + 0.12, wz + 0.16], [-20, 0, 12]), put(box(0.035, 0.035, 0.06, 0.012), TRIM, [-0.64, desk + 0.23, wz + 0.12]), put(box(0.42, 0.03, 0.22, 0.01), METAL, [0, post.gas[1] - 0.06, post.gas[2] + 0.02], [-18, 0, 0]));
    for (const g of [...cushion(SOFT)]) parts.push(g.translate(x, y, z)); parts.push(put(rod(0.06, y - floor - 0.3, 12), METAL, [x, (y - 0.3 + floor) / 2 + 0.05, z + 0.06]));
    for (const g of rest(SOFT)) parts.push(g.rotateX((-post.back * Math.PI) / 180).translate(x, y, z));
    return { still: whole(parts), screen: [0, desk + 0.16, wz + 0.24, 0.34, 0.12, 26] };
  }
  const desk = wy - 0.03, from = wz + 0.07, deep = front - from, police = kind === RIDE.police, parts = [put(box(half * 2, 0.05, front - back, 0.01), WOOD, [0, floor - 0.02, (front + back) / 2]), ...lamps(roof, back + 0.3, front - 0.3, half * 0.6)];
  // seams between the planks
  for (let u = -half + 0.12; u < half; u += 0.14) parts.push(put(box(0.008, 0.006, front - back, 0.002), TRIM, [u, floor + 0.007, (front + back) / 2]));
  // the console: from wall to wall below the windows, instruments on top, a compass in the middle
  parts.push(put(box(half * 2 - 0.08, 0.06, deep, 0.02), police ? SOFT : WOOD, [0, desk, from + deep / 2], [4, 0, 0]), put(box(half * 2 - 0.1, desk - floor - 0.34, 0.06, 0.02), TRIM, [0, (desk + floor + 0.34) / 2, from + 0.12]), put(box(half * 2 - 0.12, 0.01, 0.012, 0.004), LINE, [0, desk - 0.035, from - 0.002]));
  parts.push(put(new CylinderGeometry(0.05, 0.06, 0.05, 16), TRIM, [0.3, desk + 0.05, from + 0.14]), put(new CylinderGeometry(0.04, 0.04, 0.012, 16), [0.2, 0.9, 1.1], [0.3, desk + 0.077, from + 0.14]), ...switches(5, -half + 0.12, desk + 0.035, from + 0.07, 0.05), put(rod(0.03, 0.2, 10), TRIM, [0, wy - 0.03, wz + 0.1], [90 + post.tilt, 0, 0]));
  // the lever for the engines stands beside the wheel, a radio hangs from the roof
  parts.push(put(box(0.09, 0.05, 0.14, 0.015), TRIM, [-0.34, desk + 0.04, from + 0.09]), ...(police ? [-0.36, -0.32] : [-0.34]).flatMap((u) => [put(rod(0.007, 0.13), METAL, [u, desk + 0.12, from + 0.07], [-14, 0, 0]), put(box(0.026, 0.03, 0.03, 0.01), RED.map((v) => v * 0.4) as unknown as Hue, [u, desk + 0.185, from + 0.052])]), put(box(0.26, 0.07, 0.16, 0.012), TRIM, [0, roof - 0.09, front - 0.32]), put(box(0.08, 0.025, 0.01, 0.003), GREEN, [0.05, roof - 0.09, front - 0.402]));
  // the seat on its column, and benches behind it
  for (const g of cushion(SOFT)) parts.push(g.translate(x, y, z)); for (const g of rest(SOFT)) parts.push(g.rotateX((-post.back * Math.PI) / 180).translate(x, y, z)); parts.push(put(rod(0.05, y - floor - 0.24, 12), METAL, [x, (y - 0.24 + floor) / 2, z + 0.06]), put(box(0.36, 0.03, 0.22, 0.01), METAL, [0, post.gas[1] - 0.07, post.gas[2] + 0.02], [-14, 0, 0]));
  for (const s of [-1, 1]) parts.push(put(box(0.3, 0.32, 0.62, 0.03), police ? TRIM : WOOD, [s * (half - 0.2), floor + 0.17, back + 0.42]), put(box(0.3, 0.09, 0.62, 0.035), CLOTH, [s * (half - 0.2), floor + 0.37, back + 0.42]));
  // the frame of the door behind it
  const [wide, low, high, z0, z1] = HATCHES[kind - RIDE.taxi]; for (const s of [-1, 1]) parts.push(put(box(0.05, high - low, z1 - z0, 0.01), TRIM, [s * (wide + 0.015), (high + low) / 2, (z0 + z1) / 2])); parts.push(put(box(wide * 2 + 0.08, 0.05, z1 - z0, 0.01), TRIM, [0, high + 0.015, (z0 + z1) / 2]), put(box(wide * 2 + 0.08, 0.03, z1 - z0, 0.008), METAL, [0, low - 0.005, (z0 + z1) / 2]), put(box(wide * 2, 0.012, 0.012, 0.004), LINE, [0, high - 0.02, z0 + 0.03]));
  return { still: whole(parts), screen: [0, desk + 0.1, from + 0.12, 0.26, 0.09, 30] };
}
/** What moves with the hands: the wheel of a boat with handles around it, or one of the two levers of a tram. The middle is at 0. */
const wheelShape = (r: number) => whole([put(new TorusGeometry(r, 0.016, 10, 40), WOOD, [0, 0, 0]), put(rod(0.045, 0.05, 16), METAL, [0, 0, 0.01], [90, 0, 0]), ...[0, 60, 120].map((a) => put(rod(0.009, r * 2 + 0.11), WOOD, [0, 0, 0.002], [0, 0, a]))]);
/** One half of the door of a boat, from its middle to its edge, with a window. */
const leafShape = ([half, low, high]: (typeof HATCHES)[number], hue: Hue) => { const h = high - low, w = half + 0.02, sill = h * 0.5; return whole([put(box(w, sill, 0.035, 0.01), hue, [w / 2, sill / 2, 0]), put(box(w, 0.1, 0.035, 0.01), hue, [w / 2, h - 0.05, 0]), put(box(0.05, h - sill, 0.035, 0.008), hue, [0.025, (h + sill) / 2, 0]), put(box(0.05, h - sill, 0.035, 0.008), hue, [w - 0.025, (h + sill) / 2, 0]), ...[-1, 1].map((s) => put(box(0.018, 0.2, 0.03, 0.006), METAL, [0.06, sill * 0.82, s * 0.03]))]); };
const leverShape = () => whole([put(rod(0.011, 0.12), METAL, [0, -0.055, 0]), put(box(0.07, 0.034, 0.04, 0.014), TRIM, [0, 0, 0]), put(box(0.02, 0.006, 0.02, 0.002), LINE, [0, 0.018, 0])]);

interface Helm { root: Group; kind: number; hands: Mesh[]; leaves: Mesh[]; skins: Mesh[]; board: Board | null; used: boolean }
/** The door behind the driver of the tram: it slides aside, and has a window. The step below a side door lies flat under it until it comes out. */
const gateShape = () => { const w = TRAM_CAB.half * 2, h = HULL_ROOMS[0][3] - 0.08 - HULL_ROOMS[0][2]; return whole([put(box(w, 0.95, 0.03, 0.01), SOFT, [0, 0.475, 0]), put(box(w, 0.14, 0.03, 0.01), SOFT, [0, h - 0.07, 0]), ...[-1, 1].map((s) => put(box(0.06, h - 0.9, 0.03, 0.008), SOFT, [s * (w / 2 - 0.03), (h + 0.9) / 2, 0])), ...[-1, 1].map((s) => put(box(0.02, 0.18, 0.03, 0.006), METAL, [w / 2 - 0.09, 0.86, s * 0.025]))]); };
const stepShape = () => { const w = TRAM_DOOR.out - TRAM_DOOR.side + 0.02; return whole([put(box(w, 0.04, TRAM_DOOR.half * 2, 0.012), METAL, [0, -0.02, 0]), ...[-1, 1].map((s) => put(box(0.012, 0.012, TRAM_DOOR.half * 2 - 0.08, 0.004), LINE, [s * (w / 2 - 0.02), 0.002, 0]))]); };
/** The insides of the boats and trams that somebody drives nearby, see Cabins for those of the cars. */
export class Helms {
  readonly root = new Group();
  private readonly all: Helm[] = []; private readonly rooms = new Map<number, ReturnType<typeof furnish>>(); private readonly parts = new Map<number, BufferGeometry>(); private readonly doors = new Map<number, BufferGeometry>(); private readonly stuff: MeshStandardMaterial; private readonly plane = new PlaneGeometry(1, 1); private body: Texture | null = null;
  constructor(private readonly s: Shared, private readonly d: Disposer) {
    d.add(this.plane); this.stuff = d.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }));
    // the lamps are on in there, and what is brighter than white shines by itself
    this.stuff.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = min( diffuseColor.rgb, vec3( 0.6 ) );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += max( vec3( 0.0 ), vColor.rgb - 1.0 ) * 1.1 + min( vColor.rgb, vec3( 1.0 ) ) * vec3( 0.62, 0.5, 0.36 ) * 0.7;'); };
    this.stuff.customProgramCacheKey = () => 'helm';
  }
  dress(body: Texture) { this.body = body; }
  private made(kind: number, shape: BufferGeometry, post: Post): Helm {
    const free = this.all.find((h) => !h.used && h.kind === kind); if (free) return free;
    const { rooms, parts, d, s, stuff } = this, room = rooms.get(kind) ?? furnish(kind, post); if (!rooms.has(kind)) { rooms.set(kind, room); d.add(room.still); }
    const root = new Group(), [front, back, floor, roof] = HULL_ROOMS[kind - RIDE.front], tram = kind < RIDE.taxi;
    const skins = [false, true].map((glass) => { const m = d.add(skinLook(s, this.body!, glass, true)), { uniforms: u } = m; u.uRoom.value = new Vector4(front, back, floor, roof); u.uKind.value = kind; const mesh = new Mesh(shape, m); if (glass) mesh.renderOrder = 3; return mesh; });
    let grip = parts.get(kind); if (!grip && kind !== RIDE.rear) { grip = d.add(tram ? leverShape() : wheelShape(post.r)); parts.set(kind, grip); }
    const hands = grip ? Array.from({ length: tram ? 2 : 1 }, () => new Mesh(grip, stuff)) : [], board = room.screen ? d.add(new Board()) : null, hatch = HATCHES[kind - RIDE.taxi]; let leaf = this.doors.get(kind); if (!leaf && hatch) { leaf = d.add(leafShape(hatch, kind === RIDE.police ? SOFT : WOOD)); this.doors.set(kind, leaf); }
    const leaves = leaf ? [0, Math.PI].map((a) => { const m = new Mesh(leaf, stuff); m.position.set(0, hatch[1], hatch[4] + 0.03); m.rotation.y = a; return m; }) : [];
    if (kind === RIDE.front) {
      const { half, low, high, z, side, step } = TRAM_DOOR, own = (key: number, shape: () => BufferGeometry) => { let g = this.doors.get(key); if (!g) { g = d.add(shape()); this.doors.set(key, g); } return new Mesh(g, stuff); };
      // two leaves on each side, the door behind the driver, a step on each side
      for (const s of [-1, 1]) for (const a of [1, -1]) { const m = own(RIDE.front, () => leafShape([half, low, high, 0, 0], SOFT)); m.position.set(s * (side - 0.03), low, z); m.rotation.y = (a * Math.PI) / 2; leaves.push(m); }
      const gate = own(-1, gateShape); gate.position.set(0, floor, TRAM_CAB.z + 0.05); leaves.push(gate); for (const s of [-1, 1]) { const m = own(-2, stepShape); m.position.set(s * side, step, z); leaves.push(m); }
    }
    root.add(new Mesh(room.still, stuff), ...skins, ...hands, ...leaves);
    if (board && room.screen) { const [x, y, z, w, h, tilt] = room.screen, dial = new Mesh(this.plane, d.add(new MeshBasicMaterial({ map: board.picture, toneMapped: false }))); dial.position.set(x, y, z); dial.scale.set(w, h, 1); dial.rotation.set((-tilt * Math.PI) / 180, Math.PI, 0, 'YXZ'); root.add(dial); }
    root.matrixAutoUpdate = false; this.root.add(root); const made: Helm = { root, kind, hands, leaves, skins, board, used: false }; this.all.push(made); return made;
  }
  begin() { for (const h of this.all) h.used = false; }
  /** Shows what is inside of one of them; false as long as the models are not there. `one`: its row for the shader, with the neon at 12. */
  put(held: Held, kind: number, shape: BufferGeometry | undefined, at: Lies, one: ArrayLike<number>, speed: number, [left, right]: Gates = [0, 0]): boolean {
    if (!shape || !this.body) return false;
    const { post } = held, h = this.made(kind, shape, post); h.used = true; frameOf(at, h.root.matrix); h.root.matrixWorldNeedsUpdate = true;
    for (const m of h.skins) (m.material as ShaderMaterial).uniforms.uNeon.value.set(one[12], one[13], one[14]);
    if (kind === RIDE.front) { h.hands[0].position.copy(held.hands.l); h.hands[1].position.copy(held.hands.r); } else if (h.hands[0]) { h.hands[0].position.set(post.wheel[0], post.wheel[1], post.wheel[2] - held.sat.pull); wheelTurn(post, held.wheel, h.hands[0].quaternion); }
    if (kind === RIDE.front) {
      const { half, z, side, out } = TRAM_DOOR, way = held.climb && (held.climb.from.x < 0 ? -1 : 1);
      for (const [i, m] of h.leaves.entries()) { const s = i < 4 ? (i < 2 ? -1 : 1) : i === 5 ? -1 : 1, open = Math.max(s === way ? held.door : 0, s > 0 ? left : right); if (i < 4) m.position.z = z + (i % 2 ? 1 : -1) * open * (half - 0.02); else if (i === 4) m.position.x = -gateAt(held.climb) * (TRAM_CAB.half * 2 - 0.06); else { m.visible = open > 0; m.position.x = s * (side - 0.24 + open * ((out - side) / 2 + 0.24)); } }
    } else for (const [i, m] of h.leaves.entries()) m.position.x = (i ? -1 : 1) * Math.max(held.door, left, right) * (HATCHES[kind - RIDE.taxi][0] - 0.02);
    h.board?.tell(speed, 1, Math.min(1, Math.abs(speed) / 14), 0); return true;
  }
  end() { for (const h of this.all) h.root.visible = h.used; }
}
