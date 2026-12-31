import { BufferAttribute, BufferGeometry, type Camera, Euler, Group, InstancedMesh, type Material, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three';
import type { Kit, Piece } from './SiteKit';
import { type Bay, BAY, DEEP, GAP, LEVEL } from './Wrap';

/** How far below its first floor the wooden feet reach, and how many fields and floors are shown fine or plain together. */
const LOW = 0.14, FIELDS = 4, FLOORS = 3;
type Name = 'frame' | 'post' | 'foot' | 'bay' | 'brace' | 'brace2' | 'ladder' | 'spot' | 'net' | 'lite' | 'veil';
/** From near everything is there down to the couplings, from further away `lite` and `veil` stand for it: a large building has more than a thousand fields. */
const FINE: readonly Name[] = ['frame', 'post', 'foot', 'bay', 'brace', 'brace2', 'ladder', 'spot', 'net'], PLAIN: readonly Name[] = ['lite', 'veil'];
interface Part { at: Vector3; near: boolean; all: Map<Name, Matrix4[]> }

/** One field of one floor as plain bars and a plank, painted like the pieces it stands for. */
function lite({ pieces }: Kit): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], what: number[] = [];
  // the middle of the largest face of the piece it stands for that is of metal, or of wood and looks up
  const paint = (p: Piece, metal: boolean) => {
    const { position: q, normal: o, uv: t, aWhat: w } = p.shape.attributes, idx = p.shape.index!, a = new Vector3(), b = new Vector3(), c = new Vector3(); let best = [0, 0, 0, 0], most = 0;
    for (let i = 0; i < idx.count; i += 3) { const v = [0, 1, 2].map((k) => idx.getX(i + k)); if (w.getY(v[0]) > 0.4 !== metal || (!metal && o.getY(v[0]) < 0.9)) continue; [a, b, c].forEach((e, k) => e.fromBufferAttribute(q, v[k])); const size = b.sub(a).cross(c.sub(a)).length(), mid = (get: (k: number) => number) => (get(v[0]) + get(v[1]) + get(v[2])) / 3; if (size > most) { most = size; best = [mid((k) => t.getX(k)), mid((k) => t.getY(k)), w.getX(v[0]), w.getY(v[0])]; } }
    return best;
  }, metal = paint(pieces.get('frame')!, true), wood = paint(pieces.get('bay')!, false);
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, [u, v, glow, shine]: number[]) => { for (const [axis, side] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1], a = (axis + 1) % 3, b = (axis + 2) % 3; if ((hi[a] - lo[a]) * (hi[b] - lo[b]) < 0.004) continue; // the ends of a bar
    const at = (i: number, j: number) => { const p = [0, 0, 0]; p[axis] = side > 0 ? hi[axis] : lo[axis]; p[a] = i ? hi[a] : lo[a]; p[b] = j ? hi[b] : lo[b]; return p; }, n = [0, 0, 0]; n[axis] = side;
    for (const [i, j] of side > 0 ? [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] : [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { pos.push(...at(i, j)); nor.push(...n); uv.push(u, v); what.push(glow, shine); }
  } };
  const t = 0.025, front = GAP + DEEP; for (const z of [GAP, front]) box(-t, 0, z - t, t, LEVEL, z + t, metal); for (const y of [0.55, 1.05]) box(0, y - t, front - t, BAY, y + t, front + t, metal);
  box(0, LEVEL - 0.1, GAP + 0.03, BAY, LEVEL - 0.04, front - 0.03, wood); box(0, LEVEL - 0.04, front - 0.05, BAY, LEVEL + 0.12, front - 0.02, wood);
  const g = new BufferGeometry(); for (const [name, list, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aWhat', what, 2]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), n)); return g;
}

/** The scaffold of one site, however large: what is near is fine, everything else is plain. Places are those of its group. */
export class Scaffold {
  readonly group = new Group(); /** where a floodlight hangs, and the middle of every field of a floor in front of the wall, with the direction it looks to */
  readonly spots: { at: Vector3; turn: number }[] = []; readonly fields: { at: Vector3; turn: number }[] = [];
  private readonly parts: Part[] = []; private readonly made = new Map<Name, InstancedMesh>(); private readonly eye = new Vector3(0, 0, 1e4);

  /** `far`: metres from the eye up to which it is fine. */
  constructor(bays: readonly Bay[], kit: Kit, look: Record<Piece['sheet'], Material>, net: Material, private readonly far: number, shadow: boolean) {
    let run = 0; const open = new Map<number, Part>();
    bays.forEach((b, i) => {
      const before = bays[i - 1], first = !before || before.end; run = first ? 0 : run + 1; if (run % FIELDS === 0) open.clear();
      const base = new Matrix4().compose(new Vector3(b.x, b.low + LOW, b.z), new Quaternion().setFromEuler(new Euler(0, b.turn, 0)), new Vector3(1, 1, 1)), wide = b.wide / BAY;
      for (let l = 0; l < b.levels; l++) {
        const k = Math.floor(l / FLOORS); let part = open.get(k); if (!part) { part = { at: new Vector3(b.wide * Math.min(FIELDS, 3) / 2, (k + 0.5) * FLOORS * LEVEL, 1).applyMatrix4(base), near: false, all: new Map() }; open.set(k, part); this.parts.push(part); }
        const put = (name: Name, x: number, y: number, z: number, k = 1, yaw = 0, tilt = 0) => { const m = new Matrix4().compose(new Vector3(x, l * LEVEL + y, z), new Quaternion().setFromEuler(new Euler(tilt, yaw, 0, 'YXZ')), new Vector3(k, 1, 1)).premultiply(base), list = part.all.get(name); if (list) list.push(m); else part.all.set(name, [m]); return m; };
        const at = (x: number, y: number, z: number) => new Vector3(x, l * LEVEL + y, z).applyMatrix4(base), top = l === b.levels - 1;
        for (const x of b.end ? [0, b.wide] : [0]) { put('frame', x, 0, 0); if (top) put('post', x, LEVEL, 0); if (!l) put('foot', x, -LOW, 0); }
        put('bay', 0, 0, 0, wide); put('lite', 0, 0, 0, wide); if ((run + l) % 2 === 0) put(l % 2 ? 'brace2' : 'brace', 0, 0, 0, wide); this.fields.push({ at: at(b.wide / 2, LEVEL - 0.7, 0.1), turn: b.turn });
        if (run % 9 === (l % 2 ? 1 : 2)) put('ladder', b.wide / 2, 0, l % 2 ? GAP * 2 + DEEP : 0, 1, l % 2 ? Math.PI : 0);
        if ((run + l * 2) % 5 === 1) { put('spot', b.wide / 2, LEVEL - 0.24, GAP + DEEP + 0.12, 1, 0, 0.45); this.spots.push({ at: at(b.wide / 2, LEVEL - 0.26, GAP + DEEP + 0.2), turn: b.turn }); }
        if (l && (run + l) % 3 === 0) { put('net', b.wide / 2, LEVEL / 2 + 0.05, GAP + DEEP + 0.12, wide); put('veil', b.wide / 2, LEVEL / 2 + 0.05, GAP + DEEP + 0.12, wide); }
      }
    });
    const most = (n: Name) => this.parts.reduce((a, p) => a + (p.all.get(n)?.length ?? 0), 0), soft = new PlaneGeometry(BAY, LEVEL, 16, 10), flat = new PlaneGeometry(BAY, LEVEL);
    for (const n of [...FINE, ...PLAIN]) {
      const count = most(n); if (!count) continue; const cloth = n === 'net' || n === 'veil', p = kit.pieces.get(n), m = new InstancedMesh(n === 'net' ? soft : n === 'veil' ? flat : n === 'lite' ? lite(kit) : p!.shape, cloth ? net : look[p?.sheet ?? 'own'], count);
      m.name = n; m.castShadow = m.receiveShadow = shadow && !cloth; if (cloth) m.renderOrder = 1; m.onBeforeRender = (_r, _s, camera: Camera) => { this.eye.setFromMatrixPosition(camera.matrixWorld); }; this.made.set(n, m); this.group.add(m);
    }
    this.fill();
  }
  /** Once per picture: shows fine what has come near since. */
  see() {
    const eye = this.group.worldToLocal(this.eye.clone()); let other = false;
    // what is on the edge does not go back and forth
    for (const p of this.parts) { const near = p.at.distanceTo(eye) < this.far + (p.near ? 4 : 0); if (near !== p.near) { p.near = near; other = true; } }
    if (other) this.fill();
  }
  private fill() {
    for (const [name, m] of this.made) { const fine = FINE.includes(name); let n = 0; for (const p of this.parts) if (p.near === fine) for (const a of p.all.get(name) ?? []) m.setMatrixAt(n++, a); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (n) m.computeBoundingSphere(); }
  }
}
