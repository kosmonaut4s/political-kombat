"""
A briefcase of the lobby hunt: an old leather case on the legs of a suit, with two cameras that look out of its gap, a tie that got caught in it, and the light it has carried away.
The case and the leg are from elsewhere, see take_briefcase.py and ASSET_REGISTER.md. y = 0 is the pavement.
"""
import sys
from craft import *

SIZE, LIDS = 2048, ('lid', 'tie1', 'tie2', 'tie3')
EYE, K = (.082, .905, .052), .88
RAW = Path(sys.argv[sys.argv.index('--') + 1]).resolve() / 'briefcase_raw.glb'
TIE = ((.800, .032), (.846, .052), (.853, .078), (.846, .102), (.815, .109), (.730, .111), (.620, .112), (.500, .111), (.462, .110))


def joints():
    bones(body=((0, .385, 0), None), lid=((0, .372, .004), 'body'), grip=((0, .849, -.008), 'body'), eyes=((0, .80, .03), 'body'), law=((0, .60, -.030), 'body'), tag=((.045, .852, -.120), 'body'), tie1=((0, .846, .102), 'lid'), tie2=((0, .730, .111), 'tie1'), tie3=((0, .610, .112), 'tie2'))
    for s, q in ((1, 'L'), (-1, 'R')):
        e = (s * EYE[0], *EYE[1:]); bones(**{'up' + q: (e, 'eyes'), 'low' + q: (e, 'eyes'), 'brow' + q: ((e[0], e[1] + .058, e[2] + .030), 'eyes')})
        bones(**{'leg' + q: ((s * .120, .385, 0), 'body'), 'shin' + q: ((s * .133, .250, .011), 'leg' + q), 'foot' + q: ((s * .139, .071, -.011), 'shin' + q)})


def case():
    for name, bone, much in (('back', 'body', 3900), ('lid', 'lid', 2700), ('grip', 'grip', 900)): found(RAW, name, (0, 0, 0), None, bone, much, only=(name,), **({} if name == 'grip' else dict(glow='tint')))


def legs():
    found(RAW, 'cloth', (0, 0, 0), None, 'legL', 900, only=('cloth',), twin=True, by=lambda p: ('shinL', min(1, max(0, (.290 - p[1]) / .080)))); found(RAW, 'shoe', (0, 0, 0), None, 'footL', 900, only=('shoe',), twin=True)


def eyes():
    t = dict(twin=True); x, y, z = EYE; f = .042 * K; k = lambda rows: [(a * K, b * K) for a, b in rows]
    tube([(.128, .64, -.030), (.120, .77, -.004), (x, .842, .026), (x, y - .022, z - .018)], .0085, 'brass', 'eyes', n=12, each=5, **t); spin([(.0125, -.006), (.0140, 0), (.0125, .006)], 'dark', (x, .852, .030), 'eyes', axis=(0, 1, .5), n=18, **t)
    spin(k([(0, -.048), (.040, -.046), (.0455, -.036), (.0455, .002), (.0440, .010)]), 'dark', EYE, 'eyes', axis=(0, 0, 1), n=36, **t); spin(k([(.0430, .006), (.0475, .008), (.0475, .017), (.0430, .018)]), 'brass', EYE, 'eyes', axis=(0, 0, 1), n=60, shape=lambda a, q: 1 + (.012 * math.copysign(1, math.sin(30 * a)) if .006 < q < .0155 else 0), smooth=20, **t)
    spin(k([(.0425, .014), (.0465, .018), (.0465, .026), (.0440, .030), (.0420, .026)]), 'dark', EYE, 'eyes', axis=(0, 0, 1), n=40, **t); spin(k([(.042, .0255), (.034, .033), (.022, .038), (.010, .0405), (0, .041)]), 'lens', EYE, 'eyes', axis=(0, 0, 1), n=32, glow='eyeL', ab=lambda p: ((p[0] - x) / f, (p[1] - y) / f), smooth=180, **t)
    def lid(a0, a1, r=.0570):
        def g(u, v): a, e = math.radians(-86 + 172 * u), math.radians(a0 + (a1 - a0) * v); return x + K * r * math.sin(a), y + K * r * math.cos(a) * math.sin(e), z + K * r * math.cos(a) * math.cos(e)
        return g
    sheet(lid(24, 112), 'hide', 'upL', n=(18, 10), t=.0026, smooth=60, **t); sheet(lid(21, 26, .0578), 'brass', 'upL', n=(18, 2), t=.0034, smooth=60, **t); sheet(lid(-100, -38), 'hide', 'lowL', n=(18, 8), t=.0026, smooth=60, **t); sheet(lid(-40, -35, .0576), 'brass', 'lowL', n=(18, 2), t=.0034, smooth=60, **t)
    # a strap with its stitches for a brow
    way = lambda u: (x - .036 + .074 * u, y + .056 + .010 * math.sin(math.pi * u), z + .034 - .010 * abs(2 * u - 1)); sheet(lambda u, v: (lambda p: (p[0], p[1] + (v - .5) * .0150, p[2] - (v - .5) * .004))(way(u)), 'hide', 'browL', n=(12, 2), t=.0044, edge=.0010, smooth=50, **t); studs([way(u) for u in (.10, .90)], .0034, 'brass', 'browL', **t)


def tie():
    """It hangs out over the lid, as somebody has shut it in a hurry."""
    p = curve([(0, *q) for q in TIE], 6); far = [0.0]
    for a, b in zip(p, p[1:]): far.append(far[-1] + (b - a).length)
    def at(v):
        d = v * far[-1]; i = min(len(p) - 2, max(0, next((i for i, f in enumerate(far) if f > d), len(far) - 1) - 1)); return p[i].lerp(p[i + 1], (d - far[i]) / (far[i + 1] - far[i]))
    def f(u, v): q = at(v); w = (.019 + .016 * v) * (1 if v < .86 else max(.02, (1 - v) / .14)); return .030 + (2 * u - 1) * w + .004 * math.sin(v * 7), q[1], q[2] + .0035 * (1 - (2 * u - 1) ** 2)
    def by(q):
        if q[2] < .098: return 'lid', 'lid', 0
        for a, b, mid in (('lid', 'tie1', .836), ('tie1', 'tie2', .730), ('tie2', 'tie3', .610)):
            if q[1] > mid - .035: return a, b, min(1, max(0, (mid + .035 - q[1]) / .070))
        return 'tie3', 'tie3', 0
    sheet(f, 'silk', 'lid', n=(6, 42), t=.0032, edge=.0006, size=(.06, .5), smooth=60, by=by)


def papers():
    """What sticks out of the gap, and the law that is ready but for a name."""
    for x, y, lean, bend, name in ((-.215, .850, .16, .010, 'form'), (-.165, .838, -.07, -.008, None), (.215, .835, -.20, .012, None)):
        c, s = math.cos(lean), math.sin(lean); ax = (.10, .12, 1)
        def f(u, v, x=x, y=y, c=c, s=s, bend=bend): a, b = (u - .5) * .150, (v - .5) * .205; return x + a * c - b * s, y + a * s + b * c, .040 + bend * (2 * v - 1) ** 2 * 2 + .010 * (v - .5) + (.012 if name else 0)
        sheet(f, 'paper', 'body', n=(4, 8), t=.0012, smooth=60, **({'art': print_on(name, (x, y, .05), (.150, .205), ax, (-s, c, 0))} if name else {}))
    o = Vector(BONES['law'][0]); box(o, (.210, .297, .0022), 'paper', 'law', by_=.0003, art=print_on('law', o, (.210, .297)))
    low = o + Vector((0, -.118, 0)); box(low, (.2135, .020, .0050), 'silk', 'law', by_=.0008)
    for s in (1, -1):
        tube([low + Vector((0, 0, .005)), low + Vector((s * .030, .024, .014)), low + Vector((s * .056, .012, .012)), low + Vector((s * .034, -.006, .012)), low + Vector((0, 0, .007))], .0085, 'silk', 'law', n=8, each=6, flat=.28, up=(0, 0, 1)); tube([low + Vector((0, 0, .006)), low + Vector((s * .016, -.026, .010)), low + Vector((s * .030, -.056, .006))], .0085, 'silk', 'law', n=8, each=4, flat=.22, up=(0, 0, 1))
    spin([(.021, .002), (.022, .006), (.0165, .0085), (.0150, .0070), (0, .0070)], 'wax', low + Vector((0, 0, .004)), 'law', axis=(0, 0, 1), n=28, shape=lambda a, q: 1 + .05 * math.sin(3 * a + 1) + .03 * math.sin(7 * a))


def light():
    for x, y, lean in ((-.195, .470, .5), (-.065, .445, -.3), (.070, .455, .35), (.200, .480, -.55)):
        ax = Vector((math.sin(lean), math.cos(lean), .1)); c = Vector((x, y, -.045)); spin([(0, -.040), (.022, -.036), (.036, -.020), (.040, 0), (.034, .020), (.022, .038), (.0155, .052)], 'light', c, 'body', axis=tuple(ax), n=20, glow='voice', smooth=180); spin([(.0165, .048), (.0172, .052), (.0160, .057), (.0172, .062), (.0160, .067), (.0172, .072), (.0100, .080), (0, .082)], 'brass', c, 'body', axis=tuple(ax), n=16)


def tag():
    x, y, z = BONES['tag'][0]; tube([(.055, .868, -.030), (x, .866, -.095), (x, y, z - .001), (x + .002, .800, z - .003)], .0024, 'cord', 'tag', n=6, each=5); c = (x + .002, .765, z - .005); box(c, (.112, .0616, .0030), 'enamel', 'tag', axis=(0, 0, -1), by_=.0008, art=print_on('guest', c, (.112, .0616), (0, 0, -1))); spin([(.0052, -.003), (.0066, 0), (.0052, .003)], 'brass', (x + .002, .800, z - .005), 'tag', axis=(0, 0, 1), n=14)


def make(): joints(); case(); legs(); eyes(); tie(); papers(); light(); tag()
VIEWS = (('vorn', (.75, 1.15, 1.75), (0, .48, 0), 50), ('hinten', (-.9, 1.15, -1.6), (0, .48, 0), 50), ('offen', (.25, 1.25, 1.35), (0, .58, 0), 50))
BURNS = tuple(((x, y, -.045), .036, .036, 9) for x, y in ((-.195, .470), (-.065, .445), (.070, .455), (.200, .480)))
SHARE = dict(back=1.0, lid=1.0, grip=.9, cloth=1.0, shoe=1.3, paper=1.1, silk=.8, wax=.8, brass=.8, dark=.6, hide=.9, enamel=1.7, cord=.4)
FAR = 3600
def CLOSE(p): return 1.35 if p[1] > .86 and p[2] > .0 else 1.0
