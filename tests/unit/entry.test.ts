import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve('src');
/** What a file cannot start without: its imports without `import()` and without those that are only types. */
function needs(file: string): string[] {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), out: string[] = [];
  for (const [, what = '', from] of text.matchAll(/^(?:import|export(?=[^'"();=]*\bfrom\b))\s+(?:([^'"();=]*?)\s+from\s+)?['"]([^'"]+)['"]/gm)) {
    const only = /^type\b/.test(what) || (/^\{/.test(what) && what.replace(/[{}]/g, '').split(',').filter((x) => x.trim()).every((x) => /^\s*type\s/.test(x)));
    if (!only) out.push(from);
  }
  return out;
}
const find = (from: string, file: string): string | null => {
  const base = from.startsWith('@/') ? join(SRC, from.slice(2)) : from.startsWith('.') ? join(dirname(file), from) : null;
  return base && [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find((f) => /\.tsx?$/.test(f) && existsSync(f)) || null;
};

describe('first load', () => {
  it('shows title and menu without waiting for the 3D library', () => {
    const start = join(SRC, 'main.tsx'), by = new Map<string, string | null>([[start, null]]), queue = [start], bad: string[] = [];
    while (queue.length) {
      const file = queue.shift()!;
      for (const from of needs(file)) {
        if (from === 'three' || from.startsWith('three/')) { const way: string[] = []; for (let f: string | null = file; f; f = by.get(f) ?? null) way.push(f.slice(SRC.length + 1)); bad.push(way.join(' < ')); }
        const next = find(from, file);
        if (next && !by.has(next)) { by.set(next, file); queue.push(next); }
      }
    }
    expect(by.size).toBeGreaterThan(80);
    expect([...new Set(bad)]).toEqual([]);
  });
});
