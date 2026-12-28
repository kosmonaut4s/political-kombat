import { describe, expect, it } from 'vitest';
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
      step(s, who ? [0, mask] : [mask, 0], env); hud.update(s, s.events);
      most = Math.max(most, s.f[who].comboHits);
    }
    expect(most).toBeGreaterThan(1);
    expect(hud.stats.best[who]).toBe(most);
    expect(hud.stats.best[who ? 0 : 1]).toBe(0);
  });
});
