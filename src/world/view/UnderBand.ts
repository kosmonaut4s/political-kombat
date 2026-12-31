import { type BufferGeometry, Group, type Material, Mesh } from 'three';
import { inRoom, PLATFORM, type Room, STANDS } from '../under/area';
import { BANDS } from '../under/net';
import { BPM, type Tune, TUNES } from '../sound/bandMusic';

/** Where its moving pieces turn, in metres from its feet; JOINTS in tools/under/band.py. x is its left, z ahead. */
export const JOINTS = { head: [0, 1.235, -0.06], left: [0.355, 1.07, 0.02], right: [-0.355, 1.07, 0.02], hat: [0.5, 0.985, 0.5] } as const;
type Piece = keyof typeof JOINTS;
/** Beats since the last stroke and until the next one. */
function around(list: readonly number[], beat: number, beats: number): [gone: number, left: number] { let gone = beats, left = beats; for (const h of list) { const g = (((beat - h) % beats) + beats) % beats; if (g < gone) gone = g; const l = beats - g; if (l < left) left = l; } return [gone, Math.min(left, gone ? beats : left)]; }
/** How high a stick is between two strokes, 0 on the drum to 1: it springs up from the one and comes down fast on the next. */
export function lift(list: readonly number[], beat: number, beats: number): number { const [gone, left] = around(list, beat, beats), all = gone + left; return Math.min(1, 0.35 + all * 0.45) * Math.sin(Math.PI * (gone / all) ** 1.35) ** 0.8; }

/** Somebody who plays the drums on a platform: an old ticket machine. How it moves follows from the time alone, as the music does. */
export class UnderBand {
  readonly group = new Group(); private readonly tune: Tune; private readonly parts: Record<Piece, Mesh>;
  constructor(r: Room, of: (name: string) => BufferGeometry, look: Material) {
    this.tune = TUNES[BANDS.find((b) => b.id === r.id && b.line === r.line)!.tune]; const { group } = this, mesh = (name: string) => { const m = new Mesh(of(name), look); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
    mesh('body'); this.parts = Object.fromEntries((Object.keys(JOINTS) as Piece[]).map((k) => { const m = mesh(k); m.position.set(...(JOINTS[k] as readonly [number, number, number])); m.rotation.order = 'YXZ'; return [k, m]; })) as Record<Piece, Mesh>;
    const [x, z] = inRoom(r, STANDS.band.at[0] + 0.25, 0); group.position.set(x, r.floor + PLATFORM.high, z); group.rotation.y = Math.atan2(-r.dx, -r.dz);
  }
  play(time: number) {
    const { tune: { beats, left, right, hat, foot }, parts } = this, beat = ((time * BPM) / 60) % beats, [struck, soon] = around(hat, beat, beats), over = Math.max(0, 1 - soon / 0.7, 1 - struck / 0.7), out = over * over * (3 - 2 * over), kick = Math.exp(-around(foot, beat, beats)[0] * 5);
    // for the cymbal the left arm goes up and aside
    parts.left.rotation.set(-0.42 * lift(left, beat, beats) * (1 - out) - out * (0.44 + 0.3 * Math.min(1, Math.min(struck, soon) * 3)), 0.5 * out, 0); parts.right.rotation.set(-0.42 * lift(right, beat, beats), 0, 0);
    parts.head.rotation.set(0.05 - 0.09 * kick, 0.3 * Math.sin((beat * Math.PI * 2) / beats), 0.09 * Math.sin((beat * Math.PI) / 2)); parts.hat.rotation.set(0.16 * Math.exp(-struck * 1.3) * Math.sin(struck * 13), 0, 0.1 * Math.exp(-struck * 1.3) * Math.sin(struck * 11)); parts.head.position.y = JOINTS.head[1] - 0.012 * kick;
  }
}
