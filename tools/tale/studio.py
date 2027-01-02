"""
The studio of the news that floats above Potsdamer Platz: a deck of steel with four rings that hold it in the air, a round of glass that is open to the front, a roof with the lamps, the
frame of the large wall of lamps. What stands in it is newsdesk.py. Viewers are at +z, y = 0 is its floor.
"""
from craft import *

SIZE = 2048
A, B, TOP = 6.5, 4.9, 4.05          # half its width and its depth, and the height of its ceiling
OPEN = math.radians(33)             # how far to each side it is open in front
WALL = dict(r=7.0, z=3.35, half=math.radians(30.5), low=.42, high=3.62)   # the wall of lamps is a piece of a cylinder that the desk is the middle of
ring = lambda a, k=1.0, y=0.0: (A * k * math.sin(a), y, B * k * math.cos(a))


def clean(hue, rough, metal=0.0, grime=.5):
    """Painted or anodised metal that is looked after: a little dull where hands are, a little dirt in the seams."""
    def make():
        e, d, f = edges(.004), hollow(.03), noise(26, 6, .7); c = mix(hue, tuple(v * .72 for v in hue), ramp(f, .42, .72) * grime); c = mix(c, tuple(min(1, v * 1.5 + .05) for v in hue), e * .5); return mix(c, (.012, .012, .014), min_(.75, d * 1.1)), min_(.9, rough + ramp(f, .4, .75) * .12 * grime + d * .2), metal, noise(420, 2) * .00002
    return make
CLEAN = dict(hull=clean((.44, .47, .53), .30, .25), night=clean((.022, .025, .033), .24, .3), deck=clean((.030, .034, .046), .12, 0.0, .3), silver=clean((.62, .64, .68), .22, 1.0, .35), gloss=clean((.012, .013, .018), .09, 0.0, .2))


def joints(): bones(body=((0, 0, 0), None))


def loop(profile, mat, n=96, **k):
    """Around the whole deck; `profile`: how far out, as a share of it, and how high. In eight pieces, or its strips would be longer than the sheet has room for."""
    wide = sum(math.hypot((a[0] - b[0]) * 5.7, a[1] - b[1]) for a, b in zip(profile, profile[1:]))
    for i in range(8): sheet(lambda u, v, i=i: ring(TAU * (i + u) / 8, *profile[min(len(profile) - 1, round(v * (len(profile) - 1)))]), mat, 'body', n=(n // 8, len(profile) - 1), size=(4.5, wide), **k)
def rail(k, y, r, mat='silver', a0=0.0, a1=TAU, n=96, sides=10, **kw):
    full = a1 - a0 > TAU - .01; pts = [ring(a0 + (a1 - a0) * i / n, k, y) for i in range(n + 1)]
    for i in range(0, n, 12): tube(pts[i:i + 13], r, mat, 'body', n=sides, each=1, caps=not full and n <= 12, **kw)


def deck():
    sheet(lambda u, v: ring(TAU * u, v * .972, 0), 'deck', 'body', n=(72, 7), closed=True, size=(6, 5))
    loop([(.970, 0), (.972, .030), (.990, .034), (1.006, .020), (1.010, -.020), (1.010, -.060)], 'silver', smooth=50)
    # a groove all around, for the band of lamps that says what is new
    loop([(1.010, -.060), (.992, -.062), (.992, -.478), (1.010, -.480)], 'gloss', smooth=20); loop([(1.010, -.480), (1.012, -.500), (1.006, -.560), (.992, -.592)], 'silver', smooth=50)
    loop([(.992, -.592), (.976, -.600), (.974, -.622), (.958, -.630)], 'light', glow='lampA', smooth=50)
    loop([(.958, -.630), (.900, -.690), (.780, -.800), (.600, -.915), (.400, -.985), (.200, -1.020), (.060, -1.030)], 'hull', smooth=60); loop([(.066, -1.020), (.064, -1.075), (.040, -1.090), (.004, -1.092)], 'night', n=40)
    # seams of its plates, and a hatch that nobody has the key to
    for i in range(20): tube([ring(TAU * i / 20, k, y - .004) for k, y in ((.948, -.640), (.780, -.800), (.600, -.915), (.400, -.985), (.215, -1.018))], .010, 'night', 'body', n=6, each=3)
    for k, y in ((.690, -.860), (.395, -.988)): rail(k, y, .012, 'night', sides=6)
    studs([ring(TAU * (i + .5) / 20 + d, .935, -.655) for i in range(20) for d in (-.10, .10)], .016, 'silver', 'body', axis=(0, -1, 0))


def hover():
    """What holds it: a ring on each corner that glows below."""
    for i in range(4):
        a = math.radians(45 + 90 * i); x, _, z = ring(a, .76); y = -.98
        spin([(.50, .10), (.56, .07), (.60, -.02), (.60, -.20), (.56, -.27), (.50, -.28), (.45, -.24), (.44, -.05), (.47, .07), (.50, .10)], 'hull', (x, y, z), 'body', n=40, smooth=45); spin([(.505, -.282), (.545, -.276), (.535, -.290), (.505, -.292)], 'light', (x, y, z), 'body', n=40, glow='lampB')
        spin([(.445, -.10), (.10, -.07), (0, -.07)], 'light', (x, y, z), 'body', n=36, glow='lampB'); spin([(0, -.16), (.06, -.155), (.10, -.12), (.10, .02), (0, .03)], 'silver', (x, y, z), 'body', n=24, smooth=50)
        for k in range(9): b = TAU * k / 9; s, c = math.sin(b), math.cos(b); sheet(lambda u, v, s=s, c=c, x=x, y=y, z=z: (x + s * (.09 + .36 * u) + c * .05 * (v - .5), y - .11 - .09 * v, z + c * (.09 + .36 * u) - s * .05 * (v - .5)), 'silver', 'body', n=(3, 1), t=.006)
        ix, _, iz = ring(a, .58); tube([(x - (x - ix) * .1, y + .02, z - (z - iz) * .1), ((x + ix) / 2, y + .10, (z + iz) / 2), (ix, -.90, iz)], .085, 'night', 'body', n=14, each=5)


def shell():
    # posts and panes, all around but for the front
    n = 11; way = [OPEN + (TAU - 2 * OPEN) * i / n for i in range(n + 1)]
    for a in way: x, _, z = ring(a, .955); tube([(x, .03, z), (x, TOP, z)], .045, 'silver', 'body', n=16, each=1, caps=False); spin([(.045, 0), (.085, .004), (.088, .030), (.060, .050), (.046, .052)], 'night', (x, .0, z), 'body', n=20); spin([(.045, 0), (.085, -.004), (.088, -.030), (.046, -.052)], 'night', (x, TOP, z), 'body', n=20)
    for a, b in zip(way, way[1:]):
        a, b = a + .012, b - .012; sheet(lambda u, v, a=a, b=b: ring(a + (b - a) * u, .955, .10 + (TOP - .14) * v), 'pane', 'body', n=(6, 1), glow='pane')
        for y in (.085, TOP - .035): rail(.955, y, .020, 'night', a, b, n=6, sides=8)
    # a rail to lean on, if anybody had the time
    rail(.930, 1.02, .018, 'silver', OPEN + .02, TAU - OPEN - .02, n=72)
    for a in way[:1] + way[-1:]:
        x, _, z = ring(a, .955); s = 1 if x > 0 else -1; box((x - s * .10, TOP / 2, z + .045), (.07, TOP - .16, .05), 'night', 'body', by_=.008, seg=2); box((x - s * .10, TOP / 2, z + .074), (.022, TOP - .42, .008), 'light', 'body', by_=0, glow='lampB')


def roof():
    loop([(.935, TOP), (1.020, TOP + .005), (1.040, TOP + .030), (1.044, TOP + .130), (1.030, TOP + .160)], 'silver', smooth=50); loop([(1.030, TOP + .160), (1.020, TOP + .172), (1.018, TOP + .196), (1.004, TOP + .204)], 'light', glow='lampA', smooth=50)
    loop([(1.004, TOP + .204), (.930, TOP + .330), (.760, TOP + .470), (.500, TOP + .570), (.240, TOP + .610), (.004, TOP + .618)], 'hull', smooth=60)
    for i in range(16): tube([ring(TAU * i / 16, k, y + .004) for k, y in ((.985, TOP + .236), (.930, TOP + .330), (.760, TOP + .470), (.500, TOP + .570), (.240, TOP + .610))], .009, 'night', 'body', n=6, each=3)
    # its ceiling: black, with two rings of light in it
    loop([(.938, TOP - .002), (.800, TOP - .004), (.798, TOP + .050), (.742, TOP + .050), (.740, TOP - .004)], 'night', smooth=20); sheet(lambda u, v: ring(TAU * u, .740 * (1 - v) + .004, TOP - .004), 'night', 'body', n=(64, 5), closed=True, size=(5, 4)); loop([(.794, TOP + .030), (.770, TOP + .022), (.746, TOP + .030)], 'light', glow='lampA', smooth=60)
    # aerials, and the dish that hears everything
    for x, z, h in ((-2.2, -1.2, 1.7), (-1.85, -1.35, 1.15), (2.4, -1.0, 1.4)): spin([(.05, 0), (.05, .08), (.018, .12), (.012, h * .6), (.006, h), (0, h)], 'silver', (x, TOP + .50, z), 'body', n=12); spin([(.020, 0), (.026, .02), (.020, .05), (0, .055)], 'light', (x, TOP + .50 + h, z), 'body', n=12, glow='red')
    d = (.35, .80, -.45); spin([(0, 0), (.20, .02), (.42, .10), (.60, .24), (.62, .25), (.60, .225), (.42, .075), (.20, -.005), (0, -.02)], 'hull', (.9, TOP + 1.05, -1.3), 'body', axis=d, n=36, smooth=60); tube([(.9, TOP + .56, -1.3), (.9, TOP + 1.04, -1.3)], .055, 'silver', 'body', n=14, each=1); u = Vector(d).normalized()
    for k in range(3): r, up_, q = frame(d)[1], frame(d)[2], TAU * k / 3; p = Vector((.9, TOP + 1.05, -1.3)); tube([tuple(p + u * .22 + (r * math.cos(q) + up_ * math.sin(q)) * .55), tuple(p + u * .62)], .010, 'silver', 'body', n=6, each=1)
    spin([(0, -.05), (.05, -.05), (.06, .03), (0, .05)], 'night', tuple(Vector((.9, TOP + 1.05, -1.3)) + u * .62), 'body', axis=d, n=16)


SPOTS = [(-2.9, .9), (-1.75, 1.75), (-.6, 2.15), (.6, 2.15), (1.75, 1.75), (2.9, .9), (-2.35, -1.5), (2.35, -1.5)]
def lamps():
    """A truss below the ceiling, and eight lamps with doors that all look at the one who talks."""
    k0, y, h = .50, TOP - .42, .17
    for k, yy in ((k0 - .024, y), (k0 + .024, y), (k0, y + h)): rail(k, yy, .021, 'silver', n=72)
    for i in range(36):
        a, b = TAU * i / 36, TAU * (i + .5) / 36
        for k in (k0 - .024, k0 + .024): tube([ring(a, k, y), ring(b, k0, y + h), ring(a + TAU / 36, k, y)], .009, 'silver', 'body', n=6, each=1)
    for i in range(6): a = TAU * (i + .25) / 6; x, _, z = ring(a, k0); tube([(x, y + h, z), (x, TOP, z)], .010, 'night', 'body', n=8, each=1); spin([(.05, 0), (.05, -.02), (0, -.02)], 'night', (x, TOP, z), 'body', n=14)
    for x, z in SPOTS:
        at = Vector((x, y - .30, z)); aim = (Vector((0, 1.45, -1.0)) if z > 0 else Vector((0, 1.7, -1.1))) - at; d, r, u = frame(tuple(aim)); q = lambda a, b, c: tuple(at + r * a + u * b + d * c)
        # its yoke and its clamp
        for s in (1, -1): tube([q(s * .165, 0, -.03), (at.x + r.x * s * .165, at.y + .17, at.z + r.z * s * .165), (at.x + r.x * s * .10, at.y + .215, at.z + r.z * s * .10), (at.x, at.y + .22, at.z)], .012, 'night', 'body', n=8, each=3); spin([(0, 0), (.032, 0), (.034, .020), (.022, .030), (0, .030)], 'silver', q(s * .158, 0, -.03), 'body', axis=tuple(r * s), n=16)
        tube([(at.x, at.y + .215, at.z), (at.x, y, at.z)], .016, 'silver', 'body', n=10, each=1); box((at.x, y, at.z), (.07, .07, .07), 'night', 'body', by_=.008, seg=2)
        spin([(0, -.235), (.070, -.230), (.105, -.200), (.112, -.150), (.112, -.140), (.128, -.136), (.128, -.126), (.112, -.122), (.112, -.108), (.128, -.104), (.128, -.094), (.112, -.090), (.112, -.076), (.128, -.072), (.128, -.062), (.112, -.058), (.140, -.020), (.150, .0), (.150, .105), (.158, .110), (.158, .130), (.138, .130), (.134, .100)], 'night', tuple(at), 'body', axis=tuple(d), n=32, smooth=35)
        spin([(.136, .098), (.120, .112), (.070, .124), (0, .128)], 'light', tuple(at), 'body', axis=tuple(d), n=28, glow='lampA')
        for s, across, wide in ((1, r, u), (-1, r, u), (1, u, r), (-1, u, r)): sheet(lambda a, b, s=s, across=across, wide=wide: tuple(at + d * (.128 + .175 * b * .86) + across * s * (.140 + .175 * b * .50) + wide * (a - .5) * (.25 + .12 * b)), 'night', 'body', n=(1, 1), t=.004)


def wall():
    w = WALL; on = lambda a, r=0.0, y=0.0: ((w['r'] + r) * math.sin(a), y, w['z'] - (w['r'] + r) * math.cos(a)); lo, hi, half = w['low'], w['high'], w['half']
    sheet(lambda u, v: on(-half + 2 * half * u, .045, lo + (hi - lo) * v), 'gloss', 'body', n=(28, 1), size=(7.5, 3.2)); sheet(lambda u, v: on(-half + 2 * half * u, .26, lo - .06 + (hi - lo + .12) * v), 'night', 'body', n=(28, 2), size=(7.5, 3.3), t=.02)
    for y in (lo - .035, hi + .035): sheet(lambda u, v, y=y: on(-half - .012 + (2 * half + .024) * u, -.030 + .31 * v, y - .030), 'silver', 'body', n=(28, 1), t=.060, edge=.006)
    for s in (1, -1): a = s * (half + .006); x, _, z = on(a, .115); box((x, (lo + hi) / 2, z), (.055, hi - lo + .13, .31), 'silver', 'body', by_=.008, seg=2, axis=(-math.sin(a), 0, math.cos(a)))
    # what it stands on, with a line of light
    sheet(lambda u, v: on(-half + 2 * half * u, .02 + .18 * v, 0 if v < .5 else 0), 'night', 'body', n=(28, 1)); sheet(lambda u, v: on(-half + 2 * half * u, .0 + .05 * v, .335 * v), 'night', 'body', n=(28, 1), size=(7.5, .34)); sheet(lambda u, v: on(-half + .03 + (2 * half - .06) * u, -.004 + .004 * v, .050 + .020 * v), 'light', 'body', n=(28, 1), glow='lampB')
    # its back, where all the cables are
    for i in range(9): a = -half + .06 + (2 * half - .12) * i / 8; x, _, z = on(a, .31); box((x, (lo + hi) / 2, z), (.05, hi - lo, .05), 'silver', 'body', by_=.004, axis=(math.sin(a), 0, -math.cos(a)))
    for i in range(12): a = -half + .12 + (2 * half - .24) * i / 11; x, _, z = on(a, .32 + .03 * (i % 3)); b = a + .05 * (-1) ** i; p = on(b, .36); tube([(x, hi - .15, z), (x, 2.6 - .1 * (i % 4), z), (p[0], 1.5, p[2]), (p[0], .02, p[2])], .014, 'cable', 'body', n=7, each=5)
    for i, y in ((1, 1.2), (3, 2.4), (5, .9), (6, 2.1)): a = -half + .06 + (2 * half - .12) * (i + .5) / 8; x, _, z = on(a, .33); box((x, y, z), (.42, .30, .10), 'hull', 'body', by_=.012, seg=2, axis=(math.sin(a), 0, -math.cos(a)))


def make():
    for k, f in CLEAN.items(): stuff(k, f, prints='')
    joints(); deck(); hover(); shell(); roof(); lamps(); wall()
VIEWS = (('vorn', (0, 2.0, 9.6), (0, 1.9, 0), 26), ('unten', (5.0, -12.0, 17.0), (0, 1.0, 0), 40), ('hinten', (-7.5, 5.5, -11.5), (0, 1.5, 0), 34), ('decke', (1.2, 1.1, 1.0), (-.6, 3.8, -.9), 22))
BURNS = tuple(((x, TOP - .86, z), .11, .11, 16) for x, z in SPOTS) + tuple((ring(TAU * i / 14, .77, TOP - .03), .09, .03, 7) for i in range(14))
SHARE = dict(deck=.5, hull=.34, night=.5, silver=.62, gloss=.3, light=.1, cable=.25, pane=.1)
FAR = 15000
def CLOSE(p): return 1.0 if p[1] > -.1 and p[1] < 2.2 else .8
