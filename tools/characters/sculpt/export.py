"""Step 12: writes the finished figure: public/assets/characters/<id>.glb and three WebP textures.

Meshes: m_body, m_face (with the expressions), and where a figure has them m_hair (long hair, swings from the ears down) and m_glasses (clean
wire along the curves of glasses.py).
Textures: sculpt_<id>_c colour, _n normal, _m masks (red: suit or jacket, green: roughness, blue: tie or trousers).
Usage: export.py <id>
"""
import json, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import dijkstra
from skimage.color import rgb2lab
from lib import WORK, Ray, interp, normalize, raster, vertex_normals

name = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "../../..")
OUT_C, OUT_T = os.environ.get("OUT_C", f"{ROOT}/public/assets/characters"), os.environ.get("OUT_T", f"{ROOT}/public/assets/textures")
opt = json.load(open(f"{HERE}/figures.json")).get(name, {})
low, sk, parts, mo = (np.load(f"{WORK}/{name}_{k}.npz") for k in ("mesh2", "skin", "parts", "morphs"))
bake, clean = np.load(f"{WORK}/{name}_bake.npz"), np.load(f"{WORK}/{name}_edges.npz")
rig = json.load(open(f"{WORK}/{name}_rig.json")); bj = json.load(open(f"{WORK}/{name}_bake.json"))
O, R, mm = low["O"], low["R"], float(low["mm"]); unit, ground = rig["unit"], np.array([0, rig["ground"], 0])
MORPHS = ["angry", "pain", "smile", "open"]
met = lambda p: (p - ground) * unit
SIZE = 2048

# ---------------------------------------------------------------- skeleton: the 53 bones of the game plus the helper bones
names = [b["name"] for b in rig["bones"]]; rest = {b["name"]: np.array(b["rest"], float) for b in rig["bones"]}; bind = {b["name"]: np.array(b["bind"], float).reshape(4, 4).T for b in rig["bones"]}
parent = {b["name"]: b["parent"] for b in rig["bones"]}
for s in "lr":
    for half, twist, up, bone in (("shoulder_h", "upperarm_t", f"clavicle_{s}", "upperarm"), ("elbow_h", None, f"upperarm_{s}", "lowerarm"), ("hip_h", "thigh_t", "pelvis", "thigh"), ("knee_h", None, f"thigh_{s}", "calf"), ("lowerarm_t", None, f"lowerarm_{s}", "lowerarm")):
        for x in (half, twist):
            if x: k = f"{x}_{s}"; names.append(k); rest[k] = rest[f"{bone}_{s}"]; bind[k] = bind[f"{bone}_{s}"]; parent[k] = up
index = {k: i for i, k in enumerate(names)}

# ---------------------------------------------------------------- one vertex list: body, mouth, teeth, cuffs, hands
V, F, src = low["V"], low["F"], low["body_src"]; n = len(V)
vn = vertex_normals(V, F)
sb = list(sk["bones"]); remap = np.array([index[b] for b in sb])
pieces = []
def piece(p, nr, uv, f, j, w, morph=None, sway=None, mesh="body"):
    k = len(p); pieces.append(dict(p=p, n=nr, u=uv, f=f, j=j, w=w, m=morph if morph is not None else np.zeros((4, k, 3)), s=sway if sway is not None else np.zeros(k), mesh=mesh))
def single(b, k): j = np.zeros((k, 4), int); j[:, 0] = index[b]; w = np.zeros((k, 4)); w[:, 0] = 1; return j, w

# ---------------------------------------------------------------- the lower half of an open jacket lags behind the body
at = {k: bind[k][:3, 3] for k in names}; X = met(V)
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); A = (A > 0).astype(float); S = diags(1 / np.asarray(A.sum(1)).ravel()) @ A
sway = np.zeros(n)
if "hem" not in opt:
    top = at["pelvis"][1] + 0.07; sway = np.where(parts["coat"], np.clip((top - X[:, 1]) / max(top - float(parts["hem"]), 0.05), 0, 1), 0) ** 1.4
    for _ in range(4): sway = 0.4 * sway + 0.6 * (S @ sway)
    sway[parts["shoes"]] = 0

# ---------------------------------------------------------------- layers of cloth
near = lambda k: diags(1 / np.asarray(A.sum(1)).ravel()) @ (A @ k)
full = np.zeros((n, len(sb))); np.add.at(full, (np.arange(n)[:, None], sk["J"]), sk["W"])
if "hem" not in opt:
    sp = np.stack([at[k] for k in ("pelvis", "spine_01", "spine_02", "spine_03", "neck_01")]); y = X[:, 1]; low_y = float(parts["hem"]) - 0.02
    c = np.stack([np.interp(y, sp[:, 1], sp[:, k]) for k in range(3)], 1)
    for s_ in "lr": # below the pelvis the nearer leg is the middle, between the legs the point itself
        a, b = at[f"thigh_{s_}"], at[f"calf_{s_}"]; t = np.clip((a[1] - y) / (a[1] - b[1]), 0, 1); leg = a + t[:, None] * (b - a); outside = (X[:, 0] - leg[:, 0]) * (1 if s_ == "l" else -1) > 0; mine = (y < sp[0, 1]) & ((X[:, 0] > sp[0, 0]) == (s_ == "l"))
        c[mine] = np.where(outside[:, None], leg, np.stack([X[:, 0], y, leg[:, 2]], 1))[mine]
    out = X - c; out[:, 1] = 0; out = normalize(out); arms = np.isin(np.array(sb)[sk["J"][np.arange(n), sk["W"].argmax(1)]], [f"{b}_{s_}" for s_ in "lr" for b in ("upperarm", "upperarm_t", "elbow_h", "lowerarm", "lowerarm_t", "shoulder_h", "hand")])
    trunk = (y > low_y) & (y < sp[-1, 1] - 0.1) & ~parts["skin"] & ~arms; ray = Ray(X, F); tri_ok = trunk[F].all(1)
    # lining, pockets and shirt move like the cloth that covers them: follow the way outwards to the last layer
    k = np.nonzero(trunk)[0]; o = X[k] + out[k] * 0.002; left = np.full(len(k), 0.09); hit = np.full((len(k), 3), np.nan); live = np.arange(len(k))
    for _ in range(6):
        p, u_, v_, t = ray.cast(o[live], out[k[live]], left[live]); h = (p >= 0) & tri_ok[np.maximum(p, 0)]; live, p, u_, v_, t = live[h], p[h], u_[h], v_[h], t[h]
        if not len(live): break
        hit[live] = interp(X, F, p, u_, v_); o[live] += out[k[live]] * (t + 1e-3)[:, None]; left[live] -= t + 1e-3; live = live[left[live] > 0]
    covered = np.zeros(n, bool); covered[k] = ~np.isnan(hit[:, 0]); top_ = np.zeros((n, 3)); top_[k] = hit
    # trousers under the coat tails keep their own bones, or the legs could not bend
    covered &= parts["coat"] | (y > sp[0, 1] - 0.02); outer = np.nonzero(trunk & ~covered & ((vn * out).sum(1) > 0.1))[0]
    from scipy.spatial import cKDTree
    ci = np.nonzero(covered)[0]; d, nb = cKDTree(X[outer]).query(top_[ci], 12); g = np.exp(-(d / 0.02) ** 2) + 1e-6 / (d + 1e-3); g /= g.sum(1, keepdims=True); target = (full[outer][nb] * g[..., None]).sum(1); tsway = (sway[outer][nb] * g).sum(1)
    mix = np.zeros(n); mix[ci] = 1
    for _ in range(4): mix = np.where(covered, mix, 0.5 * near(mix))
    T, ts = full.copy(), sway.copy(); T[ci], ts[ci] = target, tsway
    for _ in range(4): T = np.where(covered[:, None], T, near(T)); ts = np.where(covered, ts, near(ts))
    apart = np.abs(full[ci] - target).sum(1) / 2; full += (T - full) * mix[:, None]; sway += (ts - sway) * mix
    print(f"{name}: {len(ci)} covered points follow the outer cloth, weights differed by {np.median(apart):.2f}, at most {apart.max():.2f}")
    # shirt and trousers under the jacket keep a distance to it, or they would show through when the trunk bends
    k = np.nonzero(trunk & ((vn * out).sum(1) > 0.25))[0]; p, _, _, t = ray.cast(X[k] + vn[k] * 0.002, vn[k], np.full(len(k), 0.07)); under = np.zeros(n); under[k[(p >= 0) & ~arms[F[np.maximum(p, 0), 0]]]] = 1
    for _ in range(3): under = np.minimum(under, 0.35 * under + 0.65 * near(under))
    X = X - vn * (opt.get("tuck", 0.02) * under)[:, None]; print(f"{name}: {int((under > 0.5).sum())} hidden points moved inwards")
order_ = np.argsort(-full, 1)[:, :4]; JJ = order_; WW = np.take_along_axis(full, order_, 1); WW[WW < 0.004] = 0; WW /= WW.sum(1, keepdims=True)

disp = np.stack([mo[k] for k in MORPHS]) * unit
body = dict(p=X[src], n=vn[src], u=low["body_U"], f=low["body_F"], j=remap[JJ[src]], w=WW[src], m=disp[:, src], s=sway[src])
eyes = bj["eyes"]; q = (V - O) @ R / mm; zone = np.zeros(n, bool)
for x in eyes.values(): zone |= (np.abs(q[:, 0] - x["center"][0]) < x["half"] * 1.7) & (np.abs(q[:, 1] - x["center"][1]) < x["half"] * 1.3) & (np.abs(q[:, 2] - x["center"][2]) < 20)
inface = ((np.abs(disp).max((0, 2)) > 0) | zone)[src][body["f"]].any(1)
mane = sk["mane"] if "mane" in sk.files else np.zeros(n, bool); hair = mane[src][body["f"]].all(1); swing = np.zeros(n)
if hair.any():
    # from the middle of the ears to the tips, and nowhere right beside the skin the hair has grown from
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = e[mane[e].any(1)]; root_ = np.unique(e[mane[e] & ~mane[e].all(1)[:, None]])
    way = dijkstra(coo_matrix((np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1) + 1e-6, (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(), directed=False, indices=root_, min_only=True)
    swing[mane] = (np.clip((10 - q[:, 1]) / max(10 - q[mane, 1].min(), 1), 0, 1) ** 1.3 * np.clip(np.where(np.isfinite(way), way, 99) / 45, 0, 1))[mane]
for sel, mesh in ((~inface & ~hair, "body"), (inface & ~hair, "face"), (hair, "hair")):
    if not sel.any(): continue
    us, iv = np.unique(body["f"][sel], return_inverse=True)
    pieces.append({k: (v[:, us] if k == "m" else v[us]) for k, v in body.items() if k != "f"} | dict(f=iv.reshape(-1, 3), mesh=mesh) | (dict(s=swing[src][us]) if mesh == "hair" else {}))
for k in ("mouth", "teeth"):
    p = low[k + "_V"]; f = low[k + "_F"]; j, w = single("head", len(p))
    piece(met(p), vertex_normals(p, f), low[k + "_U"], f, j, w, np.stack([mo["mouth_" + x] for x in MORPHS]) * unit if k == "mouth" else None, None, "face")
for s in "lr":
    p, f = low[f"cuff_{s}_V"], low[f"cuff_{s}_F"]; j, w = single(f"lowerarm_t_{s}", len(p)); piece(met(p), low[f"cuff_{s}_N"] if f"cuff_{s}_N" in low.files else vertex_normals(p, f), low[f"cuff_{s}_U"], f, j, w)
    p, f, w = low[f"hand_{s}_V"], low[f"hand_{s}_F"], low[f"hand_{s}_W"]; j = np.array([[index[b if b != f"lowerarm_{s}" else f"lowerarm_t_{s}"] if b in index else 0 for b in row] for row in low[f"hand_{s}_J"]])
    piece(met(p), vertex_normals(p, f), low["hand_U"], f, j, w / w.sum(1, keepdims=True))

# ---------------------------------------------------------------- glasses: tubes along the curves found in the sculpt, in millimetres of the face frame
def tube(curve, steps, sides, thick, high, closed=False):
    """Wire along a curve; `thick` and `high` are half its width and half its height."""
    c = np.vstack([curve, curve[:1]]) if closed else curve; s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; at_ = np.linspace(0, s_[-1], steps, endpoint=not closed)
    c = np.stack([np.interp(at_, s_, c[:, i]) for i in range(3)], 1); t = normalize(np.roll(c, -1, 0) - np.roll(c, 1, 0)) if closed else normalize(np.gradient(c, axis=0))
    # rims: the second axis points out of the face, everything else: upwards
    ref_ = normalize(np.cross(c - c.mean(0), np.roll(c, -1, 0) - c).sum(0)) if closed else np.array([0, 1.0, 0]); a = normalize(np.cross(t, np.broadcast_to(ref_, t.shape))); b = np.cross(a, t)
    ph = 2 * np.pi * np.arange(sides) / sides; v = (c[:, None] + a[:, None] * (thick * np.cos(ph))[:, None] + b[:, None] * (high * np.sin(ph))[:, None]).reshape(-1, 3); nn = normalize((a[:, None] * (np.cos(ph) / thick)[:, None] + b[:, None] * (np.sin(ph) / high)[:, None]).reshape(-1, 3))
    i = np.arange(steps if closed else steps - 1)[:, None] * sides; j = (np.arange(steps if closed else steps - 1)[:, None] + 1) % steps * sides; k = np.arange(sides)[None]; l = (k + 1) % sides
    f = np.concatenate([np.stack([i + k, i + l, j + l], -1).reshape(-1, 3), np.stack([i + k, j + l, j + k], -1).reshape(-1, 3)])
    if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * nn[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    if not closed:                                                       # flat ends
        for r_, sg in ((0, -1), ((steps - 1) * sides, 1)): m_ = len(v); v = np.vstack([v, v[r_:r_ + sides], c[0 if sg < 0 else -1]]); nn = np.vstack([nn, np.repeat([t[0 if sg < 0 else -1] * sg], sides + 1, 0)]); tri_ = np.stack([m_ + np.arange(sides), m_ + (np.arange(sides) + 1) % sides, np.full(sides, m_ + sides)], 1); f = np.vstack([f, tri_ if (np.cross(v[tri_[0, 1]] - v[tri_[0, 0]], v[tri_[0, 2]] - v[tri_[0, 0]]) @ nn[m_]) > 0 else tri_[:, ::-1]])
    return v, nn, f


if "wire" in opt:
    fr = np.load(f"{WORK}/{name}_frame.npz"); r_ = opt.get("wire_mm", 1.15)
    for k in fr.files:
        if k == "radius": continue
        c = fr[k]; v, nn, f = tube(c, 48, 6, r_, r_, True) if k.startswith("rim") else tube(c, 10, 6, r_ * 1.05, r_ * 1.05) if k == "bridge" else tube(c, 14, 6, r_ * 0.8, r_ * 1.45)
        j, w = single("head", len(v)); piece(met(O + v * mm @ R.T), nn @ R.T, np.zeros((len(v), 2)), f, j, w, mesh="glasses")


class Glb:
    def __init__(s): s.bin = bytearray(); s.views = []; s.acc = []

    def view(s, a, target=None, stride=None):
        while len(s.bin) % 4: s.bin.append(0)
        v = {"buffer": 0, "byteOffset": len(s.bin), "byteLength": a.nbytes}
        if target: v["target"] = target
        if stride: v["byteStride"] = stride
        s.bin += a.tobytes(); s.views.append(v); return len(s.views) - 1

    def add(s, a, typ, comp, norm=False, target=None, mm=False, stride=None):
        d = {"bufferView": s.view(a, target, stride), "componentType": comp, "count": len(a), "type": typ}
        if norm: d["normalized"] = True
        if mm: d["min"], d["max"] = a.min(0).tolist(), a.max(0).tolist()
        s.acc.append(d); return len(s.acc) - 1

    def few(s, a):
        nz = np.nonzero(a[:, 0])[0]; d = {"componentType": 5121, "normalized": True, "count": len(a), "type": "SCALAR"}
        if len(nz): d["sparse"] = {"count": len(nz), "indices": {"bufferView": s.view(nz.astype("<u2")), "componentType": 5123}, "values": {"bufferView": s.view(a[nz])}}
        s.acc.append(d); return len(s.acc) - 1

    def sparse(s, a):
        a = a.astype("<f4"); nz = np.nonzero(np.abs(a).max(1) > 2e-5)[0]
        d = {"componentType": 5126, "count": len(a), "type": "VEC3", "min": np.minimum(a.min(0), 0).tolist(), "max": np.maximum(a.max(0), 0).tolist()}
        if len(nz): d["sparse"] = {"count": len(nz), "indices": {"bufferView": s.view(nz.astype("<u2")), "componentType": 5123}, "values": {"bufferView": s.view(a[nz])}}
        s.acc.append(d); return len(s.acc) - 1


g = Glb(); meshes, stats = [], []
for label in ("body", "face", "hair", "glasses"):
    ps = [x for x in pieces if x["mesh"] == label]
    if not ps: continue
    off = np.cumsum([0] + [len(x["p"]) for x in ps]); cat = lambda k: np.concatenate([x[k] for x in ps])
    p, nr, uv, j, w = cat("p"), normalize(cat("n")), cat("u"), cat("j"), cat("w"); f = np.concatenate([x["f"] + o for x, o in zip(ps, off)])
    w8 = np.round(w / w.sum(1, keepdims=True) * 255).astype(int); w8[np.arange(len(w8)), w8.argmax(1)] += 255 - w8.sum(1); j = np.where(w8 > 0, j, 0)
    # vertices in order of first use help the vertex cache a little and compress better
    flat = f.ravel(); _, first = np.unique(flat, return_index=True); order = flat[np.sort(first)]; inv = np.full(len(p), -1); inv[order] = np.arange(len(order)); f = inv[f]
    at_ = {"POSITION": g.add(p[order].astype("<f4"), "VEC3", 5126, target=34962, mm=True),
           "NORMAL": g.add(np.pad(np.round(nr[order] * 127).astype("i1"), ((0, 0), (0, 1))), "VEC3", 5120, True, 34962, stride=4),
           "TEXCOORD_0": g.add(np.round(np.clip(uv[order], 0, 1) * 65535).astype("<u2"), "VEC2", 5123, True, 34962),
           "JOINTS_0": g.add(j[order].astype("u1"), "VEC4", 5121, target=34962), "WEIGHTS_0": g.add(w8[order].astype("u1"), "VEC4", 5121, True, 34962)}
    if label == "glasses": del at_["TEXCOORD_0"]
    if label in ("body", "hair"):
        sway8 = np.round(np.clip(cat("s")[order], 0, 1) * 255).astype("u1")[:, None]
        # nearly every point stands still: only the few that swing are written down
        at_["_SWAY"] = g.few(sway8) if opt.get("cuffs") else g.add(np.pad(sway8, ((0, 0), (0, 3))), "SCALAR", 5121, True, 34962, stride=4)
    pr = {"attributes": at_, "indices": g.add(f.astype("<u2").ravel(), "SCALAR", 5123, target=34963), "material": len(meshes)}
    me = {"name": label, "primitives": [pr]}
    if label == "face":
        m = np.concatenate([x["m"] for x in ps], 1)[:, order]; pr["targets"] = [{"POSITION": g.sparse(x)} for x in m]; me["extras"] = {"targetNames": MORPHS}
    meshes.append(me); stats.append((len(order), len(f)))

nodes = [{"name": k, "translation": (rest[k] - (rest[parent[k]] if parent[k] else 0)).tolist()} for k in names]
for k in names:
    if parent[k]: nodes[index[parent[k]]].setdefault("children", []).append(index[k])
ibm = np.stack([np.linalg.inv(bind[k]).T for k in names])
skin = {"joints": list(range(len(names))), "skeleton": 0, "inverseBindMatrices": g.add(ibm.reshape(-1, 16).astype("<f4"), "MAT4", 5126)}

# ---------------------------------------------------------------- textures
C = clean["color"].astype(np.float32); Ro = clean["rough"][..., 0].astype(np.float32); cloth = np.load(f"{WORK}/{name}_clean.npz"); ao = cloth["ao"].astype(np.float32) / 255
idx, bc = raster(low["body_U"], low["body_F"], SIZE, SIZE); have = idx >= 0; tri = low["body_F"][idx[have].astype(np.int64)]; b2 = bc[have].astype(np.float64); b2 = np.concatenate([1 - b2.sum(1, keepdims=True), b2], 1)
def paint(x):
    """Per-vertex value of the welded mesh as a picture; the space between islands takes the nearest value."""
    im = np.zeros((SIZE, SIZE), np.float32); im[have] = (x[src][tri] * b2).sum(1); return im
if opt.get("glasses"):
    k = np.clip((paint(mo["rigid"].astype(float)) - 0.35) / 0.3, 0, 1)[..., None]; C = C * (1 - k) + np.array(opt["glasses"], np.float32) * k; Ro = Ro * (1 - k[..., 0]) + 70 * k[..., 0]
lab = rgb2lab(np.clip(C, 0, 255).astype(np.uint8)).astype(np.float32)
def like(ref, a, b, l=0.35): return 1 - np.clip((np.sqrt((l * (lab[..., 0] - ref[0])) ** 2 + (lab[..., 1] - ref[1]) ** 2 + (lab[..., 2] - ref[2]) ** 2) - a) / (b - a), 0, 1)
coat, legs = paint(parts["coat"].astype(float)), paint(parts["trousers"].astype(float))
def garment(area): k = area > 0.98; return like(np.median(lab[k], 0), 13, 24) * np.clip(area * 1.6 - 0.3, 0, 1)
tie = opt.get("tie")
if tie:
    main = garment(np.clip(coat + legs, 0, 1))
    chest = np.abs(((V - ground) * unit - at["spine_02"]) @ bind["spine_02"][:3, 0]) < 0.13
    if opt.get("cuffs"): chest &= (sk["W"] * np.isin(sk["J"], [i for i, b in enumerate(sb) if b.split("_")[0] in ("lowerarm", "elbow", "hand", "upperarm")])).sum(1) < 0.3      # sleeve buttons in front of the chest are no tie
    tl = rgb2lab(np.array([[tie]], np.uint8))[0, 0]; cl = np.median(lab[coat > 0.98], 0); dist = lambda c: np.sqrt((0.3 * (lab[..., 0] - c[0])) ** 2 + (lab[..., 1] - c[1]) ** 2 + (lab[..., 2] - c[2]) ** 2)
    front = paint((parts["coat"] & chest).astype(float)); nearer = np.clip((dist(cl) - dist(tl)) / 6 + 0.5, 0, 1) * front
    if "strip" in opt:                                                     # a grey tie on a white shirt: only their lightness differs, and it only counts along its own line (front view, mm)
        x0, y0, x1, y1, w_ = opt["strip"]; e_ = np.array([x1 - x0, y1 - y0], float); r_ = ((bake["pos"] - O) @ R / mm)[..., :2] - [x0, y0]; t_ = np.clip(r_ @ e_ / (e_ @ e_), 0, 1)
        nearer = nearer * np.clip((tl[0] + 32 - lab[..., 0]) / 10, 0, 1) * np.clip((w_ + 1 - np.linalg.norm(r_ - t_[..., None] * e_, axis=-1)) / 2, 0, 1)
    second = like(tl, 20, 34, 0.3) * nearer; main = main * (1 - nearer)
else: main, second = garment(coat), garment(legs)
# the bands of cuffs.py are dyed with the jacket where they are made of it
for s in "lr":
    if f"cuff_{s}_rect" not in low.files: continue
    o, a, c = low[f"cuff_{s}_rect"]; gq = (np.stack(np.meshgrid(np.arange(SIZE) + 0.5, np.arange(SIZE) + 0.5), -1) / SIZE - o) @ np.linalg.inv(np.stack([a - o, c - o], 1)).T; k = (np.abs(gq - 0.5) < 0.5 + 3 / SIZE / np.array([np.linalg.norm(a - o), np.linalg.norm(c - o)])).all(-1)
    off = (np.median(lab[k & (gq[..., 1] < 0.5)], 0) - np.median(lab[coat > 0.98], 0)) * [0.35, 1, 1]
    if np.linalg.norm(off) < 14: main[k] = 1
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
shaded = np.clip(C * (0.45 + 0.55 * ao)[..., None], 0, 255)
def ref(m): k = m > 0.6; return float(np.median(lin(shaded[k] / 255) @ [0.2126, 0.7152, 0.0722])) if k.sum() > 500 else 0.2
tint = [ref(main), ref(second)]
if opt.get("cuffs"):                                                       # seen from afar the picture is averaged: between the islands the mask goes on like at their rims, or every seam shows in the other outfits
    used = np.any([raster(x["u"], x["f"], SIZE, SIZE)[0] >= 0 for x in pieces if x["mesh"] != "glasses"], 0); near = tuple(ndimage.distance_transform_edt(~used, return_distances=False, return_indices=True)); main, second = main[near], second[near]
def grow(x): return cv2.dilate(x.astype(np.float32), np.ones((5, 5)))
mask = np.stack([grow(main) * 255, Ro, grow(second) * 255], -1)
os.makedirs(OUT_C, exist_ok=True); os.makedirs(OUT_T, exist_ok=True)
def save(im, key, size, q): Image.fromarray(np.clip(im + 0.5, 0, 255).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(f"{OUT_T}/sculpt_{name}_{key}.webp", quality=q, method=6); return os.path.getsize(f"{OUT_T}/sculpt_{name}_{key}.webp") // 1024

# ---------------------------------------------------------------- face frame for the drawn eyes: millimetres = M * (bind position in metres)
M3 = R.T / (mm * unit); t3 = R.T @ (ground - O) / mm
face_extra = {"frame": [round(float(x), 6) for x in np.concatenate([M3, t3[:, None]], 1).ravel()], "eyes": {}}
for s, x in eyes.items():
    face_extra["eyes"][s] = {"center": [round(v, 3) for v in x["center"]], "half": round(x["half"], 3), "tilt": round(x["tilt"], 4), "upper": [round(v, 4) for v in x["upper"]], "lower": [round(v, 4) for v in x["lower"]], "iris": [round(v, 3) for v in x["iris"][:2]], "radius": round(x["radius"], 3)}
kids = [0]
for i, me in enumerate(meshes): nodes.append({"name": "m_" + me["name"], "mesh": i, "skin": 0}); kids.append(len(nodes) - 1)
nodes.append({"name": name, "children": kids, "extras": {"height": round(rig["height"], 4), "face": face_extra, "tint": tint}})
js = {"asset": {"version": "2.0", "generator": "political-kombat sculpt/export.py"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": [len(nodes) - 1]}], "nodes": nodes, "meshes": meshes, "skins": [skin],
      "materials": [{"name": x["name"], "doubleSided": x["name"] != "glasses", "pbrMetallicRoughness": {"metallicFactor": 0.8, "roughnessFactor": 0.35, "baseColorFactor": [*lin(np.array(opt["wire"]) / 255).round(4).tolist(), 1]} if x["name"] == "glasses" else {"metallicFactor": 0, "roughnessFactor": 0.7}} for x in meshes], "accessors": g.acc, "bufferViews": g.views, "buffers": [{"byteLength": (len(g.bin) + 3) // 4 * 4}]}
jb = json.dumps(js, separators=(",", ":")).encode(); jb += b" " * (-len(jb) % 4); bb = bytes(g.bin) + b"\0" * (-len(g.bin) % 4)
with open(f"{OUT_C}/{name}.glb", "wb") as fh: fh.write(struct.pack("<III", 0x46546C67, 2, 28 + len(jb) + len(bb)) + struct.pack("<II", len(jb), 0x4E4F534A) + jb + struct.pack("<II", len(bb), 0x004E4942) + bb)
pack = (82, 62, 70) if opt.get("cuffs") else (86, 78, 82)                  # all fifteen together have to fit into the 32 MB of tests/unit/content.test.ts; at 1280x720 the tighter packing cannot be told apart
for less in (0, 4, 8, 12, 16):                                             # a figure with its three pictures stays below 2.1 MB: the larger ones are packed a little tighter still
    sizes = [save(shaded, "c", 2048, pack[0] - less), save(cloth["normal"].astype(np.float32), "n", 2048, pack[1] - less), save(mask, "m", 1024, pack[2] - less)]
    if os.path.getsize(f"{OUT_C}/{name}.glb") + sum(sizes) * 1024 < 2.06e6: break
np.savez(f"{WORK}/{name}_mask.npz", mask=np.clip(mask, 0, 255).astype(np.uint8))
print(f"{name:9s} " + ", ".join(f"{m_['name']} {a} v {b} t" for m_, (a, b) in zip(meshes, stats)) + f", glb {os.path.getsize(f'{OUT_C}/{name}.glb') // 1024} KB, textures {sizes} KB{f" (quality -{less})" if less else ""}, tint {[round(x, 4) for x in tint]}, sway {int((sway > 0.05).sum())}")
