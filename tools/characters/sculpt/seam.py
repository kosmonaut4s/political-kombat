"""Step 15c: how the old cloth looks where armpit.py has parted sleeve and jacket. Only pictures change here, the figures are read.

The pictures of a figure still hold the crease in which sleeve and jacket were one: steep relief and dark lines, one finger wide. As long as the arms hung nobody saw it. Now it
runs along the edge of the new cloth, as black notches under every raised arm. So the nearer to the cut, the less the relief may lean and the less the colour may differ from the
new cloth. What is within these limits already stays as it is. Once is enough: a second run still moves the colour by 2 or 3 of 255, and stores the pictures once more with a loss.

Usage: seam.py <id,id,...|all> [folder with the figures] [folder for the pictures]   (SCULPT_WORK/sleeves, as binding.py; without the last the pictures of the game are replaced)
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, binary_erosion, distance_transform_edt, median_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from armpit import diffuse, distance, tailored
from cracks import T, cover, store, taken
from figure import Figure
from glb import which
from lib import WORK, normalize
from relax import smooth

NEAR = 0.045  # so far from the cut the pictures change, in metres for somebody of 1.75 m
FLAT, FREE = 2.5, 75  # so many degrees the relief may lean at the cut and at NEAR; whole cloth has a tenth of its surface beyond 18 degrees, the crease beyond 35
# light marks in dark cloth, on these bones: hair lines and dots, and the light edges of what the triangles use, which shine in at the seams of the picture
LIGHT = {'putin': 'hip thigh knee elbow lowerarm'}
TONE = 60  # so far the colour may be from that of the new cloth at NEAR, of 255; at the cut not at all


def pieces(m):
    """the pieces of new cloth: corners the sculptor gave no direction, among them points of their own"""
    F = m.F[(np.abs(m.nold).sum(1) < 1e-6)[m.F].all(1)]
    part = connected_components(coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(m.pt),) * 2), directed=False)[1]
    return [s for s in (np.unique(F[part[F[:, 0]] == i]) for i in np.unique(part[F])) if (m.new[m.pt[s]] > 0).any()]


def marks(f, im, near):
    """light marks go, the dark cloth beside them goes on"""
    size = len(im); core = binary_erosion(taken(f.g, size), np.ones((5, 5))); far, (iy, ix) = distance_transform_edt(~core, return_indices=True); shine = lambda c: c @ np.float32([0.299, 0.587, 0.114])
    lead = f.J[np.arange(len(f.V)), f.W.argmax(1)]; tri = cover(f.uv[f.F] * size, (size, size))[0][iy, ix]; mine = np.array([n.split('_')[0] in LIGHT[f.who].split() for n in f.names])[lead[f.F[:, 0]]][tri] & (tri >= 0)
    calm = np.stack([median_filter(im[..., i], 9) for i in range(3)], -1); thin = mine & (far == 0) & (shine(im) > shine(calm) + 25) & (shine(calm) < 60); thin = binary_dilation(thin, np.ones((3, 3))) & (far == 0); im[thin] = calm[thin]
    pale = mine & (far > 0) & (far < 8) & (shine(im) > shine(im)[iy, ix] + 30) & (shine(im)[iy, ix] < 60); im[pale] = im[iy[pale], ix[pale]]; near |= binary_dilation(pale | thin, np.ones((15, 15))); return (pale | thin).sum()


def paint(f, m, out):
    """takes the crease out of relief and colour"""
    who, k = f.who, f.height / 1.75; fl = m.pt[m.F]; n = len(m.Q); sheets = pieces(m)
    if not sheets: print(who, 'nothing was parted'); return
    new = np.isin(m.F, np.concatenate(sheets)).all(1)
    d = distance(m.Q, m.faces(), np.unique(fl[new]), NEAR * k * 1.1) / (NEAR * k); d = np.where(np.isinf(d), 9, d); old = np.nonzero(~new & (d[fl].min(1) < 1))[0]; G = fl[old]
    im = {q: np.asarray(Image.open(f'{T}/sculpt_{who}_{q}.webp').convert('RGB')).astype(np.float32) for q in 'cn'}; size = len(im['c']); near = {q: np.zeros((size, size), bool) for q in im}
    pale = marks(f, im['c'], near['c']) if who in LIGHT else 0; tri, w = cover(m.uv[m.F[old]] * size, (size, size))
    y, x = np.nonzero(tri >= 0); G_, w = G[tri[y, x]], w[y, x]; far = np.clip((d[G_] * w).sum(1), 0, 1); res = {q: v.copy() for q, v in im.items()}
    # relief
    v = normalize(im['n'][y, x] / 127.5 - 1); lean = np.linalg.norm(v[:, :2], axis=1); most = np.where(far < 1, np.sin(np.radians(FLAT + (FREE - FLAT) * smooth((far - 0.12) / 0.88) ** 1.2)), 2); q = lean > most
    xy = v[q, :2] * (most / np.maximum(lean, 1e-6))[q, None]; res['n'][y[q], x[q]] = (np.c_[xy, np.sqrt(1 - (xy ** 2).sum(1))] + 1) * 127.5; near['n'][y[q], x[q]] = True
    # colour: the cloth keeps its weave and its folds, only what it is like on the whole goes over into the new cloth
    c = im['c'][y, x]; w_ = np.maximum(w, 0); add = lambda val: sum(np.bincount(G_[:, i], w_[:, i] * val, n) for i in range(3)); have = add(1.0); known = have > 0; tone = np.stack([add(c[:, i]) for i in range(3)] + [have], 1) / np.maximum(have, 1e-9)[:, None]
    tone = diffuse(m.Q, G[known[G].all(1)], tone, 0.006 * k); tone = tone[:, :3] / np.maximum(tone[:, 3:], 1e-6)
    at = lambda uv: np.clip((uv * size).astype(int), 0, size - 1).T[::-1]; goal = np.stack([np.median(im['c'][tuple(at(m.uv[s]))], 0) for s in sheets])[np.argmin(np.stack([cKDTree(m.Q[m.pt[s]]).query(m.Q)[0] for s in sheets]), 0)]
    e = goal - tone; much = np.linalg.norm(e, axis=1); e *= (np.maximum(0, 1 - TONE * np.clip(d, 0, 1) ** 1.2 / np.maximum(much, 1e-6)) * known * (d < 1))[:, None]; e = (e[G_] * w[..., None]).sum(1)
    q = np.abs(e).max(1) > 0.5; res['c'][y[q], x[q]] = np.clip(c[q] + e[q], 0, 255); near['c'][y[q], x[q]] = True; cm2 = lambda q: q.sum() / len(q) * np.linalg.norm(np.cross(m.Q[G[:, 1]] - m.Q[G[:, 0]], m.Q[G[:, 2]] - m.Q[G[:, 0]]), axis=1).sum() / 2 * 1e4
    print(who, '; '.join([f'relief flatter on {cm2(near["n"][y, x]):.0f} cm2', f'colour moved on {cm2(q):.0f} cm2 by {np.linalg.norm(e[q], axis=1).mean() if q.any() else 0:.1f} of 255'] + ([f'{pale} light texels in dark cloth'] if pale else []) + store(f.g, who, out, im, res, near, 1.08)), flush=True)


if __name__ == '__main__':
    here, there = (sys.argv[2:] + [f'{WORK}/sleeves', T][len(sys.argv) - 2:])[:2]
    for who in which(sys.argv[1], here): f = Figure(who, f'{here}/{who}.glb'); paint(f, tailored(f).mesh, there)
