import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARENAS } from '@/game/arenas';
import { buildFighterDef } from '@/game/characters/derive';
import { BOSS_IDS, ROSTER, STAT_BUDGET } from '@/game/characters/roster';
import { moveLength } from '@/game/combat/baseMoves';
import { STORY } from '@/game/modes/story';

const asset = (p: string) => new URL(`../../public/${p}`, import.meta.url);

describe('characters', () => {
  it('has fifteen different fighters, three of them bosses', () => {
    expect(ROSTER).toHaveLength(15);
    expect(new Set(ROSTER.map((c) => c.id)).size).toBe(15);
    expect(new Set(ROSTER.map((c) => c.alias)).size).toBe(15);
    expect(BOSS_IDS).toHaveLength(3);
  });
  it.each(ROSTER.map((c) => [c.id, c] as const))('%s is complete and fair', (id, c) => {
    // nobody gets more points than anybody else
    expect(Object.values(c.stats).reduce((a, b) => a + b, 0)).toBe(STAT_BUDGET);
    for (const v of Object.values(c.stats)) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(10); }
    expect(existsSync(asset(c.model))).toBe(true);
    expect(existsSync(asset(`assets/ui/portrait_${id}.webp`))).toBe(true);
    expect(c.specials.map((m) => m.id)).toEqual(['sp0', 'sp1', 'sp2']);
    expect(c.finishers.length).toBeGreaterThanOrEqual(2);
    expect(c.finishers.length).toBeLessThanOrEqual(3);
    expect(c.outfits.length).toBeGreaterThanOrEqual(3);
    expect(c.combos.length).toBeGreaterThanOrEqual(3);
  });
  it.each(ROSTER.map((c) => [c.id, c] as const))('the model of %s has all parts the game moves and draws', (id, c) => {
    const glb = readFileSync(asset(c.model)), gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh?: number }[]; meshes: { extras?: { targetNames?: string[] }; primitives: { indices: number }[] }[]; accessors: { count: number }[]; skins: { joints: number[] }[] };
    const parts = gltf.nodes.filter((n) => n.mesh !== undefined), face = parts.find((n) => n.name === 'm_face');
    expect(parts.map((n) => n.name)).toEqual(expect.arrayContaining(['m_body', 'm_face']));
    expect(gltf.meshes[face!.mesh!]!.extras?.targetNames).toEqual(['angry', 'pain', 'smile', 'open']);
    // glasses are a mesh of their own exactly where the roster gives them a colour
    expect(parts.some((n) => n.name === 'm_glasses')).toBe(typeof c.look.glasses === 'string');
    expect(gltf.skins[0]!.joints).toHaveLength(67);
    expect(gltf.meshes.reduce((n, m) => n + gltf.accessors[m.primitives[0]!.indices]!.count / 3, 0)).toBeLessThan(43000);
    for (const k of ['c', 'n', 'm']) expect(existsSync(asset(`assets/textures/sculpt_${id}_${k}.webp`)), k).toBe(true);
  });
  it.each(ROSTER.map((c) => [c.id, c] as const))('%s has consistent moves', (_id, c) => {
    const def = buildFighterDef(c);
    for (const m of Object.values(def.moves)) {
      const len = moveLength(m);
      for (const h of m.hits) { expect(h.at + h.dur, m.id).toBeLessThanOrEqual(len); expect(h.box.x1).toBeGreaterThan(h.box.x0); expect(h.box.y1).toBeGreaterThan(h.box.y0); }
      if (m.projectile) expect(m.projectile.at).toBeLessThan(len);
      if (m.counterInto) expect(def.moves[m.counterInto], m.id).toBeDefined();
      // the fury of a boss comes from the rules, nobody pays for it or picks it from the move list
      if (m.kind === 'special' && m.id !== 'fury') { expect(m.cost).toBeGreaterThan(0); expect(m.cost).toBeLessThanOrEqual(100); expect(m.info).toBeTruthy(); }
    }
    for (const r of def.routes) { expect(r.name).toBeTruthy(); expect(r.seq.length).toBeGreaterThan(1); if (r.ender) expect(def.moves[r.ender.id]).toBeDefined(); }
  });
  it('does not put quotations into anyone’s mouth', () => {
    expect(ROSTER.flatMap((c) => [c.tagline, c.description]).join('\n')).not.toMatch(/[„“”«»"]/);
    // the narrator may read out signs, but nobody speaks
    for (const line of STORY.flatMap((s) => [...s.before, ...s.after])) expect(line).not.toMatch(/\b(sag|ruf|rief|mein|antwort|erklär|flüster|behaupt|versprich|versprach)\w*[^.!?]{0,60}[„"«»]/i);
  });
});

describe('arenas and story', () => {
  it('every arena has its picture and its own module', () => {
    expect(ARENAS).toHaveLength(6);
    for (const a of ARENAS) { expect(existsSync(asset(`assets/ui/arena_${a.id}.webp`)), a.id).toBe(true); expect(existsSync(new URL(`../../src/game/arenas/${a.id}.ts`, import.meta.url)), a.id).toBe(true); }
  });
  it('every chapter refers to existing characters and places', () => {
    for (const c of STORY) { expect(ROSTER.some((r) => r.id === c.opponent), c.opponent).toBe(true); expect(ARENAS.some((a) => a.id === c.arena), c.arena).toBe(true); expect(c.before.length).toBeGreaterThan(0); expect(c.after.length).toBeGreaterThan(0); }
  });
});

describe('assets', () => {
  const list = (dir: string): string[] => readdirSync(asset(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const files = list('assets');
  it('every file is listed in the asset register', () => {
    const doc = readFileSync(new URL('../../ASSET_REGISTER.md', import.meta.url), 'utf8');
    const missing = files.filter((f) => ![f, `${f.split('/').slice(0, -1).join('/')}/*`].some((k) => doc.includes(k)));
    expect(missing).toEqual([]);
  });
  it('stays small enough for a phone connection', () => {
    const size = (l: string[]) => l.reduce((s, f) => s + statSync(asset(f)).size, 0) / 1e6;
    // everything together; a fight only loads its two figures and one arena
    expect(size(files)).toBeLessThan(32);
    for (const c of ROSTER) expect(size(files.filter((f) => f === c.model || f.includes(`/sculpt_${c.id}_`))), c.id).toBeLessThan(2.1);
    expect(size(files.filter((f) => f.startsWith('assets/textures/env/')))).toBeLessThan(3);
  });
  it('contains no figure and no texture that the game does not use', () => {
    const look = ROSTER.map((c) => JSON.stringify(c.look)).join(), src = readdirSync(new URL('../../src/game', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(`../../src/game/${f}`, import.meta.url), 'utf8')).join();
    const used = (f: string) => { const n = f.split('/').at(-1)!.replace(/\.webp$/, ''), bare = n.replace(/^(skin|eye|brow|hair|x)_/, '').replace(/_[nr]$/, ''); return n.startsWith('sculpt_') ? ROSTER.some((c) => n.startsWith(`sculpt_${c.id}_`)) : look.includes(bare) || src.includes(n) || src.includes(bare); };
    expect(files.filter((f) => f.startsWith('assets/textures/') && !used(f))).toEqual([]);
    expect(files.filter((f) => f.endsWith('.glb')).sort()).toEqual(ROSTER.map((c) => c.model).sort());
  });
  it('the manifest points to existing icons', () => {
    const m = JSON.parse(readFileSync(asset('manifest.webmanifest'), 'utf8')) as { icons: { src: string; sizes: string }[] };
    expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const i of m.icons) expect(existsSync(asset(i.src)), i.src).toBe(true);
  });
});
