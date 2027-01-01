import { Matrix4, PlaneGeometry, type Texture, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { type Copies, copies } from './LifeShape';
import type { Shared } from './shared';
import { digitCell, HOLO, holoLook, HOLOS, placeOf } from './WorkerLook';

export type Hue = readonly [number, number, number];
const FLAT = new Matrix4().makeRotationX(-Math.PI / 2);

/** Everything around the robots and the drones that is only light: one quad for each, all of them in one go. */
export class HoloQuads {
  protected readonly holos: Copies; protected n = 0;
  protected readonly one = new Matrix4(); protected readonly two = new Matrix4(); protected readonly base = new Matrix4();
  /** `letters`: the sheet from which the cells of a quad with writing are. */
  constructor(s: Shared, d: Disposer, letters: Texture, private readonly most: number) { this.holos = copies(d.add(new PlaneGeometry()), holoLook(s, d, letters), most, HOLOS); this.holos.mesh.renderOrder = 14; }
  /** Everything of light is there: on with it. */
  shown() { this.holos.show(this.n); }
  protected put(m: Matrix4, kind: number, hue: Hue, strength: number, { own = 0, goes = 0, long = 1, cell }: { own?: number; goes?: number; long?: number; cell?: readonly [number, number, number, number] } = {}) {
    if (strength <= 0.01 || this.n === this.most) return; const e = m.elements, { data } = this.holos, o = this.n++ * HOLOS.length * 4; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = e[c * 4 + r];
    data.set([hue[0], hue[1], hue[2], strength, kind, own, goes, long], o + 12); data.set(cell ?? [0, 0, 1, 1], o + 20);
  }
  /** A quad in the metres of `base`: its middle, its size, and how it is turned. */
  protected at(base: Matrix4, x: number, y: number, z: number, w: number, h: number, yaw = 0, pitch = 0, roll = 0): Matrix4 {
    const { one, two } = this; one.copy(base).multiply(two.makeTranslation(x, y, z)); if (yaw) one.multiply(two.makeRotationY(yaw)); if (pitch) one.multiply(two.makeRotationX(pitch)); if (roll) one.multiply(two.makeRotationZ(roll)); return one.multiply(two.makeScale(w, h, 1));
  }
  protected lay(base: Matrix4, y: number, size: number, x = 0, z = 0): Matrix4 { return this.one.copy(base).multiply(this.two.makeTranslation(x, y, z)).multiply(FLAT).multiply(this.two.makeScale(size, size, 1)); }
  protected number(base: Matrix4, n: number, digits: number, x: number, y: number, z: number, h: number, hue: Hue, k: number, yaw = 0) {
    const w = h * 0.6; for (let i = 0; i < digits; i++) { const v = Math.floor(n / 10 ** (digits - 1 - i)) % 10; if (!v && i < digits - 1 && n < 10 ** (digits - 1 - i)) continue; const u = (i - (digits - 1) / 2) * w; this.put(this.at(base, x + u * Math.cos(yaw), y, z - u * Math.sin(yaw), w, h, yaw), HOLO.text, hue, k, { cell: placeOf(digitCell(v)), own: i }); }
  }
  /** A quad from one place to another that always shows its broad side. */
  protected span(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, eye: { x: number; y: number; z: number }): Matrix4 {
    const y = new Vector3(bx - ax, by - ay, bz - az), x = new Vector3(eye.x - ax, eye.y - ay, eye.z - az).cross(y).normalize().multiplyScalar(-w), z = new Vector3().crossVectors(x, y).normalize(); return this.one.makeBasis(x, y, z).setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  }
}
