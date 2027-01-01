"""The main switch of a city, a hundred and forty years old: a board of slate in a frame of cast iron, blades of copper, gauges, a handle for two hands, and a machine beside it that has taken over since. y = 0 is the roof. The machine is a model from elsewhere, see ASSET_REGISTER.md."""
from craft import *
import json, sys

SIZE, LIDS = 2048, ('arm', 'needleV', 'needleH')
LOADED = Path(__file__).resolve().parents[3] / 'roh-amt'
PIVOT, FACE, ARM = (0, 1.06, .16), -.018, .44
DIALS = dict(needleV=(-.385, 1.50), needleH=(-.385, 1.20))


def joints(): bones(body=((0, 0, 0), None), arm=(PIVOT, None), **{k: ((x, y - .0265, .022), None) for k, (x, y) in DIALS.items()})


def house():
    t = dict(twin=True); box((0, .030, -.02), (1.50, .06, .92), 'terrazzo', 'body', by_=.010); box((0, .085, -.02), (1.36, .055, .78), 'iron', 'body', by_=.012, seg=2)
    for z in (-.34, .30): rivet((.60, .112, z), .020, 'steel', 'body', axis=(0, 1, 0), hexa=True, **t); rivet((.20, .112, z), .020, 'steel', 'body', axis=(0, 1, 0), hexa=True, **t)
    spin([(.085, 0), (.088, .03), (.070, .045), (.062, .070), (.074, .090), (.058, .112), (.050, .16), (.046, .80), (.054, .815), (.054, .845), (.046, .86), (.043, 1.60), (.050, 1.615), (.046, 1.635), (.060, 1.675), (.072, 1.70), (.072, 1.745), (.060, 1.755)], 'iron', (.620, .11, -.06), 'body', n=32, shape=lambda a, y: 1 - (.09 * abs(math.sin(6 * a)) ** .6 if .15 < y < 1.60 and not .80 < y < .87 else 0), smooth=50, **t)
    # scrolls that hold the columns at the foot
    tube([(.60, .62, .0), (.60, .44, .11), (.60, .24, .20), (.60, .125, .30)], lambda f: .018 + .010 * f, 'iron', 'body', n=10, each=5, **t); tube([(.60, .55, -.12), (.60, .36, -.21), (.60, .20, -.28), (.60, .125, -.36)], lambda f: .018 + .010 * f, 'iron', 'body', n=10, each=5, **t)
    # the board and what holds it
    box((0, 1.045, -.055), (1.10, 1.58, .070), 'slate', 'body', by_=.008, seg=2); rim((0, 1.045, FACE), 1.05, 1.53, .020, .012, 'brass', 'body', by_=.003)
    for y in (.34, 1.045, 1.75): box((.575, y, -.055), (.090, .070, .090), 'iron', 'body', by_=.008, **t); rivet((.505, y, FACE + .004), .015, 'brass', 'body', hexa=True, **t)
    for y in (.45, 1.55): box((0, y, -.105), (1.16, .060, .035), 'iron', 'body', by_=.006)
    # the head: where the letters run, and a lamp that shines down over the board
    box((0, 2.020, -.060), (1.400, .300, .150), 'iron', 'body', by_=.014, seg=2); box((0, 2.184, -.060), (1.46, .032, .210), 'iron', 'body', by_=.010, seg=2); box((0, 1.866, -.055), (1.44, .024, .190), 'iron', 'body', by_=.008, seg=2)
    box((0, 2.020, .016), (.980, .230, .010), 'black', 'body', by_=0); rim((0, 2.020, .024), .960, .212, .018, .026, 'brass', 'body', by_=.004); [spin([(.030, 0), (.030, .006), (.020, .012), (.010, .016), (0, .017)], 'brass', (s * .60, 2.020, .016), 'body', axis=(0, 0, 1), n=18) for s in (1, -1)]
    sheet(lambda u, v: (-.46 + .92 * u, 1.852 - .034 * v, .040 + .050 * math.sin(math.pi * .5 * (1 - v))), 'brass', 'body', n=(1, 7), t=.004, smooth=60); spin([(.010, -.43), (.011, -.425), (.011, .425), (.010, .43)], 'light', (0, 1.838, .046), 'body', axis=(1, 0, 0), n=10, glow='warm')
    # a crown: the sun, as they drew electricity then
    spin([(0, -.02), (.090, -.018), (.100, 0), (.090, .018), (.070, .026), (.060, .022), (0, .030)], 'brass', (0, 2.300, -.060), 'body', axis=(0, 0, 1), n=32)
    for i in range(11): a = math.pi * (i + .0) / 10; c, s = math.cos(a), math.sin(a); long_ = .20 if i % 2 else .155; spin([(.014, .100), (.011, .13), (.0, long_)], 'brass', (0, 2.300, -.060), 'body', axis=(c, s, 0), n=6, smooth=20)
    p = (0, .350, FACE + .006); box(p, (.480, .0535, .008), 'brass', 'body', by_=.002, art=print_on('lit', p, (.460, .0508))); studs([(s * .228, .350, FACE + .010) for s in (1, -1)], .005, 'steel', 'body')
    # two lamps under glass: red is by hand, green is by itself
    for s, g in ((-1, 'lampA'), (1, 'lampB')):
        c = (s * .500, 2.200, -.060); spin([(.066, 0), (.068, .010), (.050, .022), (.044, .034), (.050, .042), (.050, .052), (.040, .054), (0, .054)], 'brass', c, 'body', n=26); spin([(.020, .05), (.030, .075), (.032, .095), (.022, .118), (0, .126)], 'light', c, 'body', n=16, glow=g, smooth=180); spin([(.046, .052), (.049, .080), (.047, .110), (.036, .138), (.016, .154), (0, .157)], 'light', c, 'body', n=24, glow='pane', smooth=180)
        for i in range(5): a = TAU * i / 5; tube([(c[0] + .052 * math.cos(a), c[1] + .046, c[2] + .052 * math.sin(a)), (c[0] + .056 * math.cos(a), c[1] + .10, c[2] + .056 * math.sin(a)), (c[0] + .036 * math.cos(a), c[1] + .155, c[2] + .036 * math.sin(a)), (c[0], c[1] + .172, c[2])], .0034, 'steel', 'body', n=5, each=4)
    # the city hangs on these
    for s in (1, -1): insulator((s * .250, 2.200, -.060), .170, .050, 'body'); tube([(s * .250, 2.395, -.06), (s * .33, 2.45, -.14), (s * .37, 2.30, -.26), (s * .36, 1.60, -.24), (s * .33, .80, -.22), (s * .30, .11, -.24)], .018, 'cable', 'body', n=9, each=6)
    for i in range(4): x = -.14 + i * .095; tube([(x, .55, -.10), (x, .40, -.17), (x * 1.2, .20, -.24), (x * 2.2, .12, -.37), (x * 2.6, .015, -.60), (x * 2.8, .010, -.95)], .016 if i % 2 else .010, 'light' if i % 2 == 0 else 'cable', 'body', n=8, each=5, **(dict(glow='cyan') if i % 2 == 0 else {}))


def contacts():
    t = dict(twin=True); x = .170
    for y, deep in ((PIVOT[1] + ARM, .105), (PIVOT[1] - ARM, .180)):
        spin([(.064, 0), (.066, .008), (.056, .020), (.050, .030)], 'glaze', (x, y, FACE), 'body', axis=(0, 0, 1), n=26, **t); box((x, y, FACE + .042), (.074, .110, .034), 'copper', 'body', by_=.005, **t)
        for s in (1, -1): box((x + s * .0125, y, FACE + .050 + deep / 2), (.006, .088, deep), 'copper', 'body', by_=.002, **t); rivet((x + s * .026, y + .036 * s, FACE + .060), .010, 'brass', 'body', hexa=True, **t)
    # horns, on which the spark climbs up and tears
    tube([(x, PIVOT[1] + ARM + .050, .030), (x + .010, PIVOT[1] + ARM + .110, .060), (x + .040, PIVOT[1] + ARM + .165, .085), (x + .085, PIVOT[1] + ARM + .195, .095)], lambda f: .0085 - .003 * f, 'copper', 'body', n=8, each=5, **t)
    y = PIVOT[1]; spin([(.070, 0), (.072, .008), (.060, .022), (.054, .034)], 'glaze', (x, y, FACE), 'body', axis=(0, 0, 1), n=26, **t); box((x, y, FACE + .070), (.066, .100, .080), 'copper', 'body', by_=.005, **t)
    for s in (1, -1): box((x + s * .016, y, .150), (.010, .070, .120), 'copper', 'body', by_=.003, **t)
    spin([(0, -.046), (.014, -.044), (.018, -.038), (.018, -.028), (.009, -.026), (.009, .026), (.018, .028), (.018, .038), (.014, .044), (0, .046)], 'brass', (x, y, PIVOT[2]), 'body', axis=(1, 0, 0), n=14, **t)
    # cloth cables from the contacts behind the board
    for yy in (PIVOT[1] + ARM, PIVOT[1] - ARM): tube([(x + .035, yy - .02, FACE + .045), (x + .075, yy - .035, FACE + .035), (x + .095, yy - .06, FACE + .012), (x + .096, yy - .075, -.03)], .010, 'cord', 'body', n=8, each=4, **t)


def arm():
    t = dict(twin=True); x, (_, y, z) = .170, PIVOT; b = 'arm'
    box((x, y + .235, z), (.0105, .560, .046), 'copper', b, by_=.002, **t); box((x, y + .500, z), (.034, .070, .058), 'brass', b, by_=.005, **t); rivet((x + .017, y + .500, z), .012, 'steel', b, axis=(1, 0, 0), hexa=True, **t)
    spin([(.022, -.205), (.025, -.200), (.025, .200), (.022, .205)], 'bakelite', (0, y + .500, z), b, axis=(1, 0, 0), n=20); spin([(.034, .470), (.036, .480), (.036, .520), (.028, .532), (.020, .545), (.018, .640), (.024, .652), (.030, .664)], 'steel', (0, y, z), b, n=18)
    spin([(0, -.232), (.014, -.229), (.021, -.218), (.021, -.206), (.014, -.196)], 'brass', (0, y + .690, z), b, axis=(1, 0, 0), n=18, smooth=70); spin([(0, .232), (.014, .229), (.021, .218), (.021, .206), (.014, .196)], 'brass', (0, y + .690, z), b, axis=(1, 0, 0), n=18, smooth=70)
    spin([(.022, -.198), (.026, -.190), (.029, -.150), (.032, -.095), (.029, -.050), (.027, -.034), (.027, .034), (.029, .050), (.032, .095), (.029, .150), (.026, .190), (.022, .198)], 'lacquer', (0, y + .690, z), b, axis=(1, 0, 0), n=24, smooth=70); spin([(.033, -.030), (.035, -.026), (.035, .026), (.033, .030)], 'brass', (0, y + .690, z), b, axis=(1, 0, 0), n=22)


def gauges():
    for (name, (x, y)), what in zip(DIALS.items(), ('volt', 'hertz')):
        c = (x, y, FACE); spin([(.118, 0), (.122, .010), (.118, .030), (.108, .038), (.104, .034), (.104, .022)], 'brass', c, 'body', axis=(0, 0, 1), n=44); p = (x, y, FACE + .022); spin([(.105, .022), (0, .022)], 'shield', c, 'body', axis=(0, 0, 1), n=40, art=print_on(what, p, (.210, .210))); spin([(.104, .034), (.080, .041), (.045, .046), (0, .048)], 'light', c, 'body', axis=(0, 0, 1), n=32, glow='pane', smooth=180)
        q = (x, y - .0265, FACE + .031); spin([(.012, -.008), (.012, .003), (.006, .005), (0, .005)], 'dark', q, 'body', axis=(0, 0, 1), n=14); tube([(q[0], q[1] - .022, q[2]), (q[0], q[1] + .084, q[2])], lambda f: .0030 - .0018 * f, 'lacquer', name, n=5, each=1)
        studs([(x + .134 * math.cos(a), y + .134 * math.sin(a), FACE) for a in (.8, 2.34, 3.94, 5.48)], .007, 'steel', 'body')
    # frames for what the two places are called, a lock, and a card that nobody has filled in for long
    for y in (PIVOT[1] + ARM, PIVOT[1] - ARM): box((.395, y, FACE + .003), (.256, .078, .006), 'dark', 'body', by_=0); rim((.395, y, FACE + .006), .250, .072, .009, .010, 'brass', 'body', by_=.002)
    c = (.395, 1.235, FACE); spin([(.046, 0), (.048, .006), (.038, .012), (.030, .014), (.028, .026), (.018, .028), (0, .028)], 'brass', c, 'body', axis=(0, 0, 1), n=26); box((.395, 1.235, FACE + .029), (.005, .020, .003), 'black', 'body', by_=0); box((.395, 1.235, FACE + .044), (.006, .030, .036), 'steel', 'body', by_=.001); spin([(.018, -.003), (.021, 0), (.018, .003)], 'steel', (.395, 1.235, FACE + .074), 'body', axis=(1, 0, 0), n=16)
    p = (.395, .955, FACE + .004); box(p, (.200, .150, .002), 'paper', 'body', by_=0, art=print_on('service', p, (.200, .150))); studs([(.395, 1.020, FACE + .005)], .008, 'brass', 'body')
    p = (-.385, .860, FACE + .004); box(p, (.250, .104, .004), 'shield', 'body', by_=.001, art=print_on('knot', p, (.250, .104)))
    for i in range(4): x = -.475 + i * .060; spin([(.020, 0), (.022, .006), (.016, .010), (.014, .022), (.011, .024), (0, .024)], 'brass', (x, .680, FACE), 'body', axis=(0, 0, 1), n=16); spin([(.008, .024), (.008, .034), (0, .036)], 'light', (x, .680, FACE), 'body', axis=(0, 0, 1), n=10, glow='lampB' if i else 'lampA')


def machine():
    """It does the work now. Somebody has set it down on a bracket, and there it has stayed."""
    x, y = .955, .985; box((x - .02, y - .012, -.03), (.46, .022, .24), 'iron', 'body', by_=.004); tube([(.66, .72, -.06), (.72, .76, -.05), (.86, .90, -.04), (1.04, .965, -.03)], .013, 'iron', 'body', n=8, each=4)
    found(LOADED / 'poly/vintage_spacecraft_instrument/vintage_spacecraft_instrument.gltf', 'machine', (x, y, -.03), .430, 'body', 5200)
    # its own words nobody here could read: the office has glued plates over them, and a better knob
    spot = lambda px, py: (x + (px - 700) * .430 / 1400, y + .141 + (458.5 - py) * .430 / 1400, .0395)
    for i, (_, px, py, w, h) in enumerate(json.loads((Path(sys.argv[sys.argv.index('--') + 1]) / 'machine.json').read_text())): p = spot(px, py); size = (w * .430 / 1400, h * .430 / 1400); box(p, (*size, .0022), 'paper', 'body', by_=0, art=print_on(f'm{i}', p, size))
    spin([(.030, 0), (.031, .006), (.027, .012), (.026, .038), (.022, .042), (0, .043)], 'bakelite', spot(856, 662), 'body', axis=(0, 0, 1), n=40, shape=lambda a, q: 1 + (.04 * math.cos(10 * a) if .01 < q < .041 else 0), smooth=50); box(tuple(Vector(spot(856, 672)) + Vector((0, .008, .0435))), (.004, .020, .002), 'brass', 'body', by_=0)
    # when it runs, its scales fill
    for px, py, w, h in ((432, 126, 210, 30), (120, 540, 52, 160), (400, 791, 150, 24), (1120, 231, 90, 26), (1080, 613, 80, 26)): box(spot(px, py), (w * .430 / 1400, h * .430 / 1400, .002), 'light', 'body', by_=0, glow='lampB')
    for i, (m, q) in enumerate((('light', .007), ('cable', .010), ('rubber', .008))): tube([(x - .10 + i * .05, y + .10, -.13), (x - .12 + i * .04, y + .04, -.24), (x - .20, y - .30, -.22 - i * .02), (.66 + i * .03, .30, -.20), (.60 + i * .04, .05, -.42), (.56 + i * .05, .012, -.80)], q, m, 'body', n=7, each=6, **(dict(glow='cyan') if m == 'light' else {}))
    tube([(x + .17, y + .27, -.08), (x + .17, y + .62, -.08)], .0045, 'steel', 'body', n=6, each=1); spin([(0, -.010), (.009, 0), (0, .010)], 'light', (x + .17, y + .625, -.08), 'body', n=8, glow='red')


def make(): joints(); house(); contacts(); arm(); gauges(); machine()
VIEWS = (('vorn', (.9, 1.7, 3.4), (.15, 1.25, 0), 40), ('nah', (.45, 1.65, 1.5), (0, 1.25, 0), 34), ('machine', (1.05, 1.35, 1.1), (.93, 1.12, 0), 50), ('hinten', (1.9, 1.9, -2.6), (.1, 1.2, 0), 38))
# the strip above the board, and the rest of the terrace: without it copper would be black
BURNS = (*(((x, 1.828, .075), .012, .012, 7) for x in (-.36, -.18, 0, .18, .36)), ((.25, 1.35, 1.35), .06, .06, 70))
SHARE = dict(iron=.75, terrazzo=.45, slate=.85, brass=1.2, copper=1.2, glaze=1.0, shield=2.2, paper=1.8, lacquer=1.4, bakelite=1.0, machine=1.7, steel=.8, cable=.5, cord=.8, dark=.6, black=.15, rubber=.4, light=.1)
FAR = 5000
def CLOSE(p): return .3 if p[2] < -.10 else .5 if p[1] < .12 else 1.1
