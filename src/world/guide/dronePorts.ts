import type { Port } from './drones';

/** Where the ports of the drones are. Found by tools/drones/ports.test.ts: free paving all around, and a way for the drones between the houses. */
export const PORTS: readonly Port[] = [
  { id: 'tor', x: -8.25, z: 294, yaw: 2.642, from: 0 },
  { id: 'reichstag', x: -321.5, z: 111.5, yaw: 2.642, from: 0 },
  { id: 'kanzler', x: -545.25, z: -130.25, yaw: 2.642, from: 0 },
  { id: 'hbf', x: -594.5, z: -552.25, yaw: 2.642, from: 0 },
  { id: 'potsdamer', x: -188.75, z: 1079, yaw: 2.642, from: 0 },
  { id: 'checkpoint', x: 771.5, z: 1249.25, yaw: -3.118, from: 0.524 },
  { id: 'rathaus', x: 1950.5, z: 63.25, yaw: 2.642, from: 0 },
  { id: 'alex', x: 2375.75, z: -212.75, yaw: 2.903, from: 0.262 },
  { id: 'buehne', x: 2207.5, z: -803.25, yaw: 2.642, from: 0 },
  { id: 'halle', x: 819.25, z: 2328.25, yaw: -2.071, from: 1.571 },
  { id: 'oranien', x: 2444, z: 1914.25, yaw: 2.642, from: 0 },
  { id: 'nolle', x: -1676, z: 2014, yaw: -2.594, from: 1.047 },
];
