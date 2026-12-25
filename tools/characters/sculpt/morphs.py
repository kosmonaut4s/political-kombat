"""Step 11: facial expressions as displacement fields on the reduced mesh (angry, pain, smile, open).

All distances are millimetres in the face frame: x to the figure's left, y up, z out of the face, origin between the eyes.
Usage: morphs.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix, csr_matrix, diags
from scipy.sparse.linalg import spsolve
from lib import WORK, Ray, normalize, vertex_normals

name = sys.argv[1]
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
low = np.load(f"{WORK}/{name}_mesh2.npz"); sk = np.load(f"{WORK}/{name}_skin.npz")
O, R, mm = low["O"], low["R"], float(low["mm"]); V, F = low["V"], low["F"]; n = len(V)
face = (np.array(json.load(open(f"{WORK}/{name}_face.json")))[:, :3] - O) @ R / mm
to_q = lambda p: (p - O) @ R / mm
q = to_q(V); N = vertex_normals(V, F) @ R
up, lo = low["upper"], low["lower"]; m = len(up); t = np.linspace(0, 1, m); side = np.minimum(t, 1 - t)
step = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
head = sk["head"] > 0.5; mane = sk["mane"] if "mane" in sk.files else np.zeros(n, bool)          # long hair hangs still in front of a moving face
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); A = (A > 0).astype(float)
S = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A

# frames of glasses are hollow tubes in front of the skin and never deform
rigid = np.zeros(n, bool)
if opt.get("glasses"):
    k = np.nonzero((np.abs(q[:, 1] - 2) < 36) & (q[:, 2] > -80) & head)[0]; fn = normalize(np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]]))
    pr, _, _, d = Ray(q, F).cast(q[k] - N[k] * 0.4, -N[k], np.full(len(k), 7.0)); hit = (pr >= 0) & ((fn[np.maximum(pr, 0)] * -N[k]).sum(1) > 0.3)
    rigid[k[hit]] = True; rigid = (S @ rigid.astype(float)) > 0.45

# ---------------------------------------------------------------- jaw: rotation about the joint in front of the ears
ax = np.array([0, face[[234, 454], 1].mean() - 4, face[[234, 454], 2].mean() - 8])
r = np.hypot(q[:, 1] - ax[1], q[:, 2] - ax[2]); phi = np.degrees(np.arctan2(q[:, 1] - ax[1], q[:, 2] - ax[2]))
path = q[up]; lip_y = np.interp(q[:, 0], path[:, 0], path[:, 1]); lx = np.abs(q[:, 0]); chin = face[152]
half = (path[-1, 0] - path[0, 0]) / 2
fixed = np.full(n, np.nan)
fixed[~head] = 0
fixed[(phi > -13) | (phi < -80) | (q[:, 2] < ax[2] + 4) | (q[:, 1] < chin[1] - 26)] = 0
fixed[(lx < half + 2) & (q[:, 1] > lip_y + 5) & (q[:, 2] > -20)] = 0
phi_lip = np.degrees(np.arctan2(lip_y - ax[1], 95))
fixed[head & (lx < half + 4) & (q[:, 1] < lip_y - 6) & (phi > -56) & (q[:, 2] > -30)] = 1
fixed[head & (lx >= half + 4) & (phi < -44) & (phi > -62) & (r > 58) & (q[:, 2] > ax[2] + 8)] = 1
crown = np.median(sk["color"][head & (q[:, 1] > 70)], 0) if (head & (q[:, 1] > 70)).any() else np.zeros(3); cheek = np.median(sk["color"][head & (lx > 25) & (lx < 45) & (np.abs(q[:, 1] + 45) < 12) & (q[:, 2] > -30)], 0)
if not opt.get("beard"):
    hair = head & (lx > 46) & (np.linalg.norm(sk["color"] - crown, axis=1) < np.linalg.norm(sk["color"] - cheek, axis=1)); fixed[hair] = 0
fixed[rigid | mane] = 0
near = np.linalg.norm(q[:, None] - q[np.r_[up[[0, -1]]]][None], axis=2).min(1)
fixed[(near < 9)] = np.where(np.isnan(fixed[near < 9]) | (fixed[near < 9] == 1) | (q[near < 9, 1] > -200), np.nan, 0)   # corners stay free
fixed[lo] = 0.42 + 0.58 * step(0, 0.3, side); fixed[up] = 0.42 * (1 - step(0, 0.24, side))
free = np.isnan(fixed); known = ~free
# cotangent weights, clamped
def cot(a, b, c): u, v = q[a] - q[c], q[b] - q[c]; return np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-6), 0.05, 6)
w_ = np.concatenate([cot(F[:, 0], F[:, 1], F[:, 2]), cot(F[:, 1], F[:, 2], F[:, 0]), cot(F[:, 2], F[:, 0], F[:, 1])])
G = coo_matrix((np.r_[w_, w_], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); L = diags(np.asarray(G.sum(1)).ravel()) - G
# squared Laplacian in the free part gives a transition without kinks
M = diags(1 / np.maximum(np.bincount(F.ravel(), np.repeat(np.linalg.norm(np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]]), axis=1) / 6, 3), n), 1e-3))
B = (L @ M @ L).tocsr()
fi, ki = np.nonzero(free)[0], np.nonzero(known)[0]; jaw = np.where(known, np.nan_to_num(fixed), 0)
jaw[fi] = spsolve((B[fi][:, fi] + 1e-9 * diags(np.ones(len(fi)))).tocsc(), -B[fi][:, ki] @ jaw[ki]); jaw = np.clip(jaw, 0, 1)
keep = np.zeros(n, bool); keep[np.r_[up, lo]] = True
for _ in range(3): jaw = np.where(keep, jaw, 0.5 * jaw + 0.5 * (S @ jaw))
jaw[rigid | mane | ~head] = 0


def rotate(p, w, deg):
    a = np.radians(deg) * w; y, z = p[:, 1] - ax[1], p[:, 2] - ax[2]
    # x axis points to the figure's left: a positive angle moves the chin down and back
    y2, z2 = y * np.cos(a) - z * np.sin(a), y * np.sin(a) + z * np.cos(a)
    return np.stack([np.zeros(len(p)), y2 - y, z2 - z], 1)


bump = lambda c, s: np.exp(-((q - c) ** 2).sum(1) / (2 * s * s))[:, None]
half_v = lambda v, s: np.array([v[0] * s, v[1], v[2]])
cr, cl = q[up[0]], q[up[-1]]                                   # corners: figure's right and left
corners = ((cr, np.sign(cr[0])), (cl, np.sign(cl[0])))
inner = [(face[[55, 107]].mean(0), -1), (face[[285, 336]].mean(0), 1)]; middle = [(face[[105, 52]].mean(0), -1), (face[[334, 282]].mean(0), 1)]; outer = [(face[[70, 46]].mean(0), -1), (face[[300, 276]].mean(0), 1)]
upper_side = q[:, 1] > lip_y; upper_side[up] = True; upper_side[lo] = False
band = np.exp(-(np.maximum(np.abs(q[:, 1] - lip_y) - 3, 0) / 7) ** 2) * np.exp(-(np.maximum(lx - half * 0.55, 0) / (half * 0.5)) ** 2) * (q[:, 2] > -25)
out = {}
d = rotate(q, jaw, 15.5); d[:, 2] += 3 * jaw
for c, s in corners: d += bump(c, 9) * half_v([-2.5, 0, 0], s)
out["open"] = d

d = np.zeros((n, 3))
for c, s in corners: d += bump(c, 12) * half_v([5.5, 6.0, -3.5], s) + bump(c + [s * 14, 26, -6], 15) * half_v([1.5, 4.5, 2.0], s)
d[:, 0] += band * q[:, 0] * 0.10; d[:, 1] += band * np.where(upper_side, 2.0, 0.6)
out["smile"] = d

d = np.zeros((n, 3))
for c, s in inner: d += bump(c, 10) * half_v([-2.6, -4.6, 1.8], s)
for c, s in middle: d += bump(c, 11) * half_v([-1.0, -2.2, 0.6], s)
for c, s in outer: d += bump(c, 11) * half_v([0, 1.6, 0], s)
for c, s in corners: d += bump(c, 11) * half_v([-1.0, -4.0, 0], s) + bump([s * 17, lip_y.mean() + 16, c[2] + 8], 9) * half_v([0.8, 2.6, 0.6], s)
out["angry"] = d

d = np.zeros((n, 3))
for c, s in inner: d += bump(c, 10) * half_v([-1.6, 4.2, 0.6], s)
for c, s in outer: d += bump(c, 12) * half_v([0, -2.6, 0], s)
for c, s in corners: d += bump(c, 12) * half_v([4.6, -1.0, -2.5], s) + bump(c + [s * 13, 30, -4], 14) * half_v([0.8, 5.0, 2.0], s) + bump([s * 14, lip_y.mean() + 12, c[2] + 9], 9) * half_v([0.6, 2.4, 0.5], s)
d[:, 1] += band * np.where(upper_side, 1.2, -1.8)
out["pain"] = d

front = head & ~rigid & ~mane & (q[:, 2] > ax[2] + 2) & (q[:, 1] > chin[1] - 34) & (q[:, 1] < 60)
res = {}
mv, tv = to_q(low["mouth_V"]), to_q(low["teeth_V"]); rows = len(mv) // m; frac = np.array([0, 0.1, 0.3, 0.5, 0.7, 0.9, 1.0])[:rows]
for k, d in out.items():
    if k != "open":
        # hair in front of the forehead takes part only a little
        d = d * front[:, None]
    d[~front] = 0; d[np.abs(d).max(1) < 0.05] = 0
    res[k] = d @ R.T * mm
    du, dl = d[up], d[lo]; mo = np.concatenate([du * (1 - f) + dl * f for f in frac])
    if k == "open": mo[:, 2] -= np.repeat([0, 0, 5, 12, 6, 0, 0][:rows], m) * np.tile(np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)), rows)
    res["mouth_" + k] = mo @ R.T * mm
np.savez(f"{WORK}/{name}_morphs.npz", jaw=jaw, rigid=rigid, axis=ax, **res)
print(f"{name:9s} jaw joint {ax.round()}, {int((jaw > 0.02).sum())} vertices move with the jaw, rigid {int(rigid.sum())}, " + ", ".join(f"{k} {np.abs(out[k]).max():.0f} mm" for k in out))
