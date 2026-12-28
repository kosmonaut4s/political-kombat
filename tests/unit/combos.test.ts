import { afterAll, describe, expect, it } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { CHARACTER_IDS, getCharacter, ROSTER } from '@/game/characters/roster';
import { STORY_HERO } from '@/game/characters/storyAvatar';
import { owners, styles } from '@/game/characters/styles';
import { BASE_MOVES } from '@/game/combat/baseMoves';
import { STAGE_HALF } from '@/game/combat/constants';
import { step } from '@/game/combat/sim';
import { Btn, type FighterDef, type SimEnv, type Token } from '@/game/combat/types';
import { ComboPlayer } from '@/game/core/ComboPlayer';
import { type Control, FightSession } from '@/game/core/FightSession';
import type { FightView } from '@/game/rendering/FightView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { useSettings } from '@/store/settings';
import { STYLE_KEY, useStyle } from '@/store/style';
import { fight, RULES } from './helpers';

const STYLES = styles().map((s) => s.id);
afterAll(() => useStyle.getState().setStyle('alle'));
const hero = (style: string) => { useStyle.getState().setStyle(style); return buildFighterDef(getCharacter(STORY_HERO)); };

/** Plays a sequence against somebody who stands there. `strikes`: now and then they strike, a counter needs that. */
function show(def: FighterDef, foe: FighterDef, seq: readonly Token[], { who = 0, energy, edge = false, strikes = seq[0] === 'CT' }: { who?: 0 | 1; energy?: number; edge?: boolean; strikes?: boolean } = {}) {
  const env: SimEnv = { def: who ? [foe, def] : [def, foe], rules: { ...RULES, startEnergy: energy } }, s = fight(env, 2.7), player = new ComboPlayer(def, seq), names: string[] = [];
  if (edge) { const side = who ? -1 : 1; s.f[who].x = side * (STAGE_HALF - 0.84); s.f[who ? 0 : 1].x = side * STAGE_HALF; }
  // `best`: blows in one string without a gap
  let best = 0, frames = 0, tail = 0;
  for (let mine: number | null = 0; tail < 160; frames++) {
    if (mine !== null) mine = player.next(s, who);
    if (mine === null) tail++;
    const theirs = strikes && s.frame % 90 === 60 ? Btn.HP : 0;
    step(s, who ? [theirs, mine ?? 0] : [mine ?? 0, theirs], env);
    for (const e of s.events) { if (e.t === 'combo' && e.who === who) names.push(e.name); if (e.t === 'hit' && e.by === who) best = Math.max(best, s.f[who].comboHits); }
  }
  return { names, best, frames: frames - tail };
}

describe('styles of the own figure', () => {
  it('has all sequences of the game in one style and every fighter in one of their own', () => {
    const all = ROSTER.flatMap((c) => c.combos), seqs = new Set(all.map((r) => r.seq.join())), mine = (useStyle.getState().setStyle('alle'), getCharacter(STORY_HERO).combos);
    expect([all.length, seqs.size]).toEqual([45, 25]);
    expect(new Set(mine.map((r) => r.seq.join()))).toEqual(seqs);
    expect(mine).toHaveLength(25);
    expect(STYLES).toEqual(['alle', ...CHARACTER_IDS]);
    // a shared sequence ends with a blow of its own as soon as one of its owners has one
    for (const r of mine) expect(!!r.ender, r.name).toBe(all.some((x) => x.ender && x.seq.join() === r.seq.join()));
    expect(owners(mine[0])).toHaveLength(8);
    expect(owners(mine[0])[0].combos).toContain(mine[0]);
    for (const c of ROSTER) {
      useStyle.getState().setStyle(c.id);
      const x = getCharacter(STORY_HERO), def = buildFighterDef(x), theirs = buildFighterDef(c);
      expect(x).toMatchObject({ id: STORY_HERO, combos: c.combos, specials: c.specials });
      for (const id of ['ult', 'answer', ...c.combos.flatMap((r) => r.ender?.id ?? [])]) expect(def.moves[id]?.look, `${c.id} ${id}`).toBe(theirs.moves[id]?.look);
    }
  });
  it('lets no combo stand in the way of another one, and no blow of one take the place of another', () => {
    for (const style of STYLES) {
      const def = hero(style), own = getCharacter(STORY_HERO).combos, enders = own.flatMap((r) => r.ender?.id ?? []);
      expect(new Set(enders).size, style).toBe(enders.length);
      for (const id of enders) expect(BASE_MOVES[id] ?? /^(sp\d|ult|answer)$/.exec(id), id).toBeFalsy();
      expect(new Set(def.routes.map((r) => r.seq.join())).size, style).toBe(def.routes.length);
      // what is the beginning of a longer one may only be a string that everybody has and that ends with an ordinary blow
      for (const a of own) for (const b of def.routes) if (a !== b) expect(b.seq.join().startsWith(`${a.seq.join()},`), `${a.name} < ${b.name}`).toBe(false);
    }
  });
  it('are called by invented names as soon as the player wants those', () => {
    const { patch } = useSettings.getState(), name = (id: string) => styles().find((s) => s.id === id)!.name;
    try {
      expect(name('merkel')).toBe('Merkel');
      patch('game', { fictional: true }); expect(name('merkel')).toBe('Altkanzlerin'); expect(name('alle')).toBe('Alle Kombos');
      for (const c of ROSTER) expect(name(c.id), c.id).not.toContain(c.shortName);
    } finally { patch('game', { fictional: false }); }
  });
  it('keeps the choice and takes nothing unknown', () => {
    const { setStyle } = useStyle.getState(), art = (setStyle('alle'), hero('alle').moves.ult.name);
    setStyle('putin'); expect(useStyle.getState().style).toBe('putin'); expect(hero('putin').moves.ult.name).toBe('Erdrutschsieg');
    for (const bad of ['constructor', STORY_HERO, '../x', '']) { setStyle(bad); expect(useStyle.getState().style, bad).toBe('alle'); }
    expect(hero('alle').moves.ult.name).toBe(art);
    expect(STYLE_KEY).toMatch(/^political-kombat\//);
  });
});

describe('the player machine through the unchanged rules', () => {
  const FOES = ['scholz', 'gysi', 'weidel'].map((id) => buildFighterDef(getCharacter(id)));
  // every button of a sequence is a blow that lands, and all of them in one string: the caught blow is answered by itself
  const all = (who: string, def: FighterDef) => {
    for (const r of def.routes) for (const foe of FOES) for (const side of [0, 1] as const) for (const edge of [false, true]) {
      const x = show(def, foe, r.seq, { who: side, edge }), where = `${who}: ${r.name} [${r.seq.join()}] against ${foe.id}, side ${side}${edge ? ', at the edge' : ''}`;
      expect(x.names, where).toContain(r.name);
      expect(x.best, where).toBe(r.seq.length);
      expect(x.frames, where).toBeLessThan(300);
    }
  };
  it.each(CHARACTER_IDS)('%s: every route lands whole', (id) => all(id, buildFighterDef(getCharacter(id))));
  it.each(STYLES)('own figure, style %s: every route lands whole', (style) => all(style, hero(style)));

  it('does the special and the ultimate as the end of a string, and does not begin what it cannot pay for', () => {
    const def = hero('alle'), foe = FOES[0];
    expect(show(def, foe, ['LP', 'LP', 'SP'], { energy: 30 }).best).toBe(3);
    expect(show(def, foe, ['LP', 'UL'], { energy: 100 }).best).toBe(5);
    expect(show(def, foe, ['LP', 'UL'], { energy: 60 })).toMatchObject({ best: 0, frames: 0 });
  });
  it('gives up when nobody strikes into the counter', () => {
    expect(show(hero('alle'), FOES[0], ['CT', 'GR'], { strikes: false })).toMatchObject({ names: [], best: 0, frames: 600 });
  });
  it('plays for the human player of a session and hands the buttons back', () => {
    const player = (id: string, control: Control) => ({ id, outfit: 0, control, skill: 0 }), rules = { ...RULES, training: { infiniteEnergy: false, regen: false } };
    const session = new FightSession({} as GameRenderer, { arena: 'bundestag', players: [player(STORY_HERO, 'human'), player('merz', 'dummy')], rules, seed: 1, skipIntro: true });
    session.view = { onEvents() {} } as unknown as FightView;
    const { routes } = session.env.def[0], route = routes.find((r) => r.id === 'l1')!, demo = new ComboPlayer(session.env.def[0], route.seq), seen: string[] = [];
    session.script = (s, who) => demo.next(s, who);
    for (let i = 0; i < 400 && session.script; i++) { session.tick([0, 0]); for (const e of session.state.events) if (e.t === 'combo') seen.push(e.name); }
    expect(session.script).toBeNull();
    expect(seen).toContain(route.name);
    session.tick([Btn.BLOCK, 0]);
    expect(session.inputs[0]).toBe(Btn.BLOCK);
  });
});
