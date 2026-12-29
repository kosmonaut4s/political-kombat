"""Step 15h: takes the pale lines out of the cloth. The mask of the first nine figures is black between the islands of the picture. Along every border of an island the last texels are
mixed with that black, by scaling and by the coding of the picture, and the graphics card mixes in more of it the smaller the figure is drawn. There the cloth no longer counted as
cloth: it shone, and every border was to be seen as a pale zigzag on back, sleeves and legs, most of all where they meet at the armpit.
The texels next to a border take what the nearest sound ones on the surface say, across the border too, and rather from those of the same colour, but never less cloth than they had;
between the islands the mask goes on.
Only the mask changes. A second run changes next to nothing.

Usage: gutter.py <id,id,...|all> [folder with models and pictures] [folder for the masks]      (the figures of the game without them)
       gutter.py check <id,id,...|all> [folder]      how much of the cloth at the borders is lost, in percent
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree
from collar import save
from cracks import taken
from glb import Glb, which
from lib import bilinear, normalize, raster

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets')
RIM = 4.5  # so many texels next to a border are drawn anew; further in nothing is left of the black
NEAR, SAME = 0.004, 14  # how fast a neighbour counts less: metres, difference in colour of 255


def surface(g, size):
    """every texel in use: row, column, place in the picture, place and direction on the body. Glasses and hair of their own hang on the head and are left where they are"""
    P, N, U, F = [], [], [], []; n = 0
    for p in (p for m in g.js['meshes'] for p in m['primitives'][:1] if 'TEXCOORD_0' in p['attributes']):
        a = p['attributes']; P.append(g.read(a['POSITION'])[:, :3].astype(float)); N.append(g.read(a['NORMAL'])[:, :3] / 127.0); U.append(g.read(a['TEXCOORD_0'])[:, :2].astype(float) / 65535); F.append(g.read(p['indices']).reshape(-1, 3).astype(int) + n); n += len(P[-1])
    P, N, U, F = map(np.concatenate, (P, N, U, F)); idx, b = raster(U, F, size, size); y, x = np.nonzero(idx >= 0); b = b[y, x].astype(float); b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); f = F[idx[y, x]]; mix = lambda a: (a[f] * b[..., None]).sum(1)
    return y, x, mix(U), mix(P), normalize(mix(N))


def clean(g, mask, colour):
    """the mask without black at the borders"""
    size = len(mask); y, x, uv, P, N = surface(g, size); full = np.zeros((size, size), bool); full[y, x] = True; deep = distance_transform_edt(np.pad(full, 1))[1:-1, 1:-1][y, x]; rim = deep <= RIM; tone = bilinear(colour, uv); old = mask[y, x].astype(float); new = old.copy()
    good = np.nonzero(~rim)[0]; bad = np.nonzero(rim)[0]; tree = cKDTree(P[good]); d, i = tree.query(P[bad], 24, workers=-1); i = good[i]
    w = np.exp(-((d - d[:, :1]) / NEAR) ** 2 - (np.linalg.norm(tone[i] - tone[bad, None], axis=2) / SAME) ** 2 / 2) * ((N[i] * N[bad, None]).sum(2) > 0.2) + 1e-9 * np.exp(-d / NEAR); take = (old[i] * w[..., None]).sum(1) / w.sum(1, keepdims=True)
    # black only ever takes cloth away. Where the neighbours know of less cloth than there was, they are not of this cloth: on the narrow edge of a lapel the shirt lies nearest, and the edge shone
    cloth = lambda v: np.maximum(v[:, 0], v[:, 2]); keep = cloth(take) < cloth(old[bad]) - 6; new[bad] = np.where(keep[:, None], old[bad], take)
    out = mask.astype(np.float32).copy(); out[y, x] = new; used = full | taken(g, size); edge = np.zeros_like(full); edge[y, x] = True; _, (iy, ix) = distance_transform_edt(~edge, return_indices=True); hole = ~edge; out[hole] = out[iy[hole], ix[hole]]; return out, bad.size, used


def lost(g, mask):
    """how much less the texels at the borders count as cloth than the cloth right behind them, in percent; what the graphics card mixes in from outside comes on top"""
    size = len(mask); y, x, *_ = surface(g, size); full = np.zeros((size, size), bool); full[y, x] = True; cloth = np.maximum(mask[..., 0], mask[..., 2]).astype(float); deep = distance_transform_edt(full); inner = deep > 6; _, (iy, ix) = distance_transform_edt(~inner, return_indices=True); r = full & (deep <= 1.5) & (cloth[iy, ix] > 240)
    far = distance_transform_edt(~full, return_indices=True); o = ~full & (far[0] <= 2) & (cloth[far[1][0], far[1][1]] > 0); o &= cloth[iy, ix] > 240; return 100 * (1 - cloth[r].mean() / 255), 100 * (1 - cloth[o].mean() / 255)


if __name__ == '__main__':
    check = sys.argv[1] == 'check'; ids, *rest = sys.argv[1 + check:]; src = rest[0] if rest else ASSETS; out = rest[1] if len(rest) > 1 else f'{src}/textures'
    for who in which(ids, f'{src}/characters'):
        g = Glb(f'{src}/characters/{who}.glb'); path = f'{src}/textures/sculpt_{who}_m.webp'; mask = np.asarray(Image.open(path).convert('RGB')); told = lambda m: '%.1f %% inside, %.1f %% outside' % lost(g, m)
        if check: print(who, 'cloth lost at the borders:', told(mask), flush=True); continue
        new, n, _ = clean(g, mask, np.asarray(Image.open(path.replace('_m.', '_c.')).convert('RGB')).astype(np.float32)); os.makedirs(out, exist_ok=True); most = os.path.getsize(path); to = f'{out}/sculpt_{who}_m.webp'; q = save(new, to, most)
        print(f'{who}: {n} texels at the borders drawn anew; cloth lost there: {told(mask)} -> {told(np.asarray(Image.open(to).convert("RGB")))}; {most // 1024} -> {os.path.getsize(to) // 1024} KB, quality {q}', flush=True)
