/**
 * Measures the movements of all figures on their real skin: what sinks into what, feet under or over the floor, sliding feet, jolts.
 *   npm run check:motion                      all figures, worst places first
 *   npm run check:motion -- habeck putin      only these
 *   npm run check:motion -- --json out.json   everything as a file, to compare two versions
 */
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const self = fileURLToPath(import.meta.url), root = fileURLToPath(new URL('..', import.meta.url)), args = process.argv.slice(2), part = process.env.MOTION_PART;
const at = args.indexOf('--json'), file = at >= 0 ? args.splice(at, 2)[1] : null, only = args.indexOf('--what') >= 0 ? args.splice(args.indexOf('--what'), 2)[1] : null, kind = args.includes('--clips') ? 'clips' : args.includes('--live') ? 'live' : 'all', wanted = args.filter((x) => !x.startsWith('--'));

if (part === undefined) {
  const workers = Math.max(1, Math.min(4, availableParallelism())), all = [], t = Date.now();
  await Promise.all(Array.from({ length: workers }, (_, i) => new Promise((ok, fail) => {
    const p = fork(self, process.argv.slice(2), { env: { ...process.env, MOTION_PART: `${i}/${workers}` } });
    p.on('message', (m) => all.push(...m)); p.on('exit', (c) => (c ? fail(new Error(`Teilprozess endete mit ${c}`)) : ok()));
  })));
  if (file) writeFileSync(file, JSON.stringify(all));
  const what = [...new Set(all.map((f) => f.what))].filter((n) => !only || n.includes(only));
  for (const n of what) {
    const l = all.filter((f) => f.what === n).sort((a, b) => b.value - a.value), v = l.map((f) => f.value), q = (p) => v[Math.floor((v.length - 1) * p)];
    console.log(`${n.padEnd(20)} max ${v[0].toFixed(2).padStart(7)}  5% ${q(0.05).toFixed(2).padStart(6)}  25% ${q(0.25).toFixed(2).padStart(6)}  median ${q(0.5).toFixed(2).padStart(6)}   ${l.slice(0, only ? 24 : 4).map((f) => `${f.figure} ${f.where} @${f.frame}${f.part ? ` ${f.part}` : ''} ${f.value.toFixed(1)}`).join(only ? '\n      ' : ' | ')}`);
  }
  console.log(`${all.length} Messwerte in ${((Date.now() - t) / 1000).toFixed(0)} s`);
} else {
  const [i, of] = part.split('/').map(Number), vite = await createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  const { CHARACTER_IDS } = await vite.ssrLoadModule('/src/game/characters/roster.ts'), { readMotion, Puppet } = await vite.ssrLoadModule('/tests/unit/stage.ts'), { measureClips, measureLive } = await vite.ssrLoadModule('/tests/unit/measure.ts'), out = [];
  readMotion();
  const ids = CHARACTER_IDS.filter((x) => !wanted.length || wanted.includes(x)), jobs = ids.flatMap((id) => [...(kind === 'live' ? [] : [['clips', id]]), ...(kind === 'clips' ? [] : [['live', id, CHARACTER_IDS[(CHARACTER_IDS.indexOf(id) + 4) % CHARACTER_IDS.length]]])]);
  const puppets = new Map(), get = (id) => { if (!puppets.has(id)) puppets.set(id, new Puppet(id)); return puppets.get(id); };
  for (const [k, [what, a, b]] of jobs.entries()) {
    if (k % of !== i) continue;
    out.push(...(what === 'clips' ? measureClips(get(a)) : measureLive([get(a), get(b)])));
  }
  process.send(out, async () => { await vite.close(); process.exit(0); });
}
