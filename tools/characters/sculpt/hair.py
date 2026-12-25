"""Step 3d: cuts long hair off the shoulders and the neck.

The sculpt is one closed skin: hair that lies on the jacket has grown into it and would stretch whenever the head turns. A graph cut
finds the hair, everything below the ear lobes is taken apart along its border, and both sides are closed again.
Only for figures with "loose" in figures.json (height of the ear lobes in millimetres of the face frame).
Usage: hair.py <id>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import maxflow
import numpy as np
from scipy.cluster.vq import kmeans2
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
from skimage.color import rgb2lab
from holes import close, loops
from lib import WORK, bilinear, normalize, vertex_normals

name = sys.argv[1]
lobe = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figures.json")))[name]["loose"]
d = np.load(f"{WORK}/{name}_mesh.npz"); V, F, W = d["V"].astype(np.float64), d["F"], d["W"]
m = json.load(open(f"{WORK}/{name}_measure.json")); R, O, mm = np.array(m["head"]["R"]), np.array(m["head"]["eye"]), m["head"]["scale"] / 10
q = (V - O) @ R / mm
ids = np.nonzero(np.linalg.norm(q - [0, -60, -60], axis=1) < 240)[0]; at = np.full(len(V), -1); at[ids] = np.arange(len(ids)); g = at[F[(at[F] >= 0).all(1)]]; n = len(ids); p = q[ids]
first = np.full(len(V), -1); first[W[::-1]] = np.arange(len(W))[::-1]
lab = rgb2lab(bilinear(np.load(f"{WORK}/{name}_color.npy"), d["U"][first[ids]].astype(np.float64))[None] / 255)[0]
e = np.unique(np.sort(np.concatenate([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); S = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
for _ in range(3): lab = 0.5 * lab + 0.5 * (S @ lab)

# ---------------------------------------------------------------- what is hair: colour decides, the border prefers grooves
cheek = (np.abs(np.abs(p[:, 0]) - 32) < 14) & (np.abs(p[:, 1] + 40) < 14) & (p[:, 2] > -45); skin = np.median(lab[cheek], 0)
eye = (np.abs(np.abs(p[:, 0]) - 32) < 17) & (np.abs(p[:, 1]) < 11) & (p[:, 2] > -32)                 # lashes are as dark as hair
like = lambda sel: kmeans2(lab[sel], 4, seed=1, minit="++")[0]
off = lambda pal: np.linalg.norm(lab[:, None] - pal[None], axis=2).min(1)
to_hair = off(like(p[:, 1] > 70)); chest = (p[:, 1] < -170) & (np.abs(p[:, 0]) < 150); to_cloth = off(like(chest & (np.hypot(lab[:, 1] - skin[1], lab[:, 2] - skin[2]) > 18))); to_skin = np.linalg.norm((lab - skin) * [0.45, 1, 1], axis=1)
cost = np.clip(np.minimum(to_cloth, to_skin) - to_hair, -12, 12); cost[p[:, 1] > 60] = 12; cost[(p[:, 1] < -190) | cheek | eye] = -60
nr = normalize(vertex_normals(V, F)[ids] @ R); u = p[e[:, 1]] - p[e[:, 0]]; ln = np.linalg.norm(u, axis=1); groove = np.clip(((nr[e[:, 0]] - nr[e[:, 1]]) * u).sum(1) / np.maximum(ln, 1e-6), -1, 1)
cut_ = 6.0 / (1 + np.exp(9 * (groove - 0.25))) + 0.25
G = maxflow.Graph[float](n, len(e)); G.add_nodes(n)
G.add_edges(e[:, 0].astype(np.int64), e[:, 1].astype(np.int64), cut_, cut_); G.add_grid_tedges(np.arange(n), np.maximum(cost, 0), np.maximum(-cost, 0)); G.maxflow()
hair = ~G.get_grid_segments(np.arange(n))
# threads of shadow between neck and collar are thinner than any strand: they vanish when the border moves in and out again
low = p[:, 1] < lobe; core = hair.copy()
for _ in range(4): core &= ~(low & (A @ (~core).astype(float) > 0))
grown = core.copy()
for _ in range(6): grown |= hair & (A @ grown.astype(float) > 0)
hair = np.where(low, grown, hair)
end = np.isin(ids, F[(at[F] >= 0).any(1) & (at[F] < 0).any(1)])                                     # end of the examined region
for want in (True, False):                                                                        # islands join what surrounds them
    k = np.nonzero(hair == want)[0]; _, l = connected_components(A[k][:, k], directed=False); free = np.bincount(l, end[k]) == 0
    hair[k[(np.bincount(l)[l] < 3000) & (free[l] | want)]] = not want
full = np.zeros(len(V), bool); full[ids] = hair
print(f"{name}: hair {hair.sum()} of {n} points")

# ---------------------------------------------------------------- cut below the ear lobes and close both sides
cloth = np.zeros(len(V), bool); cloth[ids] = to_cloth < to_skin
mixed = full[F].any(1) & ~full[F].all(1); below = q[F][:, :, 1].max(1) < lobe; drop = mixed & below
# where hair lay on it, the rim of the jacket is torn: a strip of 6 mm goes with it, and every shred that hangs on nothing
torn = np.zeros(n, bool); torn[at[np.unique(F[drop])]] = True; torn &= ~hair; side = ~hair & (to_skin > 14); e_ = e[side[e].all(1)]
way = dijkstra(coo_matrix((np.linalg.norm(p[e_[:, 0]] - p[e_[:, 1]], axis=1) + 1e-6, (e_[:, 0], e_[:, 1])), shape=(n, n)).tocsr(), directed=False, indices=np.nonzero(torn & side)[0], min_only=True, limit=9)
rim = np.zeros(len(V), bool); rim[ids] = way < 6; drop |= below & rim[F].any(1) & ~full[F].any(1)
f_ = F[below & ~drop & ~full[F].any(1)]; _, l = connected_components(coo_matrix((np.ones(2 * len(f_)), (np.r_[f_[:, 0], f_[:, 1]], np.r_[f_[:, 1], f_[:, 2]])), shape=(len(V),) * 2), directed=False); shred = np.bincount(l)[l] < 1500; drop |= below & ~full[F].any(1) & shred[F].any(1)
np.save(f"{WORK}/{name}_drop.npy", drop); np.save(f"{WORK}/{name}_hair.npy", full)
near = np.zeros(len(V), bool); near[ids] = True; f = F[~drop & near[F].all(1)]; f0 = len(f); v = V.copy(); kind = []
outer = set(np.unique(F[near[F].any(1) & ~near[F].all(1)]).tolist())                              # the end of the examined region is no hole
for ring in loops(f):
    if sum(x in outer for x in ring.tolist()) > 0.2 * len(ring): continue
    h = full[ring]; turn = np.nonzero(h != np.roll(h, 1))[0]
    if len(turn) == 0: parts = [ring]
    elif len(turn) == 2:
        # the cut runs from one ear lobe around the nape to the other: both sides are closed over the straight line between the lobes
        ring = np.roll(ring, -turn[0]); k = turn[1] - turn[0]; parts = []
        for r in (ring[:k], ring[k:]):
            a, b = v[r[-1]], v[r[0]]; steps = max(3, int(np.linalg.norm(b - a) / (4 * mm))); t = np.arange(1, steps)[:, None] / steps
            parts.append(np.r_[r, np.arange(len(v), len(v) + steps - 1)]); v = np.vstack([v, a + (b - a) * t])
    else: print("  ring with", len(turn), "changes left open"); continue
    for r in parts:
        if len(r) < 3: continue
        c = len(f); v, f, new = close(v, f, r, 3 * mm); t = f[c:]
        if full[r[0]]: kind += [2] * len(t)
        else:
            # what lies on the shoulder or right at the collar is jacket, the rest is the back of the neck
            seam = r[(r < len(V))]; seam = seam[cloth[seam]]; dist = cKDTree(v[seam]).query(v[t].mean(1))[0] / mm; up_ = normalize(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]))[:, 1]
            kind += np.where((dist < 7) | (up_ > 0.62) & (dist < 45), 3, 1).tolist()
        print(f"  {'hair' if full[r[0]] else 'neck'} closed with {len(r)} border points and {len(new)} inside")
# colour of the new surfaces: the average of what is around them, hair in the shade of the hair above it
rgb = bilinear(np.load(f"{WORK}/{name}_color.npy"), d["U"][first[ids]].astype(np.float64)); new = v[len(V):]; color = np.zeros((4, len(v) - len(V), 3))
at_skin = (to_skin < 9) & (p[:, 1] < lobe + 20) & (p[:, 1] > -170); sources = {1: at_skin, 2: hair & (p[:, 1] < lobe), 3: ~hair & (to_cloth < 6) & (p[:, 1] < lobe)}
for k, sel in sources.items():
    dist, j = cKDTree(V[ids[sel]]).query(new, 400); w = 1 / (dist / mm + 12) ** 2; color[k] = (rgb[sel][j] * w[..., None]).sum(1) / w.sum(1, keepdims=True) * (0.55 if k == 2 else 1)
np.savez(f"{WORK}/{name}_fill.npz", V=new, F=f[f0:], kind=np.array(kind, int), color=color)
print(f"{name}: {int(drop.sum())} triangles taken out, {len(f) - f0} put in")
