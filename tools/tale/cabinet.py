"""The power cabinet of a whole city: riveted cast iron from 1885 with a roof of green copper, a network node that somebody has screwed on since, and doors with dents from the inside. y = 0 is the pavement. The small breakers inside are a model from elsewhere, see ASSET_REGISTER.md."""
from craft import *

SIZE, LIDS = 2048, ('doorL', 'doorR')
SOCKET, LOADED = (0, .78, -.395), Path(__file__).resolve().parents[3] / 'roh-amt'
DENTS = {1: ((.50, 1.10, .034, .085), (.26, .84, .026, .07), (.66, .98, .018, .09)), -1: ((.30, 1.16, .040, .08), (.55, .92, .022, .075), (.66, .74, .020, .07))}


def joints(): bones(body=((0, 0, 0), None), doorL=((.90, .14, .44), None), doorR=((-.90, .14, .44), None))


def arch(z): return 2.165 + .215 * max(0, 1 - ((z - .02) / .60) ** 2) ** .62


def house():
    t = dict(twin=True); box((0, .055, -.01), (2.10, .11, 1.06), 'terrazzo', 'body', by_=.014, seg=2); box((0, .135, -.01), (1.98, .05, .98), 'iron', 'body', by_=.010)
    box((.925, 1.13, -.01), (.036, 1.95, .86), 'iron', 'body', by_=.004, **t); box((0, 1.13, -.445), (1.86, 1.95, .03), 'iron', 'body', by_=.004)
    # the walls are plates with flat bars over their joints, held by rivets
    for z in (-.40, .0, .385): box((.950, 1.13, z), (.014, 1.94, .062), 'iron', 'body', by_=.003, **t); studs([(.957, .22 + i * .152, z + q) for i in range(13) for q in (-.016, .016)], .0085, 'iron', 'body', axis=(1, 0, 0), **t)
    for y in (.19, 2.07): box((.950, y, -.01), (.016, .060, .84), 'iron', 'body', by_=.003, **t); studs([(.958, y, -.34 + i * .083) for i in range(9)], .0085, 'iron', 'body', axis=(1, 0, 0), **t)
    for x in (-.5, 0, .5): box((x, 1.13, -.464), (.062, 1.94, .012), 'iron', 'body', by_=.003)
    # columns at the corners, as they stood before every bank then
    spin([(.060, .0), (.062, .035), (.050, .050), (.046, .065), (.054, .080), (.044, .096), (.041, .14), (.038, 1.72), (.044, 1.735), (.040, 1.755), (.052, 1.79), (.062, 1.82), (.062, 1.85), (.050, 1.86)], 'iron', (.955, .16, .445), 'body', n=32, shape=lambda a, y: 1 - (.085 * abs(math.sin(6 * a)) ** .6 if .12 < y < 1.73 else 0), smooth=50, **t)
    for y in (2.060, .190): box((0, y, .405), (1.84, .060, .10), 'iron', 'body', by_=.006)
    p = (0, 2.062, .4585); box(p, (.70, .050, .008), 'brass', 'body', by_=.002, art=print_on('lit', p, (.66, .047))); studs([(s * .335, 2.062, .463) for s in (1, -1)], .006, 'steel', 'body')
    # cornice, and a copper roof that went green long ago
    for y, o, h in ((2.108, .012, .030), (2.138, .036, .030), (2.160, .058, .020)): box((0, y, .005), (1.96 + 2 * o, h, .95 + 2 * o), 'iron', 'body', by_=.008, seg=2)
    hull = lambda u, v: ((u - .5) * 2.14, arch(-.575 + 1.19 * v), -.575 + 1.19 * v); sheet(hull, 'verdigris', 'body', n=(2, 22), t=.010, edge=.002, smooth=60, size=(2.14, 1.4))
    for i in range(7): x = -1.04 + i * 2.08 / 6; tube([(x, arch(-.56 + 1.16 * k / 12) + .008, -.56 + 1.16 * k / 12) for k in range(13)], .011, 'verdigris', 'body', n=6, each=1, flat=1.5)
    sheet(lambda u, v: (1.035, 2.165 + v * (arch(-.555 + 1.15 * u) - 2.170), -.555 + 1.15 * u), 'verdigris', 'body', n=(20, 1), t=.008, **t); spin([(.0, -.004), (.070, -.002), (.078, .006), (.060, .014)], 'verdigris', (1.041, 2.245, .02), 'body', axis=(1, 0, 0), n=24, **t); spin([(.056, 0), (.056, .008), (0, .008)], 'black', (1.042, 2.245, .02), 'body', axis=(1, 0, 0), n=20, **t)
    tube([(-1.07, 2.152, .615), (1.07, 2.152, .615)], .018, 'verdigris', 'body', n=10, each=1)
    # what leaves the city this way: two insulators, a cable, and a lamp that nobody has looked at for years
    for s in (1, -1): insulator((s * .58, arch(.02) + .012, .02), .215, .066, 'body')
    top = arch(.02) + .012 + .25; tube([(.58, top, .02), (.40, top + .10, .03), (.10, top + .02, .02), (-.25, top + .09, .0), (-.58, top, .02)], .015, 'cable', 'body', n=8, each=6); tube([(.58, top, .02), (.72, top + .03, -.16), (.74, top - .22, -.50), (.70, 1.7, -.52), (.70, .05, -.52)], .015, 'cable', 'body', n=8, each=6)
    spin([(.050, 0), (.052, .012), (.030, .020), (.022, .050), (.034, .058), (.034, .070), (0, .070)], 'brass', (0, arch(.02) + .004, .02), 'body', n=20); spin([(.024, 0), (.026, .03), (.018, .058), (0, .068)], 'light', (0, arch(.02) + .072, .02), 'body', n=14, glow='red', smooth=180)
    for i in range(4): a = TAU * (i + .5) / 4; tube([(.034 * math.cos(a), arch(.02) + .066, .02 + .034 * math.sin(a)), (.036 * math.cos(a), arch(.02) + .12, .02 + .036 * math.sin(a)), (.0, arch(.02) + .155, .02)], .0032, 'steel', 'body', n=5, each=3)


def node_():
    """What has been screwed on since: the network. It hums, and it is the newest thing here."""
    x, y, z = 1.030, 1.28, -.02; box((x, y, z), (.130, .62, .40), 'dark', 'body', by_=.010, seg=2)
    for i in range(9): box((x + .072, y + .10 + i * .020, z), (.022, .008, .34), 'steel', 'body', by_=.001)
    p = (x + .0665, y - .155, z); box(p, (.300, .130, .004), 'shield', 'body', axis=(1, 0, 0), by_=0, art=print_on('knot', p, (.300, .130), axis=(1, 0, 0)))
    for i, k in enumerate((.9, .55, .75, .35)): box((x + .0665, y + .016 - i * .020, z + .12 - k * .11), (k * .22, .007, .004), 'light', 'body', axis=(1, 0, 0), by_=0, glow='cyan')
    box((x, y, z + .2015), (.016, .52, .004), 'light', 'body', by_=0, glow='cyan'); studs([(x + .066, y + a * .29, z + b * .18) for a in (1, -1) for b in (1, -1)], .008, 'steel', 'body', axis=(1, 0, 0))
    for i, (m, q) in enumerate((('cable', .018), ('light', .009), ('rubber', .014), ('light', .009))): a = z - .12 + i * .075; tube([(x, y - .30, a), (x + .01, y - .48, a), (x - .03, .62, a + .02), (x - .018, .30, a), (x + .02 + .03 * i, .02, a + .04)], q, m, 'body', n=8, each=5, **(dict(glow='cyan') if m == 'light' else {}))
    for yy in (.80, .42): box((.972, yy, z), (.016, .030, .33), 'steel', 'body', by_=.003)
    tube([(x, y + .30, .10), (x + .01, 2.0, .12), (x + .07, 2.3, .10)], .010, 'rubber', 'body', n=7, each=5); tube([(x + .07, 2.28, .10), (x + .072, 2.66, .10)], .0055, 'steel', 'body', n=6, each=1); spin([(0, -.012), (.011, 0), (0, .012)], 'light', (x + .072, 2.668, .10), 'body', n=8, glow='red')
    # and on the other side what was there before: gas pipes, and the sign of the office
    for z_, r in ((-.26, .030), (-.16, .022)):
        tube([(-1.00, .03, z_), (-1.00, 2.09, z_)], r, 'iron', 'body', n=14, each=1)
        for yy in (.45, 1.25, 1.95): spin([(r + .012, -.028), (r + .016, -.020), (r + .016, .020), (r + .012, .028)], 'dark', (-1.00, yy, z_), 'body', n=14); box((-.972, yy, z_), (.040, .034, .030), 'dark', 'body', by_=.003)
    p = (-.9585, 1.62, .195); box(p, (.300, .0528, .006), 'enamel', 'body', axis=(-1, 0, 0), by_=.001, art=print_on('office', p, (.300, .0528), axis=(-1, 0, 0)))


def door():
    t = dict(twin=True); x0, x1, y0, y1, z = .012, .892, .235, 2.022, .452; b = 'doorL'
    for s in (1, -1):
        # she did not want to wait any longer
        def plate(u, v): x, y = x0 + (x1 - x0) * u, y0 + (y1 - y0) * v; edge = min(1, 9 * min(u, 1 - u)) * min(1, 9 * min(v, 1 - v)); return s * x, y, z + edge * sum(h * math.exp(-((x - a) ** 2 + (y - c) ** 2) / r ** 2) for a, c, h, r in DENTS[s])
        sheet(plate, 'iron', b if s > 0 else 'doorR', n=(20, 42), t=.012, smooth=70, size=(x1 - x0, y1 - y0))
    for x in (x0 + .030, x1 - .030): box((x, (y0 + y1) / 2, z + .009), (.060, y1 - y0, .012), 'iron', b, by_=.003, **t)
    for y in (y0 + .030, 1.345, y1 - .030): box(((x0 + x1) / 2, y, z + .009), (x1 - x0 - .12, .060, .012), 'iron', b, by_=.003, **t)
    studs([(x, y0 + .03 + i * .1439, z + .015) for x in (x0 + .030, x1 - .030) for i in range(13)] + [(x0 + .15 + i * .116, y, z + .015) for y in (y0 + .030, 1.345, y1 - .030) for i in range(6)], .0095, 'iron', b, **t)
    # slits at the bottom; something glows behind them
    c = ((x0 + x1) / 2, .485); box((*c, z + .004), (.60, .30, .006), 'black', b, by_=0, **t); rim((*c, z + .012), .60, .30, .022, .020, 'iron', b, by_=.004, **t)
    for i in range(7): y = .365 + i * .040; box((c[0], y - .006, z + .0085), (.57, .012, .003), 'light', b, by_=0, glow='lampA', **t); box((c[0], y + .010, z + .020), (.60, .034, .005), 'iron', b, axis=(0, -.75, 1), by_=.001, **t)
    # frames for the signs, which the game writes in the language of whoever reads them
    for s, w in ((1, .66), (-1, .46)): q = b if s > 0 else 'doorR'; k = (s * c[0], 1.680, z + .010); box((k[0], k[1], z + .0045), (w + .03, .45, .008), 'dark', q, by_=.001); rim(k, w, .42, .016, .020, 'brass', q, by_=.003); studs([(k[0] + a * (w / 2 + .008), 1.680 + e * .218, z + .020) for a in (1, -1) for e in (1, -1)], .0055, 'steel', q)
    # hinges, bolts that lock up and down, and a handle
    for y in (.42, 1.13, 1.84): spin([(0, -.084), (.014, -.082), (.021, -.074), (.021, -.004), (.018, -.002), (.018, .002), (.021, .004), (.021, .074), (.014, .082), (0, .084)], 'steel', (.902, y, .470), b, n=14, **t); box((.800, y, z + .019), (.190, .046, .010), 'dark', b, by_=.003, **t); studs([(.735, y, z + .024), (.800, y, z + .024), (.865, y, z + .024)], .008, 'steel', b, **t)
    tube([(.100, .27, z + .034), (.100, 1.99, z + .034)], .0105, 'steel', b, n=10, each=1, **t)
    for y in (.33, .78, 1.345, 1.93): box((.100, y, z + .030), (.052, .030, .036), 'brass', b, by_=.004, **t)
    spin([(.046, 0), (.048, .008), (.036, .014), (.020, .018), (.018, .034), (0, .036)], 'brass', (.100, 1.080, z + .014), b, axis=(0, 0, 1), n=22, **t); tube([(.100, 1.080, z + .044), (.100, .985, z + .060), (.100, .925, z + .058)], lambda f: .012 + .006 * f, 'brass', b, n=12, each=5, **t); spin([(0, -.020), (.017, -.010), (.019, 0), (.015, .014), (0, .019)], 'brass', (.100, .915, z + .058), b, n=14, smooth=180, **t)
    # a lock that has held nobody
    tube([(.030, 1.175, z + .030), (.030, 1.222, z + .034), (.000, 1.245, z + .036), (-.030, 1.222, z + .034), (-.030, 1.175, z + .030)], .0075, 'steel', b, n=8, each=5); box((0, 1.130, z + .032), (.088, .092, .030), 'brass', b, by_=.008, seg=2); spin([(.012, 0), (.012, .003), (0, .003)], 'black', (0, 1.126, z + .046), b, axis=(0, 0, 1), n=12)
    # inside: a plan of everything that can be switched off
    p = (.46, 1.62, z - .0155); box(p, (.44, .33, .002), 'paper', b, axis=(0, 0, -1), by_=0, art=print_on('service', p, (.44, .33), axis=(0, 0, -1)))
    for y in (.60, 1.30): box((c[0], y, z - .020), (.80, .045, .014), 'iron', b, by_=.003, **t)


def inside():
    g, back = SOCKET, -.400; box((0, 1.115, -.415), (1.72, 1.86, .026), 'slate', 'body', by_=.004)
    studs([(x, y, back) for x in (-.82, 0, .82) for y in (.25, 1.99)], .016, 'brass', 'body', n=12)
    # the place from which she has unscrewed herself
    spin([(.335, .0), (.345, .012), (.338, .045), (.300, .070), (.252, .078), (.236, .070), (.232, .020)], 'glaze', g, 'body', axis=(0, 0, 1), n=56, shape=lambda a, y: 1 + .010 * math.cos(24 * a) * (y < .05), smooth=60)
    thread = [(.226, .0)] + [(.226 - (.011 if i % 2 else 0), .006 + i * .0085) for i in range(15)] + [(.220, .136), (.214, .136)]; spin(thread, 'brass', g, 'body', axis=(0, 0, 1), n=48, smooth=50); spin([(r - .004, a) for r, a in reversed(thread[1:-1])], 'brass', g, 'body', axis=(0, 0, 1), n=48, smooth=50, turn=True)
    spin([(.210, .002), (.0, .002)], 'black', g, 'body', axis=(0, 0, 1), n=40); spin([(.090, .002), (.092, .012), (.060, .020), (.034, .040), (.030, .046), (0, .048)], 'copper', g, 'body', axis=(0, 0, 1), n=28); spin([(.148, .004), (.152, .010), (.146, .016)], 'light', g, 'body', axis=(0, 0, 1), n=44, glow='lampA')
    for i in range(4): a = TAU * (i + .5) / 4; rivet((g[0] + .292 * math.cos(a), g[1] + .292 * math.sin(a), g[2] + .072), .016, 'steel', 'body', hexa=True)
    # torn off on both sides
    for s in (1, -1):
        end = Vector((s * .40, .66, -.30)); tube([(.445 if s > 0 else -.775, 2.03, -.36), (.445 if s > 0 else -.765, 1.42, -.35), (s * .50, 1.06, -.34), (s * .50, .80, -.31), end], .024, 'cable', 'body', n=12, each=6); spin([(.026, -.05), (.029, -.04), (.029, .0), (.024, .006)], 'brass', end, 'body', axis=(-s * .5, -.9, .12), n=14)
        for i in range(7): a = TAU * i / 7; d = Vector((-s * .030 + .020 * math.cos(a), -.060 - .020 * random.random(), .010 + .020 * math.sin(a))); tube([end, end + d * .6, end + d + Vector((.016 * math.cos(a), 0, .016 * math.sin(a)))], .0034, 'copper', 'body', n=5, each=2)
    # two rows of small ones that have stayed; each of them keeps somebody important alight
    for row, (y, tags) in enumerate(((1.775, 'tagsA'), (1.470, 'tagsB'))):
        p = (-.16, y - .118, back + .006); box(p, (1.02, .0742, .008), 'enamel', 'body', by_=.001, art=print_on(tags, p, (1.02, .0742)))
        for i in range(6):
            x = -.585 + i * .17; box((x, y, back + .022), (.124, .142, .044), 'glaze', 'body', by_=.010, seg=2); spin([(.047, 0), (.050, .006), (.049, .046), (.043, .058), (.026, .061), (.024, .056)], 'glaze', (x, y, back + .044), 'body', axis=(0, 0, 1), n=24, shape=lambda a, q: 1 + (.035 * math.cos(12 * a) if .004 < q < .05 else 0), smooth=50)
            spin([(.051, 0), (.053, .003), (.051, .007)], 'brass', (x, y, back + .043), 'body', axis=(0, 0, 1), n=22); spin([(.022, .0), (.014, .004), (0, .005)], 'light', (x, y, back + .101), 'body', axis=(0, 0, 1), n=12, glow='lampB', smooth=180)
    # bars of copper, which have carried a city
    for i, x in enumerate((.560, .655, .750)):
        box((x, 1.12, back + .068), (.058, 1.66, .012), 'copper', 'body', by_=.002)
        for y in (.36, .98, 1.88): insulator((x, y, back), .052, .030, 'body', axis=(0, 0, 1), sheds=1)
        for y in (.44, .56, 1.20, 1.32, 1.70): rivet((x, y, back + .075), .013, 'brass', 'body', hexa=True)
        y = 1.20 - i * .0; box(((.28 + x) / 2, .58 + i * .20, back + .080), (x - .26, .040, .010), 'copper', 'body', by_=.002) if i < 2 else None
    # what somebody added in the year 2026
    found(LOADED / 'poly/power_box_01/power_box_01.gltf', 'breakers', (-.620, .470, back + .040), .505, 'body', 3600, only=('01_box',))
    for i in range(3): tube([(-.56 + i * .035, .47, back + .03), (-.55 + i * .04, .36, back + .05), (-.40 + i * .05, .20, back + .09), (-.1 + i * .1, .175, -.20 + i * .05)], .0085, 'light' if i == 1 else 'rubber', 'body', n=7, each=5, **(dict(glow='cyan') if i == 1 else {}))
    box((0, .166, -.02), (1.80, .014, .78), 'rubber', 'body', by_=.003)
    for i in range(5): tube([(.50 + (.16 + .012 * i) * math.cos(TAU * k / 16), .185 + .024 * i, -.02 + (.16 + .010 * i) * math.sin(TAU * k / 16)) for k in range(16)] + [(.50 + .16 + .012 * i, .185 + .024 * i, -.02)], .012, 'cable', 'body', n=7, each=1)


def make(): joints(); house(); node_(); door(); inside()
VIEWS = (('vorn', (1.5, 1.7, 3.3), (0, 1.25, 0), 38), ('tuer', (.35, 1.5, 1.7), (0, 1.25, .45), 40), ('seite', (3.2, 1.9, .9), (0, 1.3, 0), 40), ('offen', (.25, 1.35, 1.9), (0, 1.1, -.4), 30))
BURNS = ((SOCKET[:2] + (-.24,), .07, .07, 70), ((.45, .47, .500), .020, .020, 3), ((.30, .44, .500), .020, .020, 3), ((.60, .44, .500), .020, .020, 3), ((-.45, .47, .500), .020, .020, 3))
SHARE = dict(shield=1.3, iron=.9, terrazzo=.5, verdigris=.55, brass=1.3, enamel=1.9, slate=.7, glaze=1.0, copper=.9, steel=.9, dark=.8, rubber=.3, cable=.5, black=.25, paper=.9, breakers=1.5, light=.1)
FAR = 5000
def CLOSE(p): return .22 if p[2] < -.43 else .45 if p[1] < .1 else .6 if p[1] > 2.1 else 1.15 if p[2] > .44 else .9
