"""
One piece of metal out of what figures.py has dressed: `blender -b -P cast.py -- <who>.blend <folder>`. Everything is melted together, what nobody can see goes,
and light meshes for the game take over its shape and a sheet each its folds: slopes in red and green, how deep it lies in blue.
Writes <who>.glb (`<who>`, `<who>-low`) and <who>.png, <who>-low.png.
The women of stone on the gables are the same ones with fewer corners: a third word gives the name, `muse`, `faith` or `seated`.
"""
import bpy, math, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from cloth import points, still
from garments import relax

T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f}]', *a, flush=True)
SHEETS = ('gown', 'bodice', 'skirt', 'wrap', 'veil', 'over', 'strip'); LOOSE = ('palm', 'book', 'globe', 'snake', 'seam', 'skull', 'seat')      # what is melted down gets a thickness first; the loose ones are too fine or too plain for that


def only(*o):
    for x in bpy.context.selected_objects: x.select_set(False)
    for x in o: x.select_set(True)
    bpy.context.view_layer.objects.active = o[-1]


def put(o, P): o.data.vertices.foreach_set('co', np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1).ravel()); o.data.update()
def count(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def join(name, objects):
    P, F, n = [], [], 0
    for o in objects: p, f = points(o); P.append(p); F += [tuple(i + n for i in t) for t in f]; n += len(p)
    return still(name, np.concatenate(P), F)


def cycles(samples, far):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = far


def seen(o):
    """Without all that no light from outside gets to: the body under the gown, the insides of the cloth."""
    for x in bpy.data.objects: x.hide_render = x is not o
    a = o.data.color_attributes.new('open', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.data.materials.append(bpy.data.materials.new('plain')); cycles(48, 20); only(o); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); v = np.zeros(len(o.data.vertices) * 4); a.data.foreach_get('color', v); v = v[::4]
    P, F = points(o, False); F = np.array(F); F = F[v[F].max(1) > .03]; used = np.unique(F); new = np.zeros(len(P), int); new[used] = np.arange(len(used)); name = o.name; bpy.data.objects.remove(o); return still(name, P[used], [tuple(int(i) for i in f) for f in new[F]])


def lump(*o):
    """All of it as one coarse piece, without single leaves or lines: only that can be made as simple as one likes."""
    l = join('lump', o); only(l); q = l.modifiers.new('more', 'DISPLACE'); q.strength = .007; q.mid_level = 0; bpy.ops.object.modifier_apply(modifier='more'); l.data.remesh_voxel_size = .012; bpy.ops.object.voxel_remesh(); return l


def light(o, many, name, lens=()):
    """A copy with about so many triangles. `lens`: (middle, reach, how much bigger) of what is blown up meanwhile, so that it keeps more of them."""
    c = o.copy(); c.data = o.data.copy(); c.name = name; bpy.context.scene.collection.objects.link(c); P, _ = points(c, False); back = []
    for m, r, k in lens:
        for m2, r2, k2 in back: d = m - m2; l = np.linalg.norm(d); m = m2 + d / l * (l * k2 if l < r2 else l + (k2 - 1) * r2)
        d = P - m; l = np.linalg.norm(d, axis=1)[:, None]; P = m + d * np.where(l < r, k, 1 + (k - 1) * r / np.maximum(l, 1e-9)); back.append((m, r, k))
    put(c, P); only(c); q = c.modifiers.new('less', 'DECIMATE'); q.use_collapse_triangulate = True; q.ratio = min(1, many / count(c)); bpy.ops.object.modifier_apply(modifier='less'); P, _ = points(c, False)
    for m, r, k in back[::-1]: d = P - m; l = np.linalg.norm(d, axis=1)[:, None]; P = m + d * np.where(l < r * k, 1 / k, 1 - (k - 1) * r / np.maximum(l, 1e-9))
    put(c, P); c.data.shade_smooth(); return c


def sheet(o, src, size, path):
    only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=3 / size, area_weight=.2); bpy.ops.object.mode_set(mode='OBJECT')
    mat = bpy.data.materials.new('m'); o.data.materials.clear(); o.data.materials.append(mat); nodes = mat.node_tree.nodes; pic = {}
    for x in bpy.data.objects: x.hide_render = x not in (o, src)
    for what, n in (('NORMAL', 1), ('AO', 64)):
        im = pic[what] = bpy.data.images.new(what, size, size, float_buffer=True, is_data=True); t = nodes.new('ShaderNodeTexImage'); t.image = im; nodes.active = t; cycles(n, .22); only(src, o)
        bpy.ops.object.bake(type=what, use_selected_to_active=True, cage_extrusion=.016, max_ray_distance=.06, margin=max(4, size // 170), normal_space='TANGENT')
    px = lambda k: np.array(pic[k].pixels[:], np.float32).reshape(size, size, 4); n, a = px('NORMAL'), px('AO'); out = np.ones((size, size, 4), np.float32); out[..., :2] = n[..., :2]; out[..., 2] = a[..., 0]; empty = n[..., 2] < .05; out[empty] = (.5, .5, 1, 1)
    im = bpy.data.images.new('sheet', size, size, is_data=True); im.pixels = out.ravel(); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); o.data.materials.clear(); say('sheet', size, 'empty', round(float(empty.mean()), 3), 'slope', out[~empty][:, :2].std(0).round(3), 'deep', round(float(out[~empty][:, 2].mean()), 3))


STONE = {'muse': ('globe', 'snake', 'seam'), 'faith': (), 'seated': ()}      # and what they do without


def main(path, out, who=None, voxel=.0038):
    who = who or os.path.splitext(os.path.basename(path))[0]; stone = who in STONE; high, low, sizes = ((3300, 900), (600, 160), (1024, 256)) if stone else ((22000, 6000), (3600, 1400), (2048, 512)); bpy.ops.wm.open_mainfile(filepath=path); bpy.context.scene.frame_set(101); all_ = [o for o in bpy.data.objects if o.type == 'MESH']; kind = lambda o: o.name.split('.')[0]; all_ = [o for o in all_ if kind(o) not in STONE.get(who, ())]; body = [o for o in all_ if kind(o) not in LOOSE]; loose = [o for o in all_ if kind(o) in LOOSE]
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); at = lambda b: (lambda m: np.array((m.x, m.z, -m.y)))(arm.matrix_world @ arm.pose.bones[b].head); head, hands = at('head') + (0, .035, .05), [at('middle_01_l'), at('middle_01_r')]; wrists = [at('hand_l') * .75 + at('lowerarm_l') * .25, at('hand_r') * .75 + at('lowerarm_r') * .25, at('calf_l') * .3 + at('foot_l') * .7, at('calf_r') * .3 + at('foot_r') * .7]
    for o in body:
        if kind(o) in SHEETS: P, F = points(o); put(o, relax(P, F, 2)); m = o.modifiers.new('thick', 'SOLIDIFY'); m.thickness = .011; m.offset = 0
        if kind(o) in ('skin', 'eyes'): P, F = points(o); o = still(o.name, P, F); body[[kind(x) for x in body].index(kind(o))] = o; m = o.modifiers.new('thick', 'SOLIDIFY'); m.thickness = .010; m.offset = -1
    cast = join('cast', body); only(cast); cast.data.remesh_voxel_size = voxel; bpy.ops.object.voxel_remesh(); say('melted', count(cast)); full = join('full', [cast]); cast = seen(cast); say('seen', count(cast)); P, F = points(cast, False)
    near = lambda c, r: np.clip(1.6 - np.linalg.norm(P - c, axis=1) / r, 0, 1); P = relax(P, F, 3, .5, only=1 - .8 * near(head + (0, .02, -.02), .13))
    for w in wrists: P = relax(P, F, 40, .5, only=near(w, .07) * (1 - np.max([near(h, .06) for h in hands], 0)))
    put(cast, P); cast.data.shade_smooth(); rest = join('rest', loose); lens = [(head, .13, 2.0)] + [(h, .09, 1.7) for h in hands]; made = []
    for name, (a, b), l in ((who, high, lens), (who + '-low', low, [(head, .12, 1.5)])): o = join(name, [light(cast, a, 'a', l), light(rest, b, 'b')] if not stone or name == who else [light(lump(full, rest), a + b, 'a', l)]); o.data.shade_smooth(); made.append(o); say(name, count(o), 'triangles')
    src = join('fine', [cast, rest]); src.data.shade_smooth(); sheet(made[0], src, sizes[0], os.path.join(out, who + '.png')); sheet(made[1], src, sizes[1], os.path.join(out, who + '-low.png'))
    for o in list(bpy.data.objects):
        if o not in (*made, src): bpy.data.objects.remove(o)
    only(*made); bpy.ops.export_scene.gltf(filepath=os.path.join(out, who + '.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_materials='NONE'); say('size', [round(x, 3) for x in made[0].dimensions]); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, who + '-cast.blend'))


if __name__ == '__main__': main(*sys.argv[sys.argv.index('--') + 1:][:3])
