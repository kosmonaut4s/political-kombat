/**
 * Tries out for every figure how its hands lie on its own body, its other arm and its other hand (src/game/animation/touch.ts), and writes the result to
 * src/game/animation/touch.json. To be done again whenever the model file of a figure has changed, or when somebody is to be seen in another posture.
 *   npm run assets:touch                          whatever somebody is seen in anywhere in the game, some twenty seconds each; anything else leaves the file
 *   npm run assets:touch -- merkel trump          only these figures
 *   npm run assets:touch -- --pose fold,clasp     only these postures, also for figures that never show them
 *   npm run assets:touch -- --all                 everybody in every posture
 *   npm run assets:touch -- --quick               goes on from what the file has, enough after small changes of the body, a third of the time
 *   npm run assets:touch -- --check               changes nothing, only measures what the file has
 *   npm run assets:touch -- --anew                forgets what the file has; otherwise it stays wherever it is still the better one
 *   --workers 2                                   how many processes at a time; --show prints everything the search says
 */
import { fork } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const self = fileURLToPath(import.meta.url), root = fileURLToPath(new URL('../..', import.meta.url)), file = fileURLToPath(new URL('../../src/game/animation/touch.json', import.meta.url)), args = process.argv.slice(2);
const take = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; }, has = (name) => { const i = args.indexOf(name); if (i >= 0) args.splice(i, 1); return i >= 0; };
const poses = take('--pose')?.split(','), workers = Number(take('--workers') ?? Math.max(1, Math.min(4, availableParallelism() - 1))), quick = has('--quick'), show = has('--show'), check = has('--check'), every = has('--all'), anew = has('--anew');
const load = async () => { const vite = await createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null } }), get = (x) => vite.ssrLoadModule(x); return { vite, get }; };
const read = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});
/** a line for every arm, so that changes can be read */
const write = (t) => writeFileSync(file, `{\n${Object.keys(t).sort().map((id) => `"${id}": {\n${Object.keys(t[id]).sort().map((p) => `  "${p}": {\n${Object.keys(t[id][p]).sort().map((s) => `    "${s}": ${JSON.stringify(t[id][p][s])}`).join(',\n')}\n  }`).join(',\n')}\n}`).join(',\n')}\n}\n`);

if (process.env.TOUCH_WORKER) {
  const { vite, get } = await load(), { Fitter } = await get('/tools/characters/fitter.ts'), { layHands } = await get('/tools/characters/lays.ts'), { Meeting } = await get('/tests/unit/meeting.ts'), { stanceOf } = await get('/src/game/animation/stances.ts'), { getCharacter } = await get('/src/game/characters/roster.ts');
  const known = new Map(), figure = (id) => { if (!known.has(id)) { known.clear(); known.set(id, new Fitter(id)); } return known.get(id); };
  process.on('message', async (job) => {
    if (!job) { await vite.close(); process.exit(0); }
    const { id, pose, from, was } = job, t = performance.now(), said = [], f = figure(id), arms = check ? from : layHands(f, pose, from, (l) => said.push(l)), met = new Meeting(f.figure, f.skin, stanceOf(getCharacter(id)));
    // what the file has may still be the better one, for either direction
    const bad = (a, m) => { const x = met.look(pose, m, a); return Math.max(x.wide.mm / 4, x.deep.mm / 3) + x.mean / 40; };
    if (was && !check) for (const m of [false, true]) { const keys = Object.keys(was).filter((k) => k.startsWith('m') === m); if (keys.length && bad(was, m) < bad(arms, m)) for (const k of keys) arms[k] = was[k]; }
    process.send({ id, pose, arms, said, seconds: (performance.now() - t) / 1000, met: [false, true].filter((m) => Object.keys(arms).some((k) => k.startsWith('m') === m)).map((m) => met.look(pose, m, arms)) });
  });
  process.send('ready');
} else {
  const { vite, get } = await load(), { CHARACTER_IDS } = await get('/src/game/characters/roster.ts'), { TOUCHES } = await get('/src/game/animation/touch.ts'), { shownBy } = await get('/tests/unit/meeting.ts');
  await vite.close();
  const table = read(), ids = CHARACTER_IDS.filter((x) => !args.length || args.includes(x)), jobs = ids.flatMap((id) => Object.keys(TOUCHES).filter((p) => (poses ? poses.includes(p) : every || check || shownBy(id).includes(p))).map((pose) => ({ id, pose, from: quick || check ? table[id]?.[pose] : undefined, was: anew ? undefined : table[id]?.[pose] }))).filter((j) => !check || j.from), all = jobs.length, start = Date.now();
  if (!all) throw new Error('Nichts zu tun. Gibt es diese Figur und diese Pose?');
  if (jobs.length && !args.length && !poses && !every && !check) write(Object.fromEntries(Object.entries(table).map(([id, t]) => [id, Object.fromEntries(Object.entries(t).filter(([p]) => shownBy(id).includes(p)))]).filter(([, t]) => Object.keys(t).length)));
  let done = 0, wide = 0, deep = 0;
  await Promise.all(Array.from({ length: Math.min(workers, all) }, () => new Promise((ok, fail) => {
    const p = fork(self, [...(show ? ['--show'] : []), ...(check ? ['--check'] : [])], { env: { ...process.env, TOUCH_WORKER: '1' } }), next = () => p.send(jobs.shift() ?? null);
    p.on('exit', (c) => (c ? fail(new Error(`Teilprozess endete mit ${c}`)) : ok()));
    p.on('message', (m) => {
      if (m !== 'ready') {
        if (!check) { const t = read(); (t[m.id] ??= {})[m.pose] = m.arms; write(t); }
        done++; for (const x of m.met) { wide = Math.max(wide, x.wide.mm); deep = Math.max(deep, x.deep.mm); }
        console.log(`${String(done).padStart(3)}/${all} ${m.id.padEnd(11)} ${m.pose.padEnd(6)} ${m.met.map((x) => `Lücke ${x.wide.mm.toFixed(1)} mm (${x.wide.at}), Mittel ${x.mean.toFixed(1)}, tief ${x.deep.mm.toFixed(1)} mm (${x.deep.at})`).join('  |  gespiegelt: ')}  ${m.seconds.toFixed(0)} s`);
        if (show) for (const l of m.said) console.log(`      ${l}`);
      }
      next();
    });
  })));
  console.log(`\n${all} Haltungen in ${((Date.now() - start) / 60000).toFixed(1)} min. Größte Lücke an einer Kontaktstelle ${wide.toFixed(1)} mm, tiefstes Eindringen ${deep.toFixed(1)} mm.`);
}
