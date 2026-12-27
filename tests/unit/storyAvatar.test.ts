import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { buildFighterDef } from '@/game/characters/derive';
import { CHARACTER_IDS, STAT_BUDGET, getCharacter, hudName } from '@/game/characters/roster';
import { appearance, avatarConfig, BODIES, DEFAULT_AVATAR, FACES, NAME_MAX, sanitizeAvatar, STORY_HERO } from '@/game/characters/storyAvatar';
import { STORY } from '@/game/modes/story';
import { useProgress } from '@/store/progress';
import { useRun } from '@/store/run';
import { sanitizeProfile, useStoryAvatar } from '@/store/storyAvatar';

const original = useRun.getInitialState();
afterEach(() => { useRun.setState(original, true); useStoryAvatar.setState(useStoryAvatar.getInitialState(), true); });

describe('story avatar', () => {
  it('accepts only known presets and strips control characters from names', () => {
    const avatar = sanitizeAvatar({ body: '../../x', face: -1, hair: 1.2, skin: NaN, cut: 999, hairColor: 4, outfitColor: '1', name: '\u202e' + 'A'.repeat(40) });
    expect(avatar).toEqual({ ...DEFAULT_AVATAR, hairColor: 4, name: 'A'.repeat(NAME_MAX) });
    expect(avatarConfig(sanitizeAvatar({ name: '  ' })).name).toBe('Alex');
  });
  it('only restores a compatible local portrait', () => {
    const key = appearance(DEFAULT_AVATAR), url = 'data:image/webp;base64,dGVzdA==';
    expect(sanitizeProfile({ entered: true, picture: { key, url } }).picture?.url).toBe(url);
    expect(sanitizeProfile({ picture: { key, url: 'https://example.org/picture.webp' } }).picture).toBeNull();
    expect(sanitizeProfile({ avatar: { skin: 2 }, picture: { key, url } }).picture).toBeNull();
  });
  it('uses the new fighter for every chapter and rematches, with unchanged opponents, stats budget and ordinary picks', () => {
    const s = useRun.getState(), done = useProgress.getState().story;
    s.pick(0, { id: 'merz', outfit: 2 });
    useStoryAvatar.getState().update({ body: 'female', name: 'Die Stern', face: 2, cut: 1, hair: 4 }); useStoryAvatar.getState().enter();
    expect(CHARACTER_IDS).not.toContain(STORY_HERO);
    const c = getCharacter(STORY_HERO), def = buildFighterDef(c);
    expect(hudName(c, true)).toBe('Die Stern');
    expect(c.model).toBe('assets/story/female-2.glb');
    expect(Object.values(c.stats).reduce((a, b) => a + b, 0)).toBe(STAT_BUDGET);
    expect(Object.keys(def.moves)).toEqual(expect.arrayContaining(['sp0', 'sp1', 'sp2', 'ult']));
    STORY.forEach((chapter, i) => { s.setMode('story'); s.begin(i); expect(useRun.getState().fight?.players.map((p) => p.id)).toEqual([STORY_HERO, chapter.opponent]); s.next(); expect(useRun.getState().fight?.players[0].id).toBe(STORY_HERO); });
    expect(useProgress.getState().story).toBe(done);
    s.setMode('training'); s.begin();
    expect(useRun.getState().fight?.players[0]).toMatchObject({ id: 'merz', outfit: 2 });
  });
  it('delivers skinned meshes for all real hair and clothing choices on each face', () => {
    for (const body of BODIES) for (let face = 0; face < FACES.length; face++) {
      const model = avatarConfig({ ...DEFAULT_AVATAR, body, face }).model;
      const dir = model.split('/').slice(0, -1).join('/'), all = readdirSync(new URL(`../../brand/${dir}`, import.meta.url)).filter((n) => n.startsWith(`${model.split('/').at(-1)}.b64`)).sort(), parts = all.some((n) => n.endsWith('.b64')) ? all.filter((n) => n.endsWith('.b64')) : all; const raw = Buffer.from(parts.map((n) => readFileSync(new URL(`../../brand/${dir}/${n}`, import.meta.url), 'utf8')).join(''), 'base64');
      const doc = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString()) as { nodes: { name: string; skin?: number }[] };
      const names = doc.nodes.filter((n) => n.skin === 0).map((n) => n.name);
      expect(names).toEqual(expect.arrayContaining(['m_skin','m_shoes', ...[0,1,2,3,4].map((i) => `m_hair_${i}`), ...[0,1,2].map((i) => `m_suit_${i}`)]));
    }
  });
});
