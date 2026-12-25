"""Step 1 for a figure that was delivered as a low-poly model with a normal map only (instead of prep.py).

The mesh is divided until its edges are a few millimetres long. The points then move along the surface normal until the
slopes of the mesh agree with the normal map (least squares, the delivered corners stay where they are). That gives round
outlines and real folds. The normal map is rewritten for the new surface, so that the bake still finds every detail.
Colours do not exist at this point: paint.py makes them.
Usage: SCULPT_WORK=<dir> python3 -I refine.py <low.glb> <id> <height in metres>
"""
import io, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg
from lib import WORK, bilinear, cover, interp, normalize, raster, read_glb, vertex_normals

src, name, height = sys.argv[1], sys.argv[2], float(sys.argv[3])
os.makedirs(WORK, exist_ok=True)
j, acc, img = read_glb(src); p = j["meshes"][0]["primitives"][0]; at = p["attributes"]
P, N, T, U = (acc(at[k]).astype(np.float64) for k in ("POSITION", "NORMAL", "TANGENT", "TEXCOORD_0")); I = acc(p["indices"]).reshape(-1, 3).astype(np.int64)
mm = (P[:, 1].max() - P[:, 1].min()) / (height * 1000)
relief = np.asarray(Image.open(io.BytesIO(img(j["textures"][j["materials"][0]["normalTexture"]["index"]]["source"]))).convert("RGB"))
SIZE = relief.shape[0]
print(f"{name}: {len(P)} points, {len(I)} triangles, normal map {relief.shape[:2]}, {1 / mm:.0f} mm per unit")

# ---------------------------------------------------------------- divide long edges, both sides of a texture border alike
top = P[:, 1].max(); D = np.concatenate([P, N, T, U, np.ones((len(P), 1))], 1)          # last column: 1 = delivered corner


def limit(q):
    """Edge length in millimetres: fine on the head, coarser on the clothes."""
    k = np.clip((top - q[:, 1]) / mm, 0, 1e4); return np.where(k < 270, 2.1, np.where(k < 330, 2.1 + (k - 270) / 60 * 2.3, 4.4)) * mm


for turn in range(12):
    e = np.sort(np.stack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]], 1).reshape(-1, 2), 1); key, inv = np.unique(e[:, 0] * len(D) + e[:, 1], return_inverse=True); a, b = key // len(D), key % len(D)
    long_ = np.linalg.norm(D[a, :3] - D[b, :3], axis=1) > limit((D[a, :3] + D[b, :3]) / 2)
    if not long_.any(): break
    num = np.full(len(key), -1); num[long_] = len(D) + np.arange(long_.sum()); new = (D[a[long_]] + D[b[long_]]) / 2; new[:, -1] = 0; new[:, 9] = np.sign(new[:, 9]); D = np.vstack([D, new]); h = num[inv.ravel()].reshape(-1, 3); c = (h >= 0).sum(1); out = [I[c == 0]]
    t, q = I[c == 3], h[c == 3]; out += [np.stack(x, 1) for x in ((t[:, 0], q[:, 0], q[:, 2]), (q[:, 0], t[:, 1], q[:, 1]), (q[:, 2], q[:, 1], t[:, 2]), (q[:, 0], q[:, 1], q[:, 2]))]
    for n_ in (1, 2):
        for r in range(3):
            o = [(r + i) % 3 for i in range(3)]; k = c == n_; k = k & (h[:, o[0]] >= 0) & ((h[:, o[1]] >= 0) if n_ == 2 else True); A, B, C, x, y = I[k][:, o[0]], I[k][:, o[1]], I[k][:, o[2]], h[k][:, o[0]], h[k][:, o[1]]
            if n_ == 1: out += [np.stack(z, 1) for z in ((A, x, C), (x, B, C))]
            else:
                # the shorter of the two possible diagonals keeps the triangles round
                s = np.linalg.norm(D[A, :3] - D[y, :3], axis=1) <= np.linalg.norm(D[x, :3] - D[C, :3], axis=1); out.append(np.stack([x, B, y], 1))
                out += [np.stack([A, x, np.where(s, y, C)], 1), np.stack([np.where(s, A, x), y, C], 1)]
    I = np.concatenate(out)
P, N, T, U, corner = D[:, :3], normalize(D[:, 3:6]), D[:, 6:10], D[:, 10:12], D[:, 12] > 0.5
_, first, W = np.unique(np.round(P * 1e6).astype(np.int64), axis=0, return_index=True, return_inverse=True); W = W.ravel(); F = W[I]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0]); I, F = I[ok], F[ok]; X = P[first]
fixed = np.zeros(len(X)); np.maximum.at(fixed, W, corner.astype(float))
print(f"{name}: divided to {len(X)} points, {len(I)} triangles in {turn} rounds")

# ---------------------------------------------------------------- the direction the normal map asks for
ok = cover(U, I, SIZE, SIZE) > 0; idx = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True); clean = relief[idx[0], idx[1]].astype(np.float32) / 127.5 - 1


def asked(tri, u, v, tex):
    """World normal of the delivered model: its own normals and tangents, green points up."""
    n = normalize(interp(N, I, tri, u, v)); t = interp(T, I, tri, u, v); s = np.where(t[:, 3:] < 0, -1.0, 1.0); t = t[:, :3]; b_ = np.cross(n, t) * s; m = bilinear(tex, interp(U, I, tri, u, v)); return normalize(t * m[:, :1] + b_ * m[:, 1:2] + n * m[:, 2:])


tri = np.arange(len(I)); goal = sum(asked(tri, np.full(len(I), a), np.full(len(I), b), clean) for a, b in ((1 / 3, 1 / 3), (0.17, 0.17), (0.66, 0.17), (0.17, 0.66))); goal = normalize(goal)

# ---------------------------------------------------------------- least squares for the way along the normal
base = np.zeros_like(X); area = np.linalg.norm(np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]), axis=1) / 2
for k in range(3): np.add.at(base, F[:, k], area[:, None] * normalize(interp(N, I, tri, *(np.full(len(I), x) for x in (1 / 3, 1 / 3)))))
base = normalize(base); H = np.zeros(len(X)); rows, cols, vals, rhs = [], [], [], []; m = 0
for x, y in ((0, 1), (1, 2), (2, 0)):
    i, k = F[:, x], F[:, y]; w = 1 / np.maximum(np.linalg.norm(X[k] - X[i], axis=1), 0.3 * mm); w *= np.sqrt(np.minimum(area, 12 * mm * mm)) / mm
    # where a normal looks away from the mesh (folded cloth, eyelids) the slope says nothing
    w *= np.clip(((np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]) / np.maximum(2 * area, 1e-12)[:, None]) * goal).sum(1) * 2.5 - 0.6, 0, 1); r = m + np.arange(len(F)); m += len(F)
    rows += [r, r]; cols += [k, i]; vals += [w * (base[k] * goal).sum(1), -w * (base[i] * goal).sum(1)]; rhs.append(-w * ((X[k] - X[i]) * goal).sum(1))
A = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(m, len(X))).tocsr(); hold = np.where(fixed > 0, 0.30, 0.012)
M = (A.T @ A) + diags(hold ** 2); rhs = A.T @ np.concatenate(rhs); D_ = diags(1 / M.diagonal()); H, info = cg(M, rhs, rtol=1e-4, maxiter=900, M=D_); H = np.clip(H, -9 * mm, 9 * mm)
before = np.degrees(np.arccos(np.clip((vertex_normals(X, F)[F].mean(1) * goal).sum(1), -1, 1))); X2 = X + base * H[:, None]; after = np.degrees(np.arccos(np.clip((normalize(vertex_normals(X2, F)[F].mean(1)) * goal).sum(1), -1, 1)))
print(f"{name}: moved by {np.abs(H).mean() / mm:.2f} mm on average, {np.percentile(np.abs(H), 99) / mm:.1f} mm at most (99 %), slope against the normal map {np.average(before, weights=area):.1f} -> {np.average(after, weights=area):.1f} degrees, solver {info}")

# ---------------------------------------------------------------- the normal map for the new surface
Pn = X2[W]; S2 = SIZE; ti, bc = raster(U, I, S2, S2); ys, xs = np.nonzero(ti >= 0); t = ti[ys, xs].astype(np.int64); u, v = bc[ys, xs].astype(np.float64).T
Nn = vertex_normals(X2, F)[W]; soft = normalize(0.35 * Nn + 0.65 * N); n = normalize(interp(soft, I, t, u, v)); want = asked(t, u, v, clean)
e1, e2 = Pn[I[t, 1]] - Pn[I[t, 0]], Pn[I[t, 2]] - Pn[I[t, 0]]; d1, d2 = U[I[t, 1]] - U[I[t, 0]], U[I[t, 2]] - U[I[t, 0]]; a, b = np.cross(e2, n), np.cross(n, e1)
Tn, Bn = a * d1[:, :1] + b * d2[:, :1], a * d1[:, 1:] + b * d2[:, 1:]; s = 1 / np.sqrt(np.maximum(np.maximum((Tn * Tn).sum(1), (Bn * Bn).sum(1)), 1e-30))[:, None]; Tn, Bn = Tn * s, Bn * s
z = np.maximum((want * n).sum(1), 0.05); pp = want - (want * n).sum(1)[:, None] * n; tt, tb, bb = (Tn * Tn).sum(1), (Tn * Bn).sum(1), (Bn * Bn).sum(1); a1, a2 = (pp * Tn).sum(1), (pp * Bn).sum(1); det = np.maximum(tt * bb - tb * tb, 1e-9)
out = np.zeros((S2, S2, 3), np.float32); out[..., 2] = 1; out[ys, xs] = normalize(np.stack([(a1 * bb - a2 * tb) / det, -(a2 * tt - a1 * tb) / det, z], 1)); idx = ndimage.distance_transform_edt(ti < 0, return_distances=False, return_indices=True); out = out[idx[0], idx[1]]
np.save(f"{WORK}/{name}_normal.npy", np.clip(out * 127.5 + 128, 0, 255).astype(np.uint8))
np.savez(f"{WORK}/{name}_mesh.npz", P=Pn.astype(np.float32), N=soft.astype(np.float32), U=U.astype(np.float32), I=I, V=X2.astype(np.float32), W=W, F=F)
