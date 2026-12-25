"""Helper of mesh.py: a sheet of its own for one hand, back and palm with the seam along the sides of the fingers, nails beside them."""
import bpy
import numpy as np
import xatlas
from cage import J, smooth
from rig import DIGITS, SEG, seg_dist

# how far the middle of a finger lies below the line of its joints
RADOFF = {('index', 0): 2, ('middle', 0): 3, ('ring', 0): 2, ('pinky', 0): 1, ('index', 1): 4.5, ('index', 2): 3,
          ('middle', 1): 4.5, ('middle', 2): 2.5, ('ring', 1): 4, ('ring', 2): 2, ('pinky', 1): 3, ('pinky', 2): 2,
          ('thumb', 0): 1.5, ('thumb', 1): -1, ('thumb', 2): 0}


def halves(V, F, part):
    """1 = back, 0 = palm, 2.. = nails"""
    k = F[:, 3] >= 0; c = np.where(k[:, None], V[F].mean(1), V[F[:, :3]].mean(1)); a = V[F[:, 1]] - V[F[:, 0]]; b = np.where(k[:, None], V[F[:, 3]], V[F[:, 2]]) - V[F[:, 0]]
    n = np.cross(a, b); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    segs = [(f, i) for f in DIGITS for i in range(3)]; D_ = []
    for f, i in segs: A, B = J[f'{f}_0{i+1}'], J[f'{f}_{("02","03","tip")[i]}']; D_.append(seg_dist(c, A, B))
    D_ = np.stack(D_, 1); own = D_.argmin(1); half_ = np.zeros(len(F), int)
    for j, (f, i) in enumerate(segs):
        m = own == j; G = SEG[f][i]; A, B = J[f'{f}_0{i+1}'], J[f'{f}_{("02","03","tip")[i]}']; r = RADOFF.get((f, i), 4); q = (c - A) @ G; off = q[:, 1] + r
        side = off + n @ G[:, 1] * 4
        if i == 0 and f != 'thumb': w = smooth((q[:, 0] - 14) / 10); side = side * w + (n[:, 1] * 12) * (1 - w)
        if f == 'thumb' and i == 0: w = smooth((q[:, 0] - 22) / 16); side = side * w + (n[:, 1] * 12) * (1 - w)
        half_[m] = (side[m] > 0)
    body = c[:, 0] < J['pinky_01'][0] - 12; half_[body & (own < 12)] = (n[body & (own < 12)][:, 1] > 0)
    # smooth borders: a face follows most of its neighbours
    E = {}
    for i, f in enumerate(F):
        p = [x for x in f if x >= 0]
        for x, y in zip(p, p[1:] + p[:1]): E.setdefault((min(x, y), max(x, y)), []).append(i)
    nb = [[] for _ in F]
    for v in E.values():
        if len(v) == 2: nb[v[0]].append(v[1]); nb[v[1]].append(v[0])
    for _ in range(12):
        h2 = half_.copy()
        for i in range(len(F)):
            if part[i] != 2 and nb[i]:
                s = sum(half_[x] for x in nb[i])
                if s >= 3 or (len(nb[i]) == 3 and s >= 2): h2[i] = 1
                elif s <= len(nb[i]) - 3 or (len(nb[i]) == 3 and s <= 1): h2[i] = 0
        if (h2 == half_).all(): break
        half_ = h2
    nail = np.nonzero(part == 2)[0]
    for i in nail: half_[i] = 2 + int(np.argmin([np.linalg.norm(c[i] - J[f'{f}_tip']) for f in DIGITS]))
    return half_


def unwrap(V, F, h):
    """lays every piece flat, stretched as little as possible"""
    bpy.ops.wm.read_factory_settings(use_empty=True); polys = [[int(x) for x in f if x >= 0] for f in F]; me = bpy.data.meshes.new('u'); me.from_pydata([tuple(p) for p in V], [], polys)
    me.update(); me.uv_layers.new(name='uv')
    E = {}
    for i, p in enumerate(polys):
        for x, y in zip(p, p[1:] + p[:1]): E.setdefault((min(x, y), max(x, y)), set()).add(h[i])
    for e in me.edges: e.use_seam = len(E[tuple(sorted(e.vertices))]) > 1
    o = bpy.data.objects.new('u', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', fill_holes=True, no_flip=True, iterations=30, margin=0.002); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); C = np.zeros((len(F), 4, 2))
    for i, p in enumerate(me.polygons):
        for k, l in enumerate(p.loop_indices): C[i, k] = uv[l]
    return C


def pack(V, F, C, h, size=1024, pad=7):
    """puts back, palm and nails on one square sheet; nails get half as many points again"""
    q = F[:, 3] >= 0; meshes = []
    for g in range(h.max() + 1):
        m = np.nonzero(h == g)[0]; key = {}; U = []; T_ = []; co = []
        for i in m:
            k = 4 if q[i] else 3; ids = []
            for a in range(k):
                kk = (int(F[i, a]), *np.round(C[i, a] * 1e6).astype(int).tolist())
                if kk not in key: key[kk] = len(U); U.append(C[i, a])
                ids.append(key[kk])
            co.append(ids); T_.append(ids[:3])
            if k == 4: T_.append([ids[0], ids[2], ids[3]])
        U = np.array(U); T_ = np.array(T_); P3 = np.zeros((len(U), 3))
        for kk, j in key.items(): P3[j] = V[kk[0]]
        a3 = np.linalg.norm(np.cross(P3[T_[:, 1]] - P3[T_[:, 0]], P3[T_[:, 2]] - P3[T_[:, 0]]), axis=1).sum(); d1, d2 = U[T_[:, 1]] - U[T_[:, 0]], U[T_[:, 2]] - U[T_[:, 0]]
        a2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum(); U = U * np.sqrt(a3 / a2) * (1.35 if g > 1 else 1); meshes.append((U, T_, m, co))
    lo, hi = 1.0, 6.0; best = None
    for _ in range(14):
        po = xatlas.PackOptions(); po.resolution = size; po.padding = pad; po.bilinear = True; po.blockAlign = False; po.bruteForce = True; po.texels_per_unit = (lo + hi) / 2
        pk = xatlas.Atlas()
        for U, T_, _, _ in meshes: pk.add_uv_mesh(U.astype(np.float32), T_.astype(np.uint32))
        pk.generate(xatlas.ChartOptions(), po)
        if pk.atlas_count == 1 and max(pk.width, pk.height) <= size: best = [pk.get_mesh(i) for i in range(len(meshes))]; wh = np.array([pk.width, pk.height], float); lo = (lo + hi) / 2
        else: hi = (lo + hi) / 2
    print('sheet: %.2f points per millimetre' % lo, wh); out = np.zeros((len(F), 4, 2))
    for (U, T_, m, co), (vm, _, uv) in zip(meshes, best):
        new = np.zeros((len(U), 2)); new[vm.astype(int)] = uv * wh / size
        for i, ids in zip(m, co): out[i, :len(ids)] = new[ids]
    return out
