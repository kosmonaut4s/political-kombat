import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

/**
 * The menu as it is drawn first for somebody who has finished so many chapters of the story, and what its entries say they are.
 * A picture that is drawn without a browser shows what a store begins with, so the progress has to be there before the game is loaded.
 */
async function menu(story: number) {
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'political-kombat/progress/1' ? JSON.stringify({ story }) : null), setItem: () => undefined });
  const { MainMenu } = await import('@/screens/MainMenu');
  vi.stubGlobal('document', { baseURI: 'http://localhost/', documentElement: {} });
  const page = renderToStaticMarkup(createElement(RouterProvider, { router: createMemoryRouter([{ path: '/menue', element: createElement(MainMenu) }], { initialEntries: ['/menue'] }) }));
  vi.unstubAllGlobals();
  return { page, rows: (page.match(/<button[^>]*data-nav-line="menu-bar"[^>]*>/g) ?? []).map((b) => `${/aria-label="([^"]*)"/.exec(b)![1]}${b.includes('data-autofocus') ? ' *' : ''}`) };
}

describe('main menu', () => {
  it('begins with Fight, and the story comes right after it', async () => {
    const { page, rows } = await menu(0);
    expect(rows.map((r) => r.split(' – ')[0])).toEqual(['Fight', 'Story Mode', 'Training', 'Character Select', 'Arena Select', 'Online', 'Settings']);
    // the focus of a keyboard or a controller begins at the first one only, and each says what it is about
    expect(rows.map((r) => r.endsWith(' *'))).toEqual(rows.map((_, i) => !i));
    expect(rows[1]).toBe('Story Mode – Das verschwundene Rednerpult');
    // the light behind the plates without WebGL is as wide as one of them
    expect(page).toContain(`--n:${rows.length}`);
  });
  it('leads into Berlin through the story once all of it is done, and keeps a way to the chapters from then on', async () => {
    const before = await menu(9), after = await menu(10), link = /<button[^>]*data-nav-line="footer"[^>]*>Kapitel der Story<\/button>/;
    expect(before.rows[1]).toBe('Story Mode – Das verschwundene Rednerpult');
    expect(before.page).not.toMatch(link);
    expect(after.rows.map((r) => r.split(' – ')[0])).toEqual(before.rows.map((r) => r.split(' – ')[0]));
    expect(after.rows[1]).toBe('Story Mode – Nachtspaziergang mit fünfzehn Gegnern');
    expect(after.page).toMatch(link);
  });
});
