import { Color, DirectionalLight, FogExp2, HemisphereLight, Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, Scene, Vector3, Vector4, WebGLRenderTarget } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { PLATFORM, type Room, ROOMS } from '../under/area';
import { CLUB, inClub, OLD_TRAIN } from '../under/club';
import type { End } from '../under/doors';
import { phase } from '../under/escalator';
import { LINES, STATIONS } from '../under/net';
import type { View } from '../WorldSession';
import { clubTint, UnderClub } from './UnderClub';
import { hall } from './UnderHall';
import { LOOKS, tunnelLook, underLook } from './UnderLook';
import { posters } from './UnderPosters';
import { signs } from './UnderSigns';
import { UnderStuff } from './UnderStuff';
import { Disposer } from '@/game/arenas/kit';
import { arrives, HEADWAY, STAY, trainsNear } from '../under/trains';
import { UnderTrains } from './UnderTrains';

const SIGHT: Readonly<Record<QualityId, number>> = { LOW: 110, MEDIUM: 150, HIGH: 210, ULTRA: 260 };
/** Metres around the player with shadows. */
const SHADE = 14;
/** Where the lamp hangs above what it looks at, and the two directions across its light, which are those of its shadow map. */
const LAMP = new Vector3(-0.9, 5, 0.6), ACROSS = new Vector3(0, 1, 0).cross(LAMP).normalize(), UPWARD = LAMP.clone().normalize().cross(ACROSS);
const DARK = '#07080d', PALE = new Color('#dfe6ff');
const colourOf = (line: string) => LINES.find((l) => l.id === line)!.colour;

const away = (r: Room, x: number, z: number) => Math.hypot(Math.max(0, Math.abs((x - r.x) * r.dx + (z - r.z) * r.dz) - r.long), Math.max(0, Math.abs((z - r.z) * r.dx - (x - r.x) * r.dz) - r.wide));

/** The stations and tunnels below Berlin. Each of them is made when somebody comes near, and given back when they are gone. */
export class UnderView implements View {
  readonly world = new Scene();
  readonly sight = SIGHT;
  private readonly rooms = new Map<Room, Mesh>();
  private readonly time = { value: 0 };
  /** how far the steps of the moving stairs have gone on */
  private readonly step = { value: 0 };
  /** what the boards of each hall say */
  private readonly due = new Map<Room, { value: Vector4 }>();
  private readonly lamp = new DirectionalLight('#fff1dc', 1.5);
  private readonly air = new HemisphereLight('#c9d4f2', '#4a4354', 1.5);
  private readonly fog = new FogExp2(DARK, 0.011);
  private readonly tint = new Color();
  private readonly post = { ...defaultPost(), bloom: 0.55, threshold: 0.86, vignette: 0.36, grain: 0.02, exposure: 1.1, contrast: 1.08, saturation: 1.1 };
  private reach = 200;
  private readonly d = new Disposer(); private readonly room = { value: new Color(0.4, 0.45, 0.6) };
  readonly trains = new UnderTrains(this.d, this.time, this.room); private readonly stuff = new UnderStuff(this.d);

  constructor(private readonly gr: GameRenderer) {
    const { world, lamp } = this; world.background = new Color(DARK); world.fog = this.fog;
    Object.assign(lamp.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 0.1, far: 12 }); lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.03; lamp.shadow.radius = -1; // below 0: they thin out before the edge of the map (CityView)
    world.add(lamp, lamp.target, this.air, this.trains.group); this.quality(gr.quality);
  }
  /** what lies below the platform of one station, and is only seen from inside */
  private club: UnderClub | null = null;
  quality(q: QualityProfile) {
    this.club?.dispose(); this.club = null;
    const { lamp } = this; this.reach = SIGHT[q.id]; this.trains.quality(q.id); lamp.castShadow = q.shadow > 0;
    if (q.shadow && lamp.shadow.mapSize.x !== q.shadow) { lamp.shadow.mapSize.setScalar(q.shadow); lamp.shadow.map?.dispose(); lamp.shadow.map = null; }
  }
  // what can be seen is made of rooms, and not of the pieces that the ground is made of
  add() {}
  remove() {}

  /** what is made ready for somebody who is still on their way down */
  private readonly ready = new WeakSet<Object3D>();
  private busy = false;
  /** Makes what will be seen from the stairs there, one room in a picture, and beside the pictures its shaders and those of whoever comes down, one after the other. */
  prepare(to: End, lens: PerspectiveCamera, who: readonly Object3D[]) { this.trains.load(); this.stuff.load(); this.near(to.x, to.y - 5, to.z); if (!this.busy) void this.warm(lens, who); }
  private async warm(lens: PerspectiveCamera, who: readonly Object3D[]) {
    const { gr, gr: { gl }, ready } = this, fresh: Object3D[] = [...this.rooms.values()].filter((m) => !ready.has(m)); fresh.push(...who.filter((o) => !ready.has(o))); const { trains } = this; if (trains.here && !ready.has(trains.group)) fresh.push(trains.group); for (const m of this.rooms.values()) if (m.children.length && !ready.has(m.children[0])) fresh.push(...m.children); if (!fresh.length) return;
    // it is not drawn straight onto the screen, and other colours need other programs
    this.busy = true; const target = new WebGLRenderTarget(1, 1);
    for (const o of fresh) { if (!this.world.children.length) break; ready.add(o); const old = gl.getRenderTarget(); gl.setRenderTarget(target); const done = gr.prepare(o, lens, this.world); gl.setRenderTarget(old); await done; }
    target.dispose(); this.busy = false;
  }
  /** Has the shaders of something made beside the pictures. It is not drawn straight onto the screen, and other colours need other programs. */
  private async make(o: Object3D) { if (!this.lens) return; const { gr, gr: { gl } } = this, target = new WebGLRenderTarget(1, 1), old = gl.getRenderTarget(); gl.setRenderTarget(target); const done = gr.prepare(o, this.lens, this.world); gl.setRenderTarget(old); await done; target.dispose(); }
  private lens: PerspectiveCamera | null = null;
  /** The light of the place on whoever is in it, as the city has it for its streets. */
  readonly glow = this.room.value;
  /** the player is in one of the trains: there it is bright, wherever that is */
  aboard = false; private bright = 0;
  private board(r: Room) { const due = { value: new Vector4() }; if (r.id) { const { stops } = LINES.find((l) => l.id === r.line)!; [due.value.z, due.value.w] = [stops[stops.length - 1], stops[0]].map((id) => STATIONS.findIndex((s) => s.id === id)); this.due.set(r, due); } return due; }
  private near(x: number, y: number, z: number) {
    for (const [r, m] of this.rooms) if (away(r, x, z) > this.reach + 40) { m.removeFromParent(); m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); this.rooms.delete(r); this.due.delete(r); }
    for (const [r, m] of this.rooms) this.stuff.dress(m, r);
    // the club is made ready while somebody is still above it
    if (!this.club && away(CLUB, x, z) < 40) { const club = this.club = new UnderClub(this.time, this.gr.quality.id); this.world.add(club.group); club.group.visible = true; void this.make(club.group); club.group.visible = false; }
    this.club?.seat(this.stuff.benches);
    // the nearest one first, one in a picture
    let best: Room | null = null, least = this.reach;
    for (const r of ROOMS) { const d = away(r, x, z) + (Math.abs(r.floor - y) > 6 ? 60 : 0); if (d < least && !this.rooms.has(r)) { least = d; best = r; } }
    if (!best) return;
    const look = best.id ? LOOKS[best.id] : tunnelLook(colourOf(best.line)), m = new Mesh(hall(best, STATIONS.findIndex((s) => s.id === best.id)), underLook(look, !best.id, this.time, signs(), posters(), this.board(best), { hall: { value: new Vector4(best.x, best.z, best.dx, best.dz) }, foot: { value: best.floor + PLATFORM.high }, step: this.step })); m.receiveShadow = true; m.userData.layer = true; this.rooms.set(best, m); this.world.add(m);
  }
  draw(lens: PerspectiveCamera, x: number, y: number, z: number, _floor: number, time: number, dt: number, post?: (own: PostParams) => PostParams) {
    const { gr, lamp, air } = this; this.lens = lens; this.time.value = time % 3600; this.step.value = phase(time, true); this.near(x, y, z); this.trains.load(); this.stuff.load(); this.stuff.play(time); for (const [{ line, id }, { value }] of this.due) { const [a, b] = ([0, 1] as const).map((back) => { const s = arrives(line, id!, back, time); return s > HEADWAY - STAY ? -1 : s; }); value.x = a; value.y = b; }
    const inside = inClub(x, y, z); if (this.club) this.club.group.visible = inside; for (const m of this.rooms.values()) m.visible = !inside;
    this.trains.show(inside ? [OLD_TRAIN] : trainsNear(time, x, y, z, this.reach + 20), lens.position); this.bright += (Number(this.aboard) - this.bright) * (1 - Math.exp(-dt * 4));
    // the light of the place falls on whoever is in it
    let here: Room | null = null, d = Infinity; for (const r of this.rooms.keys()) { const a = away(r, x, z) + Math.abs(r.floor - y) * 0.2; if (a < d) { d = a; here = r; } }
    if (inside) { this.glow.lerp(clubTint(this.tint, time), 1 - Math.exp(-dt * 6)); air.color.lerp(this.tint.lerp(PALE, 0.3), 1 - Math.exp(-dt * 6)); lamp.intensity += (0.7 - lamp.intensity) * (1 - Math.exp(-dt * 4)); }
    else if (here) { this.tint.set(here.id ? LOOKS[here.id].glow : colourOf(here.line)); this.glow.lerp(this.tint, 1 - Math.exp(-dt * 3)); air.color.lerp(this.tint.lerp(PALE, 0.62 + 0.3 * this.bright), 1 - Math.exp(-dt * 2)); const want = here.id || this.aboard ? 1.5 : 0.75; lamp.intensity += (want - lamp.intensity) * (1 - Math.exp(-dt * 2)); }
    // by whole points of its map, as the moon above (CityView): with any other step the edges of the shadows swim while somebody walks
    const point = (2 * SHADE) / lamp.shadow.mapSize.x, rest = (axis: Vector3) => { const v = x * axis.x + y * axis.y + z * axis.z; return Math.round(v / point) * point - v; };
    lamp.target.position.set(x, y, z).addScaledVector(ACROSS, rest(ACROSS)).addScaledVector(UPWARD, rest(UPWARD)); lamp.position.copy(lamp.target.position).add(LAMP);
    if (lens.aspect !== gr.aspect || lens.far !== this.reach + 60) { lens.aspect = gr.aspect; lens.far = this.reach + 60; lens.updateProjectionMatrix(); }
    gr.beginFrame(); gr.render(this.world, lens, post ? post(this.post) : this.post, time);
  }
  dispose() { this.club?.dispose(); this.d.dispose(); for (const m of this.rooms.values()) { m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); } this.rooms.clear(); this.lamp.dispose(); this.world.clear(); }
}
