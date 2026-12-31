"""
The Weltzeituhr for the game: `python -I tools/worldclock/font.py <folder>`, then `blender -b --factory-startup -P tools/worldclock/build.py -- <folder> [bake size] [samples]`.
Reads its measures from src/world/city/worldClock.ts and bakes three kinds of light onto it, one per channel: red the lamps in the gap with the hours, green the open sky, blue the lamps
below the drum and, above it, the earth of light. Writes clock.glb with three parts (the clock, the ring with the hours, the wires with the planets), light.png, and look-*.png to judge the form.
Seen from the game: x east, y up, z south.
"""
import bpy, math, os, re, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f}]', *a, flush=True)
out, size, samples = (sys.argv[sys.argv.index('--') + 1:] + ['2048', '256'])[:3]; size, samples, out = int(size), int(samples), os.path.abspath(out)
plan = open(os.path.join(HERE, '../../src/world/city/worldClock.ts'), encoding='utf8').read(); D, WIRE, GLOBE = ({k: float(v) for k, v in re.findall(r'(\w+): ([\d.]+)', re.search(rf'\b{n} = \{{(.*?)\}}', plan)[1])} for n in ('DRUM', 'WIRE', 'GLOBE'))
rng = np.random.default_rng(1969); tau = math.tau; vec = lambda *a: np.array(a, float); unit = lambda v: v / max(1e-9, np.linalg.norm(v)); field = lambda k: math.radians(82.5 - 15 * k); UP = vec(0, 1, 0)
# what a face is made of, in red of its colour; green a number of its own, blue how worn, alpha what the kind wants to know
PLATE, STEEL, COLUMN, ENAMEL, GOLD, LAMP, DIAL, DARK = [i / 7 for i in range(8)]; CLOCK, HOURS, PLANETS = 0, 1, 2


class Heap:
    def __init__(s): s.V, s.F, s.C, s.U, s.M = [], [], [], [], []; s.part = CLOCK
    def add(s, pts, faces, kind, own=None, edge=0., extra=0., uv=None):
        n = len(s.V); s.V += [tuple(p) for p in pts]
        for k, f in enumerate(faces): s.F.append(tuple(n + i for i in f)); s.C.append((kind, rng.random() if own is None else own, edge, extra)); s.U.append(uv[k] if uv else [(0, 0)] * len(f)); s.M.append(s.part)
    def quads(s, rows, kind, closed=True, **k):
        n = len(rows[0]); s.add(np.concatenate(rows), [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(len(rows) - 1) for i in range(n if closed else n - 1)], kind, **k)
    def slab(s, c, u, v, w, kind, back=False, bevel=0., **k):
        """a plate with its middle in `c`, half its width, height and depth as vectors; `w` looks at whoever looks at it"""
        b = 1 - bevel / np.linalg.norm(u) if bevel else 1; e = 1 - bevel / np.linalg.norm(v) if bevel else 1; dp = bevel * unit(w); ring = lambda q, a, d: [c + i * u * a + j * v * d + q for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; rows = [ring(-w, 1, 1), ring(w - dp, 1, 1)] + ([ring(w, b, e)] if bevel else [])
        s.quads(rows, kind, **k); s.add(rows[-1], [(0, 1, 2, 3)], kind, **k)
        if back: s.add(rows[0], [(3, 2, 1, 0)], kind, **k)


H = Heap(); turn = lambda r, y, a: vec(r * math.cos(a), y, r * math.sin(a)); frame = lambda a: (vec(math.sin(a), 0, -math.cos(a)), UP, vec(math.cos(a), 0, math.sin(a)))


def lathe(line, kind, n=48, m=None, axis=None, **k):
    """Turned around `m`; the line goes up on the outside."""
    m = vec(0, 0, 0) if m is None else m; a, b, c = axis or (vec(1, 0, 0), UP, vec(0, 0, 1)); H.quads([[m + a * r * math.cos(t) + c * r * math.sin(t) + b * y for t in np.arange(n) / n * -tau] for r, y in line], kind, **k)


def ball(m, r, kind, n=16, **k): lathe([(r * math.sin(t), -r * math.cos(t)) for t in np.linspace(.02, math.pi - .02, n // 2 + 1)], kind, n, m, **k)


def tube(pts, r, kind, sides=6, closed=False, flat=1., **k):
    n = len(pts); rows = []
    for i, p in enumerate(pts):
        d = unit(pts[(i + 1) % n if closed else min(n - 1, i + 1)] - pts[i - 1 if closed or i else 0]); u = unit(np.cross(d, UP if abs(d[1]) < .95 else vec(1, 0, 0))); v = np.cross(u, d); rows.append([p + r * (u * math.cos(t) * flat + v * math.sin(t)) for t in np.arange(sides) / sides * tau])
    H.quads(rows + (rows[:1] if closed else []), kind, **k)


def column():
    r = D['column']; lathe([(r + .05, -.3), (r + .05, .05), (r + .035, .065), (r, .07), (r, 2.02), (r - .006, 2.026), (r - .006, 2.034), (r, 2.04), (r, 2.8)], COLUMN, 64, own=.5)
    for i in range(4):  # the four small clocks that show the time of Berlin
        a = math.radians(22.5 + 90 * i); x, y, z = frame(a); m = turn(r, 2.33, a); lathe([(.05, -.02), (.05, .1)], STEEL, 12, m, (x, z, -y)); lathe([(.05, .1), (.2, .1), (.215, .112), (.215, .15), (.205, .162), (.19, .162), (.186, .152)], STEEL, 32, m, (x, z, -y), edge=.5)
        n = 32; pts = [m + z * .153 + (x * math.cos(t) + y * math.sin(t)) * .187 for t in np.arange(n) / n * tau]; H.add(pts, [tuple(range(n))], DIAL, own=i / 4, uv=[[(.5 + .5 * math.cos(t), .5 + .5 * math.sin(t)) for t in np.arange(n) / n * tau]])


def drum():
    r, low, gap, band, top = D['r'], D['low'], D['gap'], D['band'], D['top']; w = r * math.tan(tau / 48); g = .008; deep = .05; corner = lambda q, y, k: turn(q / math.cos(tau / 48), y, field(k) + tau / 48)
    for k in range(24):
        a = field(k); x, y, z = frame(a); wear = rng.random()
        for b, (y0, y1) in enumerate(((band, top), (low, gap))):
            m = z * r + UP * (y0 + y1) / 2; col, row = k % 12, (0 if b == 0 else 2) + k // 12; e = .01; h = (y1 - y0) / 2 - (.004 if b else .002); c = lambda i, j, d, q=0.: m + x * i * (w - g - q) + y * j * (h - q) - z * d
            uv = lambda i, j: ((col + .5 + i * .5) / 12, 1 - (row + .5 - j * .5) / 4); front = [c(i, j, 0, e) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; H.add(front, [(0, 1, 2, 3)], PLATE, own=wear, extra=1, uv=[[uv(i * (1 - .015), j * (1 - .012)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]])
            H.quads([[c(i, j, deep) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [c(i, j, .006) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], front], PLATE, own=wear, edge=1, extra=0)
        # the rod in front of the seam, over the whole height
        q = field(k) + tau / 48; u, v, o = frame(q); H.slab(turn(r / math.cos(tau / 48) + .004, (low + top) / 2, q), u * .013, v * (top - low) / 2, o * .024, STEEL, bevel=.004, edge=1)
    ring = lambda q, y: [corner(q, y, k) for k in range(24)] # the same way round as `lathe`
    # the gap: floor and ceiling with a strip of light behind the edge, and the dark wall inside
    H.quads([ring(r - .05, gap), ring(r - .055, gap - .02), ring(r - .36, gap - .02)], STEEL, own=.3); H.quads([ring(r - .36, band + .02), ring(r - .055, band + .02), ring(r - .05, band)], STEEL, own=.3)
    for y, s in ((gap - .008, 1), (band + .008, -1)): a_, b_ = ring(r - .08, y), ring(r - .115, y); H.quads([a_, b_] if s > 0 else [b_, a_], LAMP, own=.5, extra=1)
    # the underside: a flat cone of sheet metal, with lamps in it; the roof is a little lower than the edge
    hub, col = D['hub'], D['column']; under = lambda q: hub + (low - .015 - hub) * (q - col) / (r - .05 - col)
    H.quads([ring(col - .02, hub), ring(1.75, under(1.75)), ring(r - .05, low - .015), ring(r - .03, low - .02), ring(r - .012, low)], STEEL, own=.6, extra=1); H.quads([ring(r - .045, top - .01), ring(r - .045, top - .1), ring(.1, top - .06)], STEEL, own=.7)
    for q, n, t in ((2.5, 12, .5), (1.45, 12, 0.)):
        for i in range(n):
            a = (i + t) / n * tau; m = turn(q, under(q), a); d = (vec(1, 0, 0), -UP, vec(0, 0, -1)); lathe([(.115, -.01), (.115, .012), (.105, .02), (.092, .02), (.084, .008)], STEEL, 20, m, d, edge=.7); H.add([m + (d[0] * math.cos(s) + d[2] * math.sin(s)) * .085 + d[1] * .01 for s in np.arange(20) / 20 * -tau][::-1], [tuple(range(20))[::-1]], LAMP, own=(i + .5) / n, extra=0)


def glyph(text, high, deep, bevel):
    c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.font = glyph.font; c.align_x = 'CENTER'; c.size = 1; c.extrude = 0; c.resolution_u = 2; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); high0 = glyph.high; c.size = high / high0; c.extrude = deep / 2 - bevel; c.bevel_depth = bevel; c.bevel_resolution = 0; c.offset = -bevel; c.space_character = .96
    dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).to_mesh(); V = [tuple(v.co) for v in me.vertices]; F = [tuple(p.vertices) for p in me.polygons]; o.evaluated_get(dg).to_mesh_clear(); bpy.data.objects.remove(o); return V, F


def hours():
    H.part = HOURS; r = D['r'] - .27; y0, y1 = D['gap'], D['band']; mid = (y0 + y1) / 2; w = r * math.tan(tau / 48); high = .43
    glyph.font = bpy.data.fonts.load(os.path.join(out, 'digits.ttf')); glyph.high = 1.; V, _ = glyph('0', 1., .1, .0); glyph.high = max(v[1] for v in V) - min(v[1] for v in V)
    for h in range(1, 25):
        a = -h * tau / 24; x, y, z = frame(a); m = z * r + UP * mid; H.add([m + x * i * w * 1.001 + y * j * .42 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], ENAMEL, own=rng.random(), extra=h / 25)
        V, F = glyph(str(h), high, .045, .005); lo, hi = np.min(V, 0), np.max(V, 0); c = (lo + hi) / 2; k = min(1.06, (w * 1.72) / (hi - lo)[0]); H.add([m + x * (v[0] - c[0]) * k + y * (v[1] - c[1]) + z * (v[2] - lo[2] + .012) for v in V], F, GOLD, own=rng.random(), edge=.3)
        q = a + tau / 48; u, v, o = frame(q); H.slab(turn(r / math.cos(tau / 48) + .006, mid, q), u * .012, v * .37, o * .012, GOLD, bevel=.003, edge=.6)
        for j in (-1, 1):
            for i in range(5): H.slab(m + x * (i - 2) * w * .385 + y * j * .315 + z * .012, x * .043 * (1 + rng.normal(0, .05)), y * .033, z * .012, GOLD, edge=.5)


def planets():
    H.part = PLANETS; m = vec(0, WIRE['y'], 0); R = WIRE['r']; lathe([(.13, D['top'] - .1), (.13, D['top'] - .04), (.1, D['top'] - .02), (.1, WIRE['y'] - .2)], DARK, 20, own=.4); lathe([(.24, D['top'] - .065), (.24, D['top'] - .03), (.1, D['top'] - .028)], DARK, 24); ball(m, .36, STEEL, 32, edge=1, own=.2)
    for a, t in ((.35, .07), (.35 + tau * .2, -.05)): d = unit(vec(math.cos(a), t, math.sin(a))); tube([m - d * R, m + d * R], .058, DARK, 10)
    rings = [(57, k * 60 + 8, R) for k in range(6)] + [(27, k * 90 + 31, R * .985) for k in range(4)] + [(78, 40, R * .97)]; basis = []
    for tilt, az, r in rings: t, a = math.radians(tilt), math.radians(az); u = vec(math.cos(a), 0, math.sin(a)); v = vec(-math.sin(a) * math.cos(t), math.sin(t), math.cos(a) * math.cos(t)); basis.append((u, v, r)); n = 88; tube([m + r * (u * math.cos(s) + v * math.sin(s)) for s in np.arange(n) / n * tau], .021, DARK, 5, True)
    for i, (k, s, r) in enumerate(((0, .9, .15), (1, 2.3, .1), (2, 4., .17), (3, .3, .12), (4, 5.4, .19), (5, 3.1, .09), (6, 1.3, .13), (7, 3.7, .11), (8, 5.9, .1), (9, 2.2, .14))):
        u, v, q = basis[k]; p = m + q * (u * math.cos(s) + v * math.sin(s)); ball(p, r, STEEL, 20, edge=1, own=.35 + i * .06, extra=1)
        if i == 4: n = unit(vec(.35, 1, .2)); a = unit(np.cross(n, vec(0, 0, 1))); lathe([(r * 1.45, -.006), (r * 2.15, -.006), (r * 2.15, .006), (r * 1.45, .006), (r * 1.45, -.006)], DARK, 36, p, (a, n, np.cross(a, n)), edge=.5)


def blender(heap, name):
    me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in heap.V], [], heap.F); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    pic = me.uv_layers.new(name='pic'); pic.data.foreach_set('uv', np.array([c for f in heap.U for c in f], np.float32).ravel()); a = me.color_attributes.new('kind', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.array([c for c, f in zip(heap.C, heap.F) for _ in f], np.float32).ravel()); return o


def only(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o


def glowing(name, V, F, grey, glow=0.):
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    for k, v in (('Base Color', (grey, grey, grey, 1)), ('Roughness', 1), ('Specular IOR Level', 0), ('Emission Color', (1, 1, 1, 1)), ('Emission Strength', glow)): b.inputs[k].default_value = v
    me.materials.append(m); return o


def disk(name, r0, r1, y, grey): n = 96; return glowing(name, [(r * math.cos(i / n * tau), r * math.sin(i / n * tau), y) for r in (r0, r1) for i in range(n)], [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], grey)


for f in list(bpy.data.objects): bpy.data.objects.remove(f)
column(); drum(); hours(); planets()
o = blender(H, 'clock'); me = o.data; bad = me.validate(verbose=False); me.set_sharp_from_angle(angle=math.radians(28)); say('triangles', sum(len(p.vertices) - 2 for p in me.polygons), 'corners', len(me.vertices), 'mended', bad)
light = me.uv_layers.new(name='light'); me.uv_layers.active = light; only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=1.5 / size, area_weight=.0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
q = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers['light'].data.foreach_get('uv', q); say('light map', q.min().round(3), q.max().round(3))

sc = bpy.context.scene; sc.render.engine = 'CYCLES'; pref = bpy.context.preferences.addons['cycles'].preferences; pref.compute_device_type = 'OPTIX'; pref.get_devices()
for d in pref.devices: d.use = d.type == 'OPTIX'
sc.cycles.device = 'GPU'; sc.world = bpy.data.worlds.new('w'); sky = sc.world.node_tree.nodes.get('Background') or sc.world.node_tree.nodes.new('ShaderNodeBackground')
mats = []
for i in range(3):
    mat = bpy.data.materials.new(f'part{i}'); me.materials.append(mat); N, L = mat.node_tree.nodes, mat.node_tree.links; bs = N['Principled BSDF']; bs.inputs['Base Color'].default_value = (.5, .5, .5, 1); bs.inputs['Roughness'].default_value = 1; bs.inputs['Specular IOR Level'].default_value = 0; mats.append((N, L, bs))
me.polygons.foreach_set('material_index', np.array(H.M if len(me.polygons) == len(H.M) else [0] * len(me.polygons), np.int32)); assert len(me.polygons) == len(H.M), (len(me.polygons), len(H.M))
ground = disk('ground', .001, 30, .0, .16); r_ = D['r']; strips = [disk(f's{i}', r_ - .2, r_ - .07, y, .5) for i, y in enumerate((D['gap'] - .004, D['band'] + .004))]
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=GLOBE['r'], location=(0, 0, GLOBE['y'])); earth = bpy.context.object; earth.data.materials.append(glowing('e', [], [], .0).data.materials[0]); from mathutils import Vector
g3 = lambda p: Vector((p[0], -p[2], p[1])); lamps = []
for q_, t in ((2.5, .5), (1.45, 0.)):
    for i in range(12):
        l = bpy.data.lights.new('l', 'SPOT'); l.energy = 34; l.spot_size = math.radians(128); l.spot_blend = .9; l.shadow_soft_size = .08; lo = bpy.data.objects.new('l', l); sc.collection.objects.link(lo); lo.location = g3(turn(q_, D['hub'] - .05 + .1 * (q_ > 2), (i + t) / 12 * tau)); lamps.append(lo)
pic = bpy.data.images.new('bake', size, size, float_buffer=True, is_data=True)
for N, L, bs in mats: tex = N.new('ShaderNodeTexImage'); tex.image = pic; N.active = tex; way = N.new('ShaderNodeUVMap'); way.uv_map = 'light'; L.new(way.outputs[0], tex.inputs[0])
glow = lambda d, v: setattr(d.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'], 'default_value', v)


def bake(what):
    for l in lamps: l.hide_render = what != 'under'
    for s in strips: s.hide_render = what != 'gap'; glow(s, 3 if what == 'gap' else 0)
    earth.hide_render = what != 'under'; glow(earth, 1.6 if what == 'under' else 0); sky.inputs[1].default_value = 1. if what == 'sky' else 0; sky.inputs[0].default_value = (1, 1, 1, 1); sc.cycles.samples = samples; sc.cycles.max_bounces = 5; only(o)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=max(2, size // 256)); a = np.array(pic.pixels[:], np.float32).reshape(size, size, 4)[..., 0]; say(what, 'mean', round(float(a[a > 0].mean()), 3), 'p95', round(float(np.percentile(a[a > 0], 95)), 3), 'p99.6', round(float(np.percentile(a[a > 0], 99.6)), 3)); return a


res = np.ones((size, size, 4), np.float32); most = {}
for i, k in enumerate(('gap', 'sky', 'under')): a = bake(k); most[k] = 1. if k == 'sky' else max(.5, float(np.percentile(a[a > 0], 99.6))); res[..., i] = np.sqrt(np.clip(a / most[k], 0, 1))
im = bpy.data.images.new('sheet', size, size, is_data=True); im.pixels = res.ravel(); im.filepath_raw = os.path.join(out, 'light.png'); im.file_format = 'PNG'; im.save(); say('most', most)

# the pictures to judge the form: the baked light alone, with rough colours
for N, L, bs in mats:
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'kind'; col = N.new('ShaderNodeSeparateColor'); L.new(at.outputs['Color'], col.inputs[0]); ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'CONSTANT'
    for i, c in enumerate(((.6, .6, .6), (.4, .4, .42), (.4, .42, .4), (.4, .03, .01), (.8, .5, .12), (1, 1, 1), (.8, .8, .75), (.05, .05, .06))): e = ramp.color_ramp.elements[i] if i < 2 else ramp.color_ramp.elements.new(0); e.position = max(0, i / 7 - .05); e.color = (*c, 1)
    L.new(col.outputs[0], ramp.inputs[0]); L.new(ramp.outputs[0], bs.inputs['Base Color'])
for l in lamps: l.hide_render = False
for s in strips: s.hide_render = False; glow(s, 3)
glow(earth, .8); earth.hide_render = False; sky.inputs[1].default_value = .15; sky.inputs[0].default_value = (.4, .5, 1, 1); sc.cycles.samples = 64; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1280, 800; sc.view_settings.view_transform = 'AgX'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.sensor_width = 36
for name, p, t, f in (('front', (3, 1.7, 14), (0, 5, 0), 30), ('ring', (1.6, 3.2, 5.6), (.5, 4.3, 0), 34), ('under', (-1.9, 1.5, 3.4), (.3, 3., 0), 20), ('top', (6, 11, 7), (0, 6.6, 0), 34)):
    cam.location = g3(p); cam.rotation_euler = (g3(t) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = f; sc.render.filepath = os.path.join(out, f'look-{name}.png'); bpy.ops.render.render(write_still=True)
only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
for p in [x for x in bpy.context.selected_objects if x.type == 'MESH']:
    part = ('clock', 'hours', 'planets')[int(p.data.materials[p.data.polygons[0].material_index].name[4:].split('.')[0])]; only(p); p.data.materials.clear(); p.data.uv_layers.active = p.data.uv_layers['pic']; p.name = part; p.data.name = part; say(part, sum(len(f.vertices) - 2 for f in p.data.polygons))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, f'{part}.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'clock.blend')); say('done')
