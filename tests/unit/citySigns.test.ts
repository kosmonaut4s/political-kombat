import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GERMAN, SIGNS } from '@/i18n.signs';
import { CITIES, SIGHTS } from '@/world/city/worldClock';

describe('the signs in English', () => {
  const DIR = 'src/world/view/city/', FILES = ['SignsArt', 'MediaArt', 'LifeArt', 'PropsFurniture', 'BuildingsArt', 'CarsLook', 'SkyDrones', 'SkyShip', 'LandmarksFestival', 'LandmarksBoards', 'Life', 'ShowStage', 'ShowFigures', 'ShowPlaza', 'Revival', 'WorkerLook', 'Gears', 'DroneShow', 'DroneFigures', 'Hologram'];
  /** What is written in capitals in the source, and is no name for the shader. */
  const written = FILES.flatMap((f) => [...readFileSync(`${DIR}${f}.ts`, 'utf8').matchAll(/'([^'\n]*)'/g)].flatMap((m) => (f === 'Revival' ? m[1].split('|') : [m[1]])).filter((s) => /^[^a-z{}()=;<>/]*[A-ZÄÖÜ]{2}[^a-z{}=;<>]*$/.test(s) || /^[A-ZÄÖÜ][a-zäöüß]+[^{}()=;<>/]* [^{}=;<>]*$/.test(s)));
  // names of the shader, defines, and the letters of the pixel bear
  const CODE = new Set(['HEAD', 'PAPER', 'URGENT', 'OFFICE', 'YOURS', 'SERVED', 'PATIENCE', 'SEEN', 'IDLE', 'CLAUSE', 'RULE', 'STAND', 'LONGER', 'FEE', 'TOMORROW', 'SITE', 'LATER', 'SAUSAGE', 'COST', 'RISE', 'ADVICE', 'DANCE', 'PERMIT', 'CHECK', 'SINCE', 'LOUD', 'CITY', 'WAITS', 'BOARD', 'STRIP', 'MARKS', 'DIGITS', 'YXZ', 'BRUIN', 'LOW', 'MEDIUM', 'HIGH', 'ULTRA', 'AUTO', 'DETAIL', 'FINE', 'PINK, CYAN', 'Das Bild der Schilder ist zu klein.', 'Barlow Condensed', 'Arial Narrow']);
  it('says every one of them, or keeps it German on purpose', () => {
    expect(written.length).toBeGreaterThan(300);
    expect([...new Set(written)].filter((s) => !(s in SIGNS) && !GERMAN.includes(s) && !CODE.has(s))).toEqual([]);
  });
  it('says what the light above the World Clock writes: cities and what they are famous for', () => { expect([...CITIES.map(([n]) => n), ...SIGHTS.map(([, n]) => n)].filter((s) => !(s in SIGNS) && !GERMAN.includes(s))).toEqual([]); });
  it('has no umlauts but in what stays German, as many lines as before, and only letters a tube can be bent to', () => {
    for (const [de, en] of Object.entries(SIGNS)) {
      expect(en.replace(/Späti|DÖNER/g, ''), de).not.toMatch(/[äöüÄÖÜß]/); expect(en.split('|').length, de).toBe(de.split('|').length);
      for (const mark of '^~*»') expect(en.split(mark).length, de).toBe(de.split(mark).length);
      if (/^[^a-z]+$/.test(de)) expect(en, de).toMatch(/^[A-ZÖ0-9 \-–.,:!?/+%&()>·^~*»|€◆]+$/);
    }
  });
});
