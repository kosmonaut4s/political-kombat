import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARENAS } from '@/game/arenas';
import { buildFighterDef } from '@/game/characters/derive';
import { ROSTER, STAT_BUDGET } from '@/game/characters/roster';
import { moveLength } from '@/game/combat/baseMoves';
import { STORY } from '@/game/modes/story';

const asset = (p: string) => new URL(`../../public/${p}`, import.meta.url);

describe('characters', () => {
  it('has twelve different fighters', () => {
    expect(ROSTER).toHaveLength(12);
    expect(new Set(ROSTER.map((c) => c.id)).size).toBe(12);
    expect(new Set(ROSTER.map((c) => c.alias)).size).toBe(12);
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
  it.each(ROSTER.map((c) => [c.id, c] as const))('%s has consistent moves', (_id, c) => {
    const def = buildFighterDef(c);
    for (const m of Object.values(def.moves)) {
      const len = moveLength(m);
      for (const h of m.hits) { expect(h.at + h.dur, m.id).toBeLessThanOrEqual(len); expect(h.box.x1).toBeGreaterThan(h.box.x0); expect(h.box.y1).toBeGreaterThan(h.box.y0); }
      if (m.projectile) expect(m.projectile.at).toBeLessThan(len);
      if (m.counterInto) expect(def.moves[m.counterInto], m.id).toBeDefined();
      if (m.kind === 'special') { expect(m.cost).toBeGreaterThan(0); expect(m.cost).toBeLessThanOrEqual(100); expect(m.info).toBeTruthy(); }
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
    expect(size(files)).toBeLessThan(30);
    for (const f of files.filter((x) => x.endsWith('.glb'))) expect(size([f]), f).toBeLessThan(2);
  });
  it('the manifest points to existing icons', () => {
    const m = JSON.parse(readFileSync(asset('manifest.webmanifest'), 'utf8')) as { icons: { src: string; sizes: string }[] };
    expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const i of m.icons) expect(existsSync(asset(i.src)), i.src).toBe(true);
  });
});
