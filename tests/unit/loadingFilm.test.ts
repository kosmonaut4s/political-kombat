import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEAST, LoadingFilm, SHOT, SHOTS, shotStates, STEPS } from '@/components/world/LoadingFilm';
import { widthOf } from '@/game/engine/assets';
import { translate } from '@/i18n';

const N = SHOTS.length;
/** The film as it looks in the moment in which it begins with a given picture. */
function film(first: number, done: number) {
  vi.spyOn(Math, 'random').mockReturnValue(first / N); vi.stubGlobal('document', { baseURI: 'http://localhost/' });
  const page = renderToStaticMarkup(createElement(LoadingFilm, { done }));
  return { page, pictures: [...page.matchAll(/<img[^>]*src="[^"]*berlin_(\w+)\.webp"[^>]*>/g)].map(([tag, name]) => `${name} ${/data-state="(\w+)"/.exec(tag)![1]}${tag.includes('fetchPriority="low"') || tag.includes('fetchpriority="low"') ? ' low' : ''}`) };
}

describe('the film that fills the wait in front of Berlin', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('has three or four pictures of the game, small enough for a phone connection', () => {
    expect(N).toBeGreaterThanOrEqual(3); expect(N).toBeLessThanOrEqual(4);
    let all = 0;
    for (const { picture, at: [x, y] } of SHOTS) {
      const b = readFileSync(new URL(`../../public/assets/ui/berlin_${picture}.webp`, import.meta.url)), wide = widthOf(b.subarray(0, 32));
      all += b.length;
      expect(wide, picture).toBeGreaterThanOrEqual(960); expect(wide, picture).toBeLessThanOrEqual(1600);
      for (const v of [x, y]) { expect(v, picture).toBeGreaterThanOrEqual(0); expect(v, picture).toBeLessThanOrEqual(100); }
    }
    expect(all).toBeLessThanOrEqual(450_000);
  });

  it('says every line and every step in English too', () => {
    for (const text of [...SHOTS.map((s) => s.line), ...STEPS]) { const en = translate(text, 'en'); expect(en, text).not.toBe(text); expect(en, text).not.toMatch(/[äöüÄÖÜß]/); }
    // one sentence for each picture
    for (const { line } of SHOTS) expect(line).toMatch(/^[^.!?]+\.$/);
  });

  it('shows one picture after the other, whichever it begins with, and fetches no more than the next one', () => {
    for (let first = 0; first < N; first++) for (let turn = 0; turn < 3 * N; turn++) {
      const now = shotStates(first, turn), on = (first + turn) % N;
      expect(now.filter((s) => s === 'on'), `${first} ${turn}`).toHaveLength(1);
      expect(now[on]).toBe('on'); expect(now[(on + 1) % N]).toBe('next');
      // the one before it stays under the new one until that has come in
      if (turn) expect(now[(on + N - 1) % N]).toBe('off');
      // what has never been shown and is not next has not been asked for
      expect(now.filter(Boolean)).toHaveLength(Math.min(N, turn + 2));
    }
  });

  it('begins with a picture, its line and the name of the place', () => {
    for (let first = 0; first < N; first++) {
      const { page, pictures } = film(first, 0);
      // only the first one is as urgent as the world itself
      expect(pictures.sort()).toEqual([`${SHOTS[first].picture} on`, `${SHOTS[(first + 1) % N].picture} next low`].sort());
      expect(page).toContain(SHOTS[first].line);
      for (const other of SHOTS) if (other !== SHOTS[first]) expect(page).not.toContain(other.line);
      expect(page).toContain('Berlin-Mitte');
      vi.restoreAllMocks(); vi.unstubAllGlobals();
    }
  });

  it('counts the steps that are really done and invents nothing in between', () => {
    for (let done = 0; done <= STEPS.length; done++) {
      const { page } = film(0, done), bar = /<div class="loadfilm-steps"[^>]*>/.exec(page)![0];
      expect(bar).toContain('role="progressbar"'); const at = Math.min(done, STEPS.length - 1);
      expect(bar).toContain(`aria-valuenow="${at}"`); expect(bar).toContain(`aria-valuemax="${STEPS.length}"`);
      // the film is gone when all is there; while it stays for the film of the arrival, the last step is still the current one
      expect(page.match(/data-state="done"/g) ?? []).toHaveLength(at);
      expect(page.match(/data-state="now"/g) ?? []).toHaveLength(1);
      vi.restoreAllMocks(); vi.unstubAllGlobals();
    }
  });

  it('is there for about two seconds at least, and no picture goes before that', () => {
    expect(LEAST).toBeGreaterThanOrEqual(1500); expect(LEAST).toBeLessThanOrEqual(2500);
    expect(SHOT).toBeGreaterThan(LEAST);
  });
});
