"""
The revolving door between those who watch over something and those who advise on it: nine metres of bronze, brass and glass. Its four wings never stand still, and the sign on top of it says
what it is for. Whoever comes is at +z or at -z, y = 0 is the ground. The band of letters around it and the light are painted by the game (src/world/view/DoorLook.ts).
"""
from craft import *
from studio import CLEAN, clean

SIZE = 2048
R, HIGH = 3.50, 5.20                      # inside of the glass, and how high the wings are
BAND = (5.42, 6.46, 3.90)                 # the band of letters: from, to, and its radius
HALF = math.radians(43)                   # how far an opening reaches to each side
MARK = (9.46, .78)                        # the sign on top: its middle and its radius
at = lambda a, r, y: (r * math.sin(a), y, r * math.cos(a))
OWN = dict(CLEAN, bronze=clean((.155, .088, .042), .27, 1.0, .5), stone=clean((.020, .021, .026), .10, 0.0, .3))


def joints(): bones(body=((0, 0, 0), None), wheel=((0, 0, 0), None), mark=((0, MARK[0], 0), None))


def around(profile, mat, a0=0.0, a1=TAU, n=96, parts=8, bone='body', **k):
    """A moulding that runs around the middle from a0 to a1; `profile`: how far out and how high. In pieces, or its strips would be longer than the sheet has room for."""
    wide = sum(math.dist(p, q) for p, q in zip(profile, profile[1:])); m = len(profile) - 1; full = (a1 - a0) * profile[0][0] / parts
    for i in range(parts): sheet(lambda u, v, i=i: at(a0 + (a1 - a0) * (i + u) / parts, *profile[min(m, round(v * m))]), mat, bone, n=(max(1, n // parts), m), size=(full, wide), **k)


def floor():
    around([(3.42, .034), (3.44, .046), (3.92, .046), (3.96, .034), (3.98, -.02), (3.98, -.45)], 'bronze', smooth=40)
    sheet(lambda u, v: at(TAU * u, 3.42 * v + .004, .034), 'terrazzo', 'body', n=(72, 6), closed=True, size=(5, 4))
    for r in (1.02, 2.18, 3.30): around([(r, .034), (r + .006, .041), (r + .046, .041), (r + .052, .034)], 'brass', n=72, parts=4)
    # a star with sixteen rays: every direction is as good as any other
    for i in range(16):
        a, far = TAU * i / 16, 2.18 if i % 2 else 3.30; w = .020 if i % 2 else .034
        sheet(lambda u, v, a=a, far=far, w=w: tuple(Vector(at(a, 1.07 + (far - 1.07) * v, .041)) + Vector((math.cos(a), 0, -math.sin(a))) * (u - .5) * 2 * w * (1 - .8 * v)), 'brass', 'body', n=(1, 4))
    # the steps are ribbed where people walk in
    for s in (0, math.pi):
        for r in (3.52, 3.60, 3.68, 3.76, 3.84): tube([at(s - HALF * .9 + 1.8 * HALF * i / 14, r, .047) for i in range(15)], .009, 'steel', 'body', n=6, each=1)


def post(a, **k):
    """A column of reeds on a foot of brass, with a line of light down its front."""
    x, _, z = at(a, 3.69, 0)
    spin([(.27, -.45), (.27, .10), (.255, .13), (.255, .40), (.235, .44), (.25, .47), (.25, .50), (.215, .55), (.19, .58)], 'stone', (x, 0, z), 'body', n=28, smooth=35, **k)
    spin([(.190, .565), (.225, .575), (.232, .600), (.222, .625), (.196, .635), (.190, .660), (.205, .675), (.205, .690), (.180, .705)], 'brass', (x, 0, z), 'body', n=28, smooth=45, **k)
    spin([(.155, .68), (.155, HIGH - .22)], 'bronze', (x, 0, z), 'body', n=20, **k)
    for i in range(14):
        b = a + TAU * i / 14
        if i == 0: continue
        q = (x + .155 * math.sin(b), 0, z + .155 * math.cos(b)); tube([(q[0], .70, q[2]), (q[0], HIGH - .24, q[2])], .030, 'bronze', 'body', n=8, each=1, caps=False, **k)
    c = (x + .158 * math.sin(a), (HIGH + .46) / 2, z + .158 * math.cos(a)); box(c, (.046, HIGH - .98, .036), 'light', 'body', by_=.006, axis=(math.sin(a), 0, math.cos(a)), glow='lampA', **k)
    spin([(.180, HIGH - .26), (.205, HIGH - .245), (.205, HIGH - .230), (.190, HIGH - .215), (.196, HIGH - .19), (.240, HIGH - .14), (.262, HIGH - .08), (.262, HIGH - .02)], 'brass', (x, 0, z), 'body', n=28, smooth=45, **k)


def walls():
    k = dict(twin=True); a0, a1 = HALF + .055, math.pi - HALF - .055; n = 24
    around([(3.50, .30), (3.50, .46), (3.53, .49), (3.71, .49), (3.74, .46), (3.74, .12), (3.78, .08), (3.78, -.45)], 'stone', a0, a1, n, 3, smooth=35, **k); around([(3.53, .49), (3.545, .515), (3.695, .515), (3.71, .49)], 'brass', a0, a1, n, 3, smooth=35, **k)
    bar = lambda y, h, mat='bronze', w=.05: around([(3.60 - w, y - h / 2), (3.60 - w, y + h / 2), (3.60 + w, y + h / 2), (3.60 + w, y - h / 2), (3.60 - w, y - h / 2)], mat, a0, a1, n, 3, smooth=20, **k)
    rows = (.515, 2.56, 4.02, HIGH - .06); bar(rows[1], .070); bar(rows[2], .050); bar(rows[3], .12, w=.07)
    cuts = [a0 + (a1 - a0) * i / 4 for i in range(5)]
    for i, a in enumerate(cuts[1:-1]):
        x, _, z = at(a, 3.60, 0); box((x, (rows[0] + rows[3]) / 2, z), (.055, rows[3] - rows[0], .11), 'bronze', 'body', by_=.008, axis=(math.sin(a), 0, math.cos(a)), **k)
        for y in (rows[1], rows[2]): spin([(.0, .02), (.030, .018), (.046, .004), (.048, -.01)], 'brass', at(a, 3.655, y), 'body', axis=(math.sin(a), 0, math.cos(a)), n=16, smooth=60, **k)
    for a, b in zip(cuts, cuts[1:]):
        for lo, hi in zip(rows, rows[1:]): sheet(lambda u, v, a=a, b=b, lo=lo, hi=hi: at(a + .009 + (b - a - .018) * u, 3.60, lo + .03 + (hi - lo - .06) * v), 'pane', 'body', n=(6, 1), glow='pane', **k)
    # a rail outside for those who wait until somebody else has gone first
    tube([at(a0 + .02 + (a1 - a0 - .04) * i / 20, 3.80, 1.06) for i in range(21)], .024, 'brass', 'body', n=12, each=1, **k)
    for a in cuts[1:-1]: tube([at(a, 3.64, 1.06), at(a, 3.80, 1.06)], .013, 'brass', 'body', n=8, each=1, **k); spin([(.036, 0), (.034, .012), (.016, .018)], 'brass', at(a, 3.650, 1.06), 'body', axis=(math.sin(a), 0, math.cos(a)), n=14, **k)


def roof():
    lo, hi, r = BAND
    # below: lamps as over the entrance of a theatre
    around([(3.46, HIGH + .02), (3.48, HIGH - .02), (3.90, HIGH - .02), (3.99, HIGH), (4.03, HIGH + .06), (4.01, HIGH + .12), (3.97, HIGH + .15), (3.97, lo - .02), (r, lo)], 'brass', smooth=45)
    for i in range(44): a = TAU * (i + .5) / 44; spin([(.044, .012), (.040, -.006), (.030, -.012)], 'bronze', at(a, 3.925, HIGH - .02), 'body', n=12); spin([(.028, -.006), (.036, -.026), (.030, -.048), (.014, -.060), (0, -.062)], 'light', at(a, 3.925, HIGH - .02), 'body', n=10, smooth=80, glow='lampB')
    around([(r, lo), (r - .012, lo + .012), (r - .012, hi - .012), (r, hi)], 'gloss', smooth=20)
    around([(r, hi), (3.97, hi + .02), (3.99, hi + .07), (4.06, hi + .11), (4.15, hi + .20), (4.17, hi + .27), (4.13, hi + .31)], 'brass', smooth=50); around([(4.13, hi + .31), (4.10, hi + .325), (4.07, hi + .345), (4.02, hi + .35)], 'light', smooth=50, glow='lampA')
    # the ceiling that the wings run under: dark, with two rings of light
    around([(3.48, HIGH), (2.72, HIGH), (2.70, HIGH + .07), (2.46, HIGH + .07), (2.44, HIGH), (.30, HIGH)][::-1], 'night', smooth=20); around([(2.66, HIGH + .050), (2.58, HIGH + .036), (2.50, HIGH + .050)][::-1], 'light', n=72, glow='lampA'); around([(3.40, HIGH - .001), (3.38, HIGH - .014), (3.33, HIGH - .014), (3.31, HIGH - .001)][::-1], 'brass', n=72)
    # steps of a crown, and fins that run up over them
    y = hi + .35; around([(4.02, y), (3.60, y + .05), (3.20, y + .09), (3.18, y + .12)], 'night', smooth=30)
    for r0, r1, y0, y1 in ((3.18, 2.30, y + .12, y + .42), (2.28, 1.42, y + .50, y + .76)):
        around([(r0, y0), (r0 + .03, y0 + .03), (r0 + .03, y1 - .08), (r0 + .06, y1 - .05), (r0 + .06, y1), (r0, y1 + .025)], 'bronze', n=72, smooth=35); around([(r0, y1 + .025), (r0 - .04, y1 + .030), (r0 - .08, y1 + .020)], 'light', n=72, glow='lampB'); around([(r0 - .08, y1 + .020), (r1, y1 + .08)], 'night', n=72)
    for i in range(24):
        a = TAU * i / 24; d = (math.cos(a), 0, -math.sin(a)); way = [(3.98, y + .01), (3.30, y + .22), (3.25, y + .54), (2.42, y + .64), (2.36, y + .88), (1.40, y + .93)]
        for (ra, ya), (rb, yb) in zip(way, way[1:]): p, q = Vector(at(a, ra, ya)), Vector(at(a, rb, yb)); u = (q - p).normalized(); box(tuple((p + q) / 2), (.030, (q - p).length + .04, .11), 'brass' if i % 3 == 0 else 'bronze', 'body', by_=.006, axis=tuple(u.cross(Vector(d))), up=tuple(u))
    # a lantern, and the pin that the sign turns on
    y += .83; spin([(1.44, 0), (1.44, .07), (1.38, .10), (1.10, .12), (1.04, .16)], 'brass', (0, y, 0), 'body', n=48, smooth=40); spin([(.86, .15), (.82, .25), (.64, .34), (.38, .39), (.16, .40)], 'light', (0, y, 0), 'body', n=40, smooth=70, glow='lampA')
    for i in range(12): a = TAU * i / 12; tube([at(a, r_, y + h) for r_, h in ((.90, .13), (.865, .26), (.68, .365), (.40, .425), (.15, .445))], .020, 'bronze', 'body', n=8, each=3)
    spin([(.20, .39), (.21, .45), (.13, .50), (.075, .56), (.06, .64), (.055, 1.06)], 'brass', (0, y, 0), 'body', n=24, smooth=50)


def mark():
    """Two arrows that run after each other: whoever goes out on one side comes in on the other."""
    y, r = MARK; b = 'mark'; on = lambda a, q=r, z=0.0: (q * math.cos(a), y + q * math.sin(a), z); spin([(.07, -r - .10), (.085, -r - .06), (.07, -r + .0), (.03, -r + .03)], 'brass', (0, y, 0), b, n=20, smooth=50)
    for s in (0, math.pi):
        a0, a1 = s + .32, s + math.pi - .52; n = 22; m = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
        ring = [(-.115, -.050), (-.115, .050), (-.085, .070), (.085, .070), (.115, .050), (.115, -.050), (.085, -.070), (-.085, -.070)]
        sheet(lambda u, v, m=m: on(m[round(u * n)], r + ring[round(v * 8) % 8][0], ring[round(v * 8) % 8][1]), 'brass', b, n=(n, 8), size=(1.5, .5), smooth=40)
        for z in (.072, -.072): sheet(lambda u, v, m=m, z=z: on(m[1] + (m[-1] - m[1]) * u, r - .052 + .104 * v, z), 'light', b, n=(n, 1), glow='lampB')
        # its head
        tip, c = Vector(on(a1 + .40)), Vector(on(a1 - .02)); t = (tip - c).normalized(); o = Vector((-t.y, t.x, 0)); w = .290
        for z, mat, k, g in ((.0, 'brass', 1.0, {}), ):
            bm = bmesh.new(); pts = [c + o * w, c - o * w, tip]; f = [bm.verts.new(V(tuple(p + Vector((0, 0, .068))))) for p in pts]; h = [bm.verts.new(V(tuple(p - Vector((0, 0, .068))))) for p in pts]
            bm.faces.new(f); bm.faces.new(h[::-1])
            for i in range(3): bm.faces.new((f[i], h[i], h[(i + 1) % 3], f[(i + 1) % 3]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bevel(bm, bm.edges, .012, 2); part(bm, 'brass', b)
        mid = (c * 2 + tip) / 3
        for z in (.070, -.070): q = [mid + (p - mid) * .66 + Vector((0, 0, z)) for p in (c + o * w, c - o * w, tip)]; sheet(lambda u, v, q=q: tuple((q[0] * (1 - u) + q[1] * u) * (1 - v) + q[2] * (v * .999)), 'light', b, n=(1, 3), glow='lampB')


def wing(a, **k):
    b = 'wheel'; d, n = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a))); q = lambda r, y, s=0.0: tuple(d * r + n * s + Vector((0, y, 0))); low, high = .075, HIGH - .045
    it = lambda r, y, w, h, t, mat='bronze', by=.008, s=0.0, **o: box(q(r, y, s), (w, h, t), mat, b, by_=by, axis=tuple(n), **k, **o)
    it(3.335, (low + high) / 2, .115, high - low, .075, by=.014, seg=2); it(.235, (low + high) / 2, .10, high - low, .070); it(1.785, .255, 3.0, .36, .066); it(1.785, high - .11, 3.0, .22, .066); it(1.785, 2.60, 3.0, .085, .060); it(1.785, 3.85, .050, 2.42, .050)
    # brushes, so that nothing gets from one side to the other but whoever walks
    it(3.428, (low + high) / 2, .075, high - low, .016, 'bristle', by=0); it(1.80, .052, 3.24, .045, .016, 'bristle', by=0)
    for lo, hi, r0, r1 in ((.435, 2.56, .285, 3.28), (2.64, high - .22, .285, 1.76), (2.64, high - .22, 1.81, 3.28)): sheet(lambda u, v, lo=lo, hi=hi, r0=r0, r1=r1: q(r0 + (r1 - r0) * u, lo + (hi - lo) * v), 'pane', b, n=(1, 1), glow='pane', **k)
    for s in (1, -1):
        it(1.785, .255, 2.80, .27, .008, 'brass', by=.003, s=s * .037); studs([q(r, y, s * .041) for r in (.46, 1.34, 2.23, 3.11) for y in (.150, .360)], .012, 'brass', b, axis=tuple(n * s), n=8, **k)
        # the bar that one leans on, though it turns by itself
        tube([q(.50, 1.06, s * .125), q(3.08, 1.06, s * .125)], .027, 'brass', b, n=14, each=1, **k)
        for r in (.62, 1.79, 2.96): tube([q(r, 1.06, s * .0), q(r, 1.06, s * .125)], .014, 'brass', b, n=8, each=1, **k)
        for r in (.50, 3.08): spin([(.027, -.03), (.036, -.026), (.036, .004), (.024, .016), (0, .020)], 'brass', q(r, 1.06, s * .125), b, axis=tuple(d * (1 if r > 1 else -1)), n=14, **k)
        it(1.79, 1.06, .07, .16, .05, by=.006); it(3.335, (low + high) / 2 + .1, .026, high - low - .9, .012, 'light', by=.003, s=s * .040, glow='lampB')


def wheel():
    b = 'wheel'; spin([(.150, .045), (.150, HIGH - .03)], 'bronze', (0, 0, 0), b, n=28)
    for y in (.08, 1.06, 2.60, HIGH - .16): spin([(.150, -.07), (.178, -.060), (.186, -.03), (.186, .03), (.178, .060), (.150, .07)], 'brass', (0, y, 0), b, n=28, smooth=40)
    for i in range(4): a = TAU * (i + .5) / 4; box((.150 * math.sin(a), 3.84, .150 * math.cos(a)), (.040, 2.2, .020), 'light', b, by_=.004, axis=(math.sin(a), 0, math.cos(a)), glow='lampA')
    wing(math.pi / 2, twin=True); wing(0); wing(math.pi)


def make():
    for k, f in OWN.items(): stuff(k, f, prints='')
    joints(); floor()
    for a in (HALF, math.pi - HALF): post(a, twin=True)
    walls(); roof(); mark(); wheel()
VIEWS = (('vorn', (3.2, 2.4, 15.0), (0, 4.4, 0), 36), ('seite', (13.5, 1.7, 6.0), (0, 4.2, 0), 40), ('nah', (1.6, 1.7, 6.6), (-.6, 2.0, 0), 48), ('oben', (4.5, 10.5, 9.0), (0, 7.0, 0), 40))
BURNS = tuple((at(TAU * i / 12, 2.58, HIGH + .01), .11, .05, 12) for i in range(12)) + tuple((at(TAU * (i + .5) / 11, 3.925, HIGH - .09), .05, .05, 9) for i in range(11))
SHARE = dict(terrazzo=.5, stone=.6, night=.25, gloss=.05, pane=.04, light=.12, steel=.5, bristle=.15, bronze=.8)
FAR = 14000
def CLOSE(p): return 1.0 if p[1] < 2.7 else .7 if p[1] < 6.9 else .5
