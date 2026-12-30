import type { CityScene } from './CityFilm';
import { MEETINGS } from './meetings';
import { RESULT_PLANS, RESULTS } from './results';

/**
 * The scenes of Berlin. Only the narrator says anything. The hero comes from the left and the opponent has the right half, as in the
 * fight that follows on the same spot; at the end of a meeting both stand where it begins.
 */
export { arenaFilm, triumph } from './arenaFilms';
export { AWAKENING, AWAKENING_SPOT, awakening } from './awakening';
export { ARRIVAL, ARRIVAL_SPOT, FINALE, FINALE_SPOT, SIGHTS } from './sights';

/** Somebody meets an opponent of `RIVALS` for the first time. */
export const meeting = (id: string): CityScene => MEETINGS[id];
/** The end of a fight against an opponent; `won` is meant for the hero. */
export const afterFight = (id: string, won: boolean): CityScene => { const k = won ? 'won' : 'lost'; return { plan: RESULT_PLANS[id][k], text: [RESULTS[id][k]] }; };
