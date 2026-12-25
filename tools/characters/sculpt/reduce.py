"""Step 4: removes the sculpted hands and reduces the mesh to a game-ready triangle count.

Hands are replaced later by articulated ones, because sculpted fists cannot open.
Usage: reduce.py <id> [target triangles]
"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
import bpy
from holes import close_all, loops
from lib import WORK, bilinear, normalize

name = sys.argv[1]
target = int(sys.argv[2]) if len(sys.argv) > 2 else 30000
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
d = np.load(f"{WORK}/{name}_mesh.npz")
V, F, U, W = d["V"].astype(np.float64), d["F"], d["U"], d["W"]
m = json.load(open(f"{WORK}/{name}_measure.json"))
hands = json.load(open(f"{WORK}/{name}_hands.json"))
J = {k: np.array(v) for k, v in m["joints"].items()}
n = len(V)
first = np.full(n, -1); first[W[::-1]] = np.arange(len(W))[::-1]
rgb = bilinear(np.load(f"{WORK}/{name}_color.npy"), U[first].astype(np.float64)) / 255
lab = rgb2lab(rgb[None])[0]
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
A = ((A + A.T) > 0).astype(np.float64)
S = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


def smooth(x, k):
    for _ in range(k): x = 0.5 * x + 0.5 * (S @ x)
    return x


lab = np.stack([smooth(lab[:, k], 4) for k in range(3)], 1)
kill = np.zeros(n, bool)
info = {}
for s in "lr":
    h = np.array([q["p"] for q in hands[s]])
    wr, el = J["wr_" + s], J["el_" + s]
    ax = normalize(wr - el)
    palm = (h[0] + h[5] + h[17]) / 3
    size = np.linalg.norm(h[9] - h[0])
    t = (V - wr) @ ax
    near = (np.linalg.norm(V - palm, axis=1) < 2.4 * size) | ((np.abs(t) < 0.12) & (np.linalg.norm(V - wr - t[:, None] * ax, axis=1) < 0.09))
    core = near & (np.linalg.norm(V - palm, axis=1) < 0.75 * size)
    ref = np.median(lab[core], 0)
    dist = np.sqrt(((lab[:, 1:] - ref[1:]) ** 2).sum(1) + (0.35 * (lab[:, 0] - ref[0])) ** 2)
    skin = smooth(((dist < 11) & near).astype(float), 12)
    ok = np.nonzero((skin > 0.4) & near & (t > -0.09))[0]
    sub = A[ok][:, ok]
    _, l = connected_components(sub, directed=False)
    seed = ok[np.linalg.norm(V[ok] - palm, axis=1) < 0.8 * size]
    lab_seed = np.bincount(l[np.searchsorted(ok, seed)]).argmax()
    part = ok[l == lab_seed]
    k = np.zeros(n, bool); k[part] = True
    # everything in front of the cuff belongs to the hand as well, whatever colour it has
    edge = k & (np.asarray(A @ (~k).astype(float)).ravel() > 0)
    cuff = np.percentile(t[edge & (t < 0.03)], 85) + 0.012
    ok = np.nonzero(near & (t > cuff) & (np.linalg.norm(V - palm, axis=1) < 2.0 * size))[0]
    _, l = connected_components(A[ok][:, ok], directed=False)
    seed = np.nonzero(k[ok])[0]
    part = ok[l == np.bincount(l[seed]).argmax()]
    if len(part) < 1.6 * k.sum(): k[part] = True
    else: print("  hand", s, "touches the body")
    # swallow specks inside the hand and take the border a touch into the cuff
    k = smooth(k.astype(float), 6) > 0.25
    info[s] = dict(count=int(k.sum()), wrist_from=float(t[k].min()), color=np.median(rgb[core], 0).tolist())
    kill |= k
keep = ~kill[F].any(1)
extra = lambda k: f"{WORK}/{name}_{k}"
if os.path.exists(extra("drop.npy")): keep &= ~np.load(extra("drop.npy"))                         # wire of the glasses, seams of long hair
arms = np.load(extra("arms.npz")) if os.path.exists(extra("arms.npz")) else None                   # seam between arm and trunk
if arms is not None: keep &= ~arms["drop"]
for x0, y0, z0, x1, y1, z1, r in opt.get("cut", []):                                               # single threads that stick out (axis and radius, face frame, mm)
    hq = (V - m["head"]["eye"]) @ np.array(m["head"]["R"]) / (m["head"]["scale"] / 10); a, b = np.array([x0, y0, z0]), np.array([x1, y1, z1]); t = np.clip((hq - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1); keep &= (np.linalg.norm(hq - a - t[:, None] * (b - a), axis=1) > r)[F].all(1)
_, l = connected_components(coo_matrix((np.ones(keep.sum()), (F[keep][:, 0], F[keep][:, 1])), shape=(n, n)) + coo_matrix((np.ones(keep.sum()), (F[keep][:, 1], F[keep][:, 2])), shape=(n, n)), directed=False)
size = np.bincount(l[F[keep][:, 0]], minlength=l.max() + 1)
main = size >= 2000   # drops crumbs, keeps loose parts such as glasses
G = F[keep][main[l[F[keep][:, 0]]]]
print(name, "hands", {s: (i["count"], round(i["wrist_from"], 3)) for s, i in info.items()}, "parts", np.sort(size[size > 0])[::-1][:8], "of", len(G))
v = V
if arms is not None: v = V.copy(); v[arms["moved"]] = arms["place"]
if os.path.exists(extra("fill.npz")): fi = np.load(extra("fill.npz")); v = np.vstack([v, fi["V"]]); G = np.vstack([G, fi["F"]])
if arms is not None: G = np.vstack([G, np.where(arms["F"] >= n, arms["F"] + len(v) - n, arms["F"])]); v = np.vstack([v, arms["V"]])
used, inv = np.unique(G, return_inverse=True)
v, f = v[used], inv.reshape(-1, 3)


# holes torn where a fist touched the chest or a wire the face are closed again, only the two cuffs stay open
rings = [r for r in loops(f) if len(r) <= 40 or min(np.linalg.norm(v[r].mean(0) - J[k]) for k in ("wr_l", "wr_r")) > 0.07]
v, f = close_all(v, f, rings, 0.03)
if rings: print("  closed holes with", [len(r) for r in rings], "border points")
np.savez(f"{WORK}/{name}_cut.npz", keep=np.nonzero(keep)[0][main[l[F[keep][:, 0]]]])

# ---- where detail matters: 0 = keep dense, 1 = free
head = m["head"]; R = np.array(head["R"]); eye, ear = np.array(head["eye"]), np.array(head["ear"])
q = (v - eye) @ R
face = np.exp(-((np.linalg.norm(q * [1, 0.9, 1] - [0, -0.03, 0], axis=1) / 0.085) ** 2))
skull = np.clip(1.6 - np.linalg.norm(v - (ear + R[:, 1] * 0.03), axis=1) / 0.13, 0, 1)
free = 1 - 0.95 * face - 0.55 * skull * (1 - face)
for j in ("el_l", "el_r", "kn_l", "kn_r", "sh_l", "sh_r", "hip_l", "hip_r"):
    free -= 0.12 * np.exp(-((np.linalg.norm(v - J[j], axis=1) / 0.09) ** 2))
if arms is not None:                                                      # the smooth patches of arms.py have to bend with the arm, without this a dozen points would be left of them
    if len(sys.argv) < 3: target += 1200
    near_ = np.clip(1.2 - cKDTree(arms["V"]).query(v, distance_upper_bound=0.06)[0] / 0.01, 0, 1); free -= 0.3 * near_
    if len(arms["pit"]): free[cKDTree(arms["pit"]).query(v, distance_upper_bound=0.002)[0] < 0.002] = 0         # the crease between them stays a smooth line
free = np.clip(free, 0.02, 1)

t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new("m"); me.from_pydata([], [], [])
me.vertices.add(len(v)); me.vertices.foreach_set("co", v.astype(np.float32).ravel())
me.loops.add(len(f) * 3); me.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(0, len(f) * 3, 3, dtype=np.int32))
me.update(calc_edges=True)
o = bpy.data.objects.new("o", me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
g = o.vertex_groups.new(name="free")
b = np.round(free * 50).astype(int)
for x in np.unique(b): g.add(np.nonzero(b == x)[0].tolist(), x / 50, "REPLACE")
mod = o.modifiers.new("d", "DECIMATE"); mod.ratio = target / len(f); mod.vertex_group = "free"; mod.vertex_group_factor = float(os.environ.get("FACTOR", 0.02)); mod.use_collapse_triangulate = True
r = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
r.calc_loop_triangles()
lv = np.empty(len(r.vertices) * 3, np.float32); r.vertices.foreach_get("co", lv)
lf = np.empty(len(r.loop_triangles) * 3, np.int32); r.loop_triangles.foreach_get("vertices", lf)
lv, lf = lv.reshape(-1, 3), lf.reshape(-1, 3)
hq = np.linalg.norm(lv - ear, axis=1) < 0.24
rings = [(len(r), lv[r].mean(0).round(2).tolist()) for r in loops(lf)]
print("  open borders", rings)
if arms is not None: print("  patches of the arms keep", int((cKDTree(arms["V"]).query(lv)[0] < 0.004).sum()), "points")
print("  decimated in", round(time.time() - t0, 1), "s ->", len(lv), "vertices", len(lf), "triangles, head", int(hq[lf].all(1).sum()))
np.savez(f"{WORK}/{name}_low.npz", V=lv.astype(np.float64), F=lf.astype(np.int64))
json.dump(info, open(f"{WORK}/{name}_cut.json", "w"))
