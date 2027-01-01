#!/usr/bin/env node
// Writes the board "Baustelle" (src/store/site.ts reads it) into werkstatt/stand.json of the folder this file lies in. The folder is not part of the
// repository and not of a published build.
//   echo '{"now":{"title":"…","step":"…","steps":["…"],"done":0,"place":{"x":0,"z":0,"heading":0}}}' | node tools/werkstatt.mjs
//   echo '{"item":{"id":"…","title":"…","what":"…","test":"…","limits":"…","state":"TESTED","place":{…},"images":["a.jpg"]}}' | node tools/werkstatt.mjs
// Both can have "target": "robots", "people" or "cars": the nearest of them carry a sign. Without it the building one looks at from the place gets a scaffold all around it.
// An item can also have "area" (Stadt, Licht, …), "commit" (the work it is in: as long as the branch of this folder does not contain it, the page says that it is not in the
// game yet), "turn" (its place in the queue until then) and "reply" (what was done about the last words of the player, it stands below them).
// `now` and `item` only change what they name; `now: null` ends the work, `"remove": ["id"]` takes entries away. `checks` takes the place of the last ones. Paths behind it are pictures that are copied over.
// What the player says on the page comes from there through `receive`, which the server for development uses (vite.config.ts), and lies in werkstatt/antworten.json as well.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TALK = 20;
/** The new board from the old one, what the player has said since and what has changed. `has`: whether the game contains a commit. */
export function update(old, patch, at, answers = [], has = () => true) {
  const site = { now: null, build: {}, ...old, at, items: (old.items ?? []).map((i) => ({ ...i })) }, heard = old.heard ?? old.at ?? '', put = (next) => { site.items = [next, ...site.items.filter((i) => i.id !== next.id)]; };
  // first what was said: a change that comes later is the answer to it
  for (const a of answers.filter((o) => o.at > heard).sort((p, q) => (p.at < q.at ? -1 : 1))) {
    const said = { at: a.at, verdict: a.verdict, words: a.words, ...(a.place && { place: a.place }), ...(a.image && { image: a.image }), ...(a.about && { about: a.about }) };
    site.heard = a.at;
    if (a.verdict === 'WISH') { put({ id: `wunsch-${a.at.replace(/\D/g, '')}`, at: a.at, state: 'OPEN', title: a.words.split('\n')[0].slice(0, 80), what: a.words, place: a.place ?? null, images: a.image ? [a.image] : [], talk: [said] }); continue; }
    for (const i of site.items) if (a.ids.includes(i.id)) {
      i.talk = [...(i.talk ?? []), said].slice(-TALK);
      if (a.verdict === 'FIRST') i.first = true;
      if (a.verdict === 'FIRST' || a.verdict === 'NOTE') continue;
      i.verdict = a.verdict; i.words = a.words;
      if (a.verdict !== 'APPROVED') i.state = 'NEEDS FIX'; else { i.first = false; if (i.state === 'NEEDS FIX') i.state = 'TESTED'; }
    }
  }
  site.heard ??= heard;
  if ('now' in patch) site.now = patch.now && { ...site.now, ...patch.now, at };
  for (const { reply, ...item } of [patch.item, ...(patch.items ?? [])].filter(Boolean)) {
    if (!item.id) throw new Error('an item needs an id');
    const was = site.items.find((i) => i.id === item.id), next = { ...was, at, ...item };
    if (item.commit !== was?.commit) next.inGame = false;
    if (reply) next.talk = [...(next.talk ?? []), { at, reply }].slice(-TALK);
    // what was mended is to be judged anew
    if (item.state && item.state !== was?.state) { next.verdict = null; next.words = ''; if (item.state === 'TESTED' || item.state === 'VERIFIED') next.first = false; }
    put(next);
  }
  if (patch.remove) site.items = site.items.filter((i) => !patch.remove.includes(i.id));
  for (const i of site.items) i.inGame = !i.commit || i.inGame === true || has(i.commit);
  if (patch.checks) site.build = { ...site.build, checks: patch.checks };
  return site;
}

const VERDICTS = ['APPROVED', 'NEEDS FIX', 'REJECTED', 'FIRST', 'NOTE', 'WISH'], IMAGE = /^data:image\/jpeg;base64,(\/9j\/[\w+/=]+)$/;
/** What came from the page, with nothing in it but what belongs there; null when it is no answer. The picture stays apart. */
export function asAnswer(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : ''), ids = Array.isArray(o.ids) ? o.ids.filter((i) => typeof i === 'string' && /^[\w-]{1,60}$/.test(i)).slice(0, 400) : [], words = text(o.words, 5000), p = o.place;
  if (!VERDICTS.includes(o.verdict) || (o.verdict === 'WISH' ? !words : !ids.length)) return null;
  const place = p && [p.x, p.z, p.heading].every((n) => typeof n === 'number' && Math.abs(n) <= 5000) ? { x: p.x, z: p.z, heading: p.heading } : null;
  return { ids, verdict: o.verdict, words, place, about: text(o.about, 1200), picture: IMAGE.exec(o.image)?.[1] ?? null };
}

const json = (file, other) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : other);
/** In one go: the game reads it every two seconds. Windows refuses that while the dev server still holds the file open; then straight into it, the game skips a half written one. */
function write(file, what) {
  const text = JSON.stringify(what, null, 1); writeFileSync(`${file}.neu`, text);
  try { renameSync(`${file}.neu`, file); } catch (e) { if (e.code !== 'EPERM') throw e; writeFileSync(file, text); }
}
/** Several sessions and the page write the same file: one after the other, or the later one would undo the earlier. */
function alone(dir, work) {
  const lock = join(dir, 'sperre'); let left = 200;
  for (;;) {
    try { mkdirSync(lock); break; } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e;
      // whoever holds it that long was stopped in between
      if (!left-- || (existsSync(lock) && Date.now() - statSync(lock).mtimeMs > 8000)) rmSync(lock, { recursive: true, force: true }); else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try { return work(); } finally { rmSync(lock, { recursive: true, force: true }); }
}
/** Brings the board of this folder up to date. */
export function renew(root, patch = {}, answer = null) {
  const dir = join(root, 'werkstatt'), file = join(dir, 'stand.json'), said = join(dir, 'antworten.json'), git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  mkdirSync(join(dir, 'bilder'), { recursive: true });
  return alone(dir, () => {
    const at = new Date().toISOString(), answers = json(said, []);
    if (answer) {
      const { picture, ...a } = answer; a.at = at;
      if (picture && readdirSync(join(dir, 'bilder')).filter((n) => n.startsWith('antwort-')).length < 400) { a.image = `antwort-${at.replace(/\D/g, '')}.jpg`; writeFileSync(join(dir, 'bilder', a.image), Buffer.from(picture, 'base64')); }
      answers.unshift(a); write(said, answers);
    }
    const site = update(json(file, {}), patch, at, answers, (commit) => { try { git('merge-base', '--is-ancestor', commit, 'HEAD'); return true; } catch { return false; } });
    const points = git('log', '-14', '--format=%h%x09%cI%x09%s').split('\n').map((l) => { const [commit, when, text] = l.split('\t'); return { commit, at: when, text }; });
    site.build = { checks: [], ...site.build, version: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, commit: points[0].commit, at: points[0].at, points, files: git('show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean) };
    write(file, site); return site;
  });
}

const MOST = 4_000_000;
/** POST from the page. Only JSON, which the page of somebody else cannot send here without being asked first. */
export const receive = (root) => (req, res) => {
  const end = (code) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(`{"ok":${code === 200}}`); };
  if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) { end(405); return; }
  const parts = []; let size = 0;
  req.on('data', (d) => { size += d.length; if (size <= MOST) parts.push(d); });
  req.on('end', () => {
    if (size > MOST) { end(413); return; }
    try { const a = asAnswer(JSON.parse(Buffer.concat(parts).toString('utf8'))); if (!a) { end(400); return; } renew(root, {}, a); end(200); } catch (e) { console.error('Baustelle:', e.message); end(e instanceof SyntaxError ? 400 : 500); }
  });
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('..', import.meta.url)), input = process.stdin.isTTY ? '' : readFileSync(0, 'utf8').trim(), patch = input ? JSON.parse(input) : {};
  mkdirSync(join(root, 'werkstatt/bilder'), { recursive: true });
  for (const p of process.argv.slice(2)) copyFileSync(p, join(root, 'werkstatt/bilder', basename(p)));
  const site = renew(root, patch), open = site.items.filter((i) => i.state === 'OPEN' || i.state === 'NEEDS FIX');
  console.log(`board: ${site.items.length} items, ${site.build.commit}${open.length ? `; open: ${open.map((i) => `${i.first ? 'FIRST ' : ''}${i.id} (${i.words || i.title})`).join(', ')}` : ''}`);
}
