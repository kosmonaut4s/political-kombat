"""Shared by the further steps: bones, weights and the kinematics of the fingers. The formulas are the ones of src/game/animation/fingers.ts."""
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
from scipy.spatial.transform import Rotation
from cage import J, smooth, warp

FINGERS = ['index', 'middle', 'ring', 'pinky']; DIGITS = FINGERS + ['thumb']; D = np.pi / 180
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
def rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
# a direction turned towards the thumb by `splay` and towards the palm by `flex` (degrees), rolled about itself
aim = lambda splay, flex, roll=0: ry(-splay * D) @ rz(-flex * D) @ rx(roll * D)
def angles(d): d = unit(d); return np.degrees(np.arctan2(d[2], d[0])), np.degrees(np.arctan2(-d[1], np.hypot(d[0], d[2])))
ROLL = dict(index=7.0, middle=3.0, ring=2.5, pinky=-4.0, thumb=74.0)  # which way the nails look
SEG = {f: [aim(*angles(J[f'{f}_{b}'] - J[f'{f}_{a}']), ROLL[f]) for a, b in (('01', '02'), ('02', '03'), ('03', 'tip'))] for f in DIGITS}
CUP_AT = np.array([20.0, 0, -12]); CUP_AX = unit([-0.35, 0, -1.0])


def axis(a, ang):
    a = unit(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


half = lambda R: Rotation.from_rotvec(Rotation.from_matrix(R).as_rotvec() * 0.5).as_matrix()
# helpers take half of the bend of a joint, so that knuckles keep their volume; the last joint of the fingers is thin enough without one, the thumb's root bends in its whole ball
BONES = ['hand', 'wrist_h', 'fore', 'palm_h'] + [f'{f}_{k}' for f in FINGERS for k in ('01', '02', '03', 'h1', 'h2')] + [f'thumb_{k}' for k in ('01', '02', '03', 'h2', 'h3')]
IDX = {b: i for i, b in enumerate(BONES)}


def pose(p):
    """p: {index: (splay, mcp, pip, dip), ..., thumb: (away, down, roll, mcp, ip), cup, wrist: (flex, side)} in absolute angles. Returns 4x4 per bone."""
    M = {}
    def rt(R, c, to=None): T = np.eye(4); T[:3, :3] = R; T[:3, 3] = (c if to is None else to) - R @ c; return T
    wf, ws = p.get('wrist', (0, 0)); W = ry(-ws * D) @ rz(-wf * D); H = rt(W, J['hand']); M['hand'] = H; M['fore'] = np.eye(4); M['wrist_h'] = rt(half(W), J['hand'])
    c = p.get('cup', 0) * D; M['palm_h'] = H @ rt(axis(CUP_AX, c), CUP_AT)
    for f in FINGERS:
        s, a, b, d = p[f]; base = {'pinky': 1, 'ring': 0.5}.get(f, 0); B = rt(axis(CUP_AX, c * base), CUP_AT); par = H @ B; parent = np.eye(3); T = par
        want = [aim(s, a, ROLL[f])]; want.append(want[0] @ rz(-b * D)); want.append(want[1] @ rz(-d * D))
        for k in range(3):
            R = want[k] @ SEG[f][k].T; loc = parent.T @ R; o = J[f'{f}_0{k+1}']; (M.__setitem__(f'{f}_h{k+1}', T @ rt(half(loc), o)) if k < 2 else None); T = T @ rt(loc, o)
            M[f'{f}_0{k+1}'] = T; parent = R
    r, q, ro, a, b = p['thumb']; want = [aim(r, q, ro)]; want.append(want[0] @ rz(-a * D)); want.append(want[1] @ rz(-b * D)); T = H; parent = np.eye(3)
    for k in range(3):
        R = want[k] @ SEG['thumb'][k].T; loc = parent.T @ R; o = J[f'thumb_0{k+1}']; (M.__setitem__(f'thumb_h{k+1}', T @ rt(half(loc), o)) if k else None); T = T @ rt(loc, o)
        M[f'thumb_0{k+1}'] = T; parent = R
    return np.stack([M[b] for b in BONES])


# ---------------------------------------------------------------- weights
WEB = [warp((121.5, 0, 17.0)), warp((119.5, 0, -9.5)), warp((107.5, 0, -33.5))]
def seg_dist(P, a, b): ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[:, None] * ab, axis=1)


def lap(F, n):
    """which points are neighbours, and the mean over them"""
    tri = F[:, 3] < 0
    e = np.concatenate([np.stack([F[~tri][:, i], F[~tri][:, (i + 1) % 4]], 1) for i in range(4)] + [np.stack([F[tri][:, i], F[tri][:, (i + 1) % 3]], 1) for i in range(3)])
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); A = (A > 0).astype(float)
    return A, diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


ONE, ZERO, WEBZ, SOFT = 9, 16, 8, 20  # how far the pull of the thumb reaches into the web beside it
ZONE = {1: ((9, 10), (13, 16)), 2: ((8, 7.5), (6.5, 6.5)), 3: ((6, 5.5), (5, 5))}  # reach of the bend before and behind a joint: back of the hand, palm side


def split(t):
    """shares of the bone before a joint, of its helper and of the bone behind it"""
    c = smooth(2 * t - 1); p = smooth(1 - 2 * t); return p, 1 - p - c, c


def weights(V, F, part):
    """four bones and their shares for every point; how much of it is thumb"""
    n = len(V); W = np.zeros((n, len(BONES))); A, Sm = lap(F, n); plate = np.zeros(n, bool); plate[np.unique(F[part == 2])] = True
    # which finger: signed distance to the lines between two rays, seen from above
    lam = np.ones((n, 4)); rest = np.ones(n)
    for i in range(3):
        a = J[f'{FINGERS[i]}_01']; b = J[f'{FINGERS[i+1]}_01']; mid = (a + b) / 2; w = WEB[i]; back = np.array([22, 0, (12, 0, -12)[i]])
        # beyond the web the line runs in the middle between both fingers
        f1 = [J[f'{FINGERS[i]}_{k}'] for k in ('02', '03', 'tip')]; f2 = [J[f'{FINGERS[i+1]}_{k}'] for k in ('02', '03', 'tip')]; pts = [back, mid, w] + [(p + q) / 2 for p, q in zip(f1, f2)]
        pts = np.array([[p[0], p[2]] for p in pts]); o = np.argsort(pts[:, 0]); zc = np.interp(V[:, 0], pts[o, 0], pts[o, 1])
        hw = np.interp(V[:, 0], [60, mid[0], w[0], w[0] + 4], [9, 6, 2.2, 0.6]); s = smooth((V[:, 2] - zc + hw) / (2 * hw)); lam[:, i] = rest * s; rest = rest * (1 - s)
    lam[:, 3] = rest
    def chain(f, first=True):
        out = np.zeros((n, 6)); T = []  # 01 02 03 h1 h2 h3
        for k in (1, 2, 3):
            o = J[f'{f}_0{k}']; d1 = SEG[f][k - 1][:, 0]; nrm = SEG[f][k - 1][:, 1]; d0 = np.array([1.0, 0, 0]) if k == 1 and f != 'thumb' else (SEG[f][k - 2][:, 0] if k > 1 else d1)
            bis = unit(d0 + d1); q = V - o; s = q @ bis; h = q @ unit(nrm - bis * (nrm @ bis)); m = smooth(0.5 + h / 14); (a1, b1), (a2, b2) = ZONE[k]; a_ = a1 * m + a2 * (1 - m)
            b_ = b1 * m + b2 * (1 - m)
            if f == 'thumb': a_, b_ = a_ * 1.25, b_ * 1.25
            T.append(np.clip((s + a_) / (a_ + b_), 0, 1))
        p1, h1, c1 = split(T[0]); p2, h2, c2 = split(T[1]); p3, h3, c3 = split(T[2])
        if not first: p1, h1, c1 = np.zeros(n), np.zeros(n), np.ones(n)
        else: c3 = smooth(T[2] * 1.3 - 0.15); p3, h3 = 1 - c3, np.zeros(n)
        out[:, 3] = h1; out[:, 0] = c1 * p2; out[:, 4] = c1 * h2; out[:, 1] = c1 * c2 * p3; out[:, 5] = c1 * c2 * h3; out[:, 2] = c1 * c2 * c3; return p1, out
    hand = np.zeros(n)
    for i, f in enumerate(FINGERS):
        p1, c = chain(f); hand += lam[:, i] * p1
        for k, b in enumerate(('01', '02', '03', 'h1', 'h2')): W[:, IDX[f'{f}_{b}']] += lam[:, i] * c[:, k]
    # thumb: fixed on the thumb itself and on the rest of the hand, even in between
    th = [J['thumb_01'], J['thumb_02'], J['thumb_03'], J['thumb_tip']]; dt = np.min([seg_dist(V, a, b) for a, b in zip(th, th[1:])], 0)
    others = np.min([seg_dist(V, np.array([15, 0, z0]), J[f'{f}_01']) for f, z0 in zip(FINGERS, (10, 2, -7, -14))] + [seg_dist(V, J[f'{f}_{a}'], J[f'{f}_{b}']) for f in FINGERS for a, b in (('01', '02'), ('02', '03'), ('03', 'tip'))], 0)
    um = unit(th[1] - th[0]); lm = np.linalg.norm(th[1] - th[0]); tm = ((V - th[0]) @ um) / lm
    one = (dt < others - ONE) & (tm > 0.72); zero = ((others < dt - ZERO) & (tm < 1.3)) | (V[:, 0] < 9) | (V[:, 2] < -4) | ((others < dt - WEBZ) & (V[:, 0] > warp((82, 0, 0))[0]))
    one &= ~zero; free = ~(one | zero); mu = np.where(one, 1.0, 0.0); Lp = diags(np.asarray(A.sum(1)).ravel()) - A; idx = np.nonzero(free)[0]
    mu[idx] = spsolve(Lp[idx][:, idx].tocsc(), -(Lp[idx][:, np.nonzero(~free)[0]] @ mu[~free])); mu = np.clip(mu, 0, 1)
    for _ in range(SOFT): mu = np.where(V[:, 0] < 9, mu, 0.5 * mu + 0.5 * (Sm @ mu))
    _, c = chain('thumb', False); W *= (1 - mu)[:, None]; hand *= (1 - mu)
    for k, b in ((0, '01'), (1, '02'), (2, '03'), (4, 'h2'), (5, 'h3')): W[:, IDX[f'thumb_{b}']] += mu * c[:, k]
    # hollow of the palm: the side of the little finger moves a little by itself
    cup = smooth((-V[:, 2] - 2) / 26) * smooth((V[:, 0] - 16) / 42); W[:, IDX['palm_h']] = hand * cup; hand = hand * (1 - cup)
    # wrist
    t = np.clip((V[:, 0] + 15) / (15 + 13), 0, 1); p, h, c = split(t); W[:, IDX['fore']] = hand * p; W[:, IDX['wrist_h']] = hand * h; W[:, IDX['hand']] = hand * c
    for _ in range(2): W = np.where(plate[:, None], W, 0.55 * W + 0.45 * (Sm @ W))
    # nails are rigid
    for f in DIGITS: near = plate & (np.linalg.norm(V - J[f'{f}_tip'], axis=1) < 24); W[near] = 0; W[near, IDX[f'{f}_03']] = 1
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w[w < 0.01] = 0; w /= w.sum(1, keepdims=True); return o, w, mu


def skin(V, o, w, M):
    """the points in a pose"""
    h = np.c_[V, np.ones(len(V))]; out = np.zeros((len(V), 3))
    for k in range(4): out += w[:, k:k + 1] * np.einsum('nij,nj->ni', M[o[:, k]], h)[:, :3]
    return out
