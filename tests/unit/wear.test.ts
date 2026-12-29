import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR, sanitizeAvatar } from '@/game/characters/storyAvatar';
import { EMOTES, EXTRAS, sanitizeWorn, TITLES, withWorn, wornOf } from '@/world/actor/wear';
// @ts-expect-error the server is plain JavaScript
import { ITEMS } from '../../server/src/catalog.js';

const things = ITEMS as readonly { id: string; kind: string; name: string }[];
describe('things from the shop', () => {
  it('the game knows everything that can be bought and worn, under the same name', () => {
    for (const { id, kind, name } of things) { if (kind === 'upgrade') continue; expect(sanitizeWorn({ [kind]: id }), id).toEqual({ [kind]: id }); if (kind === 'title') expect(TITLES[id]).toBe(name); if (kind === 'emote') expect(EXTRAS[id].name).toBe(name); }
  });
  it('takes nothing unknown from the network', () => {
    expect(sanitizeWorn({ skin: 'toString', colour: 3, title: '<b>', nix: 'x', pattern: ['muster-karo'] })).toEqual({}); expect(sanitizeWorn(null)).toEqual({}); expect(wornOf('{')).toEqual({}); expect(wornOf('null')).toEqual({});
  });
  it('tells the others what is worn, never more than the server takes, and an older game still reads the figure', () => {
    const most = Object.fromEntries(['skin', 'colour', 'pattern', 'accessory', 'emote', 'title'].map((k) => [k, things.filter((t) => t.kind === k).sort((a, b) => b.id.length - a.id.length)[0].id]));
    const me = { ...DEFAULT_AVATAR, name: 'W'.repeat(22), hero: 'sprechzettel', style: 'alle' }, look = withWorn(me, most);
    expect(look.length).toBeLessThanOrEqual(400); expect(wornOf(look)).toEqual({ ...most, emote: undefined }); expect(sanitizeAvatar(JSON.parse(look))).toMatchObject({ name: me.name, hero: me.hero });
    expect(wornOf(withWorn({ ...me, name: '"'.repeat(200) }, most))).toEqual({}); expect(withWorn(me, {})).toBe(JSON.stringify(me));
  });
  it('every gesture is a recorded movement', () => {
    const { clips } = JSON.parse(readFileSync('public/assets/motion/motion.json', 'utf8')) as { clips: Record<string, unknown> };
    for (const e of [...EMOTES, ...Object.values(EXTRAS)]) expect(clips, e.id).toHaveProperty(e.clip);
  });
});
