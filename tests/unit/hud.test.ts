import { describe, expect, it } from 'vitest';
import { ems } from '@/app/letters';
import { HudController, type HudInfo } from '@/components/hud/HudController';
import { step } from '@/game/combat/sim';
import { Btn } from '@/game/combat/types';
import { envOf, fight } from './helpers';

describe('head-up display', () => {
  it.each([0, 1] as const)('counts the combo of whoever hits, side %i', (who) => {
    const env = envOf(), s = fight(env), hud = new HudController({ querySelectorAll: () => [], dataset: {}, style: {} } as unknown as HTMLElement, {
      names: ['A', 'B'], defs: env.def, accents: ['', ''], human: [false, false], finisherNames: [[], []], hint: () => ['', '', ''], great: () => '', training: true, reduced: true,
    } satisfies HudInfo);
    let most = 0;
    for (let i = 0; i < 90; i++) {
      const mask = i % 8 < 2 ? Btn.LP : 0;
      step(s, who ? [0, mask] : [mask, 0], env); hud.update(s, s.events, undefined);
      most = Math.max(most, s.f[who].comboHits);
    }
    expect(most).toBeGreaterThan(1);
    expect(hud.stats.best[who]).toBe(most);
    expect(hud.stats.best[who ? 0 : 1]).toBe(0);
  });
  // the style sheet writes an announcement small enough for the screen; for that it has to be told how long the text and its longest word are
  it('tells the style sheet how long an announcement and its longest word are', () => {
    const el = (hud: string, more: object = {}) => ({ dataset: { hud }, style: {}, getAnimations: () => [], animate: () => undefined, querySelectorAll: () => [], ...more });
    const told: Record<string, string> = {}, box = el('banner', { style: { setProperty: (name: string, value: string) => { told[name] = value; } } }), root = el('', { querySelectorAll: () => [box, el('bannerText'), el('bannerSub')] });
    const hud = new HudController(root as unknown as HTMLElement, { names: ['A', 'B'], defs: envOf().def, accents: ['', ''], human: [false, false], finisherNames: [[], []], hint: () => ['', '', ''], great: () => '', training: true, reduced: true });
    (hud as unknown as { banner(b: object): void }).banner({ text: 'Redezeit abgelaufen', ms: 1, say: '' });
    expect(told).toEqual({ '--len': String(ems('Redezeit abgelaufen')), '--word': String(ems('abgelaufen')) });
  });
});
