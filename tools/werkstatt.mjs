#!/usr/bin/env node
// Writes the board "Baustelle" (src/store/site.ts reads it) into werkstatt/stand.json of the folder this file lies in. The folder is not part of the
// repository and not of a published build.
//   echo '{"now":{"title":"…","step":"…","steps":["…"],"done":0,"place":{"x":0,"z":0,"heading":0}}}' | node tools/werkstatt.mjs
//   echo '{"item":{"id":"…","title":"…","what":"…","test":"…","limits":"…","state":"TESTED","place":{…},"images":["a.jpg"]}}' | node tools/werkstatt.mjs
// Both can have "target": "robots", "people" or "cars": the nearest of them carry a sign. Without it the building one looks at from the place gets a scaffold all around it.
// `now` and `item` only change what they name; `now: null` ends the work. `checks` takes the place of the last ones. Paths behind it are pictures that are copied over.
// With FEEDBACK=<feedback.json of the game server> the answers of the player come along.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The new board from the old one and what has changed. `answers`: the messages of the player, the newest first. */
export function update(old, patch, at, answers = []) {
  const site = { items: [], now: null, build: {}, ...old, at };
  if ('now' in patch) site.now = patch.now && { ...site.now, ...patch.now, at };
  for (const item of [patch.item, ...(patch.items ?? [])].filter(Boolean)) {
    if (!item.id) throw new Error('an item needs an id');
    const was = site.items.find((i) => i.id === item.id), next = { ...was, at, ...item };
    // what was mended is to be judged anew
    if (was?.verdict && item.state && item.state !== was.state) { next.verdict = null; next.words = ''; next.judged = at; }
    site.items = [next, ...site.items.filter((i) => i.id !== item.id)];
  }
  for (const i of site.items) {
    const said = answers.map((a) => ({ at: a.at, m: /^\[Baustelle ([^\]]+)\] (APPROVED|NEEDS FIX|REJECTED): ?([\s\S]*)$/.exec(a.text) })).find(({ m, at: when }) => m?.[1] === i.id && when > (i.judged ?? ''));
    if (said) { i.verdict = said.m[2]; i.words = said.m[3]; if (i.verdict !== 'APPROVED') i.state = 'NEEDS FIX'; }
  }
  if (patch.checks) site.build = { ...site.build, checks: patch.checks };
  return site;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('..', import.meta.url)), dir = join(root, 'werkstatt'), file = join(dir, 'stand.json'), git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
  const input = process.stdin.isTTY ? '' : readFileSync(0, 'utf8').trim(), patch = input ? JSON.parse(input) : {};
  mkdirSync(join(dir, 'bilder'), { recursive: true });
  for (const p of process.argv.slice(2)) copyFileSync(p, join(dir, 'bilder', basename(p)));
  const answers = process.env.FEEDBACK && existsSync(process.env.FEEDBACK) ? JSON.parse(readFileSync(process.env.FEEDBACK, 'utf8')).items : [];
  const site = update(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, patch, new Date().toISOString(), answers);
  const points = git('log', '-14', '--format=%h%x09%cI%x09%s').split('\n').map((l) => { const [commit, at, text] = l.split('\t'); return { commit, at, text }; });
  site.build = { checks: [], ...site.build, version: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, commit: points[0].commit, at: points[0].at, points, files: git('show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean) };
  // in one go: the game reads it every two seconds. Windows refuses that while the dev server still holds the file open; then straight into it, the game skips a half written one
  const text = JSON.stringify(site, null, 1); writeFileSync(`${file}.neu`, text);
  try { renameSync(`${file}.neu`, file); } catch (e) { if (e.code !== 'EPERM') throw e; writeFileSync(file, text); }
  const open = site.items.filter((i) => i.verdict && i.verdict !== 'APPROVED'); console.log(`board: ${site.items.length} items, ${site.build.commit}${open.length ? `; to mend: ${open.map((i) => `${i.id} (${i.words})`).join(', ')}` : ''}`);
}
