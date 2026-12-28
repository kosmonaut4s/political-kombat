// Asks a running server from outside whether it is the version in this folder, and whether it answers. Used after a deploy:
//   node smoke.mjs https://political-kombat-online.fly.dev
import { readFileSync } from 'node:fs';
import WebSocket from 'ws';

const base = (process.argv[2] ?? 'http://localhost:8080').replace(/\/$/, ''), patience = Number(process.env.PATIENCE_MS ?? 120_000);
const want = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')).version;

async function json(path) {
  const r = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`${path} antwortet mit ${r.status}`);
  return r.json();
}
/** The line the fights go over. A ping needs no room, so the statistics do not notice anything. */
const line = () => new Promise((done, fail) => {
  const ws = new WebSocket(base.replace(/^http/, 'ws'), { origin: process.env.GAME_ORIGIN ?? 'https://pk.pixelmine.online', handshakeTimeout: 10_000 });
  const late = setTimeout(() => { ws.terminate(); fail(new Error('die Leitung für Online-Kämpfe antwortet nicht')); }, 10_000);
  ws.on('open', () => ws.send(JSON.stringify({ t: 'ping', at: 1 })));
  ws.on('message', (m) => { if (JSON.parse(m).t !== 'pong') return; clearTimeout(late); ws.close(); done(); });
  ws.on('error', (e) => { clearTimeout(late); fail(e); });
});

const end = Date.now() + patience;
for (;;) {
  let why;
  try {
    const { version } = await json('/health');
    if (version !== want) throw new Error(`es läuft noch ${version ? `Fassung ${version}` : 'eine Fassung vor 0.3.2'}, erwartet ist ${want}`);
    await json('/config'); await line();
    console.log(`Server ${version} läuft und antwortet.`);
    break;
  } catch (e) { why = e.cause?.message ?? e.message; }
  if (Date.now() > end) { console.error(`::error title=Server::${base}: ${why}`); process.exitCode = 1; break; }
  await new Promise((r) => setTimeout(r, Math.min(5000, patience)));
}
