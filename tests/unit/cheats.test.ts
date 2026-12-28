import { afterEach, describe, expect, it, vi } from 'vitest';
import { maybeAdmin } from '@/app/admin';
import { STORY_HERO } from '@/game/characters/storyAvatar';
import { Btn, type SimEvent } from '@/game/combat/types';
import { FightCheats } from '@/game/core/cheats';
import { type Control, type FightConfig, FightSession, type OnlineConfig } from '@/game/core/FightSession';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { useCheats } from '@/store/cheats';
import { RULES } from './helpers';

const events: SimEvent[] = [];
let on: FightCheats | null = null;
/** A running fight without a picture, both next to each other. */
function begin(them: Control = 'dummy', o: Partial<FightConfig> = {}, me = 'merkel', foe = 'scholz') {
  const s = new FightSession({} as GameRenderer, { arena: 'regierungsviertel', seed: 7, rules: { ...RULES }, players: [{ id: me, outfit: 0, control: 'human', skill: 0 }, { id: foe, outfit: 0, control: them, skill: 0.6 }], ...o });
  s.view = { onEvents: (e: SimEvent[]) => { events.push(...e); }, finale: null } as unknown as FightSession['view'];
  s.state.phase = 'fight'; s.state.f[0].x = -0.45; s.state.f[1].x = 0.45; events.length = 0;
  return s;
}
const run = (s: FightSession, frames: number, mask: (i: number) => number = () => 0) => { for (let i = 0; i < frames; i++) s.tick([mask(i), 0]); };
const tap = (b: number, hold = 0) => (i: number) => (i < 3 ? b | hold : 0);
const lost = (s: FightSession, i: 0 | 1) => s.state.f[i].maxHp - s.state.f[i].hp;
/** Turns the two round: the opponent does it to the player. */
const suffer = (s: FightSession, mask: number) => { s.config.players[1].control = 'human'; for (let i = 0; i < 160; i++) s.tick([0, i < 3 ? mask : 0]); };

afterEach(() => { on?.end(); on = null; useCheats.getState().set({ open: false, used: false }); useCheats.getState().reset(); });

describe('cheats of the fight', () => {
  /** with what the first fighter of the roster hits; their first special attack is a projectile */
  const WAYS = [['hp', Btn.HP], ['throw', Btn.GRAB], ['sp0', Btn.SPECIAL], ['ult', Btn.BLOCK | Btn.SPECIAL]] as const;
  it('multiply every kind of hit, and end as soon as they are switched off', () => {
    for (const [move, mask] of WAYS) {
      const once = (damage: 1 | 2) => {
        const s = begin(); s.state.f[0].energy = 100; on = FightCheats.on(s); useCheats.getState().set({ damage });
        run(s, 220, tap(mask)); on!.end();
        const hits = events.flatMap((e) => (e.t === 'hit' && e.move === move ? [e.dmg] : []));
        expect(hits.length, move).toBeGreaterThan(0);
        return hits.reduce((a, b) => a + b, 0);
      };
      const plain = once(1), twice = once(2);
      expect(twice / plain, move).toBeCloseTo(2, 1);
    }
    const s = begin(), { dmgOut, dmgIn } = s.env.def[0].stats; on = FightCheats.on(s);
    useCheats.getState().set({ damage: 99, god: true }); expect(s.env.def[0].stats).toMatchObject({ dmgOut: dmgOut * 99, dmgIn: 0 });
    useCheats.getState().set({ damage: 1, god: false }); expect(s.env.def[0].stats).toMatchObject({ dmgOut, dmgIn });
  });
  it('let nothing hurt the one who is invulnerable', () => {
    for (const [move, mask] of WAYS) {
      for (const god of [false, true]) {
        const s = begin('dummy', {}, 'merz', 'merkel'); s.state.f[1].energy = 100; s.state.f[0].hp = 500;
        on = FightCheats.on(s); useCheats.getState().set({ god });
        suffer(s, mask); on!.end();
        expect(events.some((e) => e.t === 'hit' && e.by === 1 && e.move === move), move).toBe(true);
        expect(s.state.f[0].hp, `${move} ${god}`)[god ? 'toBe' : 'toBeLessThan'](500);
        for (const f of s.state.f) expect([f.hp, f.energy, f.x, f.comboDmg].every(Number.isFinite)).toBe(true);
      }
    }
  });
  it('do not let the invulnerable fall with their last point of health', () => {
    const s = begin(); s.state.f[0].hp = 1; on = FightCheats.on(s); useCheats.getState().set({ god: true });
    suffer(s, Btn.HP);
    expect(events.some((e) => e.t === 'hit')).toBe(true); expect(s.state.phase).toBe('fight'); expect(s.state.f[0].hp).toBeGreaterThan(0);
  });
  it('fill the energy and give the old amount back', () => {
    const s = begin(); s.state.f[0].energy = 12; on = FightCheats.on(s);
    useCheats.getState().set({ energy: true }); run(s, 5); expect(s.state.f[0].energy).toBe(100);
    useCheats.getState().set({ energy: false }); expect(s.state.f[0].energy).toBe(12);
  });
  it('make the opponent do as told and then fight again', () => {
    const s = begin('cpu'); on = FightCheats.on(s)!; s.state.f[1].x = 3;
    on.setFoe('crouch'); run(s, 10); expect(s.state.f[1].crouch).toBe(true); expect(s.inputs[1]).toBe(Btn.DOWN);
    on.setFoe('block'); run(s, 10); expect(s.state.f[1].state).toBe('BLOCKING');
    on.setFoe(null); expect([s.config.players[1].control, s.dummy]).toEqual(['cpu', 'stand']);
    useCheats.getState().set({ open: true }); expect(s.config.players[1].control).toBe('dummy');
    useCheats.getState().set({ open: false }); expect(s.config.players[1].control).toBe('cpu');
  });
  it('end a round at once and fill up the health', () => {
    const s = begin(); on = FightCheats.on(s)!; s.state.f[0].hp = 40;
    on.heal(); expect(lost(s, 0)).toBe(0);
    on.knockOut(); run(s, 1); expect(s.state).toMatchObject({ phase: 'ko', wins: [1, 0] });
  });
  it('end it once for somebody who lies on the ground, as soon as they stand', () => {
    for (const state of ['KNOCKDOWN', 'GETTING_UP'] as const) {
      const s = begin(); on = FightCheats.on(s)!; s.state.f[1].state = state;
      on.knockOut(); run(s, 100); on.end();
      expect(s.state, state).toMatchObject({ wins: [1, 0], winner: -1 }); expect(events.filter((e) => e.t === 'ko'), state).toHaveLength(1);
    }
  });
  it('show a combo from anywhere, with the energy it costs, and leave everything as it was', () => {
    const s = begin('cpu', {}, STORY_HERO); on = FightCheats.on(s)!; Object.assign(s.state.f[0], { x: -2.4, energy: 3 }); s.state.f[1].x = 2;
    const r = s.env.def[0].routes.find((x) => x.seq.length > 3 && !x.seq.includes('CT'))!;
    on.show(r.id, r.seq); expect(on.showing).toBe(r.id);
    run(s, 420);
    expect(events).toContainEqual({ t: 'combo', who: 0, name: r.name });
    expect(on.showing).toBeNull(); expect(s.script).toBeNull(); expect(s.config.players[1].control).toBe('cpu'); expect(s.state.f[0].energy).toBeLessThan(100);
  });
  it('are remembered once something was used, whatever is switched off afterwards', () => {
    const c = useCheats.getState, s = begin('cpu'); on = FightCheats.on(s)!;
    run(s, 5); expect(c().used).toBe(false);
    c().set({ slow: true }); expect([s.pace, c().used]).toEqual([0.3, true]);
    c().set({ slow: false }); expect(s.pace).toBe(1);
    c().reset(); expect(c().used).toBe(true);
  });
  it('do nothing in an online fight', () => {
    const online: OnlineConfig = { side: 0, transport: { sendInput() {}, sendCheck() {}, onInput: null, onCheck: null } as unknown as OnlineConfig['transport'] };
    const s = begin('remote', { online }), before = { ...s.env.def[0].stats };
    useCheats.getState().set({ god: true, damage: 99, slow: true });
    expect(FightCheats.on(s)).toBeNull(); expect(s.env.def[0].stats).toEqual(before); expect(s.pace).toBe(1);
  });
});

describe('admin cheats in a published build', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it('are not offered, and a browser that forbids its storage can still fight', () => {
    vi.stubEnv('DEV', false);
    vi.stubGlobal('sessionStorage', { getItem: () => null }); expect(maybeAdmin()).toBe(false);
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('denied'); } }); expect(maybeAdmin()).toBe(false);
  });
});
