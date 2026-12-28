import { CityView } from '../view/city/CityView';
import type { WorldOptions } from '../WorldSession';
import { CITY_START } from './places';
import { openCity } from './source';

export async function openPlace(): Promise<Pick<WorldOptions, 'source' | 'start' | 'view'>> {
  const city = await openCity();
  return { source: city.source, start: CITY_START, view: (gr) => new CityView(gr, city) };
}
