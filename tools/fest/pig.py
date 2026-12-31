"""
The golden piggy bank that runs through the city, and its coin. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/fest/pig.py -- <work> show       pictures of the model
  blender --background --factory-startup --python tools/fest/pig.py -- <work> <assets>    pig.glb

Places are those of the game: x to its left, y up, z ahead, in metres. Every moving part is a piece of its own around the place it turns at (JOINTS).
Every corner knows what it is made of or how it glows and how open to the sky it is (`_part`), see FestLook.ts.
"""
import bpy, bmesh, json, math, random, struct, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
KIND = dict(gold=0, rose=1, metal=2, rubber=3, seam=4, ring=5, eyeL=6, eyeR=7, slot=8, coin=9, glass=10)
JOINTS = {'body': (0, 1.05, 0), 'head': (0, 1.50, .80), 'earL': (.33, 1.98, 1.10), 'earR': (-.33, 1.98, 1.10), 'tail': (0, 1.43, -1.30), 'key': (0, 1.86, -.86),
          'legFL': (.47, .92, .56), 'legFR': (-.47, .92, .56), 'legBL': (.47, .92, -.74), 'legBR': (-.47, .92, -.74), 'footFL': (.49, .50, .58), 'footFR': (-.49, .50, .58), 'footBL': (.49, .50, -.76), 'footBR': (-.49, .50, -.76)}
V = lambda p: Vector((p[0], -p[2], p[1]))
FINE, PARTS, LOOK = True, {}, {}
for o in list(bpy.data.objects): bpy.data.objects.remove(o)


def done(bm, mat, move, uv=None, smooth=34):
    """`uv`: metres along the surface, for the engraving."""
    bm.normal_update(); lay = bm.loops.layers.uv.new('uv')
    for f in bm.faces:
        f.smooth = True
        for l in f.loops: c = l.vert.co; p = (c.x, c.z, -c.y); l[lay].uv = uv(p) if uv else (p[2], p[1])
    me = bpy.data.meshes.new(mat); bm.to_mesh(me); bm.free(); me.materials.append(LOOK[mat]); me.set_sharp_from_angle(angle=math.radians(smooth))
    a = me.attributes.new('kind', 'FLOAT', 'POINT'); a.data.foreach_set('value', [KIND[mat]] * len(me.vertices))
    o = bpy.data.objects.new(mat, me); bpy.context.scene.collection.objects.link(o); PARTS.setdefault(move, []).append(o)


def patch(f, u, v, mat, move, gap=.012, t=.03, n=(8, 8), by=.007, lift=0.0, uv=None, closed=False):
    """A plate that lies on the surface f(u, v) between two values of each, with a gap to its neighbours, `t` thick and with a round rim."""
    (u0, u1), (v0, v1) = u, v; e = 1e-4; mid = ((u0 + u1) / 2, (v0 + v1) / 2)
    if gap: du = gap * e / max(1e-9, (V(f(mid[0] + e, mid[1])) - V(f(*mid))).length); dv = gap * e / max(1e-9, (V(f(mid[0], mid[1] + e)) - V(f(*mid))).length); u0, u1, v0, v1 = u0 + du, u1 - du, v0 + dv, v1 - dv
    nu, nv = (max(2, round(k * (1 if FINE else .45))) for k in n); bm = bmesh.new(); top, low = [], []
    for i in range(nu + (0 if closed else 1)):
        a, b = [], []
        for j in range(nv + 1):
            x, y = u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv; p = V(f(x, y)); m = (V(f(x + e, y)) - V(f(x - e, y))).cross(V(f(x, y + e)) - V(f(x, y - e)))
            m = m.normalized() if m.length > 1e-12 else Vector((0, 0, 1)); a.append(bm.verts.new(p + m * lift)); b.append(bm.verts.new(p + m * (lift - t)))
        top.append(a); low.append(b)
    k = len(top); steps = range(k if closed else k - 1)
    for i in steps:
        for j in range(nv): q = (i + 1) % k; bm.faces.new((top[i][j], top[q][j], top[q][j + 1], top[i][j + 1]))
    if t:
        rim = []
        for i in steps:
            q = (i + 1) % k
            for j, s in ((0, 1), (nv, -1)): w = (top[i][j], low[i][j], low[q][j], top[q][j]); bm.faces.new(w if s > 0 else w[::-1]); rim.append(bm.edges.get((top[i][j], top[q][j])))
        if not closed:
            for j in range(nv):
                for i, s in ((0, -1), (nu, 1)): w = (top[i][j], low[i][j], low[i][j + 1], top[i][j + 1]); bm.faces.new(w if s > 0 else w[::-1]); rim.append(bm.edges.get((top[i][j], top[i][j + 1])))
        for w in [w for w in bm.verts if not w.link_faces]: bm.verts.remove(w)
        if by and FINE: bmesh.ops.bevel(bm, geom=rim, offset=by, segments=2, profile=.6, affect='EDGES', clamp_overlap=True)
    done(bm, mat, move, uv)


def spin(rows, mat, at, move, axis=(0, 1, 0), n=32, squash=(1, 1), uv=None):
    """Turned on a lathe around `axis`: (radius, how far along it)."""
    n = n if FINE else max(8, round(n * .45)); z = V(axis).normalized(); x = z.orthogonal().normalized() if abs(z.x) < .9 else Vector((0, 0, 1)); y = z.cross(x); o = V(at); bm = bmesh.new(); all_ = []
    for r, a in rows: all_.append([bm.verts.new(o + z * a + (x * math.cos(w) * squash[0] + y * math.sin(w) * squash[1]) * r) for w in ([2 * math.pi * i / n for i in range(n)] if r > 1e-6 else [0])])
    for a, b in zip(all_, all_[1:]):
        for i in range(n):
            f = [a[i % len(a)], a[(i + 1) % n % len(a)], b[(i + 1) % n % len(b)], b[i % len(b)]]; f = [w for j, w in enumerate(f) if w not in f[:j]]
            if len(f) > 2: bm.faces.new(f)
    done(bm, mat, move, uv)


def tube(path, radius, mat, move, n=12, uv=None):
    """A round bar along a path; `radius` may change along it."""
    n = n if FINE else 6; pts = [V(p) for p in path]; bm = bmesh.new(); rows = []; side = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); side = (side - d * side.dot(d)).normalized() if side else d.orthogonal().normalized(); up = d.cross(side); r = radius(i / (len(pts) - 1)) if callable(radius) else radius
        rows.append([bm.verts.new(p + (side * math.cos(2 * math.pi * k / n) + up * math.sin(2 * math.pi * k / n)) * r) for k in range(n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); done(bm, mat, move, uv)


def box(c, size, mat, move, by=.008, m=None, uv=None):
    """`m`: turns it, in the axes of the game."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(size[0], size[2], size[1]), verts=bm.verts)
    if by and FINE: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=by, segments=2, profile=.6, affect='EDGES', clamp_overlap=True)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(c)) @ (m or Matrix()), verts=bm.verts); done(bm, mat, move, uv)
turn = lambda a, axis: Matrix.Rotation(a, 4, V(axis))


# ---------- what it is made of, for the pictures here only ----------
def look(name, hue, rough, metal, glow=0):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*hue, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; LOOK[name] = m
    if glow: b.inputs['Emission Color'].default_value = (*hue, 1); b.inputs['Emission Strength'].default_value = glow
for a in (('gold', (1, .62, .16), .2, 1), ('rose', (.95, .42, .30), .26, 1), ('metal', (.10, .10, .12), .35, 1), ('rubber', (.015, .015, .018), .7, 0), ('seam', (0, .75, 1), .5, 0, 4), ('ring', (0, .75, 1), .5, 0, 5), ('eyeL', (.2, .9, 1), .3, 0, 5), ('eyeR', (.2, .9, 1), .3, 0, 5), ('slot', (1, .7, .25), .5, 0, 9), ('coin', (1, .66, .2), .24, 1), ('glass', (.01, .012, .02), .05, 0)): look(*a)

S = lambda x, p: math.copysign(abs(x) ** p, x)
# ---------- the shapes that the plates lie on: u goes around once from the top over its left side, v from the back to the front ----------
def belly(u, v, r=0.0):
    a, w = 2 * math.pi * u, max(1e-4, math.sin(math.pi * min(.9999, max(.0001, v)))) ** .82; low = 1 - .10 * max(0, -math.cos(a))
    return (.90 * w + r * 1) * S(math.sin(a), .94), 1.38 + .05 * math.sin(math.pi * v) + (.82 * low * w + r) * S(math.cos(a), .94), -.12 - 1.20 * math.cos(math.pi * v)
def skull(u, v, r=0.0):
    a, w = 2 * math.pi * u, max(1e-4, math.sin(math.pi * min(.9999, max(.0001, v)))) ** .9; jowl = 1 + .10 * max(0, -math.cos(a)) * v
    return (.61 * w * jowl + r) * S(math.sin(a), .95), 1.55 - .03 * v + (.57 * w + r) * S(math.cos(a), .95), 1.17 - .60 * math.cos(math.pi * v)
sweep = lambda f, k: (lambda u, v: f(u, v + k * (math.cos(2 * math.pi * u) * .5 + .5) * math.sin(math.pi * v)))
along = lambda p: (p[2], math.atan2(p[0], p[1] - 1.38) * .85)


def build():
    # ---------- the body: what glows below, and the plates on it ----------
    inner = lambda f, d: (lambda u, v: f(u, v, -d)); skin = sweep(belly, .035)
    patch(lambda u, v: sweep(inner(belly, .034), .035)(u, v), (0, 1), (.01, .90), 'seam', 'body', gap=0, t=0, n=(56, 30), closed=True, uv=along)
    rows = [.045, .20, .385, .60, .775, .885]
    cuts = [[0, .25, .5, .75, 1], [.03, .165, .335, .5, .665, .835, .97], [.045, .2, .31, .42, .5, .58, .69, .8, .955], [.045, .2, .31, .42, .5, .58, .69, .8, .955], [.03, .165, .335, .5, .665, .835, .97]]
    for (v0, v1), c in zip(zip(rows, rows[1:]), cuts):
        for a, b in zip(c, c[1:]):
            # where the coin sits on its side there is one plate less
            patch(skin, (a, b), (v0, v1), 'gold', 'body', gap=.011, t=.032, n=(max(4, round((b - a) * 60)), max(4, round((v1 - v0) * 44))), uv=along)
    # the strip along its back, and the frame of the slot on it
    for v0, v1 in ((.20, .385), (.60, .775), (.775, .885)): patch(skin, (-.045 if v0 < .7 and v0 > .3 else -.03, .045 if v0 < .7 and v0 > .3 else .03), (v0, v1), 'metal', 'body', gap=.011, t=.03, n=(6, 8), uv=along)
    Y = belly(0, .52)[1]
    for s in (1, -1): box((s * .098, Y + .010, -.09), (.072, .085, .64), 'gold', 'body', by=.02); box((0, Y + .010, -.09 + s * .345), (.268, .085, .072), 'gold', 'body', by=.02)
    box((0, Y - .012, -.09), (.13, .05, .62), 'slot', 'body', by=0)
    for s in (1, -1): box((s * .047, Y + .022, -.09), (.034, .062, .62), 'metal', 'body', by=.008)
    # the coin on each side, with a ring of light, and the cross from the ballot
    for s in (1, -1):
        X, at = .895, (0, 1.46, -.13); k = dict(axis=(s, 0, 0), n=56)
        spin([(.415, -.16), (.415, .012), (.402, .024), (.386, .024), (.380, .016)], 'metal', (s * X, at[1], at[2]), 'body', **k); spin([(.380, .012), (.380, .022), (.362, .022), (.362, .012)], 'ring', (s * X, at[1], at[2]), 'body', **k)
        spin([(.360, 0), (.360, .040), (.350, .050), (.318, .050), (.308, .042), (.302, .026), (0, .026)], 'coin', (s * X, at[1], at[2]), 'body', uv=lambda p: (p[2] - at[2], p[1] - at[1]), **k)
        for w in (1, -1): box((s * (X + .032), at[1], at[2]), (.044, .47, .092), 'coin', 'body', by=.014, m=turn(w * math.radians(42), (1, 0, 0)), uv=lambda p: (.33, .33))
        if FINE:
            for i in range(24): w = 2 * math.pi * i / 24; spin([(.012, 0), (.012, .008), (.007, .013), (0, .013)], 'coin', (s * (X + .049), at[1] + .334 * math.sin(w), at[2] + .334 * math.cos(w)), 'body', axis=(s, 0, 0), n=8)
    # rivets in the corners of the plates
    if FINE:
        for (v0, v1), c in zip(zip(rows, rows[1:]), cuts):
            for a, b in zip(c, c[1:]):
                for u in (a, b):
                    for v in (v0, v1):
                        e = .05; q = (u + (e / 5.4 if u == a else -e / 5.4), v + (e / 2.9 if v == v0 else -e / 2.9)); p = skin(*q)
                        if v0 < .1 and v == v0 or abs(p[0]) > .7 and abs(p[2] + .13) < .5 and abs(p[1] - 1.46) < .48: continue
                        m = (V(skin(q[0] + 1e-3, q[1])) - V(p)).cross(V(skin(q[0], q[1] + 1e-3)) - V(p)).normalized(); spin([(.0115, -.004), (.0115, .003), (.007, .007), (0, .007)], 'metal', p, 'body', axis=(m.x, m.z, -m.y), n=8)
    spin([(.262, -.05), (.262, .012), (.240, .034), (.105, .040), (.09, .02), (0, .02)], 'metal', (0, 1.40, -1.285), 'body', axis=(0, .06, -1), n=36)
    # neck
    for i, (r, z) in enumerate(((.60, .80), (.565, .86), (.53, .92))): patch(lambda u, v, r=r, z=z: ((r + .035 * math.cos(2 * math.pi * v)) * math.sin(2 * math.pi * u), 1.46 + (r + .035 * math.cos(2 * math.pi * v)) * math.cos(2 * math.pi * u), z - .035 * math.sin(2 * math.pi * v)), (0, 1), (0, 1), 'rubber', 'body', gap=0, t=0, n=(48, 8), closed=True)
    # ---------- the head ----------
    face = sweep(skull, .02); hv = [.16, .40, .63, .86]
    patch(lambda u, v: sweep(inner(skull, .032), .02)(u, v), (0, 1), (.06, .93), 'seam', 'head', gap=0, t=0, n=(44, 24), closed=True, uv=along)
    for (v0, v1), c in zip(zip(hv, hv[1:]), ([0, .14, .36, .5, .64, .86, 1], [-.09, .09, .3, .5, .7, .91], [-.055, .055, .20, .37, .63, .80, .945])):
        for a, b in zip(c, c[1:]): patch(face, (a, b), (v0, v1), 'gold', 'head', gap=.009, t=.03, n=(max(4, round((b - a) * 44)), 8), uv=along)
    spin([(.36, -.06), (.36, .02), (.335, .05), (.31, .05)], 'metal', (0, 1.46, 1.63), 'head', axis=(0, -.04, 1), n=44)
    # snout
    A = (0, -.04, 1); spin([(.315, .0), (.300, .06), (.285, .16), (.292, .215), (.318, .235), (.330, .262), (.326, .295), (.300, .315), (.272, .312), (.258, .296), (0, .290)], 'rose', (0, 1.46, 1.63), 'head', axis=A, n=48, squash=(1.06, .92))
    spin([(.287, .10), (.300, .105), (.300, .125), (.287, .13)], 'ring', (0, 1.46, 1.63), 'head', axis=A, n=48, squash=(1.06, .92))
    for s in (1, -1):
        q = (s * .108, 1.452, 1.63 + .29); spin([(.052, 0), (.066, .004), (.074, .018), (.066, .026), (.054, .018), (.050, -.0)], 'metal', q, 'head', axis=A, n=24, squash=(.78, 1.2)); spin([(.051, .004), (0, .004)], 'seam', q, 'head', axis=A, n=20, squash=(.78, 1.2))
    # eyes: a dark lens in a frame; what is seen on it is made in the game
    for s, m in ((1, 'eyeL'), (-1, 'eyeR')):
        E = skull(s * .118, .715, .034); D = Vector((s * .40, .36, .84)).normalized(); d = tuple(D)
        spin([(.188, -.12), (.188, .022), (.174, .038), (.156, .038), (.148, .024), (.148, -.02)], 'metal', E, 'head', axis=d, n=36)
        z = V(d); up = (Vector((0, 0, 1)) - z * z.z).normalized(); right = up.cross(z)
        def eye(p, z=z, up=up, right=right, E=E): q = V(p) - V(E); return q.dot(right) / .148, q.dot(up) / .148
        spin([(.148, .010), (.125, .024), (.085, .035), (.040, .041), (0, .042)], m, E, 'head', axis=d, n=36, uv=eye)
        # the lid of armour above it gives it a look
        G = lambda q: Vector((q.x, q.z, -q.y)); U, R = G(up), G(right) * s
        patch(lambda u, v, s=s, E=E, D=D, U=U, R=R: tuple(Vector(E) + D * (.01 + .050 * v) + (U * math.cos((u - .42) * 2.4) + R * math.sin((u - .42) * 2.4)) * (.186 + .058 * v)), (0, 1), (0, 1), 'gold', 'head', gap=0, t=.034 * s, n=(12, 2), by=.006)
    # mouth: a line of light below the snout, turned up at its ends
    tube([(.21 * math.sin(w), 1.20 - .055 * math.cos(w * 1.5), 1.655 - .05 * (1 - math.cos(w))) for w in [(-1 + 2 * i / 16) * 1.05 for i in range(17)]], .011, 'ring', 'head', n=8)
    # ---------- ears: a plate of gold that hangs over a little, rose inside ----------
    for s, m in ((1, 'earL'), (-1, 'earR')):
        J = JOINTS[m]
        def ear(u, v, d=0.0, k=1.0, s=s, J=J):
            w = (u - .5) * 2; wide = .30 * k * (1 - v) ** .62 * (1 + .55 * v); hang = .15 * v * v; return J[0] + s * (w * wide * .82 + .20 * v), J[1] - .10 + .56 * v * k - hang * .8 + d * .3, J[2] + .02 + .10 * w * w + hang * 1.0 + d - .05
        for d, mat, k in ((0, 'gold', 1.0), (.030, 'rose', .80)): patch(lambda u, v, d=d, k=k: ear(u if s < 0 else 1 - u, v, d, k), (0, 1), (0, .985), mat, m, gap=0, t=.028 if d == 0 else .012, n=(10, 12), by=.006)
        spin([(.085, -.05), (.085, .05), (.07, .06), (0, .06)], 'metal', (J[0], J[1] - .06, J[2]), m, axis=(s * .5, .8, 0), n=20)
    # ---------- legs ----------
    for name in ('FL', 'FR', 'BL', 'BR'):
        s = 1 if name[1] == 'L' else -1; back = name[0] == 'B'; L, F = JOINTS['leg' + name], JOINTS['foot' + name]; g = 1.12 if back else 1.0
        def thigh(u, v, s=s, L=L, g=g, r=0.0): a, w = 2 * math.pi * u, math.sin(math.pi * min(.999, max(.001, v))) ** .7; return L[0] + s * .05 + (.235 * g * w + r) * math.sin(a) * .86, L[1] + .20 - .62 * v, L[2] + (.27 * g * w + r) * math.cos(a)
        patch(lambda u, v: thigh(u, v, r=-.025), (0, 1), (.03, .97), 'seam', 'leg' + name, gap=0, t=0, n=(28, 12), closed=True)
        for v0, v1 in ((.06, .54), (.54, .90)):
            for a in (0, .25, .5, .75): patch(thigh, (a + .125, a + .375), (v0, v1), 'gold', 'leg' + name, gap=.008, t=.026, n=(9, 7), by=.006)
        spin([(0, -.20), (.095, -.20), (.105, -.19), (.105, .19), (.095, .20), (0, .20)], 'metal', F, 'foot' + name, axis=(1, 0, 0), n=26); spin([(.070, 0), (.070, .012), (.052, .014), (.052, .004), (0, .004)], 'ring', (F[0] + s * .195, F[1], F[2]), 'foot' + name, axis=(s, 0, 0), n=24)
        k = dict(move='foot' + name, n=30, squash=(1, 1.06))
        spin([(.118, .0), (.150, -.05), (.158, -.12), (.150, -.20), (.156, -.225)], 'gold', F, **k); spin([(.156, -.225), (.142, -.232), (.142, -.250)], 'metal', F, **k); spin([(.146, -.250), (.170, -.254), (.170, -.278), (.146, -.282)], 'ring', F, **k)
        spin([(.142, -.280), (.160, -.290), (.185, -.38), (.198, -.47), (.192, -.495), (.170, -.50), (0, -.50)], 'metal', F, **k)
        for q in (-.05, .05): box((F[0] + q, F[1] - .455, F[2] + .185), (.074, .085, .065), 'gold', 'foot' + name, by=.014)
        tube([(F[0], F[1] + .10, F[2] - .15), (F[0], F[1] - .06, F[2] - .19), (F[0], F[1] - .19, F[2] - .165)], .024, 'metal', 'foot' + name, n=10)
    # ---------- tail: a spring ----------
    J = JOINTS['tail']; N = 72; tube([(J[0] + .135 * math.sin(w) * min(1, i / 9), J[1] + .02 + .135 * (1 - math.cos(w)) * min(1, i / 9) * .95, J[2] - .03 - .40 * i / N) for i in range(N + 1) for w in [2 * math.pi * 2.4 * i / N]], lambda k: .040 - .022 * k, 'rose', 'tail', n=12)
    w = 2 * math.pi * 2.4; spin([(0, -.045), (.032, -.032), (.045, 0), (.032, .032), (0, .045)], 'ring', (.135 * math.sin(w), J[1] + .02 + .135 * (1 - math.cos(w)) * .95, J[2] - .44), 'tail', n=16)
    # ---------- the key that winds it up ----------
    J = JOINTS['key']; K = Vector((0, .86, -.51)).normalized(); at = lambda d: tuple(J[i] + K[i] * d for i in range(3)); a = tuple(K)
    spin([(.13, .02), (.13, .075), (.115, .09), (.07, .09)], 'metal', J, 'body', axis=a, n=28); spin([(.050, .0), (.050, .24), (.066, .25), (.066, .30), (.050, .31), (0, .31)], 'rose', J, 'key', axis=a, n=20)
    side = Vector((1, 0, 0)); c = at(.40)
    for s in (1, -1): q = [Vector(c) + side * s * (.165 + .125 * math.cos(w)) + K * .125 * math.sin(w) for w in [2 * math.pi * i / 36 for i in range(37)]]; tube([tuple(p) for p in q], .034, 'gold', 'key', n=12)
    box(c, (.13, .06, .16), 'gold', 'key', by=.018, m=turn(math.atan2(-K.z, K.y) * -1, (1, 0, 0)))


def coin():
    """Two centimetres would never be seen: it is as large as a plate."""
    k = dict(axis=(0, 0, 1), n=36); spin([(0, -.012), (.082, -.012), (.086, -.020), (.100, -.020), (.106, -.014), (.106, .014), (.100, .020), (.086, .020), (.082, .012), (0, .012)], 'coin', (0, 0, 0), 'coin', uv=lambda p: (p[0] * 3, p[1] * 3), **k)
    for s in (1, -1):
        for w in (1, -1): box((0, 0, s * .013), (.13, .026, .012), 'coin', 'coin', by=.003, m=turn(w * math.radians(45), (0, 0, 1)), uv=lambda p: (.33, .33))


def pack(prefix):
    """Joins what moves together, with the place it turns at in its middle, and writes down how open every corner lies."""
    out = []
    for move, parts in PARTS.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in parts: o.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = prefix + move; out.append((move, o))
    verts, faces = [], []
    for _, o in out:
        b = len(verts); verts += [v.co.copy() for v in o.data.vertices]; faces += [[b + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(verts, faces); random.seed(5); rays = []
    while len(rays) < 40:
        r = Vector([random.uniform(-1, 1) for _ in range(3)])
        if .1 < r.length < 1: rays.append(r.normalized())
    for move, o in out:
        me = o.data; kind = [0.0] * len(me.vertices); me.attributes['kind'].data.foreach_get('value', kind); part = me.attributes.new('_part', 'FLOAT2', 'POINT'); vals = []
        for v, k in zip(me.vertices, kind):
            n = v.normal; p = v.co + n * .004; hit = w = 0
            for r in rays:
                r = r if r.dot(n) > 0 else -r; c = r.dot(n); w += c; h = tree.ray_cast(p, r, .5)
                if h[0]: hit += c * (1 - h[3] / .5) ** .5
            vals += [k, 1 - hit / w]
        part.data.foreach_set('vector', vals); me.attributes.remove(me.attributes['kind']); j = V(JOINTS.get(move, (0, 0, 0))); me.transform(Matrix.Translation(-j)); o.location = j
    tris = sum(len(p.vertices) - 2 for _, o in out for p in o.data.polygons); print('BUILT', prefix, tris, 'triangles', sum(len(o.data.vertices) for _, o in out), 'corners', [round(max(v.co[i] for _, o in out for v in [w for w in o.data.vertices]) , 2) for i in range(3)]); return [o for _, o in out]


build(); near = pack('near_'); PARTS.clear()
if SHOW:
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 1000, 800
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; sc.cycles.device = 'GPU'
    w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .06, .12, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.2
    me = bpy.data.meshes.new('floor'); me.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); f = bpy.data.objects.new('floor', me); sc.collection.objects.link(f); look('floor', (.03, .03, .04), .25, 0); me.materials.append(LOOK['floor'])
    for at, hue, power, size in (((4, 4, 3), (1, .85, .7), 420, 3), ((-4, 5, 2), (.3, .7, 1), 420, 3), ((-2, 3, -5), (1, .3, .8), 420, 3), ((3, 3.5, -4), (.6, .8, 1), 300, 3)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = power, size, hue; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = V(at); o.rotation_euler = (V((0, 1.2, 0)) - V(at)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 45
    for name, at, to in (('vorn', (2.9, 1.9, 4.6), (0, 1.15, .1)), ('seite', (5.6, 1.5, 0), (0, 1.2, .1)), ('hinten', (2.8, 3.0, -4.4), (0, 1.2, -.1)), ('gesicht', (.75, 1.85, 3.6), (0, 1.55, 1.2))):
        cam.location = V(at); cam.rotation_euler = (V(to) - V(at)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = str(WORK / f'{name}.png'); bpy.ops.render.render(write_still=True)
else:
    FINE = False; build(); far = pack('far_'); PARTS.clear(); FINE = True; coin(); bits = pack('')
    UNIT, data, views, accessors, meshes, nodes = 16000, bytearray(), [], [], [], []
    def put(a, size, target, **more):
        """One view and one accessor; every corner begins at a whole number of four bytes."""
        while len(data) % 4: data.append(0)
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes, target=target, **({'byteStride': a.itemsize * a.shape[1]} if target == 34962 else {}))); data.extend(a.tobytes())
        accessors.append(dict(bufferView=len(views) - 1, componentType={'i2': 5122, 'i1': 5120, 'u1': 5121, 'u2': 5123}[a.dtype.str[1:]], count=len(a), type=size, **more)); return len(accessors) - 1
    for o in near + far + bits:
        me = o.data; me.calc_loop_triangles(); tri = np.array([t.loops[:] for t in me.loop_triangles]).ravel(); vert = np.array([l.vertex_index for l in me.loops])
        get = lambda src, key, k: (lambda a: (src.foreach_get(key, a), a.reshape(-1, k))[1])(np.zeros(len(src) * k, 'f'))
        turned = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
        co, no, uv, part = turned(get(me.vertices, 'co', 3))[vert] * UNIT, turned(get(me.corner_normals, 'vector', 3)) * 127, get(me.uv_layers['uv'].uv, 'vector', 2) * 8192, get(me.attributes['_part'].data, 'vector', 2)[vert] * (1, 255)
        rows = np.concatenate([co, no, uv, part], 1).round().astype('i4'); kept, back = np.unique(rows[tri], axis=0, return_inverse=True); n = len(kept); assert n < 65536 and abs(kept[:, :3]).max() < 32768 and abs(kept[:, 6:8]).max() < 32768; z = np.zeros((n, 1), 'i4')
        a = dict(POSITION=put(np.concatenate([kept[:, :3], z], 1).astype('<i2'), 'VEC3', 34962, min=kept[:, :3].min(0).tolist(), max=kept[:, :3].max(0).tolist()), NORMAL=put(np.concatenate([kept[:, 3:6], z], 1).astype('i1'), 'VEC3', 34962, normalized=True),
                 TEXCOORD_0=put(kept[:, 6:8].astype('<i2'), 'VEC2', 34962), _PART=put(np.concatenate([kept[:, 8:10], z, z], 1).astype('u1'), 'VEC4', 34962))
        meshes.append(dict(name=o.name, primitives=[dict(attributes=a, indices=put(back.ravel().astype('<u2')[:, None], 'SCALAR', 34963))])); j = JOINTS.get(o.name.split('_')[-1], (0, 0, 0)); nodes.append(dict(name=o.name, mesh=len(meshes) - 1, translation=list(j), scale=[1 / UNIT] * 3))
    while len(data) % 4: data.append(0)
    j = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(data))]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    out = Path(WHAT).resolve(); out.mkdir(parents=True, exist_ok=True); (out / 'pig.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data)); print('WROTE', 28 + len(j) + len(data), sum(accessors[m['primitives'][0]['attributes']['POSITION']]['count'] for m in meshes))
