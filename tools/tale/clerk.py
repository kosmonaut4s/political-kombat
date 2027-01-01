"""Herr Lampe of the office for light: a banker's lamp with a waistcoat, sleeve protectors, and a very large stamp. He sits behind a counter, so he ends at his belt. y = 0 is the seat of his chair, the counter comes up to there."""
from craft import *

EYE = (.066, .575, .118)
SIZE = 1024


def joints():
    left = dict(arm=(.205, .330, .010), fore=(.300, .150, .060), hand=(.285, .050, .235)); on = dict(arm='body', fore='arm', hand='fore')
    bones(body=((0, 0, 0), None), head=((0, .440, 0), 'body'), curlL=((.008, .500, .142), 'head'), curlR=((-.008, .500, .142), 'head'), browL=((.066, .640, .150), 'head'), browR=((-.066, .640, .150), 'head'), upL=(EYE, 'head'), upR=((-EYE[0], *EYE[1:]), 'head'), lowL=(EYE, 'head'), lowR=((-EYE[0], *EYE[1:]), 'head'))
    for s, q in ((1, 'L'), (-1, 'R')): bones(**{k + q: ((s * p[0], *p[1:]), on[k] + ('' if on[k] == 'body' else q)) for k, p in left.items()})
    bones(stamp=((.285, .020, .275), 'handL'))


def oval(w, d, n=2.4): return lambda a, _=0: (lambda s, c: 1 / ((abs(s) / w) ** n + (abs(c) / d) ** n) ** (1 / n))(math.sin(a), math.cos(a))


def torso():
    # shirt, waistcoat and what holds it
    spin([(1.0, -.02), (1.02, .06), (1.05, .16), (1.06, .25), (1.0, .32), (.80, .365), (.48, .392), (.33, .400)], 'shirt', (0, 0, 0), 'body', n=48, shape=oval(.188, .125), smooth=180)
    hull = ((-.03, 1.0), (.06, 1.02), (.16, 1.05), (.25, 1.06), (.32, 1.0), (.365, .80), (.392, .48)); wide = lambda y: next(a + (b - a) * (y - y0) / (y1 - y0) for (y0, a), (y1, b) in zip(hull, hull[1:]) if y <= y1); on = lambda a, y, out=0.0: (lambda r: (r * math.sin(a), y, r * math.cos(a)))(oval(.188, .125)(a) * wide(y) + out)
    def vest(u, v): y = -.02 + .398 * v ** (1 - .12 * v); o = math.radians(4 + 40 * max(0, v - .34) / .66); return on(o + (TAU - 2 * o) * u, min(y, .378), .0085 + .003 * math.sin(math.pi * v))
    sheet(vest, 'tweed', 'body', n=(56, 18), t=.0060, edge=.001, size=(1.02, .40), smooth=70)
    for i in range(4): y = .005 + i * .036; spin([(.0085, -.002), (.0085, .002), (.0065, .0038), (0, .0030)], 'brass', on(.10, y, .0125), 'body', axis=(.1, 0, 1), n=14)
    # a watch chain, and his name
    tube([on(.12, .080, .016), on(.35, .050, .015), on(.62, .058, .014), on(.88, .090, .013)], .0026, 'brass', 'body', n=6, each=5); p = on(-.62, .205, .0165); q = Vector(on(-.52, .205)) - Vector(on(-.72, .205)); ax = (-q.z, 0, q.x); box(p, (.090, .036, .003), 'enamel', 'body', axis=ax, by_=.0008, art=print_on('badge', p, (.090, .036), ax))
    for i, h in enumerate(('lacquer', 'black')): tube([on(.62 + i * .08, .150, .012), on(.62 + i * .08, .215, .014)], .0038, h, 'body', n=8, each=1)
    # collar and tie
    spin([(.060, .385), (.066, .392), (.062, .428), (.055, .430)], 'shirt', (0, 0, 0), 'body', n=36)
    for s in (1, -1): part(grid([[(s * .004, .424, .068), (s * .040, .426, .056)], [(s * .010, .384, .092), (s * .056, .392, .078)], [(s * .020, .362, .106), (s * .026, .364, .105)]], False), 'shirt', 'body', smooth=60)
    def tie(u, v): w = .013 + .016 * v - max(0, v - .90) * .28 * 1.0; x = (u - .5) * 2 * max(.0005, w); return x, .392 - .245 * v, .098 + .044 * math.sin(math.pi * min(1, v * .62 + .06)) ** .9 - .10 * abs(x) ** 1.2
    sheet(tie, 'lacquer', 'body', n=(6, 14), t=.004, smooth=60); spin([(.012, -.013), (.018, -.008), (.0195, .006), (.014, .012)], 'lacquer', (0, .388, .094), 'body', axis=(0, 1, -.3), n=14, shape=lambda a, _: 1 - .3 * abs(math.cos(a))); box((0, .262, .1445), (.044, .007, .005), 'brass', 'body', by_=.001)
    # the neck of a lamp: brass, a joint, a cable
    spin([(.030, .380), (.030, .398), (.019, .404), (.016, .420), (.024, .428), (.026, .440), (.020, .450), (.014, .456)], 'brass', (0, 0, 0), 'body', n=26); tube([(.012, .395, -.040), (.020, .43, -.060), (.016, .50, -.062), (.006, .545, -.040)], .0050, 'cable', 'body', n=7, by=lambda p: ('head', min(1, max(0, (p[1] - .40) / .08))))


def head():
    """A shade of green glass as he has worn it before his eyes for a hundred years, with the lamp below it and his face in its light."""
    spin([(.013, .440), (.013, .560)], 'brass', (0, 0, -.012), 'head', n=16); spin([(.022, .452), (.026, .458), (.022, .466)], 'brass', (0, 0, -.012), 'head', n=20)
    def shade(u, v): x = (u - .5) * .400; a = math.radians(-82 + 190 * v); r = .112 * (1 - .10 * abs(2 * u - 1) ** 6); return x, .600 + r * math.cos(a) * .92, -.012 - r * math.sin(a) * 1.10 * (1 if a < 0 else .85)
    sheet(shade, 'visor', 'head', n=(20, 18), t=.0055, edge=.0014, smooth=60)
    for u in (0.0, 1.0): tube([shade(u, i / 14) for i in range(15)], .0058, 'brass', 'head', n=8, each=1)
    for v in (0.0, 1.0): tube([shade(i / 8, v) for i in range(9)], .0052, 'brass', 'head', n=8, each=1)
    for s in (1, -1): spin([(.018, -.003), (.018, .003), (.011, .006), (.008, .012), (.011, .017), (0, .021)], 'brass', (s * .198, .648, -.018), 'head', axis=(s, 0, 0), n=16)
    spin([(.0135, -.150), (.0150, -.146), (.0150, .146), (.0135, .150)], 'light', (0, .612, -.006), 'head', axis=(1, 0, 0), n=16, glow='warm'); tube([(-.165, .612, -.006), (-.150, .612, -.006)], .018, 'brass', 'head', n=14, each=1); tube([(.150, .612, -.006), (.165, .612, -.006)], .018, 'brass', 'head', n=14, each=1)
    # a rail that carries his eyes
    box((0, .560, .036), (.026, .040, .080), 'dark', 'head', by_=.004); tube([(-.120, .575, .080), (.120, .575, .080)], .0070, 'brass', 'head', n=10, each=1)
    t = dict(twin=True); x, y, z = EYE; f = .042
    spin([(0, -.048), (.040, -.046), (.0455, -.036), (.0455, .002), (.0440, .010)], 'dark', EYE, 'head', axis=(0, 0, 1), n=36, **t); spin([(.0430, .006), (.0475, .008), (.0475, .017), (.0430, .018)], 'brass', EYE, 'head', axis=(0, 0, 1), n=60, shape=lambda a, q: 1 + (.012 * math.copysign(1, math.sin(30 * a)) if .007 < q < .0175 else 0), smooth=20, **t)
    spin([(.0425, .014), (.0465, .018), (.0465, .026), (.0440, .030), (.0420, .026)], 'dark', EYE, 'head', axis=(0, 0, 1), n=40, **t); spin([(f, .0255), (.034, .033), (.022, .038), (.010, .0405), (0, .041)], 'lens', EYE, 'head', axis=(0, 0, 1), n=32, glow='eyeL', ab=lambda p: ((p[0] - x) / f, (p[1] - y) / f), smooth=180, **t)
    def lid(a0, a1, r=.0570):
        def g(u, v): a, e = math.radians(-86 + 172 * u), math.radians(a0 + (a1 - a0) * v); return x + r * math.sin(a), y + r * math.cos(a) * math.sin(e), z + r * math.cos(a) * math.cos(e)
        return g
    sheet(lid(24, 112), 'visor', 'upL', n=(18, 10), t=.0026, smooth=60, **t); sheet(lid(21, 26, .0578), 'brass', 'upL', n=(18, 2), t=.0036, smooth=60, **t); sheet(lid(-100, -38), 'visor', 'lowL', n=(18, 8), t=.0026, smooth=60, **t); sheet(lid(-40, -35, .0576), 'brass', 'lowL', n=(18, 2), t=.0034, smooth=60, **t)
    # brows and moustache are brushes, as they once cleaned lamps
    def tuft(bone, way, thick, long_, n, down, **k):
        p = curve(way, 6)
        for i in range(n):
            q = i / (n - 1); j = q * (len(p) - 1); c = p[int(j)].lerp(p[min(len(p) - 1, int(j) + 1)], j - int(j)); w = math.sin(math.pi * min(1, max(0, .12 + .80 * q))) ** .6
            for z_ in (-1, 0, 1): d = Vector(down(q)) * long_ * w * (.85 + .3 * random.random()); a = c + Vector((random.uniform(-1, 1) * .002, 0, z_ * thick)); tube([a, a + d * .55 + Vector((0, 0, .002)), a + d], lambda e: .0030 * (1 - .75 * e), 'bristle', bone, n=5, each=1, **k)
        tube(way, .0042, 'dark', bone, n=8, each=4, **k)
    tuft('browL', [(.030, .640, .150), (.066, .652, .152), (.104, .640, .142)], .004, .024, 15, lambda q: (.5 * (q - .2), .95, .25), **t)
    tuft('curlL', [(.004, .506, .142), (.034, .504, .146), (.072, .488, .134)], .005, .040, 17, lambda q: (.12 + 1.0 * q, -.95 + .4 * q, .18), **t)
    spin([(0, -.012), (.013, -.008), (.016, .002), (.011, .012), (0, .015)], 'copper', (0, .528, .128), 'head', axis=(0, -.2, 1), n=16); tube([(0, .545, .076), (0, .535, .110), (0, .528, .130)], .0065, 'brass', 'head', n=8)
    # a pencil where others have an ear
    tube([(.128, .592, .060), (.140, .606, -.070)], .0042, 'lacquer', 'head', n=6, each=1, smooth=20); spin([(.0042, 0), (.0012, .014), (0, .017)], 'raw', (.128, .592, .060), 'head', axis=(-.1, -.11, 1), n=6)


def arm():
    t = dict(twin=True); S, E, W = [Vector(BONES[k][0]) for k in ('armL', 'foreL', 'handL')]
    spin([(0, -.044), (.030, -.036), (.046, -.012), (.047, .010), (.034, .032), (0, .042)], 'shirt', S + Vector((-.010, 0, 0)), 'armL', axis=(1, .3, 0), n=24, smooth=180, **t)
    d = (E - S).normalized(); L = (E - S).length; spin([(0, -.022), (.030, -.014), (.040, .000), (.042, L * .3), (.037, L * .8), (.035, L)], 'shirt', S, 'armL', axis=tuple(d), n=22, shape=lambda a, q: 1 + .035 * math.sin(3 * a + q * 90), smooth=180, **t); spin([(.0405, L * .52), (.0425, L * .54), (.0425, L * .62), (.0405, L * .64)], 'lacquer', S, 'armL', axis=tuple(d), n=22, **t)
    spin([(0, -.036), (.026, -.026), (.036, 0), (.026, .026), (0, .036)], 'black', E, 'foreL', n=20, smooth=180, **t)
    d = (W - E).normalized(); L = (W - E).length; spin([(.0375, -.012), (.0430, -.002), (.0415, .02), (.0400, L * .5), (.0340, L * .82), (.0350, L * .87), (.0310, L * .89)], 'black', E, 'foreL', axis=tuple(d), n=26, shape=lambda a, q: 1 + (.03 * math.sin(4 * a + q * 60) if q < L * .8 else .02 * math.cos(13 * a)), smooth=180, **t); spin([(.0310, L * .87), (.0320, L * .89), (.0320, L * .97), (.0250, L * .98)], 'shirt', E, 'foreL', axis=tuple(d), n=22, **t); spin([(.0052, 0), (.0052, .003), (0, .004)], 'brass', E + d * L * .93 + Vector((.031, 0, 0)), 'foreL', axis=(1, 0, 0), n=10, **t)
    # a hand of brass joints: it holds a handle, or lies on the counter
    spin([(0, -.026), (.016, -.020), (.024, -.004), (.024, .008), (.014, .022), (0, .026)], 'dark', W, 'handL', n=20, **t); a = Vector((0, -.45, .9)).normalized(); up = Vector((0, .9, .45))
    def palm(u, v): w = TAU * u; k = math.sin(math.pi * min(1, .18 + .75 * v)) ** .4; return tuple(W + a * (.004 + .052 * v) + Vector((1, 0, 0)) * (.026 + .008 * v) * k * math.sin(w) + up * .013 * k * math.cos(w))
    sheet(palm, 'dark', 'handL', n=(20, 8), closed=True, smooth=180, **t)
    for x in (-.026, -.009, .009, .026):
        A = W + a * .050 + Vector((x, 0, 0)); B = A + Vector((0, -.008, .028)); C = B + Vector((0, -.026, .008)); D = C + Vector((0, -.018, -.014))
        for p, q, r in ((A, B, .0074), (B, C, .0068), (C, D, .0060)): spin([(r * .9, 0), (r, .004), (r * .9, (q - p).length)], 'dark', p, 'handL', axis=tuple(q - p), n=10, **t); spin([(0, -r * 1.25), (r * 1.15, -r * .7), (r * 1.15, r * .7), (0, r * 1.25)], 'brass', p, 'handL', axis=(1, 0, 0), n=10, **t)
        spin([(0, -.006), (.0052, 0), (0, .006)], 'brass', D, 'handL', axis=(1, 0, 0), n=8, **t)
    A = W + Vector((-.026, -.010, .018)); B = A + Vector((-.012, -.020, .024)); C = B + Vector((.006, -.022, .014))
    for p, q in ((A, B), (B, C)): spin([(.0076, 0), (.0070, (q - p).length)], 'dark', p, 'handL', axis=tuple(q - p), n=10, **t); spin([(0, -.009), (.0085, -.005), (.0085, .005), (0, .009)], 'brass', p, 'handL', axis=(1, 0, 0), n=10, **t)


def stamp():
    """As large as a dinner plate, with a handle turned from beech."""
    c = Vector(BONES['stamp'][0]); y = c.y; spin([(0, .062), (.020, .058), (.030, .044), (.029, .026), (.019, .008), (.015, -.016), (.018, -.040), (.030, -.056), (.044, -.064), (.046, -.076)], 'wood', tuple(c), 'stamp', n=28, smooth=180); spin([(.048, -.070), (.052, -.074), (.052, -.082), (.048, -.086)], 'brass', tuple(c), 'stamp', n=28)
    b = c + Vector((0, -.099, 0)); box(b, (.200, .028, .100), 'wood', 'stamp', by_=.005, seg=2); box(b + Vector((0, -.0215, 0)), (.190, .016, .090), 'lacquer', 'stamp', by_=.002); p = b + Vector((0, .0142, .030)); box(b + Vector((0, 0, .0506)), (.092, .0215, .002), 'enamel', 'stamp', by_=0, art=print_on('stamp', b + Vector((0, 0, .0516)), (.092, .0265), (0, 0, 1)))
    for s in (1, -1): spin([(.0040, 0), (.0060, .001), (0, .004)], 'brass', b + Vector((s * .080, 0, .0500)), 'stamp', axis=(0, 0, 1), n=10)


def make(): joints(); torso(); head(); arm(); stamp()
VIEWS = (('vorn', (.35, .62, 1.55), (0, .33, .04), 50), ('gesicht', (.22, .66, .80), (0, .57, .05), 50), ('hinten', (-.8, .7, -1.2), (0, .33, 0), 50))
BURNS = (((-.09, .612, -.006), .016, .016, 40), ((0, .612, -.006), .016, .016, 40), ((.09, .612, -.006), .016, .016, 40))
SHARE = dict(shirt=.7, tweed=.8, bristle=.5, visor=1.0, dark=.9, brass=1.0, black=.6, lacquer=.9, enamel=1.7, wood=1.0, cable=.6, raw=.6, copper=1.0)
FAR = 3500
def CLOSE(p): return 1.4 if p[1] > .47 and p[2] > .05 else 1.0
