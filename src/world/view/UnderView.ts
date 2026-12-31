import { Color, DirectionalLight, FogExp2, HemisphereLight, Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, Scene, WebGLRenderTarget } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { type Room, ROOMS } from '../under/area';
import type { End } from '../under/doors';
import { LINES, STATIONS } from '../under/net';
import type { View } from '../WorldSession';
import { hall } from './UnderHall';
import { LOOKS, tunnelLook, underLook } from './UnderLook';
import { signs } from './UnderSigns';

const SIGHT: Readonly<Record<QualityId, number>> = { LOW: 110, MEDIUM: 150, HIGH: 210, ULTRA: 260 };
/** Metres around the player with shadows. */
const SHADE = 14;
const DARK = '#07080d';
const colourOf = (line: string) => LINES.find((l) => l.id === line)!.colour;

const away = (r: Room, x: number, z: number) => Math.hypot(Math.max(0, Math.abs((x - r.x) * r.dx + (z - r.z) * r.dz) - r.long), Math.max(0, Math.abs((z - r.z) * r.dx - (x - r.x) * r.dz) - r.wide));

/** The stations and tunnels below Berlin. Each of them is made when somebody comes near, and given back when they are gone. */
export class UnderView implements View {
  readonly world = new Scene();
  readonly sight = SIGHT;
  private readonly rooms = new Map<Room, Mesh>();
  private readonly time = { value: 0 };
  private readonly lamp = new DirectionalLight('#fff1dc', 1.5);
  private readonly air = new HemisphereLight('#c9d4f2', '#4a4354', 1.5);
  private readonly fog = new FogExp2(DARK, 0.011);
  private readonly tint = new Color();
  private readonly post = { ...defaultPost(), bloom: 0.55, threshold: 0.86, vignette: 0.36, grain: 0.02, exposure: 1.1, contrast: 1.08, saturation: 1.1 };
  private reach = 200;

  constructor(private readonly gr: GameRenderer) {
    const { world, lamp } = this; world.background = new Color(DARK); world.fog = this.fog;
    Object.assign(lamp.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 0.1, far: 12 }); lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.03;
    world.add(lamp, lamp.target, this.air); this.quality(gr.quality);
  }
  quality(q: QualityProfile) {
    const { lamp } = this; this.reach = SIGHT[q.id]; lamp.castShadow = q.shadow > 0;
    if (q.shadow && lamp.shadow.mapSize.x !== q.shadow) { lamp.shadow.mapSize.setScalar(q.shadow); lamp.shadow.map?.dispose(); lamp.shadow.map = null; }
  }
  // what can be seen is made of rooms, and not of the pieces that the ground is made of
  add() {}
  remove() {}

  /** what is made ready for somebody who is still on their way down */
  private readonly ready = new WeakSet<Object3D>();
  private busy = false;
  /** Makes what will be seen from the stairs there, one room in a picture, and beside the pictures its shaders and those of whoever comes down, one after the other. */
  prepare(to: End, lens: PerspectiveCamera, who: Object3D) { this.near(to.x, to.y - 5, to.z); if (!this.busy) void this.warm(lens, who); }
  private async warm(lens: PerspectiveCamera, who: Object3D) {
    const { gr, gr: { gl }, ready } = this, fresh: Object3D[] = [...this.rooms.values()].filter((m) => !ready.has(m)); if (!ready.has(who)) fresh.push(who); if (!fresh.length) return;
    // it is not drawn straight onto the screen, and other colours need other programs
    this.busy = true; const target = new WebGLRenderTarget(1, 1);
    for (const o of fresh) { if (!this.world.children.length) break; ready.add(o); const old = gl.getRenderTarget(); gl.setRenderTarget(target); const done = gr.prepare(o, lens, this.world); gl.setRenderTarget(old); await done; }
    target.dispose(); this.busy = false;
  }
  /** The light of the place on whoever is in it, as the city has it for its streets. */
  readonly glow = new Color(0.4, 0.45, 0.6);
  private near(x: number, y: number, z: number) {
    for (const [r, m] of this.rooms) if (away(r, x, z) > this.reach + 40) { m.removeFromParent(); m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); this.rooms.delete(r); }
    // the nearest one first, one in a picture
    let best: Room | null = null, least = this.reach;
    for (const r of ROOMS) { const d = away(r, x, z) + (Math.abs(r.floor - y) > 6 ? 60 : 0); if (d < least && !this.rooms.has(r)) { least = d; best = r; } }
    if (!best) return;
    const look = best.id ? LOOKS[best.id] : tunnelLook(colourOf(best.line)), m = new Mesh(hall(best, STATIONS.findIndex((s) => s.id === best.id)), underLook(look, !best.id, this.time, signs())); m.receiveShadow = true; m.userData.layer = true; this.rooms.set(best, m); this.world.add(m);
  }
  draw(lens: PerspectiveCamera, x: number, y: number, z: number, _floor: number, time: number, dt: number, post?: (own: PostParams) => PostParams) {
    const { gr, lamp, air } = this; this.time.value = time % 3600; this.near(x, y, z);
    // the light of the place falls on whoever is in it
    let here: Room | null = null, d = Infinity; for (const r of this.rooms.keys()) { const a = away(r, x, z) + Math.abs(r.floor - y) * 0.2; if (a < d) { d = a; here = r; } }
    if (here) { this.tint.set(here.id ? LOOKS[here.id].glow : colourOf(here.line)); this.glow.lerp(this.tint, 1 - Math.exp(-dt * 3)); air.color.lerp(this.tint.lerp(new Color('#dfe6ff'), 0.62), 1 - Math.exp(-dt * 2)); const want = here.id ? 1.5 : 0.75; lamp.intensity += (want - lamp.intensity) * (1 - Math.exp(-dt * 2)); }
    lamp.target.position.set(x, y, z); lamp.position.set(x - 0.9, y + 5, z + 0.6);
    if (lens.aspect !== gr.aspect || lens.far !== this.reach + 60) { lens.aspect = gr.aspect; lens.far = this.reach + 60; lens.updateProjectionMatrix(); }
    gr.beginFrame(); gr.render(this.world, lens, post ? post(this.post) : this.post, time);
  }
  dispose() { for (const m of this.rooms.values()) { m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); } this.rooms.clear(); this.lamp.dispose(); this.world.clear(); }
}
