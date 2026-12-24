/**
 * Measures the balance of the roster: every pair fights without picture and sound.
 *   npm run balance -- [matches per pair] [skill 0..1] [boss]
 * With "boss" the three bosses meet everybody else under the boss rule.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const self = fileURLToPath(import.meta.url), root = fileURLToPath(new URL('..', import.meta.url));
const boss = process.argv.includes('boss'), [n = 12, skill = 0.7] = process.argv.slice(2).filter((a) => a !== 'boss').map(Number), part = process.env.BALANCE_PART;

if (part === undefined) {
  const workers = Math.max(1, Math.min(4, availableParallelism() - 1)), all = [];
  await Promise.all(Array.from({ length: workers }, (_, i) => new Promise((ok, fail) => {
    const p = fork(self, process.argv.slice(2), { env: { ...process.env, BALANCE_PART: `${i}/${workers}` } });
    p.on('message', (m) => all.push(...m)); p.on('exit', (c) => (c ? fail(new Error(`Teilprozess endete mit ${c}`)) : ok()));
  })));
  const ids = [...new Set(all.flatMap((r) => [r.a, r.b]))], rate = new Map(ids.map((id) => [id, { w: 0, n: 0 }]));
  for (const r of all) { rate.get(r.a).w += r.w; rate.get(r.b).w += r.n - r.w; rate.get(r.a).n += r.n; rate.get(r.b).n += r.n; }
  const list = [...rate].map(([id, v]) => [id, v.w / v.n]).sort((x, y) => y[1] - x[1]);
  for (const [id, v] of list) console.log(`${id.padEnd(12)} ${(v * 100).toFixed(1).padStart(5)} %  ${'█'.repeat(Math.round(v * 40))}`);
  const rounds = all.reduce((s, r) => s + r.rounds, 0), frames = all.reduce((s, r) => s + r.frames, 0);
  console.log(`Runden im Schnitt ${(frames / rounds / 60).toFixed(1)} s, ${all.reduce((s, r) => s + r.n, 0)} Kämpfe, Stärke ${skill}`);
  console.log('Einseitigste Paarungen:', all.map((r) => ({ ...r, q: r.w / r.n })).sort((x, y) => Math.abs(y.q - 0.5) - Math.abs(x.q - 0.5)).slice(0, 6).map((r) => `${r.a}–${r.b} ${Math.round(r.q * 100)} %`).join(', '));
} else {
  const [i, of] = part.split('/').map(Number), vite = await createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  const { simulateMatch } = await vite.ssrLoadModule('/src/game/modes/simulate.ts'), { BOSS_IDS, CHARACTER_IDS } = await vite.ssrLoadModule('/src/game/characters/roster.ts'), out = [];
  const pairs = boss ? CHARACTER_IDS.filter((a) => !BOSS_IDS.includes(a)).flatMap((a) => BOSS_IDS.map((b) => [a, b])) : CHARACTER_IDS.flatMap((a, x) => CHARACTER_IDS.slice(x + 1).map((b) => [a, b]));
  for (const [k, [a, b]] of pairs.entries()) {
    if (k % of !== i) continue;
    const r = { a, b, w: 0, n, rounds: 0, frames: 0 };
    // the rule belongs to the second player, so a boss always stands on the right
    for (let m = 0; m < n; m++) { const flip = !boss && m % 2, s = simulateMatch(flip ? b : a, flip ? a : b, skill, 132 + k * 131 + m * 17, 2, skill, boss); r.w += (s.winner === 0) !== !!flip ? 1 : 0; r.rounds += s.wins[0] + s.wins[1]; r.frames += s.frames; }
    out.push(r);
  }
  process.send(out, async () => { await vite.close(); process.exit(0); });
}
