import type { CityData } from '../../city/source';
import type { Layer, Shared } from './shared';

/** Cars that float above the streets, higher than anybody jumps. */
export class Cars implements Layer {
  constructor(_s: Shared, _city: CityData) {}
  dispose() {}
}
