/** Development tool: runs a real match without the menus, frame by frame, and prints film strips. */
import type { Camera, Scene } from 'three';
import { type FightConfig, type FightPlayer, FightSession } from '@/game/core/FightSession';
import { step } from '@/game/combat/sim';
import { Btn, type BtnName, type MatchState } from '@/game/combat/types';
import { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId } from '@/game/rendering/quality';
import { invalidPixels } from './invalid';

interface Film {
  arena?: FightConfig['arena']; ids?: [string, string]; outfits?: [number, number]; skill?: number; seed?: number; quality?: QualityId;
  control?: [FightPlayer['control'], FightPlayer['control']];
  w: number; h: number; cols: number;
  /** simulated frames before the first picture (not rendered; the view only follows the last ones and everything after a knock-out) */
  skip?: number; every: number; count: number;
  /** "10-14:RIGHT+LP" style script for player one */
  script?: string; script2?: string;
  /** edit the state before filming */
  setup?: { hp?: [number, number]; x?: [number, number]; energy?: number; wins?: [number, number]; phase?: MatchState['phase'] };
  /** look for infinite pixels and pixels that are not a number in every picture */
  check?: boolean;
  /** collision boxes, skeleton and goals of hands and feet on top */
  debug?: boolean;
  time?: number; rounds?: number; boss?: [boolean, boolean]; crop?: [number, number, number, number]; bench?: number;
  /** free camera next to one of the fighters: `from` and `at` in metres relative to the feet, x runs from the fighter to the opponent */
  look?: { who: 0 | 1; from: [number, number, number]; at: [number, number, number]; fov?: number }[];
}
const parse = (s = ''): ((f: number) => number) => {
  const l = s.split(',').filter(Boolean).map((e) => { const [r, k] = e.split(':'), [a, b] = r.split('-').map(Number); return { a, b: b ?? a + 3, m: k.split('+').reduce((x, n) => x | Btn[n as BtnName], 0) }; });
  return (f) => l.reduce((m, e) => (f >= e.a && f <= e.b ? m | e.m : m), 0);
};
const canvas = document.getElementById('c') as HTMLCanvasElement;
const gr = new GameRenderer(canvas);
let session: FightSession | null = null, key = '';

function free(s: FightSession, l: NonNullable<Film['look']>[number]) {
  const v = s.view, c = v.camera.cam, f = v.fighters[l.who], d = f.direction;
  c.position.set(f.x + d * l.from[0], f.y + l.from[1], l.from[2]); c.up.set(0, 1, 0); c.lookAt(f.x + d * l.at[0], f.y + l.at[1], l.at[2]);
  c.fov = l.fov ?? 30; c.updateProjectionMatrix(); c.updateMatrixWorld();
}

async function film(o: Film) {
  canvas.style.width = `${o.w}px`; canvas.style.height = `${o.h}px`;
  if (o.quality && gr.setting !== o.quality) gr.setQuality(o.quality);
  gr.resize(true);
  const ids = o.ids ?? ['merkel', 'merz'], outfits = o.outfits ?? [0, 0], c = o.control ?? ['cpu', 'cpu'];
  const k = JSON.stringify([o.arena, ids, outfits, o.quality]); // the view does not depend on the rules
  const t0 = performance.now();
  const cfg: FightConfig = {
    arena: o.arena ?? 'regierungsviertel', seed: o.seed ?? 1, rules: { roundsToWin: o.rounds ?? 2, time: o.time ?? 99, finishers: true, boss: o.boss },
    players: [{ id: ids[0], outfit: outfits[0], control: c[0], skill: o.skill ?? 0.7 }, { id: ids[1], outfit: outfits[1], control: c[1], skill: o.skill ?? 0.7 }],
  };
  if (k !== key || !session) { session?.dispose(); session = new FightSession(gr, cfg); await session.load({ feel: { shake: 1, punch: 1, distance: 1 }, reducedMotion: false }); key = k; }
  else { const v = session.view; const s = new FightSession(gr, cfg); s.view = v; session = s; (v as unknown as { clearShots(): void }).clearShots(); }
  const loadMs = Math.round(performance.now() - t0), s = session, st = s.state;
  s.view.onEvents([{ t: 'phase', phase: st.phase, round: 1 }], st);
  if (o.setup) {
    if (o.setup.phase) { st.phase = o.setup.phase; st.pf = 0; }
    if (o.setup.hp) { st.f[0].hp = o.setup.hp[0]; st.f[1].hp = o.setup.hp[1]; }
    if (o.setup.x) { st.f[0].x = o.setup.x[0]; st.f[1].x = o.setup.x[1]; }
    if (o.setup.energy !== undefined) { st.f[0].energy = st.f[1].energy = o.setup.energy; }
    if (o.setup.wins) st.wins = o.setup.wins;
    if (o.setup.phase === 'finish') { st.winner = st.roundWinner = 0; st.f[1].hp = 0; }
  }
  s.view.showBoxes(!!o.debug); s.view.showBones(!!o.debug);
  const a = parse(o.script), b = parse(o.script2), rows = Math.ceil(o.count / o.cols);
  const cr = o.crop ?? [0, 0, 1, 1], tw = Math.round(o.w * cr[2]), th = Math.round(o.h * cr[3]);
  const out = document.createElement('canvas'); out.width = tw * o.cols; out.height = th * rows;
  const g = out.getContext('2d')!, log: string[] = [];
  const invalid: Record<string, number> = {};
  let f = 0, drawMs = 0;
  for (; f < (o.skip ?? 0); f++) { if ((o.skip ?? 0) - f > 90 && !/^(ko|fini|over)/.test(s.state.phase)) step(s.state, [a(f), b(f)], s.env); else { s.tick([a(f), b(f)]); s.view.advance(s.state, s.state, 1, 1, 1 / 60); } }
  for (let i = 0; i < o.count; i++) {
    for (let n = 0; n < o.every; n++, f++) { s.tick([a(f), b(f)]); if (n < o.every - 1) s.view.advance(s.state, s.state, 1, 1, 1 / 60); }
    const t = performance.now();
    if (o.look) { s.view.advance(s.state, s.state, 1, 1, 1 / 60); free(s, o.look[i % o.look.length]); s.view.draw(); } else s.view.render(s.state, s.state, 1, 1, 1 / 60);
    g.drawImage(canvas, canvas.width * cr[0], canvas.height * cr[1], canvas.width * cr[2], canvas.height * cr[3], (i % o.cols) * tw, Math.floor(i / o.cols) * th, tw, th);
    drawMs += performance.now() - t;
    if (o.check) { const v = s.view as unknown as { scene: Scene; camera: { cam: Camera } }, bad = invalidPixels(gr, v.scene, v.camera.cam); for (const [k, n] of Object.entries(bad.guilty)) invalid[k] = Math.max(invalid[k] ?? 0, n); if (bad.total) invalid.pictures = (invalid.pictures ?? 0) + 1; }
    const m = s.state;
    g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(`${f} ${m.phase} ${m.f[0].state}${m.f[0].move ? ':' + m.f[0].move : ''} | ${m.f[1].state}${m.f[1].move ? ':' + m.f[1].move : ''}`, (i % o.cols) * tw + 5, Math.floor(i / o.cols) * th + 13);
    log.push(`${m.phase}`);
  }
  let bench = 0;
  if (o.bench) { const t = performance.now(); for (let i = 0; i < o.bench; i++) { s.tick([0, 0]); s.view.render(s.state, s.state, 1, 1, 1 / 60); } gr.gl.getContext().finish(); bench = (performance.now() - t) / o.bench; }
  return { url: out.toDataURL('image/png'), info: { invalid, phases: [...new Set(log)].join(' '), loadMs, drawMs: Math.round(drawMs / o.count), bench: Math.round(bench * 10) / 10, phase: s.state.phase, hp: s.state.f.map((x) => x.hp), ...gr.frameStats() } };
}
declare global { interface Window { film: typeof film; fight: () => FightSession | null; fightReady: boolean } }
window.film = film;
window.fight = () => session;
window.fightReady = true;
