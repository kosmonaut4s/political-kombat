import { CanvasTexture, Color, DirectionalLight, FogExp2, HemisphereLight, Mesh, type MeshStandardMaterial, type PerspectiveCamera, Scene, SRGBColorSpace } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { defaultPost, type PostParams } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { type Room, ROOMS } from '../under/area';
import { LINES, STATIONS } from '../under/net';
import type { View } from '../WorldSession';
import { hall, SIGN } from './UnderHall';
import { LOOKS, tunnelLook, underLook } from './UnderLook';

const SIGHT: Readonly<Record<QualityId, number>> = { LOW: 110, MEDIUM: 150, HIGH: 210, ULTRA: 260 };
/** Metres around the player with shadows. */
const SHADE = 14;
const DARK = '#07080d';
const colourOf = (line: string) => LINES.find((l) => l.id === line)!.colour;

/** All names, white on dark, with a bar in the colour of each line that stops there. */
function names(): CanvasTexture {
  const c = document.createElement('canvas'), W = 2048, H = 1024; c.width = W; c.height = H; const g = c.getContext('2d')!, h = H / SIGN.rows; g.fillStyle = '#0a1230'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'center';
  STATIONS.forEach(({ id, name }, i) => {
    const x = i >= SIGN.rows ? W / 2 : 0, y = (i % SIGN.rows) * h, lines = LINES.filter((l) => (l.stops as readonly string[]).includes(id));
    lines.forEach(({ colour, id: line }, k) => { g.fillStyle = colour; g.fillRect(x + 18 + k * 112, y + h * 0.2, 100, h * 0.6); g.fillStyle = '#fff'; g.font = `800 ${h * 0.42}px system-ui, sans-serif`; g.fillText(line, x + 68 + k * 112, y + h * 0.52); });
    const from = x + 30 + lines.length * 112, room = x + W / 2 - 24 - from; g.fillStyle = '#fff'; g.font = `700 ${h * 0.56}px system-ui, sans-serif`; g.fillText(name, from + room / 2, y + h * 0.53, room);
    g.fillStyle = colourOf(lines[0].id); g.fillRect(x, y + h - 5, W / 2, 5);
  });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
const away = (r: Room, x: number, z: number) => Math.hypot(Math.max(0, Math.abs((x - r.x) * r.dx + (z - r.z) * r.dz) - r.long), Math.max(0, Math.abs((z - r.z) * r.dx - (x - r.x) * r.dz) - r.wide));

/** The stations and tunnels below Berlin. Each of them is made when somebody comes near, and given back when they are gone. */
export class UnderView implements View {
  readonly world = new Scene();
  readonly sight = SIGHT;
  private readonly rooms = new Map<Room, Mesh>();
  private readonly time = { value: 0 };
  private readonly signs = names();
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
    const { lamp } = this; this.reach = SIGHT[q.id]; lamp.castShadow = q.shadow > 0; this.signs.anisotropy = q.anisotropy; this.signs.needsUpdate = true;
    if (q.shadow && lamp.shadow.mapSize.x !== q.shadow) { lamp.shadow.mapSize.setScalar(q.shadow); lamp.shadow.map?.dispose(); lamp.shadow.map = null; }
  }
  // what can be seen is made of rooms, and not of the pieces that the ground is made of
  add() {}
  remove() {}

  private near(x: number, y: number, z: number) {
    for (const [r, m] of this.rooms) if (away(r, x, z) > this.reach + 40) { m.removeFromParent(); m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); this.rooms.delete(r); }
    // the nearest one first, one in a picture
    let best: Room | null = null, least = this.reach;
    for (const r of ROOMS) { const d = away(r, x, z) + (Math.abs(r.floor - y) > 6 ? 60 : 0); if (d < least && !this.rooms.has(r)) { least = d; best = r; } }
    if (!best) return;
    const look = best.id ? LOOKS[best.id] : tunnelLook(colourOf(best.line)), m = new Mesh(hall(best, STATIONS.findIndex((s) => s.id === best.id)), underLook(look, !best.id, this.time, this.signs)); m.receiveShadow = true; m.userData.layer = true; this.rooms.set(best, m); this.world.add(m);
  }
  draw(lens: PerspectiveCamera, x: number, y: number, z: number, _floor: number, time: number, dt: number, post?: (own: PostParams) => PostParams) {
    const { gr, lamp, air } = this; this.time.value = time % 3600; this.near(x, y, z);
    // the light of the place falls on whoever is in it
    let here: Room | null = null, d = Infinity; for (const r of this.rooms.keys()) { const a = away(r, x, z) + Math.abs(r.floor - y) * 0.2; if (a < d) { d = a; here = r; } }
    if (here) { this.tint.set(here.id ? LOOKS[here.id].glow : colourOf(here.line)); air.color.lerp(this.tint.lerp(new Color('#dfe6ff'), 0.62), 1 - Math.exp(-dt * 2)); const want = here.id ? 1.5 : 0.75; lamp.intensity += (want - lamp.intensity) * (1 - Math.exp(-dt * 2)); }
    lamp.target.position.set(x, y, z); lamp.position.set(x - 0.9, y + 5, z + 0.6);
    if (lens.aspect !== gr.aspect || lens.far !== this.reach + 60) { lens.aspect = gr.aspect; lens.far = this.reach + 60; lens.updateProjectionMatrix(); }
    gr.beginFrame(); gr.render(this.world, lens, post ? post(this.post) : this.post, time);
  }
  dispose() { for (const m of this.rooms.values()) { m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); } this.rooms.clear(); this.signs.dispose(); this.lamp.dispose(); this.world.clear(); }
}
