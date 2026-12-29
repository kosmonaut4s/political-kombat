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

def ice():
    room(tiles('#f7dfe6', '#d9a9b8', .15, .15), tiles('#ffffff', '#e58aa5', .3, .3), '#f4eef0', warm=(1, .9, .92), e=70); st = mat('#d8dbe0', .15, 1); hue = ['#f6b6c8', '#8fd3b6', '#f3e3a1', '#8a5a3c', '#b79be0', '#f58a5c', '#f4f0e6', '#6fb7e8']
    box(0, 2.6, 0, 6.6, .8, .95, mat('#ff7fa6', .25)); box(0, 2.55, .95, 6.6, .9, .06, st)
    for i in range(12): x = -2.9 + i * .53; box(x, 2.45, 1.0, .46, .5, .06, st); [sph(x + R.uniform(-.12, .12), 2.45 + R.uniform(-.12, .12), 1.1, .12, mat(hue[i % 8], .6, bump=.4, scale=18), (1, 1, .7)) for _ in range(5)]
    for i, (n, p) in enumerate((('VANILLE', '3,20'), ('FREIBIER', 'aus'), ('KALTER KAFFEE', '4,10'), ('BRAIN FREEZE', 'gratis'))): x = -2.4 + i * 1.6; box(x, 4.05, 2.1, 1.4, .05, .85, mat('#ffffff', .4, emit=.6)); text(n, x, 4.0, 2.7, .18, mat('#d2356b', .5), 1.2); text(p, x, 4.0, 2.4, .24, mat('#2a2a35', .5), 1.1)
    front(); plinth(mat('#ffd3df', .25))
    for k, x in enumerate((-2.0, 0, 2.0)):
        cyl(x, .55, .34, .05, .8, mat('#d79a4f', .6, bump=.9, scale=26), .3)
        for q, (dx, dz) in enumerate(((-.17, 1.22), (.17, 1.22), (0, 1.48))): sph(x + dx, .55, dz, .24, mat(hue[(k * 3 + q) % 8], .55, bump=.35, scale=9))
        sph(x, .5, 1.76, .06, mat('#c4122c', .1))
    neon('EISZEIT', 0, .8, 2.62, .5, '#ff5fa8', 2.8); neon('SOZIALE KÄLTE, 14 SORTEN', 0, .8, 2.18, .17, '#6fe6ff', 2.7)
def barber():
    room(tiles('#1f2a30', '#0d1215', .3, .15), tiles('#f2f2f2', '#17171a', .45, .45), warm=(1, .9, .75), e=75); g = mat('#c9a154', .2, 1); le = mat('#7c1720', .35, bump=.2, scale=30); st = mat('#d4d7db', .12, 1)
    for x in (-2.2, 0, 2.2):
        box(x, 4.05, 1.0, 1.3, .05, 1.5, mat('#aebcc6', .03, 1)); [strip(x + s * .7, 3.98, 1.75, .04, glow('#fff0d0', 9), .04) for s in (-1, 1)]; [sph(x + s * .7, 3.95, z, .055, glow('#ffe6b8', 14)) for s in (-1, 1) for z in (1.1, 1.45, 1.8, 2.15, 2.5)]
        box(x, 3.8, .85, 1.5, .4, .06, wood()); bottles(x - .6, x + .6, 3.8, .91, .4, ['#2a7f6f', '#b5832e', '#7d2438', '#315a8c'], .24, .03, .11)
        cyl(x, 2.5, 0, .3, .06, st); cyl(x, 2.5, .06, .06, .4, st); box(x, 2.5, .46, .62, .6, .16, le, .06); box(x, 2.82, .6, .58, .14, .85, le, .06, (-.12, 0, 0)); box(x, 2.95, 1.42, .3, .1, .2, le, .04); [box(x + s * .36, 2.5, .72, .1, .5, .07, le, .03) for s in (-1, 1)]
    front(); plinth(wood('#3a2417', '#23150d'))
    for x in (-2.45, 2.45):
        cyl(x, .55, .34, .19, .1, st); cyl(x, .55, 1.96, .19, .1, st); sph(x, .55, 2.14, .15, glow('#fff2dc', 4))
        for i in range(38): t = i * .52; [box(x + math.cos(t + o) * .13, .55 + math.sin(t + o) * .13, .44 + i * .04, .09, .09, .045, m, .01, (0, 0, t + o)) for o, m in ((0, glow('#e2182c', 1.6)), (2.09, glow('#f4f4f4', 1.2)), (4.19, glow('#1c50d8', 1.8)))]
    for x, h in ((-1.1, '#4a2c17'), (0, '#d9b45a'), (1.1, '#1d1d22')): cyl(x, .55, .32, .1, .28, mat('#efe6da', .4), .07); sph(x, .55, .82, .2, mat('#efe6da', .4), (.85, .95, 1.2)); [sph(x + math.cos(a) * .12, .57 + math.sin(a) * .13, .98 + .05 * math.sin(a * 3), .11, mat(h, .5, bump=.9, scale=22), (1, 1, .8)) for a in [q * .7 for q in range(9)]]
    neon('DER SCHNITT', 0, .8, 2.55, .42, '#ff3a4c', 3.2); neon('HEUTE: KÜRZUNGEN ÜBERALL', 0, .8, 2.13, .17, '#ffffff', 2.7)
def pharmacy():
    room('#e9f3ef', '#cfdcd8', '#f6faf8', warm=(.92, 1, .97), e=85); w = mat('#ffffff', .25); hue = ['#e5484d', '#2f9e6b', '#2c6fbb', '#f2b632', '#ffffff', '#8b5cc7']
    def packs(a, b, y, z, g):
        x = a + .05
        while x < b - .12: v = R.uniform(.09, .18); h = g * R.uniform(.4, .8); box(x + v / 2, y, z, v, .2, h, mat('#fbfbfb', .4)); box(x + v / 2, y - .102, z + h * .25, v, .004, h * .3, mat(R.choice(hue), .4), 0); x += v + .012
    for x in (-2.5, -.85, .85, 2.5): shelf(x, 3.8, .35, 1.55, 6, .4, .34, w, packs, back=mat('#d8ebe3', .5)); strip(x, 3.6, 2.8, 1.4, glow('#e6fff6', 7))
    box(0, 2.5, 0, 5, .6, 1.0, mat('#1f9d63', .3)); box(0, 2.5, 1.0, 5.1, .7, .05, w)
    front(); plinth(mat('#1c8a57', .3))
    for k, x in enumerate((-2.25, -1.4, 1.4, 2.25)): cyl(x, .55, .34, .2, .62, mat(['#d9892b', '#3fa7d6', '#b5469a', '#6fbf3f'][k], .06), .2); cyl(x, .55, .96, .22, .14, w); box(x, .345, .5, .27, .01, .3, w, 0); text(['MUT', 'GEDULD', 'HUMOR', 'SCHLAF'][k], x, .33, .65, .075, mat('#16322a', .5), .25)
    for a, b in ((-.42, .34), (0, .34), (.42, .34), (-.21, .52), (.21, .52), (0, .7)): cyl(a - .095, .55, b - .005, .09, .19, mat('#e5484d', .15), rot=(0, math.pi / 2, 0)); sph(a + .1, .55, b + .09, .09, w, (1.6, 1, 1)); sph(a - .19, .55, b + .09, .09, mat('#e5484d', .15))
    box(0, .8, 1.15, .22, .06, .8, glow('#23ff8c', 5)); box(0, .8, 1.44, .8, .06, .22, glow('#23ff8c', 5))
    neon('APOTHEKE', 0, .8, 2.62, .42, '#3dffa0', 3); neon('GEGEN WAHLKAMPF HILFT NICHTS', 0, .8, 2.2, .16, '#ffffff', 2.9)
def clocks():
    w = wood('#4b2c18', '#2f1a0d'); room('#3b2230', w, warm=(1, .8, .5), e=85); g = mat('#d0a24a', .18, 1); f = mat('#f6eeda', .4, emit=.25); k = mat('#15110d', .5)
    def face(x, y, z, r, h, m, rim=g):
        cyl(x, y, z - .02, r, .05, f, rot=(math.pi / 2, 0, 0)); tor(x, y - .03, z, r, r * .09, rim)
        for i in range(12): a = i / 12 * math.tau; box(x + math.sin(a) * r * .8, y - .035, z + math.cos(a) * r * .8 - r * .05, r * .05, .01, r * .1, k, 0)
        for a, l, t in ((math.tau * (h + m / 60) / 12, .5, .06), (math.tau * m / 60, .78, .04)): rod((x, y - .05, z), (x + math.sin(a) * r * l, y - .05, z + math.cos(a) * r * l), r * t, k)
        sph(x, y - .05, z, r * .08, g)
    for i in range(16): face(-2.9 + (i % 8) * .83, 4.05, 1.55 + (i // 8) * .85 + .1 * (i % 2), R.uniform(.22, .33), R.randrange(12), R.randrange(60), R.choice([g, w, mat('#7d1f2a', .3), mat('#23465c', .3)]))
    for x in (-2.7, -1.35, 1.35, 2.7): box(x, 3.5, 0, .5, .4, 1.9, w, .02); box(x, 3.28, .35, .3, .02, .95, mat('#1a0f08', .2)); rod((x, 3.24, 1.25), (x + .05, 3.24, .6), .008, g); sph(x + .05, 3.24, .55, .08, g, (1, .3, 1)); face(x, 3.27, 1.6, .19, 11, 55)
    front(); plinth(w); face(0, .55, 1.25, .78, 11, 55); box(0, .6, .32, .5, .3, .2, w)
    for s in (-1, 1):
        for q, (x, r) in enumerate(((1.25, .24), (1.85, .3), (2.5, .22))): X = s * x; sph(X, .55, .38 + r, r, [g, mat('#b8272f', .15, .4), mat('#1e7f86', .15, .4)][q], (1, .5, 1)); face(X, .43, .38 + r, r * .82, 11, 55 + q); [sph(X + d * r * .7, .55, .42 + r * 1.95, r * .3, g) for d in (-1, 1)]; [rod((X + d * r * .5, .55, .45), (X + d * r * .75, .55, .32), .018, g) for d in (-1, 1)]
    neon('FÜNF VOR ZWÖLF', 0, .8, 2.62, .36, '#ffc14d', 3.4); neon('SEIT 1949 UNVERÄNDERT', 0, .8, 2.24, .17, '#ff6a5c', 2.5)
def aquarium():
    room('#06283d', '#0b2233', '#04121d', warm=(.3, .8, 1), e=45); hue = ['#ff8a1f', '#ffd23f', '#ff4f8b', '#5fe0ff', '#b57bff']
    def fish(x, y, z, r, c, d=1): m = mat(c, .25, emit=.5); sph(x, y, z, r, m, (1.35, .4, .8)); sph(x - d * r * 1.5, y, z, r * .55, m, (.6, .15, 1.2)); sph(x + d * r * .8, y - r * .33, z + r * .15, r * .13, mat('#ffffff', .1)); sph(x + d * r * .86, y - r * .42, z + r * .15, r * .07, mat('#08080a', .1))
    box(0, 4.0, .5, 7.4, .05, 2.5, glow('#0b7fb8', 1.3), 0); [strip(x, 2.9, 3.0, 2.2, glow('#8fe9ff', 6), .04) for x in (-2.4, 0, 2.4)]
    for i in range(34): fish(R.uniform(-3.2, 3.2), R.uniform(2.9, 3.8), R.uniform(.75, 2.7), R.uniform(.06, .15), R.choice(hue), R.choice((-1, 1)))
    for i in range(16): x = -3.2 + i * .43; [sph(x + .06 * math.sin(q * .9 + i), 3.4, .5 + q * .11, .06, mat(['#1f9e5a', '#3fcf7a', '#c0397b'][i % 3], .4, emit=.15), (.5, .5, 1.2)) for q in range(R.randrange(5, 15))]
    box(0, 3.4, .1, 7.4, .9, .42, mat('#c9a86a', .9, bump=.6, scale=20)); box(0, 2.8, 0, 7.4, .1, .5, mat('#0d1a24', .3))
    front(); plinth(mat('#0a1c2a', .3))
    sh = mat('#7f93a3', .3); sph(0, .6, 1.35, .42, sh, (2.5, .75, .85)); sph(.55, .56, 1.24, .3, mat('#e8eef2', .35), (2, .72, .6)); cyl(.0, .6, 1.62, .2, .42, sh, .02); [sph(-1.12, .6, 1.35 + s * .2, .2, sh, (.55, .2, 1.5), (0, s * -.5, 0)) for s in (-1, 1)]; [sph(.75, .6 + s * .26, 1.44, .035, mat('#050507', .05)) for s in (-1, 1)]; sph(.3, .35, 1.02, .2, sh, (.6, .8, 1.5), (0, .7, 0))
    [cyl(.62 + i * .06, .36, 1.17, .02, .05, mat('#ffffff', .2), .001) for i in range(6)]; box(.12, .28, 1.0, .1, .02, .26, mat('#c8142c', .3), .004); cyl(0, .6, .32, .22, .06, mat('#c9a154', .2, 1)); rod((0, .6, .35), (0, .6, 1.05), .02, mat('#c9a154', .2, 1))
    for x in (-2.35, 2.35): sph(x, .55, .74, .38, mat('#9fdcff', .02, glass=1)); fish(x, .55, .74, .14, '#ff8a1f', 1 if x < 0 else -1); cyl(x, .55, .32, .2, .08, mat('#c9a154', .2, 1))
    neon('HAIFISCHBECKEN', 0, .8, 2.62, .4, '#35d6ff', 3.4); neon('LOBBYISTEN BITTE NICHT FÜTTERN', 0, .8, 2.2, .16, '#ffd23f', 3)
def robopets():
    room('#ece8ff', '#c9c2ea', '#f6f4ff', warm=(.95, .92, 1), e=80); wh = mat('#f5f6fa', .18); gr = mat('#5c6270', .3, .7); hue = ['#ff4f9a', '#27d3ff', '#9dff4a', '#ffb52e']
    def dog(x, y, z, k, c):
        e = glow(c, 6); sph(x, y, z + .42 * k, .2 * k, wh, (1.5, 1, .95)); [(rod((x + a * .2 * k, y + b * .13 * k, z + .36 * k), (x + a * .24 * k, y + b * .13 * k, z + .05 * k), .04 * k, gr), sph(x + a * .25 * k, y + b * .13 * k, z + .05 * k, .06 * k, wh)) for a in (-1, 1) for b in (-1, 1)]
        sph(x + .32 * k, y - .06 * k, z + .72 * k, .19 * k, wh, (1.1, 1, .95)); box(x + .34 * k, y - .235 * k, z + .67 * k, .25 * k, .04 * k, .13 * k, mat('#0b0b12', .08), .02 * k); [box(x + (.34 + s * .06) * k, y - .26 * k, z + .705 * k, .05 * k, .01, .055 * k, e, .004) for s in (-1, 1)]; [sph(x + (.32 + s * .19) * k, y - .04 * k, z + .82 * k, .07 * k, gr, (.5, .7, 1.7)) for s in (-1, 1)]; rod((x - .28 * k, y, z + .5 * k), (x - .42 * k, y, z + .75 * k), .02 * k, gr); sph(x - .42 * k, y, z + .77 * k, .04 * k, e)
    def row(a, b, y, z, g):
        for i in range(3): dog(a + (b - a) * (i + .45) / 3, y, z, .46, hue[(i + int(z * 7)) % 4])
    for x in (-2.2, 0, 2.2): shelf(x, 3.6, .5, 2.0, 5, .47, .45, wh, row, back=mat('#d4ccf5', .5)); strip(x, 3.38, 2.88, 1.8, glow('#ffffff', 5))
    front(); plinth(mat('#7a63e0', .25)); dog(-1.9, .55, .32, 1.35, hue[0]); dog(-.25, .55, .32, 1.15, hue[1]); dog(1.6, .55, .32, 1.45, hue[2])
    neon('TIERISCH 2.0', 0, .8, 2.62, .42, '#c77bff', 3.2); neon('BELLT NUR NACH UPDATE', 0, .8, 2.2, .17, '#38e0ff', 2.6)
def lights():
    room('#171522', '#221d2e', '#0d0c14', warm=(1, .75, .5), e=25); br = mat('#c99a45', .18, 1); hue = ['#ffcf8a', '#ff7ab8', '#7ae4ff', '#ffe9c4', '#ff9d5c']
    for i in range(22): x = -3.1 + (i % 11) * .62; y = 2.4 + (i // 11) * 1.1; z = R.uniform(1.5, 2.75); r = R.uniform(.1, .22); rod((x, y, z), (x, y, 3.5), .006, br); m = glow(hue[i % 5], R.uniform(2, 5)); (sph(x, y, z, r, m) if i % 3 else cyl(x, y, z - r, r * 1.2, r * 1.4, m, r * .4)); tor(x, y, z, r * 1.02, .01, br, (0, 0, 0))
    for x in (-2.6, -1.3, 0, 1.3, 2.6): lamp(x, 2.8, 2, 16, (1, .75, .5), .4, (x, 3.6, 0)); cyl(x, 3.7, 0, .17, .03, br); rod((x, 3.7, 0), (x, 3.7, 1.15), .016, br); cyl(x, 3.7, 1.1, .3, .36, glow('#ffd9a8', 2.2), .18)
    front(); plinth(mat('#14121c', .2))
    for i, x in enumerate((-2.4, -1.25, 1.25, 2.4)): c = hue[i]; cyl(x, .55, .32, .17, .05, br); rod((x, .55, .35), (x, .55, .8), .018, br); sph(x, .55, 1.05, .26, glow(c, 2.4)); tor(x, .55, 1.05, .33, .012, br, (.5, i, 0)); tor(x, .55, 1.05, .38, .01, br, (1.4, i * .7, 0))
    cyl(0, .55, .34, .16, .22, mat('#9a9da5', .25, 1), .19); [tor(0, .55, .38 + q * .05, .185, .014, mat('#9a9da5', .25, 1), (0, 0, 0)) for q in range(4)]; sph(0, .55, 1.08, .42, mat('#fff1cf', .02, glass=1), (1, 1, 1.15)); [rod((s * .1, .55, .56), (s * .16, .55, 1.05), .008, br) for s in (-1, 1)]; [rod((-.16 + q * .053, .55, 1.05 + .07 * (q % 2)), (-.107 + q * .053, .55, 1.05 + .07 * ((q + 1) % 2)), .012, glow('#ffb040', 30)) for q in range(6)]
    neon('LICHTBLICK', 0, .8, 2.62, .44, '#ffd36b', 3); neon('ERLEUCHTUNG AUF RATEN', 0, .8, 2.2, .17, '#ff7ab8', 2.6)
def music():
    room(mat('#4b2230', .85, bump=.3, scale=8), wood('#7a5030', '#4a2e1a'), warm=(1, .8, .65), e=80); st = mat('#d6d8dd', .12, 1); bl = mat('#101014', .3)
    def guitar(x, y, z, k, c, tilt=0):
        m = mat(c, .1, .1); a = lambda u, v: (x + (u * math.cos(tilt) + v * math.sin(tilt)) * k, y, z + (v * math.cos(tilt) - u * math.sin(tilt)) * k)
        for u, v, r, s in ((0, .2, .22, 1), (0, .45, .16, 1), (-.13, .55, .08, 1), (.13, .55, .08, 1)): sph(*a(u, v), r * k, m, (1, .2, 1))
        rod(a(0, .5), a(0, 1.18), .028 * k, wood('#5b371e', '#3b2110')); p = a(0, 1.24); sph(*p, .07 * k, m, (.8, .3, 1.4)); [rod((a(o, .15)[0], y - .055 * k, a(o, .15)[2]), (a(o, 1.2)[0], y - .035 * k, a(o, 1.2)[2]), .0025 * k, st) for o in (-.018, -.006, .006, .018)]; [box(a(0, v)[0], y - .05 * k, a(0, v)[2], .13 * k, .03 * k, .035 * k, bl, .004, (0, tilt, 0)) for v in (.24, .36)]
    cs = ['#d6202e', '#f0b51f', '#1d6fd1', '#f3efe4', '#1fa36b', '#101014', '#ff6a1f', '#8a3fd1']
    for i in range(16): guitar(-3.05 + (i % 8) * .87, 4.0, .75 + (i // 8) * 1.3, .85, cs[(i * 3) % 8])
    for x in (-2.3, 2.3): [(box(x, 3.0, q * .62, .85, .4, .6, bl, .02), cyl(x, 2.79, q * .62 + .28, .23, .02, mat('#3a3a42', .8, bump=.8, scale=60), rot=(math.pi / 2, 0, 0)), tor(x, 2.78, q * .62 + .29, .24, .014, st)) for q in range(2)]
    front(); plinth(bl); rd = mat('#c4162a', .12, .2)
    cyl(0, .5, .52, .36, .36, rd, rot=(math.pi / 2, 0, 0)); cyl(0, .31, .69, .35, .02, mat('#f7f3ea', .4), rot=(math.pi / 2, 0, 0)); tor(0, .3, .7, .36, .018, st); text('LAUT', 0, .28, .7, .17, mat('#c4162a', .4), .5)
    for s in (-1, 1): cyl(s * .33, .6, 1.12, .17, .2, rd); tor(s * .33, .6, 1.32, .17, .01, st, (0, 0, 0)); rod((s * .85, .6, .32), (s * .85, .6, 1.5), .012, st); cyl(s * .85, .6, 1.5, .27, .015, mat('#d9a83f', .2, 1), .05, rot=(0, s * .15, 0)); guitar(s * 1.75, .55, .36, 1.12, '#f0b51f' if s < 0 else '#1d6fd1', s * .1); guitar(s * 2.5, .6, .36, 1.05, '#f3efe4' if s < 0 else '#101014', s * -.06)
    neon('MISSTÖNE', 0, .8, 2.62, .44, '#ff4a5e', 2.8); neon('HARMONIE AUF ANFRAGE', 0, .8, 2.2, .17, '#ffe07a', 2.5)
def pawn():
    w = wood('#5a3520', '#351d10'); room('#26352f', w, warm=(1, .82, .55), e=85); g = mat('#e0b040', .15, 1); si = mat('#dfe3e8', .12, 1); hue = ['#b8232f', '#1f6f8b', '#d69a2d', '#efe7d8', '#4b7d3a']
    def stuff(a, b, y, z, gap):
        x = a + .12
        while x < b - .12:
            k = R.randrange(6); r = R.uniform(.07, .12); m = R.choice([g, si, mat(R.choice(hue), .25)])
            if k == 0: cyl(x, y, z, r * .8, .03, m); cyl(x, y, z + .03, r * .2, .12, m); cyl(x, y, z + .14, r * .3, .15, m, r)
            elif k == 1: box(x, y, z, r * 1.9, .16, .2, m, .02); box(x, y - .085, z + .05, r * 1.3, .01, .1, mat('#101018', .1), 0)
            elif k == 2: sph(x, y, z + r, r, m, (1, 1, 1)); cyl(x, y, z + r * 1.8, r * .35, .1, m)
            elif k == 3: tor(x, y, z + r, r * .8, r * .2, m)
            elif k == 4: box(x, y, z, r * 1.7, .2, .13, w, .01); strip(x, y - .1, z + .06, r * 1.7, g, .015)
            else: cyl(x, y, z, r * .9, .05, m, r * .6); rod((x, y, z + .04), (x, y, z + .26), .012, m); cyl(x, y, z + .2, r * .9, .1, mat(R.choice(hue), .5), r * .5)
            x += r * 2.5
    for x in (-2.3, 0, 2.3): shelf(x, 3.7, .4, 2.1, 6, .4, .4, w, stuff, back=mat('#1b2621', .7)); strip(x, 3.48, 2.86, 1.9, glow('#ffd08a', 8))
    front(); plinth(mat('#5c1226', .8, bump=.2, scale=40))
    for x, z in ((-.24, 1.75), (.24, 1.75), (0, 1.38)): sph(x, .7, z, .19, g); rod((x, .7, z), (x, .7, 2.02), .012, g)
    for s in (-1, 1): cyl(s * 1.05, .55, .32, .16, .05, g); cyl(s * 1.05, .55, .37, .05, .16, g); cyl(s * 1.05, .55, .52, .09, .3, g, .22); [tor(s * 1.05 + d * .24, .55, .68, .09, .016, g) for d in (-1, 1)]; [box(s * 1.75 + R.uniform(-.02, .02), .5, .33 + q * .055, .3, .17, .05, g, .012, (0, 0, R.uniform(-.12, .12))) for q in range(7)]; box(s * 2.45, .55, .32, .55, .38, .4, w, .02); box(s * 2.45, .7, .72, .55, .05, .3, w, .02, (-.35, 0, 0)); [sph(s * 2.45 + R.uniform(-.2, .2), .5 + R.uniform(-.1, .1), .73, .045, R.choice([g, si, mat('#c4122c', .05), mat('#19a77a', .05)])) for _ in range(26)]
    box(0, .5, .34, .95, .04, .42, mat('#f4ead2', .6), .006, (-.2, 0, 0)); t = text('1 WAHLVERSPRECHEN\nNEUWERTIG', 0, .42, .56, .1, mat('#3a1010', .5), .85); t.rotation_euler[0] -= .2
    neon('PFANDHAUS', 0, .8, 2.62, .42, '#ffcf3f', 3); neon('WIR NEHMEN IHR WORT. ALS PFAND.', 0, .8, 2.22, .16, '#7dffb0', 3)
def travel():
    room('#bfe4f2', wood('#d8b98a', '#b08d5c'), '#eef7fa', warm=(1, .96, .88), e=85); hue = [('#ff9a3c', '#2a7fb8'), ('#ffcf4a', '#1f9e8f'), ('#ff6f7d', '#5a3f8f'), ('#7fd3f5', '#2f8f4a')]
    for i, n in enumerate(('MALLE', 'MOND', 'BRÜSSEL', 'BIELEFELD')): x = -2.55 + i * 1.7; a, b = hue[i]; box(x, 4.05, .95, 1.4, .04, 1.75, mat('#ffffff', .5)); box(x, 4.02, 1.45, 1.28, .02, 1.18, mat(a, .5, emit=.3), 0); box(x, 4.0, 1.45, 1.28, .02, .42, mat(b, .5, emit=.3), 0); sph(x + .25, 4.0, 2.2, .17, glow('#fff3c0', 2), (1, .1, 1)); text(n, x, 3.97, 1.2, .24, mat('#15222b', .5), 1.2)
    box(0, 2.9, 0, 5.6, .7, .95, mat('#ff8f3a', .3)); box(0, 2.9, .95, 5.7, .8, .05, mat('#ffffff', .2)); [(box(x, 2.8, 1.0, .5, .05, .36, mat('#1a1c22', .3)), cyl(x, 2.95, 1.0, .1, .02, mat('#1a1c22', .3))) for x in (-1.6, 0, 1.6)]
    front(); plinth(mat('#f3d9a4', .95, bump=.7, scale=30)); wh = mat('#f7f8fa', .15)
    sph(-1.75, .6, .95, .46, mat('#1f6fc4', .25, second='#2f9a4e', scale=2.2)); tor(-1.75, .6, .95, .52, .016, mat('#c9a154', .2, 1), (1.2, .4, 0)); cyl(-1.75, .6, .32, .24, .08, wood())
    sph(.1, .6, 1.5, .16, wh, (4.2, 1, 1)); [box(.05, .6 + s * .5, 1.46, .34, .95, .03, wh, .01, (0, 0, s * .45)) for s in (-1, 1)]; box(-.55, .6, 1.55, .22, .03, .36, mat('#ff5a3c', .2), .01, (0, -.4, 0)); [box(-.35 + q * .13, .435, 1.53, .06, .01, .06, mat('#26394a', .1), .008) for q in range(8)]; rod((.1, .6, 1.35), (.1, .6, .32), .012, mat('#cfd3d8', .2, 1))
    for q, (x, c, h) in enumerate(((1.35, '#c8322e', .62), (1.95, '#1f8f86', .85), (2.5, '#e8b62c', .55))): box(x, .6, .36, .46, .3, h, mat(c, .4), .05); [strip(x, .445, .36 + h * v, .46, mat('#f4efe2', .5), .025) for v in (.25, .75)]; tor(x, .6, .36 + h, .09, .014, mat('#2a1c14', .4))
    box(.35, .5, .33, .75, .03, .5, mat('#ffffff', .5), .006, (-.2, 0, 0)); t = text('NUR HINFLUG\nAB 49 EURO', .35, .42, .6, .12, mat('#c8322e', .5), .66); t.rotation_euler[0] -= .2
    neon('NICHTS WIE WEG', 0, .8, 2.62, .4, '#ff8f3a', 3.3); neon('NACH DER WAHL AUSGEBUCHT', 0, .8, 2.2, .17, '#35b8ff', 2.8)
def gym():
    room('#22252b', mat('#15161a', .8, bump=.3, scale=50), '#121317', warm=(.9, .95, 1), e=60); st = mat('#c8ccd2', .18, 1); bl = mat('#0e0f12', .5); ac = glow('#c8ff2e', 5)
    box(0, 4.1, .3, 7.2, .03, 2.4, mat('#8f9aa5', .04, 1)); [strip(0, 4.0, z, 7.2, ac, .03) for z in (.35, 2.75)]
    def bell(x, y, z, k, c='#0e0f12'): m = mat(c, .4); rod((x - .3 * k, y, z), (x + .3 * k, y, z), .022 * k, st); [cyl(x + s * (.2 + q * .06) * k, y, z - .025 * k, (.16 - q * .025) * k, .05 * k, m, rot=(0, math.pi / 2, 0)) for s in (-1, 1) for q in range(3)]
    for j in range(3): box(0, 3.6, .35 + j * .5, 6.8, .35, .04, st); [bell(-3.0 + i * .75, 3.55, .5 + j * .5, .9, ['#0e0f12', '#c8202c', '#1c62c4'][(i + j) % 3]) for i in range(9)]
    for x in (-2, 2): box(x, 2.5, .42, .4, 1.1, .1, mat('#c8202c', .4), .03); [box(x, 2.5 + s * .4, 0, .3, .06, .42, st) for s in (-1, 1)]
    front(); plinth(bl); rod((-1.75, .6, 1.42), (1.75, .6, 1.42), .025, st)
    for s in (-1, 1): [cyl(s * (1.3 + q * .1), .6, 1.38, r, .08, mat(c, .35), rot=(0, math.pi / 2, 0)) for q, (r, c) in enumerate(((.42, '#c8202c'), (.42, '#1c62c4'), (.3, '#e8b62c')))]; bell(s * 2.35, .5, .5, 1.1); bell(s * 2.35, .7, .85, .95, '#c8202c'); sph(s * .85, .5, .5, .19, mat('#1c62c4' if s < 0 else '#e8b62c', .4)); tor(s * .85, .5, .74, .1, .025, st)
    body(0, .75, mat('#d7dbe0', .2, 1), z=.3); [rod((s * .2, .68, 1.7), (s * .42, .62, 1.42), .05, mat('#d7dbe0', .2, 1)) for s in (-1, 1)]
    neon('RÜCKGRAT', 0, .85, 2.75, .4, '#c8ff2e', 2.8); neon('FÜR MANDATSTRÄGER KOSTENLOS', 0, .85, 2.36, .16, '#ffffff', 2.9)
def stamps():
    w = wood('#8b6a45', '#5e4328'); room('#cdbf9f', '#7d6b4f', '#e4dcc8', warm=(1, .9, .7), e=85); pa = mat('#f5f0e2', .8); br = mat('#c9a154', .2, 1); hue = ['#8a2a2a', '#2b4c6f', '#3f6b4a', '#6b5a3a', '#4a4a52']
    def files(a, b, y, z, g):
        x = a + .05
        while x < b - .06: box(x + .035, y, z, .075, .3, g * .85, mat(R.choice(hue), .6), .006); box(x + .035, y - .152, z + g * .42, .055, .004, .11, pa, 0); tor(x + .035, y - .155, z + .07, .014, .004, br); x += .084
    for x in (-2.5, -.85, .85, 2.5): shelf(x, 3.8, .3, 1.6, 6, .42, .36, w, files, back=mat('#4a3a26', .7)); strip(x, 3.58, 2.86, 1.45, glow('#ffe2ae', 7))
    box(0, 2.6, 0, 4.6, .7, .9, w)
    for x in (-1.9, -1.3, 1.2, 1.8): [box(x + R.uniform(-.03, .03), 2.6, .9 + q * .03, .36, .28, .028, pa if q % 4 else mat(R.choice(hue), .6), .003, (0, 0, R.uniform(-.15, .15))) for q in range(R.randrange(14, 30))]
    front(); plinth(mat('#5e1f28', .7)); rb = mat('#a11722', .6)
    for x, k, t in ((0, 1.5, 'ABGELEHNT'), (-1.75, 1, 'VERTAGT'), (1.75, 1, 'EILT NICHT')): box(x, .55, .36, .8 * k, .42 * k, .1 * k, rb, .01); box(x, .55, .36 + .1 * k, .84 * k, .46 * k, .1 * k, w, .02); cyl(x, .55, .36 + .2 * k, .09 * k, .22 * k, w, .06 * k); sph(x, .55, .36 + .5 * k, .13 * k, w); box(x, .55 - .235 * k, .36 + .11 * k, .72 * k, .01, .08 * k, pa, 0); text(t, x, .54 - .242 * k, .36 + .15 * k, .068 * k, mat('#a11722', .5), .68 * k)
    for s in (-1, 1): [box(s * 2.55 + R.uniform(-.03, .03), .6, .33 + q * .032, .34, .26, .03, pa if q % 5 else mat(R.choice(hue), .6), .003, (0, 0, R.uniform(-.2, .2))) for q in range(34)]; [cyl(s * (.95 + q * .0), .5, .33, .07, .1, mat('#1b2a6b', .1), .05) for q in range(1)]
    neon('STEMPEL & SÖHNE', 0, .8, 2.62, .36, '#ff5a4a', 3.4); neon('GEÖFFNET: DI 9.00 BIS 9.05', 0, .8, 2.22, .17, '#ffe2ae', 2.7)

SHOPS = [bakery, spaeti, doener, bookshop, fashion, flowers, androids, implants, records, bikes, arcade, cafe,
         ice, barber, pharmacy, clocks, aquarium, robopets, lights, music, pawn, travel, gym, stamps]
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
