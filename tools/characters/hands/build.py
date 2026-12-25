"""Step 5: the finished shapes of the hand of a man and of a woman: the same points, corners and weights.

Usage: build.py   ->   builds.npz
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from cage import J, smooth
from paths import work
from relief import normals, relief
from rig import BONES, DIGITS, FINGERS, IDX, SEG, lap, weights


def joints(man):
    """man: 1 for the hand of a man, 0 for that of a woman, whose palm is narrower"""
    return {k: v * np.array([1, 1, 1 - 0.045 * (1 - man)]) for k, v in J.items()}


def shape(V, F, part, man):
    """V: subdivided cage. Fingers and wrist of a woman are slimmer, her knuckles and tendons softer."""
    N = normals(V, F); P = V + N * relief(V, N, man)[:, None]
    if man == 1: return P
    # slimmer around the bones of the fingers
    segs = [(f, k) for f in DIGITS for k in range(3)]; d = np.zeros((len(P), len(segs))); ax = np.zeros((len(P), len(segs), 3)); tt = np.zeros((len(P), len(segs)))
    for i, (f, k) in enumerate(segs):
        A, B = J[f'{f}_0{k+1}'], J[f'{f}_{("02","03","tip")[k]}']; n = SEG[f][k][:, 1]; off = {0: -2.0, 1: -4.0, 2: -2.5}[k] if f != 'thumb' else 0
        A, B = A + n * off, B + n * off * (0.6 if k == 2 else 1); ab = B - A; t = np.clip(((P - A) @ ab) / (ab @ ab), 0, 1); q = A + t[:, None] * ab; ax[:, i] = q
        d[:, i] = np.linalg.norm(P - q, axis=1); tt[:, i] = k + t
    o, w, mu = weights(V, F, part); full = np.zeros((len(P), len(BONES))); np.put_along_axis(full, o, w, 1)
    dig = sum(full[:, IDX[f'{f}_{b}']] for f in FINGERS for b in ('01', '02', '03', 'h2'))
    dig = dig + sum(full[:, IDX[f'{f}_h1']] * 0.5 for f in FINGERS) + sum(full[:, IDX[f'thumb_{b}']] for b in ('02', '03', 'h2', 'h3')) + full[:, IDX['thumb_01']] * smooth((mu - 0.6) / 0.4) * 0.6
    near = d.argmin(1); r = np.arange(len(P)); q = ax[r, near]; along = tt[r, near] / 3; k = 0.915 - 0.035 * along; slim = q + (P - q) * k[:, None]
    # the palm: a little narrower and flatter, the wrist most of all
    arm = smooth((14 - P[:, 0]) / 24); palm_ = P * np.stack([np.ones(len(P)), 0.94 - 0.02 * arm, 0.955 - 0.05 * arm], 1); slim = slim * np.array([1, 1, 0.955]); m = smooth(dig)[:, None]
    out = palm_ * (1 - m) + slim * m
    A, Sm = lap(F, len(P)); plate = np.zeros(len(P), bool); plate[np.unique(F[part == 2])] = True; dlt = out - P; b = (m[:, 0] > 0.02) & (m[:, 0] < 0.98) & ~plate
    for _ in range(6): dlt = np.where(b[:, None], 0.5 * dlt + 0.5 * (Sm @ dlt), dlt)
    return P + dlt


def size(P):
    r = {}
    r['length'] = P[:, 0].max(); br = (P[:, 0] > 70) & (P[:, 0] < 92) & (P[:, 2] < 36); r['breadth'] = np.ptp(P[br][:, 2]); wr = np.abs(P[:, 0] + 2) < 4
    r['wrist'] = (np.ptp(P[wr][:, 2]), np.ptp(P[wr][:, 1])); return r


if __name__ == '__main__':
    z = np.load(work('shape1.npz')); V, F, part = z['V'], z['F'], z['part']; P = {n: shape(V, F, part, m) for n, m in (('m', 1.0), ('f', 0.0))}; np.savez(work('builds.npz'), **P)
    for n in P: print({'m': 'man', 'f': 'woman'}[n], {k: np.round(v, 1).tolist() for k, v in size(P[n]).items()}, 'mm')
