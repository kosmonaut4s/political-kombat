"""
What the hole in the budget is made of: two scanned rocks and the layers below the street from Poly Haven (CC0), and a gold bar from TextureCan.

  blender -b --factory-startup -P tools/hole/parts.py -- <folder with the downloads> <work>          takes triangles away, rocks.npz
  python -I tools/hole/parts.py <site-packages with numpy, PIL> <folder with the downloads> <work> <assets>   hole.glb, rock.webp, rock-n.webp, rubble.webp, layers.webp, earth-n.webp, bar.webp, all with -low

In the folder: loch/rock_07, loch/rock_09, loch/concrete_debris, loch/concrete_layers, barren/inhalt/gold_bar_0001.glb.
"""
import sys
from pathlib import Path
ROCKS = {'rock_07': (1100, 300), 'rock_09': (1100, 300)}

if '--' in sys.argv:
    import bpy, numpy as np
    FROM, WORK = map(Path, sys.argv[sys.argv.index('--') + 1:][:2]); WORK.mkdir(parents=True, exist_ok=True); out = {}
    def take(path, name, targets):
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=str(path)); o = next(x for x in bpy.context.scene.objects if x.type == 'MESH'); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        full = len(o.data.polygons)
        for end, want in targets.items():
            c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c)
            if want: m = c.modifiers.new('thin', 'DECIMATE'); m.ratio = want / full; m.use_collapse_triangulate = True
            me = c.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); get = lambda src, key, k: (lambda a: (src.foreach_get(key, a), a.reshape(-1, k))[1])(np.zeros(len(src) * k, 'f'))
            vert = np.array([l.vertex_index for l in me.loops]); turned = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); rows = np.c_[turned(get(me.vertices, 'co', 3))[vert], turned(get(me.corner_normals, 'vector', 3)), get(me.uv_layers.active.uv, 'vector', 2)].round(5)
            one, to = np.unique(rows, axis=0, return_inverse=True); F = to.ravel()[np.array([t.loops[:] for t in me.loop_triangles]).ravel()].reshape(-1, 3); out[f'{name}{end}_a'], out[f'{name}{end}_f'] = one, F; print('PART', name + end, full, '->', len(F), 'corners', len(one), 'from', one[:, :3].min(0), 'to', one[:, :3].max(0), 'uv', one[:, 6:].min(0), one[:, 6:].max(0))
    for name, (near, far) in ROCKS.items(): take(FROM / 'loch' / name / f'{name}.gltf', name, {'': near, '-far': far})
    take(FROM / 'barren/inhalt/gold_bar_0001.glb', 'bar', {'': None}); np.savez(WORK / 'parts.npz', **out); sys.exit()

sys.path.append(sys.argv[1]); sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'vote'))
import numpy as np
from PIL import Image
from glb import write
FROM, WORK, TO = map(Path, sys.argv[2:5]); data = np.load(WORK / 'parts.npz'); meshes = []
for i, name in enumerate([*(n + e for n in ROCKS for e in ('', '-far')), 'bar']):
    a, F = data[name + '_a'].astype(float), data[name + '_f'].astype(int); P, N, U = a[:, :3], a[:, 3:6], a[:, 6:]; N = N / np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]
    # every rock is a metre long and sits on its middle; both share one picture, one beside the other
    lo, hi = P.min(0), P.max(0); P = (P - (lo + hi) / 2) / (hi - lo).max(); U = np.c_[U[:, 0], 1 - U[:, 1]]
    # the bar lies there, with its stamp up
    if name == 'bar': P, N = P[:, [1, 2, 0]], N[:, [1, 2, 0]]
    if name != 'bar': U = np.c_[(np.clip(U[:, 0], 0, 1) + (i >= 2)) / 2, U[:, 1]]
    meshes.append((name, dict(POSITION=P, NORMAL=N, TEXCOORD_0=U), F)); print(name, len(F), 'size', (hi - lo).round(3), 'uv', U.min(0).round(3), U.max(0).round(3))
write(TO / 'hole.glb', meshes, unit=32000)

def pic(path, size): return np.asarray(Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)).astype(float)
def save(name, a, q):
    for end, k in (('', 1), ('-low', 2)): im = Image.fromarray(a.round().clip(0, 255).astype(np.uint8)); im = im.resize((im.width // k, im.height // k), Image.LANCZOS) if k > 1 else im; p = TO / f'{name}{end}.webp'; im.save(p, quality=q, method=6, exact=True, alpha_quality=60); print(p.name, im.size, p.stat().st_size)
# never quite see-through: some browsers forget the colour where the alpha is 0
part = lambda a: 64 + a * 191 / 255
rock = [(pic(FROM / f'loch/{n}/textures/{n}_diff_2k.jpg', 1024), pic(FROM / f'loch/{n}/textures/{n}_nor_gl_2k.jpg', 1024), pic(FROM / f'loch/{n}/textures/{n}_arm_2k.jpg', 1024)) for n in ROCKS]
save('rock', np.hstack([d for d, _, _ in rock]), 72); save('rock-n', np.hstack([np.dstack([n[:, :, :2], m[:, :, :1]]) for _, n, m in rock]), 78)
# what lies below the street: rubble on the left, the layers under it on the right of a picture of their own, and the relief of both in one
layers = [(pic(FROM / f'loch/{n}/Diffuse.jpg', 1024), pic(FROM / f'loch/{n}/nor_gl.jpg', 1024)) for n in ('concrete_debris', 'concrete_layers')]
save('rubble', layers[0][0], 72); save('layers', layers[1][0], 72); save('earth-n', np.dstack([layers[0][1][:, :, 0], layers[0][1][:, :, 1], layers[1][1][:, :, 0], part(layers[1][1][:, :, 1])]), 78)
gold = FROM / 'barren/inhalt/textures'; save('bar', np.dstack([pic(gold / 'gold_bar_0001_normal_opengl_4k.png', 1024)[:, :, :2], pic(gold / 'gold_bar_0001_roughness_4k.png', 1024)[:, :, 0]]), 86)
