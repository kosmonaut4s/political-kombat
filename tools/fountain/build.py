"""
The Brunnen der Voelkerfreundschaft for the game: `blender -b --factory-startup -P tools/fountain/build.py -- <folder> [bake size] [samples]`.
Reads the plan from src/world/city/fountain.ts, builds everything that does not move, and bakes three kinds of light onto it, one per channel: red the lamps below the
shells, green the open sky, blue the lamps in the water. Writes fountain.glb and light.png, and look-*.png to judge the form. Seen from the game: x east, y up, z south.
"""
import bpy, json, math, os, re, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f}]', *a, flush=True)
out, size, samples = (sys.argv[sys.argv.index('--') + 1:] + ['2048', '256'])[:3] if '--' in sys.argv else ('.', '2048', '256'); size, samples, out = int(size), int(samples), os.path.abspath(out); os.makedirs(out, exist_ok=True)
plan = open(os.path.join(HERE, '../../src/world/city/fountain.ts'), encoding='utf8').read(); const = lambda n: json.loads(re.search(rf'\b{n} = (\[.*?\]) as const', plan, re.S)[1])
SHELLS, FORMS, FLOWERS = const('SHELLS'), const('FORMS'), const('FLOWERS'); DEPTH = float(re.search(r'DEPTH = ([\d.]+)', plan)[1]); B = {k: float(v) for k, v in re.findall(r'(\w+): ([\d.]+)', re.search(r'BASIN = \{(.*?)\}', plan)[1])}
rng = np.random.default_rng(1970); tau = math.tau; vec = lambda *a: np.array(a, float); unit = lambda v: v / max(1e-9, np.linalg.norm(v))
# what a face is made of, in red of its colour; green a number of its own, blue an edge that is worn bright, alpha glass and its hue
GRANITE, TILE, ZINC, COPPER, BRONZE, BAND, ROSE = [i / 7 for i in range(7)]; RED, AMBER, BLUE, TEAL, GREEN = .2, .4, .6, .8, 1.


class Heap:
    def __init__(s): s.V, s.F, s.C, s.U = [], [], [], []
    def add(s, pts, faces, kind, own=None, edge=0., glass=0., uv=None):
        n = len(s.V); s.V += [tuple(p) for p in pts]
        for k, f in enumerate(faces): s.F.append(tuple(n + i for i in f)); s.C.append((kind, rng.random() if own is None else own, edge, glass)); s.U.append(uv[k] if uv else [(0, 0)] * len(f))
    def quads(s, rows, kind, closed=True, **k):
        """rows of as many points each, one after the other; the faces look to the right of the way along a row when the next row is above"""
        n = len(rows[0]); s.add(np.concatenate(rows), [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(len(rows) - 1) for i in range(n if closed else n - 1)], kind, **k)


H = Heap()
turn = lambda r, y, a: vec(r * math.cos(a), y, r * math.sin(a))


def lathe(line, kind, n=96, pic=False, **k):
    """Turned around the middle; the line goes up on the outside."""
    for (r0, y0), (r1, y1) in zip(line, line[1:]):
        a = [i / n * tau for i in range(n + 1)]; lo, hi = [turn(r0, y0, t) for t in a], [turn(r1, y1, t) for t in a]
        faces = [(i, n + 1 + i, n + 2 + i, i + 1) for i in range(n)]; uv = [[(i / n, 0), (i / n, 1), ((i + 1) / n, 1), ((i + 1) / n, 0)] for i in range(n)] if pic else None; H.add(lo + hi, faces, kind, own=.5, uv=uv, **k)


def rim(form, size, steps=4):
    pts = FORMS[int(form)]; res = []
    for i, (x, z, bend) in enumerate(pts):
        u, v, _ = pts[(i + 1) % len(pts)]; dx, dz = u - x, v - z; l = math.hypot(dx, dz); n = steps if bend else 2
        for k in range(n): t = k / n; b = 4 * bend * t * (1 - t); res.append(((x + dx * t + dz / l * b) * size, (z + dz * t - dx / l * b) * size, k == 0, k * 2 == n))
    return res


PLACE = [(vec(r * math.cos(math.radians(a)), 0, r * math.sin(math.radians(a))), math.radians(a), y, s, f) for f, r, a, y, s in SHELLS]


def basin():
    lathe([(B['step'], -.7), (B['step'], B['yStep'] - .02), (B['step'] - .02, B['yStep']), (B['seat'] - .06, B['yStep'])], GRANITE)
    s, y = B['seat'], B['ySeat']; lathe([(s - .06, B['yStep']), (s - .06, y - .15), (s, y - .13), (s, y - .035), (s - .035, y), (B['pool'] + .03, y), (B['pool'], y - .03), (B['pool'], B['yPool'] - .02)], GRANITE)
    r, top, low = B['inner'], B['yRim'], .5; lathe([(r - .2, B['yPool'] - .02), (r - .2, low - .02), (r - .01, low - .02)], TILE); lathe([(r, low - .02), (r, top - .05)], BAND, 144, True)
    lathe([(r, top - .05), (r + .05, top - .05), (r + .05, top - .01), (r + .04, top), (r - .23, top), (r - .24, top - .01), (r - .24, B['yInner'] - .02)], ZINC)


def shell(c, a, y, s, form):
    pts = rim(form, s); n = len(pts); co, si = math.cos(a), math.sin(a); flat = np.array([(x * co - z * si, 0, x * si + z * co) for x, z, *_ in pts]); away = np.array([unit(p) for p in flat]); neck = .262 * s ** .4; deep = DEPTH * s; lip = .06
    ring = lambda t: [c + away[i] * neck * (1 - t) + flat[i] * t + vec(0, y - lip - deep * (1 - t) ** 1.14, 0) for i in range(n)]
    rows = [ring(t) for t in (0, .45, 1)]; own = [rng.random() for _ in range(n)]
    for q, w in zip(rows, rows[1:]):
        for i in range(n): j = (i + 1) % n; H.add([q[i], w[i], w[j], q[j]], [(0, 1, 2, 3)], COPPER, own=own[i])
    top = [p + vec(0, lip, 0) for p in rows[-1]]; inner = [c + flat[i] - away[i] * .045 + vec(0, y, 0) for i in range(n)]; low = [p - vec(0, .1, 0) for p in inner]
    H.quads([rows[-1], top][::-1], COPPER, edge=.75, own=.6); H.quads([top, inner][::-1], COPPER, edge=1, own=.6); H.quads([inner, low][::-1], COPPER, own=.3)
    for i in range(n):          # seams where the sheets are welded together
        if not (pts[i][2] or pts[i][3]): continue
        i0, i1 = (i - 1) % n, (i + 1) % n; line = [ring(t)[i] for t in (.0, .5, .985)]; side = unit(np.cross(line[2] - line[0], vec(0, 1, 0))); w = .02 if pts[i][2] else .013
        down = unit(np.cross(side, line[2] - line[0])); down = down if down[1] < 0 else -down; rows3 = [[p - side * w + -down * .004, p + down * w * 1.1, p + side * w + -down * .004] for p in line]
        for q, v in zip(rows3, rows3[1:]):
            for k in range(2): f = [q[k], v[k], v[k + 1], q[k + 1]]; nn = np.cross(f[1] - f[0], f[3] - f[0]); H.add(f if np.dot(nn, down) > 0 else f[::-1], [(0, 1, 2, 3)], COPPER, edge=.55, own=.8)
    foot = y - lip - deep; prof = [(r * (1.12 if s > .95 and y > 5 else 1) * s ** .4, k / 8 * tau + math.radians(d)) for k in range(8) for r, d in ((.236, -9), (.236, 9), (.17, 15), (.17, 30))]
    H.quads([[c + turn(r, h, t + a) for r, t in prof] for h in (foot, B['yInner'] - .02)], BRONZE, own=rng.random())
    H.quads([[c + turn(r, h, i / 20 * tau) for i in range(20)] for r, h in ((neck * .8, foot + .05), (neck + .025, foot + .03), (neck + .025, foot - .03), (neck * .8, foot - .05))], BRONZE, edge=.6)


class Board:
    """Shapes cut out of sheet metal: drawn in u, v on a plane between two columns, and given a thickness."""
    def __init__(s, mid, along, up, skew=0): s.m, s.u, s.v = mid, unit(along), unit(up); s.n = np.cross(s.u, s.v); s.k = skew
    def at(s, u, v, d): return s.m + s.u * u + s.v * (v + s.k * u) + s.n * d
    def slab(s, line, d0, d1, kind=BRONZE, peak=None, **k):
        """`peak`: rises to a point in the middle on both sides instead of being flat."""
        n = len(line); k.setdefault('own', rng.random()); lo, hi = [s.at(*p, d0) for p in line], [s.at(*p, d1) for p in line]; area = sum(line[i - 1][0] * line[i][1] - line[i][0] * line[i - 1][1] for i in range(n))
        if area < 0: line = line[::-1]; lo, hi = lo[::-1], hi[::-1]
        H.add(lo + hi, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], kind, edge=.35, **k)
        if peak is None: H.add(hi, [tuple(range(n))], kind, **k); H.add(lo, [tuple(range(n))[::-1]], kind, **k)
        else:
            m = np.mean(line, 0); H.add(hi + [s.at(*m, d1 + peak)], [(i, (i + 1) % n, n) for i in range(n)], kind, **{**k, 'own': None} if not k.get('glass') else k); H.add(lo + [s.at(*m, d0 - peak)], [((i + 1) % n, i, n) for i in range(n)], kind, **k)
    def hoop(s, out_, in_, d, kind=BRONZE, edge=.3, **k):
        n = len(out_); k.setdefault('own', rng.random()); f = lambda line, e: [s.at(*p, e) for p in line]
        if sum(out_[i - 1][0] * out_[i][1] - out_[i][0] * out_[i - 1][1] for i in range(n)) < 0: out_, in_ = out_[::-1], in_[::-1]
        H.quads([f(out_, -d), f(out_, d), f(in_, d), f(in_, -d), f(out_, -d)], kind, edge=edge, **k)


oval = lambda x, y, a, b, n=20, t=0: [(x + a * math.cos(i / n * tau + t), y + b * math.sin(i / n * tau + t)) for i in range(n)]
rect = lambda x, y, a, b: [(x - a, y - b), (x + a, y - b), (x + a, y + b), (x - a, y + b)]
star = lambda x, y, a, b, n=4, t=0: [(x + (a if i % 2 == 0 else b) * math.cos(i / n * math.pi + t), y + (a if i % 2 == 0 else b) * math.sin(i / n * math.pi + t)) for i in range(2 * n)]


def eye(p, w, h):
    a, b = w * .44, h * .4; p.hoop(oval(0, 0, a, b, 28), oval(0, 0, a * .84, b * .8, 28), .022); p.slab(oval(0, 0, a * .8, b * .74, 24), -.008, .008, own=.1); p.slab(star(0, 0, h * .34, h * .1), .01, .02, peak=.05, kind=COPPER, own=.7); p.slab(star(0, 0, h * .09, h * .09, 2, .0), .05, .07, peak=.03, glass=BLUE)
    p.slab(star(0, 0, h * .34, h * .1), -.02, -.01, peak=.05, kind=COPPER, own=.7)
    for s in (-1, 1): p.hoop(oval(s * a * .62, 0, h * .1, h * .1, 12), oval(s * a * .62, 0, h * .07, h * .07, 12), .03, COPPER); p.slab(oval(s * a * .62, 0, h * .068, h * .068, 10), -.012, .012, peak=.02, glass=RED if s > 0 else TEAL)


def disc(p, w, h):
    x = -w * .2; p.hoop(oval(x, 0, w * .23, h * .4, 26), oval(x, 0, w * .16, h * .3, 26), .02); p.hoop(oval(x + w * .015, 0, w * .15, h * .27, 22), oval(x + w * .015, 0, w * .1, h * .2, 22), .012, COPPER); p.slab(rect(x, 0, w * .035, h * .2), -.03, .03, COPPER)
    p.slab(rect(x, 0, w * .02, h * .14), -.036, .036, glass=TEAL); x = w * .27; p.hoop(rect(x, 0, w * .17, h * .38), rect(x, 0, w * .14, h * .32), .025); p.slab(rect(x, 0, w * .135, h * .315), -.006, .006, glass=AMBER); p.slab(star(x, 0, h * .24, h * .11, 5, .3), .006, .014, peak=.03, kind=COPPER); p.slab(star(x, 0, h * .24, h * .11, 5, .3), -.014, -.006, peak=.03, kind=COPPER)


def wing(p, w, h):
    x, y = -w * .27, -h * .1
    for r, d, k in ((.3, .02, BRONZE), (.23, .034, COPPER)): p.hoop(oval(x, y, h * r, h * r, 24), oval(x, y, h * (r - .06), h * (r - .06), 24), d, k)
    p.slab(oval(x, y, h * .24, h * .24, 20), -.01, .01, own=.1); p.slab(star(x, y, h * .12, h * .12, 2), .02, .035, peak=.03, glass=TEAL); p.slab(star(x, y, h * .12, h * .12, 2), -.035, -.02, peak=.03, glass=TEAL)
    for i in range(10):         # feathers that bend away from the sun
        a = -1.05 + i * .245; r0, r1 = h * .33, min((w * .5 - .03 - x) / max(.2, math.cos(a * .8)), (h * .5 - .03 - y * (1 if a > 0 else -1)) / max(.12, abs(math.sin(a * 1.15)))); up, lo = [], []
        for k in range(6): t = k / 5; r = r0 + (r1 - r0) * t; b = a + .22 * t * t; q = .014 + .03 * math.sin(min(1, t * 1.05) * math.pi * .8); q0 = (x + r * math.cos(b), y + r * math.sin(b)); up.append((q0[0] - math.sin(b) * q, q0[1] + math.cos(b) * q)); lo.append((q0[0] + math.sin(b) * q, q0[1] - math.cos(b) * q))
        clip = lambda q: (min(w * .5 - .02, q[0]), max(-h * .5 + .02, min(h * .5 - .02, q[1]))); up, lo = [clip(q) for q in up], [clip(q) for q in lo]
        for k in range(5): p.slab([lo[k], lo[k + 1], up[k + 1], up[k]], -.016, .016, own=.3 + .04 * i)
        if i % 3 == 1: q = clip((x + (r0 + (r1 - r0) * .62) * math.cos(a + .1), y + (r0 + (r1 - r0) * .62) * math.sin(a + .1))); p.slab(oval(*q, .035, .035, 6), -.03, .03, peak=.015, glass=(AMBER, TEAL, RED)[i // 3 % 3])


def maze(p, w, h):
    for i, (k, kind) in enumerate(((.86, BRONZE), (.62, COPPER), (.4, BRONZE))): p.hoop(rect(0, 0, w * .5 * k, h * .5 * k), rect(0, 0, w * .5 * k - .03, h * .5 * k - .03), .018 + .01 * i, kind)
    for s in (-1, 1): p.slab(rect(s * w * .37, 0, w * .06, .012), -.015, .015); p.slab(rect(0, s * h * .37, .012, h * .06), -.015, .015); p.slab(rect(s * w * .1, 0, w * .022, h * .13), -.02, .02, peak=.02, glass=RED if s > 0 else AMBER)
    p.slab(rect(0, 0, w * .04, h * .06), -.03, .03, COPPER, peak=.03)


def wheel(p, w, h):
    r = h * .42; p.hoop(oval(0, 0, r, r, 28), oval(0, 0, r * .84, r * .84, 28), .024)
    for i in range(12): a = i / 12 * tau; c, s = math.cos(a), math.sin(a); q = lambda l, o: (l * c - o * s, l * s + o * c); p.slab([q(r * .3, -.008), q(r * .86, -.02), q(r * .86, .02), q(r * .3, .008)], -.013, .013, COPPER)
    p.hoop(oval(0, 0, r * .36, r * .36, 18), oval(0, 0, r * .22, r * .22, 18), .035); p.slab(oval(0, 0, r * .22, r * .22, 12), -.02, .02, peak=.03, glass=BLUE)
    for s in (-1, 1):
        x = s * (w * .25 + r * .5); p.hoop(rect(x, 0, w * .25 - r * .5 - .03, h * .34), rect(x, 0, w * .25 - r * .5 - .055, h * .34 - .025), .02) if w * .25 - r * .5 > .07 else None; p.slab(rect(x, 0, .035, h * .14), -.012, .012, peak=.02, glass=AMBER if s > 0 else RED)


def panels():
    kinds = [wing, maze, eye, wheel, None, maze, eye, disc, eye, disc, wheel, maze, disc, eye]
    for i, make in enumerate(kinds):
        if not make: continue
        (p, _, y, *_), (q, _, y2, *_) = PLACE[i], PLACE[i + 1]; gap = q - p; w = np.linalg.norm(gap) - .5; h = .84 if i == 0 else .66 if i < 4 else .6; low = min(y, y2); m = (p + q) / 2 + vec(0, max(B['wInner'] + .42, low - DEPTH - .12 - h / 2 - (.25 if i in (6, 8) else 0)), 0)
        b = Board(m, gap, vec(0, 1, 0), 0 if i < 4 else (y2 - y) / np.linalg.norm(gap) * .8); b.hoop(rect(0, 0, w / 2, h / 2), rect(0, 0, w / 2 - .048, h / 2 - .048), .042, edge=.5); make(b, w - .1, h - .1)
        for s in (-1, 1):
            for v in (-.3, .3): b.slab(rect(s * (w / 2 + .05), v * h, .07, .02), -.018, .018)


def flower(a, sort):
    """Sheets of copper folded into each other, with the spout in the middle."""
    r = B['inner']; out_ = vec(math.cos(a), 0, math.sin(a)); up = vec(0, 1, 0); side = np.cross(up, out_); m = out_ * r + up * 1.08
    corners = ((4, 5, 6, 7), (5, 5, 5, 5), (6, 5, 6, 5), (8, 7, 6, 5), (4, 6, 5, 7), (5, 6, 5, 6))[sort]
    for k, (n, R, z) in enumerate(zip(corners, (.5, .43, .32, .22), (.13, .2, .235, .22))):
        t = (math.pi / 4 if n == 4 else math.pi / 2) + k * (.62 if sort != 1 else math.pi / 5); R = R * (1.2 if n == 4 and k == 0 else 1); p = lambda q, d: [m + (side * math.cos(i / n * tau + t) + up * math.sin(i / n * tau + t)) * q + out_ * d for i in range(n)]; hollow = [p(R * .3, z - .17 - .02 * k), p(R * .72, z - .08), p(R, z)]
        for q, w in zip(hollow, hollow[1:]):
            for i in range(n): j = (i + 1) % n; own = rng.random(); H.add([q[i], w[i], w[j], q[j]], [(0, 1, 2, 3)], ROSE, own=own)
        back = [m + (x - m) * 1.0 - out_ * .012 for x in hollow[2]]; H.quads([back, hollow[2]], ROSE, edge=1); H.quads([p(R * .55, max(.0, z - .2)), back], ROSE, own=.2)
    ring = [m + (side * math.cos(i / 14 * tau) + up * math.sin(i / 14 * tau)) * .068 + out_ * .12 for i in range(14)]; H.add(ring, [tuple(range(14))], ROSE, own=.5, edge=.8); H.quads([[x - out_ * .1 for x in ring], ring], ROSE, own=.5)
    for i in range(5): t = i / 5 * tau + .3; c = m + (side * math.cos(t) + up * math.sin(t)) * .038 + out_ * .1215; H.add([c + (side * math.cos(j / 6 * tau) + up * math.sin(j / 6 * tau)) * .013 for j in range(6)], [tuple(range(6))], TILE, own=0.)


def blender(heap, name):
    me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in heap.V], [], heap.F); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    pic = me.uv_layers.new(name='pic'); pic.data.foreach_set('uv', np.array([c for f in heap.U for c in f], np.float32).ravel()); a = me.color_attributes.new('kind', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.array([c for c, f in zip(heap.C, heap.F) for _ in f], np.float32).ravel()); return o


def only(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o


def disk(name, r0, r1, y, grey, glow=0.):
    n = 96; me = bpy.data.meshes.new(name); V = [(r * math.cos(i / n * tau), r * math.sin(i / n * tau), y) for r in (r0, r1) for i in range(n)]; me.from_pydata(V, [], [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (grey, grey, grey, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = glow; me.materials.append(m); return o


def lamp(at, to, power, cone, blend=.7, soft=.05):
    l = bpy.data.lights.new('l', 'SPOT'); l.energy = power; l.spot_size = math.radians(cone); l.spot_blend = blend; l.shadow_soft_size = soft; o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); from mathutils import Vector
    g = lambda p: Vector((p[0], -p[2], p[1])); o.location = g(at); o.rotation_euler = (g(to) - g(at)).to_track_quat('-Z', 'Y').to_euler(); return o


for f in list(bpy.data.objects): bpy.data.objects.remove(f)
basin(); [shell(*p) for p in PLACE]; panels(); [flower(math.radians(a), i) for i, a in enumerate(FLOWERS)]
o = blender(H, 'fountain'); me = o.data; bad = me.validate(verbose=False); me.set_sharp_from_angle(angle=math.radians(24)); say('triangles', sum(len(p.vertices) - 2 for p in me.polygons), 'corners', len(me.vertices), 'mended', bad)
light = me.uv_layers.new(name='light'); me.uv_layers.active = light; only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=2.5 / size, area_weight=.0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers['light'].data.foreach_get('uv', uv); a3 = sum(p.area for p in me.polygons); q = uv.reshape(-1, 2); a2 = sum(abs(sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(p.loop_start + 1, p.loop_start + p.loop_total)) + q[p.loop_start + p.loop_total - 1][0] * q[p.loop_start][1] - q[p.loop_start][0] * q[p.loop_start + p.loop_total - 1][1]) / 2 for p in me.polygons)
say('light map', uv.min().round(3), uv.max().round(3), 'metres across it', round(math.sqrt(a3 / a2), 2))

sc = bpy.context.scene; sc.render.engine = 'CYCLES'; pref = bpy.context.preferences.addons['cycles'].preferences; pref.compute_device_type = 'OPTIX'; pref.get_devices()
for d in pref.devices: d.use = d.type == 'OPTIX'
sc.cycles.device = 'GPU'; sc.world = bpy.data.worlds.new('w'); sky = sc.world.node_tree.nodes.get('Background') or sc.world.node_tree.nodes.new('ShaderNodeBackground')
mat = bpy.data.materials.new('all'); me.materials.append(mat); N, L = mat.node_tree.nodes, mat.node_tree.links; bs = N['Principled BSDF']; bs.inputs['Base Color'].default_value = (.42, .42, .42, 1); bs.inputs['Roughness'].default_value = 1; bs.inputs['Specular IOR Level'].default_value = 0
ground = disk('ground', B['step'] - .1, 30, .0, .12); pool = disk('pool', B['inner'] - .3, B['pool'] + .01, B['wPool'], .1); well = disk('well', 0.001, B['inner'] - .2, B['wInner'], .1)
under = [lamp(c + turn(.72, B['wInner'] + .03, a + k * tau / 3 + .5), c + turn(.42, y - .3, a + k * tau / 3 + .5), 26 * (y - 1.4) ** 1.25, 96) for c, a, y, s, f in PLACE for k in range(3)]
sea = [lamp(turn(9.3, B['wPool'] + .02, i / 40 * tau), turn(6.05, 1.35, i / 40 * tau), 26, 120) for i in range(40)]
pic = bpy.data.images.new('bake', size, size, float_buffer=True, is_data=True); tex = N.new('ShaderNodeTexImage'); tex.image = pic; tex.interpolation = 'Linear'; N.active = tex; way = N.new('ShaderNodeUVMap'); way.uv_map = 'light'; L.new(way.outputs[0], tex.inputs[0])
glow = lambda d, v: setattr(d.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'], 'default_value', v)


def bake(what):
    for l in under: l.hide_render = what != 'under'
    for l in sea: l.hide_render = what != 'sea'
    glow(pool, 1.1 if what == 'sea' else 0); glow(well, 1.4 if what == 'sea' else 0); sky.inputs[1].default_value = 1. if what == 'sky' else 0; sky.inputs[0].default_value = (1, 1, 1, 1); sc.cycles.samples = samples; sc.cycles.max_bounces = 4; sc.render.bake.margin = max(2, size // 256); only(o)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=max(2, size // 256)); a = np.array(pic.pixels[:], np.float32).reshape(size, size, 4)[..., 0]; say(what, 'mean', round(float(a[a > 0].mean()), 3), 'p95', round(float(np.percentile(a[a > 0], 95)), 3), 'p99.5', round(float(np.percentile(a[a > 0], 99.5)), 3)); return a


res = np.ones((size, size, 4), np.float32); most = {}
for i, k in enumerate(('under', 'sky', 'sea')): a = bake(k); most[k] = 1. if k == 'sky' else max(.5, float(np.percentile(a[a > 0], 99.6))); res[..., i] = np.sqrt(np.clip(a / most[k], 0, 1))
im = bpy.data.images.new('sheet', size, size, is_data=True); im.pixels = res.ravel(); im.filepath_raw = os.path.join(out, 'light.png'); im.file_format = 'PNG'; im.save(); say('most', most)

# the pictures to judge the form: the baked light alone, with rough colours
at = N.new('ShaderNodeAttribute'); at.attribute_name = 'kind'; mix = N.new('ShaderNodeCombineColor'); col = N.new('ShaderNodeSeparateColor'); L.new(at.outputs['Color'], col.inputs[0]); ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'CONSTANT'
for i, c in enumerate(((.3, .3, .31), (.05, .1, .2), (.4, .4, .42), (.62, .4, .12), (.3, .2, .09), (.2, .3, .5), (.3, .17, .1))): e = ramp.color_ramp.elements[i] if i < 2 else ramp.color_ramp.elements.new(0); e.position = max(0, i / 7 - .05); e.color = (*c, 1)
L.new(col.outputs[0], ramp.inputs[0]); L.new(ramp.outputs[0], bs.inputs['Base Color'])
for l in under: l.hide_render = False; l.data.color = (1, .75, .35)
for l in sea: l.hide_render = False; l.data.color = (.3, .8, 1)
glow(pool, .06); glow(well, .1); sky.inputs[1].default_value = .12; sky.inputs[0].default_value = (.3, .4, 1, 1); sc.cycles.samples = 64; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1280, 800; sc.view_settings.view_transform = 'AgX'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.sensor_width = 36
from mathutils import Vector
for name, p, t, f in (('front', (1.5, 1.7, 15.5), (.2, 2.7, 0), 26), ('top', (10, 17, 12), (0, 1.5, 0), 30), ('under', (2.4, 2.3, 6.6), (-.6, 4.1, 0), 22), ('flower', (-1.1, 1.35, 8.1), (-.7, 1.15, 6), 30)):
    cam.location = (p[0], -p[2], p[1]); g = Vector((t[0], -t[2], t[1])); cam.rotation_euler = (g - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = f; sc.render.filepath = os.path.join(out, f'look-{name}.png'); bpy.ops.render.render(write_still=True)
only(o); me.materials.clear(); me.uv_layers.active = me.uv_layers['pic']; bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'fountain.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_materials='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'fountain.blend')); say('done')
