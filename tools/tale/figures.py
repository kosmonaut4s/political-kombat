"""
The two who play in the story of the light: the last gas lantern of Berlin, and the main fuse of the city, which has had enough. Built only in Blender; nothing was loaded.

  blender --background --factory-startup --python tools/tale/figures.py -- <work> show       pictures of both
  blender --background --factory-startup --python tools/tale/figures.py -- <work> <assets>    lantern.glb and fuse.glb

Places are those of the game: x to its left, y up, z ahead, in metres. Every moving part is a piece of its own around the place it turns at (JOINTS).
"""
import bpy, math, sys
from mathutils import Matrix, Vector
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'blender'))
import kit
from kit import JOINTS, KIND, PARTS, V, box, look, pack, patch, spin, tube, turn

argv = sys.argv[sys.argv.index('--') + 1:]; WORK, WHAT = Path(argv[0]).resolve(), argv[1]; SHOW = WHAT == 'show'; WORK.mkdir(parents=True, exist_ok=True)
KIND.update(gold=0, rose=1, metal=2, rubber=3, seam=4, ring=5, eyeL=6, eyeR=7, slot=8, coin=9, iron=10, china=11, pane=12, cloth=13, straw=14)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in (('gold', (1, .62, .16), .2, 1), ('rose', (.95, .42, .30), .26, 1), ('metal', (.10, .10, .12), .35, 1), ('rubber', (.015, .015, .018), .7, 0), ('ring', (1, .1, .05), .5, 0, 5), ('eyeL', (.2, .9, 1), .4, 0, 3), ('eyeR', (.2, .9, 1), .4, 0, 3),
          ('iron', (.02, .09, .065), .38, .6), ('china', (.82, .80, .74), .16, 0), ('pane', (1, .60, .20), .4, 0, 3), ('cloth', (.55, .03, .04), .85, 0), ('straw', (.75, .52, .20), .8, 0)): look(*a)
TAU = 2 * math.pi


def eyes(at, r, lean, move, apart, wide=0.0):
    """Two eyes of light in frames; `lean` is where they look to, `apart` half the way between them. What is seen on them is made in the game."""
    for s, m in ((1, 'eyeL'), (-1, 'eyeR')):
        E = (at[0] + s * apart, at[1], at[2]); D = Vector((s * wide, lean, 1)).normalized(); d = tuple(D); z = V(d); up = (Vector((0, 0, 1)) - z * z.z).normalized(); right = up.cross(z)
        def eye(p, z=z, up=up, right=right, E=E): q = V(p) - V(E); return q.dot(right) / r, q.dot(up) / r
        spin([(r * 1.24, -.03), (r * 1.24, .010), (r * 1.15, .020), (r * 1.04, .018), (r, .010), (r, -.01)], 'metal', E, move, axis=d, n=32)
        spin([(r, .006), (r * .85, .013), (r * .55, .019), (r * .25, .022), (0, .023)], m, E, move, axis=d, n=32, uv=eye)


def shoe(x, wide, back, high, front, move):
    """Round at the heel and at the toe, flat below, highest where the leg goes in."""
    def f(u, v):
        k = max(0, 1 - abs(2 * v - 1) ** 2.6) ** .5; low = .018; top = low + (high - low) * k * (1 - .42 * max(0, v - .25) ** 1.4 / .75 ** 1.4); a = TAU * u; c, q = math.cos(a), math.sin(a)
        return x + wide * k * (1 + .12 * math.sin(math.pi * v)) * math.copysign(abs(q) ** .8, q), low + (top - low) * (.5 + .5 * math.copysign(abs(c) ** .8, c)), -back + (back + front) * v
    patch(f, (0, 1), (.002, .998), 'rubber', move, gap=0, t=0, n=(28, 20), closed=True)


def lantern():
    """Cast iron with a skirt that is fluted like a column, a crossbar for its arms, a head with six panes, and a scarf against the draught."""
    JOINTS.clear(); JOINTS.update(body=(0, .54, 0), head=(0, 1.10, 0), brow=(0, 1.475, .23), scarf=(-.055, 1.015, .085), armL=(.085, .955, 0), armR=(-.085, .955, 0), legL=(.095, .56, 0), legR=(-.095, .56, 0), footL=(.105, .30, 0), footR=(-.105, .30, 0))
    flute = lambda r, y, a, k: (r * (1 + k * abs(math.cos(8 * a)) ** 3) * math.sin(a), y, r * (1 + k * abs(math.cos(8 * a)) ** 3) * math.cos(a))
    # the skirt: from the wide foot of the post up to its neck
    rows = [(.0, .222, .52), (.10, .215, .56), (.35, .165, .66), (.6, .112, .78), (.8, .086, .88), (1, .078, .98)]
    def post(u, v):
        for (a, r0, y0), (b, r1, y1) in zip(rows, rows[1:]):
            if v <= b + 1e-3: k = (v - a) / (b - a); e = k * k * (3 - 2 * k) if a else k; return flute(r0 + (r1 - r0) * e, y0 + (y1 - y0) * k, TAU * u, .05)
    patch(post, (0, 1), (0, 1), 'iron', 'body', gap=0, t=0, n=(96, 26), closed=True)
    spin([(0, .505), (.19, .505), (.232, .512), (.240, .528), (.232, .546), (.218, .552)], 'iron', (0, 0, 0), 'body', n=48)
    for r, y, t, m in ((.186, .628, .012, 'gold'), (.103, .822, .010, 'gold'), (.090, .915, .013, 'iron'), (.088, .990, .015, 'gold')): spin([(r - .012, y - t), (r + .004, y - t * .8), (r + .010, y), (r + .004, y + t * .8), (r - .012, y + t)], m, (0, 0, 0), 'body', n=48)
    spin([(.072, .97), (.072, 1.06), (.088, 1.075), (.094, 1.09), (.094, 1.105), (0, 1.105)], 'iron', (0, 0, 0), 'body', n=36)
    # the small door with the tap behind it, and its number
    box((0, .705, .150), (.092, .120, .030), 'iron', 'body', by=.010, m=turn(math.radians(-27), (1, 0, 0))); box((0, .712, .168), (.066, .040, .010), 'gold', 'body', by=.004, m=turn(math.radians(-27), (1, 0, 0)))
    if kit.FINE:
        for x in (-.034, .034):
            for y in (.666, .752): spin([(.0065, 0), (.0065, .005), (0, .007)], 'gold', (x, y, .186 - (y - .66) * .5), 'body', axis=(0, .5, 1), n=8)
    # ---------- the head: gallery, six panes between bars, a roof that swings out, a chimney with a ball on it ----------
    spin([(.060, 1.09), (.100, 1.10), (.128, 1.125), (.142, 1.150), (.150, 1.165), (.150, 1.180), (0, 1.180)], 'iron', (0, 0, 0), 'head', n=36); spin([(.140, 1.146), (.158, 1.152), (.162, 1.162), (.156, 1.172), (.140, 1.174)], 'gold', (0, 0, 0), 'head', n=36)
    lo, hi, Y0, Y1 = .150, .232, 1.185, 1.515; corner = lambda i, r, y: (r * math.sin(TAU * (i + .5) / 6), y, r * math.cos(TAU * (i + .5) / 6))
    for i in range(6):
        a0, a1, b0, b1 = corner(i - 1, lo, Y0), corner(i, lo, Y0), corner(i - 1, hi, Y1), corner(i, hi, Y1)
        mix = lambda u, v, a0=a0, a1=a1, b0=b0, b1=b1: tuple((a0[k] * (1 - u) + a1[k] * u) * (1 - v) + (b0[k] * (1 - u) + b1[k] * u) * v for k in range(3))
        # across from -1 to 1 and up from 0 to 1, for the flame that is drawn on it
        patch(mix, (0, 1), (0, 1), 'pane', 'head', gap=.004, t=.006, n=(6, 8), by=0, uv=lambda p, i=i: ((p[0] * math.cos(TAU * i / 6) - p[2] * math.sin(TAU * i / 6)) / .13, (p[1] - Y0) / (Y1 - Y0)))
        tube([a1, tuple((a1[k] + b1[k]) / 2 for k in range(3)), b1], .0115, 'iron', 'head', n=8)
        for r, y, t in ((lo, Y0, .012), (hi, Y1, .014)): tube([corner(i - 1, r, y), corner(i, r, y)], t, 'iron', 'head', n=8)
        spin([(0, -.016), (.014, -.008), (.017, 0), (.014, .008), (0, .016)], 'gold', b1, 'head', n=12)
    def roof(u, v):
        a = TAU * u; k = ((a / TAU * 6 + .5) % 1 - .5) * TAU / 6; six = math.cos(math.pi / 6) / math.cos(((a + math.pi / 6) % (math.pi / 3)) - math.pi / 6); r = .292 * max(0, 1 - v) ** .85 * six * (1 - .1 * math.sin(math.pi * v)) + .062 * v; return r * math.sin(a), 1.532 + .165 * max(0, v) ** 1.25 - .018 * (1 - v) ** 4, r * math.cos(a)
    patch(roof, (0, 1), (0, 1), 'iron', 'head', gap=0, t=.012, n=(72, 14), closed=True)
    spin([(.060, 1.69), (.060, 1.735), (.088, 1.742), (.092, 1.752), (.070, 1.772), (.030, 1.790), (.018, 1.800)], 'iron', (0, 0, 0), 'head', n=28); spin([(0, 1.796), (.020, 1.802), (.030, 1.820), (.032, 1.832), (.024, 1.850), (.008, 1.862), (0, 1.885)], 'gold', (0, 0, 0), 'head', n=20)
    if kit.FINE:
        for i in range(8): a = TAU * i / 8; box((.061 * math.sin(a), 1.713, .061 * math.cos(a)), (.012, .026, .012), 'pane', 'head', by=0, uv=lambda p: (0, .5))
    eyes((0, 1.352, .180), .050, -.14, 'head', .063)
    tube([(.044 * math.sin(w), 1.262 - .020 * math.cos(w), .168) for w in [-1.15 + 2.3 * i / 12 for i in range(13)]], .0065, 'iron', 'head', n=8)
    # one brow for each eye: what it thinks is seen there
    tube([(.118, 1.446, .213), (.088, 1.462, .226), (.052, 1.462, .230), (.026, 1.452, .228)], .0095, 'iron', 'brow', n=8); tube([(-.118, 1.446, .213), (-.088, 1.462, .226), (-.052, 1.462, .230), (-.026, 1.452, .228)], .0095, 'iron', 'brow', n=8)
    # the scarf: twice around, and an end that flies behind it
    for y, r, k in ((1.030, .094, .0), (.996, .099, .8)): patch(lambda u, v, y=y, r=r, k=k: ((r + .025 * math.cos(TAU * v)) * math.sin(TAU * u), y + .026 * math.sin(TAU * v) + .008 * math.sin(TAU * u * 2 + k), (r + .025 * math.cos(TAU * v)) * math.cos(TAU * u)), (0, 1), (0, 1), 'cloth', 'body', gap=0, t=0, n=(40, 12), closed=True)
    spin([(0, -.030), (.024, -.022), (.034, 0), (.026, .022), (0, .030)], 'cloth', (-.055, 1.012, .108), 'body', axis=(-.3, -.4, 1), n=14)
    for q, long in ((0, .235), (1, .190)): patch(lambda u, v, q=q, long=long: (-.055 + (u - .5) * (.062 + .018 * v) - .034 * q * v + .008 * math.sin(v * 7 + q), 1.004 - long * v, .118 + .020 * math.sin(v * 5 + q * 2) + .012 * math.cos((u - .5) * 5) + .012 * q), (0, 1), (0, 1), 'cloth', 'scarf', gap=0, t=.009, n=(8, 14), by=.003)
    # ---------- arms from the bar on which the ladder used to lean ----------
    for s, m in ((1, 'armL'), (-1, 'armR')):
        x, y, _ = JOINTS[m]; spin([(0, -.026), (.022, -.018), (.030, 0), (.022, .018), (0, .026)], 'gold', (x, y, 0), m, axis=(1, 0, 0), n=16)
        tube([(x + s * .01, y, 0), (x + s * .07, y - .02, .004), (x + s * .118, y - .075, .012), (x + s * .132, y - .15, .024), (x + s * .128, y - .215, .044)], lambda k: .0155 - .003 * k, 'iron', m, n=10)
        spin([(.017, -.012), (.026, -.006), (.026, .008), (.017, .014)], 'gold', (x + s * .128, y - .215, .044), m, axis=(0, -1, .3), n=16)
        h = (x + s * .127, y - .252, .056); spin([(0, -.036), (.024, -.027), (.034, 0), (.026, .026), (0, .036)], 'cloth', h, m, n=16); spin([(0, -.020), (.012, -.012), (.014, .004), (0, .020)], 'cloth', (h[0] - s * .026, h[1] + .012, h[2] + .018), m, axis=(-s, .6, .4), n=10)
    # ---------- legs with knees, and boots ----------
    for s, l, f in ((1, 'legL', 'footL'), (-1, 'legR', 'footR')):
        (x0, y0, _), (x1, y1, _) = JOINTS[l], JOINTS[f]; tube([(x0, y0, 0), (x0 + s * .005, y0 - .10, .006), (x1, y1, 0)], lambda k: .034 - .009 * k, 'iron', l, n=12)
        spin([(0, -.034), (.022, -.030), (.032, 0), (.022, .030), (0, .034)], 'gold', (x1, y1, 0), f, axis=(1, 0, 0), n=16); tube([(x1, y1, 0), (x1, .19, -.006), (x1, .10, 0)], lambda k: .022 + .010 * k, 'iron', f, n=12)
        spin([(.040, .100), (.052, .105), (.054, .122), (.050, .134), (.034, .138)], 'gold', (x1, 0, 0), f, n=20)
        shoe(x1, .062, .070, .118, .165, f)
        box((x1, .012, .052), (.118, .024, .250), 'metal', f, by=.008)


def fuse():
    """Porcelain with a thread of brass, legs of springs, arms of cable with plugs for hands; for later a hat and a suitcase."""
    JOINTS.clear(); JOINTS.update(body=(0, .60, 0), brow=(0, .985, .33), hat=(0, 1.17, 0), armL=(.33, .80, .02), armR=(-.33, .80, .02), case=(-.50, .47, .10), legL=(.14, .45, 0), legR=(-.14, .45, 0), footL=(.15, .13, .01), footR=(-.15, .13, .01))
    R = .335
    # the porcelain: a round shoulder, ribs for whoever screws it in, a waist, and the thread below
    spin([(.255, .575), (.300, .580), (.318, .592), (.324, .610), (.324, .640)], 'china', (0, 0, 0), 'body', n=72)
    def ribs(u, v): r = R - .012 + .020 * (.5 + .5 * math.cos(26 * TAU * u)) ** .6 * math.sin(math.pi * min(1, max(0, v))) ** .35; return r * math.sin(TAU * u), .640 + .115 * v, r * math.cos(TAU * u)
    patch(ribs, (0, 1), (0, 1), 'china', 'body', gap=0, t=0, n=(260 if kit.FINE else 120, 12), closed=True)
    spin([(.324, .755), (.334, .762), (.338, .780), (.338, .985), (.332, 1.030), (.312, 1.068), (.275, 1.095), (.232, 1.106), (.222, 1.108)], 'china', (0, 0, 0), 'body', n=72)
    spin([(.222, 1.100), (.226, 1.118), (.214, 1.130), (.196, 1.130), (.188, 1.118), (.186, 1.090)], 'gold', (0, 0, 0), 'body', n=56); spin([(.188, 1.108), (.150, 1.126), (.080, 1.138), (0, 1.142)], 'pane', (0, 0, 0), 'body', n=40, uv=lambda p: (p[0] * 5, .2)); spin([(.050, 1.136), (.050, 1.150), (.036, 1.160), (0, 1.163)], 'ring', (0, 0, 0), 'body', n=24)
    spin([(.334, .772), (.346, .776), (.350, .784), (.346, .792), (.334, .796)], 'ring', (0, 0, 0), 'body', n=72)
    N = 3 * 48; thread = [(.268 * math.sin(TAU * 3 * i / N), .555 - .105 * i / N, .268 * math.cos(TAU * 3 * i / N)) for i in range(N + 1)]
    spin([(.262, .578), (.262, .440), (.240, .428), (.120, .404), (.100, .392)], 'gold', (0, 0, 0), 'body', n=56); tube(thread, .0165, 'gold', 'body', n=8); spin([(.100, .400), (.098, .372), (.080, .356), (0, .350)], 'metal', (0, 0, 0), 'body', n=32)
    eyes((0, .915, .318), .078, .06, 'body', .108, .28)
    tube([(.215, .985, .278), (.160, 1.018, .312), (.095, 1.014, .334), (.040, .990, .342)], .0165, 'metal', 'brow', n=10); tube([(-.215, .985, .278), (-.160, 1.018, .312), (-.095, 1.014, .334), (-.040, .990, .342)], .0165, 'metal', 'brow', n=10)
    tube([(.075 * math.sin(w), .806 + .020 * math.cos(w * 1.3) - .010, .338 - .008 * w * w) for w in [-1.2 + 2.4 * i / 14 for i in range(15)]], .009, 'metal', 'body', n=8)
    # ---------- arms: two cores twisted around each other, and a plug ----------
    for s, m in ((1, 'armL'), (-1, 'armR')):
        x, y, z = JOINTS[m]; spin([(.052, -.03), (.052, .012), (.040, .022), (0, .022)], 'metal', (x - s * .005, y, z), m, axis=(s, 0, 0), n=24)
        way = lambda k, x=x, y=y, z=z, s=s: (x + s * (.02 + .165 * math.sin(k * 1.75)), y - .30 * k ** 1.5, z + .075 * k * k)
        for q, mat in ((0, 'rubber'), (math.pi, 'rose')): tube([tuple(Vector(way(k)) + Vector((.013 * math.cos(k * 17 + q), .006 * math.sin(k * 17 + q), .013 * math.sin(k * 17 + q)))) for k in [i / 34 for i in range(35)]], .0145, mat, m, n=8)
        h = way(1); a = (s * .10, -1, .28); spin([(.026, -.02), (.034, .0), (.058, .022), (.062, .038), (.062, .088), (.054, .094), (0, .094)], 'rubber', h, m, axis=a, n=26); spin([(.0625, .050), (.066, .054), (.066, .064), (.0625, .068)], 'ring', h, m, axis=a, n=26)
        A = Vector(a).normalized(); side = Vector((1, 0, 0)); side = (side - A * side.dot(A)).normalized()
        for q in (-1, 1): p = Vector(h) + side * q * .024 + A * .09; spin([(.0088, 0), (.0088, .046), (.005, .052), (0, .053)], 'gold', tuple(p), m, axis=a, n=10)
    # ---------- legs: springs that bounce ----------
    for s, l, f in ((1, 'legL', 'footL'), (-1, 'legR', 'footR')):
        (x0, y0, z0), (x1, y1, z1) = JOINTS[l], JOINTS[f]; K = 90; spin([(.060, .02), (.060, -.012), (.045, -.02), (0, -.02)], 'metal', (x0, y0, z0), l, n=24)
        tube([(x0 + (x1 - x0) * i / K + .040 * math.cos(TAU * 5 * i / K), y0 - .01 + (y1 - y0 - .02) * i / K, z0 + (z1 - z0) * i / K + .040 * math.sin(TAU * 5 * i / K)) for i in range(K + 1)], .0105, 'rose', l, n=8)
        spin([(.050, -.03), (.066, -.025), (.074, .0), (.066, .018), (.050, .022), (0, .022)], 'metal', (x1, y1, z1), f, n=26)
        shoe(x1, .084, .078, .128, .190, f)
        box((x1, .012, .055), (.158, .024, .292), 'ring', f, by=.008)
    # ---------- for its holiday ----------
    hat = lambda u, v: ((.36 * v + .001) * math.sin(TAU * u), 1.150 + .012 * math.sin(TAU * u * 3) * v ** 3 - .030 * v ** 2 + .010, (.36 * v + .001) * math.cos(TAU * u)); patch(hat, (0, 1), (.5, 1), 'straw', 'hat', gap=0, t=.012, n=(56, 8), closed=True)
    spin([(.212, 1.150), (.206, 1.215), (.190, 1.268), (.150, 1.290), (.070, 1.284), (0, 1.278)], 'straw', (0, 0, 0), 'hat', n=48); spin([(.211, 1.160), (.218, 1.165), (.214, 1.205), (.206, 1.210)], 'cloth', (0, 0, 0), 'hat', n=48)
    X, Y, Z = JOINTS['case']; box((X, Y - .165, Z), (.115, .230, .330), 'rose', 'case', by=.022)
    for z in (-.10, .10): box((X, Y - .165, Z + z), (.122, .236, .034), 'rubber', 'case', by=.006)
    tube([(X, Y - .055, Z - .052), (X, Y - .012, Z - .045), (X, Y - .002, Z), (X, Y - .012, Z + .045), (X, Y - .055, Z + .052)], .0105, 'rubber', 'case', n=8); spin([(.040, 0), (.040, .004), (0, .005)], 'cloth', (X - .058, Y - .16, Z), 'case', axis=(-1, 0, 0), n=20)


PICTURES = lambda y: (('vorn', (1.35, y + .35, 2.6), (0, y, 0)), ('seite', (3.0, y + .1, .2), (0, y, 0)), ('hinten', (-1.5, y + .7, -2.5), (0, y, 0)), ('gesicht', (.35, y + .35, 1.35), (0, y + .28, .1)))
for name, make, mid in (('lantern', lantern, .95), ('fuse', fuse, .66)):
    kit.FINE = True; PARTS.clear(); make(); near = pack('near_')
    if SHOW:
        (WORK / name).mkdir(exist_ok=True); kit.show(WORK / name, PICTURES(mid)); bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); continue
    PARTS.clear(); kit.FINE = False; make(); far = pack('far_'); kit.write(Path(WHAT).resolve() / f'{name}.glb', near + far)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
