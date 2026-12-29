"""The shops behind the shop windows of Berlin, built and lit in Blender and rendered in two layers: what stands in the window, and the room behind it.
blender -b --factory-startup -P tools/shops/shops.py -- <folder> [numbers of shops]      then: python tools/shops/pack.py <folder>
Everything is made here from simple shapes, nothing is taken from elsewhere. One unit is a metre, x along the window, y into the shop, z up from the pavement."""
import bpy, sys, math, random
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = args[0], [int(a) for a in args[1:]]
W, H, Z0, EYE = 5.8, 3.2, 0.1, 5.0  # the picture shows this much of the plane of the window, from Z0 up, seen from EYE metres in front of it
FONT = 'C:/Windows/Fonts/ariblk.ttf'
R = random.Random(7)
S = bpy.context.scene
layer = 'back'

CACHE = {}
def mat(c, *a, **k):
    key = (c, a, tuple(sorted(k.items())))
    if key not in CACHE: CACHE[key] = make(c, *a, **k)
    return CACHE[key]
def make(c, rough=.5, metal=0, emit=0, bump=0, scale=8, glass=0, second=None):
    if isinstance(c, str): c = [((int(c[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)]
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = emit
    if glass: b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.1
    if bump or second:
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6
        co = t.nodes.new('ShaderNodeTexCoord'); t.links.new(co.outputs['Object'], n.inputs['Vector'])
        if bump: u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; t.links.new(n.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
        if second:
            r = t.nodes.new('ShaderNodeValToRGB'); d = [((int(second[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)]
            r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .65; r.color_ramp.elements[0].color = (*c, 1); r.color_ramp.elements[1].color = (*d, 1)
            t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color'])
    return m
def wood(a='#8a5a34', b='#5d3a20'):
    m = make(a, .45, second=b, bump=.15, scale=3); t = m.node_tree; n = next(x for x in t.nodes if x.type == 'TEX_NOISE'); g = t.nodes.new('ShaderNodeMapping'); g.inputs['Scale'].default_value = (1, 14, 14)
    l = n.inputs['Vector'].links[0]; s = l.from_socket; t.links.remove(l); t.links.new(s, g.inputs[0]); t.links.new(g.outputs[0], n.inputs['Vector']); return m
def tiles(a, b, w=.2, h=.1):
    m = make(a, .2); t = m.node_tree; k = t.nodes.new('ShaderNodeTexBrick'); c = lambda x: (*[((int(x[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)], 1)
    k.inputs['Color1'].default_value = c(a); k.inputs['Color2'].default_value = c(a); k.inputs['Mortar'].default_value = c(b); k.inputs['Scale'].default_value = 1; k.inputs['Mortar Size'].default_value = .006; k.inputs['Brick Width'].default_value = w; k.inputs['Row Height'].default_value = h
    g = t.nodes.new('ShaderNodeTexCoord'); p = t.nodes.new('ShaderNodeMapping'); p.inputs['Rotation'].default_value = (math.pi / 2, 0, 0); t.links.new(g.outputs['Object'], p.inputs[0]); t.links.new(p.outputs[0], k.inputs[0]); t.links.new(k.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); return m
glow = lambda c, e=6: mat(c, emit=e)

def done(o, m, smooth=False, bevel=0):
    o.data.materials.clear(); o.data.materials.append(m); o['layer'] = layer
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3
    if smooth or bevel:
        for p in o.data.polygons: p.use_smooth = True
    return o
def box(x, y, z, sx, sy, sz, m, bevel=.008, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2), rotation=rot); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False); done(o, m, bevel=min(bevel, sx / 3, sy / 3, sz / 3))
    return o
def cyl(x, y, z, r, h, m, r2=None, rot=(0, 0, 0), v=40, bevel=.004):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z + h / 2), rotation=rot); return done(bpy.context.object, m, True, min(bevel, h / 4))
def part(key, build, loc, scale, turn, m):
    if key not in CACHE:
        build(); o = bpy.context.object; done(o, m, True); CACHE[key] = o.data; bpy.data.objects.remove(o)
    o = bpy.data.objects.new('p', CACHE[key]); S.collection.objects.link(o); o.location = loc; o.scale = scale; o.rotation_euler = turn; o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = m; o['layer'] = layer; return o
def sph(x, y, z, r, m, s=(1, 1, 1), rot=(0, 0, 0)): return part('sph', lambda: bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=1), (x, y, z), [r * k for k in s], rot, m)
def tor(x, y, z, r, t, m, rot=(math.pi / 2, 0, 0)): k = round(t / r, 3); return part(('tor', k), lambda: bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=k, major_segments=64, minor_segments=14), (x, y, z), (r, r, r), rot, m)
def rod(a, b, r, m): a, b = Vector(a), Vector(b); d = b - a; return part('rod', lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1, depth=1), (a + b) / 2, (r, r, d.length), d.to_track_quat('Z', 'Y').to_euler(), m)
def text(s, x, y, z, size, m, most=5, tube=0, rot=0):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(FONT, check_existing=True); c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_line = .85
    if tube: c.fill_mode = 'NONE'; c.bevel_depth = tube
    else: c.extrude = .012
    o = bpy.data.objects.new('t', c); S.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (math.pi / 2, 0, rot); c.materials.append(m); o['layer'] = layer
    bpy.context.view_layer.update(); o.scale = (min(1, most / max(o.dimensions.x, .01)),) * 3
    return o
def lamp(x, y, z, e, c=(1, .85, .65), size=.5, to=None):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.size = size; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = (x, y, z)
    if to: o.rotation_euler = (Vector(to) - o.location).to_track_quat('-Z', 'Y').to_euler()
def room(wall, floor, ceil='#2a2a30', deep=4.2, warm=(1, .85, .65), e=70):
    g = globals(); g['layer'] = 'back'; w = wall if not isinstance(wall, str) else mat(wall, .7)
    box(0, deep + .05, -.1, 9, .1, 3.8, w, 0)
    for s in (-1, 1): box(s * 3.95, deep / 2, -.1, .1, deep + .2, 3.8, w, 0)
    box(0, deep / 2, -.1, 9, deep + .4, .1, floor if not isinstance(floor, str) else mat(floor, .18), 0); box(0, deep / 2, 3.5, 9, deep + .4, .1, mat(ceil, .8), 0)
    for x in (-2, 0, 2): lamp(x, 1.6, 3.4, e, warm, .7)
    lamp(0, .1, 3.35, e * .9, warm, 1.6, (0, 1, .8))
def shelf(x, y, z0, wide, rows, gap, deep, m, fill, sides=True, back=None):
    if sides:
        for s in (-1, 1): box(x + s * wide / 2, y, z0 - .1, .04, deep, rows * gap + .14, m)
    if back: box(x, y + deep / 2, z0 - .1, wide, .02, rows * gap + .14, back, 0)
    for r in range(rows + 1): box(x, y, z0 + r * gap - .035, wide, deep, .035, m)
    for r in range(rows): fill(x - wide / 2 + .05, x + wide / 2 - .05, y, z0 + r * gap, gap)
def strip(x, y, z, wide, m, t=.02): box(x, y, z, wide, t, t, m, 0)
def body(x, y, m, turn=0, arm=0, z=0, eyes=None):
    """A figure of a shop window: balls and rods that are melted into one."""
    parts = []; P = lambda *p: Vector(p)
    def limb(a, b, ra, rb, n=9):
        for i in range(n + 1): k = i / n; q = a.lerp(b, k); parts.append((q, ra + (rb - ra) * k))
    limb(P(0, 0, 1.0), P(0, 0, 1.14), .125, .11, 3); limb(P(-.05, 0, 1.34), P(.05, 0, 1.34), .115, .115, 2); limb(P(0, 0, 1.14), P(0, 0, 1.34), .11, .12, 3); limb(P(-.15, 0, 1.43), P(.15, 0, 1.43), .062, .062, 6); limb(P(0, 0, 1.42), P(0, 0, 1.58), .052, .046, 4); limb(P(0, -.01, 1.66), P(0, 0, 1.73), .075, .092, 4)
    for s in (-1, 1):
        limb(P(s * .075, 0, .97), P(s * .09, -.01, .52), .092, .056, 12); limb(P(s * .09, -.01, .52), P(s * .1, .02, .08), .058, .036, 12); limb(P(s * .1, .02, .05), P(s * .11, -.13, .03), .036, .028, 4)
        e = P(s * (.27 if s < 0 or not arm else .34), .02, 1.16); h = P(s * .25, -.06, .92) if s < 0 or not arm else P(s * .17, -.12, 1.02)
        limb(P(s * .19, 0, 1.42), e, .048, .038, 9); limb(e, h, .037, .026, 9); limb(h, h + P(0, -.02, -.1), .03, .018, 3)
    mb = None
    for p, r in parts:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=p); o = bpy.context.object
        if mb is None: mb = [o]
        else: mb.append(o)
    for o in mb: o.select_set(True)
    bpy.context.view_layer.objects.active = mb[0]; bpy.ops.object.join(); o = bpy.context.object
    a = o.modifiers.new('r', 'REMESH'); a.mode = 'VOXEL'; a.voxel_size = .012; a.use_smooth_shade = True; b = o.modifiers.new('s', 'SMOOTH'); b.iterations = 9
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); S.cursor.location = (0, 0, 0); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    o.location = (x, y, z); o.rotation_euler[2] = turn; done(o, m)
    if eyes: e = box(0, 0, 0, .13, .02, .022, eyes, .004); e.parent = o; e.location = (0, -.088, 1.71)
    return o
def cloth(x, y, z0, z1, r0, r1, m, turn=0, flat=.62):
    """A coat, skirt or shirt: a tube with folds around a figure."""
    n, rows = 96, 14; vs = []; fs = []; k = R.random() * 9
    for j in range(rows):
        f = j / (rows - 1); r = r0 + (r1 - r0) * f ** 1.3
        for i in range(n): a = i / n * math.tau; q = r * (1 + .07 * (1 - f) * math.sin(a * 9 + k) + .03 * (1 - f) * math.sin(a * 17 + k * 2)); vs.append((math.cos(a) * q, math.sin(a) * q * flat, z0 + (z1 - z0) * f))
    for j in range(rows - 1):
        for i in range(n): fs.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    me = bpy.data.meshes.new('c'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('c', me); S.collection.objects.link(o); o.location = (x, y, 0); o.rotation_euler[2] = turn; o.modifiers.new('t', 'SOLIDIFY').thickness = .008; return done(o, m, True)
def bottles(a, b, y, z, gap, hues, h=.26, r=.035, step=.085):
    ms = [mat(c, .08, glass=0) for c in hues]; cap = mat('#d8d8d8', .3, 1); x = a + r; i = 0
    while x < b: m = ms[int((x - a) / (b - a) * len(ms) * .999)]; cyl(x, y, z, r, h * .62, m); cyl(x, y, z + h * .62, r, h * .2, m, r * .4); cyl(x, y, z + h * .8, r * .4, h * .16, cap); x += step; i += 1
def books(a, b, y, z, gap):
    x = a
    while x < b - .05:
        w = R.uniform(.018, .05); h = gap * R.uniform(.62, .86); c = R.choice(['#7d2027', '#1f3d5c', '#d9b04a', '#2c5a47', '#e8e0cf', '#b5532a', '#3a2c4d', '#ce7f8a', '#20242c', '#5f86a5']); box(x + w / 2, y - R.uniform(0, .03), z, w - .003, .2, h, mat(c, .6), .004)
        if h > gap * .7: box(x + w / 2, y - .135, z + h * .7, w * .7, .005, .02, mat('#e6c667', .3, 1), 0)
        x += w
def neon(s, x, y, z, size, c, most=4):
    """Letters that shine in their colour, with a wider dark shape behind them, so that they can be read before any shop."""
    text(s, x, y, z, size, glow(c, 1.9), most); o = text(s, x, y + .03, z, size, mat('#0b0b10', .7), most); o.data.offset = .012 if size < .25 else .02
    lamp(x, y - .12, z - .1, 5, [((int(c[k:k + 2], 16) / 255) ** 2.2) for k in (1, 3, 5)], .5, (x, y + 1, z - .6))
def plant(x, y, z, r, n=26, c=('#2f7a35', '#1d5a2c')):
    for i in range(n): a = R.uniform(0, math.tau); t = R.uniform(.2, 1.2); q = r * R.uniform(.5, 1); sph(x + math.cos(a) * q * .6, y + math.sin(a) * q * .5, z + math.sin(t) * q, r * .3, mat(R.choice(c), .4), (.32, .07, 1), (0, R.uniform(.2, 1) * (1 if math.cos(a) > 0 else -1), a))
def front(): globals()['layer'] = 'front'
def rear(): globals()['layer'] = 'back'
def plinth(m, h=.32, y=.55, deep=.8): box(0, y, 0, 7.6, deep, h, m, .01)

def bakery():
    w = wood(); room(tiles('#e9e2d0', '#a89c84'), wood('#6d4526', '#4a2d18'), e=85); crust = [mat(c, .55, bump=.5, scale=14, second=d) for c, d in (('#b8702c', '#7a3f14'), ('#d09347', '#93571f'), ('#8a4b1d', '#57290d'))]
    def bread(a, b, y, z, g):
        x = a + .16
        while x < b - .1: r = R.uniform(.1, .15); sph(x, y, z + r * .55, r, R.choice(crust), (1.15, .85, .62)); [box(x + d, y - .02, z + r * 1.1, .012, r * 1.1, .012, mat('#f0dcb4', .9), .004, (0, 0, .5)) for d in (-.05, .02)]; x += r * 2.35
    for x in (-2.3, 0, 2.3): shelf(x, 3.6, 1.0, 2.1, 4, .42, .45, w, bread, back=mat('#f3e4c4', .6)); strip(x, 3.4, 2.66, 1.9, glow('#ffd9a0', 8))
    box(0, 2.3, 0, 6.4, .6, 1.0, wood('#a9713f', '#7a4b26')); box(0, 2.3, 1.0, 6.5, .66, .05, mat('#efe9dd', .15)); [cyl(x, 1.9, 2.5, .2, .18, mat('#b4552d', .3, 1), .06) for x in (-1.6, 0, 1.6)]; [sph(x, 1.9, 2.5, .07, glow('#ffe0ac', 25)) for x in (-1.6, 0, 1.6)]
    front(); plinth(w)
    for i, x in enumerate((-2.4, -1.6, -.75, .75, 1.6, 2.4)):
        cyl(x, .5, .32, .3, .1, mat('#a87b43', .8, bump=.6, scale=40), .34)
        for k in range(7): a = k * .9; sph(x + math.cos(a) * .17 * (k > 0), .5 + math.sin(a) * .14 * (k > 0), .47 + (.08 if k == 0 else 0), .095, crust[i % 3], (1.25, .8, .7), (0, 0, a))
    for r, z in ((.26, .32), (.2, .5), (.14, .66)): cyl(0, .5, z, r, .15, mat('#f7e9ea', .35)); [sph(math.cos(k * .7) * r * .85, .5 + math.sin(k * .7) * r * .85, z + .17, .026, mat('#c4122c', .1)) for k in range(9)]
    for x in (-1.2, 1.2):
        for q, (dx, dz) in enumerate(((-.12, 0), (.12, 0), (0, -.14))): tor(x + dx, .75, 1.75 + dz, .13, .035, crust[0])
        rod((x, .75, 1.88), (x, .75, 3.4), .004, mat('#cccccc', .3, 1))
    neon('BACKWERK', 0, .8, 2.35, .34, '#ffb14a', 2.0)
def spaeti():
    room('#20303c', tiles('#c9ccd0', '#6a7078', .4, .4), warm=(.75, .9, 1), e=60)
    for n, x in enumerate((-2.55, -1.28, 0, 1.28, 2.55)):
        box(x, 3.75, 0, 1.24, .7, 2.75, mat('#16181d', .3, .6)); box(x, 3.4, .25, 1.1, .02, 2.05, glow('#dfefff', .7), 0)
        for r in range(5): box(x, 3.25, .28 + r * .41, 1.1, .3, .015, mat('#c8d0d8', .3, 1)); bottles(x - .52, x + .52, 3.2, .3 + r * .41, .4, [['#1f8f3c', '#d3491f', '#e8b71f'], ['#7a3b12', '#c21f2e', '#1467c8'], ['#19a7b8', '#e85fa2', '#f1f1f1']][(n + r) % 3], .32, .04, .092)
        box(x, 3.36, 2.42, 1.14, .04, .24, glow(['#ff2f6d', '#17c7ff', '#ffb300', '#17c7ff', '#ff2f6d'][n], 3))
    front(); plinth(mat('#22262c', .4)); hues = ['#e2231a', '#ffcc00', '#0077c8', '#3ba935', '#8a2be2', '#ff7a00']
    for s in (-1, 1):
        for i in range(3):
            for j in range(3 - i): x = s * (2.5 - j * .5 - i * .25); box(x, .55, .32 + i * .31, .46, .36, .29, mat(['#c8102e', '#e0a100', '#0a7d3c'][(i + j) % 3], .4)); bottles(x - .19, x + .19, .47, .47 + i * .31, .3, ['#5b2d0e'], .24, .032, .078)
    for i in range(14): x = -1.05 + (i % 7) * .35; o = box(x, .5 + .2 * (i // 7), .32 + .3 * (i // 7), .27, .1, .38, mat(hues[i % 6], .22, .5), .045, (0, 0, R.uniform(-.2, .2))); box(x, .43 + .2 * (i // 7), .47 + .3 * (i // 7), .2, .02, .08, mat('#ffffff', .4), .008)
    neon('SPÄTI', 0, .7, 2.3, .62, '#ff2f7d', 2.6); neon('IMMER OFFEN. ANDERS ALS ÄMTER.', 0, .7, 1.82, .17, '#26d9ff', 2.9)
def doener():
    room(tiles('#f2f2ee', '#9aa0a6'), '#5a1e1a', warm=(1, .8, .55), e=80); st = mat('#c9ccd1', .22, 1); box(0, 2.5, 0, 7, .7, .95, st); box(0, 2.5, .95, 7.1, .76, .05, st)
    for x, s in ((-1.5, 1), (.1, 1.15), (1.7, .9)):
        for i in range(26): z = 1.12 + i * .045 * s; r = (.13 + .17 * (i / 25) ** .8) * s * R.uniform(.94, 1.06); cyl(x + R.uniform(-.01, .01), 2.6, z, r, .05 * s, mat(R.choice(['#7a3714', '#9a4d1d', '#5a2409', '#b0642b']), .3, bump=.9, scale=30), r * 1.05, v=28)
        cyl(x, 2.6, 1.0, .3, .06, st); rod((x, 2.6, 1), (x, 2.6, 2.7), .015, st); box(x, 3.0, 1.1, .5, .06, 1.25, glow('#ff4a12', 7)); lamp(x, 1.9, 1.7, 14, (1, .5, .2), .3, (x, 2.6, 1.7))
    for i in range(9): x = -2.8 + i * .7; cyl(x, 2.22, 1.0, .2, .1, st, .23); [sph(x + R.uniform(-.13, .13), 2.22 + R.uniform(-.1, .1), 1.11, .05, mat(['#3f9a35', '#d0261c', '#f2f0e4', '#7b2560', '#e8952b'][i % 5], .4), (1.2, 1, .6)) for _ in range(14)]
    for i, (n, p) in enumerate((('DÖNER', '9,50'), ('DÜRÜM', '11,00'), ('HALLOUMI', '10,50'), ('KOALITION', 'n. V.'))): x = -2.4 + i * 1.6; box(x, 3.95, 2.25, 1.45, .05, .8, glow('#fff1d2', 1.1)); text(n, x, 3.9, 2.8, .2, mat('#a5150f', .5), 1.2); text(p, x, 3.9, 2.5, .24, mat('#1b1b1b', .5), 1.1)
    front(); plinth(tiles('#b3201a', '#f2e6d8', .15, .15))
    for x in (-2.2, 2.2): cyl(x, .5, .32, .24, .12, st, .3); [sph(x + R.uniform(-.2, .2), .5 + R.uniform(-.15, .15), .47 + R.uniform(0, .1), .08, mat(R.choice(['#cf1f17', '#e3b51e', '#3c8f30']), .15)) for _ in range(20)]
    neon('MIT ALLES', 0, .7, 2.3, .46, '#ff5a1f', 2.8); neon('AUßER MEHRHEIT', 0, .7, 1.85, .2, '#5dff8a', 2)
def bookshop():
    w = wood('#5a3a22', '#3b2413'); room('#24382f', wood('#8a6239', '#5f3f22'), warm=(1, .82, .58), e=75)
    for x in (-2.55, -.85, .85, 2.55): shelf(x, 3.75, .3, 1.64, 6, .42, .36, w, books, back=mat('#2a1a0f', .7)); strip(x, 3.54, 2.84, 1.5, glow('#ffcf8a', 9))
    rod((-1.7, 3.2, .1), (-1.35, 3.5, 2.7), .025, w); rod((-1.3, 3.2, .1), (-.95, 3.5, 2.7), .025, w); [rod((-1.68 + i * .042, 3.21 + i * .036, .35 + i * .3), (-1.28 + i * .042, 3.21 + i * .036, .35 + i * .3), .018, w) for i in range(8)]
    front(); plinth(w)
    for i, (t, c, k) in enumerate((('WIE ICH\nNICHTS\nSAGTE', '#c22a2a', '#fff4dc'), ('DAS\nLEERE\nVERSPRECHEN', '#f2c230', '#1b1b1b'), ('AKTEN\nZEICHEN\nXY', '#1d4f7a', '#ffffff'), ('SITZUNG\nOHNE\nENDE', '#1f1f26', '#ff9d2e'), ('KRÜMEL\nDER\nMACHT', '#e9e2d3', '#8c1d3b'))):
        x = -2.3 + i * 1.15; o = box(x, .55, .34, .5, .07, .72, mat(c, .35), .008, (-.14, 0, 0)); q = text(t, x, .485, .72, .1, mat(k, .5), .42); q.rotation_euler[0] -= .14
        for j in range(4): box(x + R.uniform(-.02, .02), .28, .32 + j * .035, .4, .24, .033, mat(R.choice(['#c22a2a', '#f2c230', '#1d4f7a', '#e9e2d3']), .5), .004, (0, 0, R.uniform(-.2, .2)))
    neon('BÜCHER', -1.3, .75, 2.4, .36, '#ffc35c', 1.9); box(1.4, .8, 2.0, 1.75, .04, .72, mat('#15211b', .8)); text('WAHLPROGRAMME:\nREGAL FANTASY', 1.4, .77, 2.36, .17, mat('#f4f0e2', .8, emit=.5), 1.55)
def fashion():
    room('#d8d2cb', '#b9a898', '#efeae4', warm=(1, .93, .84), e=95); g = mat('#c9a154', .2, 1)
    for x in (-2.1, 2.1):
        rod((x - .8, 3.2, 1.75), (x + .8, 3.2, 1.75), .015, g); [rod((x + s * .8, 3.2, 0), (x + s * .8, 3.2, 1.75), .015, g) for s in (-1, 1)]
        for i in range(14): c = R.choice(['#1e2a44', '#8d2f3c', '#e7dfd2', '#3d5b4a', '#c98c3b', '#201d22', '#a7b4c4']); cloth(x - .7 + i * .108, 3.2, .75, 1.68, .24, .07, mat(c, .8, bump=.1, scale=60), math.pi / 2, .2)
    box(0, 3.9, .5, 1.6, .06, 2.2, mat('#eef2f5', .02, 1)); [box(0, 3.88, z, 1.7, .08, .05, g) for z in (.47, 2.68)]
    front(); plinth(mat('#f2eee8', .25)); skin = mat('#f1ece6', .28); b = lambda c: mat(c, .75, bump=.12, scale=90)
    for i, x in enumerate((-2.1, -.75, .75, 2.1)):
        body(x, .55, skin, (-.3, .15, -.15, .3)[i], i % 2, .32); t = (-.3, .15, -.15, .3)[i]
        if i == 0: cloth(x, .55, .72, 1.78, .33, .205, b('#a3222f'), t); cloth(x, .55, 1.28, 1.36, .24, .235, mat('#1c1a1d', .3), t)
        elif i == 1: cloth(x, .55, 1.12, 1.79, .24, .2, b('#22304f'), t); cloth(x, .55, .38, 1.2, .2, .2, b('#5d6470'), t)
        elif i == 2: cloth(x, .55, .5, 1.36, .5, .15, b('#e3b03a'), t, .8); cloth(x, .55, 1.3, 1.78, .165, .2, b('#f4efe6'), t)
        else: cloth(x, .55, .95, 1.79, .3, .21, b('#2f6b58'), t); cloth(x, .55, 1.62, 1.8, .16, .1, b('#e9dcc5'), t, .9)
        lamp(x, -.1, 3.2, 28, (1, .94, .86), .15, (x, .55, 1.3))
    text('MODE FÜR JEDE WENDE', 0, .85, 2.62, .24, mat('#c9a154', .2, 1, .4), 4)
def flowers():
    w = wood('#c2b49a', '#8d8068'); room('#31493c', tiles('#8f7f70', '#5a4e44', .3, .3), warm=(1, .9, .75), e=95); leaf = [mat(c, .4) for c in ('#2f8a3a', '#1f6a30', '#5aa548')]
    def bunch(x, y, z, c, n=13, r=.17, kind=0):
        for i in range(n):
            a = i * 2.4; q = r * math.sqrt(i / n); px, py, pz = x + math.cos(a) * q, y + math.sin(a) * q, z + .34 - q * .5 + R.uniform(-.03, .03); rod((x, y, z), (px, py, pz), .005, leaf[1]); m = mat(c, .5)
            if kind: [sph(px + math.cos(k) * .035, py - .015, pz + math.sin(k) * .035, .028, m, (1, .4, 1)) for k in (0, 1.05, 2.1, 3.15, 4.2, 5.25)]; sph(px, py - .03, pz, .02, mat('#f5b81c', .6))
            else: sph(px, py, pz, .048, m, (1, 1, .85)); tor(px, py - .01, pz + .012, .03, .014, m, (.5, 0, 0))
        for i in range(8): a = i * .8; sph(x + math.cos(a) * r, y + math.sin(a) * r, z + .16, .1, leaf[i % 3], (.35, .08, 1), (0, .5 * math.cos(a), a))
    hue = ['#e8265a', '#ffb3cf', '#ffcf2b', '#ffffff', '#b04ee0', '#ff6a2b', '#d01030', '#6d7bff']
    for r in range(3):
        box(0, 3.8 - r * .55, .0, 7, .55, 1.55 - r * .5, w)
        for i in range(9): x = -3 + i * .75 + r * .1; cyl(x, 3.75 - r * .55, 1.55 - r * .5, .1, .24, mat('#9aa4a8', .25, 1), .13); bunch(x, 3.75 - r * .55, 1.75 - r * .5, hue[(i * 3 + r) % 8], 12, .19, (i + r) % 2)
    for x in (-2.5, -.9, .9, 2.5): cyl(x, 2.4, 2.75, .16, .14, mat('#c96f3e', .7), .2); plant(x, 2.4, 2.75, .4, 34)
    front(); plinth(w)
    for i, x in enumerate((-2.45, -1.65, -.85, 0, .85, 1.65, 2.45)): cyl(x, .5, .32, .13, .28, mat(['#d3d7d4', '#c96f3e', '#2d3b4d'][i % 3], .3), .18); bunch(x, .5, .55, hue[i], 20, .27, i % 2)
    neon('BLUMEN', 0, .75, 2.45, .4, '#ff6fae', 2.4); neon('ENTSCHULDIGUNGEN AB 19 €', 0, .75, 2.05, .17, '#9dff7a', 2.4)
def androids():
    room('#0c1322', mat('#0a0d16', .06), '#05070c', warm=(.35, .65, 1), e=34); cy = glow('#19dcff', 10); mg = glow('#ff2aa8', 9)
    for i in range(9): box(-3.6 + i * .9, 4.15, 0, .03, .03, 3.4, cy if i % 2 else mg, 0)
    for x in (-2.4, -.8, .8, 2.4): body(x, 3.1, mat('#8993a3', .18, 1), 0, 0, .15, cy); cyl(x, 3.1, 0, .42, .15, mat('#1a2030', .2, .8)); tor(x, 3.1, .16, .4, .014, mg, (0, 0, 0))
    front(); plinth(mat('#0e1220', .08))
    for i, x in enumerate((-1.75, 0, 1.75)):
        c = (cy, mg, cy)[i]; body(x, .62, (mat('#eef2f7', .12), mat('#c98f3a', .16, 1), mat('#eef2f7', .12))[i], 0, i == 1, .42, c); cyl(x, .62, .32, .46, .1, mat('#1b2133', .15, .9)); tor(x, .62, .43, .44, .016, c, (0, 0, 0)); tor(x, .62, 2.42, .44, .016, c, (0, 0, 0)); cyl(x, .62, 2.42, .46, .16, mat('#1b2133', .15, .9)); sph(x, .5, 1.72, .045, c, (1, .4, 1))
        lamp(x, .1, 2.35, 16, (.7, .9, 1), .2, (x, .62, 1.2)); [rod((x + s * .45, .62, .4), (x + s * .45, .62, 2.45), .008, mat('#bcd8ff', .1, 1)) for s in (-1, 1)]
    neon('BERATER 2.0', 0, .85, 2.82, .3, '#19dcff', 2.6); [text(t, x, .2, .2, .1, glow('#ffffff', 2), 1.3) for t, x in (('NICKT IMMER', -1.75), ('KOSTET MEHR', 0), ('WEISS NICHTS', 1.75))]
def implants():
    room('#e9eef2', mat('#dfe6ec', .08), '#f7fafc', warm=(.85, .95, 1), e=80); st = mat('#d5dbe2', .15, 1); dk = mat('#23272f', .3, .5); cy = glow('#12d7e8', 8); rd = glow('#ff375f', 7)
    for i in range(5):
        x = -2.8 + i * 1.4; box(x, 3.9, .7, 1.1, .16, 1.9, mat('#ffffff', .2), .05); tor(x, 3.78, 1.75, .36, .018, (cy, rd)[i % 2])
        if i % 2: sph(x, 3.7, 1.75, .22, mat('#ffffff', .05)); sph(x, 3.52, 1.75, .11, cy, (1, .4, 1)); sph(x, 3.47, 1.75, .05, dk, (1, .4, 1))
        else: [box(x + d, 3.72, 1.62 + .1 * abs(j % 3 - 1), .07, .07, .3, st, .02) for j, d in enumerate((-.18, -.06, .06, .18))]; box(x, 3.72, 1.42, .4, .1, .24, st, .04)
    front(); plinth(mat('#ffffff', .12)); strip(0, .14, .3, 7, cy)
    for j in range(17):  # the spine
        z = .52 + j * .092; x = .1 * math.sin(j * .32); k = 1.25 - j * .035; cyl(x, .5, z, .085 * k, .055, st); [sph(x + s * .13 * k, .53, z + .03, .05 * k, st, (1.5, .5, .45)) for s in (-1, 1)]; cyl(x, .5, z + .056, .075 * k, .03, cy)
    cyl(0, .5, .32, .3, .16, dk); text('RÜCKGRAT', 0, .5, 2.42, .26, glow('#12d7e8', 5), 1.6); text('SELTEN. KAUM GEBRAUCHT.', 0, .5, 2.2, .1, mat('#23272f', .5), 1.6)
    for s in (-1, 1):
        x = s * 1.75; cyl(x, .5, .32, .24, .3, dk); rod((x, .5, .6), (x, .5, 1.0), .065, st); sph(x, .5, 1.02, .085, dk); rod((x, .5, 1.05), (x + s * .1, .45, 1.48), .055, mat('#ffffff', .15)); tor(x + s * .05, .475, 1.26, .062, .012, cy, (0, s * .2, 0)); box(x + s * .12, .44, 1.48, .19, .07, .2, st, .03)
        for j in range(4): a = x + s * .12 - .075 + j * .05; rod((a, .43, 1.68), (a + (j - 1.5) * .02, .41, 1.79), .016, dk); sph(a + (j - 1.5) * .02, .41, 1.79, .019, cy); rod((a + (j - 1.5) * .02, .41, 1.79), (a + (j - 1.5) * .045, .38, 1.9), .014, st)
        rod((x + s * .03, .43, 1.55), (x - s * .08, .4, 1.68), .018, st); text(('LINKE HAND', 'RECHTE HAND')[s > 0], x, .3, .5, .09, glow('#ff375f', 3), .9)
def records():
    room('#3a2030', wood('#7a4a2a', '#4d2c17'), warm=(1, .7, .5), e=60); bl = mat('#08080a', .18); hue = ['#e84a27', '#f2b632', '#23a0a0', '#d63a78', '#f0ead8', '#3b56b0']
    for j in range(3):
        for i in range(9):
            x = -3 + i * .75; z = 1.15 + j * .68; a, b = R.sample(hue, 2); box(x, 4.1, z, .6, .02, .6, mat(a, .5), .003); k = (i + j) % 4
            if k == 0: cyl(x, 4.09, z + .28, .2, .01, mat(b, .5), rot=(math.pi / 2, 0, 0))
            elif k == 1: [box(x, 4.08, z + .08 + q * .13, .6, .01, .06, mat(b, .5), 0) for q in range(4)]
            elif k == 2: box(x, 4.08, z + .15, .3, .01, .3, mat(b, .5), 0, (0, .78, 0))
            else: [tor(x, 4.08, z + .3, q, .014, mat(b, .5)) for q in (.08, .15, .22)]
    for x in (-2.2, 0, 2.2): box(x, 2.8, .0, 1.9, .7, .8, wood()); [box(x - .85 + q * .05, 2.75, .62, .012, .55, .5, mat(R.choice(hue), .5), .002, (0, .08, 0)) for q in range(35)]
    front(); plinth(wood('#4a2b1a', '#2d190e'))
    for s in (-1, 1):
        x = s * 2.2; box(x, .6, .32, .62, .45, 1.15, wood('#a8652f', '#6e3d18'), .02); [(tor(x, .37, z, r, .022, mat('#c9c9cc', .2, 1)), cyl(x, .38, z - .01, r, .02, bl, rot=(math.pi / 2, 0, 0)), sph(x, .37, z, r * .4, mat('#26262b', .3))) for z, r in ((.72, .22), (1.2, .12))]
    for x, c in ((-1.0, '#e84a27'), (0, '#f2b632'), (1.0, '#23a0a0')): tor(x, .6, 1.15, .36, .004, bl); cyl(x, .6, 1.145, .37, .012, bl, rot=(math.pi / 2, 0, 0)); [tor(x, .592, 1.15, q, .0025, mat('#3a3a40', .15, .6)) for q in (.17, .21, .25, .29, .33)]; cyl(x, .588, 1.145, .125, .012, mat(c, .4), rot=(math.pi / 2, 0, 0)); rod((x, .6, .32), (x, .6, .8), .012, mat('#c9c9cc', .2, 1))
    neon('ALTE PLATTEN', 0, .75, 2.42, .36, '#ffb02e', 3); neon('IMMER DIESELBEN', 0, .75, 2.02, .2, '#ff4f9a', 2)
def bikes():
    room(mat('#6f6a66', .9, bump=.4, scale=3, second='#5b5753'), '#3d4046', warm=(.95, .95, 1), e=80); st = mat('#d0d4da', .18, 1); ty = mat('#101012', .7)
    def bike(x, y, z, c, k=1, lit=None):
        m = mat(c, .15, .3); P = lambda a, b: (x + a * k, y, z + b * k); a, b, bb, se, he = (-.52, .34), (.52, .34), (-.06, .3), (-.2, .84), (.36, .86)
        for q in (a, b):
            tor(*P(*q), .33 * k, .02 * k, ty); tor(*P(*q), .305 * k, .011 * k, lit or st); sph(*P(*q), .03 * k, st)
            for i in range(18): t = i / 18 * math.tau; rod(P(*q), P(q[0] + math.cos(t) * .3, q[1] + math.sin(t) * .3), .0016 * k, st)
        for p, q, r in ((bb, se, .018), (bb, he, .021), (se, he, .018), (se, a, .011), (bb, a, .012), (he, b, .015), (se, (-.23, .95), .013), (he, (.34, .98), .014)): rod(P(*p), P(*q), r * k, m)
        box(x - .24 * k, y, z + .95 * k, .24 * k, .12 * k, .05 * k, ty, .02); rod((x + .34 * k, y - .25 * k, z + .98 * k), (x + .34 * k, y + .25 * k, z + .98 * k), .012 * k, st); [rod((x + .34 * k, y + s * .25 * k, z + .98 * k), (x + .25 * k, y + s * .27 * k, z + .95 * k), .016 * k, ty) for s in (-1, 1)]; tor(*P(*bb), .085 * k, .008 * k, st); rod((x - .06 * k, y - .08, z + .3 * k), (x + .06 * k, y - .08, z + .2 * k), .01 * k, st)
    for j in range(2): [bike(-2.3 + i * 1.55, 3.8, .95 + j * 1.05, R.choice(['#e8e4da', '#1c8f8a', '#d94a2b', '#26304a', '#e5b72e']), .85) for i in range(4)]; [box(-2.3 + i * 1.55, 4.05, 1.4 + j * 1.05, .06, .3, .06, st) for i in range(4)]
    front(); plinth(mat('#2a2d33', .35)); bike(-1.45, .5, .32, '#12d7e8', 1.28, glow('#12e7ff', 7)); bike(1.45, .5, .32, '#ff3d7f', 1.28, glow('#ff3d8f', 7))
    neon('ZWEIRAD', 0, .8, 2.45, .4, '#c8ff3d', 2.4); neon('DER RADWEG ENDET HIER', 0, .8, 2.08, .16, '#ffffff', 2.2)
def arcade():
    room('#1a0f2e', mat('#160c26', .1, second='#2b1450', scale=2), '#08050f', warm=(.7, .35, 1), e=30); gl = ['#19dcff', '#ff2aa8', '#ffcf1f', '#5dff6a', '#ff5a1f']
    def cab(x, y, z, i, k=1):
        c, d = gl[i % 5], gl[(i + 2) % 5]; b = mat('#15151d', .3); [box(x + s * .33 * k, y, z, .03, .7 * k, 1.75 * k, mat(d, .3), .01) for s in (-1, 1)]; box(x, y + .05, z, .63 * k, .6 * k, .85 * k, b); box(x, y + .15 * k, z + .85 * k, .63 * k, .4 * k, .9 * k, b); s = y - .07 * k
        box(x, s, z + .98 * k, .52 * k, .02, .42 * k, glow('#0a1440', 1.4)); [box(x - .2 * k + q * .08 * k, s - .015, z + (1.0 + .05 * ((q * 3 + i) % 5)) * k, .05 * k, .01, .04 * k, glow(gl[(q + i) % 5], 5), 0) for q in range(6)]; [box(x - .17 * k + q * .11 * k, s - .015, z + 1.28 * k, .06 * k, .01, .05 * k, glow(c, 5), 0) for q in range(4)]
        box(x, s - .03, z + 1.5 * k, .6 * k, .05, .22 * k, glow(c, 3.5)); box(x, y - .3 * k, z + .82 * k, .62 * k, .3 * k, .05, mat('#23232e', .3), .01, (.2, 0, 0)); rod((x - .15 * k, y - .32 * k, z + .85 * k), (x - .15 * k, y - .34 * k, z + .98 * k), .01, mat('#cccccc', .2, 1)); sph(x - .15 * k, y - .34 * k, z + .99 * k, .032 * k, mat('#e01030', .1)); [cyl(x + (.02 + q * .09) * k, y - .32 * k, z + .87 * k, .028 * k, .025, glow(gl[(q + i) % 5], 3)) for q in range(3)]
    for i in range(8): cab(-3.05 + i * .87, 3.5, 0, i, 1.1)
    for i in range(3): strip(0, 1.5 + i * .9, 3.42, 7.4, glow(gl[i], 7), .04)
    front(); plinth(mat('#120a20', .15)); t = [('KOALITIONS-\nPOKER', -1.95, 0), ('PULT\nFIGHTER', 0, 1), ('SCHULDEN-\nTETRIX', 1.95, 2)]
    for s, x, i in t: cab(x, .62, .32, i, 1.12); text(s, x, .5, 2.1, .085, mat('#08080c', .6), .62)
    neon('SPIELHALLE', 0, .8, 2.75, .36, '#ff2aa8', 3)
def cafe():
    w = wood('#a9744a', '#76492a'); room(mat('#7f4433', .85, bump=.35, scale=6, second='#6b372a'), wood('#c29a6c', '#94703f'), warm=(1, .78, .5), e=60); st = mat('#d4d7db', .14, 1); wh = mat('#fbf8f2', .15); br = mat('#c08a3a', .2, 1)
    box(0, 3.3, 0, 5.4, .7, 1.05, mat('#23483f', .35)); box(0, 3.3, 1.05, 5.6, .8, .06, wood('#d6b083', '#b08555')); box(-.9, 3.35, 1.11, .95, .5, .5, st, .04); [cyl(-1.2 + q * .3, 3.07, 1.22, .035, .12, mat('#222222', .3)) for q in range(3)]; [cyl(-1.25 + q * .1, 3.35, 1.61, .04, .06, wh, .05) for q in range(8)]; sph(.2, 3.3, 1.35, .15, mat('#7a4a28', .3), (1, 1, 1.4))
    for j in range(2): box(1.2, 4.05, 1.65 + j * .5, 3, .25, .04, w); [cyl(-.1 + q * .2, 4.05, 1.69 + j * .5, .05, .1 + .12 * (q % 3), mat(R.choice(['#f4efe4', '#d29b4a', '#5a7d6c', '#b04a35']), .3)) for q in range(14)]
    box(-1.9, 4.1, 1.65, 1.7, .05, 1.05, mat('#17191a', .9)); text('LATTE  6,90\nMILCH EXTRA\nMEINUNG GRATIS', -1.9, 4.06, 2.18, .17, mat('#f2efe6', .9, emit=.4), 1.5)
    for x in (-2.2, -.75, .75, 2.2): rod((x, 2.1, 2.45), (x, 2.1, 3.5), .006, br); cyl(x, 2.1, 2.3, .2, .2, br, .05); sph(x, 2.1, 2.31, .07, glow('#ffd08a', 30)); lamp(x, 2.1, 2.2, 16, (1, .75, .45), .2, (x, 2.1, 0))
    front(); box(0, .3, 0, 7.6, .5, .32, w)
    for x in (-1.7, 1.7):
        cyl(x, .6, .95, .42, .035, wh); rod((x, .6, 0), (x, .6, .95), .03, mat('#1d1d20', .4, 1)); [(cyl(x + s * .17, .5, .985, .085, .012, wh), cyl(x + s * .17, .5, .997, .035, .065, wh, .055), cyl(x + s * .17, .5, 1.055, .048, .004, mat('#5a2f14', .3)), tor(x + s * .235, .5, 1.03, .022, .006, wh)) for s in (-1, 1)]; cyl(x, .68, .985, .05, .12, mat('#2d6a62', .2), .035); plant(x, .68, 1.09, .16, 12)
        for s in (-1, 1): X = x + s * .72; cyl(X, .75, .52, .2, .04, w); [rod((X + math.cos(a) * .16, .75 + math.sin(a) * .16, .52), (X + math.cos(a) * .2, .75 + math.sin(a) * .2, 0), .014, w) for a in (.8, 2.4, 3.9, 5.5)]; tor(X + s * .16, .75, .82, .2, .014, w, (math.pi / 2, 0, 1.2))
    cyl(0, .4, .32, .2, .3, mat('#c96f3e', .7), .25); plant(0, .4, .62, .62, 46); neon('CAFÉ KOMPROMISS', 0, .8, 2.5, .32, '#ffdf9a', 3.2); neon('NIEMAND SCHMECKT ES', 0, .8, 2.12, .17, '#ff8a5c', 2.2)

SHOPS = [bakery, spaeti, doener, bookshop, fashion, flowers, androids, implants, records, bikes, arcade, cafe]
def setup():
    S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    S.cycles.device = 'GPU'; S.cycles.samples = 160; S.cycles.use_denoising = True; S.cycles.max_bounces = 6; S.render.resolution_x, S.render.resolution_y = 928, 512; S.render.resolution_percentage = 100; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .35
    S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.03, .03, .05, 1)
for i, shop in enumerate(SHOPS):
    if ONLY and i not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); CACHE.clear(); S = bpy.context.scene; setup(); S.view_settings.exposure = {1: .9, 3: 1.35, 6: .8, 8: 1.4, 9: .9, 10: .9, 11: 1.0}.get(i, .35); R.seed(i + 3); shop()
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o; o.location = (0, -EYE, Z0 + H / 2); o.rotation_euler = (math.pi / 2, 0, 0); c.sensor_width = 36; c.lens = 36 * EYE / W; c.clip_start = .1
    for which in ('back', 'front'):
        for q in S.objects:
            if q.type in ('MESH', 'FONT'): q.visible_camera = q.get('layer', 'front') == which
        S.render.film_transparent = which == 'front'; S.render.filepath = f'{OUT}/{i:02d}-{which}.png'; bpy.ops.render.render(write_still=True)
    print('SHOP', i, shop.__name__, flush=True)
