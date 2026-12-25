"""Finds the shapes of the hand: fingers touch what they should touch and never press into each other. Digits and palm are rounded shapes for that, measured on the hand.

Usage: shapes.py   ->   shapes.json; the lines it prints are the ones of SHAPES in src/game/animation/fingers.ts
(the thumbs of fist and point have been changed there since, see README.md)
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.interpolate import RegularGridInterpolator, griddata
from scipy.optimize import least_squares
from cage import J
from paths import work
from relief import normals
from rig import BONES, DIGITS, FINGERS, IDX, SEG, pose, unit, weights

z = np.load(work('shape1.npz')); V, F, part = z['V'], z['F'], z['part']; MAIN = np.array(BONES)[weights(V, F, part)[0][:, 0]]


def radii():
    """per segment at three stations: half width, half thickness and how far the middle lies towards the palm"""
    out = {}
    for f in DIGITS:
        for k, (a, b) in enumerate((('01', '02'), ('02', '03'), ('03', 'tip'))):
            A, B = J[f'{f}_{a}'], J[f'{f}_{b}']; l = np.linalg.norm(B - A); m = np.isin(MAIN, [f'{f}_{a}', f'{f}_h{k+1}', f'{f}_h{k+2}']); q = (V[m] - A) @ SEG[f][k]; t = q[:, 0] / l
            rr = []
            for c in (0.2, 0.5, 0.8):
                s = np.abs(t - c) < 0.13; y, zz = q[s, 1], q[s, 2]; rr.append((np.ptp(zz) / 2, np.ptp(y) / 2, -(y.max() + y.min()) / 2) if s.sum() > 8 else (np.nan,) * 3)
            out[f, k] = np.array(rr)
    return {k: np.where(np.isnan(v), np.nanmean(v, 0), v) for k, v in out.items()}


# the thumb grows out of the palm: its first two segments cannot be measured like that
RAD = radii(); RAD['thumb', 0] = np.array([[12, 12, 2.5], [12.5, 12.5, 1.5], [12, 12, 0]], float); RAD['thumb', 1] = np.array([[11.5, 11, 0], [11, 10.4, -1.2], [10.4, 9.6, -1.5]], float)


def caps(M):
    """end points and radii of every segment in a pose"""
    out = {}
    for f in DIGITS:
        for k, (a, b) in enumerate((('01', '02'), ('02', '03'), ('03', 'tip'))):
            T = M[IDX[f'{f}_{a}']]; r = RAD[f, k]; n = SEG[f][k][:, 1]; A, B = J[f'{f}_{a}'], J[f'{f}_{b}']
            r0, r1 = (r[0, :2].mean() * 1.33 - r[1, :2].mean() * 0.33), r[2, :2].mean() * 1.1 - r[1, :2].mean() * 0.1; o0, o1 = r[0, 2], r[2, 2]
            if k == 2: B = A + (B - A) * (1 - r1 * 0.9 / np.linalg.norm(B - A))
            g = lambda p: T[:3, :3] @ p + T[:3, 3]
            out[f, k] = (g(A - n * o0), g(B - n * o1), r0, r1)
    return out


def closest(a, b):
    """gap between two tapered capsules and where along them"""
    p0, p1, r0, r1 = a; q0, q1, s0, s1 = b; d1, d2 = p1 - p0, q1 - q0; r = p0 - q0; A, E, f = d1 @ d1, d2 @ d2, d2 @ r; c = d1 @ r; b_ = d1 @ d2; den = A * E - b_ * b_
    s = np.clip((b_ * f - c * E) / den, 0, 1) if den > 1e-9 else 0; t = (b_ * s + f) / E
    if t < 0: t = 0; s = np.clip(-c / A, 0, 1)
    elif t > 1: t = 1; s = np.clip((b_ - c) / A, 0, 1)
    return np.linalg.norm(p0 + d1 * s - q0 - d2 * t) - (r0 + (r1 - r0) * s) - (s0 + (s1 - s0) * t), s, t


def ground():
    """height of the palm above the plane of the hand"""
    x, y = np.arange(5, 112, 3.0), np.arange(-48, 40, 3.0)
    m = np.isin(MAIN, ['hand', 'palm_h', 'wrist_h'] + [f'{f}_{k}' for f in FINGERS for k in ('h1', '01')] + ['thumb_01']) & (normals(V, F)[:, 1] < -0.45)
    X, Y = np.meshgrid(x, y, indexing='ij'); h = griddata(V[m][:, [0, 2]], V[m][:, 1], (X, Y), 'linear')
    return RegularGridInterpolator((x, y), np.where(np.isnan(h), griddata(V[m][:, [0, 2]], V[m][:, 1], (X, Y), 'nearest'), h), bounds_error=False, fill_value=None)


palm = ground()


def palm_gap(cap, H):
    """how far a segment stays away from the palm"""
    p0, p1, r0, r1 = cap; g = []
    for t in (0, 0.35, 0.7, 1): p = H[:3, :3].T @ (p0 + (p1 - p0) * t - H[:3, 3]); g.append(palm([[np.clip(p[0], 5, 108), np.clip(p[2], -46, 36)]])[0] - p[1] - (r0 + (r1 - r0) * t))
    return np.array(g)


PAIRS = [((a, i), (b, k)) for x, a in enumerate(DIGITS) for b in DIGITS[x + 1:] for i in range(3) for k in range(3) if not (i == 0 and k == 0)]
# how far a joint may go: ('*', number) counts for all fingers
LIM = {('*', 0): (-28, 20), ('*', 1): (-20, 94), ('*', 2): (-2, 108), ('*', 3): (-4, 68), ('thumb', 0): (4, 55), ('thumb', 1): (8, 62), ('thumb', 2): (30, 112), ('thumb', 3): (-4, 58), ('thumb', 4): (-12, 78)}


def solve(p, free, want, keep=0.02, press=0.8, lim={}):
    """changes the numbers named in `free` until every wish is fulfilled, as little as possible; nothing presses deeper into something else than `press` millimetres"""
    x0 = np.array([p[a][i] for a, i in free], float); L = {**LIM, **lim}
    def put(x):
        q = {k: (list(v) if isinstance(v, tuple) else v) for k, v in p.items()}
        for (a, i), v in zip(free, x): q[a][i] = v
        return {k: (tuple(v) if isinstance(v, list) else v) for k, v in q.items()}
    lo, hi = np.array([L.get((a, i), L.get(('*', i), (-90, 130))) for a, i in free], float).T
    def err(x):
        M = pose(put(x)); C = caps(M)
        e = [np.atleast_1d(w(C, M)) for w in want] + [3 * min(0, closest(C[a], C[b])[0] + press) for a, b in PAIRS] + [2 * min(0, closest(C[f, 0], C[f, 2])[0] + 2.2) for f in FINGERS] + [2 * min(0, float(palm_gap(C[f, 2], M[0]).min()) + 2.4) for f in FINGERS]
        return np.r_[np.concatenate([np.atleast_1d(y) for y in e]), (x - x0) * keep]
    r = least_squares(err, np.clip(x0, lo + 0.1, hi - 0.1), bounds=(lo, hi), diff_step=1e-3, max_nfev=80); return put(r.x), float(np.sqrt((err(r.x)[:-len(x0)] ** 2).sum()))


# wishes: the tip of a finger lies on the palm; two segments touch; they do so at a certain share of the length of the first / of the second. `d` is the gap, `k` the weight
tip = lambda f, d=0.0, k=1.0: (lambda C, M: (float(palm_gap(C[f, 2], M[0]).min()) - d) * k)
touch = lambda a, b, d=0.0, k=1.0: (lambda C, M: (closest(C[a], C[b])[0] - d) * k)
at = lambda a, b, s, k=4.0: (lambda C, M: (closest(C[a], C[b])[1] - s) * k)
on = lambda a, b, s, k=4.0: (lambda C, M: (closest(C[a], C[b])[2] - s) * k)
ALL = [(f, i) for f in FINGERS for i in range(4)]; THUMB = [('thumb', i) for i in range(5)]


def many(p, want, starts, keep=0.03, **k):
    """the thumb finds different places depending on where it starts; the best one counts"""
    best = None
    for a0, d0, r0 in starts:
        q, e = solve(dict(p, thumb=(a0, d0, r0, 30, 35)), THUMB, want, keep, **k); c = e + abs(q['thumb'][2] - 70) * 0.004
        if best is None or c < best[2]: best = (q, e, c)
    return best[:2]


def show(n, p, e=None):
    M = pose(p); C = caps(M); bad = sorted([x for x in [(round(float(closest(C[a], C[b])[0]), 1), a, b) for a, b in PAIRS] if x[0] < -1], key=lambda x: x[0])
    print(f"  {n}: [{', '.join(f'{round(float(x),1):g}' for x in [y for f in FINGERS for y in p[f]]+list(p['thumb'])+[p['cup']])}],", '' if e is None else f'left {e:.2f},', 'press into each other:', bad or 'nothing')


def rod(f, k):
    """the segment lies on a handle of 19 mm radius across the palm"""
    def g(C, M):
        H = M[0]; c0 = H[:3, :3] @ np.array([90, -31, 0.0]) + H[:3, 3]; a = H[:3, :3] @ unit([0.10, 0, 1]); p0, p1, r0, r1 = C[f, k]; m = []
        for t in (0.3, 0.7): x = p0 + (p1 - p0) * t - c0; x = x - a * (x @ a); m.append((np.linalg.norm(x) - 19 - (r0 + (r1 - r0) * t)) * 0.4)
        return np.array(m)
    return g


def fist():
    """the fingers are rolled up to the palm so that hardly any light comes through, the thumb is pressed on index and middle finger"""
    p = dict(index=(1, 84, 113, 74), middle=(-2, 88, 112, 74), ring=(-4, 90, 110, 72), pinky=(-3, 94, 110, 64), thumb=(16, 40, 60, 40, 45), cup=15)
    p, _ = solve(p, ALL, [tip(f, -1.8, 0.5) for f in FINGERS] + [touch((f, 2), (f, 0), 0.0, 0.12) for f in FINGERS], 0.05, 1.5, {('*', 1): (70, 96), ('*', 2): (104, 117), ('*', 3): (60, 80), ('*', 0): (-9, 7), ('pinky', 1): (78, 100)})
    want = [touch(('thumb', 1), ('index', 1), -0.9), touch(('thumb', 2), ('middle', 1), -0.9), touch(('thumb', 2), ('index', 1), -0.9, 0.6), at(('thumb', 2), ('middle', 1), 0.7), touch(('thumb', 0), ('index', 2), 0.0, 0.3)]
    return many(p, want, [(10, 35, 45), (18, 50, 70), (30, 30, 60), (8, 55, 90), (22, 48, 85)], 0.02, lim={('thumb', 0): (4, 36), ('thumb', 1): (20, 66), ('thumb', 3): (10, 60), ('thumb', 4): (10, 82)})


def point(p):
    """the fist with a stretched index finger"""
    want = [touch(('thumb', 2), ('middle', 1), -0.8), touch(('thumb', 1), ('middle', 1), 2.0, 0.3), at(('thumb', 2), ('middle', 1), 0.6), touch(('thumb', 0), ('middle', 2), 3.0, 0.15)]
    return many(dict(p, index=(2, 8, 14, 7)), want, [(10, 35, 45), (18, 50, 70), (30, 30, 60), (8, 55, 90)], 0.02, lim={('thumb', 0): (4, 34)})


def soft():
    """a loosely closed hand: room for a pencil in the palm, the thumb rests on the side of the index finger"""
    p = dict(index=(1, 54, 84, 42), middle=(-2, 63, 88, 46), ring=(-5, 68, 88, 46), pinky=(-6, 74, 90, 42), thumb=(18, 34, 66, 24, 36), cup=12)
    p, _ = solve(p, ALL, [touch((a, 1), (b, 1), -0.6, 0.5) for a, b in zip(FINGERS, FINGERS[1:])], 0.06, 0.8, {('*', 0): (-10, 8)})
    want = [touch(('thumb', 2), ('index', 1), -0.8), at(('thumb', 2), ('index', 1), 0.7), on(('thumb', 2), ('index', 1), 0.62, 5)]
    return many(p, want, [(12, 30, 55), (18, 45, 65), (28, 30, 60), (10, 50, 80)], 0.03, lim={('thumb', 0): (6, 34), ('thumb', 3): (6, 44), ('thumb', 4): (8, 56)})


def grip():
    p = dict(index=(3, 52, 58, 26), middle=(0, 58, 62, 30), ring=(-3, 62, 62, 30), pinky=(-7, 64, 60, 28), thumb=(26, 48, 62, 24, 30), cup=14)
    return solve(p, [(f, i) for f in FINGERS for i in (1, 2, 3)] + THUMB, [rod(f, k) for f in DIGITS for k in (1, 2)], 0.03, 0.8)


def pinch():
    p = dict(index=(4, 46, 48, 22), middle=(0, 34, 34, 16), ring=(-5, 28, 30, 14), pinky=(-13, 22, 28, 14), thumb=(24, 42, 64, 22, 24), cup=9)
    return solve(p, [('index', 1), ('index', 2), ('index', 3)] + THUMB, [touch(('index', 2), ('thumb', 2), -0.8), at(('index', 2), ('thumb', 2), 0.92, 6), on(('index', 2), ('thumb', 2), 0.85, 6)], 0.03, 0.8)


if __name__ == '__main__':
    # open hands touch nothing and are set by eye
    R = dict(loose=(dict(index=(4, 20, 27, 12), middle=(0, 27, 34, 17), ring=(-3, 33, 38, 19), pinky=(-7, 36, 38, 18), thumb=(24, 28, 60, 12, 16), cup=7), None))
    R['soft'] = soft(); R['fist'] = fist(); R['point'] = point(R['fist'][0])
    R['flat'] = (dict(index=(4, 5, 8, 3), middle=(0, 6, 9, 4), ring=(-3.5, 6, 9, 4), pinky=(-9, 5, 10, 5), thumb=(22, 20, 62, 8, 4), cup=3), None)
    R['fan'] = (dict(index=(14, 2, 10, 4), middle=(1, 2, 8, 4), ring=(-11, 3, 10, 4), pinky=(-25, 4, 13, 5), thumb=(46, 20, 72, 4, 2), cup=0), None)
    R['grip'] = grip(); R['pinch'] = pinch()
    for n, (p, e) in R.items(): show(n, p, e)
    json.dump({n: p for n, (p, _) in R.items()}, open(work('shapes.json'), 'w'))
