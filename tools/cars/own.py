"""
Step 0: the vehicles that this game has built itself, as raw files for sheet.py and build.mjs. Only Blender, nothing from anywhere else.

  blender --background --factory-startup --python tools/cars/own.py -- <raw> <pictures> [name ...]

Places are written as in the game: x to the side, y up, z to the front, in metres. Paint is green on the sheet, sheet.py knows it by that.
"""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Matrix, Vector
from pathlib import Path

argv = sys.argv[sys.argv.index('--') + 1:]; RAW, PICS, ONLY = Path(argv[0]), Path(argv[1]), argv[2:]
SIZE = 1024
V = lambda p: Vector((p[0], -p[2], p[1]))
# name: colour on the sheet, colour in the pictures and on what stands at the kerb, metal, rough. The game darkens all but the paint.
MATS = {
    'paint': ((0.03, 0.62, 0.03), (0.03, 0.62, 0.03), 0.5, 0.28), 'dark': ((0.17, 0.175, 0.2), (0.035, 0.037, 0.045), 0.2, 0.55), 'trim': ((0.13, 0.13, 0.15), (0.012, 0.012, 0.016), 0.1, 0.6),
    'metal': ((0.85, 0.86, 0.9), (0.42, 0.43, 0.46), 1, 0.25), 'glass': ((0.004, 0.005, 0.008), (0.004, 0.005, 0.008), 0.6, 0.06), 'light': ((0.06, 0.42, 1.0), (0.06, 0.42, 1.0), 0, 0.4),
    'orange': ((1.0, 0.36, 0.05), (0.85, 0.2, 0.02), 0, 0.5), 'white': ((0.97, 0.97, 0.97), (0.8, 0.8, 0.8), 0, 0.45), 'seat': ((0.42, 0.22, 0.15), (0.075, 0.035, 0.022), 0, 0.75), 'red': ((0.9, 0.03, 0.03), (0.5, 0.012, 0.012), 0, 0.4),
}
PARTS, SEAMS, LOOK, KERB = [], [], {}, []


def material(name, show, hue):
    m = bpy.data.materials.new(name); n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; sheet, own, metal, rough = MATS[name]; c = own if show or KERB else sheet
    c = hue if show and name == 'paint' else c; b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if name == 'light': b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = 4 if show else 0
    if name != 'paint' or not SEAMS: b.inputs['Base Color'].default_value = (*c, 1); m['out'] = ''; m['flat'] = c; return m
    # the gaps between doors and lids: (axis, at, from, to on the two other axes in turn), axes as in Blender
    at = n.new('ShaderNodeNewGeometry'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(at.outputs['Position'], sep.inputs[0]); total = None
    def calc(op, a, b_=None, c_=None):
        k = n.new('ShaderNodeMath'); k.operation = op
        for i, v in enumerate((a, b_, c_)):
            if v is None: continue
            if isinstance(v, (int, float)): k.inputs[i].default_value = v
            else: l.new(v, k.inputs[i])
        return k.outputs[0]
    for axis, where, box in SEAMS:
        one = calc('LESS_THAN', calc('ABSOLUTE', calc('SUBTRACT', sep.outputs[axis], where)), 0.007)
        for a, lo, hi in box: one = calc('MULTIPLY', one, calc('MULTIPLY', calc('GREATER_THAN', sep.outputs[a], lo), calc('LESS_THAN', sep.outputs[a], hi)))
        total = one if total is None else calc('MAXIMUM', total, one)
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; l.new(total, mix.inputs['Factor']); mix.inputs[6].default_value = (*c, 1); mix.inputs[7].default_value = (*[v * 0.12 for v in c], 1)
    l.new(mix.outputs[2], b.inputs['Base Color']); mix.name = 'OUT'; m['out'] = 'OUT'; return m


def seam(axis, at, **box):
    """A gap at x, y or z; the box says where on the other two axes, in places of the game."""
    to = {'x': (0, 1), 'y': (2, 1), 'z': (1, -1)}; a, s = to[axis]
    SEAMS.append((a, at * s, [(to[k][0], min(v[0] * to[k][1], v[1] * to[k][1]), max(v[0] * to[k][1], v[1] * to[k][1])) for k, v in box.items()]))


def done(bm, mat, smooth=38, name='part'):
    me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for m in (mat if isinstance(mat, (list, tuple)) else [mat]): me.materials.append(LOOK[m])
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(smooth)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); PARTS.append(o); return o


def hull(cuts, look, mats, level=2, crease=None, ends=0.0, inset=0.022, deep=0.012):
    """Skin over a row of cuts, soft like a real body. A cut is z and then points (half width, height, further ahead) from the floor to the roof, the first and the last one in the middle."""
    bm = bmesh.new(); rows = []; n = len(cuts[0][1])
    for z, ring in cuts:
        row = {}
        for k, p in enumerate(ring):
            w, h, d = (*p, 0)[:3]
            for s in (1, -1): row[k, s] = row[k, 1] if s < 0 and w == 0 else bm.verts.new(V((w * s, h, z + d)))
        rows.append(row)
    glass = []
    def face(vs, what):
        vs = [v for i, v in enumerate(vs) if v not in vs[:i]]
        if len(vs) < 3: return
        f = bm.faces.new(vs); f.material_index = mats.index(what)
        if what in ('glass', 'light'): glass.append(f)
    for s in range(len(rows) - 1):
        for k in range(n - 1):
            for d in (1, -1): face([rows[s][k, d], rows[s][k + 1, d], rows[s + 1][k + 1, d], rows[s + 1][k, d]], look(k, s))
    for r, tag in ((rows[0], 'front'), (rows[-1], 'back')):
        for k in range(n - 1): face([r[k, -1], r[k, 1], r[k + 1, 1], r[k + 1, -1]], look(k, tag))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    layer = bm.edges.layers.float.new('crease_edge')
    for row_a, row_b in zip(rows, rows[1:]):
        for k, v in (crease or {}).items():
            for d in (1, -1):
                e = bm.edges.get((row_a[k, d], row_b[k, d]))
                if e: e[layer] = v
    if ends:
        for r in (rows[0], rows[-1]):
            for k in range(n - 1):
                for d in (1, -1):
                    e = bm.edges.get((r[k, d], r[k + 1, d])) if r[k, d] != r[k + 1, d] else None
                    if e: e[layer] = ends
    if glass and inset:
        out = bmesh.ops.inset_region(bm, faces=glass, thickness=inset, depth=-deep, use_even_offset=True)
        for f in out['faces']: f.material_index = mats.index('trim')
        for f in glass:
            for e in f.edges: e[layer] = max(e[layer], 0.75)
        for f in out['faces']:
            for e in f.edges: e[layer] = max(e[layer], 0.6)
    o = done(bm, mats, 45, 'hull'); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = level
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; return o


def box(at, size, mat, bevel=0.02, tilt=0.0, turn=0.0, seg=2, both=False, top=1.0):
    for s in ((1, -1) if both else (1,)):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: k = top if v.co.z > 0 else 1; v.co = Vector((v.co.x * size[0] * k, v.co.y * size[2] * k, v.co.z * size[1]))
        if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.45), segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        bm.transform(Matrix.Translation(V((at[0] * s, at[1], at[2]))) @ Matrix.Rotation(turn * s, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')); done(bm, mat)


def lathe(at, way, line, mat, sides=20, both=False):
    """Turned round an axis: `line` is (radius, metres along the way). A list of materials gives each ring its own."""
    for s in ((1, -1) if both else (1,)):
        bm = bmesh.new(); names = list(dict.fromkeys(mat)) if isinstance(mat, list) else [mat]; q = Vector((0, 0, 1)).rotation_difference(V((way[0] * s, way[1], way[2])).normalized()).to_matrix().to_4x4(); rings = []
        for r, a in line: rings.append([bm.verts.new((0, 0, a))] if r == 0 else [bm.verts.new((math.cos(i / sides * math.tau) * r, math.sin(i / sides * math.tau) * r, a)) for i in range(sides)])
        for i, (p, r) in enumerate(zip(rings, rings[1:])):
            for k in range(sides):
                vs = list(dict.fromkeys([p[k % len(p)], p[(k + 1) % len(p)], r[(k + 1) % len(r)], r[k % len(r)]]))
                if len(vs) > 2: bm.faces.new(vs).material_index = names.index(mat[i]) if isinstance(mat, list) else 0
        bm.transform(Matrix.Translation(V((at[0] * s, at[1], at[2]))) @ q); done(bm, names, 32)


def tube(points, r, mat, both=False, sides=10, ribs=0):
    for s in ((1, -1) if both else (1,)):
        c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = max(1, sides // 4 - 1); c.use_fill_caps = True; c.resolution_u = 6; sp = c.splines.new('NURBS' if len(points) > 2 else 'POLY'); sp.points.add(len(points) - 1)
        for p, v in zip(sp.points, points): p.co = (*V((v[0] * s, v[1], v[2])), 1)
        if len(points) > 2: sp.use_endpoint_u = True; sp.order_u = 3
        o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); done(bm, mat, 60)


def arch(z, r, x):
    """The hollow for a turbine: the game puts its light there."""
    lathe((x - 0.16, r, z), (1, 0, 0), [(0, 0.166), (r * 0.98, 0.166), (r * 1.02, 0.176), (r * 1.13, 0.18), (r * 1.16, 0.1), (r * 1.16, -0.05)], ['trim', 'dark', 'metal', 'dark', 'dark'], 28, both=True)


def pappe():
    """A small car made of cardboard, as people here once waited for: round eyes, small fins, and far too much chrome."""
    ring = lambda w, a, b, c, e=1.0: [(0, a), (w * 0.72, a), (w * 0.96, a + 0.09), (w, (a + b) / 2), (w * 0.985, b - 0.05), (w * 0.86 * e, b + 0.02), (0, c)]
    for z, y in ((0.62, (0.25, 0.86)), (-0.42, (0.25, 0.86))): seam('z', z, y=y)
    seam('y', 0.27, z=(-0.42, 0.62)); seam('z', 0.95, y=(0.84, 1), x=(-0.62, 0.62)); seam('z', -1.32, y=(0.8, 1), x=(-0.6, 0.6)); seam('x', 0.62, z=(0.95, 1.7), y=(0.76, 1)); seam('x', -0.62, z=(0.95, 1.7), y=(0.76, 1))
    hull([(1.76, ring(0.66, 0.27, 0.66, 0.7)), (1.66, ring(0.75, 0.22, 0.76, 0.81)), (1.1, ring(0.79, 0.19, 0.83, 0.89)), (0.3, ring(0.8, 0.18, 0.85, 0.9)), (-0.8, ring(0.8, 0.18, 0.86, 0.9)), (-1.5, ring(0.79, 0.21, 0.88, 0.86, 1.06)), (-1.72, ring(0.75, 0.26, 0.87, 0.81, 1.08)), (-1.8, ring(0.7, 0.3, 0.8, 0.75, 1.05))],
         lambda k, s: 'dark' if k == 0 else 'paint', ['paint', 'dark'], crease={4: 0.35, 5: 0.45}, ends=0.3)
    top = lambda lean, w=1.0: [(0, 0.8), (0.72 * w, 0.8), (0.71 * w, 0.88), (0.59 * w, 1.33, lean), (0.5 * w, 1.41, lean * 1.15), (0, 1.45, lean * 1.2)]
    hull([(0.84, top(-0.42)), (0.74, top(-0.39, 1.02)), (0.12, top(0, 1.03)), (0.04, top(0, 1.03)), (-0.72, top(0.02, 1.02)), (-0.8, top(0.03, 1.02)), (-1.16, top(0.18, 1)), (-1.26, top(0.21, 0.97))],
         lambda k, s: 'glass' if k == 2 and s in ('front', 'back', 1, 3, 5) else 'paint', ['paint', 'glass', 'trim'], crease={2: 0.5, 3: 0.4})
    # face
    lathe((0.53, 0.62, 1.66), (0, 0, 1), [(0.15, -0.06), (0.158, 0.09), (0.15, 0.115), (0.128, 0.115), (0.12, 0.08), (0.06, 0.1), (0, 0.105)], ['paint', 'metal', 'metal', 'metal', 'white', 'white'], 24, both=True)
    box((0, 0.6, 1.745), (0.7, 0.2, 0.06), 'metal', 0.03); box((0, 0.6, 1.772), (0.63, 0.14, 0.03), 'trim', 0.01)
    for y in (0.555, 0.6, 0.645): box((0, y, 1.785), (0.61, 0.014, 0.03), 'metal', 0.004)
    for z, s in ((1.8, 1), (-1.84, -1)):
        box((0, 0.36, z), (1.46, 0.1, 0.09), 'metal', 0.04); box((0.42, 0.37, z + 0.045 * s), (0.07, 0.17, 0.05), 'metal', 0.02, both=True)
    box((0.735, 0.4, 1.62), (0.09, 0.09, 0.4), 'metal', 0.035, both=True); box((0.755, 0.4, -1.66), (0.09, 0.09, 0.4), 'metal', 0.035, both=True)
    # small fins with upright lamps
    box((0.7, 0.86, -1.5), (0.07, 0.13, 0.62), 'paint', 0.03, tilt=0.06, both=True); box((0.7, 0.71, -1.79), (0.1, 0.28, 0.07), 'metal', 0.03, both=True); box((0.7, 0.71, -1.82), (0.065, 0.23, 0.04), 'red', 0.015, both=True)
    box((0, 0.7, -1.815), (0.5, 0.09, 0.03), 'metal', 0.012)
    # belt, handles, mirrors, wipers
    tube([(0.793, 0.66, 1.4), (0.818, 0.67, 0.4), (0.818, 0.68, -0.8), (0.79, 0.69, -1.6)], 0.011, 'metal', both=True, sides=8)
    box((0.815, 0.75, -0.26), (0.03, 0.025, 0.14), 'metal', 0.01, both=True); box((0.86, 0.95, 0.62), (0.13, 0.1, 0.05), 'metal', 0.03, both=True); tube([(0.7, 0.86, 0.66), (0.8, 0.92, 0.63)], 0.012, 'metal', both=True)
    tube([(0.12, 0.865, 0.96), (0.38, 1.05, 0.79)], 0.008, 'trim'); tube([(-0.3, 0.865, 0.95), (-0.04, 1.06, 0.8)], 0.008, 'trim')
    # what a holiday at the lake takes: a rack, two cases and a rolled tent
    for x in (0.42, -0.42): tube([(x, 1.5, 0.05), (x, 1.5, -0.78)], 0.014, 'metal')
    for z in (0.02, -0.25, -0.5, -0.75): tube([(-0.48, 1.49, z), (0.48, 1.49, z)], 0.012, 'metal'); tube([(0.48, 1.49, z), (0.5, 1.37, z)], 0.011, 'metal', both=True)
    box((-0.17, 1.6, -0.12), (0.5, 0.17, 0.34), 'seat', 0.035); box((-0.17, 1.6, -0.12), (0.06, 0.18, 0.35), 'metal', 0.01); box((0.05, 1.59, -0.52), (0.66, 0.15, 0.32), 'orange', 0.035)
    lathe((0.24, 1.6, 0.03), (0, 0, -1), [(0, 0), (0.085, 0), (0.09, 0.02), (0.09, 0.3), (0.085, 0.32), (0, 0.32)], 'white', 14)
    arch(1.06, 0.3, 0.8); arch(-1.08, 0.3, 0.8)
    box((0, 0.17, 0), (1.05, 0.12, 2.9), 'dark', 0.04); lathe((0.4, 0.24, -1.72), (0, 0, -1), [(0.045, 0), (0.05, 0.16), (0.036, 0.16), (0.03, 0.06), (0, 0.06)], ['metal', 'metal', 'trim', 'trim'], 12, both=True)


def besen():
    """Sweeps whatever lies about, preferably under the carpet: a cabin of glass, two brushes in front, a trunk on the roof and a big belly behind."""
    c = lambda w, lo, hi, d=0.0: [(0, lo), (w * 0.8, lo), (w * 0.98, lo + 0.12), (w, 0.86), (w * 0.985, 1.02), (w * 0.9, hi - 0.14, -d), (w * 0.72, hi, -d * 1.15), (0, hi + 0.05, -d * 1.2)]
    seam('z', 0.98, y=(0.35, 2.02)); seam('y', 0.38, z=(0.98, 1.9)); seam('z', -0.62, y=(0.5, 2.3), x=(0.5, 2)); seam('z', -0.62, y=(0.5, 2.3), x=(-2, -0.5)); seam('y', 1.12, z=(-2.4, 0.45)); seam('z', -1.5, y=(0.5, 1.12))
    hull([(2.16, c(0.8, 0.42, 1.98, 0.42)), (2.0, c(0.9, 0.34, 2.06, 0.4)), (1.9, c(0.93, 0.3, 2.08, 0.36)), (1.0, c(0.96, 0.27, 2.12)), (0.88, c(0.96, 0.27, 2.12)), (0.62, c(0.94, 0.27, 2.1))],
         lambda k, s: 'glass' if k == 4 and s in ('front', 2, 'back') else 'glass' if k == 3 and s == 'front' else 'dark' if k == 0 else 'paint', ['paint', 'glass', 'trim', 'dark'], crease={3: 0.3, 5: 0.3}, inset=0.03)
    b = lambda w, lo, hi: [(0, lo), (w * 0.84, lo), (w, lo + 0.1), (w, 1.12), (w, 1.75), (w * 0.86, hi - 0.06), (w * 0.6, hi), (0, hi + 0.03)]
    hull([(0.5, b(0.94, 0.42, 2.18)), (0.4, b(0.99, 0.38, 2.26)), (-0.6, b(1.0, 0.36, 2.3)), (-1.9, b(1.0, 0.38, 2.26)), (-2.18, b(0.97, 0.5, 2.12)), (-2.3, b(0.9, 0.64, 1.94))], lambda k, s: 'dark' if k == 0 else 'paint', ['paint', 'dark'], crease={2: 0.4, 5: 0.35}, ends=0.35)
    # ribs on the belly, the flap behind with stripes that warn
    for z in (0.15, -0.2, -0.95, -1.25, -1.8): box((1.005, 1.5, z), (0.04, 0.62, 0.05), 'paint', 0.015, both=True)
    box((0, 1.28, -2.3), (1.5, 0.94, 0.07), 'dark', 0.05); box((0, 1.5, -2.35), (1.2, 0.3, 0.03), 'trim', 0.02)
    for i in range(8): box((-0.63 + i * 0.18, 1.0, -2.35), (0.085, 0.26, 0.022), 'orange' if i % 2 else 'white', 0.004, turn=0)
    for x in (1, -1): tube([(x * 0.62, 0.62, -2.34), (x * 0.62, 1.0, -2.42), (x * 0.62, 1.68, -2.36)], 0.028, 'metal')
    box((0, 0.42, -2.26), (1.8, 0.2, 0.18), 'dark', 0.05)
    # brushes on arms, and the mouth between them
    for s in (1, -1):
        at = (0.66 * s, 0.0, 2.08); lathe((at[0], 0.05, at[2]), (0.12 * s, 1, 0.16), [(0.46, -0.07), (0.44, 0.03), (0.3, 0.14), (0.27, 0.19), (0.12, 0.21), (0.1, 0.33), (0, 0.34)], ['orange', 'orange', 'metal', 'dark', 'dark', 'metal'], 32)
        for i in range(16): a = i / 16 * math.tau; tube([(at[0] + math.cos(a) * 0.3, 0.17, at[2] + math.sin(a) * 0.3), (at[0] + math.cos(a + 0.35) * 0.48, 0.0, at[2] + math.sin(a + 0.35) * 0.48)], 0.02, 'orange' if i % 2 else 'dark', sides=5)
        tube([(at[0], 0.36, at[2]), (at[0] * 0.95, 0.5, 1.95), (0.5 * s, 0.46, 1.7)], 0.045, 'metal'); box((0.86 * s, 0.98, 1.98), (0.1, 0.12, 0.1), 'dark', 0.03)
    box((0, 0.24, 1.6), (1.0, 0.18, 0.5), 'dark', 0.06); box((0, 0.16, 1.84), (0.86, 0.07, 0.08), 'trim', 0.02)
    # the trunk
    path = [(0.55, 2.2, -1.2), (0.55, 2.5, -1.1), (0.55, 2.6, -0.5), (0.55, 2.52, 0.3), (0.55, 2.3, 0.5), (0.9, 2.2, 0.62), (1.02, 1.7, 0.6), (1.02, 0.9, 0.58), (0.9, 0.3, 0.72)]
    tube(path, 0.105, 'dark', sides=14)
    cv = [V(p) for p in path]; far = [0]
    for a, b_ in zip(cv, cv[1:]): far.append(far[-1] + (b_ - a).length)
    for i in range(1, 6): lathe((0.55, 2.575 - abs(i - 3) * 0.012, -1.0 + i * 0.22), (0, 0, 1), [(0.1, -0.02), (0.122, -0.015), (0.122, 0.015), (0.1, 0.02)], 'metal', 16)
    lathe((0.55, 2.2, -1.2), (0, 1, 0), [(0.19, 0), (0.19, 0.09), (0.13, 0.12), (0.1, 0.12)], 'metal', 18)
    for y in (1.1, 1.5): lathe((1.03, y, 0.59), (0, 1, 0), [(0.1, -0.03), (0.122, -0.02), (0.122, 0.02), (0.1, 0.03)], 'metal', 16)
    # roof: bar for the lamps, exhaust, mirrors like ears
    box((0, 2.16, 1.2), (1.3, 0.06, 0.3), 'dark', 0.02); lathe((-0.6, 2.25, -0.3), (0, 1, 0), [(0.075, 0), (0.075, 0.34), (0.055, 0.34), (0.05, 0.2), (0, 0.2)], ['metal', 'metal', 'trim', 'trim'], 14)
    box((-0.25, 2.34, -1.2), (0.7, 0.12, 0.9), 'dark', 0.04)
    for i in range(6): box((-0.25, 2.41, -1.52 + i * 0.13), (0.6, 0.02, 0.05), 'metal', 0.006)
    tube([(0.88, 1.95, 1.75), (1.02, 1.95, 1.95), (1.06, 1.85, 1.98)], 0.018, 'metal', both=True); box((1.05, 1.68, 1.99), (0.06, 0.34, 0.17), 'dark', 0.03, both=True)
    tube([(0.985, 0.6, 1.14), (1.02, 0.6, 1.14), (1.02, 1.6, 1.08), (0.96, 1.6, 1.08)], 0.016, 'metal', both=True); box((0.98, 0.95, 1.12), (0.03, 0.03, 0.13), 'metal', 0.01, both=True)
    box((0.97, 0.3, 0.9), (0.14, 0.05, 0.42), 'metal', 0.015, both=True); box((0, 0.3, -0.6), (1.4, 0.2, 3.2), 'dark', 0.05)
    arch(-1.42, 0.4, 0.98)


def stimme():
    """The voice of the people, as far as it can be hired: a stage on a lorry, with a lectern, far too many microphones and four horns."""
    c = lambda w, lo, hi, d=0.0: [(0, lo), (w * 0.84, lo), (w * 0.98, lo + 0.1), (w, 0.9), (w * 0.985, 1.08), (w * 0.88, hi - 0.12, -d), (w * 0.7, hi, -d * 1.1), (0, hi + 0.04, -d * 1.12)]
    seam('z', 1.02, y=(0.3, 1.86)); seam('z', 1.86, y=(0.3, 1.02)); seam('y', 0.36, z=(1.02, 1.86)); seam('y', 0.94, x=(-0.8, 0.8), z=(2.2, 3))
    hull([(2.66, c(0.86, 0.34, 1.86, 0.62)), (2.5, c(0.96, 0.25, 1.94, 0.58)), (2.3, c(1.0, 0.22, 1.98, 0.5)), (1.9, c(1.02, 0.2, 2.02, 0.24)), (1.08, c(1.03, 0.2, 2.06)), (0.96, c(1.03, 0.2, 2.06)), (0.72, c(1.0, 0.22, 2.03))],
         lambda k, s: 'glass' if k == 4 and s in ('front', 3, 'back') else 'dark' if k == 0 else 'paint', ['paint', 'glass', 'trim', 'dark'], crease={3: 0.35, 5: 0.35}, inset=0.03)
    box((0, 0.68, 2.6), (1.25, 0.2, 0.1), 'dark', 0.04)
    for i in range(3): box((0, 0.62 + i * 0.055, 2.655), (1.12, 0.018, 0.03), 'metal', 0.005)
    box((0, 0.36, 2.56), (1.86, 0.17, 0.22), 'dark', 0.06); box((0.8, 0.79, 2.44), (0.3, 0.17, 0.2), 'trim', 0.05, both=True)
    # the stage: skirts with a screen, floor, rail
    box((0, 0.55, -1.0), (2.0, 0.66, 3.3), 'paint', 0.06); box((0, 0.9, -1.0), (2.1, 0.07, 3.36), 'metal', 0.02); box((0, 0.945, -1.0), (1.92, 0.03, 3.2), 'seat', 0.006)
    for z in (0.55, -0.0, -1.0, -2.0, -2.56): tube([(0.98, 0.93, z), (0.98, 1.42, z)], 0.018, 'metal', both=True)
    for y in (1.42, 1.18): tube([(0.98, y, 0.55), (0.98, y, -2.56)], 0.018 if y > 1.3 else 0.01, 'metal', both=True)
    # lectern: a wedge with a glowing edge, and nine microphones for one answer
    hull([(-0.62, [(0, 0.95), (0.26, 0.95), (0.3, 1.3), (0.4, 1.86, 0.1), (0, 1.88, 0.1)]), (-0.98, [(0, 0.95), (0.24, 0.95), (0.27, 1.3), (0.38, 2.0, 0.02), (0, 2.02, 0.02)])], lambda k, s: 'white' if k == 3 else 'dark', ['dark', 'white'], level=1, crease={1: 0.9, 3: 0.9}, ends=0.9)
    box((0, 1.52, -0.55), (0.34, 0.34, 0.03), 'light', 0.03, tilt=-0.17)
    for i in range(9): x = (i - 4) * 0.072; h = 2.24 + (i * 37 % 5) * 0.025; tube([(x * 0.8, 1.93, -0.72), (x, 2.08, -0.72), (x * 1.25, h, -0.86)], 0.009, 'metal', sides=4); lathe((x * 1.25, h - 0.01, -0.86), (x * 0.4, 0.55, -1), [(0, -0.03), (0.034, 0.02), (0.03, 0.07), (0, 0.085)], ['dark', ('orange', 'red', 'white')[i % 3], 'trim'], 7)
    # towers of loudspeakers at the back
    for s in (1, -1):
        for j, h in enumerate((0.72, 0.6)):
            y = 0.96 + (0.36 if j == 0 else 1.03); box((0.64 * s, y, -2.12), (0.6, h, 0.62), 'dark', 0.03, seg=1)
            for z, d in ((-1.8, 1), (-2.44, -1)): lathe((0.64 * s, y, z), (0, 0, d), [(0.24, 0), (0.24, 0.03), (0.2, 0.03), (0.08, -0.03), (0, 0.02)], ['metal', 'metal', 'trim', 'metal'], 16)
            lathe((0.94 * s, y, -2.12), (s, 0, 0), [(0.22, 0), (0.22, 0.025), (0.185, 0.025), (0.075, -0.02), (0, 0.02)], ['metal', 'metal', 'trim', 'metal'], 16)
    # the arch over the stage, with horns into all directions
    tube([(0.94, 0.95, -1.5), (0.94, 2.3, -1.5)], 0.035, 'metal', both=True); box((0, 2.32, -1.5), (1.98, 0.09, 0.14), 'metal', 0.02); tube([(0.94, 1.7, -1.5), (0.94, 2.28, -1.05), (0.9, 2.28, -1.0)], 0.022, 'metal', both=True)
    # few edges, and they stay round: build.mjs would crumple finer ones
    horn = [(0.075, -0.18), (0.075, -0.02), (0.05, 0.02), (0.11, 0.26), (0.235, 0.41), (0.09, 0.22), (0, 0.12)]; skin = ['dark', 'metal', 'white', 'white', 'orange', 'trim']
    for x, z, w in ((0.5, -1.5, (0.32, 0.03, 1)), (0.5, -1.5, (0.5, 0.03, -1))): lathe((x, 2.53, z + w[2] * 0.1), w, horn, skin, 14, both=True)
    box((0.5, 2.44, -1.5), (0.1, 0.18, 0.1), 'dark', 0.02, both=True)
    lathe((0, 2.04, 1.3), (0, 0, 1), horn, skin, 14); box((0, 2.06, 1.2), (0.5, 0.06, 0.4), 'dark', 0.02)
    # steps, mirrors, boxes below
    for i in range(2): box((0, 0.24 + i * 0.2, -2.82 + i * 0.06), (0.8, 0.05, 0.22), 'metal', 0.012)
    tube([(0.96, 1.5, 1.9), (1.12, 1.52, 1.98)], 0.018, 'metal', both=True); box((1.1, 1.34, 2.0), (0.07, 0.36, 0.18), 'dark', 0.03, both=True); box((1.03, 0.98, 1.2), (0.03, 0.035, 0.16), 'metal', 0.01, both=True)
    box((0, 0.3, 0), (1.6, 0.2, 4.6), 'dark', 0.05); box((0.86, 0.36, -0.62), (0.26, 0.3, 0.9), 'dark', 0.04, both=True)
    arch(1.62, 0.36, 1.01); arch(-1.78, 0.36, 1.0)


def schwebe():
    """A motorcycle without wheels: it lies on two fans, and the seat and the bars are where those of the motorcycle are."""
    r = lambda w, a, m, b: [(0, a), (w * 0.6, a + 0.01), (w, m), (w * 0.72, b - 0.05), (0, b)]
    hull([(1.3, r(0.045, 0.6, 0.66, 0.72)), (1.08, r(0.13, 0.52, 0.68, 0.86)), (0.72, r(0.2, 0.47, 0.72, 1.02)), (0.3, r(0.23, 0.43, 0.74, 1.1)), (0.02, r(0.19, 0.4, 0.7, 1.05)), (-0.2, r(0.13, 0.4, 0.62, 0.86)), (-0.62, r(0.13, 0.46, 0.64, 0.84)), (-0.95, r(0.15, 0.6, 0.78, 0.94)), (-1.24, r(0.06, 0.84, 0.92, 1.0))],
         lambda k, s: 'paint' if k > 1 else 'dark', ['paint', 'dark'], crease={2: 0.7})
    # seat with a hump, tank with a lid, screen in front of the bars
    hull([(-0.1, [(0, 0.82), (0.1, 0.82), (0.13, 0.9), (0.09, 0.97), (0, 0.985)]), (-0.3, [(0, 0.8), (0.15, 0.8), (0.18, 0.88), (0.13, 0.94), (0, 0.945)]), (-0.58, [(0, 0.8), (0.16, 0.8), (0.19, 0.89), (0.14, 0.95), (0, 0.95)]), (-0.7, [(0, 0.84), (0.12, 0.86), (0.15, 0.96), (0.11, 1.05), (0, 1.06)]), (-1.0, [(0, 0.92), (0.07, 0.94), (0.09, 1.0), (0.06, 1.05), (0, 1.055)])], lambda k, s: 'seat', ['seat'], crease={2: 0.3})
    hull([(0.86, [(0, 0.93), (0.14, 0.92), (0.15, 0.95), (0.08, 0.99), (0, 1.0)]), (0.62, [(0, 1.0), (0.2, 0.96), (0.2, 1.0), (0.13, 1.14), (0, 1.17)]), (0.42, [(0, 1.08), (0.2, 1.02), (0.2, 1.06), (0.14, 1.24), (0, 1.27)])], lambda k, s: 'glass' if k > 1 else 'dark', ['glass', 'dark', 'trim'], inset=0.012, deep=0.004)
    lathe((0, 1.09, 0.14), (0, 1, -0.1), [(0.06, -0.02), (0.06, 0.02), (0.045, 0.028), (0, 0.028)], 'metal', 18)
    # bars and what is on them
    tube([(0.06, 1.0, 0.3), (0.2, 1.06, 0.28), (0.4, 1.0, 0.16)], 0.017, 'metal', both=True); tube([(0.27, 1.036, 0.24), (0.41, 0.995, 0.155)], 0.025, 'trim', both=True); box((0.22, 1.09, 0.27), (0.1, 0.02, 0.06), 'light', 0.006, both=True)
    # two lying fans in rings, with blades, hubs and arms
    for z, rad in ((0.88, 0.4), (-0.86, 0.36)):
        y = 0.36; lathe((0, y, z), (0, 1, 0), [(rad * 0.86, -0.09), (rad * 0.98, -0.1), (rad * 1.06, -0.04), (rad * 1.06, 0.05), (rad * 0.98, 0.1), (rad * 0.88, 0.07), (rad * 0.86, -0.09)], ['light', 'dark', 'paint', 'paint', 'metal', 'dark'], 36)
        lathe((0, y, z), (0, 1, 0), [(0, -0.07), (0.07, -0.06), (0.085, 0), (0.06, 0.07), (0, 0.09)], ['dark', 'metal', 'metal', 'dark'], 16)
        for i in range(9):
            a = i / 9 * math.tau; bm = bmesh.new(); q = [(0.07, 0.03, 0.02), (rad * 0.86, 0.06, 0.035), (rad * 0.86, -0.06, -0.035), (0.07, -0.03, -0.02)]
            lo = [bm.verts.new((x, b, c - 0.004)) for x, b, c in q]; hi = [bm.verts.new((x, b, c + 0.004)) for x, b, c in q]; bm.faces.new(hi); bm.faces.new(lo[::-1])
            for k in range(4): bm.faces.new([lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]])
            bm.transform(Matrix.Translation(V((0, y, z))) @ Matrix.Rotation(a, 4, 'Z')); done(bm, 'metal')
        d = 1 if z > 0 else -1
        tube([(0.16, 0.6, z - 0.38 * d), (0.3, 0.52, z - 0.3 * d), (rad * 0.98, 0.42, z - 0.08 * d)], 0.034, 'dark', both=True); tube([(0.12, 0.5, z - 0.42 * d), (0.2, 0.4, z - 0.36 * d)], 0.03, 'metal', both=True)
    # the engine shows below: ribs, pipes, two jets behind
    for i in range(6): box((0, 0.34 + i * 0.045, 0.02), (0.34 - abs(i - 2.5) * 0.02, 0.022, 0.4), 'metal', 0.008)
    lathe((0.2, 0.45, 0.0), (1, 0, 0), [(0.12, -0.04), (0.125, 0.04), (0.09, 0.06), (0.04, 0.05), (0, 0.055)], ['dark', 'metal', 'dark', 'light'], 20, both=True)
    tube([(0.16, 0.36, 0.2), (0.24, 0.3, -0.05), (0.22, 0.38, -0.45), (0.21, 0.68, -0.8)], 0.032, 'metal', both=True)
    lathe((0.2, 0.7, -0.72), (0, 0.12, -1), [(0.05, -0.12), (0.085, 0), (0.09, 0.26), (0.075, 0.36), (0.06, 0.35), (0.055, 0.22), (0, 0.22)], ['metal', 'dark', 'metal', 'metal', 'trim', 'light'], 20, both=True)
    # blades along the sides, pegs, tail
    box((0.235, 0.66, 0.5), (0.035, 0.2, 0.78), 'paint', 0.015, tilt=-0.12, turn=-0.05, both=True); box((0.255, 0.66, 0.5), (0.02, 0.024, 0.7), 'light', 0.005, tilt=-0.12, turn=-0.05, both=True)
    tube([(0.14, 0.36, -0.3), (0.33, 0.35, -0.3)], 0.02, 'metal', both=True); box((0.28, 0.375, -0.3), (0.12, 0.02, 0.07), 'trim', 0.006, both=True)
    box((0, 0.95, -1.22), (0.16, 0.035, 0.05), 'red', 0.01); tube([(0.0, 0.86, -1.15), (0, 0.7, -1.28)], 0.02, 'dark'); box((0, 0.66, -1.3), (0.2, 0.13, 0.015), 'white', 0.004)


ALL = {'pappe': (pappe, (0.24, 0.42, 0.46)), 'besen': (besen, (0.75, 0.2, 0.01)), 'stimme': (stimme, (0.05, 0.06, 0.2)), 'schwebe': (schwebe, (0.3, 0.02, 0.1))}


def studio(name, lo, hi):
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.25, 0.28, 0.38, 1)
    mid, far = (lo + hi) / 2, (hi - lo).length
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30); me = bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); f = bpy.data.objects.new('f', me); f.location.z = lo.z - 0.02; s.collection.objects.link(f); extra = [f]
    def aim(o, at): o.location = at; o.rotation_euler = (mid - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); extra.append(o); return o
    for at, e, size in (((3, -4, 4), 700, 3), ((-4, -2, 2.5), 260, 4), ((-1, 4.5, 3.5), 600, 2)): d = bpy.data.lights.new('l', 'AREA'); d.energy = e; d.size = size; aim(bpy.data.objects.new('l', d), mid + Vector(at))
    s.render.resolution_x, s.render.resolution_y = 1000, 700; s.cycles.samples = 40; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'
    for tag, at in (('vorn', (0.62, -0.85, 0.36)), ('hinten', (-0.65, 0.85, 0.42)), ('seite', (1, 0.02, 0.1))):
        c = bpy.data.cameras.new(tag); c.lens = 62; s.camera = aim(bpy.data.objects.new(tag, c), mid + Vector(at).normalized() * far * 1.75); s.render.filepath = str(PICS / f'{name}-{tag}.png'); bpy.ops.render.render(write_still=True)
    for o in extra: bpy.data.objects.remove(o)


def gpu():
    s = bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try: p.compute_device_type = t; p.get_devices()
        except TypeError: continue
        if any(d.type == t for d in p.devices):
            for d in p.devices: d.use = d.type == t
            s.cycles.device = 'GPU'; return


def build(name):
    make, hue = ALL[name]; bpy.ops.wm.read_factory_settings(use_empty=True); PARTS.clear(); SEAMS.clear(); KERB[:] = [name] if name == 'schwebe' else []; LOOK.clear(); gpu()
    # the gaps have to be known before the paint is mixed
    for m in MATS: LOOK[m] = bpy.data.materials.new(m); LOOK[m]['kind'] = m
    make()
    for show in (True, False):
        new = {m: material(m, show, hue) for m in MATS}
        for o in PARTS:
            for slot in o.material_slots: slot.material = new[slot.material['kind']]
        for m in new: new[m]['kind'] = m
        if show: pts = [o.matrix_world @ Vector(c) for o in PARTS for c in o.bound_box]; lo, hi = (Vector(f(p[i] for p in pts) for i in range(3)) for f in (min, max)); studio(name, lo, hi)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in PARTS]; bpy.context.view_layer.objects.active = PARTS[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003); bpy.ops.object.mode_set(mode='OBJECT')
    s = bpy.context.scene; s.render.bake.margin = 6; pics = {}
    def bake(kind, samples):
        im = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=True); s.cycles.samples = samples
        for m in o.data.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
        bpy.ops.object.bake(type=kind, use_clear=True); a = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(-1, 4)[:, :3]
    ao = bake('AO', 48).mean(1, keepdims=True)
    for m in o.data.materials:
        n, l = m.node_tree.nodes, m.node_tree.links; e = n.new('ShaderNodeEmission'); l.new(e.outputs[0], n['Material Output'].inputs['Surface'])
        if m['out']: l.new(n['OUT'].outputs[2], e.inputs['Color'])
        else: e.inputs['Color'].default_value = (*m['flat'], 1)
    c = bake('EMIT', 1); shade = np.where(c[:, 2:3] > 0.9, 1, 0.3 + 0.7 * np.clip(ao * 1.15, 0, 1)); c = np.clip(c * shade, 0, 1); srgb = np.where(c < 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055)
    im = bpy.data.images.new(name, SIZE, SIZE); im.pixels.foreach_set(np.concatenate([srgb, np.ones((len(c), 1), np.float32)], 1).astype(np.float32).ravel()); im.file_format = 'PNG'; im.filepath_raw = str(PICS / f'{name}-blatt.png'); im.save()
    m = bpy.data.materials.new('body'); n = m.node_tree.nodes; t = n.new('ShaderNodeTexImage'); t.image = im; m.node_tree.links.new(t.outputs[0], n['Principled BSDF'].inputs['Base Color']); o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index = 0
    bpy.ops.export_scene.gltf(filepath=str(RAW / f'{name}.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
    print('FERTIG', name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'Dreiecke', [round(v, 2) for v in hi - lo], 'unten', round(lo.z, 2))


for name in ONLY or ALL: build(name)
