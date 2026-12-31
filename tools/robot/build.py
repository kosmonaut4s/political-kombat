"""
Step 2 of 2: the delivery robot, built only in Blender. Panel by panel after a drawing from six sides; nothing was loaded.

  blender --background --factory-startup --python tools/robot/build.py -- <work> show       pictures of the model, as in the drawing
  blender --background --factory-startup --python tools/robot/build.py -- <work> <assets>    the pictures on it (robot.png, robot-n.png) and robot.glb

Places are those of the game: x to its left, y up, z ahead, in metres. The middle wheels stand at z = 0.
Every corner knows what it is made of or how it glows (`kind`), what moves it (`move`) and how much (`weight`), see LifeRobotLook.ts.
"""
import bpy, bmesh, json, math, struct, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'
KIND = dict(paint=0, plastic=1, rubber=2, glass=3, gloss=7, metal=4, solar=5, cloth=6, face=8, headL=10, headR=11, lowL=12, lowR=13, tailL=14, tailR=15, trim=16, ring=17, beacon=18, sensor=19)
BODY, MAST, FLAG, ARM = 0, 7, 8, 10   # 1 to 6 are the wheels, 10 + wheel an arm
AXLES = [(s, z) for z in (0.291, 0.0, -0.291) for s in (1, -1)]; WHEEL_X, RADIUS = 0.257, 0.1213
SIDES = {'right': (0, 0), 'left': (1840, 0), 'top': (0, 1440), 'front': (1840, 1440), 'back': (3280, 1440), 'flag': (3700, 0)}; ART = (4680, 2880)
V = lambda p: Vector((p[0], -p[2], p[1]))
sd = lambda cx, cy: ((cx - 869) * .000525, (1372 - cy) * .000525)          # drawing from the side: z, y
wall = lambda y: .226 + (y - .27) * .0283
flank = lambda cx, cy, out=0.0: (wall(sd(cx, cy)[1]) + out, sd(cx, cy)[1], sd(cx, cy)[0])
PARTS, LOOK = [], {}

for o in list(bpy.data.objects): bpy.data.objects.remove(o)


def art_at(p, n):
    """Place of a corner on the sheet with the prints, by the side that its face looks to."""
    x, y, z = p; a = [abs(c) for c in n]
    if a[0] >= a[1] and a[0] >= a[2]: side, u, v = ('left' if n[0] > 0 else 'right'), 869 + z / .000525, 1372 - y / .000525
    elif a[1] >= a[2]: side, u, v = 'top', 75 + (z + .409) / .000509, 655 - x / .0005
    elif n[2] > 0: side, u, v = 'front', 705 + x / .000512, 1355 - y / .000512
    else: side, u, v = 'back', 693 - x / .000512, 1352 - y / .000512
    o = SIDES[side]; return (o[0] + u) / ART[0], 1 - (o[1] + v) / ART[1]


def done(bm, mat, move=BODY, weight=0.0, art=True, smooth=32, fix=True):
    """Writes down what a part is made of, what moves it, and where the prints lie on it."""
    if fix: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update(); k, m, w, uv = bm.faces.layers.int.new('kind'), bm.faces.layers.int.new('move'), bm.verts.layers.float.new('weight'), bm.loops.layers.uv.new('art')
    for v in bm.verts: v[w] = weight(v.co.x, v.co.z, -v.co.y) if callable(weight) else weight
    for f in bm.faces:
        f[k] = KIND[mat]; f[m] = move; n = (f.normal.x, f.normal.z, -f.normal.y); f.smooth = True
        for l in f.loops: c = l.vert.co; l[uv].uv = art((c.x, c.z, -c.y)) if callable(art) else art_at((c.x, c.z, -c.y), n) if art else (.995, .3)
    me = bpy.data.meshes.new(mat); bm.to_mesh(me); bm.free(); me.materials.append(LOOK[mat]); me.set_sharp_from_angle(angle=math.radians(smooth)); o = bpy.data.objects.new(mat, me); bpy.context.scene.collection.objects.link(o); PARTS.append(o); return o


def bevel(bm, edges, by, seg): bmesh.ops.bevel(bm, geom=list(edges), offset=by, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)


def plate(pts, mat, t=.012, by=.003, seg=2, out=None, lift=0.0, **k):
    """A panel with this outline, as thick as `t` inwards, with a rounded edge."""
    q = [V(p) for p in pts]; mid = sum(q, Vector()) / len(q); n = Vector()
    for a, b in zip(q, q[1:] + q[:1]): n += (a - mid).cross(b - mid)
    n.normalize(); away = V(out) if out else mid - V((0, .36, 0))
    if n.dot(away) < 0: q.reverse(); n.negate()
    bm = bmesh.new(); top = [bm.verts.new(p + n * lift) for p in q]; low = [bm.verts.new(p + n * (lift - t)) for p in q]; bm.faces.new(top); c = len(q)   # open behind: nobody gets there
    for i in range(c): bm.faces.new((top[i], low[i], low[(i + 1) % c], top[(i + 1) % c]))
    bm.edges.ensure_lookup_table()
    if by: bevel(bm, [e for e in bm.edges if all(v in top for v in e.verts)], by, seg)
    return done(bm, mat, fix=False, **k)


def both(pts, *a, **k):
    for s in (1, -1): plate([(x * s, y, z) for x, y, z in pts], *a, **k)


def lights(pts, left, right, **k):
    for s, m in ((1, left), (-1, right)): plate([(x * s, y, z) for x, y, z in pts], m, **{'t': .006, 'by': .0015, 'seg': 1, 'art': False, **k})


def stack(levels, mat, by=.003, seg=2, only=None, **k):
    """Rings of corners one above the other, closed at both ends."""
    bm = bmesh.new(); rings = [[bm.verts.new(V(p)) for p in ring] for ring in levels]; n = len(rings[0]); bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    if by: bevel(bm, [e for e in bm.edges if e.calc_face_angle(0) > math.radians(18)], by, seg)
    return done(bm, mat, **k)


def rect(y, hw, z0, z1, front=.02, back=.02, at=0.0): return [(at + x, y, z) for x, z in ((hw - front, z1), (hw, z1 - front), (hw, z0 + back), (hw - back, z0), (back - hw, z0), (-hw, z0 + back), (-hw, z1 - front), (front - hw, z1))]
def box(c, size, mat, by=.002, seg=1, turn=(0, 0, 0), **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts)
    if by: bevel(bm, bm.edges, by, seg)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(c)) @ Matrix.Rotation(turn[1], 4, 'Z') @ Matrix.Rotation(-turn[2], 4, 'Y') @ Matrix.Rotation(turn[0], 4, 'X'), verts=bm.verts); return done(bm, mat, **k)


def spin(profile, mat, at, axis='y', n=24, **k):
    """Turned on a lathe: (radius, how far along the axis)."""
    bm = bmesh.new(); rows = []
    for r, a in profile:
        row = []
        for i in range(n if r > 1e-6 else 1):
            w = 2 * math.pi * i / n; c, s = r * math.cos(w), r * math.sin(w); p = {'y': (s, a, c), 'x': (a, s, c), 'z': (c, s, a)}[axis]; row.append(bm.verts.new(V([p[j] + at[j] for j in range(3)])))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            f = [a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]]; f = [v for j, v in enumerate(f) if v not in f[:j]]
            if len(f) > 2: bm.faces.new(f)
    return done(bm, mat, **k)


def rod(a, b, r, mat, n=10, **k):
    """A bar from one place to another."""
    p, q = V(a), V(b); d = q - p; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=d.length); bmesh.ops.transform(bm, matrix=Matrix.Translation((p + q) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts); return done(bm, mat, **{**k, 'art': False})


# ---------- what it is made of ----------
def material(name, hue, rough, metal=0.0, wear=0.0, chip=(.02, .021, .025), dirt=.5, weave=False, glow=None, grain=0.0):
    m = bpy.data.materials.new(name); t = m.node_tree; n, l = t.nodes, t.links; b = n['Principled BSDF']; LOOK[name] = m
    def node(kind, **k):
        o = n.new('ShaderNode' + kind)
        for a, v in k.items(): setattr(o, a, v)
        return o
    def calc(op, *v):
        o = node('Math', operation=op)
        for i, x in enumerate(v): o.inputs[i].default_value = x if isinstance(x, (int, float)) else 0; None if isinstance(x, (int, float)) else l.new(x, o.inputs[i])
        return o.outputs[0]
    def mix(f, a, c):
        o = node('Mix', data_type='RGBA'); l.new(f, o.inputs[0])
        for i, x in ((6, a), (7, c)): o.inputs[i].default_value = (*x, 1) if isinstance(x, tuple) else (0, 0, 0, 1); None if isinstance(x, tuple) else l.new(x, o.inputs[i])
        return o.outputs[2]
    spot = node('NewGeometry'); at = spot.outputs['Position']
    def noise(scale, detail=4, vec=at, rough_=.6): o = node('TexNoise'); o.inputs['Scale'].default_value = scale; o.inputs['Detail'].default_value = detail; o.inputs['Roughness'].default_value = rough_; l.new(vec, o.inputs['Vector']); return o.outputs['Fac']
    def ramp(x, a, c): o = node('MapRange'); l.new(x, o.inputs[0]); o.inputs[1].default_value, o.inputs[2].default_value = a, c; return o.outputs[0]
    if glow:
        b.inputs['Base Color'].default_value = (*hue, 1); b.inputs['Emission Color'].default_value = (*glow, 1); b.inputs['Emission Strength'].default_value = 7 if SHOW else 0; b.inputs['Roughness'].default_value = .2; m['out'] = ''; m['flat'] = hue; return
    uv = node('UVMap', uv_map='art'); art, cut = node('TexImage', image=SHEET, extension='EXTEND'), node('TexImage', image=RELIEF, extension='EXTEND')
    for i in (art, cut): l.new(uv.outputs[0], i.inputs[0])
    cloud = noise(9, 5); c = mix(ramp(cloud, .3, .75), hue, tuple(v * .84 for v in hue)); c = mix(calc('MULTIPLY', art.outputs['Alpha'], 1.0), c, art.outputs['Color'])
    if wear:
        round_ = node('Bevel', samples=8); round_.inputs['Radius'].default_value = .006; d = node('VectorMath', operation='DOT_PRODUCT'); l.new(round_.outputs[0], d.inputs[0]); l.new(spot.outputs['Normal'], d.inputs[1])
        edge = ramp(d.outputs['Value'], .995, .90); worn = calc('MULTIPLY', edge, ramp(noise(46, 6, rough_=.75), .53, .60)); c = mix(calc('MULTIPLY', worn, wear), c, chip)
        chips = ramp(noise(30, 8, rough_=.8), .705, .72); c = mix(calc('MULTIPLY', chips, wear * .8), c, chip)
    if dirt:
        ao = node('AmbientOcclusion', samples=12); ao.inputs['Distance'].default_value = .05; grime = calc('MULTIPLY', calc('SUBTRACT', 1.0, ao.outputs['AO']), ramp(noise(22, 6), .25, .7)); c = mix(calc('MINIMUM', calc('MULTIPLY', grime, dirt * 1.7), .85), c, (.03, .026, .024))
        sep = node('SeparateXYZ'); l.new(at, sep.inputs[0]); low = calc('MULTIPLY', ramp(sep.outputs['Z'], .36, .24), ramp(noise(16, 7), .42, .72)); c = mix(calc('MULTIPLY', low, dirt * .55), c, (.09, .078, .068))
    bump = node('Bump'); bump.inputs['Distance'].default_value = .0022; bump.inputs['Strength'].default_value = .9; l.new(cut.outputs['Color'], bump.inputs['Height']); up = bump.outputs[0]
    if grain: g = node('Bump'); g.inputs['Distance'].default_value = .0005; g.inputs['Strength'].default_value = grain; l.new(noise(900, 2), g.inputs['Height']); l.new(up, g.inputs['Normal']); up = g.outputs[0]
    if weave:
        sep = node('SeparateXYZ'); l.new(at, sep.inputs[0]); f = 900.0; a, d = calc('SINE', calc('MULTIPLY', sep.outputs['X'], f)), calc('SINE', calc('MULTIPLY', sep.outputs['Y'], f)); net = calc('MULTIPLY_ADD', calc('MULTIPLY', a, d), .5, .5); cell = calc('MAXIMUM', ramp(calc('ABSOLUTE', calc('SINE', calc('MULTIPLY', sep.outputs['X'], 62.0))), .06, .02), ramp(calc('ABSOLUTE', calc('SINE', calc('MULTIPLY', sep.outputs['Y'], 62.0))), .06, .02))
        c = mix(calc('MULTIPLY', net, .55), c, (.075, .075, .095)); c = mix(calc('MULTIPLY', cell, .5), c, (.10, .105, .13)); g = node('Bump'); g.inputs['Distance'].default_value = .0008; l.new(net, g.inputs['Height']); l.new(up, g.inputs['Normal']); up = g.outputs[0]
    l.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; l.new(up, b.inputs['Normal']); hold = n.new('NodeReroute'); hold.name = 'OUT'; l.new(c, hold.inputs[0]); m['out'] = 'OUT'


SHEET, RELIEF = bpy.data.images.load(str(WORK / 'art_color.png')), bpy.data.images.load(str(WORK / 'art_height.png')); RELIEF.colorspace_settings.name = 'Non-Color'
CYAN, BLUE = (.02, .05, .07), (.02, .5, 1.0)
material('paint', (.70, .69, .73), .34, wear=.95, dirt=.6); material('plastic', (.017, .0185, .023), .4, wear=.55, chip=(.10, .105, .12), dirt=.2, grain=.35); material('rubber', (.013, .013, .0145), .7, wear=.6, chip=(.055, .055, .058), dirt=.3, grain=.6)
material('glass', (.004, .005, .007), .06, dirt=0); material('gloss', (.007, .008, .010), .2, wear=.35, chip=(.09, .095, .11), dirt=0); material('metal', (.036, .038, .045), .36, metal=.6, wear=.8, chip=(.20, .205, .22), dirt=.3); material('solar', (.02, .021, .03), .38, weave=True, dirt=.2); material('cloth', (.86, .16, .008), .7, dirt=0)
material('face', (.004, .005, .007), .08, glow=(0, 0, 0))
for k in ('headL', 'headR', 'lowL', 'lowR', 'trim', 'ring', 'sensor'): material(k, CYAN, .2, glow=BLUE)
for k in ('tailL', 'tailR'): material(k, (.08, .004, .004), .2, glow=(1.0, .02, .015))
material('beacon', (.6, .16, .01), .15, glow=(1.0, .25, .01))

# ---------- the body ----------
def tub(y, hc, zf, w, zc, zr, hr, zb): return [(hc, y, zf), (w, y, zc), (w, y, zr), (hr, y, zb), (-hr, y, zb), (-w, y, zr), (-w, y, zc), (-hc, y, zf)]
stack([tub(*v) for v in ((.168, .08, .36, .150, .31, -.30, .08, -.34), (.205, .10, .405, .172, .345, -.335, .10, -.372), (.232, .105, .425, .193, .352, -.345, .108, -.390), (.262, .10, .436, .213, .352, -.350, .113, -.400), (.30, .095, .438, .219, .349, -.350, .113, -.402),
    (.322, .086, .436, .2195, .346, -.350, .113, -.402), (.345, .07, .405, .212, .325, -.350, .113, -.402), (.40, .08, .365, .212, .30, -.350, .113, -.402), (.50, .11, .315, .213, .27, -.350, .113, -.399), (.538, .12, .31, .19, .27, -.34, .113, -.37))], 'plastic', by=.004)
# white: both sides, the shoulders, the back and the hood
E_ = -.352
both([flank(*p) for p in ((345, 470), (385, 838), (401, 850), (1350, 850), (1538, 686), (1530, 616), (1482, 578), (1296, 442), (1286, 374))] + [(wall(.524), .524, E_), (wall(.482), .482, E_)], 'paint', by=.0035)
both([(.2325, .5265, E_ + .002), (.2325, .5265, .218), (.2115, .541, .286), (.176, .5615, .301), (.187, .553, .206), (.189, .5505, -.334)], 'paint', by=.0035, out=(1, 1.6, 0))
plate([(.187, .5545, .200), (.177, .5625, .302), (.10, .569, .322), (-.10, .569, .322), (-.177, .5625, .302), (-.187, .5545, .200)], 'paint', out=(0, 1, .1), by=.003)
plate([(.112, .510, -.4075), (.2305, .5245, E_ - .002), (.188, .5505, -.335), (-.188, .5505, -.335), (-.2305, .5245, E_ - .002), (-.112, .510, -.4075)], 'paint', out=(0, 1, -.3), by=.0035)
plate([(.111, .482, -.4125), (.111, .5075, -.4085), (-.111, .5075, -.4085), (-.111, .482, -.4125)], 'paint', out=(0, 0, -1), by=.003); both([(.114, .482, -.4115), (.114, .5085, -.408), (.2305, .5225, -.3555), (.2300, .482, -.3565)], 'paint', out=(.4, 0, -1), by=.003)
# black: the vents at the back corner, the back, what hangs over the wheels
both([(wall(.476), .477, E_), (wall(.476), .477, sd(338, 0)[0]), (wall(.279), .279, sd(379, 0)[0]), (wall(.279), .279, E_)], 'plastic', by=.003, lift=-.0015)
plate([(.111, .478, -.4115), (.111, .279, -.4115), (-.111, .279, -.4115), (-.111, .478, -.4115)], 'plastic', out=(0, 0, -1)); both([(.114, .478, -.4105), (.114, .279, -.4105), (.2275, .279, -.3565), (.2295, .478, -.3560)], 'plastic', out=(.4, 0, -1))
arch = []
for z0 in (.291, 0, -.291):
    for i in range(9): w = math.radians(35 + i * 110 / 8); arch.append((z0 + .1375 * math.cos(w), .1213 + .1375 * math.sin(w)))
low = [(.338, .240)] + [p for p in arch if -.352 < p[0] < .345] + [(-.3515, .238)]
both([(wall(.27) + .0005, y, z) for z, y in [(-.3515, .2735), (.2535, .2735), (.3465, .3545), (.349, .300), (.346, .262)] + low], 'plastic', t=.03, by=.0035)
both([(.2275, .275, -.3565), (.2215, .240, -.3535), (.108, .236, -.397), (.113, .275, -.4095)], 'plastic', out=(.4, 0, -1)); plate([(.112, .275, -.4095), (.107, .236, -.397), (-.107, .236, -.397), (-.112, .275, -.4095)], 'plastic', out=(0, 0, -1))
# louvres
for i in range(11): y = .3225 + i * .0117; both([(wall(y) - .001, y, -.3425), (wall(y) - .001, y, -.2905 + (.4425 - y) * .03), (wall(y) + .0035, y + .0075, -.2905 + (.4425 - y) * .03), (wall(y) + .0035, y + .0075, -.3425)], 'plastic', t=.003, by=.0008, seg=1, art=False)
facet = lambda x, out=0.0: -.4105 + (x - .114) * .474 - out
for i in range(9): y = .3225 + i * .0088; both([(.158, y, facet(.158, -.001)), (.213, y, facet(.213, -.001)), (.213, y + .0056, facet(.213, .0035)), (.158, y + .0056, facet(.158, .0035))], 'plastic', t=.003, by=.0008, seg=1, art=False, out=(.4, 0, -1))
both([(.155, .4205, facet(.155, .001)), (.2165, .4205, facet(.2165, .001)), (.2165, .451, facet(.2165, .001)), (.155, .451, facet(.155, .001))], 'plastic', t=.004, art=False, out=(.4, 0, -1)); lights([(.1655, .4290, facet(.1655, .0042)), (.2085, .4290, facet(.2085, .0042)), (.2085, .4425, facet(.2085, .0042)), (.1655, .4425, facet(.1655, .0042))], 'tailL', 'tailR', out=(.4, 0, -1))
plate([(.112, .2790, -.4125), (-.112, .2790, -.4125), (-.112, .2895, -.4138), (.112, .2895, -.4138)], 'trim', t=.005, by=.0015, seg=1, art=False, out=(0, 0, -1)); lights([(.1125, .2790, facet(.114, .0020)), (.173, .2790, facet(.173, .0025)), (.170, .2895, facet(.170, .0035)), (.1125, .2895, facet(.114, .0033))], 'trim', 'trim', out=(.4, 0, -1))
lights([(.2030, .2800, facet(.203, .0025)), (.2285, .2800, facet(.2285, .0025)), (.2285, .2900, facet(.2285, .0035)), (.2120, .2900, facet(.212, .0035))], 'trim', 'trim', out=(.4, 0, -1)); lights([(.2255, .3000, facet(.2255, .0025)), (.2300, .3000, facet(.2300, .0025)), (.2305, .3530, facet(.2305, .0025)), (.2262, .3530, facet(.2262, .0025))], 'trim', 'trim', out=(.4, 0, -1)); lights([(wall(.285) + .0025, .2800, -.350), (wall(.285) + .0025, .2800, -.322), (wall(.285) + .0030, .2905, -.330), (wall(.285) + .0030, .2905, -.350)], 'trim', 'trim')
# the front: chin, cheeks, pillars and the windows in the sides
plate([(.0835, .292, .4435), (.088, .3455, .4475), (-.088, .3455, .4475), (-.0835, .292, .4435)], 'paint', out=(0, 0, 1), by=.003); plate([(.088, .3465, .4465), (.093, .3625, .416), (-.093, .3625, .416), (-.088, .3465, .4465)], 'paint', out=(0, 1, .4), by=.003)
both([(.0845, .292, .4435), (.106, .3355, .4335), (.2145, .3765, .3520), (.2285, .405, .3435), (.166, .419, .3830), (.094, .3625, .4170), (.0890, .3455, .4470)], 'paint', out=(.5, .3, 1), by=.003)
both([(.2295, .407, .3425), (.1665, .421, .3820), (.169, .556, .3120), (.2095, .5425, .2855)], 'paint', out=(1, .3, .8), by=.003)
both([flank(*p, -.004) for p in ((1300, 384), (1396, 378), (1516, 600), (1486, 566), (1306, 436))], 'glass', by=.0025, t=.01, art=False); lights([flank(*p, -.0015) for p in ((1318, 398), (1372, 396), (1378, 407), (1318, 409))], 'sensor', 'sensor', t=.003, by=.0008)
slope = lambda x, out=0.0: .4335 - (x - .105) * .752 + out
both([(.2160, .3735, slope(.2160, .001)), (.1040, .3325, slope(.1040, .001)), (.0990, .3100, slope(.0990, .001)), (.2150, .3270, slope(.2150, .001))], 'plastic', out=(.6, 0, 1), t=.01); lights([(.2060, .3595, slope(.206, .006)), (.1110, .3415, slope(.111, .006)), (.1080, .3235, slope(.108, .006)), (.2020, .3415, slope(.202, .006))], 'headL', 'headR', out=(.6, 0, 1), t=.009, by=.002, seg=2)
low_ = lambda x, out=0.0: .4335 - (x - .101) * .752 + out
both([(.1850, .2660, low_(.185, .001)), (.1240, .2560, low_(.124, .001)), (.1260, .2310, low_(.126, .0)), (.1800, .2400, low_(.180, .0))], 'plastic', out=(.6, 0, 1), t=.008); lights([(.1785, .2590, low_(.1785, .0055)), (.1300, .2510, low_(.130, .0055)), (.1310, .2385, low_(.131, .005)), (.1750, .2465, low_(.175, .005))], 'lowL', 'lowR', out=(.6, 0, 1), t=.008)
for y0, y1, h, z in ((.2355, .3277, .0455, .4400), (.0905, .1520, .0375, .4335)):
    m = (y0 + y1) / 2; box((0, m, z), (h * 2, y1 - y0, .036), 'plastic', by=.0085, seg=3, art=False); r = h * .52
    box((0, m, z + .0175), (h * 1.52, (y1 - y0) * .76, .006), 'plastic', by=.0025, seg=2, art=False); spin([(r, .0), (r, .009), (r * .86, .0105), (r * .80, .0055), (r * .52, .0045)], 'metal', (0, m, z + .019), 'z', 28, art=False); spin([(r * .54, .0045), (r * .4, .0075), (0, .0092)], 'glass', (0, m, z + .019), 'z', 28, art=False)
    for a in (-1, 1):
        for b in (-1, 1): spin([(.0028, 0), (.0028, .002), (0, .0024)], 'metal', (a * h * .78, m + b * (y1 - y0) * .39, z + .0176), 'z', 6, art=False)
# ---------- the head ----------
rim = lambda pts: [(x, y, z) for x, y, z in pts] + [(-x, y, z) for x, y, z in reversed(pts)]
screen = lambda y: .4470 - (y - .4316) * .235
face = [(.118, .5475), (.1385, .533), (.1500, .489), (.1300, .427), (.1060, .4055)]
stack([rim([(.108, .583, .318), (.163, .566, .306), (.1755, .49, .332), (.155, .405, .366), (.100, .374, .392)]), rim([(.116, .5865, .372), (.163, .5665, .366), (.1735, .490, .385), (.1465, .4125, .412), (.0965, .381, .418)]), rim([(x * 1.045, y + (.0045 if y > .5 else -.0035), screen(y) - .004) for x, y in face])], 'gloss', by=.004, seg=3, art=False)
plate([(x * .95, .4765 + (y - .4765) * .94, screen(y)) for x, y in face] + [(-x * .95, .4765 + (y - .4765) * .94, screen(y)) for x, y in reversed(face)], 'face', out=(0, 0, 1), t=.004, by=.0015, lift=.0012, art=False)
plate([(.105, .5882, .330), (.108, .5885, .366), (-.108, .5885, .366), (-.105, .5882, .330)], 'solar', out=(0, 1, 0), t=.003, by=.001, seg=1)
# ---------- the roof ----------
stack([rect(.546, .1885, -.336, .206, .03, .02), rect(.560, .1875, -.335, .206, .03, .02), rect(.5665, .176, -.322, .19, .03, .02)], 'plastic', by=.003)
stack([rect(.560, .184, -.243, .204, .034, .012), rect(.5720, .1795, -.240, .200, .034, .012), rect(.5835, .1600, -.236, .184, .034, .012)], 'plastic', by=.003)
outer, inner = rect(.5868, .1555, -.232, .176, .030, .010), rect(.5868, .1425, -.212, .160, .010, .040); b_ = bmesh.new(); ro, ri, lo, li = [[b_.verts.new(V((x, y - d, z))) for x, y, z in ring] for ring, d in ((outer, 0), (inner, 0), (outer, .006), (inner, .006))]
for i in range(8): j = (i + 1) % 8; [b_.faces.new(f) for f in ((ro[i], ro[j], ri[j], ri[i]), (ro[i], lo[i], lo[j], ro[j]), (ri[i], ri[j], li[j], li[i]))]
bmesh.ops.recalc_face_normals(b_, faces=b_.faces); bevel(b_, [e for e in b_.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 1], .0018, 2); done(b_, 'plastic')
plate(rect(.5843, .1435, -.213, .161, .010, .040), 'solar', out=(0, 1, 0), t=.003, by=0)
hub = (0, -.026)
for x, z in ((.135, -.180), (-.135, -.180), (.135, .150), (-.135, .150), (0, -.212), (0, .160)): d = (x - hub[0], z - hub[1]); L_ = math.hypot(*d); box((hub[0] + d[0] / 2, .5852, hub[1] + d[1] / 2), (.0045, .0026, L_), 'plastic', by=.0008, turn=(0, math.atan2(*d), 0), art=False)
spin([(.012, 0), (.012, .003), (.009, .004), (0, .004)], 'plastic', (0, .5842, hub[1]), n=8, art=False)
# grip and latch at the back, foot of the mast, the plates around it
box((0, .5300, -.3800), (.252, .0075, .014), 'plastic', by=.0025, seg=2, art=False)
for x in (-.118, .118): box((x, .5240, -.3795), (.014, .013, .017), 'plastic', art=False)
box((0, .5130, -.4060), (.105, .010, .012), 'plastic', by=.0025, art=False)
MX, MZ = -.125, -.2800
stack([[(MX + a * s, y, MZ + b * s) for a, b in ((.024, .015), (.015, .024), (-.015, .024), (-.024, .015), (-.024, -.015), (-.015, -.024), (.015, -.024), (.024, -.015))] for y, s in ((.564, 1), (.582, 1), (.586, .8), (.603, .72), (.607, .6))], 'plastic', by=.0015, seg=1, art=False)
flex = lambda x, y, z: max(0.0, y - .60)
k = dict(move=MAST, weight=flex, art=False); rod((MX, .60, MZ), (MX, .80, MZ), .0118, 'plastic', 14, **k); rod((MX, .80, MZ), (MX, 1.008, MZ), .0103, 'plastic', 14, **k)
for y0, y1, r in ((.600, .612, .0165), (.795, .812, .0138), (.845, .853, .0125), (.985, .995, .0125)): spin([(0, y0), (r, y0), (r, y1), (0, y1)], 'metal', (MX, 0, MZ), n=16, **k)
spin([(0, 1.003), (.016, 1.003), (.021, 1.008), (.021, 1.016), (.0185, 1.018), (0, 1.018)], 'metal', (MX, 0, MZ), n=20, **k); spin([(.0182, 1.017), (.0190, 1.022), (.0190, 1.043), (.0165, 1.0505), (.0100, 1.0535), (0, 1.0540)], 'beacon', (MX, 0, MZ), n=20, **k)
NX, NY = 14, 6; g = bmesh.new(); grid = [[g.verts.new(V((MX, .926 + (.063 * (1 - i / NX) + .0005) * (1 - 2 * j / NY), MZ + .012 + .187 * i / NX))) for j in range(NY + 1)] for i in range(NX + 1)]
for i in range(NX):
    for j in range(NY): g.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
done(g, 'cloth', move=FLAG, weight=flex, art=lambda p: ((SIDES['flag'][0] + 8 + (p[2] - MZ - .012) / .187 * 940) / ART[0], 1 - (SIDES['flag'][1] + 8 + (.989 - p[1]) / .126 * 624) / ART[1]), fix=False)
for x, z, top, r in ((.150, -.3000, .730, 1), (-.168, -.3050, .648, .7), (.176, -.2850, .640, .6)):
    spin([(.0165 * r, .562), (.0165 * r, .578), (.011 * r, .584), (.0095 * r, .598), (0, .598)], 'plastic', (x, 0, z), n=12, art=False); kk = dict(move=MAST, weight=flex); mid = .6 + (top - .6) * .45; rod((x, .596, z), (x, mid, z), .0062 * r, 'plastic', 8, **kk); rod((x, mid, z), (x, top, z), .0036 * r, 'plastic', 8, **kk); spin([(0, top), (.0052 * r, top + .001), (.0052 * r, top + .008), (0, top + .009)], 'plastic', (x, 0, z), n=8, art=False, **kk)
# ---------- the sensor ----------
stack([rect(.5660, .098, .150, .322, .022, .012), rect(.5790, .096, .152, .320, .022, .012), rect(.5835, .086, .160, .312, .018, .012)], 'plastic', by=.002, art=False)
stack([rect(.5830, .072, .150, .308, .012, .012), rect(.5880, .082, .139, .3185, .013, .013), rect(.6180, .0835, .1375, .3200, .013, .013), rect(.6270, .0750, .1460, .3115, .013, .013)], 'plastic', by=.0025, art=False)
plate(rect(.6276, .0600, .160, .298, .008, .008), 'solar', out=(0, 1, 0), t=.003, by=.001, seg=1)
for s in (1, -1):
    plate([(s * .0838, .5935, .180), (s * .0838, .5935, .280), (s * .0838, .6125, .280), (s * .0838, .6125, .180)], 'glass', t=.003, by=.001, seg=1, art=False); plate([(s * .0850, .5960, .197), (s * .0850, .5960, .2315), (s * .0850, .6100, .2315), (s * .0850, .6100, .197)], 'sensor', t=.002, by=.001, seg=1, art=False)
    plate([(-.058, .5930, .2295 + s * .0913), (.058, .5930, .2295 + s * .0913), (.058, .6130, .2295 + s * .0913), (-.058, .6130, .2295 + s * .0913)], 'glass', out=(0, 0, s), t=.003, by=.001, seg=1, art=False)
    for x in (-.028, .001, .022): plate([(x, .5965, .2295 + s * .0922), (x + .0045, .5965, .2295 + s * .0922), (x + .0045, .6085, .2295 + s * .0922), (x, .6085, .2295 + s * .0922)], 'sensor', out=(0, 0, s), t=.0015, by=0, art=False)
# ---------- below ----------
def block(y, h, z0, z1, c): s = 1 if z1 > z0 else -1; return [(h - c, y, z1), (h, y, z1 - s * c), (h, y, z0), (-h, y, z0), (-h, y, z1 - s * c), (c - h, y, z1)]
stack([block(*v) for v in ((.0790, .098, .30, .404, .02), (.0960, .113, .30, .422, .02), (.1640, .134, .30, .4335, .022), (.1880, .138, .30, .4300, .022), (.1970, .128, .30, .4120, .02))], 'metal', by=.003); stack([block(*v) for v in ((.0830, .070, -.28, -.372, .02), (.0990, .100, -.28, -.392, .02), (.1780, .116, -.28, -.402, .02), (.1830, .124, -.28, -.406, .02), (.2130, .124, -.28, -.403, .02), (.2240, .112, -.28, -.386, .02))], 'plastic', by=.003)
box((0, .148, 0), (.30, .11, .66), 'plastic', by=.012, seg=2, art=False); box((0, .205, .31), (.19, .05, .16), 'plastic', by=.005, art=False); box((0, .205, -.30), (.19, .05, .14), 'plastic', by=.005, art=False)
for i, (s, z) in enumerate(AXLES):
    k = dict(move=ARM + 1 + i, weight=lambda x, y, z: min(1.0, max(0.0, (abs(x) - .14) / .05)), art=False)
    stack([[(s * x, .1213 + a * h, z + b * w) for a, b in ((1, .6), (.6, 1), (-.6, 1), (-1, .6), (-1, -.6), (-.6, -1), (.6, -1), (1, -.6))] for x, h, w in ((.135, .030, .040), (.165, .026, .034), (.190, .020, .026))], 'metal', by=.002, seg=1, **k); spin([(0, s * .178), (.046, s * .178), (.050, s * .184), (.050, s * .204), (0, s * .204)], 'plastic', (0, .1213, z), 'x', 20, **{**k, 'weight': 1.0})
    rod((s * .152, .215, z + .034), (s * .182, .118, z + .034), .0085, 'plastic', 10, **k); rod((s * .150, .222, z + .034), (s * .167, .166, z + .034), .0125, 'metal', 10, **k)
BODY_PARTS, PARTS = PARTS, []

# ---------- one wheel, far away from the body so that no shade of it falls onto what turns; its outer side looks to +x ----------
AWAY = 3.0; at = (AWAY, 0, 0); t = dict(art=False, move=1)
spin([(.0760, .0500), (.0790, .0575), (.0880, .0610), (.0990, .0605), (.1075, .0555), (.1125, .0440), (.1135, .0300), (.1135, -.0300), (.1125, -.0440), (.1075, -.0555), (.0990, -.0605), (.0800, -.0580), (.0760, -.0500)], 'rubber', at, 'x', 40, **t)
LUG = 1.0   # what is left out of the wheel far away
def lug(a0, wide, rows):
    """One block of the profile: its cross-section along the axle, (how far out, radius on top, radius below)."""
    bm = bmesh.new(); up, lo = [], []
    for a in (a0 - wide, a0 + wide):
        for j, (x, r, q) in enumerate(rows): (up if True else lo).append(bm.verts.new(V((AWAY + x, r * math.sin(a), r * math.cos(a))))); lo.append(bm.verts.new(V((AWAY + x, q * math.sin(a), q * math.cos(a)))))
    n = len(rows)
    for j in range(n - 1): bm.faces.new((up[j], up[j + 1], up[n + j + 1], up[n + j]))
    for e, i in ((0, 0), (1, n)): [bm.faces.new((up[i + j], up[i + j + 1], lo[i + j + 1], lo[i + j])) for j in range(n - 1)]
    for j in (0, n - 1): bm.faces.new((up[j], lo[j], lo[n + j], up[n + j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); top = set(up); bevel(bm, [e for e in bm.edges if all(v in top for v in e.verts) and e.calc_face_angle(0) > .9], .0022, 1); return done(bm, 'rubber', art=False, move=1, weight=LUG)
N = 20
for i in range(N):
    a = 2 * math.pi * i / N; lug(a, .125, [(-.0165, RADIUS, .112), (.0165, RADIUS, .112)])
    for s in (1, -1): lug(a + math.pi / N, .122, [(s * .0215, RADIUS - .0004, .112), (s * .0420, RADIUS - .0030, .110), (s * .0545, RADIUS - .0110, .104)]); lug(a, .10, [(s * .0465, RADIUS - .0055, .108), (s * .0580, RADIUS - .0140, .100), (s * .0625, RADIUS - .0250, .094)])
spin([(.0770, .0520), (.0755, .0565), (.0725, .0570)], 'metal', at, 'x', 40, **t); spin([(.0725, .0562), (.0720, .0582), (.0665, .0582), (.0660, .0562)], 'ring', at, 'x', 48, **t); spin([(.0660, .0570), (.0630, .0560), (.0590, .0480), (.0360, .0400), (.0335, .0430), (.0315, .0465), (.0290, .0475), (.0270, .0455), (.0110, .0455), (0, .0460)], 'plastic', at, 'x', 40, **t); spin([(.0765, -.0520), (.0600, -.0480), (0, -.0480)], 'plastic', at, 'x', 24, **t)
for i in range(4): w = math.pi / 2 * i + .0; r = .0475; box((AWAY + .0445, r * math.sin(w), r * math.cos(w)), (.0030, .0022, .0200), 'metal', by=.0006, turn=(-w, 0, 0), **t)
for i in range(8): w = math.pi / 4 * (i + .5); spin([(.0026, 0), (.0026, .0022), (0, .0028)], 'metal', (AWAY + .0488, .0595 * math.sin(w) * .985, .0595 * math.cos(w) * .985), 'x', 6, **t)
WHEEL_PARTS, PARTS = PARTS, []


def join(parts, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; return o


body, wheel = join(BODY_PARTS, 'body'), join(WHEEL_PARTS, 'wheel'); tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
print('BUILT body', tris(body), 'wheel', tris(wheel), 'whole', tris(body) + 6 * tris(wheel))
exec((Path(__file__).parent / ('show.py' if SHOW else 'bake.py')).read_text(encoding='utf-8'))
