"""Step 9: takes stray patches out of the baked colours.

The generated source models carry small pieces of shirt or skin on lapels and shoulders. Everything on the jacket that has
a foreign colour, is smaller than a few square centimetres and touches nothing but jacket is painted over. Pins can be kept
with "keep" in figures.json; "clean": false switches the step off. "paint" lists spheres (face frame, mm) for patches that hang on to the shirt.
Usage: clean.py <id> [list]
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
from lib import WORK

name = sys.argv[1]
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
b = dict(np.load(f"{WORK}/{name}_bake.npz")); low = np.load(f"{WORK}/{name}_mesh2.npz"); rig = json.load(open(f"{WORK}/{name}_rig.json"))
O, R, mm = low["O"], low["R"], float(low["mm"])
mask, pos = b["mask"], b["pos"].astype(np.float64); C = b["color"].astype(np.float32); H = mask.shape[0]
mask = mask & (np.abs(pos).sum(-1) > 0)
q = (pos - O) @ R / mm; X = (pos - [0, rig["ground"], 0]) * rig["unit"]
bone = {k["name"]: np.array(k["bind"]).reshape(4, 4).T for k in rig["bones"]}
M = bone["spine_02"]; loc = (X - M[:3, 3]) @ M[:3, :3]
back = mask & (np.abs(loc[..., 1]) < 0.12) & (loc[..., 2] < -0.06) & (np.abs(loc[..., 0]) < 0.12)
if opt.get("lift"):
    from shade import lift
    C, b["ao"], b["normal"] = lift(name, C, b["ao"].astype(np.float32), b["normal"], b["mask"], mask, pos, rig["unit"], np.median(C[back], 0), opt["lift"] if isinstance(opt["lift"], list) else [], opt.get("cracks", []), b["new"] / 255 if "new" in b else np.zeros(mask.shape))
    if "new" in b: b["rough"][b["new"] > 127] = np.median(b["rough"][back], 0)                       # sides closed by arms.py are as dull as the back
lab = rgb2lab(np.clip(C, 0, 255).astype(np.uint8))
ref = np.median(lab[back], 0)
coat = (np.linalg.norm((lab - ref) * [0.8, 1, 1], axis=-1) < 17) | (lab[..., 0] < 16)
foreign = mask & ~coat
# size of a texel in cm2, taken from its neighbours inside the same island
dx, dy = np.zeros_like(pos), np.zeros_like(pos)
dx[:, :-1] = X[:, 1:] - X[:, :-1]; dy[:-1] = X[1:] - X[:-1]
ok = mask.copy(); ok[:, :-1] &= mask[:, 1:]; ok[:-1] &= mask[1:]; area = np.linalg.norm(np.cross(dx, dy), axis=-1) * 1e4; typical = np.median(area[ok]); area = np.where(ok & (area < 6 * typical), area, typical)

lb, nl = ndimage.label(foreign, np.ones((3, 3))); isl, _ = ndimage.label(mask)
edge = mask & ~ndimage.binary_erosion(mask); ey, ex = np.nonzero(edge); tree = cKDTree(X[ey, ex]); near, idx = tree.query(X[ey, ex], k=10, distance_upper_bound=0.0014)
own = isl[ey, ex]; pairs = []
for j in range(1, 10):
    g = np.isfinite(near[:, j]); i = np.nonzero(g)[0]; t = idx[i, j]; k = own[i] != own[t]; i, t = i[k], t[k]
    a, c = lb[ey[i], ex[i]], lb[ey[t], ex[t]]; k = (a > 0) & (c > 0); pairs.append(np.stack([a[k], c[k]], 1))
pairs = np.concatenate(pairs)
_, grp = connected_components(coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(nl + 1, nl + 1)), directed=False)
gid = grp[lb]; gid[lb == 0] = -1; ng = grp.max() + 1
sel = gid >= 0; A = np.bincount(gid[sel], area[sel], ng); cnt = np.maximum(np.bincount(gid[sel], minlength=ng), 1)
cen = np.stack([np.bincount(gid[sel], q[sel][:, c], ng) / cnt for c in range(3)], 1); high = np.full(ng, -1e9); np.maximum.at(high, gid[sel], q[sel][:, 1]); lowx = np.bincount(gid[sel], X[sel][:, 1], ng) / cnt
rgb = np.stack([np.bincount(gid[sel], C[sel][:, c], ng) / cnt for c in range(3)], 1)
floor = bone["spine_01"][1, 3] + 0.06
todo = []
for i in np.nonzero((A > 0.12) & (A < opt.get("clean_cm2", 9)))[0]:
    if high[i] > opt.get("clean_top", -112) or lowx[i] < floor: continue
    if any(np.linalg.norm(cen[i] - k[:3]) < k[3] for k in opt.get("keep", [])): continue
    todo.append(i)
    if len(sys.argv) > 2: print(f"  {A[i]:5.2f} cm2  q {cen[i].round()}  rgb {rgb[i].round()}")
if opt.get("clean") is False: todo = []
hit = np.isin(gid, todo) & sel
for k in opt.get("paint", []): hit |= foreign & (np.linalg.norm(q - k[:3], axis=-1) < k[3])
if hit.any():
    small = ndimage.binary_dilation(hit, iterations=4) & mask; ring = ndimage.binary_dilation(small, iterations=10) & mask & coat & ~small
    # nearest clean jacket colours, blurred, with the grain of the jacket on top
    f = ndimage.distance_transform_edt(~(mask & coat & ~small), return_distances=False, return_indices=True)
    base = cv2.GaussianBlur(C[f[0], f[1]], (0, 0), 6); grain = C[f[0], f[1]] - base; soft = cv2.GaussianBlur(small.astype(np.float32), (0, 0), 1.0)[..., None]
    soft = np.where(small[..., None], np.maximum(soft, hit[..., None]), 0)
    C = C * (1 - soft) + (base + 0.6 * np.roll(grain, 23, 0)) * soft
    rf = b["rough"].astype(np.float32); b["rough"] = np.clip(rf * (1 - soft) + cv2.GaussianBlur(rf[f[0], f[1]], (0, 0), 6) * soft + 0.5, 0, 255).astype(np.uint8)

# thin bright lines inside skin and hair (cracks of the projected source texture), only where figures.json names the spot
lines = 0
for x0, y0, z0, r in opt.get("lines", []):
    k = mask & (np.linalg.norm(q - [x0, y0, z0], axis=-1) < r)
    if not k.any(): continue
    y, x = np.nonzero(k); y0_, y1_, x0_, x1_ = max(y.min() - 12, 0), min(y.max() + 12, H), max(x.min() - 12, 0), min(x.max() + 12, H)
    c = np.clip(C[y0_:y1_, x0_:x1_], 0, 255).astype(np.uint8); med = np.stack([cv2.medianBlur(c[..., j], 11) for j in range(3)], -1)
    diff = (c.astype(np.float32) - med) @ [0.3, 0.59, 0.11]; top = cv2.dilate(((diff > 9) & k[y0_:y1_, x0_:x1_]).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    # keep only long thin components
    l2, n2 = ndimage.label(top, np.ones((3, 3)))
    for j, s in enumerate(ndimage.find_objects(l2)):
        if s and max(s[0].stop - s[0].start, s[1].stop - s[1].start) < 22: top[l2 == j + 1] = False
    top = cv2.dilate(top.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0; c = c.astype(np.float32); c[top] = med[top]; C[y0_:y1_, x0_:x1_][top] = c[top]; lines += int(top.sum())
fill = ndimage.distance_transform_edt(~b["mask"], return_distances=False, return_indices=True); C = C[fill[0], fill[1]]
# the bands around torn sleeves (cuffs.py) take the colour of the cloth they lie on
for s in "lr":
    if f"cuff_{s}_rect" not in low.files: continue
    edge_, (o, a, c) = low[f"cuff_{s}_edge"], low[f"cuff_{s}_rect"]; k = np.nonzero(mask & (np.abs(pos - edge_.mean(0)).max(-1) < 80 * mm)); d_, i = cKDTree(pos[k]).query(edge_, k=160); col = C[k][i]; lum = col @ [0.3, 0.59, 0.11]; w = np.exp(-((d_ / (5 * mm)) ** 2)) + 1e-9
    w *= lum >= np.percentile(lum, 45, axis=1, keepdims=True); tone = (col * w[..., None]).sum(1) / w.sum(1, keepdims=True); tone = sum(np.roll(tone, j, 0) * v for j, v in ((-2, 0.1), (-1, 0.2), (0, 0.4), (1, 0.2), (2, 0.1)))
    g = (np.stack(np.meshgrid(np.arange(H) + 0.5, np.arange(H) + 0.5), -1) / H - o) @ np.linalg.inv(np.stack([a - o, c - o], 1)).T; k = (np.abs(g - 0.5) < 0.5 + 3 / H / np.array([np.linalg.norm(a - o), np.linalg.norm(c - o)])).all(-1); u, v = np.clip(g[k], 0, 1).T; n_ = len(tone); x = (u * n_) % n_; j = x.astype(int) % n_
    C[k] = (tone[j] * (1 - x % 1)[:, None] + tone[(j + 1) % n_] * (x % 1)[:, None]) * (1 - 0.8 * np.clip((v - 0.56) / 0.4, 0, 1))[:, None]
np.savez(f"{WORK}/{name}_clean.npz", color=np.clip(C + 0.5, 0, 255).astype(np.uint8), rough=b["rough"], ao=b["ao"], normal=b["normal"])
print(f"{name:9s} jacket Lab {ref.round()}, {len(todo)} patches, {hit.sum()} texels, lines {lines}")
