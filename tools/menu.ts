/** Development tool: runs the stage of the menu and of the story in fixed steps, without the app around it, and prints film strips. */
import { Vector3 } from 'three';
import { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId } from '@/game/rendering/quality';
import { loadMotion } from '@/game/animation/motion';
import { Performer } from '@/game/cinematic/Performer';
import { Theatre } from '@/game/cinematic/Theatre';
import type { Framing, Room } from '@/game/cinematic/CameraDirector';
import { MenuStage, type Mood } from '@/game/cinematic/MenuStage';
import type { ArenaId } from '@/game/arenas/types';

interface Strip {
  w: number; h: number; cols: number; quality?: QualityId;
  /** seconds before the first picture, between two and the number of them */
  skip?: number; every: number; count: number;
  crop?: [number, number, number, number];
}
interface Walk extends Strip { ids: string[]; cam: Framing; /** orders per figure: [seconds, what, ...] */ plan: Record<string, [number, string, ...unknown[]][]>; at: Record<string, [number, number, number]> }

const canvas = document.getElementById('c') as HTMLCanvasElement;
const gr = new GameRenderer(canvas);
const STEP = 1 / 60;

function size(o: Strip) { canvas.style.width = `${o.w}px`; canvas.style.height = `${o.h}px`; if (o.quality && gr.setting !== o.quality) gr.setQuality(o.quality); gr.resize(true); }
export async function shoot(o: Strip, step: (dt: number) => void, draw: () => void, label: () => string) {
  const c = o.crop ?? [0, 0, o.w, o.h], sheet = document.createElement('canvas'), rows = Math.ceil(o.count / o.cols);
  sheet.width = o.cols * c[2]; sheet.height = rows * c[3];
  const g = sheet.getContext('2d')!, info: string[] = [];
  let t = 0;
  const run = (s: number) => { for (const end = t + s; t < end - 1e-6; t += STEP) step(STEP); };
  run(o.skip ?? 0);
  for (let i = 0; i < o.count; i++) {
    if (i) run(o.every);
    draw();
    const s = canvas.width / o.w;
    g.drawImage(canvas, c[0] * s, c[1] * s, c[2] * s, c[3] * s, (i % o.cols) * c[2], Math.floor(i / o.cols) * c[3], c[2], c[3]);
    g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${t.toFixed(2)} ${label()}`, (i % o.cols) * c[2] + 5, Math.floor(i / o.cols) * c[3] + 15);
    info.push(`${t.toFixed(2)} ${label()}`);
    await new Promise((r) => setTimeout(r, 0));
  }
  return { url: sheet.toDataURL('image/jpeg', 0.9), info: { frames: info.length, tris: gr.frameStats().triangles, calls: gr.frameStats().calls } };
}

/** A few figures with a list of orders each. */
async function walk(o: Walk) {
  size(o);
  await loadMotion();
  const th = await Theatre.open(gr, { arena: 'regierungsviertel', first: o.cam });
  for (const [i, id] of o.ids.entries()) { const p = th.enter(await th.hire(id, (i % 2) as 0 | 1)); p.place(...o.at[id]); }
  th.idle.zest = 0;
  const plans = Object.entries(o.plan).map(([id, l]) => ({ p: th.who(id)!, l: [...l] }));
  const r = await shoot(o, (dt) => {
    for (const { p, l } of plans) while (l.length && l[0][0] <= th.time) {
      const [, what, ...a] = l.shift()!;
      if (what === 'walk') p.walk(a[0] as Parameters<Performer['walk']>[0]); else if (what === 'play') p.play(a[0] as string); else if (what === 'turn') p.turn(a[0] as number); else if (what === 'settle') p.settle(a[0] as string);
      else if (what === 'gaze') p.gaze = th.who(a[0] as string) ?? th.idle.audience; else if (what === 'guard') p.guard = a[0] as boolean;
    }
    th.update(dt);
  }, () => th.draw(), () => th.cast.map((p) => `${p.speed.toFixed(1)}`).join(' '));
  th.dispose();
  return r;
}
interface Menu extends Strip { mood?: Mood; /** seconds and what happens then */ plan?: [number, Mood | 'opening' | 'skip'][]; room?: Room; calm?: boolean; seed?: number; full?: boolean }
/** The stage of the menu with a list of moods. */
async function menu(o: Menu) {
  size(o);
  const sounds: string[] = [], m = await MenuStage.open(gr, { calm: o.calm ?? false, seed: o.seed ?? 4, mood: o.mood ?? 'home', sound: (id) => { sounds.push(id); } });
  if (o.room) { m.room = o.room; m.set(m.mood, true); }
  if (o.full !== false) await m.fill();
  // everybody who walks in has arrived
  if (o.full !== false) for (let i = 0; i < 700; i++) m.theatre.update(STEP);
  const plan = [...(o.plan ?? [])], from = m.theatre.time;
  const r = await shoot(o, (dt) => {
    while (plan.length && plan[0][0] <= m.theatre.time - from) { const what = plan.shift()![1]; if (what === 'opening') m.opening({ title: () => sounds.push('TITLE'), done: () => sounds.push('DONE') }); else if (what === 'skip') m.timeline?.skip(); else m.set(what); }
    m.update(dt);
  }, () => m.draw(), () => `${m.mood} ${m.featured ?? ''} ${m.theatre.cast.filter((f) => f.playing).map((f) => f.id.slice(0, 4) + ':' + f.playing).join(' ')}`);
  m.dispose();
  return { url: r.url, info: { ...r.info, sounds: sounds.join(' ').slice(0, 300) } };
}
interface Look { w: number; h: number; cols: number; quality?: QualityId; arena: ArenaId; shots: Framing[]; at?: Record<string, [number, number, number]>; /** rests, by figure */ rest?: Record<string, string>; seconds?: number }
/** Still pictures of a place from several sides. */
async function look(o: Look) {
  size({ ...o, every: 1, count: 1 });
  await loadMotion();
  const th = await Theatre.open(gr, { arena: o.arena, first: o.shots[0] });
  th.idle.zest = 0;
  for (const [i, [id, spot]] of Object.entries(o.at ?? {}).entries()) { const p = th.enter(await th.hire(id, (i % 2) as 0 | 1)); p.place(...spot); if (o.rest?.[id]) p.settle(o.rest[id]); }
  for (let i = 0; i < (o.seconds ?? 1.5) * 60; i++) th.update(STEP);
  let n = 0;
  const r = await shoot({ ...o, every: 2 * STEP, count: o.shots.length }, (dt) => { th.director.go(o.shots[Math.min(o.shots.length - 1, n)], { cut: true }); th.update(dt); }, () => { th.director.go(o.shots[n++], { cut: true }); th.update(0); th.draw(); }, () => String(n - 1));
  th.dispose();
  return r;
}
/** How far knees are bent and how high the pelvis is while somebody stands in one of the clips. */
async function knees(o: { ids: string[]; clips: string[] }) {
  size({ w: 200, h: 120, cols: 1, every: 1, count: 1, quality: 'LOW' });
  await loadMotion();
  const th = await Theatre.open(gr, { arena: 'regierungsviertel', first: { at: [0, 1, 0], yaw: 0, pitch: 3, wide: 4, high: 2, fov: 30 } }), out: string[] = [], v = [0, 1, 2].map(() => new Vector3());
  th.idle.zest = 0;
  for (const [i, id] of o.ids.entries()) th.enter(await th.hire(id, (i % 2) as 0 | 1)).place(i * 1.5, 0, 0);
  for (const clip of o.clips) {
    for (const f of th.cast) { f.settle(clip); f.gaze = null; }
    for (let i = 0; i < 200; i++) { th.time += STEP; for (const f of th.cast) f.update(STEP, th.time, th.cast); }
    out.push(clip.padEnd(8) + th.cast.map((f) => {
      const bend = ['l', 'r'].map((s) => { const [a, k, c] = [`thigh_${s}`, `calf_${s}`, `foot_${s}`].map((n, i) => f.view.joint(n, v[i])); const u = a.clone().sub(k).normalize(), w = c.clone().sub(k).normalize(); return Math.round(180 - Math.acos(u.dot(w)) * 57.2958); });
      const pel = f.view.joint('pelvis', v[0]), l = f.view.joint('foot_l', v[1]), r2 = f.view.joint('foot_r', v[2]);
      return `${f.id} ${bend.join('/')}° Becken ${(pel.y * 100).toFixed(1)} Füße ${(Math.hypot(l.x - r2.x, l.z - r2.z) * 100).toFixed(0)}`;
    }).join(' | '));
  }
  th.dispose();
  return out;
}
Object.assign(window, { walk, menu, look, knees, menuReady: true });
