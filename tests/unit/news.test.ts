import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CameraDirector } from '@/game/cinematic/CameraDirector';
import { newsFilm, type Front, type Stand, standBefore } from '@/world/cinema/news';
import { readCity } from '@/world/city/City';
import { SIGN } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { Ground } from '@/world/core/Ground';
import { PLACES } from '@/world/guide/fests';
import { nearMemorial } from '@/world/fight/spot';
import { Hangings } from '@/world/view/city/SignsPlace';
import { cameraman } from '@/world/view/press';

const DIR = 'public/assets/world/', g = new Ground(); let walls: Front[] = [], stands: { wall: Front; stand: Stand | null }[] = [];
beforeAll(() => {
  const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, hung = new Hangings();
  for (const [key, f] of Object.entries(chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn); g.add(c); hung.add(c, key); }
  walls = [...hung.all()].filter((h) => h.type === SIGN.wall); stands = walls.map((wall) => ({ wall, stand: standBefore(g, [wall], wall.x, wall.z) }));
}, 60_000);
const place = ({ spot: { x, y, z, yaw } }: Stand, u: number, h: number, v: number) => [x + Math.cos(yaw) * u + Math.sin(yaw) * v, y + h, z - Math.sin(yaw) * u + Math.cos(yaw) * v] as const;

describe('the film about the news', () => {
  it('finds a place before most walls of the city, and before several around Alexanderplatz', () => {
    expect(walls.length).toBeGreaterThan(300); expect(stands.filter((s) => s.stand).length / walls.length).toBeGreaterThan(0.5);
    const alex = PLACES.find((p) => p.id === 'alex')!; expect(stands.filter((s) => s.stand && Math.hypot(s.wall.x - alex.x, s.wall.z - alex.z) < 150).length).toBeGreaterThan(3);
  });
  it('stands on the ground, looks at the wall, and the camera is never in a wall', () => {
    const wrong: string[] = [], a = new Vector3();
    for (const { wall, stand } of stands) { if (!stand) continue; const { spot } = stand; expect(Math.abs(g.height(spot.x, spot.z)! - spot.y)).toBeLessThan(0.01); expect(nearMemorial(spot.x, spot.z)).toBe(false);
      const [x, , z] = place(stand, 0, 0, -stand.ahead); expect(Math.hypot(x - wall.x, z - wall.z)).toBeLessThan(0.05);
      for (const shape of [16 / 9, 9 / 19.5]) for (const c of newsFilm(stand).plan.beats[0].cues) { if (c.do !== 'camera' || !c.to) continue; for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        const narrow = (q: typeof c.to & object) => (shape < 1 ? { ...q, ...q.up, up: undefined } : q), m = (p: number, q: number) => p + (q - p) * k, s = narrow(c.shot!), t = narrow(c.to), d = new CameraDirector({ at: [m(s.at[0], t.at[0]), m(s.at[1], t.at[1]), m(s.at[2], t.at[2])], yaw: m(s.yaw, t.yaw), pitch: m(s.pitch, t.pitch), wide: m(s.wide, t.wide), high: m(s.high, t.high), fov: m(s.fov, t.fov) }); d.update(shape, 0);
        const { position: p } = d.cam, at = place(stand, p.x, p.y, p.z); if (!g.clear(...at, 0.2)) wrong.push(`${wall.x.toFixed(0)}/${wall.z.toFixed(0)} ${c.at} ${k} ${p.toArray().map((v) => v.toFixed(1)).join(' ')}`);
        // where both are to be seen the head is in the picture, and so is the upper edge of the wall
        if (c.at === 0 || c.at > 13 || (c.at === 4.4 && k === 0)) { a.set(0, 1.6, 0).project(d.cam); if (Math.abs(a.x) > 0.97 || a.y < -0.99 || a.y > 0.9 || a.z > 1) wrong.push(`head ${wall.x.toFixed(0)}/${wall.z.toFixed(0)} ${shape.toFixed(1)} ${c.at} ${k} ${a.x.toFixed(2)} ${a.y.toFixed(2)}`); a.set(0, stand.up + stand.high / 2, -stand.ahead).project(d.cam); if (Math.abs(a.x) > 0.97 || a.y > 1) wrong.push(`wall ${wall.x.toFixed(0)}/${wall.z.toFixed(0)} ${shape.toFixed(1)} ${c.at} ${k} ${a.x.toFixed(2)} ${a.y.toFixed(2)}`); }
      } } }
    expect(wrong.length, wrong.slice(0, 12).join('\n')).toBe(0);
  });
});
describe('the camera of the press', () => {
  const lens = new PerspectiveCamera();
  it('sees the face from the front where there is room', () => { const aim = cameraman({ sweep: (...a: number[]) => a[6], height: () => 0 } as never, () => ({ x: 10, y: 1.6, z: 5, heading: 0, far: 1 }))(0); expect(aim.eye[2]).toBeGreaterThan(6.5); lens.position.set(...aim.eye); expect(lens.position.distanceTo(new Vector3(10, 1.6, 5))).toBeCloseTo(2.25, 1); });
  it('goes to another side when a wall is there, stays on it, and comes closer when there is none', () => {
    let shut = (dx: number, dz: number) => dz > 0.2 && dx > 0; const room = (...a: number[]) => (shut(a[3], a[5]) ? 0.4 : a[6]), aim = cameraman({ sweep: room, height: () => 0 } as never, () => ({ x: 0, y: 1.6, z: 0, heading: 0, far: 1 })), one = aim(0); expect(one.eye[0]).toBeLessThan(0);
    shut = () => false; expect(aim(0.1).eye[0], 'the picture does not jump back').toBeLessThan(0); shut = () => true; expect(Math.hypot(aim(0.2).eye[0], aim(0.2).eye[2])).toBeCloseTo(0.9, 1);
  });
  it('before every wall it stands in the free', () => { for (const { stand } of stands) { if (!stand) continue; const { x, y, z, yaw } = stand.spot, aim = cameraman(g, () => ({ x, y: y + 1.6, z, heading: yaw + Math.PI, far: 1 })); for (const t of [0, 4, 11]) expect(g.clear(...aim(t).eye, 0.15)).toBe(true); } });
});
