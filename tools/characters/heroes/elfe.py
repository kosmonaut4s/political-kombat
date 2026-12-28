"""Nyra, the elf (src/game/characters/heroes/elfe.ts): makes <work>/elfe/elfe_raw.glb out of the body of base.py.

    python tools/characters/heroes/base.py elfe
    blender -b -P tools/characters/heroes/elfe.py
    python tools/characters/heroes/pack.py <work>/elfe/elfe_raw.glb public/assets/heroes/elfe.glb

All pictures are painted here: every texel of the new maps knows its place on the body, so lines, seams and glow are drawn in metres.
"""
import math, os
from pathlib import Path
import bmesh, bpy
import numpy as np
from mathutils import Vector, bvhtree, kdtree

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get('PK_HEROES') or (HERE / '.work').read_text(encoding='utf-8').strip()) / 'elfe'
TEX = WORK / 'tex'
CYAN, VIOLET, INK = np.array([.03, .86, 1.0]), np.array([.46, .12, 1.0]), np.array([.045, .05, .085])
rng = np.random.default_rng(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(WORK / 'base.glb'), bone_heuristic='BLENDER')
D, S = bpy.data, bpy.context.scene
for o in list(D.objects):
    if o.type not in ('MESH', 'ARMATURE') or o.name.startswith('Icosphere'): D.objects.remove(o)
rig = next(o for o in D.objects if o.type == 'ARMATURE')
BONE = {b.name: np.array(b.head_local) for b in rig.data.bones}
ob = lambda n: D.objects['m_' + n]


# ---------------------------------------------------------------- meshes
def edit(o, f):
    """Runs f on the corners of a mesh without seams; shape keys, weights and maps stay."""
    bm = bmesh.new(); bm.from_mesh(o.data); r = f(bm); bm.to_mesh(o.data); bm.free(); o.data.update(); return r
def weld(o):
    edit(o, lambda bm: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6))
    if o.data.has_custom_normals:
        with bpy.context.temp_override(object=o, active_object=o): bpy.ops.mesh.customdata_custom_splitnormals_clear()
    o.data.shade_smooth()
def co(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def nor(o): a = np.empty(len(o.data.vertices) * 3, 'f'); o.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3).astype(float)
def dense(o):
    """weights of all bones for every corner"""
    w = np.zeros((len(o.data.vertices), len(rig.data.bones))); at = [rig.data.bones.find(g.name) for g in o.vertex_groups]
    for v in o.data.vertices:
        for g in v.groups:
            if at[g.group] >= 0: w[v.index, at[g.group]] = g.weight
    return w
def wsum(w, *names): return w[:, [i for i, b in enumerate(rig.data.bones) if any(b.name.startswith(n) for n in names)]].sum(1)
def drop(o, dead):
    """removes faces by a list of booleans, and the corners nobody needs any more"""
    def f(bm):
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.flatnonzero(dead)], context='FACES')
    edit(o, f)
def faces(o, v, how='all'):
    """a property of the corners as one of the faces"""
    return np.array([getattr(v[list(p.vertices)], how)() for p in o.data.polygons])
def copy(o, name):
    n = o.copy(); n.data = o.data.copy(); n.name = 'm_' + name; n.data.name = n.name; S.collection.objects.link(n)
    if n.data.shape_keys: n.shape_key_clear()
    return n
def new(name, verts, polys, uv=None):
    me = D.meshes.new('m_' + name); me.from_pydata([tuple(v) for v in verts], [], polys); o = D.objects.new('m_' + name, me); S.collection.objects.link(o); o.parent = rig
    o.modifiers.new('Armature', 'ARMATURE').object = rig; me.uv_layers.new(name='UVMap'); me.shade_smooth(); return o
def weigh(o, w):
    """weights: one bone, or a list of {bone: weight} for every corner"""
    if isinstance(w, str): w = [{w: 1.0}] * len(o.data.vertices)
    o.vertex_groups.clear(); g = {}
    for i, d in enumerate(w):
        for n, k in d.items():
            if n not in g: g[n] = o.vertex_groups.new(name=n)
            g[n].add([i], k, 'REPLACE')
def near(src, pts, k=4):
    """weights of the nearest corners of another mesh"""
    p, w = co(src), dense(src); t = kdtree.KDTree(len(p)); names = [b.name for b in rig.data.bones]
    for i, q in enumerate(p): t.insert(q, i)
    t.balance(); out = []
    for q in pts:
        hit = t.find_n(q, k); s = sum(w[i] / (d + .004) for _, i, d in hit); top = np.argsort(-s)[:4]; out.append({names[j]: s[j] / s[top].sum() for j in top if s[j] > 0})
    return out
def rim(o, depth, up=None):
    """turns the open edges of a layer inwards, so that it has a thickness"""
    def f(bm):
        bm.normal_update(); e = [x for x in bm.edges if x.is_boundary]; n = {v: v.normal.copy() for x in e for v in x.verts}
        r = bmesh.ops.extrude_edge_only(bm, edges=e)['geom']; t = kdtree.KDTree(len(n)); keys = list(n)
        for i, v in enumerate(keys): t.insert(v.co, i)
        t.balance()
        for v in [x for x in r if isinstance(x, bmesh.types.BMVert)]: v.co -= n[keys[t.find(v.co)[1]]] * depth
    edit(o, f)
def join(name, parts):
    """one mesh out of several; the attribute `part` keeps them apart for the painter"""
    for k, o in enumerate(parts):
        a = o.data.attributes.new('part', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.full(len(o.data.polygons), float(k), 'f'))
        for l in list(o.data.uv_layers)[1:]: o.data.uv_layers.remove(l)
        o.data.uv_layers[0].name = 'UVMap'
    if len(parts) > 1:
        with bpy.context.temp_override(active_object=parts[0], object=parts[0], selected_objects=parts, selected_editable_objects=parts): bpy.ops.object.join()
    parts[0].name = 'm_' + name; parts[0].data.name = 'm_' + name; return parts[0]
def pack(o, fresh=()):
    """New map `UVMap` for a whole mesh: the islands stay as they are, those of the parts in `fresh` are laid out anew. The former map stays as `old`."""
    me = o.data; old = me.uv_layers['UVMap']; old.name = 'old'; me.uv_layers.new(name='UVMap', do_init=True); me.uv_layers.active = me.uv_layers['UVMap']; me.uv_layers['UVMap'].active_render = True
    bpy.context.view_layer.objects.active = o
    for x in S.objects: x.select_set(x == o)
    part = np.empty(len(me.polygons), 'f'); me.attributes['part'].data.foreach_get('value', part)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE')
    if len(fresh):
        bpy.ops.object.mode_set(mode='OBJECT'); me.polygons.foreach_set('select', np.isin(part, fresh)); bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.003)
    bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=.004)
    bpy.ops.object.mode_set(mode='OBJECT')


# ---------------------------------------------------------------- painting
def load(name):
    f = next(p for p in TEX.glob(name + '.*')); im = D.images.load(str(f)); a = np.empty(im.size[0] * im.size[1] * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
def sample(pic, uv):
    h, w = pic.shape[:2]; x, y = (uv[:, 0] % 1) * w - .5, (uv[:, 1] % 1) * h - .5; i, j = np.floor(x).astype(int), np.floor(y).astype(int); a, b = (x - i)[:, None], (y - j)[:, None]
    q = lambda jj, ii: pic[jj % h, ii % w]
    return (q(j, i) * (1 - a) + q(j, i + 1) * a) * (1 - b) + (q(j + 1, i) * (1 - a) + q(j + 1, i + 1) * a) * b
def soft(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(p, scale, seed=0):
    """smooth noise from 0 to 1 at places in metres"""
    q = p / scale; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); out = 0
    def h(v): n = (v[:, 0] * 73856093) ^ (v[:, 1] * 19349663) ^ (v[:, 2] * 83492791) ^ (seed * 2654435761 % 2 ** 31); n = (n ^ (n >> 13)) * 1274126177 & 0x7fffffff; return (n % 65536) / 65535
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); out = out + h(i + o) * np.prod(np.where(o, f, 1 - f), 1)
    return out
def fbm(p, scale, seed=0): return (noise(p, scale, seed) * 4 + noise(p, scale / 2.1, seed + 1) * 2 + noise(p, scale / 4.3, seed + 2)) / 7

class Canvas:
    """The texels of a map with their places on the figure."""
    def __init__(s, o, size):
        me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); s.o, s.size = o, size
        L = np.empty(n * 3, int); me.loop_triangles.foreach_get('loops', L); L = L.reshape(-1, 3); V = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', V); F = np.empty(n, int); me.loop_triangles.foreach_get('polygon_index', F)
        def layer(k): a = np.empty(len(me.loops) * 2, 'f'); me.uv_layers[k].data.foreach_get('uv', a); return a.reshape(-1, 2).astype(float)
        uv = layer('UVMap')[L] * size; tri = np.full((size, size), -1, int); bar = np.zeros((size, size, 3))
        for k, (a, b, c) in enumerate(uv):
            x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, size)
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
            X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; w = 1 - u - v
            m = (u >= -1e-4) & (v >= -1e-4) & (w >= -1e-4); tri[y0:y1, x0:x1][m] = k; bar[y0:y1, x0:x1][m] = np.stack([u, v, w], -1)[m]
        s.on = tri >= 0; s.t, b = tri[s.on], bar[s.on]; s.L, s.V, s.b = L, V, b
        P, N = co(o), nor(o); s.p = s.blend(P[V]); s.n = s.blend(N[V]); s.n /= np.linalg.norm(s.n, axis=1, keepdims=True) + 1e-12; s.uv = s.blend(layer('UVMap')); s.old = s.blend(layer('old')) if 'old' in me.uv_layers else s.uv
        a = np.empty(len(me.polygons), 'f')
        if 'part' in me.attributes: me.attributes['part'].data.foreach_get('value', a); s.part = np.round(a[F[s.t]]).astype(int)
        # directions in which the maps grow, and metres per texel
        def grow(U):
            e1, e2 = P[V[L[:, 1]]] - P[V[L[:, 0]]], P[V[L[:, 2]]] - P[V[L[:, 0]]]; d1, d2 = U[L[:, 1]] - U[L[:, 0]], U[L[:, 2]] - U[L[:, 0]]; r = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; r = np.where(np.abs(r) < 1e-12, 1e-12, r)[:, None]
            return (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / r, (e2 * d1[:, :1] - e1 * d2[:, :1]) / r
        s.T, s.B = grow(layer('UVMap')); s.T0, s.B0 = grow(layer('old')) if 'old' in me.uv_layers else (s.T, s.B)
        s.mpt = float(np.median(np.linalg.norm(s.T, axis=1))) / size
        s.color, s.rough, s.metal, s.glow, s.h, s.bump = np.zeros((len(s.t), 3)), np.full(len(s.t), .7), np.zeros(len(s.t)), np.zeros((len(s.t), 3)), np.zeros(len(s.t)), np.zeros((len(s.t), 2))
        print(o.name, f'{s.on.mean():.0%} of the map used, {s.mpt * 1000:.2f} mm per texel')
    def blend(s, a): return np.einsum('ij,ijk->ik', s.b, a[s.L[s.t]])
    def at(s, a): return s.blend(a[s.V])                                                                            # a property of the corners of the mesh
    def relief(s, pic, k=1.0):
        """relief of a former normal map, turned into the directions of the new one"""
        u = lambda a: a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-12)
        q = (sample(pic, s.old)[:, :2] * 2 - 1) * k; w = u(s.T0)[s.t] * q[:, :1] + u(s.B0)[s.t] * q[:, 1:]; s.bump += np.stack([(w * u(s.T)[s.t]).sum(1), (w * u(s.B)[s.t]).sum(1)], 1)
    def full(s, a, rounds=12):
        """values of the texels as a picture; the empty space around the islands takes over their edge"""
        a = a if a.ndim > 1 else a[:, None]; im = np.zeros((s.size, s.size, a.shape[1])); im[s.on] = a; on = s.on.copy()
        for _ in range(rounds):
            sm, n = np.zeros_like(im), np.zeros(on.shape)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): r = np.roll(on, (dy, dx), (0, 1)); sm += np.roll(im, (dy, dx), (0, 1)) * r[..., None]; n += r
            m = ~on & (n > 0); im[m] = sm[m] / n[m][:, None]; on |= m
        im[~on] = a.mean(0); return im
    def maps(s, name, glow=2.5, both=False, half=False):
        small = (lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4) if half else lambda a: a
        h = s.full(s.h)[..., 0]; gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * s.mpt), (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * s.mpt); b = s.full(s.bump)
        n = np.dstack([b[..., 0] - np.clip(gx, -1.2, 1.2), b[..., 1] - np.clip(gy, -1.2, 1.2), np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        orm = np.dstack([np.ones_like(h), np.clip(s.full(s.rough)[..., 0], .08, 1), np.clip(s.full(s.metal)[..., 0], 0, 1)])
        return material(name, np.clip(s.full(s.color), 0, 1), small(n * .5 + .5), small(orm), small(np.clip(s.full(s.glow), 0, 1)) if s.glow.any() else None, glow, both)

def picture(name, a, data):
    h, w = a.shape[:2]; im = D.images.new(name, w, h, alpha=a.shape[2] == 4)
    if data: im.colorspace_settings.name = 'Non-Color'
    q = np.ones((h, w, 4), 'f'); q[..., :a.shape[2]] = a; im.pixels.foreach_set(q.ravel()); im.pack(); return im
def material(name, color, normal=None, orm=None, emit=None, glow=1.0, both=False, alpha=None, rough=.5, metal=0.0):
    """glTF material; colours are given as they look on the screen (sRGB)"""
    m = D.materials.new('elfe_' + name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; m.use_backface_culling = not both
    def tex(a, data, tag): n = t.nodes.new('ShaderNodeTexImage'); n.image = picture(f'{name}_{tag}', a, data); return n
    c = tex(color, False, 'color'); t.links.new(c.outputs[0], b.inputs['Base Color'])
    if alpha == 'BLEND': t.links.new(c.outputs[1], b.inputs['Alpha']); m.surface_render_method = 'BLENDED'
    elif alpha is not None:
        g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = alpha; t.links.new(c.outputs[1], g.inputs[0]); t.links.new(g.outputs[0], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    if normal is not None: k = t.nodes.new('ShaderNodeNormalMap'); t.links.new(tex(normal, True, 'normal').outputs[0], k.inputs['Color']); t.links.new(k.outputs[0], b.inputs['Normal'])
    if orm is not None: s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(tex(orm, True, 'orm').outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness']); t.links.new(s.outputs[2], b.inputs['Metallic'])
    if emit is not None: t.links.new(tex(emit, False, 'glow').outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow
    return m
def wear(o, m): o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), int))
def away(p, segs):
    """distance of flat places to the nearest of many lines"""
    d = np.full(len(p), 9.0)
    for a, b in segs:
        a, b = np.array(a, float), np.array(b, float); m = np.flatnonzero((p > np.minimum(a, b) - .03).all(1) & (p < np.maximum(a, b) + .03).all(1))
        if not len(m): continue
        e = b - a; q = p[m] - a; t = np.clip(q @ e / max(e @ e, 1e-12), 0, 1); d[m] = np.minimum(d[m], np.linalg.norm(q - t[:, None] * e, axis=1))
    return d


# ================================================================ form
for o in [o for o in D.objects if o.type == 'MESH']:
    if o.name not in ('m_suit', 'm_hair'): weld(o)
skin, hair, suit, boots, eyes = ob('skin'), ob('hair'), ob('suit'), ob('boots'), ob('eyes')
EYE = np.abs(co(eyes)).mean(0) * [1, 0, 1] + [0, co(eyes)[:, 1].mean(), 0]                                        # middle of the left eye
NECK, HEAD, PELVIS = BONE['neck_01'], BONE['head'], BONE['pelvis']
COLLAR = NECK[2] + .36 * (HEAD[2] - NECK[2]); above = lambda p: p[:, 2] - COLLAR - .28 * (p[:, 1] - NECK[1])            # the collar is higher at the nape
print('eye', EYE, 'neck', NECK, 'head', HEAD, 'pelvis', PELVIS, 'collar', COLLAR)

# the clear cornea has no place in this game; the eye below it is wet enough
uv = np.array([l.uv[:] for l in eyes.data.uv_layers[0].data]); drop(eyes, [np.linalg.norm(uv[p.loop_start] - (.934, .066)) < .07 for p in eyes.data.polygons])

# ---------------- ears: the tips grow outwards, up and back
TIP, AXIS = {}, {}
def ears(bm):
    lay = bm.verts.layers.shape.values(); whole = bvhtree.BVHTree.FromBMesh(bm)
    for side in (1, -1):
        d = Vector((side * .56, .76, .26)).normalized(); near_ear = [v for v in bm.verts if v.co.x * side > .05 and abs(v.co.z - EYE[2]) < .07 and v.co.y > EYE[1] + .05]
        inwards = lambda v: whole.ray_cast(v.co + Vector((-side * .0015, 0, 0)), Vector((-side, 0, 0)), .03)[3]; near_ear = [v for v in near_ear if inwards(v)]          # the skull lies below an ear
        tip = max(near_ear, key=lambda v: v.co.dot(d)); start = tip.co.copy()
        f = [f for f in bm.faces if all((v.co - start).length < .036 and v.co.x * side > .05 for v in f.verts)]     # finer where it is drawn out
        bmesh.ops.subdivide_edges(bm, edges=list({e for x in f for e in x.edges}), cuts=1, use_grid_fill=True); tip = min(bm.verts, key=lambda v: (v.co - start).length)
        dist, todo = {tip: 0.0}, [tip]
        while todo:
            v = todo.pop(0)
            for e in v.link_edges:
                w = e.other_vert(v); k = dist[v] + e.calc_length()
                if k < dist.get(w, .062): dist[w] = k; todo.append(w)
        for v, g in dist.items():
            k = 1 - g / .062; move = d * (.064 * k ** 1.6)
            for l in lay: v[l] = v[l] + move
            v.co = v.co + move
        TIP[side], AXIS[side] = np.array(tip.co), np.array(d)
    whole = bvhtree.BVHTree.FromBMesh(bm); mark = bm.verts.layers.float.new('ear')
    for v in bm.verts:
        out = 1 if v.co.x > 0 else -1; v[mark] = float(abs(v.co.x) > .045 and abs(v.co.z - EYE[2]) < .1 and v.co.y > EYE[1] + .05 and whole.ray_cast(v.co - Vector((out * .0015, 0, 0)), Vector((-out, 0, 0)), .07)[3] is not None)
edit(skin, ears); skin.data.shade_smooth()
print('ear tips', TIP)
P, W = co(skin), dense(skin); N = nor(skin)
ARM, HAND = wsum(W, 'upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb'), wsum(W, 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')
SKIN = bvhtree.BVHTree.FromPolygons([Vector(p) for p in P], [tuple(p.vertices) for p in skin.data.polygons])
def along(v, a, b): a, b = BONE[a], BONE[b]; return (v - a) @ (b - a) / ((b - a) @ (b - a))
def to_skin(p, off):
    out = np.empty_like(p)
    for i, q in enumerate(p): c, n, _, _ = SKIN.find_nearest(Vector(q)); out[i] = np.array(c) + np.array(n) * off
    return out

# ---------------- half gloves, grown out of the skin of the hands
glove = np.zeros(len(P), bool)
for s in 'lr':
    m = (P[:, 0] > 0) == (s == 'l'); t = along(P, f'lowerarm_{s}', f'hand_{s}'); glove |= m & (wsum(W, 'lowerarm', 'hand') > .3) & (t > .84)
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        w1, w2 = W[:, rig.data.bones.find(f'{f}_01_{s}')], wsum(W, f'{f}_02_{s}', f'{f}_03_{s}'); t = along(P, f'{f}_01_{s}', f'{f}_02_{s}'); glove |= m & (w1 > .3) & (t < (.95 if f == 'thumb' else .55))
        glove &= ~(m & (w2 > .5) & (t > (.95 if f == 'thumb' else .55)))
gloves = copy(skin, 'gloves'); drop(gloves, ~faces(skin, glove)); q = co(gloves) + nor(gloves) * .0018; gloves.data.vertices.foreach_set('co', q.ravel()); gloves.data.update(); rim(gloves, .003)

# ---------------- dark top with a high collar: spans the chest instead of drawing it
top = copy(skin, 'top'); body = (ARM < .55) & (above(P) < .03) & (P[:, 2] > PELVIS[2] + .02)
drop(top, ~faces(skin, body))
def even(bm):
    v = [v for v in bm.verts if NECK[2] - .3 < v.co.z < NECK[2] - .03 and v.co.y < NECK[1] and not v.is_boundary]
    for _ in range(14): bmesh.ops.smooth_vert(bm, verts=v, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
edit(top, even); edit(top, lambda bm: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, NECK[1], COLLAR), plane_no=(0, -.28, 1), clear_outer=True)); q = co(top); q += nor(top) * (.0045 * soft(PELVIS[2] + .045, PELVIS[2] + .1, q[:, 2]))[:, None]; top.data.vertices.foreach_set('co', q.ravel()); top.data.update(); rim(top, .005)

# ---------------- jacket and trousers come from one suit: its islands are told apart by their colour
pic = load('suit'); uv = np.array([l.uv[:] for l in suit.data.uv_layers[0].data]); root = np.arange(len(suit.data.vertices))
def find(i):
    while root[i] != i: root[i] = root[root[i]]; i = root[i]
    return i
for e in suit.data.edges: root[find(e.vertices[0])] = find(e.vertices[1])
isle = np.array([find(p.vertices[0]) for p in suit.data.polygons]); hue = sample(pic, np.array([uv[p.loop_start:p.loop_start + p.loop_total].mean(0) for p in suit.data.polygons]))[:, :3]; kind = np.zeros(len(isle), int)
for i in np.unique(isle):
    r, g, b = np.median(hue[isle == i], 0); kind[isle == i] = 1 if b > r * 1.12 else 2 if r > g * 1.18 else 0
print('jacket, trousers, shirt', np.bincount(kind))
trousers = copy(suit, 'trousers'); drop(trousers, kind != 1); jacket = suit; jacket.name = 'm_jacket'; drop(jacket, kind != 0); weld(trousers); weld(jacket)

SHAFT = co(boots)[:, 2].max(); print('boots up to', SHAFT, 'trousers up to', co(trousers)[:, 2].max(), 'jacket', co(jacket)[:, 2].min(), co(jacket)[:, 2].max())
p = co(trousers); q = to_skin(p, .004); leg = soft(PELVIS[2] - .02, PELVIS[2] - .2, p[:, 2]); k = np.maximum(.3 * leg, soft(SHAFT + .12, SHAFT + .015, p[:, 2]))[:, None]; p += (q - p) * np.maximum(k, .92 * soft(PELVIS[2] + .02, PELVIS[2] + .07, p[:, 2])[:, None])
for i, a in enumerate(p):
    c, n, _, _ = SKIN.find_nearest(Vector(a)); gap = (Vector(a) - c).dot(n)
    if gap < .006 and a[2] > SHAFT: p[i] += np.array(n) * (.006 - gap)
trousers.data.vertices.foreach_set('co', p.ravel()); trousers.data.update(); drop(trousers, faces(trousers, co(trousers)[:, 2], 'max') < SHAFT - .05)

CUT = PELVIS[2] + .125
def crop(bm):
    body = [v for v in bm.verts if abs(v.co.x) < .27 or v.co.z > CUT + .1]; g = set(body); geo = body + [e for e in bm.edges if all(v in g for v in e.verts)] + [f for f in bm.faces if all(v in g for v in f.verts)]
    bmesh.ops.bisect_plane(bm, geom=geo, plane_co=(0, 0, CUT), plane_no=(0, 0, -1), clear_outer=True)
    edge = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - CUT) < 1e-4 for v in e.verts)]
    for out, down in ((.004, .001), (.001, .034), (-.007, .001), (-.002, -.03)):                                   # a firm hem that is turned in
        new_ = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']; edge = [x for x in new_ if isinstance(x, bmesh.types.BMEdge) and all(abs(v.co.z - min(w.co.z for w in x.verts)) < 1 for v in x.verts)]
        vs = [x for x in new_ if isinstance(x, bmesh.types.BMVert)]; s = set(vs); edge = [e for e in edge if all(v in s for v in e.verts)]
        for v in vs: r = Vector((v.co.x, v.co.y - NECK[1], 0)).normalized(); v.co += r * out - Vector((0, 0, down))
p = co(jacket); q = to_skin(p, .011); k = .34 * soft(NECK[2] + .0, NECK[2] - .06, p[:, 2])[:, None]; jacket.data.vertices.foreach_set('co', (p + (q - p) * k).ravel()); jacket.data.update(); edit(jacket, crop); jacket.data.shade_smooth()
print('jacket faces', len(jacket.data.polygons), 'trousers', len(trousers.data.polygons), 'top', len(top.data.polygons), 'gloves', len(gloves.data.polygons))

# ---------------- skin only where it is seen
seen = ((above(P) > -.016) & (ARM < .3)) | ((HAND > .3) & ~glove); drop(skin, ~faces(skin, seen, 'any'))

# ---------------- hair: long on her left and at the back, shaved on her right; the parting lies above the right temple
p = co(hair); root = np.arange(len(p)); at = {}
for i, q in enumerate(np.round(p * 5000).astype(int)): root[i] = at.setdefault(tuple(q), i)                       # seams of the map do not cut a strand
for e in hair.data.edges: root[find(e.vertices[0])] = find(e.vertices[1])
lock = np.array([find(i) for i in range(len(p))]); turn = np.degrees(np.arctan2(-p[:, 0], -(p[:, 1] - NECK[1]))); gone = np.zeros(len(p), bool)
for i in np.unique(lock):
    m = lock == i; up = m & (p[:, 2] > NECK[2] + .02); t = np.median(turn[up if up.any() else m])
    if -4 < t < 100 and p[m, 1].max() < .108: gone |= m
print('locks', len(np.unique(lock)), 'corners gone', gone.sum(), 'of', len(gone)); drop(hair, faces(hair, gone))
p = co(hair); mid = np.array([0, 0, EYE[2] + .005]); w = soft(EYE[2] + .015, EYE[2] + .1, p[:, 2]) * soft(.075, .01, p[:, 1]); a = np.radians(27) * w; q = p - mid; r = np.stack([q[:, 0] * np.cos(a) - q[:, 2] * np.sin(a), q[:, 1], q[:, 0] * np.sin(a) + q[:, 2] * np.cos(a)], 1) + mid
for i in np.flatnonzero(w > .01):
    c, n, _, d = SKIN.find_nearest(Vector(p[i])); high = (Vector(p[i]) - c).dot(n); c, n, _, d = SKIN.find_nearest(Vector(r[i])); r[i] += (np.array(c) + np.array(n) * high - r[i]) * w[i]
hair.data.vertices.foreach_set('co', r.ravel()); hair.data.update(); hair.data.shade_smooth()
if hair.data.has_custom_normals:
    with bpy.context.temp_override(object=hair, active_object=hair): bpy.ops.mesh.customdata_custom_splitnormals_clear()
# the strands come cut into 900 pieces: welded they shade as one and do not tear when they get finer
weld(hair); edit(hair, lambda bm: bmesh.ops.join_triangles(bm, faces=bm.faces[:], angle_face_threshold=math.radians(60), angle_shape_threshold=math.radians(80)))
m = hair.modifiers.new('fine', 'SUBSURF'); m.levels = m.render_levels = 1; m.boundary_smooth = 'PRESERVE_CORNERS'
with bpy.context.temp_override(object=hair, active_object=hair): bpy.ops.object.modifier_move_to_index(modifier='fine', index=0); bpy.ops.object.modifier_apply(modifier='fine')
hair.data.shade_smooth(); print('hair', len(hair.data.polygons))
# only what lies on the back swings far; a strand in front of the shoulder would go into the chest
p = co(hair); low = p[:, 2].min(); sway = np.clip((NECK[2] - p[:, 2]) / (NECK[2] - low), 0, 1) ** 1.2 * np.where(p[:, 1] > NECK[1] + .012, 1, .12); hair.data.attributes.new('_SWAY', 'FLOAT', 'POINT').data.foreach_set('value', sway.astype('f'))

# ---------------- things that are laid around the body
def tree_of(*obs): v, f = [], []; [(f.extend([tuple(i + len(v) for i in p.vertices) for p in o.data.polygons]), v.extend([Vector(x) for x in co(o)])) for o in obs]; return bvhtree.BVHTree.FromPolygons(v, f)
def band(name, on, middle, z, high, off, thick, n=40, arc=(-180, 180), even=2, inside=False, calm=0, shut=False):
    """a strip around something: `z` and `high` may depend on the angle (0 = in front, 90 = her left); `shut` lets its edges run on to what it lies around"""
    closed = arc[1] - arc[0] >= 360; A = np.linspace(*arc, n, endpoint=not closed); zs = np.array([z(a) if callable(z) else z for a in A]); hs = np.array([high(a) if callable(high) else high for a in A]); R, under = [], []
    for k in (-.5, -.25, 0, .25, .5):
        r = []
        for a, zz, h in zip(A, zs, hs):
            d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0)); c = Vector((*middle, zz + h * k)); hit = on.ray_cast(c, d, .3) if inside else on.ray_cast(c + d * .6, -d, .6); r.append((hit[0] - c).dot(d) if hit[0] else np.nan)
        r = np.array(r); r = np.where(np.isnan(r), np.nanmean(r), r); under.append(r)
        for _ in range(even): q = np.pad(r, 1, 'wrap' if closed else 'edge'); r = np.maximum(r, (q[:-2] + q[1:-1] * 2 + q[2:]) / 4)
        for _ in range(calm): q = np.pad(r, 1, 'edge'); r = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
        R.append(r + off)
    a, b = np.maximum(R[0], R[1]), np.maximum(R[3], R[4]); c = np.maximum(R[2] - (a + b) / 2, 0); R = [a + c, b + c]                                # nothing in between sticks out
    D_ = np.stack([np.sin(np.radians(A)), -np.cos(np.radians(A)), 0 * A], 1); M = np.array([*middle, 0]); ring = lambda r, k, t: M + D_ * (r + t)[:, None] + np.stack([0 * A, 0 * A, zs + hs * k], 1)
    b = min(.0015, thick * .4); mix = lambda k: R[0] + (R[1] - R[0]) * (k + .5); e = b / hs.mean()
    rows = [ring(mix(-.5), -.5, -off), ring(mix(-.5), -.5, thick - b), ring(mix(-.5 + e), -.5 + e, thick), ring(mix(.5 - e), .5 - e, thick), ring(mix(.5), .5, thick - b), ring(mix(.5), .5, -off)]
    if shut: rows[0], rows[-1] = (ring(np.minimum(mix(k) - off, under[i] - .004), k, 0) for i, k in ((0, -.5), (-1, .5)))
    m = len(A); V = np.concatenate(rows); last = m if closed else m - 1; F = [(r * m + i, r * m + (i + 1) % m, (r + 1) * m + (i + 1) % m, (r + 1) * m + i) for r in range(len(rows) - 1) for i in range(last)]
    if not closed: F += [tuple(r * m for r in range(len(rows)))[::-1], tuple(r * m + m - 1 for r in range(len(rows)))]
    return new(name, V, F)
def box(name, at, size, bevel, turn=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); [setattr(v, 'co', Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))) for v in bm.verts]; bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=3, profile=.6, affect='EDGES')
    c, s = math.cos(turn), math.sin(turn); V = [(v.co.x * c - v.co.y * s + at[0], v.co.x * s + v.co.y * c + at[1], v.co.z + at[2]) for v in bm.verts]; F = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return new(name, V, F)
def ringlet(name, at, axis, R, r, n=16, m=7):
    z = Vector(axis).normalized(); x = z.orthogonal().normalized(); y = z.cross(x); V = [Vector(at) + (x * math.cos(a) + y * math.sin(a)) * (R + r * math.cos(b)) + z * r * math.sin(b) for a in np.linspace(0, 2 * np.pi, n, endpoint=False) for b in np.linspace(0, 2 * np.pi, m, endpoint=False)]
    return new(name, V, [(i * m + j, (i + 1) % n * m + j, (i + 1) % n * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n) for j in range(m)])
# her jaw is narrow: the teeth of the base would show in the corners of the closed mouth
t = ob('teeth'); q = co(t); mid = np.array([0, q[:, 1].max(), q[:, 2].mean()])
for d in [t.data.vertices] + [k.data for k in (t.data.shape_keys.key_blocks if t.data.shape_keys else [])]:
    a = np.empty(q.size); d.foreach_get('co', a); d.foreach_set('co', (mid + (a.reshape(-1, 3) - mid) * (.84, .95, .95)).ravel())
t.data.update()

WAIST, LEGS = tree_of(trousers, top), tree_of(trousers); straps = []
belt = band('belt', WAIST, (0, PELVIS[1]), lambda a: PELVIS[2] + .062 - .012 * math.sin(math.radians(a)) - .013 * max(-math.cos(math.radians(a)), 0) ** 2, .034, .003, .005, 44, calm=10, shut=True); weigh(belt, near(trousers, co(belt))); straps.append(belt)
def leg_at(s, z): a, b = BONE[f'thigh_{s}'], BONE[f'calf_{s}']; return (a + (b - a) * (a[2] - z) / (a[2] - b[2]))[:2]
KNEE = BONE['calf_r'][2]
for s, z, h in (('r', PELVIS[2] - .185, .024), ('r', PELVIS[2] - .262, .024), ('l', KNEE + .085, .03)):
    b = band('strap', LEGS, leg_at(s, z), z, h, .0015, .004, 26, inside=True); weigh(b, near(trousers, co(b))); straps.append(b)
def on_leg(s, z, a): m = leg_at(s, z); d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0)); c = Vector((*m, z)); return LEGS.ray_cast(c + d * .3, -d, .3)[0] + d * .015
pouch = box('pouch', on_leg('r', PELVIS[2] - .222, -96), (.03, .088, .125), .007, math.radians(6)); weigh(pouch, 'thigh_r'); flap = box('flap', on_leg('r', PELVIS[2] - .186, -96) + Vector((-.004, 0, 0)), (.034, .092, .05), .006, math.radians(6)); weigh(flap, 'thigh_r'); straps += [pouch, flap]

# ---------------- visor on the forehead, rings on the ears
HEADS = tree_of(skin, hair); visor = band('visor', HEADS, (0, NECK[1] - .02), lambda a: EYE[2] + .074 + .006 * soft(12, 0, abs(a)) - .004 * soft(50, 110, abs(a)), lambda a: .034 - .010 * soft(14, 0, abs(a)) - .025 * soft(44, 70, abs(a)), .007, .005, 61, (-118, 118), 8, calm=40); weigh(visor, 'head')
rings = []; p = co(skin)
for side, places in ((-1, (.022, .034, .047)), (1, (.026, .040))):
    d = AXIS[side]; e = np.array([0, -.35, -1.0]); e -= d * (e @ d); e /= np.linalg.norm(e)
    for s in places:
        c = TIP[side] - d * s; m = np.flatnonzero((np.abs((p - c) @ d) < .004) & (np.linalg.norm(p - c, axis=1) < .035) & (p[:, 0] * side > .05)); k = m[np.argmin(p[m] @ e)]; r = ringlet('ring', p[k] - e * -.002, d + e * .25, .0062, .0012); weigh(r, 'head'); rings.append(r)

# ---------------- boots with fewer triangles
for o, k in ((boots, .31), (top, .5)):
    m = o.modifiers.new('less', 'DECIMATE'); m.ratio = k
    with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_move_to_index(modifier='less', index=0); bpy.ops.object.modifier_apply(modifier='less')
    o.data.shade_smooth(); print('boots', len(boots.data.polygons))


# ================================================================ colour
mix = lambda a, b, k: a + (np.asarray(b) - a) * np.asarray(k)[:, None]
def relief_lines(c, d, wide, deep): c.h -= deep * soft(wide, wide * .55, d)
def shine(c, d, wide, tint, k=1.0):
    """a luminous line; `d` = distance to its middle in metres"""
    m = soft(wide, wide * .55, d) * k; c.glow = np.maximum(c.glow, tint * (m + .16 * np.exp(-(d / (wide * 2.6)) ** 2) * k)[:, None]); c.color = mix(c.color, tint * .8, np.clip(m, 0, 1) * .85)
def dots(c, q, places, r):
    d = np.full(len(q), 9.0)
    for a in places: d = np.minimum(d, np.linalg.norm(q - np.array(a), axis=1))
    return np.minimum(np.abs(d - r), np.where(d < r * .45, 0, 9))
AX = lambda p: np.abs(p[:, 0])

# ---------------- jacket: a tree of circuit traces on the back, a bus along each sleeve
join('jacket', [jacket]); q = co(jacket); jacket.data.attributes['part'].data.foreach_set('value', faces(jacket, (q[:, 2] < CUT + 1e-3) & (np.abs(q[:, 0]) < .27)).astype('f')); pack(jacket, [1.0])
c = Canvas(jacket, 1024); p, n = c.p, c.n; hem = c.part == 1; W = dense(jacket); arm = c.at(wsum(W, 'upperarm', 'lowerarm', 'hand')[:, None])[:, 0] > .5
A, H = BONE['upperarm_l'], BONE['hand_l']; m = p * [1, 1, 1]; m[:, 0] = AX(p); ax = (H - A) / np.linalg.norm(H - A); up = np.array([0, 0, 1.0]) - ax * ax[2]; up /= np.linalg.norm(up); far = (m - A) @ ax; round_ = np.arctan2((m - A) @ np.cross(ax, up), (m - A) @ up) * .058; LONG = np.linalg.norm(H - A)
L = sample(pic, c.old)[:, :3].mean(1); L = np.where(hem, 1, np.clip((L / np.median(L[~hem])) ** .75, .55, 1.5))
yoke = np.where(arm, soft(.085, .083, far) * soft(NECK[2] - .128, NECK[2] - .124, p[:, 2]), soft(NECK[2] - .098, NECK[2] - .096, p[:, 2])); cuff = arm * soft(LONG - .055, LONG - .053, far); trim = np.clip(yoke + cuff + hem, 0, 1)
c.color = mix(np.tile(np.array([.15, .155, .285]), (len(p), 1)), [.52, .13, .72], trim) * L[:, None] * (.86 + .28 * fbm(p, .05))[:, None]; c.rough = .5 + .08 * trim + .22 * (fbm(p, .03, 3) - .5); c.relief(load('suit_normal'), 1.1) if (TEX / 'suit_normal.webp').exists() else None; c.bump[hem] = 0
c.h += hem * .0011 * np.cos(np.arctan2(p[:, 0], p[:, 1] + .02) * .17 / .0072 * 2 * np.pi) + cuff * .0008 * np.cos(far / .008 * 2 * np.pi)
edge = np.where(arm, np.minimum(np.abs(far - .084), np.abs(far - LONG + .054)), np.abs(p[:, 2] - NECK[2] + .097)); relief_lines(c, edge, .0032, .0009)
lines, ends, warm = [], [], []                                                                                # half a tree in centimetres above the hem: paths, each with a knot at its end
for tint, path in ((warm, [(.7, 0), (.7, 19), (3.7, 22), (3.7, 27)]), (lines, [(2.1, 0), (2.1, 12), (6.1, 16), (6.1, 23.5)]), (lines, [(4.1, 14), (4.1, 18.5)]), (lines, [(3.5, 0), (3.5, 6.5), (9.5, 12.5), (9.5, 21)]), (lines, [(6.5, 9.5), (6.5, 13)]),
                   (lines, [(9.5, 16), (12, 18.5), (12, 22.5)]), (warm, [(4.9, 0), (4.9, 2.5), (11.9, 9.5), (11.9, 14.5)]), (warm, [(8.4, 6), (12.6, 6)]), (lines, [(6.3, 0), (6.3, 1.2), (8, 2.9), (11, 2.9)])):
    for side in (1, -1):
        q = [(side * x / 100, CUT + .003 + z / 100) for x, z in path]; tint.extend(zip(q, q[1:])); ends.append(q[-1])
back = ~arm & ~hem & (n[:, 1] > .25); flat = p[:, [0, 2]]; far_ = lambda q, on: np.where(on, q, 9.0)
shine(c, far_(away(flat, lines), back), .0029, CYAN); shine(c, far_(away(flat, warm), back), .0029, VIOLET); shine(c, far_(dots(c, flat, ends, .0046), back), .0022, CYAN)
sl, se = [], []
for i, a in enumerate((-.011, 0, .011)):
    a2, b = a + .02, (.15, .162, .174)[i]; stop = (LONG - .075, LONG - .13, LONG - .1)[i]; c2 = b + .13
    sl += [((a, .092), (a, b)), ((a, b), (a2, b + .02)), ((a2, b + .02), (a2, c2)), ((a2, c2), (a, c2 + .02)), ((a, c2 + .02), (a, stop))]; se.append((a, stop))
shine(c, far_(away(np.stack([round_, far], 1), sl), arm), .0031, CYAN); shine(c, far_(dots(c, np.stack([round_, far], 1), se, .0046), arm), .0022, CYAN)
front = ~arm & ~hem & (n[:, 1] < -.2); f = np.stack([AX(p), p[:, 2]], 1); z = NECK[2] - .1; fl = [((.075, z), (.075, z - .02)), ((.075, z - .02), (.09, z - .035)), ((.087, z), (.087, z - .015)), ((.087, z - .015), (.112, z - .04)), ((.112, z - .04), (.14, z - .04))]; shine(c, far_(away(f, fl), front), .0026, CYAN, .8)
c.h += .00022 * noise(p, .0042, 12) + .00012 * noise(p, .0085, 13); wear(jacket, c.maps('jacket', 2.3, both=True))

# ---------------- trousers, top, gloves, straps
outfit = join('outfit', [trousers, top, gloves, *straps]); pack(outfit, list(range(3, 9))); c = Canvas(outfit, 1024); p, n, k = c.p, c.n, c.part; jeans, tops, hands, strap = k == 0, k == 1, k == 2, k > 2
L = sample(pic, c.old)[:, :3].mean(1); L = np.where(jeans, np.clip((L / np.median(L[jeans])) ** .55, .6, 1.35), 1); c.color[:] = [.37, .355, .47]; c.color[tops] = [.1, .08, .16]; c.color[hands] = [.06, .06, .085]; c.color[strap] = [.15, .13, .2]
side = np.sign(p[:, 0]); s_ = np.where(p[:, 0] > 0, 0, 1); ta, tb = BONE['thigh_l'], BONE['calf_l']; fa = BONE['foot_l']; t = np.clip((ta[2] - p[:, 2]) / (ta[2] - tb[2]), 0, 1)[:, None]; u = np.clip((tb[2] - p[:, 2]) / (tb[2] - fa[2]), 0, 1)[:, None]; leg = ta + (tb - ta) * t + (fa - tb) * u; m = p.copy(); m[:, 0] = AX(p); turn_ = np.degrees(np.arctan2(m[:, 0] - leg[:, 0], -(m[:, 1] - leg[:, 1]))); thick = np.hypot(m[:, 0] - leg[:, 0], m[:, 1] - leg[:, 1])
knee = jeans * soft(.082, .08, np.abs(p[:, 2] - KNEE - .005)) * soft(62, 60, np.abs(turn_)); c.color = mix(c.color, [.42, .16, .62], knee) * L[:, None] * (.88 + .24 * fbm(p, .06))[:, None]; c.rough = np.where(jeans, .72, np.where(tops, .6, .46)) + .2 * (fbm(p, .025, 5) - .5) - .22 * knee
b0 = c.bump.copy(); c.relief(load('suit_normal'), 1.2) if (TEX / 'suit_normal.webp').exists() else None; c.bump[~jeans] = 0
c.h += knee * .0011 * np.cos(p[:, 2] / .0135 * 2 * np.pi); relief_lines(c, np.where(jeans & (knee < .5), np.minimum(np.abs(np.abs(p[:, 2] - KNEE - .005) - .083) + 9 * (np.abs(turn_) > 64), 9), 9), .003, .0008)
shine(c, np.where(jeans & (p[:, 2] < PELVIS[2] - .03), np.abs(turn_ - 90) * np.pi / 180 * thick, 9), .003, CYAN, .8)
c.h += tops * .00045 * np.cos(p[:, 0] / .0065 * 2 * np.pi) * soft(NECK[2] - .16, NECK[2] - .17, p[:, 2] + .5 * AX(p)); shine(c, np.where(tops & (n[:, 1] < 0) & (above(p) < -.022), AX(p), 9), .0024, VIOLET); shine(c, np.where(tops, np.abs(above(p) + .009), 9), .0024, CYAN)
c.h += hands * .0004 * fbm(p, .003, 9) + jeans * (.0002 * noise(p, .0045, 14)); W = None
for s in 'lr':
    a, b = BONE[f'hand_{s}'], BONE[f'middle_01_{s}']; q = p - a; e = b - a; w = np.clip(q @ e / (e @ e), -.35, .8)[:, None]; d = np.linalg.norm(q - w * e, axis=1); on = hands & ((p[:, 0] > 0) == (s == 'l')); o = np.array([0, 0, 1.0]); o = o - e * (o @ e) / (e @ e); o /= np.linalg.norm(o); x = np.cross(e / np.linalg.norm(e), o); shine(c, np.where(on & (n @ o > .3) & (w[:, 0] < .79), np.abs(q @ x), 9), .0022, CYAN, .9)
c.h += np.isin(k, [3, 4, 5, 6]) * .0003 * np.cos(p[:, 2] / .004 * 2 * np.pi); buckle = (k == 3) & (AX(p) < .021) & (p[:, 1] < 0); c.color[buckle] = [.78, .76, .82]; c.metal[buckle] = 1; c.rough[buckle] = .3; c.h[buckle] = 0; shine(c, np.where(buckle, np.maximum(np.abs(AX(p)), np.abs(p[:, 2] - PELVIS[2] - .062)) - .004, 9), .003, CYAN)
c.color[k >= 7] = [.4, .13, .58]; shine(c, np.where(k == 8, np.abs(p[:, 2] - PELVIS[2] + .2), 9), .003, CYAN)
wear(outfit, c.maps('outfit', 3.0, both=True))

# ---------------- boots with luminous soles, visor, rings
gear = join('gear', [boots, visor, *rings]); pack(gear, list(range(1, 2 + len(rings)))); c = Canvas(gear, 1024); p, n, k = c.p, c.n, c.part; boot, vis = k == 0, k == 1
q = sample(load('boots'), c.old)[:, :3]; L = q.mean(1); c.color = mix(q * .5 + np.clip(L, 0, .5)[:, None] * [.3, .26, .62] + [.012, .01, .03], q, soft(.36, .5, L)); c.metal = boot * soft(.36, .5, L) * .9; c.rough = np.where(boot, .42 + .16 * (fbm(p, .02) - .5) - .1 * c.metal, .4); c.relief(load('boots_normal'), 1.0); c.bump[~boot] = 0
rubber = boot * soft(.034, .031, p[:, 2]); c.color = mix(c.color, [.05, .05, .075], rubber); c.rough = c.rough + (.75 - c.rough) * rubber; shine(c, np.where(boot & (np.abs(n[:, 2]) < .6), np.abs(p[:, 2] - .0215), 9), .0036, CYAN); x = AX(p) - BONE['foot_l'][0]; shine(c, np.where(boot & (n[:, 2] < -.6) & (p[:, 2] < .02), np.abs((p[:, 1] + np.abs(x) * .8) % .03 - .015), 9), .0032, CYAN, .9)
a = np.degrees(np.arctan2(p[:, 0], -(p[:, 1] - NECK[1] + .02))); z = p[:, 2] - EYE[2] - .074; lens = vis * soft(46, 45, np.abs(a)) * soft(.0148, .0136, np.abs(z) - .004 * soft(14, 30, np.abs(a))); g = np.clip(z / .03 + .5, 0, 1)[:, None]; c.color[vis] = [.05, .05, .075]; c.color = c.color + (np.array([.5, .1, .8]) * (1 - g) + np.array([.08, .6, .95]) * g - c.color) * lens[:, None]; c.metal = np.where(vis, .9 * lens, c.metal); c.rough = np.where(vis, .4 - .2 * lens, c.rough); shine(c, np.where(vis, np.abs(np.abs(z) - .0155 - .004 * soft(14, 30, np.abs(a))) + .003 * np.maximum(np.abs(a) - 45, 0), 9), .0018, CYAN)
q = np.stack([np.radians(a) * .1, z], 1); shine(c, np.where(vis, away(q, [((.03, .006), (.064, .006)), ((.03, .0005), (.052, .0005)), ((.03, -.005), (.07, -.005))]), 9), .0014, CYAN, .4)
c.color[k > 1] = [1, .8, .45]; c.metal[k > 1] = 1; c.rough[k > 1] = .27
wear(gear, c.maps('gear', 3.0, both=True))

# ---------------- skin: pores, a little blush, shaved scalp, luminous lines on cheekbones and temples
join('skin', [skin]); pack(skin); c = Canvas(skin, 2048); p = c.p; t = np.arctan2(AX(p), -(p[:, 1] - NECK[1])); deg = np.degrees(t); U = np.stack([t * .085, p[:, 2] - EYE[2]], 1); V = U[:, 1]; head = p[:, 2] > NECK[2]; q = sample(load('skin'), c.old)[:, :3]
line = np.interp(p[:, 1], [-.125, -.1, -.085, -.072, -.058, -.045, -.03, -.018, 0, .018, .035, .06, .1], [.079, .071, .057, .032, .011, -.012, -.012, .0, .004, -.02, -.055, -.076, -.08]); hairy = head * soft(-.006, .009, V - line + .012 * (fbm(p, .006, 4) - .5))
e = np.empty(len(skin.data.vertices), 'f'); skin.data.attributes['ear'].data.foreach_get('value', e); hairy *= 1 - soft(.15, .6, c.at(e[:, None])[:, 0]); ear = np.minimum(np.linalg.norm(p - TIP[1], axis=1), np.linalg.norm(p - TIP[-1], axis=1))
grey = q.mean(1, keepdims=True); base = np.where(hairy[:, None] > .02, np.array([.9, .72, .64]), q); base = mix(base, q, 1 - np.clip(hairy * 3, 0, 1)); tone = mix(base, base * [.98, .93, .98] + [.015, .015, .03], np.ones(len(p)))
spot = lambda x, v, rx, rv: np.exp(-((AX(p) - x) / rx) ** 2 - ((V - v) / rv) ** 2) * head * (p[:, 1] < 0)
tone = mix(tone, [.86, .4, .42], .26 * spot(.046, -.036, .017, .013) + .12 * spot(0, -.045, .011, .01)); tone = mix(tone, [.86, .42, .46], .35 * soft(.05, .005, ear) * head); tone = mix(tone, [.3, .1, .42], .62 * spot(EYE[0] + .003, .0075, .017, .0065) + .3 * spot(EYE[0] + .012, -.003, .01, .008))
lips = head * soft(.09, .2, q[:, 0] - q[:, 1] - .16) * (AX(p) < .03) * (V < -.052) * (V > -.092) * (p[:, 1] < EYE[1] - .0); tone = mix(tone, [.66, .22, .36], .55 * lips)
right = p[:, 0] < .02; stub = soft(.3, .7, noise(p * [1.5, .8, .6], .0009, 11)); tone = mix(tone, [.15, .06, .29], hairy ** 1.5 * np.where(right, .66 + .24 * stub, .94))
c.color = tone * (.955 + .09 * fbm(p, .004, 6))[:, None]; c.rough = np.where(head, .47 - .06 * spot(0, .02, .03, .05) - .05 * spot(0, -.03, .012, .03), .52) + .1 * (fbm(p, .002, 8) - .5) - .16 * lips + .28 * hairy
c.h += (1 - .7 * lips) * (.00009 * noise(p, .0011, 1) + .00006 * noise(p, .0023, 2)) + hairy * .0003 * stub
marks = [((.031, -.031), (.048, -.026)), ((.048, -.026), (.079, -.007)), ((.044, -.0335), (.055, -.0295)), ((.055, -.0295), (.071, -.0185)), ((.043, .021), (.054, .025)), ((.054, .025), (.062, .04)), ((.054, .014), (.066, .017)), ((.066, .017), (.074, .031))]; face = np.where(head & (p[:, 1] < NECK[1] + .03) & (ear > .03), 1, 0) > 0
shine(c, np.where(face, away(U, marks), 9), .0011, CYAN, .9); shine(c, np.where(face, dots(c, U, [(.044, -.0335), (.062, .042), (.074, .033)], .0019), 9), .001, CYAN); shine(c, np.where(face, np.linalg.norm((U - [.0185, -.0335]) * [1, .55], axis=1), 9), .0013, CYAN)
razor = [((.074, .031), (.09, .047)), ((.09, .047), (.15, .047)), ((.15, .047), (.165, .032)), ((.062, .04), (.077, .057)), ((.077, .057), (.135, .057))]; shine(c, np.where(head & right & (p[:, 0] < 0) & (ear > .02), away(U, razor), 9), .0013, CYAN, .8)
wear(skin, c.maps('skin', 2.2, half=True))

# ---------------- eyes, hair, brows, lashes, teeth
a = load('eyes')[..., :3].astype(float); h, w = a.shape[:2]; Y, X = np.mgrid[:h, :w]; X, Y = (X + .5) / w, (Y + .5) / h; r = np.minimum(np.hypot(X - .7057, Y - .7043), np.hypot(X - .2929, Y - .2986)); L = a.mean(-1); iris = soft(.1165, .108, r) * soft(.031, .037, r); g = np.clip((L - .12) / .42, 0, 1); tint = (np.array([.02, .42, .5]) * (1 - g[..., None]) + np.array([.35, 1, .95]) * g[..., None]) * (1 - .55 * soft(.085, .113, r))[..., None]
a = a * .86 + (tint - a * .86) * iris[..., None]; e = np.array([.05, .9, 1]) * (iris * (.35 + .65 * g) * soft(.114, .09, r))[..., None]; two = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4; wear(eyes, material('eyes', two(a), emit=two(e), glow=1.6, rough=.12))
a = load('hair').astype(float); h, w = a.shape[:2]; L = a[..., :3].mean(-1); on = a[..., 3] > .3; row = np.array([L[y][on[y]].mean() if on[y].sum() > 20 else .4 for y in range(h)])[:, None]; L = np.clip(L / row, .25, 2.2) ** 1.25; t = soft(.93, .42, np.mgrid[:h, :w][0] / h + .1 * (noise(np.stack([np.mgrid[:h, :w][1].ravel() / w * 30, np.zeros(h * w), np.zeros(h * w)], 1), 1.0).reshape(h, w) - .5))[..., None]
root_, mid_, tip_ = np.array([.37, .08, .66]), np.array([.5, .13, .84]), np.array([.08, .78, .98]); g = np.where(t < .5, root_ + (mid_ - root_) * t * 2, mid_ + (tip_ - mid_) * (t * 2 - 1)); rgb = np.clip(g * L[..., None], 0, 1); e = tip_ * (soft(.5, .98, t) * np.clip(L[..., None], 0, 1.5) * .62)
wear(hair, material('hair', np.dstack([rgb, a[..., 3]]), load('hair_normal')[..., :3].astype(float), emit=np.clip(e, 0, 1), glow=1.5, both=True, alpha=.38, rough=.42))
a = load('brows').astype(float); wear(ob('brows'), material('brows', np.dstack([np.full(a.shape[:2], v) for v in (.17, .07, .27)] + [np.clip(a[..., 3] * 1.15, 0, 1)]), alpha='BLEND', rough=.7, both=True)); a = load('lashes').astype(float); wear(ob('lashes'), material('lashes', np.dstack([np.full(a.shape[:2], .02)] * 3 + [a[..., 3]]), alpha='BLEND', rough=.6, both=True)); a = load('teeth')[..., :3].astype(float); wear(ob('teeth'), material('teeth', a, rough=.3))

# ================================================================ file
for o in [o for o in D.objects if o.type == 'MESH']:
    me = o.data
    for l in [l for l in me.uv_layers if l.name == 'old']: me.uv_layers.remove(l)
    for a in ('part', 'ear', 'sharp_edge', 'sharp_face'):
        if a in me.attributes: me.attributes.remove(me.attributes[a])
    if o.parent is None: o.parent = rig
    if not any(m.type == 'ARMATURE' for m in o.modifiers): o.modifiers.new('Armature', 'ARMATURE').object = rig
    me.calc_loop_triangles(); print(o.name, len(me.loop_triangles))
bpy.ops.export_scene.gltf(filepath=str(WORK / 'elfe_raw.glb'), export_yup=True, export_extras=True, export_attributes=True, export_animations=False, export_morph=True, export_morph_normal=False, export_image_format='WEBP', export_image_quality=88)
