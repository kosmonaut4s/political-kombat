"""Step 4: colour, relief and roughness of the skin on the new sheet. They come from the pictures of the kit, carried over point by point; veins and the skin of
the forearm are added. The colour is a share of the mean tone, so that every figure can have its own.

Usage: bake.py   ->   skin.npz
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from scipy import ndimage
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from cage import smooth
from paths import kit, work
from relief import normals, relief
from lib import bilinear, normalize, raster

SIZE = 2048; OUT = 1024


def tri_of(F, C):
    """triangles, their texture coordinates and the faces they come from"""
    q = F[:, 3] >= 0; return np.concatenate([F[:, :3], F[q][:, [0, 2, 3]]]), np.concatenate([C[:, :3], C[q][:, [0, 2, 3]]]), np.r_[np.arange(len(F)), np.nonzero(q)[0]]


def frames(V, T_, UV):
    """directions in which u and v grow on the surface, for every triangle"""
    e1, e2 = V[T_[:, 1]] - V[T_[:, 0]], V[T_[:, 2]] - V[T_[:, 0]]; d1, d2 = UV[:, 1] - UV[:, 0], UV[:, 2] - UV[:, 0]; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    r = np.where(np.abs(r) < 1e-14, 1e-14, r)
    t = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / r[:, None]; b = (e2 * d1[:, :1] - e1 * d2[:, :1]) / r[:, None]; ar = np.linalg.norm(np.cross(e1, e2), axis=1, keepdims=True)
    t, b = [x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-12) * ar for x in (t, b)]
    return t, b


def corners(x, T_, key):
    """mean over all triangles that share a corner of the sheet"""
    out = np.zeros((key.max() + 1, 3))
    for k in range(3): np.add.at(out, key[:, k], x)
    return out


def seam_keys(T_, UV):
    """one number for every corner of the sheet"""
    k = np.concatenate([T_.reshape(-1, 1), np.round(UV.reshape(-1, 2) * 1e5)], 1).astype(np.int64); _, i = np.unique(k, axis=0, return_inverse=True); return i.ravel().reshape(-1, 3)


def main():
    z = np.load(work('shape2.npz')); V, F, C, C2, part = z['V'], z['F'], z['C'], z['C2'], z['part']; N = normals(V, F); V = V + N * relief(V, N)[:, None]; N = normals(V, F)
    T_, U1, of = tri_of(F, C); _, U2, _ = tri_of(F, C2); pt = part[of]
    wed = np.arange(len(T_) * 3).reshape(-1, 3); idx, bc = raster(U2.reshape(-1, 2), wed, SIZE, SIZE); have = idx >= 0; t = idx[have].astype(np.int64); b = bc[have].astype(float)
    b = np.concatenate([1 - b.sum(1, keepdims=True), b], 1); mixv = lambda x: (x[T_[t]] * b[:, :, None]).sum(1); P = mixv(V); n = normalize(mixv(N)); uv = (U1[t] * b[:, :, None]).sum(1)
    stub = pt[t] == 1; nail = pt[t] == 2
    k1, k2 = seam_keys(T_, U1), seam_keys(T_, U2); fr = []
    for UV, key in ((U1, k1), (U2, k2)):
        a, c = frames(V, T_, UV); a, c = corners(a, T_, key), corners(c, T_, key); a = (a[key[t]] * b[:, :, None]).sum(1); c = (c[key[t]] * b[:, :, None]).sum(1)
        a = normalize(a - n * (a * n).sum(1, keepdims=True)); c = normalize(c - n * (c * n).sum(1, keepdims=True)); fr.append((a, c))
    nm = cv2.imread(kit('hands_normal.png'))[:, :, ::-1].astype(np.float32); col = cv2.imread(kit('caucasian_realistic_baseColor.png'))[:, :, ::-1].astype(np.float32)
    orm = cv2.imread(kit('hands_occlusionRoughnessMetallic.png'))[:, :, ::-1].astype(np.float32)
    s = bilinear(nm, uv.astype(np.float32)) / 127.5 - 1; s = s.astype(float)
    # the back of the hand in the source is all bumps: its large bumps are toned down, folds and fine grain stay
    lowx = cv2.GaussianBlur(nm, (0, 0), 5); lo = bilinear(lowx, uv.astype(np.float32)) / 127.5 - 1
    fine = s[:, :2] - lo[:, :2]
    detail = 0.56 * fine + 0.3 * lo[:, :2]; detail = np.where(nail[:, None], 0.35 * s[:, :2], detail); detail[stub] = 0
    # height that is added: veins on the back of the hand, folds of the wrist
    VE = [np.array(v, float) for v in ([[96, 0, 13], [80, 0, 13.5], [62, 0, 17], [42, 0, 20.5], [20, 0, 22], [-6, 0, 19], [-46, 0, 16]],
                                               [[93, 0, -7], [77, 0, -4.5], [62, 0, 2], [52, 0, 13], [44, 0, 19.5]],
                                               [[85, 0, -26], [70, 0, -22.5], [52, 0, -18], [30, 0, -14.5], [4, 0, -9], [-20, 0, -7], [-46, 0, -9]],
                                               [[62, 0, 2], [58, 0, -8], [53, 0, -17.5]])]
    def curve(v): x = np.r_[0, np.cumsum(np.linalg.norm(np.diff(v, axis=0), axis=1))]; return CubicSpline(x, v)(np.linspace(0, x[-1], 60))
    VE = [curve(v) for v in VE]; wob = lambda p: (1.1 * np.sin(p[:, 0] * 0.21 + p[:, 2] * 0.13) + 0.7 * np.sin(p[:, 0] * 0.47 + 1.3))
    trees = [cKDTree(v[:, [0, 2]]) for v in VE]
    def height(p):
        q = np.stack([p[:, 0], p[:, 2] + wob(p)], 1); h = np.zeros(len(p))
        for tr, w in zip(trees, (1.5, 1.25, 1.35, 1.1)): d, _ = tr.query(q); h = np.maximum(h, np.exp(-(d / w) ** 2) * w / 1.5)
        return 0.42 * h * smooth((p[:, 0] + 40) / 40)
    back = smooth((n[:, 1] - 0.25) / 0.45) * (~nail)
    def crease(p):  # two lines across the inside of the wrist
        return (-0.26 * np.exp(-((p[:, 0] - 3.5 - 0.018 * p[:, 2] ** 2 * 0.4 + 0.9 * np.sin(p[:, 2] * 0.35)) / 1.1) ** 2) - 0.13 * np.exp(-((p[:, 0] + 6 - 0.8 * np.sin(p[:, 2] * 0.3)) / 1.0) ** 2)) * smooth((15 - np.abs(p[:, 2])) / 7)
    pal = smooth((-n[:, 1] - 0.2) / 0.4) * (~nail); H = lambda p: back * height(p) + pal * crease(p); e = 0.35; a2, b2 = fr[1]; gu = (H(P + a2 * e) - H(P - a2 * e)) / (2 * e)
    gv = (H(P + b2 * e) - H(P - b2 * e)) / (2 * e)
    # fine grain of the forearm, where the source has no skin
    rng = np.random.default_rng(7); g = cv2.GaussianBlur(rng.standard_normal((SIZE, SIZE)).astype(np.float32), (0, 0), 2.2); g /= g.std()
    grain = np.stack([np.roll(g, 1, 1) - np.roll(g, -1, 1), np.roll(g, 1, 0) - np.roll(g, -1, 0)], -1)[have] * 0.16
    # source: green points up the picture; ours: along growing v, which points down
    d3 = fr[0][0] * detail[:, :1] - fr[0][1] * detail[:, 1:] * 1.0; dn = np.stack([(d3 * a2).sum(1), (d3 * b2).sum(1)], 1); fade = smooth((P[:, 0] - 4) / 34)[:, None]
    dn = np.where(nail[:, None], dn, dn * fade + grain * (1 - fade) * 0.8); dn -= np.stack([gu, gv], 1) * 1.0
    nz = np.sqrt(np.maximum(0.05, 1 - (dn ** 2).sum(1))); NM = np.zeros((SIZE, SIZE, 3), np.float32); NM[..., 2] = 1; NM[have] = np.stack([dn[:, 0], dn[:, 1], nz], 1)
    # ---- colour as a share of the mean tone of the skin, in linear light
    lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); c = lin(bilinear(col, uv.astype(np.float32)) / 255.0).astype(float); sk = ~stub & ~nail
    mean = np.median(c[sk & (P[:, 0] < 110)], 0); ratio = c / mean
    ratio = np.exp(np.log(np.maximum(ratio, 0.02)) * [0.62, 0.62, 0.62]); ratio = np.where(stub[:, None], 1.0, ratio)
    # broad patches (the red back of the hand) are taken back and end softly before the wrist, freckles and folds stay a little longer
    im = np.ones((SIZE, SIZE, 3), np.float32); wt = np.zeros((SIZE, SIZE), np.float32); ok = ~nail; im[have] = np.where(ok[:, None], np.log(ratio), 0); wt[have] = ok; im[~have] = 0
    g_ = lambda x: cv2.GaussianBlur(x, (0, 0), 26); broad = np.exp((g_(im) / np.maximum(g_(wt), 1e-3)[..., None])[have]); wide = smooth((P[:, 0] - 0) / 75)[:, None]
    ratio = np.where(nail[:, None], ratio, (1 + (broad - 1) * 0.72 * wide) * (1 + (ratio / broad - 1) * fade))
    # veins shimmer bluish, folds are a little darker
    ratio *= 1 - (back * height(P) / 0.42)[:, None] * np.array([0.10, 0.035, 0.0])
    ratio *= 1 + (pal * crease(P))[:, None] * np.array([0.25, 0.4, 0.4])
    RT = np.ones((SIZE, SIZE, 3), np.float32); RT[have] = ratio
    r = bilinear(orm, uv.astype(np.float32))[:, 1] / 255.0; r = np.where(stub, np.median(r[sk]), r); r = np.where(nail, 0.38, np.maximum(0.57 + (r - np.median(r[sk])) * 1.2, 0.48))  # the source has veins painted in that shine as if they were wet
    RO = np.full((SIZE, SIZE), 0.55, np.float32); RO[have] = r
    print('mean tone of the source', (mean * 255).round(1), 'ratio 5..95%', np.quantile(ratio[sk], [0.05, 0.5, 0.95], axis=0).round(2).tolist(), 'nails', np.median(ratio[nail], 0).round(2), 'rough skin', np.quantile(r[sk], [0.1, 0.5, 0.9]).round(2), 'nail', np.median(r[nail]).round(2))
    near = tuple(ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True)); NM, RT, RO = NM[near], RT[near], RO[near]
    dn_ = lambda x: cv2.resize(x, (OUT, OUT), interpolation=cv2.INTER_AREA); NM, RT, RO = dn_(NM), dn_(RT), dn_(RO); NM /= np.linalg.norm(NM, axis=2, keepdims=True)
    np.savez(work('skin.npz'), normal=NM, ratio=RT, rough=RO)


if __name__ == '__main__': main()
