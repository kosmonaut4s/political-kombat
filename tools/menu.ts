/** Development tool: runs the stage of the menu and of the story in fixed steps, without the app around it, and prints film strips. */
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import { Vector3 } from 'three';
import { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId } from '@/game/rendering/quality';
import { loadMotion, motion } from '@/game/animation/motion';
import { Performer } from '@/game/cinematic/Performer';
import { Theatre } from '@/game/cinematic/Theatre';
import type { Framing, Room } from '@/game/cinematic/CameraDirector';
import { MenuStage, type Mood } from '@/game/cinematic/MenuStage';
import type { ArenaId } from '@/game/arenas/types';
import { BARS, Cutscene } from '@/game/cinematic/Cutscene';
import { type ThingId, THINGS, Workshop } from '@/game/cinematic/things';
import { STORY } from '@/game/modes/story';
import { SCENES } from '@/game/modes/scenes';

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
export async function shoot(o: Strip, step: (dt: number) => void, draw: () => void, label: () => string, over?: (g: CanvasRenderingContext2D) => void) {
  const c = o.crop ?? [0, 0, o.w, o.h], sheet = document.createElement('canvas'), rows = Math.ceil(o.count / o.cols);
  sheet.width = o.cols * c[2]; sheet.height = rows * c[3];
  const g = sheet.getContext('2d')!, info: string[] = [], tris: number[] = [], calls: number[] = [];
  let t = 0;
  const run = (s: number) => { for (const end = t + s; t < end - 1e-6; t += STEP) step(STEP); };
  run(o.skip ?? 0);
  for (let i = 0; i < o.count; i++) {
    if (i) run(o.every);
    draw();
    const s = canvas.width / o.w, f = gr.frameStats();
    tris.push(f.triangles); calls.push(f.calls);
    g.drawImage(canvas, c[0] * s, c[1] * s, c[2] * s, c[3] * s, (i % o.cols) * c[2], Math.floor(i / o.cols) * c[3], c[2], c[3]);
    if (over) { g.save(); g.translate((i % o.cols) * c[2] - c[0], Math.floor(i / o.cols) * c[3] - c[1]); over(g); g.restore(); }
    g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${t.toFixed(2)} ${label()}`, (i % o.cols) * c[2] + 5, Math.floor(i / o.cols) * c[3] + 15);
    info.push(`${t.toFixed(2)} ${label()}`);
    await new Promise((r) => setTimeout(r, 0));
  }
  return { url: sheet.toDataURL('image/jpeg', 0.9), info: { frames: info.length, tris: [Math.min(...tris), Math.max(...tris)], calls: [Math.min(...calls), Math.max(...calls)] } };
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
interface Things { w: number; h: number; cols: number; quality?: QualityId; arena?: ArenaId; show: { id: ThingId; k?: number; cam: Framing; light?: number }[] }
/** Things of the story, one by one on an empty stage. */
async function things(o: Things) {
  size({ ...o, every: 1, count: 1 });
  const th = await Theatre.open(gr, { arena: o.arena ?? 'kanzleramt', first: o.show[0].cam }), shop = await Workshop.open(gr.quality), made = o.show.map((s) => { const t = THINGS[s.id](shop) as import('@/game/cinematic/things').Thing; th.scene.add(t.object); t.object.visible = false; if (s.k !== undefined) t.set?.(s.k); return t; });
  let n = 0;
  const r = await shoot({ ...o, every: 40 * STEP, count: o.show.length }, (dt) => { const i = Math.min(n, made.length - 1); made.forEach((m, j) => { m.object.visible = j === i; }); if (o.show[i].k !== undefined) made[i].set?.(o.show[i].k!); th.env.weather = { ...th.env.weather, light: o.show[i].light ?? 1 }; th.env.snap(); made[i].update?.(th.time, dt, th); th.director.go(o.show[i].cam, { cut: true }); th.update(dt); }, () => { th.draw(); n++; }, () => o.show[Math.min(n, o.show.length) - 1]?.id ?? '');
  th.dispose(); shop.dispose();
  return r;
}
interface SceneShot { w: number; h: number; cols: number; quality?: QualityId; chapter: number; part: 'before' | 'after'; hero?: string; outfit?: number; /** pictures: seconds of the whole scene, or [paragraph, seconds] */ at?: (number | [number, number])[]; every?: number; count?: number; skip?: number; skipAt?: number; nextAt?: number[] }
/** A scene of the story. */
async function scene(o: SceneShot) {
  const strip: Strip = { w: o.w, h: o.h, cols: o.cols, quality: o.quality, every: o.every ?? 1, count: o.count ?? o.at?.length ?? 24, skip: o.skip };
  size(strip);
  const c = STORY[o.chapter - 1], sounds: string[] = [], s = await Cutscene.open(gr, { plan: SCENES[o.chapter - 1][o.part], text: c[o.part], arena: c.arena, hero: { id: o.hero ?? 'pistorius', outfit: o.outfit }, rival: { id: c.opponent }, sound: (id) => { sounds.push(id); } });
  let t = 0, skipped = false; const nexts = [...(o.nextAt ?? [])], step = (dt: number) => { t += dt; if (o.skipAt !== undefined && t >= o.skipAt && !skipped) { skipped = true; s.skip(); } if (nexts.length && t >= nexts[0]) { nexts.shift(); s.next(); } s.update(dt); };
  const label = () => `${s.beat + 1}`;
  // bars and subtitles as the app shows them
  const over = (g: CanvasRenderingContext2D) => {
    g.fillStyle = 'rgba(0,0,0,.86)'; g.fillRect(0, 0, o.w, o.h * BARS.top * 0.9); g.fillRect(0, o.h * (1 - BARS.bottom * 0.94), o.w, o.h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `600 ${o.h * 0.05}px "Barlow Condensed", sans-serif`;
    const words = (s.line ?? '').split(' '), rows = ['']; for (const w of words) { if (g.measureText(`${rows[rows.length - 1]} ${w}`).width > o.w * 0.8) rows.push(''); rows[rows.length - 1] += ` ${w}`; }
    rows.forEach((x, i) => g.fillText(x, o.w / 2, o.h * (1 - BARS.bottom * 0.5 + (i - (rows.length - 1) / 2) * 0.058 + 0.015)));
  };
  let r;
  if (o.at) {
    let i = 0, from = 0, last = 0;
    r = await shoot({ ...strip, every: 1e-9, skip: 0 }, () => undefined, () => { const w = o.at![i++]; const until = () => (Array.isArray(w) ? s.done || s.beat > w[0] - 1 || (s.beat === w[0] - 1 && t - from >= w[1]) : t >= w); while (!until()) { step(STEP); if (s.beat !== last) { last = s.beat; from = t; } } s.draw(); }, () => `${t.toFixed(1)} ${label()}`, over);
  } else r = await shoot(strip, step, () => s.draw(), label, over);
  const info = { ...r.info, seconds: +t.toFixed(1), beat: s.beat, done: s.done, sounds: sounds.join(' ').slice(0, 200) };
  s.dispose();
  return { url: r.url, info };
}
/** Runs scenes without drawing them: do they end the same way when they are skipped, does anybody stand in the camera or in somebody else, and how fast does the camera turn? */
async function story(o: { chapters?: number[]; parts?: ('before' | 'after')[]; hero?: string }) {
  size({ w: 320, h: 180, cols: 1, every: 1, count: 1, quality: 'LOW' });
  const out: string[] = [], v = new Vector3(), w = new Vector3();
  for (const n of o.chapters ?? STORY.map((_, i) => i + 1)) for (const part of o.parts ?? (['before', 'after'] as const)) {
    const c = STORY[n - 1], open = () => Cutscene.open(gr, { plan: SCENES[n - 1][part], text: c[part], arena: c.arena, hero: { id: o.hero ?? 'pistorius' }, rival: { id: c.opponent } });
    const ends: string[] = [], notes: string[] = [];
    for (const way of ['watched', 'skipped', 'half', 'next'] as const) {
      const s = await open(); let t = 0, near = 9, close = 9, at = '';
      const cam = s.theatre.director.cam;
      while (!s.done && t < 200) {
        s.update(STEP); t += STEP;
        if (way === 'skipped' && t > 0.5) s.skip(); if (way === 'half' && s.beat === s.length - 1 && t > 6) s.skip(); if (way === 'next' && Math.floor(t / 2.5) !== Math.floor((t - STEP) / 2.5)) s.next();
        if (way !== 'watched') continue;
        const [a, b] = [s.who('hero'), s.who('rival')];
        if (a?.visible && b?.visible) close = Math.min(close, Math.hypot(a.x - b.x, a.z - b.z));
        for (const p of [a, b]) if (p?.visible) { const d = p.head(v).distanceTo(cam.position); if (d < near) { near = d; at = `${t.toFixed(1)}s`; } w.set(p.x, 1, p.z); }
      }
      // whoever still walks when the last word is said arrives a little later; those who may move as they like are not looked at
      ends.push(JSON.stringify(s.state()));
      if (way === 'watched') notes.push(`${t.toFixed(1)}s, Köpfe zur Kamera ${near.toFixed(2)} m (${at}), Abstand der Figuren ${close.toFixed(2)} m`);
      s.dispose();
    }
    const [first, ...others] = ends.map((e) => JSON.parse(e) as Record<string, unknown>), diff: string[] = [];
    const walkOver = (a: unknown, b: unknown, path: string, way: string) => { if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walkOver((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`, way); } else if (a !== b && !(typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.02)) diff.push(`${way}${path}: ${String(a)} ≠ ${String(b)}`); };
    others.forEach((e, i) => walkOver(first, e, '', ['skipped', 'half', 'next'][i]));
    out.push(`${n} ${part}: ${notes.join(' ')} ${diff.length ? `| ${diff.slice(0, 8).join('; ')}` : '| gleich'}`);
  }
  return out;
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
interface Gaits { w: number; h: number; quality?: QualityId; /** a row each: who, which gait and how fast, with the arms of another pose if need be */ rows: { id: string; gait: string; pace?: number; arms?: string }[]; side?: number; front?: number }
/** One whole cycle of a gait per row, with a camera that walks along: first from the side, then from the front. */
async function gaits(o: Gaits) {
  const side = o.side ?? 8, front = o.front ?? 4, cols = side + front, sheet = document.createElement('canvas'), g = sheet.getContext('2d')!, info: string[] = [];
  size({ w: o.w, h: o.h, cols, every: 1, count: 1, quality: o.quality });
  await loadMotion();
  const th = await Theatre.open(gr, { arena: 'regierungsviertel', first: { at: [0, 1, 0], yaw: 0, pitch: 3, wide: 4, high: 2, fov: 30 } }), { cam } = th.director;
  th.idle.zest = 0; sheet.width = o.w * cols; sheet.height = o.h * o.rows.length;
  for (const id of new Set(o.rows.map((r) => r.id))) th.enter(await th.hire(id, 0));
  for (const [n, row] of o.rows.entries()) {
    const p = th.who(row.id)!, m = motion(row.gait)!, pace = row.pace ?? 1;
    for (const q of th.cast) { q.visible = q === p; q.gaze = null; }
    p.place(-4.5, 0, Math.PI / 2); p.walk({ path: [{ x: 8, z: 0 }], gait: row.gait as never, pace, arms: row.arms });
    const go = () => { p.gaze = null; th.update(STEP); }; // whoever is measured does not look round
    for (let t = 0; t < 1.7; t += STEP) go();
    const every = m.n / m.fps / pace / side;
    for (let i = 0, t = 0; i < cols; i++) {
      for (const end = i < side ? i * every : (1 + (i - side) / front) * every * side; t < end - 1e-6; t += STEP) go();
      const { x } = p, k = p.view.model.rig.scale;
      if (i < side) cam.position.set(x, 1.02 * k, 4.6 * k); else cam.position.set(x + 4.6 * k, 1.02 * k, 0.9);
      cam.fov = 26; cam.aspect = o.w / o.h; cam.lookAt(x, 0.93 * k, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      th.draw(); g.drawImage(canvas, 0, 0, canvas.width, canvas.height, i * o.w, n * o.h, o.w, o.h);
    }
    g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${row.id} ${row.gait} ${p.speed.toFixed(2)} m/s`, 5, n * o.h + 15);
    info.push(`${row.gait} ${(m.dist ?? 0).toFixed(2)} m ${(m.n / m.fps).toFixed(2)} s`);
    await new Promise((r) => setTimeout(r, 0));
  }
  th.dispose();
  return { url: sheet.toDataURL('image/jpeg', 0.9), info };
}
Object.assign(window, { walk, gaits, menu, look, knees, things, scene, story, menuReady: true });
