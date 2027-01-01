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
  it('no comment swallows the code behind it: the sides of all reliefs were gone once, and nothing said so', () => {
    const code = /^(?!\s*(?:\/\/|\*|\/\*)).*?[;{}]\s*\/\/.*;\s*(?:[a-zA-Z_]\w*(?:\.\w+)?\s*(?:[-+*/]?=|\()|(?:float|int|bool|vec[234])\s)/;
    expect(code.test('at += go; // no thin side in2 += go; y = at.y; f( at );')).toBe(true); expect(code.test('at += go; // no thin side; it would tremble')).toBe(false);
    expect(files('src/world').concat(files('src/game/rendering')).flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, i) => (code.test(l) ? [`${f}:${i + 1}`] : [])))).toEqual([]);
  });
  it('an empty place among the bits of a ride is never drawn: it holds -99 everywhere, also as its life', () => {
    const rule = /if \( t < 0\.0 \|\| (.+?) \|\| uCalm > 0\.5 \) \{/.exec(readFileSync('src/world/view/city/RideFx.ts', 'utf8'))?.[1], gone = new Function('t', 'life', `return ${rule}`) as (t: number, life: number) => boolean;
    for (const clock of [0, 60, 2999]) expect(gone(clock + 99, -99)).toBe(true);
    expect(gone(1, 2)).toBe(false); expect(gone(2, 2)).toBe(true);
  });
  it('smoothstep() has a lower edge below the upper edge', () => {
    const all = [...calls('smoothstep')].filter((c) => c.list.length === 3 && !c.list.slice(0, 2).some((e) => Number.isNaN(Number(e))));
    expect(all.length).toBeGreaterThan(40);
    expect(all.filter((c) => Number(c.list[0]) >= Number(c.list[1])).map((c) => c.at)).toEqual([]);
  });
  it('smoothstep() keeps that order where names stand in the edges', () => {
    // what the names stand for is not known here, so all of them get a few values between 0 and 1; edges that cannot be worked out like this are left alone
    const gl = { max: Math.max, min: Math.min, abs: Math.abs, floor: Math.floor, sqrt: Math.sqrt, exp: Math.exp, fract: (x: number) => x - Math.floor(x), fwidth: () => 0.01, mix: (x: number, y: number, t: number) => x + (y - x) * t, clamp: (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x)) };
    const edge = (e: string, v: number): number => {
      const code = e.replace(/(?<![\w.])[A-Za-z_][\w.]*(?!\w*\s*\()/g, String(v));
      if (/[^\w\s.,()+*/-]/.test(code)) return NaN;
      try { return Number(Function(...Object.keys(gl), `return ${code}`)(...Object.values(gl))); } catch { return NaN; }
    };
    const all = [...calls('smoothstep')].filter((c) => c.list.length === 3 && c.list.slice(0, 2).some((e) => Number.isNaN(Number(e)))), known = all.filter((c) => Number.isFinite(edge(c.list[0], 0.5) + edge(c.list[1], 0.5)));
    expect(known.length).toBeGreaterThan(20);
    // the wrong way round for every value: that is no matter of what the names stand for
    expect(known.filter((c) => [0.05, 0.2, 0.5, 0.9].every((v) => edge(c.list[0], v) > edge(c.list[1], v))).map((c) => c.at)).toEqual([]);
  });
  it('the files of the facade are read here, keep their names apart and have what the frame calls', () => {
    // their functions all go into the one shader of the houses: a name without the prefix of its file could meet one of another file, and a missing one turns every house black
    const dir = join('src', 'world', 'view', 'city'), frame = readFileSync(join(dir, 'BuildingsShader.ts'), 'utf8');
    for (const [file, prefix] of [['Walls', 'wl'], ['Windows', 'wn'], ['Art', 'art'], ['Light', 'lt']]) {
      const path = join(dir, `Buildings${file}.ts`), s = readFileSync(path, 'utf8'), made = [...s.matchAll(/^\s*(?:void|bool|int|float|vec[234]|mat[234])\s+(\w+)\s*\(/gm)].map((m) => m[1]);
      expect(files('src'), file).toContain(path);
      expect(made.filter((n) => !n.startsWith(prefix)), file).toEqual([]);
      expect([...new Set([...frame.matchAll(new RegExp(`(?<![\\w.])(${prefix}[A-Z]\\w*)\\(`, 'g'))].map((m) => m[1]))].filter((n) => !made.includes(n)), file).toEqual([]);
      // the houses have nearly as many varyings as a phone allows: the frame hands out what a file needs to know
      expect([...s.matchAll(/^\s*(?:flat\s+)?(?:varying|attribute)\s+\w+/gm)].map((m) => m[0]), file).toEqual([]);
    }
  });
});
