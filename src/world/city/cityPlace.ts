import { CityView } from '../view/city/CityView';
import type { WorldOptions } from '../WorldSession';
import { CITY_START } from './places';
import { type Plan, openCity } from './source';

export async function openPlace(): Promise<Pick<WorldOptions, 'source' | 'start' | 'view'> & { /** for the maps */ plan(): Promise<Plan> }> {
  const city = await openCity();
  return { source: city.source, plan: city.plan, start: CITY_START, view: (gr) => CityView.open(gr, city) };
}
