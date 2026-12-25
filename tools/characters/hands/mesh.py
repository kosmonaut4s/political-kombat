"""Step 3: a stub of a forearm goes on, the nails get corners of their own, and the whole is subdivided once for the game and twice for the pictures.

Usage: mesh.py   ->   shape0.npz, shape1.npz, shape2.npz (points, faces, texture coordinates of the kit and of the new sheet, 0 skin / 1 forearm / 2 nail)
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from cage import load
from paths import work

FOREARM = [(-9, 0.985), (-20, 0.97), (-34, 0.95), (-50, 0.93)]  # rows of the stub: x, size


def ring_of(faces, skin):
    """the open edge at the wrist as one row of points"""
    nxt = {}; e = {}
    for i in skin:
        p = faces[i]
        for a, b in zip(p, p[1:] + p[:1]): e[(a, b)] = 1
    for (a, b) in e:
        if (b, a) not in e: nxt[a] = b
    s = next(iter(nxt)); r = [s]
    while nxt[r[-1]] != s: r.append(nxt[r[-1]])
    return r


def build(level, sheet=None):
    """sheet: texture coordinates of the new sheet for the cage; they are subdivided as well"""
    L, faces, uvs, skin, plate = load(); r = ring_of(faces, skin); n = len(r); V = [tuple(x) for x in L]; c = L[r].mean(0); f = [faces[i] for i in skin]; u = [uvs[i] for i in skin]
    part = [0] * len(f); prev = r
    # the forearm runs a little downwards from the hand; its texture lies in a strip of its own (u from 0 to 1 around, v from 0 at the wrist)
    arm = np.array([-1.0, -0.10, 0.02]); arm /= np.linalg.norm(arm); lens = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L[r + [r[0]]], axis=0), axis=1))]; lens /= lens[-1]
    for k, (x, s) in enumerate(FOREARM):
        row = []
        for i in r:
            p = L[i] - c; p[0] *= max(0, 1 - (k + 1) / 3); q = c + arm * (-(x - 0)) + p * [1, s, s]; row.append(len(V)); V.append(tuple(q))
        x0 = 0 if k == 0 else -FOREARM[k - 1][0]
        for i in range(n):
            j = (i + 1) % n; f.append([prev[j], prev[i], row[i], row[j]]); part.append(1); a, b = lens[i], lens[i + 1]; v0, v1 = x0 / 50, -x / 50
            u.append([(b, v0), (a, v0), (a, v1), (b, v1)])
        prev = row
    # nail plates get corners of their own; their rim lies in the fold of the skin
    used = {}
    for i in plate:
        p = []
        for x in faces[i]:
            if x not in used: used[x] = len(V); V.append(tuple(L[x]))
            p.append(used[x])
        f.append(p); u.append(uvs[i]); part.append(2)
    V = np.array(V); keep = np.unique(np.concatenate(f)); m = np.full(len(V), -1); m[keep] = np.arange(len(keep)); V = V[keep]; f = [[int(m[x]) for x in p] for p in f]
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('h'); me.from_pydata([tuple(p) for p in V], [], f); me.update(); l = me.uv_layers.new(name='uv')
    l.data.foreach_set('uv', np.array([x for p in u for x in p]).ravel())
    if sheet is not None: l2 = me.uv_layers.new(name='sheet'); l2.data.foreach_set('uv', np.array([sheet[i, k] for i, p in enumerate(f) for k in range(len(p))]).ravel())
    a = me.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', part)
    # the fold around a nail stays crisp
    e = {}
    for i in skin:
        p = faces[i]
        for a_, b_ in zip(p, p[1:] + p[:1]): e[(min(a_, b_), max(a_, b_))] = 1
    rim = set()
    for i in plate:
        p = faces[i]
        for a_, b_ in zip(p, p[1:] + p[:1]):
            k = (min(a_, b_), max(a_, b_))
            if k in e: rim.add((int(m[k[0]]), int(m[k[1]])))
    cr = me.attributes.new('crease_edge', 'FLOAT', 'EDGE'); val = np.zeros(len(me.edges))
    for i, ed in enumerate(me.edges):
        a_, b_ = ed.vertices
        if (min(a_, b_), max(a_, b_)) in {(min(x), max(x)) for x in rim}: val[i] = 0.6
    cr.data.foreach_set('value', val)
    o = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(o)
    if level:
        md = o.modifiers.new('s', 'SUBSURF'); md.levels = level; md.render_levels = level; md.boundary_smooth = 'PRESERVE_CORNERS'; md.uv_smooth = 'PRESERVE_BOUNDARIES'
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    co = np.zeros(len(ev.vertices) * 3); ev.vertices.foreach_get('co', co); lv = np.zeros(len(ev.loops), int); ev.loops.foreach_get('vertex_index', lv)
    uv = np.zeros(len(ev.loops) * 2, np.float32); ev.uv_layers[0].data.foreach_get('uv', uv); u2 = np.zeros(len(ev.loops) * 2, np.float32)
    (ev.uv_layers[1].data.foreach_get('uv', u2) if sheet is not None else None); st = np.zeros(len(ev.polygons), int); ct = np.zeros(len(ev.polygons), int)
    ev.polygons.foreach_get('loop_start', st); ev.polygons.foreach_get('loop_total', ct); pa = np.zeros(len(ev.polygons), int); ev.attributes['part'].data.foreach_get('value', pa)
    F = np.full((len(st), 4), -1); C = np.zeros((len(st), 4, 2)); C2 = np.zeros((len(st), 4, 2))
    for k in range(4): ok = ct > k; F[ok, k] = lv[st[ok] + k]; C[ok, k] = uv.reshape(-1, 2)[st[ok] + k]; C2[ok, k] = u2.reshape(-1, 2)[st[ok] + k]
    return (co.reshape(-1, 3), F, C, pa) if sheet is None else (co.reshape(-1, 3), F, C, pa, C2)


if __name__ == '__main__':
    from uv import halves, unwrap, pack
    V, F, C, pa = build(0); h = halves(V, F, pa); C2 = pack(V, F, unwrap(V, F, h), h); np.savez(work('shape0.npz'), V=V, F=F, C=C, part=pa, C2=C2)
    for lv in (1, 2):
        V, F, C, pa, D2 = build(lv, C2); print(lv, len(V), 'points', (F[:, 3] >= 0).sum() * 2 + (F[:, 3] < 0).sum(), 'triangles', 'parts', np.bincount(pa))
        np.savez(work(f'shape{lv}.npz'), V=V, F=F, C=C, part=pa, C2=D2)
