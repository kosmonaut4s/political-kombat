import { planPoints, dentPoints, streams } from './FountainWater';
import { columnPoints } from './LandmarksColumnArt';
import { barkPoints } from './PropsTreesShape';
import { finePoints } from './StreetsTexture';

/** Pictures that are worked out instead of loaded, each by its name. What `n` is only the picture knows, mostly its size. */
export const WORKS = {
  bark: barkPoints, fine: finePoints, plan: () => planPoints(streams()), dents: dentPoints,
  frieze: (n: number) => columnPoints('frieze', n), crown: (n: number) => columnPoints('crown', n), glass: (n: number) => columnPoints('glass', n),
} satisfies Record<string, (n: number) => Uint8Array<ArrayBuffer>>;
export type Work = keyof typeof WORKS;
