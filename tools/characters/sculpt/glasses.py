"""Step 3c: takes the glasses out of the sculpt and describes them as clean curves.

The sculpt melts the wire of the glasses into brows, nose and hair. Its tubes are found by their thickness, their centre lines become
two closed rims, a bridge and two temples; the tubes themselves are cut away and the skin below them is closed (reduce.py does that).
Only for figures with "wire" in figures.json. All lengths are millimetres in the face frame.
Usage: glasses.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from lib import WORK, Ray, normalize, vertex_normals

name = sys.argv[1]
d = np.load(f"{WORK}/{name}_mesh.npz"); V, F = d["V"].astype(np.float64), d["F"]
m = json.load(open(f"{WORK}/{name}_measure.json")); R, O, mm = np.array(m["head"]["R"]), np.array(m["head"]["eye"]), m["head"]["scale"] / 10
face = (np.array(json.load(open(f"{WORK}/{name}_face.json")))[:, :3] - O) @ R / mm
q = (V - O) @ R / mm; N = vertex_normals(V, F) @ R
fn = normalize(np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]]))

# ---------------------------------------------------------------- wire: the other side of it is a few millimetres away
box = np.nonzero((np.abs(q[:, 0]) < 95) & (np.abs(q[:, 1]) < 45) & (q[:, 2] > -130) & (q[:, 2] < 45))[0]
p, _, _, t = Ray(q, F).cast(q[box] - N[box] * 0.05, -N[box], np.full(len(box), 6.0))
ok = (p >= 0) & ((fn[np.maximum(p, 0)] * -N[box]).sum(1) > 0.5) & (t > 1.8) & (t < 4.7); w = box[ok]; radius = float(np.median(t[ok]) / 2)
at = np.full(len(q), -1); at[w] = np.arange(len(w)); f = at[F[(at[F] >= 0).all(1)]]
_, l = connected_components(coo_matrix((np.ones(2 * len(f)), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(len(w), len(w))), directed=False)
big = np.bincount(l)[l] > 10; w = w[big]; c = q[w] - N[w] * (t[ok][big] / 2)[:, None]         # points on the centre line


def fourier(a, y, k, wgt=None):
    G = np.concatenate([np.ones((len(a), 1))] + [np.stack([np.cos(i * a), np.sin(i * a)], 1) for i in range(1, k + 1)], 1)
    return np.linalg.lstsq(G * (1 if wgt is None else wgt[:, None]), y * (1 if wgt is None else wgt), rcond=None)[0]


def wave(k, a): return k[0] + sum(k[2 * i - 1] * np.cos(i * a) + k[2 * i] * np.sin(i * a) for i in range(1, len(k) // 2 + 1))


curves = {}; used = np.zeros(len(c), bool)
for s, iris in (("r", 468), ("l", 473)):
    o = face[iris].copy(); r = np.hypot(c[:, 0] - o[0], c[:, 1] - o[1]); k = (r > 15) & (r < 38) & (c[:, 2] > -12) & (np.abs(c[:, 0]) > 9)
    for step in range(6):
        ctr = c[k].mean(0); _, _, vt = np.linalg.svd(c[k] - ctr); nrm = vt[2] * np.sign(vt[2][2]); u = normalize(np.cross([0, 1.0, 0], nrm)); v = np.cross(nrm, u)
        x, y, h = (c - ctr) @ u, (c - ctr) @ v, (c - ctr) @ nrm
        if step == 0: cx, cy = 0.0, 0.0
        else: G = np.stack([2 * x[k], 2 * y[k], np.ones(k.sum())], 1); cx, cy = np.linalg.lstsq(G, x[k] ** 2 + y[k] ** 2, rcond=None)[0][:2]
        a, r = np.arctan2(y - cy, x - cx), np.hypot(x - cx, y - cy)
        # every direction counts the same, however many points it has
        b = ((a + np.pi) / (2 * np.pi) * 90).astype(int) % 90; cnt = np.maximum(np.bincount(b[k], minlength=90), 1); wg = 1 / np.sqrt(cnt[b])
        kr, kh = fourier(a[k], r[k], 5, wg[k]), fourier(a[k], h[k], 4, wg[k])
        e = np.hypot(r - wave(kr, a), h - wave(kh, a)); k = e < max(1.2, 4 - step)
    phi = np.linspace(0, 2 * np.pi, 240, endpoint=False); rr, hh = wave(kr, phi), wave(kh, phi)
    curves["rim_" + s] = ctr + (cx + rr * np.cos(phi))[:, None] * u + (cy + rr * np.sin(phi))[:, None] * v + hh[:, None] * nrm
    gap = 360 - 4 * len(np.unique(b[k])); used |= k; print(f"{name}: rim {s} radius {rr.min():.1f} to {rr.max():.1f}, fit {np.median(e[k]):.2f} mm, {gap} degrees without wire")
near = lambda pts, cv: cKDTree(cv).query(pts)[0]
free = (near(c, np.vstack([curves["rim_l"], curves["rim_r"]])) > 2.2)
# bridge: between the two rims, drawn as a curve over x
k = free & (np.abs(c[:, 0]) < 14) & (c[:, 2] > 0) & (c[:, 1] > -20); px = c[k, 0]
fit = [np.polyfit(px, c[k, i], 4 if k.sum() > 60 else 2) for i in (1, 2)]; lo, hi = np.percentile(px, [1, 99])
mid = np.stack([np.linspace(lo, hi, 30), np.polyval(fit[0], np.linspace(lo, hi, 30)), np.polyval(fit[1], np.linspace(lo, hi, 30))], 1)
end = lambda p, cv: cv[np.linalg.norm(cv - p, axis=1).argmin()]
curves["bridge"] = np.vstack([end(mid[0], curves["rim_r"]), mid, end(mid[-1], curves["rim_l"])])
# temples: from the rim to the ear, almost straight. Strands of hair are just as thin, so the line with the most wire on it wins
rng = np.random.default_rng(1)
for s, sg in (("r", -1), ("l", 1)):
    k = np.nonzero(free & (c[:, 0] * sg > 50) & (c[:, 2] < 16))[0]; pt = c[k]; rim = curves["rim_" + s]; best = (0, None)
    for _ in range(4000):
        a, b = pt[rng.integers(len(pt), size=2)]; dr = b - a
        if abs(dr[2]) < 12: continue
        dr = dr / dr[2]
        if abs(dr[0]) > 0.5 or abs(dr[1]) > 0.4 or np.linalg.norm(np.cross(rim - a, dr) / np.linalg.norm(dr), axis=1).min() > 5: continue
        n_ = len(np.unique((pt[np.linalg.norm(np.cross(pt - a, dr) / np.linalg.norm(dr), axis=1) < 1.5, 2] / 2).astype(int)))
        if n_ > best[0]: best = (n_, (a, dr))
    a, dr = best[1]; on = np.linalg.norm(pt - a - (pt[:, 2] - a[2])[:, None] * dr, axis=1) < 1.8
    for _ in range(3):
        kx, ky = np.polyfit(pt[on, 2], pt[on, 0], 2), np.polyfit(pt[on, 2], pt[on, 1], 1); on = np.hypot(pt[:, 0] - np.polyval(kx, pt[:, 2]), pt[:, 1] - np.polyval(ky, pt[:, 2])) < 1.3
    z = pt[on, 2]; ear = face[454 if s == "l" else 234, 2]; back = min(z.min(), ear) - 8          # hidden behind the root of the ear
    zz = np.linspace(np.percentile(z, 99), back, 40); inner = zz >= z.min()
    # beyond the last visible wire it goes on straight
    x_ = np.where(inner, np.polyval(kx, zz), np.polyval(kx, z.min()) + np.polyval(np.polyder(kx), z.min()) * (zz - z.min())); y_ = np.polyval(ky, zz); line = np.stack([x_, y_, zz], 1)
    curves["temple_" + s] = np.vstack([end(line[0], rim), line]); print(f"{name}: temple {s} wire visible from {z.max():.0f} to {z.min():.0f}, the ear begins at {ear:.0f}, ends at {back:.0f}, {on.sum()} points")

# ---------------------------------------------------------------- cut: everything that lies on the wire and looks away from its centre line
def dense(cv, closed):
    cv = np.vstack([cv, cv[:1]]) if closed else cv; s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cv, axis=0), axis=1))]; return np.stack([np.interp(np.arange(0, s_[-1], 0.4), s_, cv[:, i]) for i in range(3)], 1)
line = np.vstack([dense(v_, k.startswith("rim")) for k, v_ in curves.items()]); dist, i = cKDTree(line).query(q[box]); out = ((q[box] - line[i]) / np.maximum(dist, 1e-6)[:, None] * N[box]).sum(1)
wire = np.zeros(len(q), bool); wire[box] = (dist < 1.75 * radius) & (out > 0.35) | (dist < 1.25 * radius)
wire[w] |= near(q[w], line) < 2.2 * radius
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = e[wire[e].any(1)]
grown = wire.copy(); grown[e.ravel()] = True                                                    # one more row, so that no fillet stays
drop = grown[F].any(1)
np.savez(f"{WORK}/{name}_frame.npz", radius=radius, **curves)
np.save(f"{WORK}/{name}_drop.npy", drop)
print(f"{name}: wire {2 * radius:.1f} mm thick, {int(drop.sum())} triangles taken out")
