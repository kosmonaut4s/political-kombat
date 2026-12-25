import * as hall from './hall';
import * as light from './light';
import * as street from './street';
import type { ThingMaker } from './workshop';

export { LONG } from './hall';
export { type Thing, Workshop } from './workshop';

/** Everything the story scenes are furnished with. */
export const THINGS = {
  // light
  torch: light.torch, spot: light.spot, spotBlue: light.spotBlue, spotRed: light.spotRed, spotGreen: light.spotGreen, door: light.door, attic: light.attic, floods: street.floods,
  // the lectern and what is left of it
  lectern: hall.lectern, plenum: hall.plenum, bolts4: hall.bolts(4), bolts5: hall.bolts(5), ghost: hall.ghost, screws: hall.screws, oneScrew: hall.oneScrew, goldScrew: hall.goldScrew, markers: hall.markers, receipt: hall.receipt, dummy: street.dummy, giant: street.giant,
  // furniture
  clothTable: hall.clothTable, drawerTable: hall.drawerTable, longTable: hall.longTable, chair: hall.chair, tools: hall.tools, mat: hall.mat, beerBenches: street.beerBenches, scratchedBench: street.scratchedBench,
  // paper and signs
  homeCard: hall.homeCard, studies: hall.studies, binder: hall.binder, cross: hall.cross, prices: street.prices, rod: street.rod, letters: street.letters,
  dialling: hall.placard([['AB HIER', 0.2], ['EIGENE', 0.3], ['VORWAHL', 0.3]], { w: 0.62, h: 0.5, y: 0.34, bg: '#1d4f91', fg: '#ffffff' }),
  interpreters: hall.placard([['DOLMETSCHER', 0.42], ['bitte klingeln', 0.28]], { w: 0.4, h: 0.17, y: 0.13, bg: '#f2c21a' }),
  roomOne: hall.placard([['Konferenzraum', 0.26], ['1', 0.6]], { w: 0.5, h: 0.44, y: 1.55 }), roomTwo: hall.placard([['Konferenzraum', 0.26], ['2', 0.6]], { w: 0.5, h: 0.44, y: 1.55 }),
  // outside
  lorry: street.lorry, pretzel: street.pretzel, storm: street.storm, bicycle: hall.bicycle, saw: hall.saw, golfCart: street.golfCart, tollGate: street.tollGate, pigeons: street.pigeons,
} satisfies Record<string, ThingMaker>;
export type ThingId = keyof typeof THINGS;
