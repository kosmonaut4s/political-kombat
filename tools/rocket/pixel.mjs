// The cubes of the rocket of PixelMine, as the other end of the flight shows it: node tools/rocket/pixel.mjs <.../spiel/05_spielmodi/projekt_mond.js> public/assets/rocket/pixel.json
import { readFileSync, writeFileSync } from 'node:fs';
const [, , from, to] = process.argv, text = readFileSync(from, 'utf8'), a = text.indexOf('(function(){\nconst G0='), b = text.indexOf('\n})();', a); if (a < 0 || b < 0) throw new Error('The plan of the rocket was not found');
const at = new Map(), key = (x, y, z) => `${x},${y},${z}`, grid = { cm: 0, set: (x, y, z, c) => at.set(key(x, y, z), [x, y, z, c]), del: (x, y, z) => at.delete(key(x, y, z)) };
const VXM = { MATS: { gloss: 0, metal: 1, rubber: 2 }, def: (_n, _o, build) => build({ seg: () => grid }) };
// our own file, and nothing but formulas
new Function('window', text.slice(a, b + 6))({ VXM });
const colours = [], index = new Map(), bytes = [];
for (const [x, y, z, c] of at.values()) {
  if ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([i, j, k]) => at.has(key(x + i, y + j, z + k)))) continue;
  const k = c.join(); if (!index.has(k)) { index.set(k, colours.length); colours.push([c[0], c[1], c[2], c[3] ?? 0]); } bytes.push(x + 64, y, z + 64, index.get(k));
}
writeFileSync(to, JSON.stringify({ high: 121, colours, cubes: Buffer.from(bytes).toString('base64') })); console.log(at.size, 'cubes,', bytes.length / 4, 'outside,', colours.length, 'colours');
