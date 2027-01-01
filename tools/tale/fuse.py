"""The main fuse of Berlin: a screw cap of old porcelain with a glowing coil below it, on two springs, dressed for the seaside."""
from craft import *
from lantern import shoe

EYE = (.112, .950, .300)    # the middle of her left eye, around which the lids turn
R, HIP, FOOT = .335, (.112, .425, 0), (.150, .135, -.032)


def joints():
    left = dict(arm=(.338, .820, .020), fore=(.418, .690, .030), hand=(.458, .545, .075), fing=(.462, .462, .088), tip=(.460, .424, .096), thumb=(.436, .508, .116))
    side = lambda s: {k + ('L' if s > 0 else 'R'): (s * p[0], *p[1:]) for k, p in left.items()}; on = dict(arm='body', fore='arm', hand='fore', fing='hand', tip='fing', thumb='hand')
    bones(body=((0, .425, 0), None), hat=((0, 1.105, 0), 'body'), lipU=((0, .832, .336), 'body'), lipL=((0, .818, .336), 'body'), mouL=((.066, .826, .330), 'body'), mouR=((-.066, .826, .330), 'body'),
          browL=((.112, 1.062, .325), 'body'), browR=((-.112, 1.062, .325), 'body'), upL=(EYE, 'body'), upR=((-EYE[0], *EYE[1:]), 'body'), lowL=(EYE, 'body'), lowR=((-EYE[0], *EYE[1:]), 'body'))
    for s, q in ((1, 'L'), (-1, 'R')): bones(**{k: (p, on[k[:-1]] + ('' if on[k[:-1]] == 'body' else q)) for k, p in side(s).items()})
    # her feet do not hang on her: she stands on springs
    bones(case=((-.470, .418, .092), 'handR'), footL=(FOOT, None), footR=((-FOOT[0], *FOOT[1:]), None))


def round_(a, r, y): return (r * math.sin(a), y, r * math.cos(a))


def base():
    """The brass thread with which she sat in her socket, and what burns above it."""
    spin([(0, .388), (.050, .388), (.060, .394), (.062, .404), (.085, .410)], 'copper', (0, 0, 0), 'body', n=28); spin([(.080, .404), (.150, .412), (.172, .424), (.176, .436)], 'black', (0, 0, 0), 'body', n=40)
    pitch = .034; n = 40
    def thread(u, v): y = .432 + .158 * v; ends = min(1, v * 9, (1 - v) * 9); w = math.sin(TAU * (y / pitch - u)); return round_(TAU * u, .186 + .0105 * ends * math.copysign(abs(w) ** .75, w), y)
    sheet(thread, 'brass', 'body', n=(n, 34), closed=True, size=(TAU * .19, .20), smooth=60)
    spin([(.180, .588), (.215, .590), (.262, .594), (.272, .600), (.274, .612), (.266, .620), (.255, .622)], 'iron', (0, 0, 0), 'body', n=64)
    for i in range(12): a = TAU * (i + .5) / 12; rivet(round_(a, .262, .6215), .0085, 'brass', 'body', axis=(0, 1, 0), hexa=i % 3 == 0)
    # ---------- the ring of glass: a coil around a core of clay, held by posts of copper ----------
    spin([(.262, .616), (.272, .640), (.276, .690), (.272, .740), (.262, .764)], 'pane', (0, 0, 0), 'body', n=48, glow='pane'); spin([(0, .612), (.150, .612), (.152, .618), (.152, .768)], 'raw', (0, 0, 0), 'body', n=36, shape=lambda a, y: 1 + .035 * abs(math.cos(6 * a)) if .615 < y else 1)
    spin([(.150, .6170), (.262, .6170), (.262, .6202), (.150, .6202)], 'dark', (0, 0, 0), 'body', n=36)
    turns = 6; tube([(round_(TAU * k / 12, .186 + .003 * math.sin(k * 1.9), .640 + .100 * k / (12 * turns))) for k in range(12 * turns + 1)], .0062, 'light', 'body', n=6, each=1, glow='wire', smooth=180)
    for i in range(6):
        a = TAU * (i + .5) / 6; p = round_(a, .222, .618); tube([p, round_(a, .222, .768)], .0085, 'copper', 'body', n=10, each=1); spin([(.014, 0), (.014, .010), (.010, .014)], 'china', p, 'body', n=12); spin([(.014, .136), (.010, .132), (.014, .150)], 'china', p, 'body', n=12)
        for y in (.655, .690, .725): spin([(.0125, -.004), (.0125, .004)], 'brass', round_(a, .222, y), 'body', n=10); tube([round_(a, .214, y), round_(a, .192, y)], .0032, 'copper', 'body', n=6, each=1)
    # a chip of today measures what she does: cables run from below into her cap
    for a, r, mat in ((2.35, .009, 'cable'), (2.55, .007, 'cord'), (2.72, .009, 'cable'), (3.75, .008, 'lacquer')): tube([round_(a, .240, .600), round_(a, .292, .615), round_(a, .306, .690), round_(a + .03, .306, .760), round_(a + .05, .322, .800)], r, mat, 'body', n=8)


def cap():
    # grips for the hand of a fitter all around, but not where her face is
    def grips(a, y): b = min(a, TAU - a); k = min(1, max(0, (b - 1.25) / .12)) * min(1, max(0, (y - .80) / .02)) * min(1, max(0, (1.055 - y) / .02)) * (0 if .895 < y < .975 else 1); return 1 - .034 * k * abs(math.cos(13 * a)) ** .5
    rows = [(.150, .768), (.255, .764), (.300, .768), (.322, .776), (.333, .790), (R, .806), (R, .850), (R, .888), (R, .897), (R, .973), (R, .982), (R, 1.015), (.334, 1.040), (.328, 1.060), (.314, 1.080), (.290, 1.096), (.245, 1.107), (.120, 1.112), (0, 1.113)]
    # her marks are burnt into the glaze: how much she bears on her right cheek, a warning on her left, who made her on the back
    n = 104; far = [0]; marks = [(name, a, y, w, w * (ART[name][3] - ART[name][1]) / (ART[name][2] - ART[name][0])) for name, a, y, w in (('rating', -1.02, .885, .165), ('bolt', 1.00, .875, .060), ('made', math.pi - .28, .935, .400))]
    for (r0, y0), (r1, y1) in zip(rows, rows[1:]): far.append(far[-1] + math.hypot(r1 - r0, y1 - y0))
    bm = grid([[round_(TAU * i / n, r * grips(TAU * i / n, y), y) for i in range(n)] for r, y in rows], True, st=lambda i, j: (TAU * R * j / n, far[i]))
    def cut(at, across, near):
        f = [f for f in bm.faces if near(*[(math.atan2(c[0], c[2]), c[1]) for c in [G(f.calc_center_median())]][0])]; bmesh.ops.bisect_plane(bm, geom=f + list({e for q in f for e in q.edges}) + list({v for q in f for v in q.verts}), plane_co=V(at), plane_no=V(across), dist=1e-6)
    turn = lambda a, b: math.atan2(math.sin(a - b), math.cos(a - b))
    for _, a, y, w, h in marks:
        near = lambda b, q, a=a, y=y, w=w, h=h: abs(turn(b, a)) < w / R / 2 + .08 and abs(q - y) < h / 2 + .05
        for s in (-1, 1): e = a + s * w / R / 2; cut((0, 0, 0), (math.cos(e), 0, -math.sin(e)), near); cut((0, y + s * h / 2, 0), (0, 1, 0), near)
    def art(p, _):
        for name, a, y, w, h in marks:
            u, v = turn(math.atan2(p[0], p[2]), a) * R / w + .5, (p[1] - y) / h + .5
            if 0 < u < 1 and 0 < v < 1 and math.hypot(p[0], p[2]) > .3: x0, y0, x1, y1 = ART[name]; return x0 + (x1 - x0) * u, y0 + (y1 - y0) * v
        return .0005, .0005
    part(bm, 'china', 'body', smooth=50, art=art, keep=True)
    spin([(.250, .757), (.292, .758), (.300, .764), (.296, .770)], 'brass', (0, 0, 0), 'body', n=56)
    # a box of today is screwed to her back, with an ear for the net
    c = round_(math.pi + .80, .345, .955); ax = round_(math.pi + .80, 1, 0); box(c, (.110, .075, .036), 'black', 'body', axis=ax, by_=.006); _, r_, u_ = frame(ax); c = Vector(c); o = Vector(ax)
    for i, g in enumerate(('cyan', 'cyan', 'warm')): spin([(.0045, 0), (.0045, .003), (0, .004)], 'light', c + r_ * (-.034 + i * .015) + u_ * .018 + o * .018, 'body', axis=ax, n=8, glow=g)
    for i in range(5): box(c + r_ * (.012 + i * .008) + o * .018 - u_ * .004, (.004, .040, .003), 'steel', 'body', axis=ax, by_=0)
    tube([c + u_ * .03 + r_ * .04, c + u_ * .075 + r_ * .042 + o * .01, c + u_ * .15 + r_ * .044 + o * .012], lambda k: .0042 - .0016 * k, 'steel', 'body', n=6); spin([(0, -.006), (.006, 0), (0, .006)], 'light', c + u_ * .154 + r_ * .044 + o * .012, 'body', n=8, glow='red')
    for x in (-.03, -.012): tube([c - u_ * .034 + r_ * x, c - u_ * .07 + r_ * x + o * .006, c - u_ * .15 + r_ * (x + .01) - o * .004, c - u_ * .20 + r_ * (x + .01) - o * .03], .0055, 'cable', 'body', n=7)


def face():
    x, y, z = EYE; E = (x, y, z); t = dict(twin=True); f = .064
    spin([(.092, -.060), (.101, -.050), (.1015, .006), (.0985, .011), (.0950, .010), (.0940, -.004)], 'dark', E, 'body', axis=(0, 0, 1), n=52, **t)
    spin([(0, -.030), (.050, -.030), (.064, -.020), (.070, .004), (.070, .018)], 'dark', E, 'body', axis=(0, 0, 1), n=44, **t); spin([(.066, .010), (.0725, .012), (.0725, .024), (.066, .026)], 'brass', E, 'body', axis=(0, 0, 1), n=72, shape=lambda a, q: 1 + (.010 * math.copysign(1, math.sin(36 * a)) if .011 < q < .025 else 0), smooth=20, **t)
    spin([(.064, .022), (.0700, .027), (.0706, .037), (.0690, .043), (.0655, .0435), (.0640, .038)], 'dark', E, 'body', axis=(0, 0, 1), n=48, **t); spin([(.0641, .0425), (.0685, .0450), (.0702, .0415), (.0702, .0360)], 'copper', E, 'body', axis=(0, 0, 1), n=48, **t)
    spin([(f, .038), (.054, .0500), (.038, .0600), (.020, .0665), (0, .0685)], 'lens', E, 'body', axis=(0, 0, 1), n=40, glow='eyeL', ab=lambda p: ((p[0] - x) / f, (p[1] - y) / f), smooth=180, **t)
    def lid(a0, a1, r=.0900):
        def g(u, v): a, e = math.radians(-84 + 168 * u), math.radians(a0 + (a1 - a0) * v); return x + r * math.sin(a), y + r * math.cos(a) * math.sin(e), z + r * math.cos(a) * math.cos(e)
        return g
    sheet(lid(24, 108), 'copper', 'upL', n=(24, 12), t=.0036, smooth=60, **t); sheet(lid(20.5, 26, .0915), 'dark', 'upL', n=(24, 2), t=.0060, smooth=60, **t); sheet(lid(-98, -36), 'copper', 'lowL', n=(24, 9), t=.0036, smooth=60, **t); sheet(lid(-38, -33, .0910), 'dark', 'lowL', n=(24, 2), t=.0052, smooth=60, **t)
    # three lashes of wire at the outer corner
    for a, long_ in ((34, .030), (48, .034), (61, .032)): p = Vector(lid(22, 22, .0925)((a + 84) / 168, 0)); o = (p - Vector(EYE)).normalized(); tube([p - o * .004, p + o * long_ * .5 + Vector((0, .004, 0)), p + o * long_ + Vector((.002, .015, 0))], lambda k: .0030 - .0021 * k, 'dark', 'upL', n=6, each=3, **t)
    bx, by, bz = BONES['browL'][0]
    def brow(u, v): q = (u - .5) * 2; w = .0125 * (1 - abs(q) ** 2.4) ** .6 * (1 - .30 * q) + .0012; X = bx + q * .066; return X, by + .012 - .017 * q * q + .004 * q + (v - .5) * 2 * w, math.sqrt(max(0, (R + .014) ** 2 - X * X)) + .004 * math.cos((v - .5) * math.pi)
    sheet(brow, 'dark', 'browL', n=(18, 5), t=.0070, edge=.0012, smooth=50, **t)
    # ---------- the mouth: a grille to speak through, and two lips of copper tube over it ----------
    on = lambda X, out: math.sqrt(R * R - X * X) + out
    def plate(u, v): q = (u - .5) * 2; X = q * .080; w = .027 * (1 - abs(q) ** 3) ** .5; return X, .825 + (v - .5) * 2 * w, on(X, .0022)
    sheet(plate, 'black', 'body', n=(20, 4), smooth=180); sheet(lambda u, v: ((u - .5) * .120, .825 + (v - .5) * .038 * (1 - abs(2 * u - 1) ** 3) ** .5, on((u - .5) * .120, .0036)), 'light', 'body', n=(16, 2), glow='voice', smooth=180)
    for i in range(13): X = -.054 + i * .009; h = .042 * (1 - abs(X / .064) ** 3) ** .5; tube([(X, .825 - h / 2, on(X, .0052)), (X, .825 + h / 2, on(X, .0052))], .0016, 'steel', 'body', n=4, each=1)
    corner = lambda p: ('mouL' if p[0] > 0 else 'mouR', max(0, (abs(p[0]) - .030) / .040))
    for b, s in (('lipU', 1), ('lipL', -1)):
        way = [(q * .070, .825 + s * (.0080 - .0045 * abs(q) ** 2) + (.0030 * (1 - math.cos(q * 5)) * .5 if s > 0 else 0), on(q * .070, .010)) for q in [i / 6 - 1 for i in range(13)]]
        tube(way, lambda k, s=s: .0046 + (.0036 if s > 0 else .0050) * math.sin(math.pi * k) ** .7, 'copper', b, n=10, each=2, by=corner, smooth=180)
    for s in (1, -1): spin([(0, -.006), (.0075, -.002), (.0085, .003), (0, .008)], 'brass', (s * .072, .8265, on(.072, .009)), 'mouL' if s > 0 else 'mouR', axis=(s * .22, 0, 1), n=12)


def hat():
    """A boater, bought in 1885 and never worn."""
    y = 1.118; rim, crown = .425, .222
    def brim(u, v): a = TAU * u; r = crown - .010 + (rim - crown + .010) * v; return r * math.sin(a), y + .006 * v * math.sin(2 * a + .6) - .010 * v * v + .003 * v * math.sin(5 * a), r * math.cos(a) * 1.02
    sheet(brim, 'straw', 'hat', n=(64, 5), closed=True, t=.0085, edge=.002, size=(TAU * .33, .21), smooth=50, keep=True)
    spin([(crown + .004, y - .003), (crown, y + .010), (crown - .002, y + .092), (crown - .008, y + .102), (crown - .022, y + .106)], 'straw', (0, 0, 0), 'hat', n=56)
    def top(u, v): a, r = TAU * u, (crown - .021) * (1 - v); return r * math.sin(a), y + .106 - .006 * math.sin(math.pi * v) - .003 * v, r * math.cos(a)
    sheet(top, 'straw', 'hat', n=(48, 4), closed=True, size=(TAU * .14, .20), keep=True)
    spin([(crown + .0040, y + .010), (crown + .0055, y + .014), (crown + .0045, y + .052), (crown + .0030, y + .056)], 'ribbon', (0, 0, 0), 'hat', n=56)
    # a bow at the side, and its two ends
    c = Vector(round_(1.15, crown + .010, y + .034)); o = Vector(round_(1.15, 1, 0)); r_ = Vector((o.z, 0, -o.x)); up = Vector((0, 1, 0))
    for s in (1, -1):
        def loop(u, v, s=s): a = math.pi * u; w = .030 * (.35 + .65 * math.sin(math.pi * min(1, .15 + u * .7))); return tuple(c + r_ * s * (.052 * math.sin(a) ** .8 + .002) + o * (.004 + .020 * math.sin(a) * math.cos(a * .9 - .2)) + up * ((v - .5) * w * (1 + .3 * math.sin(a))))
        sheet(loop, 'ribbon', 'hat', n=(12, 4), t=.0022, smooth=120)
        def tail(u, v, s=s): return tuple(c + r_ * s * (.006 + .034 * v + .004 * math.sin(v * 7)) + o * (.008 + .016 * v + .006 * math.sin(v * 5 + s)) - up * (.052 * v) + (r_ * .8 + up * .45 * s).normalized() * (u - .5) * .026)
        sheet(tail, 'ribbon', 'hat', n=(4, 8), t=.0018, smooth=120)
    box(c + o * .010, (.016, .024, .012), 'ribbon', 'hat', axis=tuple(o), by_=.004)
    # a ticket for the train to the sea
    p = Vector(round_(-.85, crown + .0085, y + .062)); o = Vector(round_(-.85, 1, .12)).normalized(); box(p, (.052, .062, .0016), 'enamel', 'hat', axis=tuple(o), up=(.18, 1, .05), by_=0, art=print_on('sea', p + o * .0008, (.052, .062), tuple(o), (.18, 1, .05)))


def fingers(W, a, bone, t, mat='copper'):
    """A palm of rubber and four fingers of copper. `a`: where the hand points to."""
    fro = Vector((0, 0, 1)); fro = (fro - a * a.z).normalized(); F, T, D = [Vector(BONES[k + bone][0]) for k in ('fing', 'tip', 'thumb')]; P = lambda along, x=0.0, z=0.0: W + a * along + fro * z + Vector((1, 0, 0)) * x
    spin([(.022, -.050), (.036, -.046), (.040, -.034), (.036, -.018), (.033, -.010), (.036, .002), (.030, .012)], 'rubber', W, 'hand' + bone, axis=tuple(a), n=26, shape=lambda w, q: 1 + (.03 * math.cos(9 * w) if q < -.02 else 0), smooth=70, **t); spin([(.0375, -.030), (.0415, -.028), (.0415, -.021), (.0370, -.019)], 'brass', W, 'hand' + bone, axis=tuple(a), n=26, **t)
    def palm(u, v): w = TAU * u; k = math.sin(math.pi * min(1, .15 + .80 * v)) ** .4; return tuple(P(.004 + .086 * v, .022 * k * math.copysign(abs(math.sin(w)) ** .8, math.sin(w)), (.030 + .014 * v) * k * math.copysign(abs(math.cos(w)) ** .7, math.cos(w))))
    sheet(palm, 'rubber', 'hand' + bone, n=(26, 10), closed=True, smooth=180, **t)
    for z, k in ((.036, .92), (.012, 1.0), (-.012, .96), (-.035, .80)):
        A = P(.078, 0, z); B = A + a * .040 * k + Vector((-.002, 0, 0)); C = B + a * .046 * k + Vector((-.008, 0, 0)); spin([(.0125, -.008), (.0130, .004), (.0110, .012)], 'rubber', A, 'fing' + bone, axis=tuple(B - A), n=14, smooth=180, **t); spin([(.0088, .008), (.0085, (B - A).length - .002)], mat, A, 'fing' + bone, axis=tuple(B - A), n=12, **t)
        spin([(0, -.0105), (.0080, -.009), (.0098, -.005), (.0098, .005), (.0080, .009), (0, .0105)], 'dark', B, 'fing' + bone, axis=tuple(fro), n=14, **t); spin([(.0070, .004), (.0084, .010), (.0080, (C - B).length * .65), (.0055, (C - B).length * .93), (0, (C - B).length)], mat, B, 'tip' + bone, axis=tuple(C - B), n=12, **t)
    B = D + (a * .7 + fro * .7).normalized() * .034; C = B + (a * .9 + fro * .25).normalized() * .034; A = D - (a * .5 + fro * .8).normalized() * .012; spin([(.0145, -.010), (.0140, .006), (.0115, .014)], 'rubber', A, 'thumb' + bone, axis=tuple(B - A), n=14, smooth=180, **t); spin([(.0095, .008), (.0088, (B - A).length)], mat, A, 'thumb' + bone, axis=tuple(B - A), n=12, **t); spin([(0, -.011), (.0100, -.006), (.0100, .006), (0, .011)], 'dark', B, 'thumb' + bone, axis=(1, 0, 0), n=14, **t); spin([(.0078, .004), (.0088, .011), (.0080, .024), (0, (C - B).length)], mat, B, 'thumb' + bone, axis=tuple(C - B), n=12, **t)


def arm():
    t = dict(twin=True); S, E, W = [Vector(BONES[k][0]) for k in ('armL', 'foreL', 'handL')]; o = Vector((1, 0, .06)).normalized()
    spin([(.050, -.022), (.052, -.006), (.046, .002), (.040, .006), (.040, .016), (.034, .020)], 'brass', S - o * .008, 'body', axis=tuple(o), n=32, **t)
    for i in range(6): a = TAU * i / 6; _, r_, u_ = frame(tuple(o)); rivet(S - o * .006 + r_ * math.sin(a) * .046 + u_ * math.cos(a) * .046, .0050, 'steel', 'body', axis=tuple(o), hexa=True, **t)
    spin([(0, -.030), (.022, -.024), (.031, -.008), (.031, .008), (.022, .024), (0, .030)], 'dark', S + o * .012, 'armL', n=24, **t)
    # a cable as thick as a thumb: it bends all along
    smooth = lambda k: k * k * (3 - 2 * k)
    def soft_(p):
        if p[1] > E.y: return 'armL', smooth(min(1, max(0, .5 + (p[1] - E.y) / .13)))
        return ('armL', smooth(max(0, .5 + (p[1] - E.y) / .13))) if p[1] > E.y - .06 else ('handL', smooth(min(1, max(0, (E.y - .075 - p[1]) / .075))))
    tube([S + o * .010, S + Vector((.036, -.028, .001)), S.lerp(E, .55) + Vector((.012, .006, 0)), E, E.lerp(W, .5) + Vector((.006, 0, -.004)), W + (E - W).normalized() * .030], .0215, 'cable', 'foreL', n=14, each=6, by=soft_, smooth=180, **t)
    for k, b in ((.42, 'armL'), (.55, 'foreL')): A, B = (S, E) if b == 'armL' else (E, W); p = A.lerp(B, k) + Vector((.012 if b == 'armL' else .006, .004, 0)); spin([(.0220, -.008), (.0245, -.006), (.0245, .006), (.0220, .008)], 'copper', p, b, axis=tuple(B - A), n=18, **t)
    fingers(W, (Vector(BONES['fingL'][0]) - W).normalized(), 'L', t)


def leg():
    t = dict(twin=True); H, F = Vector(HIP), Vector(FOOT); L = (H - F).length; d = (F - H).normalized(); part_of = lambda p: ('footL', min(1, max(0, (H.y - p[1]) / (H.y - F.y))))
    spin([(.020, -.012), (.050, -.008), (.054, .002), (.054, .012), (.046, .018), (.030, .020)], 'iron', H, 'body', axis=tuple(d), n=28, **t)
    _, r_, u_ = frame(tuple(d), (0, 0, 1)); turns = 6.5; n = int(turns * 14); way = []
    for i in range(n + 1): k = i / n; a = TAU * turns * k; r = .040 * (1 + .10 * math.sin(math.pi * k)); way.append(H + d * (.014 + (L - .030) * k) + (r_ * math.sin(a) + u_ * math.cos(a)) * r)
    tube(way, .0078, 'copper', 'body', n=7, each=1, by=part_of, smooth=180, **t)
    # a damper in the middle: the rod slides in its sleeve
    spin([(.0105, .010), (.0105, L * .62)], 'steel', H, 'body', axis=tuple(d), n=14, **t); spin([(.0110, L * .44), (.0165, L * .45), (.0175, L * .48), (.0175, L * .52), (.0160, L * .54), (.0160, L + .02)], 'dark', H, 'footL', axis=tuple(d), n=18, **t)
    spin([(.026, -.030), (.036, -.026), (.040, -.014), (.040, -.004), (.034, .004), (.022, .006)], 'iron', F, 'footL', axis=tuple(-d), n=28, **t)
    shoe(F.x, 'footL', .086, .176, .062, .152, mat='lacquer', sole='raw', laces=3, glow='cyan')


def case():
    """Packed in 1885."""
    c = Vector(BONES['case'][0]); m = c + Vector((-.004, -.158, 0)); long_, high, wide = .340, .225, .120; A = (-1, 0, 0)
    box(m, (long_, high, wide), 'hide', 'case', by_=.014, seg=2, axis=A); box(m + Vector((0, .028, 0)), (long_ + .003, .010, wide + .003), 'dark', 'case', by_=.002, axis=A)
    for z in (-.095, .095):
        box(m + Vector((0, 0, z)), (.026, high + .006, wide + .006), 'boot', 'case', by_=.010, axis=A); box(m + Vector((-wide / 2 - .005, .052, z)), (.036, .030, .004), 'brass', 'case', by_=.001, axis=A); box(m + Vector((-wide / 2 - .0072, .052, z)), (.024, .018, .004), 'boot', 'case', by_=0, axis=A); box(m + Vector((-wide / 2 - .0085, .052, z)), (.004, .026, .003), 'brass', 'case', by_=0, axis=A)
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1): p = m + Vector((x * wide / 2, y * high / 2, z * long_ / 2)); q = Vector((x, y, z)); box(p - q * .0145, (.036, .036, .036), 'brass', 'case', by_=.011, seg=2, axis=A)
    for z in (-.045, .045): box(c + Vector((-.004, -.040, z)), (.020, .010, .024), 'brass', 'case', by_=.002, axis=A)
    tube([c + Vector((-.004, -.040, -.046)), c + Vector((-.004, -.012, -.047)), c + Vector((-.002, .004, -.030)), c + Vector((0, .006, 0)), c + Vector((-.002, .004, .030)), c + Vector((-.004, -.012, .047)), c + Vector((-.004, -.040, .046))], .0082, 'boot', 'case', n=10, each=4, flat=.8)
    f = m + Vector((-wide / 2 - .0008, 0, 0))
    for name, z, y, w, lean in (('sea', -.142, -.030, .056, .10), ('frail', -.002, -.066, .104, -.05), ('spa', .010, .004, .070, .14), ('spa', .146, -.040, .040, -.2)):
        x0, y0, x1, y1 = ART[name]; h = w * (y1 - y0) / (x1 - x0); p = f + Vector((0, y, z)); up = (0, math.cos(lean), math.sin(lean)); _, r_, u_ = frame(A, up)
        if name == 'spa': spin([(w / 2, 0), (w / 2, .0010), (0, .0011)], 'enamel', p, 'case', axis=A, up=up, n=28, art=print_on(name, p, (w, h), A, up))
        else: box(p, (w, h, .0020), 'enamel', 'case', axis=A, up=up, by_=0, art=print_on(name, p, (w, h), A, up))


def make(): joints(); base(); cap(); face(); hat(); arm(); leg(); case()
VIEWS = (('vorn', (.9, 1.25, 2.9), (0, .68, 0), 50), ('gesicht', (.45, 1.06, 1.35), (0, .93, .1), 50), ('hinten', (-1.5, 1.4, -2.3), (0, .68, 0), 50), ('hut', (-.75, 1.3, .75), (-.1, 1.12, .05), 50), ('koffer', (-1.6, .75, 1.0), (-.35, .45, .05), 55), ('bauch', (.45, .66, 1.05), (0, .60, .05), 50), ('bein', (.75, .40, 1.2), (.08, .22, 0), 50))
BURNS = tuple((round_(TAU * i / 6, .186, .690), .012, .052, 26) for i in range(6))
SHARE = dict(china=1.0, copper=1.0, brass=.95, dark=1.0, iron=.9, straw=.72, ribbon=.8, hide=1.0, boot=.8, lacquer=.95, enamel=1.6, raw=.55, rubber=.8, cable=.9, cord=.8, steel=.7, black=.6, pane=.5)
FAR = 6000
def CLOSE(p): return 1.35 if p[2] > .27 and .78 < p[1] < 1.08 and abs(p[0]) < .25 else 1.0
