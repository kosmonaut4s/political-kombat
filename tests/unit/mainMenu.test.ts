import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { MainMenu } from '@/screens/MainMenu';

describe('main menu', () => {
  it('begins with Fight, and Berlin comes right after it', () => {
    vi.stubGlobal('document', { baseURI: 'http://localhost/', documentElement: {} });
    const page = renderToStaticMarkup(createElement(RouterProvider, { router: createMemoryRouter([{ path: '/menue', element: createElement(MainMenu) }], { initialEntries: ['/menue'] }) }));
    vi.unstubAllGlobals();
    const rows = (page.match(/<button[^>]*data-nav-line="menu-bar"[^>]*>/g) ?? []).map((b) => `${/aria-label="([^"]*)"/.exec(b)![1]}${b.includes('data-autofocus') ? ' *' : ''}`);
    expect(rows.map((r) => r.split(' – ')[0])).toEqual(['Fight', 'Berlin', 'Story Mode', 'Training', 'Character Select', 'Arena Select', 'Online', 'Settings']);
    // the focus of a keyboard or a controller begins at the first one only, and each says what it is about
    expect(rows.map((r) => r.endsWith(' *'))).toEqual(rows.map((_, i) => !i));
    expect(rows[1]).toBe('Berlin – Nachtspaziergang mit fünfzehn Gegnern');
    // the light behind the plates without WebGL is as wide as one of them
    expect(page).toContain(`--n:${rows.length}`);
  });
});
