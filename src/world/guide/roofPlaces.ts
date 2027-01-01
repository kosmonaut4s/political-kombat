/** A large flat roof near each port of the drones. Found by tools/drones/roofs.test.ts; at the Reichstag moved by hand to the terrace, for its towers stand only in the model. `yaw`: the side from which it is read, `wide`: metres. */
export interface RoofPlace { readonly id: string; readonly x: number; readonly z: number; readonly yaw: number; readonly wide: number }
export const ROOF_PLACES: readonly RoofPlace[] = [
  { id: 'tor', x: 5.75, z: 224, yaw: 0, wide: 26 },
  { id: 'reichstag', x: -218, z: 79, yaw: -1.571, wide: 14 },
  { id: 'kanzler', x: -603.25, z: -108.25, yaw: 3.142, wide: 26 },
  { id: 'hbf', x: -594.5, z: -614.25, yaw: 0, wide: 26 },
  { id: 'potsdamer', x: -204.75, z: 1139, yaw: 3.142, wide: 22 },
  { id: 'checkpoint', x: 693.5, z: 1249.25, yaw: 2.88, wide: 26 },
  { id: 'rathaus', x: 1972.5, z: 121.25, yaw: -1.833, wide: 26 },
  { id: 'alex', x: 2439.75, z: -228.75, yaw: -1.309, wide: 26 },
  { id: 'buehne', x: 2265.5, z: -825.25, yaw: 0, wide: 26 },
  { id: 'halle', x: 773.25, z: 2282.25, yaw: 2.094, wide: 18 },
  { id: 'oranien', x: 2382, z: 1910.25, yaw: 1.047, wide: 22 },
  { id: 'nolle', x: -1718, z: 1970, yaw: 1.833, wide: 26 },
];
