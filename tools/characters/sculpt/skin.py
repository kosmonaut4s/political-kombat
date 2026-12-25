"""Step 7: binds the reduced mesh to the game skeleton.

Weights come from heat diffusion over the surface ("bone heat"), then every joint is split into half steps and
the twist of arms and thighs is spread along the limb, matching the helper bones of PoseRig.
Usage: skin.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
from lib import WORK, Ray, bilinear, normalize, vertex_normals

name = sys.argv[1]
low = np.load(f"{WORK}/{name}_mesh2.npz")
rig = json.load(open(f"{WORK}/{name}_rig.json"))
bake = np.load(f"{WORK}/{name}_bake.npz")
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json"))).get(name, {})
O, R, mm = low["O"], low["R"], float(low["mm"])
to_m = lambda p: (p - [0, rig["ground"], 0]) * rig["unit"]
V, F = low["V"], low["F"]
X = to_m(V); N = vertex_normals(V, F); n = len(V)
B = {b["name"]: np.array(b["bind"]).reshape(4, 4).T for b in rig["bones"]}
at = {k: b[:3, 3] for k, b in B.items()}
cm = 0.01

# ---------------------------------------------------------------- colours tell skin, hair and cloth apart
col = np.zeros((n, 3)); cnt = np.zeros(n)
c = bilinear(bake["color"], low["body_U"])
np.add.at(col, low["body_src"], c); np.add.at(cnt, low["body_src"], 1); col /= np.maximum(cnt, 1)[:, None]
lab = rgb2lab(col[None] / 255)[0]
q = (V - O) @ R / mm
cheek = (np.abs(np.abs(q[:, 0]) - 32) < 14) & (np.abs(q[:, 1] + 40) < 14) & (q[:, 2] > -45)
ref = np.median(lab[cheek], 0)
skin = (np.hypot(lab[:, 1] - ref[1], lab[:, 2] - ref[2]) < 15) & (np.abs(lab[:, 0] - ref[0]) < 32) & (np.hypot(lab[:, 1], lab[:, 2]) > 7)

# ---------------------------------------------------------------- heat diffusion
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
def cot(a, b, c):
    u, w = X[a] - X[c], X[b] - X[c]
    return (u * w).sum(1) / np.maximum(np.linalg.norm(np.cross(u, w), axis=1), 1e-12)
ct = np.clip(np.concatenate([cot(F[:, 0], F[:, 1], F[:, 2]), cot(F[:, 1], F[:, 2], F[:, 0]), cot(F[:, 2], F[:, 0], F[:, 1])]) / 2, 0.02, 20)
def laplace(w):
    a = coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    return diags(np.asarray(a.sum(1)).ravel()) - a, a
L, A = laplace(ct)
ar = np.linalg.norm(np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]), axis=1) / 6
mass = np.bincount(F.ravel(), np.repeat(ar, 3), n) + 1e-9
Sm = diags(1 / np.asarray(((A > 0) * 1.0).sum(1)).ravel()) @ ((A > 0) * 1.0)
seg = {}
mid = lambda a, b, t: at[a] * (1 - t) + at[b] * t
for s in "lr":
    seg[f"clavicle_{s}"] = (mid(f"clavicle_{s}", f"upperarm_{s}", 0.25), mid(f"clavicle_{s}", f"upperarm_{s}", 0.9))
    seg[f"upperarm_{s}"] = (at[f"upperarm_{s}"], at[f"lowerarm_{s}"]); seg[f"lowerarm_{s}"] = (at[f"lowerarm_{s}"], at[f"hand_{s}"])
    seg[f"thigh_{s}"] = (mid(f"thigh_{s}", f"calf_{s}", 0.06), at[f"calf_{s}"]); seg[f"calf_{s}"] = (at[f"calf_{s}"], at[f"foot_{s}"])
    seg[f"foot_{s}"] = (at[f"foot_{s}"], at[f"ball_{s}"]); seg[f"ball_{s}"] = (at[f"ball_{s}"], at[f"ball_{s}"] + B[f"ball_{s}"][:3, 2] * 6 * cm)
seg["pelvis"] = (at["pelvis"], mid("pelvis", "spine_01", 0.8)); seg["pelvis_l"] = (at["pelvis"], at["thigh_l"]); seg["pelvis_r"] = (at["pelvis"], at["thigh_r"])
seg["spine_01"] = (at["spine_01"], at["spine_02"]); seg["spine_02"] = (at["spine_02"], at["spine_03"]); seg["spine_03"] = (at["spine_03"], at["neck_01"])
names = list(seg); owner = [k[:6] if k.startswith("pelvis") else k for k in names]
D = np.empty((len(names), n)); C = np.empty((len(names), n, 3))
for i, k in enumerate(names):
    a, b = seg[k]; d = b - a; t = np.clip(((X - a) @ d) / max(d @ d, 1e-9), 0, 1); C[i] = a + t[:, None] * d; D[i] = np.linalg.norm(X - C[i], axis=1)
ray = Ray(X, F); fn = normalize(np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]))
GAP = 5 * cm


def visible(i, idx):
    """The bone lies behind the surface and no more than a cloth gap of air separates them."""
    d = C[i, idx] - X[idx]; ln = np.linalg.norm(d, axis=1); d = d / np.maximum(ln, 1e-9)[:, None]
    ok = (d * N[idx]).sum(1) < 0.15
    o = X[idx] - N[idx] * 0.1 * cm; air = np.zeros(len(idx)); left = ln.copy(); inside = np.ones(len(idx), bool); live = ok.copy()
    for _ in range(6):
        k = np.nonzero(live)[0]
        if not len(k): break
        p, _, _, t = ray.cast(o[k], d[k], left[k]); h = p >= 0
        air[k[~h & ~inside[k]]] += left[k[~h & ~inside[k]]]; live[k[~h]] = False
        k, p, t = k[h], p[h], t[h]
        air[k[~inside[k]]] += t[~inside[k]]
        inside[k] = (fn[p] * d[k]).sum(1) < 0
        o[k] += d[k] * (t + 1e-4)[:, None]; left[k] -= t + 1e-4; live[k[left[k] <= 1e-3]] = False
    return ok & (air < GAP)


order = np.argsort(D, 0)
src = np.full(n, -1); todo = np.arange(n)
for rank in range(5):
    for i in range(len(names)):
        k = todo[order[rank, todo] == i]
        if len(k): v = visible(i, k); src[k[v]] = i
    todo = np.nonzero(src < 0)[0]
near = src.copy()
dist = np.where(src >= 0, D[np.maximum(src, 0), np.arange(n)], np.inf)
stiff = np.array([opt.get("stiff", {}).get(k, {"foot": 5.0, "ball": 5.0, "clavi": 1.6}.get(k.split("_")[0][:5], 1.0)) for k in owner])
H = np.where(src >= 0, stiff[np.maximum(src, 0)] / np.maximum(dist, 1.5 * cm) ** 2, 0)
lu = splu((L + diags(mass * (H + 1e-4))).tocsc())
bones = list(dict.fromkeys(owner)); W = np.zeros((n, len(bones)))
for j, k in enumerate(bones):
    p = np.isin(src, [i for i in range(len(names)) if owner[i] == k]); W[:, j] = lu.solve(mass * H * p)
W = np.clip(W, 0, None); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
w = {k: W[:, j] for j, k in enumerate(bones)}

# ---------------------------------------------------------------- thin sheets (lapels, coat tails, collars) move as one
p, a, b, t = ray.cast(X - N * 0.05 * cm, -N, np.full(n, 1.6 * cm))
sheet = np.nonzero((p >= 0) & ((fn[np.maximum(p, 0)] * N).sum(1) < -0.4))[0]
tri = F[p[sheet]]; bc = np.stack([1 - a[sheet] - b[sheet], a[sheet], b[sheet]], 1)
W = np.stack([w[k] for k in bones], 1)
for _ in range(8):
    W[sheet] = 0.5 * W[sheet] + 0.5 * (W[tri] * bc[..., None]).sum(1)
    W = 0.75 * W + 0.25 * (Sm @ W)

# ---------------------------------------------------------------- the head is rigid, the neck bends below the jaw
from scipy.cluster.vq import kmeans2
sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
jaw = np.interp(-q[:, 2], [-10, 0, 75, 150, 220], [-116, -116, -72, -62, -62])
below = jaw - q[:, 1]                                                    # millimetres under the jaw line
up = np.linalg.norm(X - (at["head"] + (at["head"] - at["neck_01"]) * 0.6), axis=1) < 26 * cm
# fabric colours are learned from the chest, hair colours from the top of the head
def palette(sel, k): return kmeans2(lab[sel], k, seed=1, minit="++")[0]
chest = np.nonzero((X[:, 1] < at["neck_01"][1] - 0.12) & (X[:, 1] > at["pelvis"][1]) & ~skin)[0]
crown = np.nonzero(up & (q[:, 1] > 15) & ~skin)[0]
away = lambda pal: np.linalg.norm(lab[:, None] - pal[None], axis=2).min(1)
df, dh = away(palette(chest, 5)), away(palette(crown, 4))
fabric = ~skin & (df < dh + 2)
axis = normalize(at["head"] - at["neck_01"]); side = np.linalg.norm(X - at["neck_01"] - ((X - at["neck_01"]) @ axis)[:, None] * axis, axis=1)
seed = (X[:, 1] < at["neck_01"][1] - 4 * cm) | ((side > 13 * cm) & (below > 25))
# beards look like fabric, so cloth ends below the chin in front; behind the jaw a raised collar may reach higher
climb = np.where((df < 7) & (dh > 15), -60, np.interp(q[:, 2], [-100, -60], [-60, 22]) - np.clip(np.abs(q[:, 0]) - 70, 0, 30) * 2.5)
go = np.nonzero(seed | (fabric & (below > climb)))[0]
_, l = connected_components(A[go][:, go], directed=False); has = np.bincount(l, seed[go]) > 0
cloth = np.zeros(n, bool); cloth[go[has[l]]] = True; cloth &= ~(skin & (below < 90) & up)
cloth |= ~up
rest_ = np.nonzero(~cloth)[0]; _, l = connected_components(A[rest_][:, rest_], directed=False)
face_part = l == np.bincount(l[np.isin(rest_, np.nonzero(cheek)[0])]).argmax()
flesh = np.zeros(n, bool); flesh[rest_[face_part]] = True
loose = ~cloth & ~flesh & (below < -8)                                   # glasses, single strands
# long hair that hair.py cut free from neck and jacket hangs on the head as a whole
mane, veil = np.zeros(n, bool), np.zeros(n, bool)
if "loose" in opt:
    src_, fi_ = np.load(f"{WORK}/{name}_mesh.npz"), np.load(f"{WORK}/{name}_fill.npz"); full_ = np.load(f"{WORK}/{name}_hair.npy"); new_ = np.zeros(len(fi_["V"]), bool); f_ = fi_["F"] - len(full_)
    for k in range(3): i_ = f_[:, k]; new_[i_[(i_ >= 0) & (fi_["kind"] == 2)]] = True
    mane = np.r_[full_, new_][cKDTree(np.vstack([src_["V"], fi_["V"]])).query(V)[1]] & up
    cap_ = np.zeros(len(new_), bool); cap_[f_[(fi_["kind"] == 1) & (f_ >= 0).all(1)]] = True; veil = np.r_[np.zeros(len(full_), bool), cap_][cKDTree(np.vstack([src_["V"], fi_["V"]])).query(V)[1]] & up
    # below the ends of the cut hair and neck are separate pieces of the mesh: every piece belongs to one side as a whole
    k = np.nonzero(up & (q[:, 1] < opt["loose"] - 8))[0]; _, l = connected_components(A[k][:, k], directed=False); mane[k] = (np.bincount(l, mane[k]) > 0.5 * np.bincount(l))[l]
    g_ = F[(mane[F].sum(1) % 3 != 0)]; print(f"{name}: hair {int(mane.sum())} points, {len(g_)} triangles between hair and skin, lowest at {q[g_].min(axis=(0, 1))[1] if len(g_) else 0:.0f} mm")
    cloth &= ~mane; flesh &= ~mane; loose |= mane
cloth |= ~flesh & ~loose
# way along the surface from the collar: the stretch of a turning head is spread over it
ew = np.linalg.norm(X[e[:, 0]] - X[e[:, 1]], axis=1); Gd = coo_matrix((np.r_[ew, ew], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
mm_ = mm * rig["unit"]
way = dijkstra(Gd, indices=np.nonzero(cloth)[0], min_only=True, limit=0.3) / mm_
back_ = dijkstra(Gd, indices=np.nonzero(flesh)[0], min_only=True, limit=0.3) / mm_
front = (1 - sm((below + 2) / 24)) * sm((q[:, 2] + 110) / 45)
f1 = (1 - sm((below - 4) / 52)) * (0.3 + 0.7 * sm(way / 55)); f1 = np.maximum(f1, front); f2 = np.maximum(1 - sm((below - 45) / 60), f1)
hd = np.where(flesh, f1, 0.0); nk = np.where(flesh, f2 - f1, 0.0)
hd[loose] = 1; nk[loose] = 0
collar = cloth & up; nk[collar] = 0.4 * (1 - sm(back_[collar] / 45)); hd[collar] = 0.1 * (1 - sm(back_[collar] / 30))
mix = np.nonzero(up & (below > -40))[0]
for _ in range(3):
    for x in (hd, nk): x[mix] = 0.6 * x[mix] + 0.4 * (Sm[mix] @ x)
    hd[mane], nk[mane] = 1, 0
# the surface that closes the neck under the hair lies well inside of it: away from its border it goes with the head like the hair on top, or it would pass for the neck
veil &= flesh & ~mane
if veil.any(): k = sm(dijkstra(Gd, indices=np.nonzero(~veil)[0], min_only=True, limit=0.3)[veil] / mm_ / 6); hd[veil] += k * nk[veil]; nk[veil] *= 1 - k
body = 1 - hd - nk
W *= body[:, None]
bones += ["neck_01", "head"]; W = np.concatenate([W, nk[:, None], hd[:, None]], 1)
W /= W.sum(1, keepdims=True)
w = {k: W[:, j].copy() for j, k in enumerate(bones)}

# ---------------------------------------------------------------- cloth of the trunk: bends with the spine by height, arms only pull at the shoulder and the armpit
# heat alone lets a sleeve in front of the chest take half of the jacket along
P0 = at["pelvis"]; ax_ = normalize(at["neck_01"] - P0); h = (X - P0) @ ax_; hj = {k: float((at[k] - P0) @ ax_) for k in ("spine_01", "spine_02", "spine_03", "neck_01", "upperarm_l", "upperarm_r", "thigh_l", "thigh_r")}
arm = {}; end_ = {}; own = np.zeros(n); low_r = 0.10 if os.path.exists(f"{WORK}/{name}_arms.npz") else 0.13      # freed arms pull less at the chest
belongs = None; IN, OUT = 0.11, 0.055                                      # so far (m) the armpit reaches into the sleeve and down the trunk: the sleeve takes most of the bend
if os.path.exists(f"{WORK}/{name}_arms.npz"):                             # arms.py knows which side of the armpit every point of the sculpt is on
    a_, m_ = np.load(f"{WORK}/{name}_arms.npz"), np.load(f"{WORK}/{name}_mesh.npz"); v_ = np.vstack([m_["V"], a_["V"]]); f_ = np.vstack([m_["F"][~a_["drop"]], a_["F"]]); n_ = vertex_normals(v_.astype(np.float64), f_)
    mark = np.r_[a_["side"], np.zeros(len(a_["V"]), a_["side"].dtype)]; new_ = a_["F"][a_["kind"] == 5]; mark[new_[new_ >= len(m_["V"])]] = 3; used_ = np.unique(f_); _, k = cKDTree(v_[used_]).query(V, k=12); k = used_[k]
    same_ = (n_[k] * N[:, None]).sum(2) > 0.35; belongs = mark[k[np.arange(n), np.where(same_.any(1), same_.argmax(1), 0)]]
for s in "lr":
    S_, E_, H_ = at[f"upperarm_{s}"], at[f"lowerarm_{s}"], at[f"hand_{s}"]; best = np.full(n, np.inf); foot_ = np.zeros((n, 3)); t_ = np.zeros(n)
    for a, b, off in ((S_, E_, 0.0), (E_, H_, np.linalg.norm(E_ - S_))):
        d = b - a; l_ = np.linalg.norm(d); d = d / l_; k = (X - a) @ d; c_ = a + np.clip(k, 0, l_ if off == 0 else 1.3 * l_)[:, None] * d; r_ = np.linalg.norm(X - c_, axis=1); m = r_ < best; best[m] = r_[m]; foot_[m] = c_[m]; t_[m] = off + k[m]
    away_ = ((X - foot_) * N).sum(1) / np.maximum(best, 1e-6); mid_ = (t_ > 0.12) & (t_ < 0.24) & (away_ > 0.5) & (best < 0.12); r_ = np.median(best[mid_]) * 1.7
    fore = (t_ > np.linalg.norm(E_ - S_) + 0.04) & (w[f"lowerarm_{s}"] > 0.5) & (best < 0.13)          # loose cuffs, inside and outside
    cand = np.nonzero((t_ > 0.1) & ((best < r_) & (away_ > -0.2) | fore) & ~flesh)[0]; _, l = connected_components(A[cand][:, cand], directed=False); sleeve = np.zeros(n, bool); sleeve[cand[l == np.bincount(l[t_[cand] > 0.2]).argmax()]] = True
    # deep folds belong to the sleeve as well
    g = dijkstra(Gd, indices=np.nonzero(sleeve)[0], min_only=True, limit=0.1); sleeve |= cloth & (fore | (t_ > 0.14) & (best < r_ / 1.7 * 1.12) & (g < 0.03))
    if belongs is not None: mine = (belongs == (1 if s == "l" else 2)) | (belongs == 3) & (best < 0.2); sleeve = (sleeve | mine & cloth & (t_ > 0.1)) & (mine | fore)
    g = dijkstra(Gd, indices=np.nonzero(sleeve)[0], min_only=True, limit=0.3); high_ = sm((h - hj[f"upperarm_{s}"] + 0.1) / 0.12); reach = low_r + (0.2 - low_r) * high_; g = np.where(np.isfinite(g), g, 1); own += sleeve
    if belongs is not None:                                               # the seam of the armpit goes part of the way with the arm, the change is shared by both sides of it
        back_in = dijkstra(Gd, indices=np.nonzero(~sleeve & cloth)[0], min_only=True, limit=0.3); way_ = np.where(sleeve, np.where(np.isfinite(back_in), back_in, 1), g)
        inner = IN * (1 - high_) * (t_ < 0.3); g = np.where(sleeve, np.maximum(inner - way_, 0), way_ + inner); reach = np.where(high_ < 1, OUT * (1 - high_) + reach * high_, reach) + inner
    arm[s] = 1 - sm(g / reach)
    if belongs is not None:                                               # few long triangles span the armpit; without this every second one would hang on the other side
        soft = np.nonzero((arm[s] > 0.01) & (arm[s] < 0.995) & (high_ < 1))[0]
        for _ in range(12): x = arm[s]; x[soft] = 0.5 * x[soft] + 0.5 * (Sm[soft] @ x)
    end_[s] = sleeve * sm(((t_ - np.linalg.norm(E_ - S_)) / np.linalg.norm(H_ - E_) - 0.2) / 0.35)          # from a fifth of the forearm on
    print(f"{name}: sleeve {s} radius {r_ * 100:.1f} cm, {int(sleeve.sum())} points")
arm = {s: v / np.maximum(1, arm["l"] + arm["r"]) for s, v in arm.items()}
torso = cloth & (h > -0.12)
legs_ = {k: w[k] for k in w if k.split("_")[0] in ("thigh", "calf", "foot", "ball")}; leg = sum(legs_.values()); fade = 1 - sm((h + 0.03) / 0.12)
trunk_ = sum(w[k] for k in ("pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r")) + 1e-9
c1, c2 = (hj["spine_01"] + hj["spine_02"]) / 2, (hj["spine_02"] + hj["spine_03"]) / 2; knots = np.array([2 * hj["spine_01"] - c1, c1, c2, 2 * hj["spine_03"] - c2])
level = np.stack([np.interp(h, knots, np.eye(4)[j]) for j in range(4)], 1)
new = {k: np.zeros(n) for k in w}
for s in "lr":
    ratio = np.where(own > 0, w[f"upperarm_{s}"] / np.maximum(w[f"upperarm_{s}"] + w[f"lowerarm_{s}"], 1e-9), 1); new[f"upperarm_{s}"] = arm[s] * ratio; new[f"lowerarm_{s}"] = arm[s] * (1 - ratio)
rest_ = 1 - arm["l"] - arm["r"]
for k, v in legs_.items(): new[k] = rest_ * v * fade
rest_ = rest_ * (1 - leg * fade)
high = {s: sm((h - hj[f"upperarm_{s}"] + 0.22) / 0.16) for s in "lr"}; cl = {s: np.clip(w[f"clavicle_{s}"] / trunk_, 0, 1) * high[s] for s in "lr"}
for s in "lr": new[f"clavicle_{s}"] = rest_ * cl[s]
rest_ = rest_ * (1 - cl["l"] - cl["r"])
for j, k in enumerate(("pelvis", "spine_01", "spine_02", "spine_03")): new[k] = rest_ * level[:, j]
bd = 1 - w["neck_01"] - w["head"]
share_ = torso * 1.0
for _ in range(6): share_ = np.where(cloth, 0.5 * share_ + 0.5 * (Sm @ share_), 0)
share_ *= sm((h + 0.12) / 0.06)
for k in w:
    if k not in ("neck_01", "head"): w[k] = (1 - share_) * w[k] + share_ * bd * new[k]
for _ in range(3):
    for k in w:
        if k not in ("neck_01", "head"): x = w[k]; w[k] = np.where(torso, 0.5 * x + 0.5 * (Sm @ x), x)
tot_ = sum(w.values()); w = {k: v / np.maximum(tot_, 1e-9) for k, v in w.items()}

# ---------------------------------------------------------------- half-step and twist bones
step = lambda x, a, b: sm((x - a) / (b - a))
out = {}
def add(k, v): out[k] = out.get(k, 0) + v
rest = np.ones(n)
for s in "lr":
    for upper, lower, half, tw, up_, r in (("upperarm", "lowerarm", "shoulder_h", "upperarm_t", (0.12, 0.85), 1), ("thigh", "calf", "hip_h", "thigh_t", (0.10, 0.85), 1)):
        a, b = w[f"{upper}_{s}"], w[f"{lower}_{s}"]
        tail = b.copy()
        if upper == "thigh": tail = b + w[f"foot_{s}"] + w[f"ball_{s}"]
        tot = a + tail; t = np.divide(tail, tot, out=np.zeros(n), where=tot > 1e-6)
        if upper == "upperarm" and opt.get("cuffs"): t = np.where(t > 0.6, np.maximum(t, end_[s]), t)      # the end of the sleeve and its band turn as one
        joint = {"upperarm": "elbow_h", "thigh": "knee_h"}[upper]
        A1, H1, B1 = np.where(t < 0.5, 1 - 2 * t, 0), np.where(t < 0.5, 2 * t, 2 - 2 * t), np.where(t < 0.5, 0, 2 * t - 1)
        # share of the whole limb against the trunk
        near_ = np.where(tot < 0.5, 0, 2 * tot - 1); hf = np.where(tot < 0.5, 2 * tot, 2 - 2 * tot)
        rest_scale = np.where(tot < 0.5, (1 - 2 * tot) / np.maximum(1 - tot, 1e-6), 0)
        o, d = at[f"{upper}_{s}"], at[f"{lower}_{s}"] - at[f"{upper}_{s}"]; u = ((X - o) @ d) / (d @ d)
        k = 1 - step(u, *up_)
        add(f"{half}_{s}", hf); add(f"{tw}_{s}", near_ * A1 * k); add(f"{upper}_{s}", near_ * A1 * (1 - k)); add(f"{joint}_{s}", near_ * H1)
        low_ = near_ * B1
        if upper == "upperarm":
            o, d = at[f"lowerarm_{s}"], at[f"hand_{s}"] - at[f"lowerarm_{s}"]; u = ((X - o) @ d) / (d @ d); k = step(u, 0.1, 0.85)
            add(f"lowerarm_t_{s}", low_ * k); add(f"lowerarm_{s}", low_ * (1 - k))
        else:
            sh = np.divide(w[f"foot_{s}"] + w[f"ball_{s}"], np.maximum(tail, 1e-6)); bl = np.divide(w[f"ball_{s}"], np.maximum(w[f"foot_{s}"] + w[f"ball_{s}"], 1e-6))
            add(f"calf_{s}", low_ * (1 - sh)); add(f"foot_{s}", low_ * sh * (1 - bl)); add(f"ball_{s}", low_ * sh * bl)
        rest *= rest_scale
for k in ("pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "neck_01", "head"):
    trunk = sum(w[j] for j in ("pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "neck_01", "head"))
    add(k, w[k] / np.maximum(trunk, 1e-6) * np.clip(1 - sum(v for j, v in out.items() if j not in ("pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r", "neck_01", "head")), 0, 1))
keys = list(out); W = np.stack([out[k] for k in keys], 1); W = np.clip(W, 0, None)
top = np.argsort(-W, 1)[:, :4]; val = np.take_along_axis(W, top, 1); val[val < 0.004] = 0; lost = 1 - val.sum(1) / W.sum(1); val /= val.sum(1, keepdims=True)
np.savez(f"{WORK}/{name}_skin.npz", bones=np.array(keys), J=top, W=val, skin=skin & ~mane, head=hd, color=col, mane=mane)
print(f"{name:9s} unseen {np.mean(near < 0):.1%} | sheets {len(sheet)} | head {int((hd > 0.99).sum())} neck {int((nk > 0.01).sum())} | dropped influence max {lost.max():.3f}")
