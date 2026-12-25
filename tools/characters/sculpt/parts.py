"""Step 8: finds out which part of the reduced mesh is jacket, trousers, shoe, tie, shirt or skin.

The labels drive recolouring for other outfits and the lagging motion of coat tails and ties.
Usage: parts.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from skimage.color import rgb2lab
from lib import WORK, Ray, normalize, vertex_normals

name = sys.argv[1]
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
low = np.load(f"{WORK}/{name}_mesh2.npz"); rig = json.load(open(f"{WORK}/{name}_rig.json")); sk = np.load(f"{WORK}/{name}_skin.npz")
V, F = low["V"], low["F"]; X = (V - [0, rig["ground"], 0]) * rig["unit"]; N = vertex_normals(V, F); n = len(V)
at = {b["name"]: np.array(b["bind"]).reshape(4, 4).T[:3, 3] for b in rig["bones"]}
bones = list(sk["bones"]); w = lambda *k: sum((sk["W"] * (sk["J"] == bones.index(b))).sum(1) for b in k if b in bones)
lab = rgb2lab(sk["color"][None] / 255)[0]
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); A = (A > 0).astype(float)
S = diags(1 / np.asarray(A.sum(1)).ravel()) @ A
cm = 0.01
head = w("head", "neck_01") > 0.3
skin = sk["skin"] & ~head
cloth = ~head & ~sk["skin"]
foot = w("foot_l", "foot_r", "ball_l", "ball_r")
legs = w("thigh_l", "thigh_r", "thigh_t_l", "thigh_t_r", "knee_h_l", "knee_h_r", "calf_l", "calf_r", "hip_h_l", "hip_h_r")

# ---------------------------------------------------------------- the coat is the outer of two layers around the hips
ray = Ray(X, F); fn = normalize(np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]))
waist = at["spine_01"][1] + 5 * cm; floor = min(at["calf_l"][1], at["calf_r"][1])
zone = np.nonzero(cloth & (X[:, 1] < waist) & (X[:, 1] > floor))[0]
# inward means towards the nearest leg or the pelvis axis, horizontally
def axis(y):
    out = []
    for s in "lr":
        a, b = at[f"thigh_{s}"], at[f"calf_{s}"]; t = np.clip((a[1] - y) / (a[1] - b[1]), -0.25, 1); out.append(a + t[:, None] * (b - a))
    return out
c = np.stack(axis(X[zone, 1]), 1); d = np.linalg.norm(c - X[zone][:, None], axis=2); c = c[np.arange(len(zone)), d.argmin(1)]
dr = c - X[zone]; dr[:, 1] = 0; dr = normalize(dr); outer = (N[zone] * dr).sum(1) < 0.1
o = X[zone] - N[zone] * 0.05 * cm; over = np.zeros(len(zone), bool); k = np.arange(len(zone)); base = np.zeros(len(zone))
for _ in range(4):
    if not len(k): break
    p, _, _, t = ray.cast(o[k], dr[k], np.full(len(k), 9 * cm)); h = (p >= 0) & (base[k] + t < 9 * cm)
    k, p, t = k[h], p[h], t[h]; base[k] += t + 1e-4
    enter = (fn[p] * dr[k]).sum(1) < -0.05
    over[k[enter]] = True; o[k] += dr[k] * (t + 1e-4)[:, None]; k = k[~enter]
low_edge = np.percentile(X[zone[over & outer], 1], 4) if (over & outer).sum() > 60 else waist
low_edge = opt.get("edge", low_edge)
seed_coat = np.zeros(n, bool); seed_coat[zone] = over & outer & (X[zone, 1] > low_edge - 1 * cm); seed_coat |= cloth & (X[:, 1] >= waist)
seed_legs = cloth & (X[:, 1] < low_edge - 3 * cm)
# an open jacket shows the trousers up to the belt: points on the fly, seen from the front (metres, x relative to the pelvis)
# "tail" lists points on its lower edge that belong to the jacket in the same way
for list_, seed_, other in (("fly", seed_legs, seed_coat), ("tail", seed_coat, seed_legs)):
    for x_, y_ in opt.get(list_, []):
        p, _, _, t = ray.cast([[at["pelvis"][0] + x_, y_, at["pelvis"][2] + 1]], [[0, 0, -1]]); hit = np.array([at["pelvis"][0] + x_, y_, at["pelvis"][2] + 1 - t[0]])
        k = cloth & (np.linalg.norm(X - hit, axis=1) < (2.5 if list_ == "fly" else 1.5) * cm); seed_ |= k; other &= ~k
if "hem" in opt: seed_legs = cloth & (X[:, 1] < opt["hem"] - 2 * cm); seed_coat = cloth & (X[:, 1] > opt["hem"] + 2 * cm)
# the rest belongs to whichever part is closer along the surface; crossing a crease such as a hem costs a detour
crease = np.clip(1 - (N[e[:, 0]] * N[e[:, 1]]).sum(1), 0, 2)
cost = np.linalg.norm(X[e[:, 0]] - X[e[:, 1]], axis=1) * (1 + 40 * crease ** 1.5) + 0.002 * np.linalg.norm(lab[e[:, 0]] - lab[e[:, 1]], axis=1) ** 1.2 / 10
G = coo_matrix((np.r_[cost, cost], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
far = lambda k: dijkstra(G, indices=np.nonzero(k)[0], min_only=True)
f = far(seed_legs) - far(seed_coat); f = np.nan_to_num(f, nan=0, posinf=1, neginf=-1)
for _ in range(3): f = 0.5 * f + 0.5 * (S @ f)
coat = cloth & (f > 0) & (X[:, 1] > floor)
if opt.get("coat") is False: coat[:] = False
hem = np.percentile(X[coat & (X[:, 1] < waist)][:, 1], 3) if (coat & (X[:, 1] < waist)).any() else waist
# shoes: again the closer part, the fold between hem and shoe costs a detour
sole = np.zeros(n)
for s in "lr":
    B = next(np.array(b["bind"]).reshape(4, 4).T for b in rig["bones"] if b["name"] == f"foot_{s}"); own = w(f"foot_{s}", f"ball_{s}") > 0.5; h = ((X - B[:3, 3]) @ B[:3, :3])[:, 1]; sole[own] = h[own] - h[own].min()
g = far(cloth & ((w("ball_l", "ball_r") > 0.5) | (foot > 0.9) & (sole < 1.6 * cm))) - far(cloth & ~coat & (foot < 0.12)); g = np.nan_to_num(g, nan=1, posinf=1, neginf=-1)
for _ in range(2): g = 0.5 * g + 0.5 * (S @ g)
shoes = cloth & (g < 0) & (foot > 0.12); trousers = cloth & ~coat & ~shoes & (X[:, 1] < waist)
np.savez(f"{WORK}/{name}_parts.npz", coat=coat, trousers=trousers, shoes=shoes, skin=skin | (sk["skin"] & head), head=head, hem=hem)
print(f"{name:9s} coat {coat.sum()} trousers {trousers.sum()} shoes {shoes.sum()} hem {hem:.2f} m, waist {waist:.2f}")
