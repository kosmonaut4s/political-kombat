"""The last gas lantern of Berlin: an old gentleman of cast iron, brass and copper, with a flame for a heart and cameras for eyes."""
from craft import *

EYE = (.056, 1.362, .196)   # the middle of its left eye, around which the lids turn
LO, HI, Y0, Y1 = .148, .228, 1.186, 1.498   # the glass house: how wide it is at the corners below and above


def joints():
    bones(body=((0, .56, 0), None), door=((-.049, .655, .150), 'body'), needle=((.110, .640, .118), 'body'), head=((0, 1.085, 0), 'body'), jaw=((0, 1.262, .158), 'head'), curlL=((.010, 1.293, .186), 'head'), curlR=((-.010, 1.293, .186), 'head'),
          browL=((.056, 1.432, .205), 'head'), browR=((-.056, 1.432, .205), 'head'), upL=(EYE, 'head'), upR=((-EYE[0], *EYE[1:]), 'head'), lowL=(EYE, 'head'), lowR=((-EYE[0], *EYE[1:]), 'head'), scarf1=((-.045, 1.000, .098), 'body'), scarf2=((-.050, .905, .115), 'scarf1'), scarf3=((-.052, .815, .125), 'scarf2'),
          armL=((.150, .957, 0), 'body'), foreL=((.196, .785, -.004), 'armL'), handL=((.214, .618, .030), 'foreL'), fingL=((.216, .553, .040), 'handL'), tipL=((.216, .524, .046), 'fingL'), thumbL=((.198, .586, .056), 'handL'), armR=((-.150, .957, 0), 'body'), foreR=((-.196, .785, -.004), 'armR'), handR=((-.214, .618, .030), 'foreR'), fingR=((-.216, .553, .040), 'handR'), tipR=((-.216, .524, .046), 'fingR'), thumbR=((-.198, .586, .056), 'handR'),
          legL=((.080, .535, 0), 'body'), shinL=((.088, .325, .008), 'legL'), footL=((.092, .100, -.004), 'shinL'), legR=((-.080, .535, 0), 'body'), shinR=((-.088, .325, .008), 'legR'), footR=((-.092, .100, -.004), 'shinR'))


def eight(a, _=0): return math.cos(math.pi / 8) / math.cos(((a + math.pi / 8) % (math.pi / 4)) - math.pi / 8)
def six(a, _=0): return math.cos(math.pi / 6) / math.cos(((a + math.pi / 6) % (math.pi / 3)) - math.pi / 6)
def flutes(k, n): return lambda a, t: 1 - k * abs(math.cos(n / 2 * a)) ** .6
def corner(i, r, y): a = TAU * (i + .5) / 6; return (r * math.sin(a), y, r * math.cos(a))


def post():
    # ---------- the coat: a foot with eight sides, as it stood in the pavement ----------
    spin([(0, .498), (.10, .500), (.146, .506), (.150, .512), (.150, .520)], 'dark', (0, 0, 0), 'body', n=48)
    spin([(.150, .508), (.172, .508), (.186, .516), (.188, .528), (.186, .540), (.178, .545), (.176, .552), (.169, .560), (.163, .563)], 'iron', (0, 0, 0), 'body', n=64, shape=eight, smooth=26)
    spin([(.163, .562), (.122, .742)], 'iron', (0, 0, 0), 'body', n=64, shape=eight, smooth=26)
    spin([(.121, .738), (.129, .742), (.134, .750), (.133, .758), (.126, .763), (.124, .768), (.117, .776), (.096, .786), (.070, .792)], 'iron', (0, 0, 0), 'body', n=64, shape=eight, smooth=26)
    spin([(.184, .5415), (.1905, .5425), (.1905, .5475), (.184, .5485)], 'brass', (0, 0, 0), 'body', n=64, shape=eight, smooth=26)
    lean = math.atan2((.163 - .122) * math.cos(math.pi / 8), .18); side = lambda i, y, out=0.0, x=0.0: (lambda a, r: (r * math.sin(a) + x * math.cos(a), y, r * math.cos(a) - x * math.sin(a)))(TAU * i / 8, (.163 - (y - .562) * .2278) * math.cos(math.pi / 8) + out); face = lambda i: (math.sin(TAU * i / 8) * math.cos(lean), math.sin(lean), math.cos(TAU * i / 8) * math.cos(lean))
    for i in range(1, 8):
        # a frame on every side but the front, a rosette in it where there is room
        w0, w1 = .044, .034; tube([side(i, .588, .002, -w0), side(i, .588, .002, w0), side(i, .716, .002, w1), side(i, .716, .002, -w1), side(i, .588, .002, -w0)], .0042, 'iron', 'body', n=6, each=1)
        if i not in (1, 4, 7): spin([(.020, -.002), (.020, .003), (.013, .006), (.009, .004), (.006, .009), (0, .011)], 'iron', side(i, .652, .001), 'body', axis=face(i), n=40, shape=lambda a, t: 1 - .16 * abs(math.sin(4 * a)) if t < .007 else 1)
    for i in range(8): a = TAU * (i + .5) / 8; rivet((.176 * math.sin(a) * .99, .553, .176 * math.cos(a) * .99), .0055, 'brass', 'body', axis=(math.sin(a), .8, math.cos(a)))
    # ---------- the door in front stands open: a tap, a coil and a board of today where a lamplighter had his key ----------
    f = face(0); m = lambda y, out, x=0.0: side(0, y, out, x)
    for x in (-.047, .047): box(m(.655, .008, x), (.009, .140, .020), 'iron', 'body', axis=f, by_=.0015)
    for y in (.588, .722): box(m(y, .008), (.103, .009, .020), 'iron', 'body', axis=f, by_=.0015)
    box(m(.655, .0015), (.090, .130, .004), 'board', 'body', axis=f, by_=0, art=print_on('board', m(.655, .003), (.090, .130), f))
    tube([m(.592, .012, .024), m(.625, .014, .024), m(.662, .014, .023), m(.690, .013, .012), m(.716, .012, .010)], .0052, 'copper', 'body', n=8); spin([(.0085, -.010), (.0085, .010)], 'brass', m(.640, .014, .024), 'body', n=6, smooth=20); spin([(.0040, 0), (.0040, .008), (.0075, .009), (.0075, .013), (0, .013)], 'brass', m(.640, .020, .024), 'body', axis=f, n=12); box(m(.640, .034, .024), (.030, .006, .003), 'brass', 'body', axis=f, by_=.001)
    tube([Vector(m(.668, .013, -.020)) + Vector((math.cos(a) * .010, a * .0011 - .012, math.sin(a) * .009)) for a in [i * TAU / 8 for i in range(49)]], .0019, 'copper', 'body', n=5, each=1)
    for x, y, h in ((-.030, .610, 'cyan'), (-.022, .610, 'cyan'), (-.014, .610, 'warm')): spin([(.0026, 0), (.0026, .004), (.0014, .006), (0, .0065)], 'light', m(y, .003, x), 'body', axis=f, n=8, glow=h)
    for q, mat in enumerate(('lacquer', 'cable', 'black')): tube([m(.600, .008, -.006 + q * .005), m(.622, .015, -.002 + q * .004), m(.644, .010, .004 + q * .002), m(.700, .010, -.004 - q * .008), m(.717, .010, -.012 - q * .006)], .0018, mat, 'body', n=5)
    # the door itself hangs on two hinges and swings when it walks
    H = Vector(BONES['door'][0]); a = math.radians(118); d = Vector((-math.cos(a) * -1, 0, math.sin(a))); d = Vector((math.cos(a), 0, math.sin(a))); n_ = Vector((-d.z, .15, d.x)).normalized(); mid = H + d * .047 + Vector((0, .000, .006))
    box(mid, (.090, .132, .006), 'iron', 'door', axis=n_, by_=.0015); box(mid - n_ * .0035, (.066, .050, .001), 'enamel', 'door', axis=-n_, by_=0, art=print_on('service', mid - n_ * .004, (.066, .050), -n_)); box(mid + n_ * .004, (.060, .100, .004), 'iron', 'door', axis=n_, by_=.0015)
    for y in (-.042, .042): tube([H + Vector((0, y - .010, .004)), H + Vector((0, y + .010, .004))], .0048, 'brass', 'door', n=10, each=1)
    # ---------- number plate on the right, gauge on the left ----------
    p, n_ = side(7, .652, .004), face(7); box(p, (.086, .0484, .003), 'enamel', 'body', axis=n_, by_=.001, art=print_on('plate', p, (.086, .0484), n_))
    p, n_ = Vector(BONES['needle'][0]), Vector(face(1)); base = p - n_ * .012; spin([(0, -.002), (.030, -.002), (.031, .004), (.031, .013), (.0335, .015), (.0335, .019), (.0295, .020), (.0285, .014)], 'brass', base, 'body', axis=n_, n=40); spin([(.0287, .0135), (0, .0136)], 'enamel', base, 'body', axis=n_, n=40, art=print_on('dial', base + n_ * .0136, (.0574, .0574), n_)); spin([(.0287, .0172), (.020, .0190), (.010, .0200), (0, .0203)], 'pane', base, 'body', axis=n_, n=24, glow='pane')
    _, r_, u_ = frame(n_); t_ = (-u_ - r_ * -1.0).normalized(); t_ = (-u_ - r_).normalized(); w_ = n_.cross(t_); q = base + n_ * .0152; part(grid([[tuple(q - t_ * .008 + w_ * .0014), tuple(q - t_ * .008 - w_ * .0014)], [tuple(q + t_ * .021 + w_ * .0003), tuple(q + t_ * .021 - w_ * .0003)]], False), 'lacquer', 'needle', turn=False); spin([(.0032, .0145), (.0028, .0165), (0, .0168)], 'brass', base, 'needle', axis=n_, n=12)
    tube([base - n_ * .004 + Vector((0, -.03, 0)), base + Vector((.010, -.046, .006)), base + Vector((.012, -.062, .004)), base + Vector((-.004, -.072, -.012))], .0045, 'copper', 'body', n=8); spin([(.007, -.006), (.007, .006)], 'brass', base + n_ * .004 + Vector((0, -.034, 0)), 'body', n=6, smooth=20)
    # ---------- leaves, the fluted shaft, the bar for the ladder ----------
    for i in range(8):
        w = TAU * (i + .5) / 8
        def leaf(u, v, w=w):
            q = (u - .5) * 2; wide = .0295 * math.sin(math.pi * min(1, .16 + .80 * v)) ** .6 * (1 + .15 * math.sin(v * 26)) * (1 - .30 * v); r = .076 + .020 * (1 - v) ** 3 + .036 * max(0, v - .55) ** 1.5 * 2.6 - .009 * abs(q) ** 1.6 + .0045 * max(0, 1 - abs(q) * 4) + .002 * math.cos(q * 14); y = .790 + .084 * v - .030 * max(0, v - .72) ** 1.3 * 4
            return r * math.sin(w) + q * wide * math.cos(w), y, r * math.cos(w) - q * wide * math.sin(w)
        sheet(leaf, 'iron', 'body', n=(8, 12), t=.0030)
    spin([(.066, .786), (.0655, .800), (.061, .860), (.057, .915), (.056, .926)], 'iron', (0, 0, 0), 'body', n=96, shape=flutes(.085, 24), smooth=50)
    spin([(.054, .920), (.064, .923), (.067, .929), (.064, .936), (.056, .939)], 'brass', (0, 0, 0), 'body', n=40); spin([(.056, .938), (.058, .944), (.058, .970), (.064, .976), (.067, .984), (.062, .992), (.050, .996), (.030, .998)], 'iron', (0, 0, 0), 'body', n=40)
    tube([(-.136, .957, 0), (.136, .957, 0)], .0125, 'iron', 'body', n=14, each=1)
    for s in (1, -1):
        tube([(s * .054, .868, 0), (s * .078, .866, 0), (s * .098, .884, 0), (s * .104, .908, 0), (s * .092, .926, 0), (s * .078, .918, 0), (s * .080, .904, 0), (s * .090, .905, 0)], lambda k: .0058 - .0022 * k, 'iron', 'body', n=8, flat=1.3); tube([(s * .100, .896, 0), (s * .118, .916, 0), (s * .126, .946, 0)], .0045, 'iron', 'body', n=8, flat=1.3)
        spin([(.0165, -.006), (.018, 0), (.0165, .006)], 'brass', (s * .092, .957, 0), 'body', axis=(1, 0, 0), n=20)
    # ---------- the neck: bellows, and pipes that give way when it looks around ----------
    bend = lambda p: ('head', min(1, max(0, (p[1] - .998) / .085)))
    spin([(.040, .994)] + [(.047 if i % 2 else .039, .998 + i * .0062) for i in range(15)] + [(.040, 1.092)], 'rubber', (0, 0, 0), 'body', n=28, by=bend, smooth=60)
    for a, r, mat in ((2.3, .0070, 'copper'), (2.75, .0070, 'copper'), (3.3, .0050, 'cable'), (3.6, .0044, 'cable'), (3.95, .0050, 'cord'), (1.75, .0042, 'cable')): c, s = math.cos(a), math.sin(a); tube([(s * .050, .930, c * .050), (s * .066, .965, c * .066), (s * .073, 1.02, c * .073), (s * .070, 1.065, c * .070), (s * .056, 1.112, c * .056)], r, mat, 'body', n=8, by=bend)


def house():
    """The head: a gallery with vents, a house of six panes, a copper roof that has gone green, and a chimney."""
    spin([(.040, 1.078), (.052, 1.080), (.058, 1.088), (.058, 1.096), (.070, 1.102), (.098, 1.116), (.119, 1.134), (.128, 1.150), (.130, 1.160), (.140, 1.166), (.141, 1.174), (.134, 1.179), (0, 1.180)], 'iron', (0, 0, 0), 'head', n=64)
    spin([(.128, 1.1475), (.1365, 1.149), (.1390, 1.1545), (.1365, 1.160), (.128, 1.1615)], 'brass', (0, 0, 0), 'head', n=64)
    for i in range(18): a = TAU * (i + .5) / 18; r, y = .1105, 1.1255; box((r * math.sin(a), y, r * math.cos(a)), (.009, .021, .003), 'light', 'head', axis=(math.sin(a), -.95, math.cos(a)), by_=0, glow='voice')
    for i in range(6):
        a1, b1, a0, b0 = corner(i, LO, Y0), corner(i, HI, Y1), corner(i - 1, LO, Y0), corner(i - 1, HI, Y1); out = Vector((a1[0], 0, a1[2])).normalized()
        tube([a1, b1], .0088, 'iron', 'head', n=8, each=1, up=tuple(out), flat=1.25, smooth=30); tube([Vector(a1) + out * .0085, Vector(b1) + out * .0085], .0030, 'brass', 'head', n=6, each=1)
        for r, y, t in ((LO + .001, Y0, .0095), (HI + .001, Y1, .0105)): tube([corner(i - 1, r, y), corner(i, r, y)], t, 'iron', 'head', n=8, each=1, smooth=30)
        spin([(.012, -.012), (.015, -.008), (.0165, 0), (.015, .008), (.012, .012), (0, .014)], 'brass', a1, 'head', axis=tuple(out), n=14)
        # the pane, a finger thick at its edge, a little inside of the bars
        mid = (TAU * i / 6); inn = Vector((math.sin(mid), 0, math.cos(mid))) * .003; q = [Vector(p) - inn for p in (a0, a1, b1, b0)]
        def glass(u, v, q=q): return tuple((q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[3] * (1 - u) + q[2] * u) * v)
        sheet(glass, 'pane', 'head', n=(1, 1), t=.0035, glow='pane', smooth=10)
        # three rivets a side in the lower rail, and little leaves of brass along the eaves
        for k in (.2, .5, .8): p = Vector(corner(i - 1, LO + .008, Y0)) * (1 - k) + Vector(corner(i, LO + .008, Y0)) * k; rivet(p, .0032, 'brass', 'head', axis=tuple(inn))
        for k in (0, .25, .5, .75):
            p = Vector(corner(i - 1, .287, 1.515)) * (1 - k) + Vector(corner(i, .287, 1.515)) * k; big = 1.45 if k == 0 else 1.0; o = Vector((p.x, .35, p.z)).normalized(); spin([(.0050 * big, 0), (.0066 * big, .006 * big), (.0030 * big, .012 * big), (.0062 * big, .020 * big), (.0040 * big, .029 * big), (0, .038 * big)], 'brass', p, 'head', axis=(o.x * .25, 1, o.z * .25), n=8)
    # ---------- what burns: a pipe with a tap, a crown of brass, a cylinder of glass around the flame ----------
    spin([(.014, 1.176), (.014, 1.190), (.009, 1.194), (.009, 1.222), (.016, 1.226), (.026, 1.240), (.030, 1.250), (.030, 1.256), (.024, 1.258), (.022, 1.250), (0, 1.248)], 'brass', (0, 0, 0), 'head', n=28)
    for i in range(10): a = TAU * i / 10; tube([(.0265 * math.sin(a), 1.254, .0265 * math.cos(a)), (.0275 * math.sin(a), 1.268, .0275 * math.cos(a)), (.031 * math.sin(a), 1.279, .031 * math.cos(a))], .0018, 'brass', 'head', n=5)
    tube([(0, 1.205, -.008), (0, 1.206, -.052), (.012, 1.196, -.078), (.014, 1.178, -.084)], .0058, 'copper', 'head', n=8); box((0, 1.206, -.040), (.024, .024, .022), 'steel', 'head', by_=.002); spin([(.0085, 0), (.0085, .012), (0, .014)], 'black', (0, 1.217, -.040), 'head', n=12); spin([(.0024, 0), (.0024, .003), (0, .004)], 'light', (.007, 1.212, -.0285), 'head', axis=(0, 0, 1), n=8, glow='cyan')
    for s in (1, -1): spin([(.0045, 0), (.0045, .030), (.0030, .034), (.0030, .052), (0, .053)], 'china', (s * .036, 1.222, -.012), 'head', n=10); tube([(s * .036, 1.274, -.012), (s * .034, 1.285, -.010), (s * .020, 1.292, -.004)], .0014, 'steel', 'head', n=5); tube([(s * .036, 1.224, -.012), (s * .040, 1.205, -.03), (s * .050, 1.182, -.05)], .0024, 'cable', 'head', n=6)
    spin([(.045, 1.238), (.046, 1.30), (.044, 1.36), (.040, 1.440)], 'pane', (0, 0, 0), 'head', n=28, glow='pane'); spin([(.041, 1.234), (.049, 1.235), (.049, 1.243), (.041, 1.243)], 'brass', (0, 0, 0), 'head', n=28)
    def flame(u, v): r = .026 * (math.sin(math.pi * min(1, v * 1.02) ** .62) ** .8) * (1 - .25 * v) + .0004; return r * math.sin(TAU * u), 1.262 + .150 * v, r * math.cos(TAU * u)
    sheet(flame, 'light', 'head', n=(20, 18), closed=True, glow='flame', ab=lambda p: (math.atan2(p[0], p[2]) / math.pi, (p[1] - 1.262) / .150), smooth=180)
    # the white reflector below the roof
    spin([(.030, 1.4995), (.060, 1.495), (.165, 1.478), (.170, 1.480), (.166, 1.486), (.060, 1.507)], 'enamel', (0, 0, 0), 'head', n=48)
    # ---------- the roof ----------
    def roof(u, v): a = TAU * u; k = max(0, 1 - v); r = .205 * k ** 1.25 * six(a) + .088 - .010 * v + (six(a) - 1) * .02 * v; return r * math.sin(a), 1.508 + .150 * v ** 1.12 + .012 * math.sin(math.pi * v), r * math.cos(a)
    sheet(roof, 'verdigris', 'head', n=(48, 9), closed=True, t=.005, smooth=24)
    for i in range(6): a = TAU * (i + .5) / 6; tube([Vector(roof((i + .5) / 6, k / 8)) + Vector((math.sin(a) * .001, .003, math.cos(a) * .001)) for k in range(9)], .0050, 'verdigris', 'head', n=6, each=1)
    tube([corner(i, .2935, 1.508) for i in range(6)] + [corner(0, .2935, 1.508)], .0068, 'verdigris', 'head', n=8, each=1)
    spin([(.086, 1.654), (.092, 1.656), (.094, 1.662), (.088, 1.668), (.070, 1.672)], 'brass', (0, 0, 0), 'head', n=40); spin([(.056, 1.664), (.056, 1.722)], 'light', (0, 0, 0), 'head', n=24, glow='voice')
    for i in range(16): a = TAU * i / 16; box((.0665 * math.sin(a), 1.694, .0665 * math.cos(a)), (.0135, .052, .0050), 'verdigris', 'head', axis=(math.sin(a), 0, math.cos(a)), by_=.0012, seg=1)
    spin([(.060, 1.718), (.072, 1.718), (.098, 1.722), (.101, 1.727), (.096, 1.733), (.078, 1.752), (.050, 1.770), (.026, 1.780), (.018, 1.786), (.016, 1.794)], 'verdigris', (0, 0, 0), 'head', n=44)
    spin([(.016, 1.790), (.022, 1.793), (.022, 1.799), (.013, 1.804), (.012, 1.810), (.022, 1.817), (.0275, 1.829), (.022, 1.842), (.011, 1.849), (.008, 1.856), (.012, 1.862), (.006, 1.872), (.003, 1.905), (0, 1.910)], 'brass', (0, 0, 0), 'head', n=24)
    # an antenna of today is clamped to the chimney of yesterday
    box((-.090, 1.690, -.018), (.020, .034, .026), 'black', 'head', by_=.003); tube([(-.094, 1.705, -.018), (-.096, 1.80, -.020), (-.097, 1.862, -.021)], lambda k: .0026 - .0012 * k, 'steel', 'head', n=6); spin([(0, -.005), (.0045, -.003), (.0050, 0), (.0045, .003), (0, .005)], 'light', (-.097, 1.865, -.021), 'head', n=10, glow='red'); tube([(-.090, 1.674, -.024), (-.110, 1.650, -.060), (-.150, 1.585, -.110), (-.196, 1.520, -.150), (-.186, 1.490, -.146)], .0028, 'cable', 'head', n=6)


def face():
    """Two cameras on a rail for eyes, with lids; brows, a tap for a nose, wrought scrolls for a moustache, and a flap to speak through."""
    x, y, z = EYE; tube([(-.103, y, .160), (.103, y, .160)], .0060, 'brass', 'head', n=10, each=1)
    for s in (1, -1): box((s * .101, y, .163), (.014, .026, .020), 'dark', 'head', by_=.002); rivet((s * .101, y, .174), .0045, 'brass', 'head', hexa=True)
    t = dict(twin=True); E = (x, y, 0)
    spin([(0, .150), (.034, .150), (.036, .153), (.036, .172), (.033, .174), (.033, .177)], 'dark', E, 'head', axis=(0, 0, 1), n=36, **t)
    spin([(.033, .1765), (.0415, .1775), (.0415, .1905), (.036, .1915)], 'brass', E, 'head', axis=(0, 0, 1), n=72, shape=lambda a, q: 1 + (.012 * math.copysign(1, math.sin(36 * a)) if .177 < q < .191 else 0), smooth=20, **t)
    spin([(.036, .1910), (.0405, .1920), (.0405, .2120), (.0420, .2135), (.0425, .2180), (.0410, .2205), (.0385, .2205), (.0372, .2170)], 'dark', E, 'head', axis=(0, 0, 1), n=48, **t)
    spin([(.0378, .2198), (.0405, .2212), (.0412, .2190), (.0425, .2188), (.0425, .2160)], 'brass', E, 'head', axis=(0, 0, 1), n=48, **t)
    spin([(.0376, .2170), (.030, .2208), (.020, .2238), (.010, .2254), (0, .2259)], 'lens', E, 'head', axis=(0, 0, 1), n=36, glow='eyeL', ab=lambda p: ((p[0] - x) / .0376, (p[1] - y) / .0376), smooth=180, **t)
    # the lids are shells around the eye
    def lid(a0, a1, r=.0490):
        def f(u, v): a, e = math.radians(-86 + 172 * u), math.radians(a0 + (a1 - a0) * v); return x + r * math.sin(a), y + r * math.cos(a) * math.sin(e), z + r * math.cos(a) * math.cos(e)
        return f
    sheet(lid(24, 112), 'iron', 'upL', n=(20, 12), t=.0022, smooth=60, **t); sheet(lid(21.5, 26, .0496), 'brass', 'upL', n=(20, 2), t=.0034, smooth=60, **t); sheet(lid(-100, -38, .0482), 'iron', 'lowL', n=(20, 9), t=.0022, smooth=60, **t); sheet(lid(-40, -36, .0488), 'brass', 'lowL', n=(20, 2), t=.0032, smooth=60, **t)
    spin([(.0085, -.004), (.0085, .004), (.006, .0055), (0, .006)], 'brass', (x + .0495, y, z), 'upL', axis=(1, 0, 0), n=12, **t)
    # a brow of iron, cut like a leaf, on a rod that reaches into the frame
    bx, by, bz = BONES['browL'][0]
    def brow(u, v): q = (u - .5) * 2; w = .0088 * (1 - abs(q) ** 2.6) ** .6 * (1 - .28 * q) + .0008; return bx + q * .043, by + .010 - .015 * q * q + .003 * q + (v - .5) * 2 * w, bz + .012 - .013 * abs(q) ** 2 * (1 if q > 0 else .35) + .003 * math.cos((v - .5) * math.pi)
    sheet(brow, 'dark', 'browL', n=(18, 5), t=.0050, edge=.0008, smooth=50, **t); tube([(bx, by + .008, bz + .008), (bx, by + .006, bz - .012), (bx, by + .004, bz - .026)], .0030, 'brass', 'browL', n=8, each=1, **t)
    # the nose
    spin([(.0095, 0), (.0095, .012), (.0125, .014), (.0125, .021), (.0085, .024), (.0085, .030), (.0060, .034), (0, .036)], 'brass', (0, 1.330, .150), 'head', axis=(0, -.10, 1), n=20); spin([(.0060, -.008), (.0075, 0), (.0060, .008)], 'brass', (0, 1.330, .168), 'head', n=14)
    tube([(-.0175, 1.3425, .1685), (-.009, 1.3390, .1685), (0, 1.3375, .1685), (.009, 1.3390, .1685), (.0175, 1.3425, .1685)], lambda k: .0028 + .0022 * abs(k - .5) * 2, 'brass', 'head', n=8)
    # the moustache
    cx, cy, cz = BONES['curlL'][0]; way = [(.002, 1.300, .187), (.018, 1.292, .190), (.038, 1.283, .186), (.060, 1.283, .176), (.077, 1.294, .165), (.081, 1.310, .160), (.072, 1.319, .162), (.063, 1.313, .165), (.065, 1.304, .166)]
    tube(way, lambda k: .0088 * math.sin(math.pi * min(1, .20 + k * .85)) ** .8 * (1 - .55 * k) + .0016, 'dark', 'curlL', n=10, each=5, flat=.8, **t); tube([(.006, 1.290, .188), (.022, 1.279, .189), (.040, 1.272, .184), (.053, 1.274, .178), (.056, 1.282, .176)], lambda k: .0050 * (1 - .6 * k) + .0008, 'dark', 'curlL', n=8, each=4, flat=.8, **t)
    spin([(.0068, -.004), (.0085, 0), (.0068, .005), (0, .006)], 'brass', (0, 1.294, .190), 'head', axis=(0, 0, 1), n=14)
    # the mouth: a slot with bars, and a flap that falls open
    box((0, 1.246, .146), (.078, .034, .018), 'dark', 'head', by_=.002, axis=(0, -.2, 1)); box((0, 1.2465, .1552), (.064, .021, .002), 'light', 'head', by_=0, axis=(0, -.2, 1), glow='voice')
    for i in range(7): box((-.027 + i * .009, 1.2465, .1572), (.0020, .023, .003), 'brass', 'head', by_=0, axis=(0, -.2, 1))
    box((0, 1.2475, .1612), (.072, .026, .003), 'brass', 'jaw', by_=.0012, axis=(0, -.2, 1)); tube([(-.030, 1.2375, .1625), (0, 1.2350, .1635), (.030, 1.2375, .1625)], .0030, 'brass', 'jaw', n=8)
    for s in (1, -1): rivet((s * .031, 1.2545, .1640), .0026, 'steel', 'jaw', axis=(0, -.2, 1), hexa=True)


def scarf():
    """Twice around the neck, and two ends with fringes."""
    for y, r, k, fat in ((1.028, .076, .0, .026), (.997, .083, 1.9, .027)):
        def ring(u, v, y=y, r=r, k=k, fat=fat):
            a, b = TAU * u, TAU * v; fold = 1 + .16 * math.sin(3 * a + 2 * b + k) + .10 * math.sin(5 * a - b + k * 2); q = fat * fold; return (r + q * .80 * math.cos(b)) * math.sin(a), y + q * .72 * math.sin(b) + .009 * math.sin(a * 2 + k), (r + q * .80 * math.cos(b)) * math.cos(a) + .010
        sheet(ring, 'wool', 'body', n=(56, 14), closed=True, size=(.50, .165), smooth=180, by=lambda p: ('head', .25 * min(1, max(0, (p[1] - 1.0) / .06))))
    spin([(0, -.030), (.020, -.026), (.031, -.012), (.034, .002), (.029, .018), (.018, .027), (0, .030)], 'wool', (-.045, 1.006, .106), 'body', axis=(-.35, -.55, 1), n=24, shape=lambda a, t: 1 + .10 * math.sin(3 * a + 40 * t), smooth=180)
    def chain(p): y = p[1]; return ('scarf1', 0) if y > .955 else ('scarf2', min(1, (.955 - y) / .09)) if y > .865 else ('scarf3', 0)
    for q, long_, x in ((0, .270, -.058), (1, .205, -.030)):
        low = lambda p: 'scarf1' if p[1] > .955 else 'scarf2'
        def tail(u, v, q=q, long_=long_, x=x): s = (u - .5); fold = .008 * math.sin(s * 8 + v * 3 + q) * (1 - .4 * v); return x + s * (.050 + .020 * v) - .014 * q * v + .006 * math.sin(v * 6 + q * 2), 1.004 - long_ * v, .122 + .013 * q + .006 * math.sin(v * 7 + q) + fold + .012 * v
        for a, b, y1, y0 in ((0, 1, 1.01, .91), (1, 2, .91, .82), (2, 3, .82, .70)): pass
        sheet(tail, 'wool', 'scarf1', n=(10, 26), t=.008, edge=.002, size=(.062, long_), smooth=180, by=lambda p: ('scarf2', min(1, max(0, (.975 - p[1]) / .11))) if p[1] > .84 else ('scarf3', 1))
        for i in range(8): u = (i + .5) / 8; p = Vector(tail(u, 1)); tube([p + Vector((0, .004, -.004)), p + Vector((.002 * math.sin(i * 3), -.016, -.003)), p + Vector((.004 * math.sin(i * 5), -.034 - .004 * math.sin(i * 7), -.004))], lambda k: .0034 - .0012 * k, 'wool', 'scarf3', n=6, each=2)


def arm():
    t = dict(twin=True); S, E, W, F, T, D = [Vector(BONES[k][0]) for k in ('armL', 'foreL', 'handL', 'fingL', 'tipL', 'thumbL')]
    spin([(0, -.020), (.012, -.017), (.020, -.006), (.0215, .002), (.018, .013), (.010, .019), (0, .021)], 'brass', S, 'armL', axis=(1, 0, 0), n=24, **t)
    # a cap of iron over the shoulder, fluted like the coat
    def cap(u, v): a, e = TAU * u, math.pi / 2 * v * .98; r = .031 * (1 + .05 * abs(math.cos(6 * a))); return S.x + .003 + r * math.sin(e) * math.cos(a) * .95, S.y + .004 + r * math.cos(e), S.z + r * math.sin(e) * math.sin(a) * 1.05
    sheet(cap, 'iron', 'armL', n=(36, 10), closed=True, t=.0030, smooth=50, **t); rivet(S + Vector((.003, .034, 0)), .0060, 'brass', 'armL', axis=(0, 1, 0), hexa=True, **t)
    d = (E - S).normalized(); tube([S + d * .012, S + d * .03, E - d * .012], .0122, 'iron', 'armL', n=14, each=1, **t); back = Vector((0, 0, -.018)); tube([S + d * .024 + back * .6, S + d * .040 + back, E - d * .040 + back, E - d * .018 + back * .7], .0052, 'copper', 'armL', n=8, each=3, **t)
    for k in (.30, .72): p = S.lerp(E, k); spin([(.0138, -.006), (.0150, -.004), (.0150, .004), (.0138, .006)], 'brass', p, 'armL', axis=tuple(d), n=18, **t); box(p + back * .55, (.010, .010, .022), 'brass', 'armL', axis=(0, 0, 1), up=tuple(-d), by_=.0015, **t)
    # the elbow
    for s in (-1, 1): spin([(.0185, 0), (.0195, .002), (.0195, .006), (.0165, .0085), (.008, .0095), (0, .0095)], 'dark', E + Vector((s * .0075, 0, 0)), 'foreL', axis=(s, 0, 0), n=24, **t); rivet(E + Vector((s * .0165, 0, 0)), .0065, 'brass', 'foreL', axis=(s, 0, 0), hexa=True, **t)
    spin([(.0165, -.0075), (.0165, .0075)], 'brass', E, 'armL', axis=(1, 0, 0), n=24, **t)
    # the forearm: a sleeve that a piston runs in
    d = (W - E).normalized(); q = E + d * .012; L = (W - q).length; spin([(.0100, 0), (.0170, .004), (.0178, .012), (.0168, .016), (.0160, .080), (.0175, .084), (.0175, .092), (.0120, .096)], 'iron', q, 'foreL', axis=tuple(d), n=20, **t); spin([(.0100, .090), (.0100, L)], 'steel', q, 'foreL', axis=tuple(d), n=16, **t); tube([q + Vector((.002, -.006, .019)), q + d * .05 + Vector((0, 0, .021)), q + d * .092 + Vector((0, 0, .018))], .0045, 'steel', 'foreL', n=8, each=1, **t)
    spin([(.0026, 0), (.0026, .002), (0, .003)], 'light', q + d * .030 + Vector((.0165, 0, 0)), 'foreL', axis=(1, 0, 0), n=8, glow='cyan', **t)
    loose = lambda p: ('foreL', min(1, max(0, (E.y + .035 - p[1]) / .07))); tube([S + Vector((-.004, -.030, .016)), S + Vector((.010, -.090, .034)), E + Vector((-.006, .018, .040)), E + Vector((.002, -.036, .036)), E + Vector((.008, -.075, .022))], .0040, 'cable', 'armL', n=7, each=4, by=loose, **t)
    # ---------- a woollen glove without tips, and iron fingers ----------
    a = d; _, r_, u_ = frame(tuple(-a), (0, 0, 1)); side = Vector((1, 0, 0)); fro = a.cross(side).normalized() * -1; side = fro.cross(a) * -1
    P = lambda along, x=0.0, z=0.0: W + a * along + fro * z + Vector((1, 0, 0)) * x     # `z` ahead, `x` away from the body
    spin([(.0135, -.030), (.0195, -.029), (.0205, -.020), (.0190, -.008), (.0185, .004), (.0170, .012)], 'wool', W, 'handL', axis=tuple(a), n=28, shape=lambda w, q: 1 + (.035 * math.cos(14 * w) if q < .0 else 0), smooth=180, **t)
    def palm(u, v): w = TAU * u; k = math.sin(math.pi * min(1, max(.0, .16 + .80 * v))) ** .35; return tuple(P(.004 + .064 * v, .0135 * k * math.copysign(abs(math.sin(w)) ** .8, math.sin(w)), (.0175 + .0115 * v) * k * math.copysign(abs(math.cos(w)) ** .7, math.cos(w)) + .002))
    sheet(palm, 'wool', 'handL', n=(28, 12), closed=True, size=(.115, .066), smooth=180, **t)
    for i, (z, long_) in enumerate(((.0245, .90), (.0085, 1.0), (-.0075, .95), (-.0225, .78))):
        A, B, C = P(.060, .000, z), P(.060 + .030 * long_, -.004, z * 1.04), P(.060 + .054 * long_, -.012, z * 1.05)
        spin([(.0088, -.008), (.0092, .004), (.0084, .013), (.0070, .0135)], 'wool', A, 'fingL', axis=tuple(B - A), n=14, smooth=180, **t); spin([(.0062, .006), (.0064, .012), (.0056, (B - A).length - .003)], 'iron', A, 'fingL', axis=tuple(B - A), n=12, **t); spin([(0, -.0075), (.0056, -.0065), (.0068, -.004), (.0068, .004), (.0056, .0065), (0, .0075)], 'brass', B, 'fingL', axis=tuple(fro), n=14, **t)
        spin([(.0050, .003), (.0058, .008), (.0056, (C - B).length * .7), (.0040, (C - B).length * .95), (0, (C - B).length)], 'dark', B, 'tipL', axis=tuple(C - B), n=12, **t)
    A, B, C = P(.022, -.006, .024), P(.044, -.010, .043), P(.066, -.014, .050); spin([(.0105, -.010), (.0105, .006), (.0092, .015), (.0075, .0155)], 'wool', A, 'thumbL', axis=tuple(B - A), n=14, smooth=180, **t); spin([(.0068, .006), (.0060, (B - A).length)], 'iron', A, 'thumbL', axis=tuple(B - A), n=12, **t); spin([(0, -.0075), (.0070, -.004), (.0070, .004), (0, .0075)], 'brass', B, 'thumbL', axis=(1, 0, 0), n=14, **t); spin([(.0054, .003), (.0062, .009), (.0056, .018), (0, (C - B).length)], 'dark', B, 'thumbL', axis=tuple(C - B), n=12, **t)


def shoe(x, foot, back, front, wide, top, mat='boot', sole='rubber', laces=4, twin=True, shaft=.046, glow=None):
    """A boot, cut into slices like a hill on a map. It stands at y = 0."""
    t = dict(twin=twin); L = back + front; ys = [(.020, 0, 1, 1), (.034, .0, 1, 1.03), (.046, .02, 1, 1.02), (.056, .09, 1, .99), (.064, .19, 1, .96), (.071, .31, .99, .92), (.079, .42, .98, .88), (.089, .505, .965, .85), (.102, .565, .95, .83), (.118, .605, .94, .82), (.140, .625, .93, .83), (top - .012, .625, .93, .86), (top, .615, .94, .88)]
    def outline(y, cut, heel, w, grow=0.0):
        z0, z1 = -back * heel + (.010 if y > .1 else 0) * 1.0 - grow, front - L * cut + grow; row = []
        for i in range(36): a = TAU * i / 36; c, s = math.cos(a), math.sin(a); z = (z0 + z1) / 2 + (z1 - z0) / 2 * math.copysign(abs(c) ** .86, c); k = (z - z0) / (z1 - z0); ball = .80 + .20 * math.sin(math.pi * min(1, max(0, (z + back) / L)) * .86 + .25) if cut < .5 else .80; row.append((x + math.copysign(abs(s) ** .80, s) * (wide * w * ball + grow) + .004 * max(0, z / front), y, z))
        return row
    part(grid([outline(*r) for r in ys], True, st=lambda i, j: (j * .012, i * .014)), mat, foot, smooth=180, **t)
    rim = [Vector(p) for p in outline(*ys[-1])]; tube(rim[::2] + [rim[0]], .0050, mat, foot, n=8, each=2, caps=False, **t); part(grid([[tuple(p) for p in rim], [tuple(sum(rim, Vector()) / 36 + Vector((0, -.02, 0)))] * 36], True), 'black', foot, **t)
    # welt, sole and heel
    part(grid([outline(.0125, 0, 1, 1.0, .002), outline(.0135, 0, 1, 1.0, .0065), outline(.0195, 0, 1, 1.0, .0065), outline(.0215, 0, 1, 1.0, .002)], True), 'hide', foot, smooth=40, **t)
    for lo, a, b in ((0, -.6, .30), (0, .42, 1.2)):
        full = outline(.0, 0, 1, 1.0, .0045); cutz = lambda p: (p[0], p[1], min(max(p[2], -back + L * a), -back + L * b)); part(grid([[cutz((p[0], .0135, p[2])) for p in full], [cutz((p[0], .003, p[2])) for p in full], [cutz((x + (p[0] - x) * .96, .0, p[2] * .985)) for p in full]], True, (False, True)), sole, foot, smooth=40, **t)
    part(grid([outline(.0085, 0, 1, 1.0, .003), outline(.0140, 0, 1, 1.0, .003)], True, (True, False)), sole, foot, smooth=40, **t)
    if glow: part(grid([outline(.0052, 0, 1, 1.0, .0054), outline(.0088, 0, 1, 1.0, .0056)], True), 'light', foot, glow=glow, **t)
    # laces over the tongue
    at = lambda k: [(front - L * (ys[i][1] * (1 - f) + ys[i + 1][1] * f), ys[i][0] * (1 - f) + ys[i + 1][0] * f) for i, f in [(int(k), k - int(k))]][0]
    for i in range(laces):
        z, y = at(5.0 + i * 1.25); w = .021; n = Vector((0, .8 - .16 * i, .5 + .1 * i)).normalized()
        for s in (1, -1): tube([(x + s * w, y - .003, z - .004), (x + s * w * .4, y + .0055, z + .0035), (x - s * w * .4, y + .010, z + .001), (x - s * w, y + .010, z - .008)], .0021, 'cord', foot, n=6, each=2, **t); spin([(.0020, 0), (.0042, 0), (.0042, .0018), (.0020, .0022)], 'brass', (x + s * (w + .003), y + .001, z - .005), foot, axis=(s * .45, n.y, n.z), n=10, **t)
    return at


def leg():
    t = dict(twin=True); H, K, A = [Vector(BONES[k][0]) for k in ('legL', 'shinL', 'footL')]
    spin([(0, -.030), (.018, -.025), (.029, -.010), (.031, .002), (.026, .017), (.014, .028), (0, .031)], 'dark', H, 'legL', n=28, **t); d = (K - H).normalized(); L = (K - H).length
    spin([(.018, .022), (.0255, .028), (.0265, .040), (.0245, .048), (.0215, .110), (.0195, L - .044), (.0225, L - .038), (.0225, L - .028), (.016, L - .022)], 'iron', H, 'legL', axis=tuple(d), n=40, shape=lambda a, q: 1 - (.06 * abs(math.cos(5 * a)) ** .6 if .05 < q < L - .046 else 0), smooth=45, **t)
    for q in (.034, L - .033): spin([(.0232, q - .005), (.0262, q - .003), (.0262, q + .003), (.0232, q + .005)], 'brass', H, 'legL', axis=tuple(d), n=28, **t)
    # a damper behind it that gives way with the knee
    P, Q = H + d * .052 + Vector((0, 0, -.034)), K + Vector((0, -.062, -.034)); m = P.lerp(Q, .55); spin([(.0050, 0), (.0100, .003), (.0100, (m - P).length), (.0060, (m - P).length + .003)], 'steel', P, 'legL', axis=tuple(m - P), n=14, **t); tube([m, Q], .0042, 'steel', 'legL', n=8, each=1, by=lambda p: ('shinL', min(1, max(0, (m.y - p[1]) / (m.y - Q.y)))), **t)
    for p, b in ((P, 'legL'), (Q, 'shinL')): spin([(.0060, -.010), (.0085, -.008), (.0085, .008), (.0060, .010)], 'brass', p, b, axis=(1, 0, 0), n=14, **t); box(p + Vector((0, 0, .014)), (.012, .012, .024), 'dark', b, by_=.002, **t)
    # the knee, with a shield
    for s in (-1, 1): spin([(.0225, 0), (.0240, .002), (.0240, .007), (.0200, .010), (.010, .011), (0, .011)], 'dark', K + Vector((s * .010, 0, 0)), 'shinL', axis=(s, 0, 0), n=28, **t); rivet(K + Vector((s * .0205, 0, 0)), .0080, 'brass', 'shinL', axis=(s, 0, 0), hexa=True, **t)
    spin([(.0205, -.010), (.0205, .010)], 'brass', K, 'legL', axis=(1, 0, 0), n=28, **t)
    def shield(u, v): a, e = (u - .5) * 2.2, (v - .5) * 2.0; return K.x + .031 * math.sin(a) * (1 - .25 * abs(v - .5)), K.y + .036 * math.sin(e) + .002, K.z + .034 * math.cos(a) * math.cos(e * .62)
    sheet(shield, 'iron', 'shinL', n=(12, 10), t=.0034, edge=.0008, smooth=60, **t); spin([(.0026, 0), (.0026, .002), (0, .003)], 'light', K + Vector((0, .010, .0345)), 'shinL', axis=(0, .2, 1), n=8, glow='cyan', **t)
    d = (A - K).normalized(); L = (A - K).length; spin([(.013, .018), (.0205, .024), (.0215, .036), (.0190, .044), (.0165, .100), (.0160, L)], 'iron', K, 'shinL', axis=tuple(d), n=30, shape=lambda a, q: 1 - (.06 * abs(math.cos(4 * a)) ** .6 if q > .045 else 0), smooth=45, **t); tube([K + Vector((.016, -.030, -.014)), K + Vector((.022, -.055, -.012)), K + Vector((.021, -.110, -.012)), K + Vector((.016, -.150, -.010))], .0045, 'copper', 'shinL', n=8, **t)
    # a sock of the same wool, and a boot that has walked nowhere for two hundred years
    spin([(.018, .205), (.029, .203), (.0355, .196), (.0365, .186), (.0350, .172)], 'wool', (A.x, 0, -.010), 'shinL', n=32, shape=lambda w, q: 1 + .03 * math.cos(16 * w), smooth=180, by=lambda p: ('footL', min(1, max(0, (.205 - p[1]) / .03))), **t)
    shoe(A.x, 'footL', .078, .172, .052, .176)


def make(): joints(); post(); house(); face(); scarf(); arm(); leg()
VIEWS = (('vorn', (.9, 1.35, 3.0), (0, .96, 0), 50), ('gesicht', (.32, 1.48, 1.15), (0, 1.38, .08), 50), ('hinten', (-1.4, 1.6, -2.7), (0, .96, 0), 50), ('mantel', (.45, .95, 1.25), (0, .72, .05), 50), ('bein', (.7, .45, 1.2), (.05, .24, 0), 50), ('hand', (.75, .75, .75), (.18, .72, .02), 60))
# what burns in it, for the light that falls onto itself: (middle, how wide, how high, how strong)
BURNS = (((0, 1.335, 0), .030, .080, 60),)
SHARE = dict(iron=1.0, wool=.9, boot=.85, verdigris=.8, rubber=.4, dark=1.05, brass=1.1, copper=.8, enamel=1.5, board=1.5, pane=.55, steel=.8, hide=.6, cable=.8, cord=.8, black=.3, lacquer=1.2, china=.8)
FAR = 7000
def CLOSE(p): return 1.5 if p[2] > .13 and 1.2 < p[1] < 1.47 else 1.15 if p[1] > .55 and p[2] > .05 else 1.0
