"""Shared by the further steps: the proportions of the hand and the places of its joints, in the frame of kit.py."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from paths import work

smooth = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1))
# ---- proportions: the palm of the source is a little long, its fingers a little short (x before -> x after)
XS = np.array([[-200, -200], [10, 10], [60, 56.7], [102, 96], [121, 116.5], [160, 157.8], [204, 204.5], [260, 261]], float)
stretch = PchipInterpolator(XS[:, 0], XS[:, 1])


def warp(p):
    p = np.asarray(p, float).copy(); p[..., 0] = stretch(p[..., 0]); return p


# ---- joints before the correction: finger joints lie where the creases of the source are, the knuckles where the heads of the metacarpals show
J = {'hand': (2, 0, 1),
 'index_01': (99, -1.5, 23.4), 'index_02': (143, -1.0, 34.4), 'index_03': (166.3, -11, 39.4), 'index_tip': (190.6, -25.0, 44.0),
 'middle_01': (99.5, 2.0, 2.9), 'middle_02': (147.5, -0.8, -1.4), 'middle_03': (178, -12, -2.9), 'middle_tip': (203.8, -24.5, -5.2),
 'ring_01': (93.5, 0.8, -17.0), 'ring_02': (136.3, 0.2, -27.9), 'ring_03': (164.5, -10, -34.9), 'ring_tip': (190.0, -23.4, -41.2),
 'pinky_01': (84.5, -4.2, -35.2), 'pinky_02': (118, -5.8, -48.4), 'pinky_03': (134, -14, -54.4), 'pinky_tip': (151.2, -25.4, -60.6),
 'thumb_01': (22, -11, 19.5), 'thumb_02': (56.5, -23.2, 46.2), 'thumb_03': (87.6, -39.5, 66.8), 'thumb_tip': (111.8, -52.0, 83.8)}
J = {k: warp(v) for k, v in J.items()}


def load():
    """points in their new proportions, faces and texture coordinates of the kit, which faces are skin and which nails"""
    q = np.load(work('quads.npz')); L, F, U = q['L'].copy(), q['F'], q['U']
    faces = [[int(x) for x in f if x >= 0] for f in F]; uvs = [[tuple(x) for x in u[:len(f)]] for f, u in zip(faces, U)]
    return warp(L), faces, uvs, q['skin'], q['plate']


if __name__ == '__main__':
    L, faces, uvs, skin, plate = load()
    for k in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        c = [J[f'{k}_{x}'] for x in ('01', '02', '03', 'tip')]
        print(k, [round(float(np.linalg.norm(b - a)), 1) for a, b in zip(c, c[1:])], 'from the wrist', round(float(np.linalg.norm(c[0] - J['hand'])), 1))
    print('hand length', round(float(L[:, 0].max() - 3), 1))
