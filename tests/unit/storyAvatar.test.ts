import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { buildFighterDef } from '@/game/characters/derive';
import { HEROES } from '@/game/characters/heroes';
import { CHARACTER_IDS, STAT_BUDGET, getCharacter, hudName } from '@/game/characters/roster';
import { appearance, avatarConfig, avatarName, BODIES, DEFAULT_AVATAR, FACES, HAIR_NAMES, HAIR_OFFERED, NAME_MAX, sanitizeAvatar, STORY_HERO } from '@/game/characters/storyAvatar';
import { translate } from '@/i18n';
import { lookOf } from '@/game/effects/skills/looks';
import { STORY } from '@/game/modes/story';
import { portraitUrl, standInUrl } from '@/services/media';
import { useProgress } from '@/store/progress';
import { useRun } from '@/store/run';
import { sanitizeProfile, useStoryAvatar } from '@/store/storyAvatar';
import { useStyle } from '@/store/style';

const original = useRun.getInitialState();
afterEach(() => { useRun.setState(original, true); useStoryAvatar.setState(useStoryAvatar.getInitialState(), true); useStyle.setState(useStyle.getInitialState(), true); vi.unstubAllGlobals(); });

describe('story avatar', () => {
  it('accepts only known presets and strips control characters from names', () => {
    const avatar = sanitizeAvatar({ body: '../../x', face: -1, hair: 1.2, skin: NaN, cut: 999, hairColor: 4, outfitColor: '1', name: '\u202e' + 'A'.repeat(40) });
    expect(avatar).toEqual({ ...DEFAULT_AVATAR, hairColor: 4, name: 'A'.repeat(NAME_MAX) });
    expect(avatarConfig(sanitizeAvatar({ name: '  ' })).name).toBe('Alex');
  });
  it('keeps emojis and scripts whose signs are joined by an invisible one, and turns nothing around', () => {
    const pilot = '\u{1F469}\u200d\u{1F680}';
    expect(sanitizeAvatar({ name: pilot }).name).toBe(pilot);
    expect(sanitizeAvatar({ name: '\u202eAda\u2066\ufeff' }).name).toBe('Ada');
    expect(avatarConfig(sanitizeAvatar({ name: '\u200d \u200c' })).name).toBe('Alex');
  });
  it('does not offer the hair that is full of holes, and a figure stored with it gets another', () => {
    expect(HAIR_OFFERED.map((i) => HAIR_NAMES[i])).not.toContain('Afro');
    expect(sanitizeAvatar({ hair: 2 }).hair).toBe(DEFAULT_AVATAR.hair);
    for (const i of HAIR_OFFERED) expect(sanitizeAvatar({ hair: i }).hair).toBe(i);
  });
  it('has combos like everybody else, named in both languages and with something to see', () => {
    const c = avatarConfig(DEFAULT_AVATAR), def = buildFighterDef(c);
    expect(c.combos.length).toBeGreaterThanOrEqual(3);
    for (const r of c.combos) {
      expect(def.routes[c.combos.indexOf(r)]).toBe(r);
      expect(translate(r.name, 'en')).not.toBe(r.name);
      if (r.ender) { expect(def.moves[r.ender.id]).toBeDefined(); expect(lookOf(r.ender)?.hit).toBeDefined(); }
    }
  });
  it('is kept for playing offline, wherever its model lies', () => {
    const rule = /urlPattern: .*?(\/\\\/assets.*\/)\.test/.exec(readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8'))![1];
    expect(new RegExp(rule.slice(1, -1)).test(`/${avatarConfig(DEFAULT_AVATAR).model}`)).toBe(true);
  });
  it('only restores a compatible local portrait', () => {
    const key = appearance(DEFAULT_AVATAR), url = 'data:image/webp;base64,dGVzdA==';
    expect(sanitizeProfile({ entered: true, picture: { key, url } }).picture?.url).toBe(url);
    expect(sanitizeProfile({ picture: { key, url: 'https://example.org/picture.webp' } }).picture).toBeNull();
    expect(sanitizeProfile({ avatar: { skin: 2 }, picture: { key, url } }).picture).toBeNull();
  });
  it('asks everybody once who they are, also with a profile from before there were heroes', () => {
    expect(sanitizeProfile({ entered: true, avatar: { name: 'Mika' } })).toMatchObject({ entered: true, chosen: false, avatar: { name: 'Mika' } });
    expect(sanitizeProfile({ chosen: 'yes' }).chosen).toBe(false); expect(sanitizeProfile({ chosen: true }).chosen).toBe(true);
    useStoryAvatar.getState().choose(); expect(useStoryAvatar.getState()).toMatchObject({ chosen: true, entered: false }); expect(useStoryAvatar.getState().avatar.hero).toBeUndefined();
  });
  it('is a hero with their own name, portrait and abilities, and keeps what belongs to the own figure', () => {
    vi.stubGlobal('document', { baseURI: 'http://localhost/' });
    const { update, setPicture, choose } = useStoryAvatar.getState(), url = 'data:image/webp;base64,dGVzdA=='; expect(portraitUrl(STORY_HERO)).toBe(standInUrl());
    update({ name: 'Mika', face: 1 }); setPicture(appearance(useStoryAvatar.getState().avatar), url); expect(portraitUrl(STORY_HERO)).toBe(url);
    for (const h of HEROES) {
      useStyle.getState().setStyle('scholz'); choose(h.id);
      const { avatar } = useStoryAvatar.getState(), c = getCharacter(STORY_HERO);
      expect([avatarName(avatar), hudName(c, true), portraitUrl(STORY_HERO)]).toEqual([h.name, h.name, expect.stringMatching(`assets/ui/hero_${h.id}(\\.\\w+)?\\.webp$`)]);
      expect(c.specials.map((m) => m.name)).toEqual(h.specials.map((m) => m.name));
    }
    choose('nobody'); expect(useStoryAvatar.getState().avatar.hero).toBeUndefined();
    expect(avatarName(useStoryAvatar.getState().avatar)).toBe('Mika'); expect(portraitUrl(STORY_HERO)).toBe(url);
    choose('elfe'); update({ skin: 3 }); expect(useStoryAvatar.getState().picture).toBeNull();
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
