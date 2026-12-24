import { expect, type Page } from '@playwright/test';

/** The part of the running fight that is reachable with ?debug in the address. */
interface LiveFight {
  state: { phase: string; frame: number; round: number; wins: number[]; f: { x: number; y: number; hp: number; energy: number; facing: number; state: string }[] };
  config: { players: { control: string }[] };
  dummy: string;
  tick(masks: [number, number]): void;
}

export const SETTINGS_KEY = 'political-kombat/settings/1';
/** Opens the game with low graphics (software rendering) and fails on any uncaught error. */
export async function open(page: Page, settings: Record<string, unknown> = {}) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [SETTINGS_KEY, JSON.stringify({ graphics: { quality: 'LOW', reducedMotion: true }, audio: { master: 0.2 }, ...settings })] as const);
  await page.goto('./?debug');
  await expect(page.getByTestId('title')).toBeVisible();
  return errors;
}
export const live = (page: Page) => expect(page.getByTestId('fight')).toHaveAttribute('data-status', 'live', { timeout: process.env.CI ? 120_000 : 60_000 });

/** Reads values from the running fight. */
export const state = (page: Page) => page.evaluate(() => {
  const s = (window as unknown as { __fight: LiveFight }).__fight.state;
  return { phase: s.phase, frame: s.frame, wins: [...s.wins], round: s.round, f: s.f.map((x) => ({ x: x.x, y: x.y, hp: x.hp, energy: x.energy, state: x.state })) };
});
/** Skips the entrance and puts both fighters next to each other. */
export const ready = (page: Page, gap = 0.9) => page.evaluate((gap) => {
  const s = (window as unknown as { __fight: LiveFight }).__fight;
  for (let i = 0; i < 900 && s.state.phase !== 'fight'; i++) s.tick([0, 0]);
  s.config.players[1].control = 'dummy'; s.dummy = 'stand';
  s.state.f[0].x = -gap / 2; s.state.f[1].x = gap / 2;
}, gap);
/** Fights the match to its end inside the simulation. `who` wins. */
export const finish = (page: Page, who: 0 | 1) => page.evaluate((who) => {
  const s = (window as unknown as { __fight: LiveFight }).__fight, c = s.config.players, old = c.map((x) => x.control);
  c[0].control = c[1].control = 'human';
  for (let n = 0; s.state.phase !== 'over' && n < 9000; n++) {
    const a = s.state.f[who], b = s.state.f[1 - who], m: [number, number] = [0, 0];
    if (s.state.phase === 'fight') { b.hp = Math.min(b.hp, 1); if (Math.abs(a.x - b.x) > 1) b.x = a.x + a.facing * 0.8; m[who] = n % 16 < 2 ? 16 : 0; }
    s.tick(m);
  }
  c.forEach((x, i) => { x.control = old[i]; });
}, who);
