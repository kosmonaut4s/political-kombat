import type { PropId } from '@/game/combat/types';
import type { EmblemId, TileId } from './emblems';

/** `lift` comes up through the floor and stands there, `float` hangs in the air, `turn` does so and turns, `orbit` flies round the place. */
export type Move = 'lift' | 'float' | 'turn' | 'orbit';
export interface Piece { prop: PropId; /** metres to the side of the figure, above the floor and behind them */ x: number; y: number; z: number; size: number; /** degrees */ yaw?: number; move?: Move }
export interface StageSet {
  emblem: EmblemId; tile: TileId;
  /** how many tiles a metre has, and where they drift, in tiles a second */
  scale: number; drift: readonly [number, number];
  /** colours of the wall, where they are not those of the figure */
  colors?: readonly [string, string];
  pieces: readonly Piece[];
}

/** The stage of every figure: what they are known for, as large as a house. Everything on it belongs to their special moves as well. */
export const SETS: Readonly<Record<string, StageSet>> = {
  merkel: { emblem: 'raute', tile: 'lozenge', scale: 0.55, drift: [0, 0.012], pieces: [{ prop: 'coin', x: -1.25, y: 1.7, z: -2.6, size: 0.8, move: 'turn' }, { prop: 'coin', x: 1.35, y: 0.75, z: -3.4, size: 1.05, move: 'turn' }, { prop: 'coin', x: 0.95, y: 2.5, z: -4.4, size: 0.7, move: 'turn' }] },
  scholz: { emblem: 'silence', tile: 'lines', scale: 0.4, drift: [0, -0.02], pieces: [{ prop: 'trafficlight', x: -1.2, y: 0, z: -2.4, size: 2.3, yaw: 18 }, { prop: 'trafficlight', x: 1.4, y: 0, z: -3.6, size: 2.7, yaw: -16 }] },
  merz: { emblem: 'upwards', tile: 'bars', scale: 0.32, drift: [-0.05, -0.05], pieces: [{ prop: 'rock', x: -1.3, y: 0, z: -2.6, size: 1.7, yaw: 30 }, { prop: 'rock', x: 1.5, y: 0, z: -3.8, size: 2.5, yaw: 120 }] },
  habeck: { emblem: 'coast', tile: 'waves', scale: 0.42, drift: [0.04, 0], pieces: [{ prop: 'turbine', x: -1.35, y: 0, z: -3.2, size: 3.2, yaw: 14 }, { prop: 'turbine', x: 1.5, y: 0, z: -5, size: 4.2, yaw: 14 }, { prop: 'heatpump', x: 1.15, y: 0, z: -2, size: 0.95, yaw: -28 }] },
  soeder: { emblem: 'alps', tile: 'lozenge', scale: 0.8, drift: [0.02, 0.02], colors: ['#63bcff', '#dfeeff'], pieces: [{ prop: 'mug', x: -1.3, y: 0, z: -2.4, size: 1.6, yaw: 160 }, { prop: 'mug', x: 1.4, y: 0, z: -3.4, size: 2.2, yaw: 20 }, { prop: 'pretzel', x: 0.95, y: 2.5, z: -4, size: 1.1, move: 'turn' }] },
  weidel: { emblem: 'price', tile: 'grid', scale: 0.5, drift: [0.05, 0], pieces: [{ prop: 'chart', x: -1.25, y: 0.5, z: -2.4, size: 1.5, yaw: 24, move: 'float' }, { prop: 'chart', x: 1.45, y: 0.9, z: -3.8, size: 2.1, yaw: -22, move: 'float' }] },
  baerbock: { emblem: 'globe', tile: 'dashes', scale: 0.4, drift: [-0.12, 0], pieces: [{ prop: 'passport', x: 1.2, y: 1.2, z: 0, size: 0.62, move: 'orbit' }, { prop: 'passport', x: 1.5, y: 2.3, z: 0, size: 0.62, move: 'orbit' }, { prop: 'passport', x: 1.8, y: 0.5, z: 0, size: 0.62, move: 'orbit' }, { prop: 'passport', x: 2.1, y: 1.8, z: 0, size: 0.62, move: 'orbit' }, { prop: 'passport', x: 0.9, y: 2.8, z: 0, size: 0.62, move: 'orbit' }] },
  lindner: { emblem: 'zero', tile: 'dashes', scale: 0.5, drift: [-0.5, 0], pieces: [{ prop: 'zero', x: -1.25, y: 0, z: -2.6, size: 1.7, yaw: 20 }, { prop: 'brake', x: 1.4, y: 0.3, z: -3.2, size: 1.9, yaw: -24, move: 'float' }] },
  pistorius: { emblem: 'road', tile: 'chevrons', scale: 0.4, drift: [-0.08, 0], pieces: [{ prop: 'crate', x: -1.3, y: 0, z: -2.4, size: 1.25, yaw: 20 }, { prop: 'crate', x: 1.35, y: 0, z: -3.2, size: 1.45, yaw: -14 }, { prop: 'crate', x: 1.4, y: 1.24, z: -3.2, size: 1.1, yaw: 16 }] },
  wagenknecht: { emblem: 'split', tile: 'shards', scale: 0.4, drift: [0.01, 0.015], pieces: [{ prop: 'mic', x: -1.2, y: 0, z: -2.5, size: 2.1, yaw: 0 }, { prop: 'speech', x: 1.4, y: 1.4, z: -3.6, size: 1.6, yaw: -20, move: 'float' }] },
  gysi: { emblem: 'quotes', tile: 'dots', scale: 0.7, drift: [0, 0.05], pieces: [{ prop: 'speech', x: -1.25, y: 1.5, z: -2.6, size: 1.3, yaw: 22, move: 'float' }, { prop: 'speech', x: 1.35, y: 2.2, z: -4, size: 1.5, yaw: -26, move: 'float' }, { prop: 'files', x: 1.3, y: 0, z: -2.8, size: 1.5, yaw: -22 }] },
  lauterbach: { emblem: 'pulse', tile: 'plus', scale: 0.55, drift: [0, -0.04], pieces: [{ prop: 'files', x: -1.3, y: 0, z: -2.4, size: 1.6, yaw: 18 }, { prop: 'files', x: 1.45, y: 0, z: -3.4, size: 2.3, yaw: -24 }, { prop: 'salt', x: 0.95, y: 0, z: -1.7, size: 0.6, yaw: 0 }] },
  zelensky: { emblem: 'stage', tile: 'stars', scale: 0.4, drift: [0.012, -0.02], pieces: [{ prop: 'piano', x: 1.35, y: 0, z: -3, size: 2.4, yaw: -28 }, { prop: 'spotlight', x: -1.3, y: 0, z: -2.6, size: 1.7, yaw: 30 }] },
  putin: { emblem: 'crystal', tile: 'plus', scale: 0.35, drift: [0.01, 0.06], colors: ['#9fd4ff', '#c2304a'], pieces: [{ prop: 'longtable', x: 0.35, y: 0, z: -4.2, size: 5.4, yaw: -58 }] },
  trump: { emblem: 'golf', tile: 'stars', scale: 0.5, drift: [-0.03, 0.03], pieces: [{ prop: 'goldbar', x: -1.35, y: 0, z: -2.4, size: 1.3, yaw: 24 }, { prop: 'goldbar', x: -1.3, y: 0.42, z: -2.4, size: 1.2, yaw: -8 }, { prop: 'goldbar', x: 1.4, y: 0, z: -3.2, size: 1.7, yaw: -20 }, { prop: 'club', x: 1, y: 0, z: -2, size: 1.5, yaw: -10 }] },
};
/** The place of somebody who is still to be chosen. */
export const OPEN: StageSet = { emblem: 'open', tile: 'dots', scale: 0.5, drift: [0, 0.03], colors: ['#8ea2c0', '#3a4458'], pieces: [] };
