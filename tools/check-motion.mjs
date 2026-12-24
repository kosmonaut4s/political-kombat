/**
 * Measures the movements of all figures on their real skin and compares them with the limits in tests/unit/limits.ts: what sinks into
 * what, feet under or over the floor, sliding feet, jolts, balance. Ends with an error when something is above its limit.
 *   npm run check:motion                      all figures, together with the tests for effects and contact
 *   npm run check:motion -- habeck putin      only these
 *   npm run check:motion -- --what jolt       the worst places of one measure
 *   npm run check:motion -- --json out.json   everything as a file, to compare two versions
 *   --clips, --live                           only the clips on their own, or only the matches
 */
import { execFile, fork } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const self = fileURLToPath(import.meta.url), root = fileURLToPath(new URL('..', import.meta.url)), args = process.argv.slice(2), part = process.env.MOTION_PART;
const take = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const file = take('--json'), only = take('--what'), kind = args.includes('--clips') ? 'clips' : args.includes('--live') ? 'live' : 'all', wanted = args.filter((x) => !x.startsWith('--'));
const start = () => createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });

/** Runs test files on their own; resolves to how many of their tests passed and what failed. */
const runTests = (files) => new Promise((done) => {
  const folder = mkdtempSync(join(tmpdir(), 'motion-')), report = join(folder, 'tests.json');
  execFile(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...files, '--reporter=json', `--outputFile=${report}`], { cwd: root, maxBuffer: 1 << 28 }, () => {
    const by = new Map(files.map((f) => [f, { passed: 0, failed: ['lief nicht durch'] }]));
    try {
      for (const r of JSON.parse(readFileSync(report, 'utf8')).testResults) {
        const f = files.find((x) => r.name.replaceAll('\\', '/').endsWith(x));
        if (f && r.assertionResults.length) by.set(f, { passed: r.assertionResults.filter((a) => a.status === 'passed').length, failed: r.assertionResults.filter((a) => a.status === 'failed').map((a) => a.fullName) });
      }
    } catch { /* no result at all counts as failed */ }
    rmSync(folder, { recursive: true, force: true });
    done(by);
  });
});

if (part === undefined) {
  const workers = Math.max(1, Math.min(4, availableParallelism())), all = [], t = Date.now(), whole = !wanted.length && kind === 'all' && !only;
  const vite = await start(), { judge, SITUATIONS } = await vite.ssrLoadModule('/tests/unit/limits.ts');
  await vite.close();
  const [tests] = await Promise.all([
    whole ? runTests(SITUATIONS.flatMap((s) => s.test ?? [])) : null,
    ...Array.from({ length: workers }, (_, i) => new Promise((ok, fail) => {
      const p = fork(self, process.argv.slice(2), { env: { ...process.env, MOTION_PART: `${i}/${workers}` } });
      p.on('message', (m) => all.push(...m)); p.on('exit', (c) => (c ? fail(new Error(`Teilprozess endete mit ${c}`)) : ok()));
    })),
  ]);
  if (file) writeFileSync(file, JSON.stringify(all));
  if (!all.length) throw new Error('Nichts gemessen. Gibt es diese Figur?');
  console.log(`Bewegungsprüfung: ${new Set(all.map((f) => f.figure)).size} Figuren, ${all.length} Messwerte in ${((Date.now() - t) / 1000).toFixed(0)} s\n`);
  if (only) for (const n of [...new Set(all.map((f) => f.what))].filter((x) => x.includes(only))) {
    console.log(n);
    for (const f of all.filter((x) => x.what === n).sort((a, b) => b.value - a.value).slice(0, 24)) console.log(`  ${f.value.toFixed(2).padStart(7)}  ${f.figure} ${f.where}, Bild ${f.frame}${f.part ? ` (${f.part})` : ''}`);
  } else {
    let bad = 0;
    const show = (v, unit) => (unit === '%' ? v * 100 : v).toFixed(unit === 'cm' ? 1 : 0), place = (f) => `${f.figure} ${f.where}, Bild ${f.frame}${f.part ? ` (${f.part})` : ''}`;
    for (const [i, { situation, verdicts }] of judge(all).entries()) {
      const result = tests?.get(situation.test), wrong = verdicts.some((v) => v.over.length) || !!result?.failed.length;
      if (wrong) bad++;
      console.log(`${String(i + 1).padStart(2)}  ${situation.name}: ${wrong ? 'ÜBER DER GRENZE' : situation.test && !result ? 'nicht geprüft, nur im vollen Lauf' : 'in Ordnung'}`);
      if (result) { console.log(`      ${situation.test}: ${result.passed} bestanden, ${result.failed.length} fehlgeschlagen`); for (const n of result.failed) console.log(`        ! ${n}`); }
      for (const { rule, worst, over } of verdicts) {
        console.log(`      ${rule.says.padEnd(42)} ${worst ? `${show(worst.value, rule.unit).padStart(5)} von ${show(rule.most, rule.unit).padStart(4)} ${rule.unit.padEnd(6)}  ${place(worst)}` : 'nicht gemessen'}`);
        if (over.length) for (const f of over.slice(0, 12)) console.log(`        ! ${show(f.value, rule.unit)} ${place(f)}`);
        if (over.length > 12) console.log(`        ! und ${over.length - 12} weitere`);
      }
    }
    console.log(bad ? `\n${bad} von ${SITUATIONS.length} Situationen über der Grenze.` : '\nAlles innerhalb der Grenzen.');
    if (bad) process.exitCode = 1;
  }
} else {
  const [i, of] = part.split('/').map(Number), vite = await start();
  const { CHARACTER_IDS } = await vite.ssrLoadModule('/src/game/characters/roster.ts'), { readMotion, Puppet } = await vite.ssrLoadModule('/tests/unit/stage.ts'), { measureClips, measureLive } = await vite.ssrLoadModule('/tests/unit/measure.ts'), out = [];
  readMotion();
  // matches take longest: they are dealt out first, so that all parts finish at about the same time
  const ids = CHARACTER_IDS.filter((x) => !wanted.length || wanted.includes(x)), jobs = [...(kind === 'clips' ? [] : ids.map((id) => ['live', id, CHARACTER_IDS[(CHARACTER_IDS.indexOf(id) + 4) % CHARACTER_IDS.length]])), ...(kind === 'live' ? [] : ids.map((id) => ['clips', id]))];
  const puppets = new Map(), get = (id) => { if (!puppets.has(id)) puppets.set(id, new Puppet(id)); return puppets.get(id); };
  for (const [k, [what, a, b]] of jobs.entries()) {
    if (k % of !== i) continue;
    out.push(...(what === 'clips' ? measureClips(get(a)) : measureLive([get(a), get(b)])));
  }
  process.send(out, async () => { await vite.close(); process.exit(0); });
}
