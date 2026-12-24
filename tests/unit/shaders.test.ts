import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Splits the arguments of a call; `i` is the position behind the opening bracket. */
function args(s: string, i: number): { list: string[]; end: number } {
  const list: string[] = [];
  let depth = 0, from = i;
  for (; i < s.length; i++) {
    const c = s[i];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (!depth--) return { list: [...list, s.slice(from, i).trim()], end: i }; }
    else if (c === ',' && !depth) { list.push(s.slice(from, i).trim()); from = i + 1; }
  }
  return { list, end: i };
}
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
function* calls(name: string) {
  for (const f of files('src')) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(new RegExp(`(?<![\\w.])${name}\\(`, 'g'))) yield { at: `${f}: ${s.slice(m.index, m.index + 70)}`, list: args(s, m.index + m[0].length).list };
  }
}
/** The whole expression is one call that cannot return a negative number. */
const guarded = (e: string): boolean => {
  if (e.startsWith('1.0 - saturate(')) return args(e, 15).end === e.length - 1;
  const m = /^(max|abs|saturate|clamp)\(/.exec(e);
  return !!m && args(e, m[0].length).end === e.length - 1;
};

// GLSL leaves these cases open. Some drivers return "not a number", which the bloom turns into glaring lines across the picture.
describe('shader maths is defined on every graphics driver', () => {
  it('pow() never gets a base that can be negative', () => {
    const all = [...calls('pow')];
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((c) => !guarded(c.list[0])).map((c) => c.at)).toEqual([]);
  });
  it('smoothstep() has a lower edge below the upper edge', () => {
    const all = [...calls('smoothstep')].filter((c) => c.list.length === 3 && !c.list.slice(0, 2).some((e) => Number.isNaN(Number(e))));
    expect(all.length).toBeGreaterThan(40);
    expect(all.filter((c) => Number(c.list[0]) >= Number(c.list[1])).map((c) => c.at)).toEqual([]);
  });
});
