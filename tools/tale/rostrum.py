"""
The lectern of the duel of phrases in front of the Reichstag: dark veneer between brushed steel, a pane with light in its edges, two microphones on swan necks, a script
without a word on it, and a teleprompter on either side. Built only here, nothing was loaded. The speaker stands behind it at -z, the people sit ahead. y = 0 is the ground.
"""
from craft import *

SIZE = 2048
SLOPE = math.radians(15); N_, UP = Vector((0, math.cos(SLOPE), -math.sin(SLOPE))), Vector((0, math.sin(SLOPE), math.cos(SLOPE))); DESK = Vector((0, 1.130, -.030))
on = lambda x, up, off=0.0: DESK + Vector((x, 0, 0)) + UP * up + N_ * off


def joints(): bones(body=((0, .5, 0), None))


def foot():
    box((0, .035, 0), (1.060, .070, .700), 'dark', 'body', by_=.012, seg=2); box((0, .076, 0), (.990, .012, .630), 'light', 'body', by_=0, glow='lampA'); box((0, .100, 0), (1.030, .036, .670), 'steel', 'body', by_=.006, seg=2)
    for x in (-.40, .40): studs([(x, .100, .336)], .007, 'dark', 'body')
    # what the television has laid there, taped down by nobody
    for i, (x, r) in enumerate(((.16, .013), (.22, .009), (-.20, .011))): tube([(x, .30, .130), (x, .26, -.060), (x * 1.1, .185, -.250), (x * 1.3, .120, -.365), (x * 2.0, r + .002, -.470), (x * 3.4, r, -.380), (x * 4.2, r, .100), (x * 4.4, r, .700)], r, 'cable' if i else 'rubber', 'body', n=8, each=6)


def body():
    t = dict(twin=True)
    # two cheeks that lean out a little, with an edge of steel
    f = lambda u, v: (.392 + .050 * v, .118 + .952 * v, (-.262 + .512 * u) * (1 - .10 * (1 - v)))
    sheet(f, 'oak', 'body', n=(4, 10), t=.040, edge=.004, size=(.51, .95), **t)
    for z in (-.262, .250): tube([(.394 + .050 * v, .120 + .948 * v, z * (1 - .10 * (1 - v))) for v in (0, .5, 1)], .0095, 'steel', 'body', n=8, each=1, **t)
    # the front: upright bars with light behind two of their gaps
    for i in range(17):
        x = -.344 + i * .043; box((x, .590, .196), (.033, .925, .030), 'oak', 'body', by_=.009, seg=3)
    box((0, .590, .172), (.780, .930, .018), 'black', 'body', by_=0)
    for i in (1, 5): box((.0215 + i * .043, .590, .186), (.006, .900, .006), 'light', 'body', by_=0, glow='lampA', **t)
    # seen from the back: shelves, and what somebody has put down there and forgotten
    box((0, .590, .150), (.784, .930, .022), 'oak', 'body', by_=0)
    for y in (.150, .470, .790): box((0, y, -.050), (.788, .024, .370), 'plank', 'body', by_=.003); box((0, y, -.238), (.788, .028, .008), 'steel', 'body', by_=.002)
    for i, (x, w, h, lean, m) in enumerate(((-.325, .062, .262, 0, 'board'), (-.258, .062, .262, 0, 'lacquer'), (-.190, .062, .262, .02, 'board'), (-.105, .050, .250, .17, 'board'))):
        box((x, .482 + h / 2, -.060), (w, h, .270), m, 'body', by_=.003, up=(lean, 1, 0)); box((x + lean * .03, .482 + h * .62, -.1965), (w * .68, h * .36, .003), 'paper', 'body', by_=.0006, up=(lean, 1, 0)); spin([(.011, 0), (.012, .003), (.008, .004), (.008, .001)], 'brass', (x - lean * .05, .482 + h * .20, -.1955), 'body', axis=(0, 0, -1), n=14)
    for i in range(7): box((.190 + .004 * math.sin(i * 2.1), .489 + i * .013, -.055 + .005 * math.cos(i * 1.7)), (.212, .0125, .297), 'paper', 'body', by_=.001, axis=(.03 * math.sin(i * 3.3), 0, 1))
    spin([(0, 0), (.030, 0), (.034, .006), (.034, .020), (.014, .030), (.011, .060), (.018, .072), (.019, .086), (.012, .098), (0, .101)], 'lacquer', (.235, .574, -.100), 'body', n=20, smooth=60)
    box((.150, .852, -.060), (.300, .100, .250), 'dark', 'body', by_=.006); box((.150, .852, -.187), (.280, .084, .004), 'steel', 'body', by_=.001)
    for i in range(6): spin([(.0085, 0), (.009, .004), (.006, .012), (0, .013)], 'bakelite', (.048 + i * .034, .836, -.189), 'body', axis=(0, 0, -1), n=12); box((.048 + i * .034, .872, -.1895), (.018, .006, .002), 'light', 'body', by_=0, glow='lampB' if i == 2 else 'lampA')
    rim((0, .590, -.2585), .776, .925, .010, .010, 'steel', 'body', by_=.002)


def pane():
    """A sheet of glass before the front, held off by four knobs. What is written on it changes."""
    box((0, .610, .300), (.640, .660, .010), 'pane', 'body', by_=.002, glow='pane')
    for s in (1, -1): box((0, .610 + s * .334, .300), (.640, .008, .013), 'light', 'body', by_=0, glow='lampA'); box((0, .610 + s * .344, .300), (.660, .012, .018), 'steel', 'body', by_=.002)
    for y in (.330, .890): spin([(.010, -.095), (.010, -.010), (.019, -.008), (.019, -.001)], 'steel', (.285, y, .296), 'body', axis=(0, 0, 1), n=18, twin=True); spin([(.019, .001), (.020, .004), (.017, .011), (0, .012)], 'steel', (.285, y, .305), 'body', axis=(0, 0, 1), n=18, twin=True)


def desk():
    t = dict(axis=tuple(N_), up=tuple(UP)); box(on(0, 0), (1.040, .600, .034), 'plank', 'body', by_=.005, seg=2, **t)
    box(on(0, -.010, .018), (.860, .470, .005), 'hide', 'body', by_=.001, **t)
    for s in (1, -1): box(on(0, -.010 + s * .238, .0185), (.872, .007, .006), 'brass', 'body', by_=.001, **t)
    box(on(.4335, -.010, .0185), (.007, .470, .006), 'brass', 'body', by_=.001, twin=True, **t)
    box(on(0, -.268, .030), (.880, .012, .028), 'steel', 'body', by_=.003, **t)
    # a band of steel looks at the people, with light under it on the wood
    box((0, 1.158, .262), (1.050, .100, .018), 'steel', 'body', by_=.004); box((0, 1.103, .258), (.960, .007, .012), 'light', 'body', by_=0, glow='lampA'); box((.522, 1.120, -.030), (.014, .060, .575), 'steel', 'body', by_=.003, axis=(0, math.sin(SLOPE), math.cos(SLOPE)), up=(0, math.cos(SLOPE), -math.sin(SLOPE)), twin=True)
    # the speech: four sheets, and nothing on any of them
    for i, (x, y, a) in enumerate(((-.115, -.030, .05), (-.112, -.024, -.02), (.120, -.020, -.07), (.116, -.028, .03))): c, s = math.cos(a), math.sin(a); r, u = Vector((1, 0, 0)) * c + UP * s, UP * c - Vector((1, 0, 0)) * s; q = on(x, y, .0222 + i % 2 * .0012); sheet(lambda k, v, q=q, r=r, u=u: tuple(q + r * (k - .5) * .210 + u * (v - .5) * .297 + N_ * (.010 * (2 * k - 1) ** 4 * (v > .5) * (2 * v - 1))), 'paper', 'body', n=(8, 8), t=.0009, smooth=60)
    d = (Vector((1, 0, 0)) * .5 + UP * .86).normalized(); spin([(0, -.070), (.0016, -.068), (.0042, -.056), (.0048, -.040), (.0048, .030), (.0052, .032), (.0052, .066), (.0036, .072), (0, .073)], 'lacquer', on(.320, -.060, .027), 'body', axis=tuple(d), n=12); spin([(.0054, .028), (.0054, .033)], 'brass', on(.320, -.060, .027), 'body', axis=tuple(d), n=12)
    # a clock that runs backwards, and its two keys
    box(on(0, .262, .034), (.240, .060, .034), 'dark', 'body', by_=.004, **t); box(on(0, .262, .0515), (.200, .034, .002), 'light', 'body', by_=0, glow='lampB', **t)
    for x in (-.170, .170): spin([(.016, 0), (.017, .004), (.013, .010), (0, .011)], 'brass', on(x, .262, .017), 'body', axis=tuple(N_), n=18)
    # the glass of water stands level, on an arm of its own
    tube([(-.515, 1.060, -.090), (-.560, 1.066, -.090), (-.600, 1.090, -.090)], .009, 'brass', 'body', n=8, each=4); spin([(.012, 0), (.046, .004), (.048, .008), (.048, .013), (.044, .010), (0, .009)], 'brass', (-.600, 1.090, -.090), 'body', n=28)
    spin([(0, .001), (.029, .001), (.0305, .004), (.0345, .122), (.0330, .122), (.0290, .012), (0, .010)], 'pane', (-.600, 1.100, -.090), 'body', n=26, glow='pane', smooth=60)


def microphones():
    t = dict(twin=True); foot_ = on(.075, .215, .017); spin([(.030, 0), (.031, .004), (.022, .012), (.014, .016), (.011, .034), (.0075, .038)], 'dark', foot_, 'body', axis=tuple(N_), n=22, **t)
    a = foot_ + N_ * .034; way = [a, a + Vector((.006, .090, .004)), Vector((.083, 1.385, .135)), Vector((.076, 1.450, .030)), Vector((.070, 1.462, -.040))]; ring = lambda a_, q: 1 + .10 * math.copysign(1, math.sin(q * 900))
    tube(way[:3], .0052, 'steel', 'body', n=8, each=5, **t); tube(way[2:], .0062, 'rubber', 'body', n=8, each=14, shape=ring, **t)
    d = (way[4] - way[3]).normalized(); spin([(.0062, -.004), (.0105, 0), (.0110, .010), (.0110, .030), (.0125, .032)], 'dark', way[4], 'body', axis=tuple(d), n=16, **t); spin([(.0128, .030), (.0135, .032), (.0135, .037), (.0128, .039)], 'light', way[4], 'body', axis=tuple(d), n=18, glow='lampB', **t)
    spin([(.0125, .038), (.0200, .042), (.0235, .056), (.0238, .084), (.0205, .104), (.0120, .116), (0, .120)], 'wool', way[4], 'body', axis=tuple(d), n=20, smooth=70, **t)


def prompter():
    """A pane on a stand to the left and to the right: the speaker reads, the people see nothing. Its screen lies on the floor and looks up."""
    t = dict(twin=True); x, z = 1.020, .560; ax = Vector((-.42, .34, -1)).normalized()
    spin([(0, 0), (.170, 0), (.175, .006), (.172, .016), (.060, .024), (.026, .034), (.020, .070)], 'dark', (x, 0, z), 'body', n=36, **t); tube([(x, .05, z), (x, 1.235, z)], .0125, 'steel', 'body', n=12, each=1, **t); spin([(.0175, -.030), (.0185, -.026), (.0185, .026), (.0175, .030)], 'dark', (x, .760, z), 'body', n=16, **t); rivet((x, .760, z - .020), .013, 'dark', 'body', axis=(0, 0, -1), hexa=True, **t)
    c = Vector((x, 1.440, z)); d, r, u = frame(ax); low = c - u * .215; box(low, (.300, .026, .026), 'dark', 'body', axis=tuple(ax), by_=.004, **t); tube([(x, 1.235, z), tuple(low)], .011, 'steel', 'body', n=8, each=1, **t)
    box(c, (.600, .420, .007), 'pane', 'body', axis=tuple(ax), by_=.0015, glow='pane', **t); box(c - u * .206, (.600, .006, .010), 'light', 'body', axis=tuple(ax), by_=0, glow='lampA', **t)
    box((x - .02, .045, z - .330), (.480, .060, .300), 'black', 'body', axis=(0, 0, 1), by_=.006, **t); box((x - .02, .0765, z - .330), (.440, .003, .262), 'light', 'body', by_=0, glow='lampA', **t)


def make(): joints(); foot(); body(); pane(); desk(); microphones(); prompter()
VIEWS = (('vorn', (1.5, 1.75, 3.6), (0, .80, 0), 45), ('hinten', (-1.3, 2.05, -3.0), (0, .85, 0), 45), ('pult', (.55, 1.95, -1.15), (0, 1.15, .02), 42), ('mikro', (-.40, 1.62, -.75), (.02, 1.36, .05), 60))
# the light in its foot and under its edge, and the lamp of the television above the script
BURNS = (*(((x, 1.085, .262), .012, .012, 5) for x in (-.40, -.20, 0, .20, .40)), *(((x, .078, z), .010, .010, 2.2) for x in (-.40, 0, .40) for z in (-.365, .365)), ((0, 2.05, -.55), .05, .05, 42))
SHARE = dict(oak=1.0, plank=1.1, steel=.75, dark=.55, paper=1.1, hide=1.0, brass=.8, board=.8, lacquer=.8, cable=.4, rubber=.5, black=.15, light=.1, wool=.9, bakelite=.7, pane=.5)
FAR = 3200
def CLOSE(p): return 1.3 if p[1] > 1.0 and abs(p[0]) < .6 else .45 if p[1] < .10 else .7 if abs(p[0]) > .7 else 1.0
