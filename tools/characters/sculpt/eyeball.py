"""Step 15h: rounds what lies in the opening of an eye. The game draws iris and white from the front on whatever the sculpt has there. Where that is not a ball but has a step, as behind the
pupil that sockets.py has closed on Pistorius, half of the iris disappears behind the step as soon as one looks from the side, along a straight edge. The corners inside the opening move along
the line of sight of the front, so from there nothing changes; the lids stay where they are. A second run finds a round eye and moves nothing further than a tenth of a millimetre.

Usage: eyeball.py <id,id,...|all> [folder with the figures] [folder for the results]   (public/assets/characters without them; step 16 afterwards)
       eyeball.py check <id,id,...|all> [folder with the figures]   how steep the surface is inside the opening, in degrees
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.interpolate import RBFInterpolator
from chin import ASSETS, Face
from glb import Glb, which
from lib import Ray, normalize

BALL, RIM, DEEP, HIDDEN = 12.5, 1.1, 9, 2  # radius of an eye, how far inside of the lids it is all round, and how far behind its middle, or behind what one sees, a corner no longer belongs to it; millimetres
STEEP = 45  # degrees from which on a surface can hide a part of the iris from somebody at 45 degrees


def lids(e, x, y):
    """how many millimetres a place lies inside the opening: below the upper lid, above the lower one"""
    p = (x - e['center'][0]) / e['half']; b = np.maximum(0, 1 - p * p); at = lambda c: e['center'][1] + e['half'] * (e['tilt'] * p + b * (c[0] + c[1] * p + c[2] * p * p)); return np.where(np.abs(p) < 1, np.minimum(at(e['upper']) - y, y - at(e['lower'])), -9.0)


def front(f, x, y):
    """what somebody in front sees there: how far out it lies, and its triangle"""
    t, _, _, far = Ray(f.q, f.F).cast(np.stack([x, y, np.full(x.shape, 60.0)], 1), np.tile([0, 0, -1.0], (len(x), 1))); return 60 - far, t


def lean(f, e):
    """degrees between the surface in the opening and the line of sight, in the worst twentieth, and how much of it is too steep"""
    x, y = (v.ravel() for v in np.meshgrid(*(np.arange(e['center'][i] - e['half'], e['center'][i] + e['half'], 0.2) for i in (0, 1)))); k = lids(e, x, y) > 0.5; _, t = front(f, x[k], y[k]); q = f.q[f.F[t]]
    a = np.degrees(np.arccos(np.clip(normalize(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]))[:, 2], -1, 1))); return np.percentile(a, 95), (a > STEEP).mean() * 100


def ball(f, e):
    """the corners in the opening and where they go: on a ball that is hung up at the lids"""
    c, h = e['center'], e['half']; w = np.linspace(-0.97, 0.97, 60); at = lambda k, o: c[1] + h * (e['tilt'] * w + (1 - w * w) * (k[0] + k[1] * w + k[2] * w * w)) + o
    x = np.r_[c[0] + w * h, c[0] + w * h]; y = np.r_[at(e['upper'], 0.2), at(e['lower'], -0.2)]; z, _ = front(f, x, y); z = np.minimum(z, np.median(z) + 4)
    rim = lambda u: BALL - np.sqrt(np.maximum(BALL ** 2 - ((u[:, 0] - c[0]) * 0.8) ** 2 - (u[:, 1] - c[1]) ** 2, 1.0)); u = np.stack([x, y], 1); q = f.q; near = np.nonzero((lids(e, q[:, 0], q[:, 1]) > 0) & (q[:, 2] > c[2] - DEEP))[0]; near = near[front(f, *q[near, :2].T)[0] < q[near, 2] + HIDDEN]; v = q[near, :2]
    # the ball hangs at the lids: what is left between its height and theirs goes over evenly from one lid to the other
    hang = RBFInterpolator(u, z + rim(u), kernel='thin_plate_spline', smoothing=3.0, degree=1); s = np.clip(lids(e, *v.T) / RIM, 0, 1); s = s * s * (3 - 2 * s); to = q[near].copy(); to[:, 2] += (hang(v) - rim(v) - to[:, 2]) * s; return near, to


def round_(who, g, check):
    f = Face(g); face = next(n['extras']['face'] for n in g.js['nodes'] if 'face' in n.get('extras', {})); m = np.array(face['frame']).reshape(3, 4); told = []
    for side, e in face['eyes'].items():
        a = lean(f, e)
        if check: told.append('%s: %.0f degrees, %.0f %% too steep' % (side, *a)); continue
        k, to = ball(f, e); far = np.linalg.norm(to - f.q[k], axis=1); f.q[k] = to; f.V[k] = (to - m[:, 3]) @ np.linalg.inv(m[:, :3]).T; b = lean(f, e); told.append('%s: %d corners by up to %.1f mm, %.0f degrees before, %.0f now, too steep %.0f %% before, %.0f now' % (side, (far > 0.05).sum(), far.max(), a[0], b[0], a[1], b[1]))
    if not check:
        n = np.zeros_like(f.V); c = np.cross(f.V[f.F[:, 1]] - f.V[f.F[:, 0]], f.V[f.F[:, 2]] - f.V[f.F[:, 0]]); [np.add.at(n, f.F[:, i], c) for i in range(3)]; n = normalize(n)[f.at]; V = f.V[f.at]; at = 0
        for p, k in zip(f.parts, f.n):
            a = p['attributes']; old = g.read(a['POSITION'])[:, :3]; new = V[at:at + k]; moved = np.linalg.norm(new - old, axis=1) > 2e-5; N = g.read(a['NORMAL']).copy(); P = np.where(moved[:, None], new, old).astype('<f4'); N[moved, :3] = np.round(n[at:at + k][moved] * 127); at += k
            if moved.any(): g.put(a['POSITION'], P); g.put(a['NORMAL'], N)
    return told


if __name__ == '__main__':
    check = sys.argv[1] == 'check'; ids, *folders = sys.argv[1 + check:]; src = folders[0] if folders else ASSETS; out = folders[1] if len(folders) > 1 else src
    for who in which(ids, src):
        g = Glb(os.path.join(src, who + '.glb')); told = round_(who, g, check)
        if not check: g.save(os.path.join(out, who + '.glb'))
        print(who, '; '.join(told))
