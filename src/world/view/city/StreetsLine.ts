import { Vector3, Vector4 } from 'three';

/** How many points of a way the kerb knows, and metres between two of them. */
export const WAY = 8, WAY_GAP = 18;
/** What the line of light in the kerb says, see view/KerbLine.ts: the way ahead as x, z, metres since its start and how sure it is (0: there is none); who is to be feared, as x, z and how much; and how much light whoever runs on it has gathered. */
export const uWay = { value: Array.from({ length: WAY }, () => new Vector4()) }, uFoe = { value: new Vector3() }, uRide = { value: 0 };
