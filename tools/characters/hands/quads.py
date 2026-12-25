"""Step 2: makes quads of the triangles again, so that the hand can be subdivided, and tells the plates of the nails from the skin.

Usage: quads.py   ->   quads.npz
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from paths import work


def quads(L, T, U):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('h'); me.from_pydata([tuple(p) for p in L], [], [tuple(int(x) for x in t) for t in T]); uv = me.uv_layers.new(name='uv')
    uv.data.foreach_set('uv', U.reshape(-1, 2).ravel()); me.update()
    ob = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.tris_convert_to_quads(face_threshold=np.radians(60), shape_threshold=np.radians(60), uvs=True); bpy.ops.object.mode_set(mode='OBJECT')
    flat = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', flat); flat = flat.reshape(-1, 2)
    return [list(p.vertices) for p in me.polygons], [[flat[i] for i in p.loop_indices] for p in me.polygons]


def edges(faces, which=None):
    e = {}
    for i in range(len(faces)) if which is None else which:
        p = faces[i]
        for a, b in zip(p, p[1:] + p[:1]): e.setdefault((min(a, b), max(a, b)), []).append(i)
    return e


def split(L, faces):
    """The plates of the nails lie in the skin with one free edge each: they are what hangs together with it. The lid on the wrist goes, the forearm takes its place."""
    beside = {i: [] for i in range(len(faces))}; E = edges(faces)
    for v in E.values():
        if len(v) == 2: beside[v[0]].append(v[1]); beside[v[1]].append(v[0])
    todo = [v[0] for v in E.values() if len(v) == 1]; plate = set()
    while todo:
        i = todo.pop()
        if i not in plate: plate.add(i); todo += [k for k in beside[i] if k not in plate]
    def look(p): a = L[p]; n = np.cross(a[1] - a[0], a[-1] - a[0]); return n[0] / np.linalg.norm(n)
    skin = [i for i in range(len(faces)) if i not in plate and not (L[faces[i]][:, 0].max() < 12 and look(faces[i]) < -0.85)]; return skin, sorted(plate)


if __name__ == '__main__':
    z = np.load(work('frame.npz')); L = z['L']; faces, uvs = quads(L, z['T'], z['U']); skin, plate = split(L, faces); n = np.array([len(p) for p in faces])
    F = np.array([p + [-1] * (4 - len(p)) for p in faces]); U = np.array([list(u) + [[0, 0]] * (4 - len(u)) for u in uvs])
    np.savez(work('quads.npz'), L=L, F=F, U=U, skin=np.array(skin), plate=np.array(plate))
    print((n == 4).sum(), 'quads and', (n == 3).sum(), 'triangles;', len(skin), 'of them skin,', len(plate), 'nails; open edges at the wrist', sum(len(v) == 1 for v in edges(faces, skin).values()))
