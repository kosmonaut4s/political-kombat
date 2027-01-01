"""A counter of the office for light: oak veneer, brass, terrazzo and linoleum as in every office since 1910, a wall of drawers, a pneumatic post, and strips of light that somebody has glued on since. y = 0 is the pavement. Telephone, bell, plant, drawers, folder and cup are models from elsewhere, see ASSET_REGISTER.md."""
from craft import *

SIZE, LIDS = 2048, ('shutter',)
LOADED = Path(__file__).resolve().parents[3]; AMT = LOADED / 'roh-amt'
TOP = 1.0885


def joints(): bones(body=((0, 0, 0), None), shutter=((0, 1.09, .2), None))


def base():
    t = dict(twin=True); box((0, .055, -.10), (1.76, .11, .74), 'terrazzo', 'body', by_=.008); box((0, .56, -.10), (1.80, .92, .80), 'oak', 'body', by_=.006)
    # three panels, painted in the colour of the counter, which the game gives it
    for x, k in ((.585, t), (0, {})):
        c = (x, .525, .300); box((x, .525, .303), (.45, .60, .008), 'paint', 'body', by_=0, glow='tint', art=None if x else print_on('emblem', (0, .525, .303), (.32, .32)), **k); rim((x, .525, .312), .45, .60, .030, .026, 'oak', 'body', by_=.007, seg=2, **k); rim((x, .525, .311), .426, .576, .012, .012, 'brass', 'body', by_=.002, **k)
    for x in (.29, .875): box((x, .52, .312), (.050 if x < .5 else .044, .76, .030), 'oak', 'body', by_=.005, **t); box((x, .52, .3285), (.010, .66, .004), 'brass', 'body', by_=.001, **t)
    box((0, .155, .306), (1.80, .07, .022), 'plank', 'body', by_=.005)
    tube([(-.86, .205, .395), (.86, .205, .395)], .016, 'brass', 'body', n=12, each=1)
    for x in (.84, .29): tube([(x, .205, .395), (x, .190, .35), (x, .175, .31)], .009, 'brass', 'body', n=8, each=3, **t); spin([(.024, 0), (.022, .006), (0, .007)], 'brass', (x, .175, .316), 'body', axis=(0, 0, 1), n=14, **t)
    # the slit in which the time runs out
    box((0, .945, .304), (1.74, .100, .010), 'black', 'body', by_=0); rim((0, .945, .312), 1.72, .096, .014, .030, 'brass', 'body', by_=.003)
    # the top: linoleum, polished by a hundred years of elbows
    box((0, 1.046, .265), (1.97, .072, .41), 'plank', 'body', by_=.012, seg=2); box((0, 1.0845, .235), (1.85, .008, .35), 'lino', 'body', by_=0)
    # he sits in a gap of it, on a chair that nobody has ever seen
    box((.6625, 1.046, -.170), (.645, .072, .46), 'plank', 'body', by_=.004, **t); box((.6325, 1.0845, -.170), (.585, .008, .46), 'lino', 'body', by_=0, **t); box((0, 1.023, -.12), (.68, .006, .37), 'black', 'body', by_=0); box((0, 1.0835, .0635), (.68, .0105, .009), 'brass', 'body', by_=.001); box((.3365, 1.0835, -.120), (.009, .0105, .36), 'brass', 'body', by_=.001, **t); box((0, 1.052, -.140), (.50, .085, .24), 'rubber', 'body', by_=.030, seg=3)
    box((0, 1.0835, .413), (1.87, .008, .010), 'brass', 'body', by_=.001)
    box((.930, 1.0835, .035), (.010, .008, .76), 'brass', 'body', by_=.001, **t)


def stall():
    t = dict(twin=True); box((.880, 1.725, -.13), (.096, 1.275, .72), 'oak', 'body', by_=.005, **t)
    box((.880, 1.725, .233), (.060, 1.22, .012), 'dark', 'body', by_=.002, **t); box((.880, 1.725, .2405), (.018, 1.16, .006), 'light', 'body', by_=0, glow='lampB', **t); box((.929, 1.725, .226), (.008, 1.25, .024), 'brass', 'body', by_=.001, **t)
    for z in (.168, .228): box((.822, 1.725, z), (.024, 1.27, .008), 'steel', 'body', by_=.001, **t)
    # outside: a panel below and one above, and the name of the office
    for y, h in ((.52, .68), (1.66, .86)): box((.931 if y > 1 else .904, y, -.13), (.006, h, .50), 'paint', 'body', by_=0, glow='tint', **t); q = (.935 if y > 1 else .908); [box((q, y + s * (h / 2 + .012), -.13), (.018, .026, .55), 'oak', 'body', by_=.004, **t) for s in (1, -1)]; [box((q, y, -.13 + s * .262), (.018, h, .026), 'oak', 'body', by_=.004, **t) for s in (1, -1)]
    for s in (1, -1): p = (s * .938, 1.86, -.13); box(p, (.46, .081, .006), 'shield', 'body', axis=(s, 0, 0), by_=.001, art=print_on('office', p, (.46, .081), axis=(s, 0, 0)))
    # behind: the door through which nobody has ever been seen coming
    box((0, 1.24, -.505), (1.82, 2.26, .024), 'oak', 'body', by_=.004); rim((0, 1.20, -.520), .78, 2.02, .050, .020, 'oak', 'body', by_=.005); box((0, 1.20, -.519), (.77, 2.00, .006), 'paint', 'body', by_=0, glow='tint'); spin([(.0, .050), (.022, .046), (.026, .034), (.014, .022), (.012, .006), (.028, .002), (.028, 0)], 'brass', (-.31, 1.12, -.522), 'body', axis=(0, 0, -1), n=16)
    # the drawers in which everything lies that was ever applied for
    found(AMT / 'mint/wooden-filing-cabinet/wooden-filing-cabinet.glb', 'drawers', (0, 1.092, -.735), 1.665, 'body', 2600, cut=lambda p: p[2] < .335)
    box((0, 2.255, -.40), (1.68, .22, .10), 'oak', 'body', by_=.004); box((0, 1.10, -.35), (1.66, .02, .10), 'plank', 'body', by_=.002)


def head():
    t = dict(twin=True); box((0, 2.62, .298), (2.04, .50, .050), 'oak', 'body', by_=.006); box((1.000, 2.62, -.12), (.040, .50, .80), 'oak', 'body', by_=.006, **t); box((1.0215, 2.62, -.12), (.005, .34, .62), 'paint', 'body', by_=0, glow='tint', **t); box((0, 2.62, -.508), (2.0, .50, .03), 'oak', 'body', by_=.004)
    for y, o, h in ((2.380, .010, .030), (2.858, .014, .030), (2.886, .036, .032)): box((0, y, -.10), (2.04 + 2 * o, h, .86 + 2 * o), 'oak', 'body', by_=.009, seg=2) if y > 2.5 else box((0, y, .318), (2.06, h, .030), 'oak', 'body', by_=.008, seg=2)
    box((0, 2.832, .330), (2.05, .018, .018), 'brass', 'body', by_=.003)
    # where the letters run, and a strip of light below that says from afar whether anybody is there
    box((0, 2.630, .326), (1.74, .370, .012), 'black', 'body', by_=0); rim((0, 2.630, .336), 1.72, .352, .016, .032, 'brass', 'body', by_=.004); box((0, 2.4185, .3245), (1.84, .026, .010), 'dark', 'body', by_=.002); box((0, 2.4185, .3305), (1.80, .012, .006), 'light', 'body', by_=0, glow='lampB')
    studs([(x, 2.630, .326) for x in (.945,)] + [(.945, 2.50, .326), (.945, 2.76, .326)], .010, 'brass', 'body', **t)
    # the ceiling with its tube
    box((0, 2.372, -.17), (1.70, .020, .62), 'enamel', 'body', by_=.002); sheet(lambda u, v: (-.66 + 1.32 * u, 2.360 - .050 * abs(2 * v - 1), .02 + .075 * (2 * v - 1)), 'enamel', 'body', n=(1, 8), t=.004, smooth=60)
    spin([(.0135, -.60), (.0145, -.595), (.0145, .595), (.0135, .60)], 'light', (0, 2.322, .02), 'body', axis=(1, 0, 0), n=10, glow='lampA'); [spin([(.0, -.02), (.017, -.018), (.017, .018), (0, .02)], 'brass', (s * .61, 2.322, .02), 'body', axis=(1, 0, 0), n=12) for s in (1, -1)]
    # a roof of zinc, and on it the name for everybody who still has to find it
    sheet(lambda u, v: (-1.07 + 2.14 * u, 2.932 - .030 * v, .370 - .93 * v), 'zinc', 'body', n=(6, 2), t=.008, edge=.001)
    for i in range(5): x = -1.06 + i * .53; tube([(x, 2.940, .365), (x, 2.910, -.555)], .009, 'zinc', 'body', n=6, each=1)
    p = (0, 3.095, .285); box((0, 3.095, .270), (1.54, .296, .018), 'dark', 'body', by_=.004); box(p, (1.50, .264, .012), 'shield', 'body', by_=.002, art=print_on('office', p, (1.50, .264)))
    for x in (.62, .22): tube([(x, 2.935, .262), (x, 3.20, .262)], .011, 'dark', 'body', n=8, each=1, **t); tube([(x, 3.14, .255), (x, 2.935, .02)], .008, 'dark', 'body', n=6, each=1, **t)
    for s in (.40, 0, -.40): tube([(s, 3.225, .27), (s, 3.275, .30), (s, 3.275, .36), (s, 3.250, .385)], .007, 'dark', 'body', n=6, each=4); spin([(.012, .012), (.018, 0), (.050, -.030), (.054, -.034), (.046, -.032)], 'dark', (s, 3.245, .388), 'body', axis=(0, 1, -.35), n=16); spin([(0, -.030), (.018, -.022), (.020, -.008), (0, .002)], 'light', (s, 3.240, .386), 'body', axis=(0, 1, -.35), n=10, glow='warm', smooth=180)


def shutter():
    for i in range(13): y = 1.126 + i * .0985; sheet(lambda u, v: (-.812 + 1.624 * u, y + .0975 * v, .196 + .015 * math.sin(math.pi * v) ** .7), 'zinc', 'shutter', n=(1, 6), smooth=60, glow='slat', size=(1.62, .11))
    box((0, 1.1085, .200), (1.63, .036, .030), 'dark', 'shutter', by_=.005, glow='slat')
    for s in (1, -1): tube([(s * .42 - .06, 1.112, .214), (s * .42 - .05, 1.116, .246), (s * .42 + .05, 1.116, .246), (s * .42 + .06, 1.112, .214)], .007, 'brass', 'shutter', n=8, each=4)
    spin([(.020, 0), (.020, .006), (.010, .008), (0, .008)], 'brass', (0, 1.1085, .214), 'shutter', axis=(0, 0, 1), n=14)


def things():
    y = TOP; found(AMT / 'mint/vintage-rotary-telephone/vintage-rotary-telephone.glb', 'telephone', (-.585, y, .06), .275, 'body', 2400, turn=.45); found(AMT / 'mint/silver-desk-bell/silver-desk-bell.glb', 'bell', (-.215, y, .320), .105, 'body', 800)
    found(AMT / 'mint/potted-cast-iron-plant/potted-cast-iron-plant.glb', 'plant', (.685, y, -.060), .46, 'body', 3000); found(LOADED / 'roh-roboter/mint-accordion-file-folder/accordion-file-folder.glb', 'folder', (-.655, y, -.190), .36, 'body', 1000, turn=.12)
    found(AMT / 'poly/stationery_supplies/stationery_supplies.gltf', 'cup', (.690, y, .250), .100, 'body', 500, only=('pencilcup',))
    for i, (m, a, h) in enumerate((('lacquer', .4, .175), ('brass', 2.1, .160), ('wood', 3.6, .190), ('black', 5.2, .150))): d = Vector((.030 * math.cos(a), h, .030 * math.sin(a))); c = Vector((.690, y + .012, .250)) - Vector((d.x, 0, d.z)) * .5; tube([c, c + d * 1.02], .0042, m, 'body', n=6, each=1); spin([(.0042, 0), (.0012, .014), (0, .016)], 'raw', tuple(c + d * 1.02), 'body', axis=tuple(d), n=6)
    # what is to be stamped, in triplicate
    for i, (turn, dx) in enumerate(((.10, .012), (-.07, -.006), (0, 0))): p = (.40 + dx, y + .0012 + i * .0016, .215); u = (math.sin(turn), 0, -math.cos(turn)); box(p, (.215, .300, .0014), 'paper', 'body', axis=(0, 1, 0), up=u, by_=0, art=print_on('form', p, (.215, .300), axis=(0, 1, 0), up=u))
    box((.20, y + .009, .10), (.115, .018, .080), 'dark', 'body', by_=.004); box((.20, y + .0185, .10), (.095, .003, .060), 'lacquer', 'body', by_=.001)
    # the pen that is chained up, as it has always been
    c = (.085, y, .375); spin([(.026, 0), (.026, .005), (.012, .009), (.009, .022), (.012, .026), (0, .030)], 'brass', c, 'body', n=16); tube([(.085, y + .026, .375), (.060, y + .010, .395), (.015, y + .004, .372), (-.030, y + .004, .395), (-.066, y + .006, .380)], .0020, 'steel', 'body', n=5, each=5); tube([(-.066, y + .0055, .380), (-.190, y + .0055, .400)], .0052, 'bakelite', 'body', n=8, each=1); spin([(.0052, 0), (.0015, .016), (0, .019)], 'brass', (-.066, y + .0055, .380), 'body', axis=(1, 0, -.15), n=8)


def outside():
    """Draw a number, and a glass pipe through which the post of this office flies."""
    x, z = -1.135, .330; spin([(.150, 0), (.152, .010), (.120, .022), (.040, .032), (.020, .050), (.018, .90), (.026, .915), (.026, .935), (.018, .945), (.018, 1.10), (0, 1.10)], 'brass', (x, 0, z), 'body', n=24)
    spin([(.0, -.050), (.092, -.048), (.100, -.040), (.100, .040), (.092, .048), (.060, .052), (0, .053)], 'lacquer', (x, 1.185, z), 'body', axis=(0, 0, 1), n=32); spin([(.036, .050), (.036, .060), (.026, .064), (0, .064)], 'brass', (x, 1.185, z), 'body', axis=(0, 0, 1), n=20); box((x, 1.093, z + .010), (.096, .036, .070), 'lacquer', 'body', by_=.005)
    p = (x, 1.048, z + .052); box(p, (.066, .088, .0012), 'paper', 'body', axis=(0, .25, 1), by_=0, art=print_on('ticket', p, (.066, .088), axis=(0, .25, 1)))
    p = (x, 1.385, z); tube([(x, 1.27, z - .006), (x, 1.34, z - .006)], .010, 'brass', 'body', n=8, each=1); box(p, (.300, .075, .008), 'shield', 'body', by_=.001, art=print_on('pull', p, (.300, .075)))
    q = [(.72, .05, -.62), (.72, .80, -.62)]; tube(q, .050, 'brass', 'body', n=18, each=1); way = [(.72, .80, -.62), (.72, 2.55, -.62), (.72, 3.02, -.60), (.66, 3.30, -.46), (.56, 3.30, -.26), (.50, 3.14, -.12), (.48, 2.93, -.08)]; tube(way, .046, 'light', 'body', n=16, each=7, caps=False, glow='pane')
    for p, a in (((.72, .80, -.62), (0, 1, 0)), ((.72, 1.62, -.62), (0, 1, 0)), ((.72, 2.45, -.62), (0, 1, 0)), ((.48, 2.945, -.08), (.05, 1, -.1))): spin([(.048, -.026), (.058, -.022), (.058, .022), (.048, .026)], 'brass', p, 'body', axis=a, n=20)
    for yy in (1.62, 2.45): box((.72, yy, -.555), (.050, .040, .09), 'dark', 'body', by_=.003)
    tube([(a, b, c) for a, b, c in way[:-1]], .0045, 'light', 'body', n=5, each=5, glow='cyan')
    for yy in (1.14, 2.10): spin([(0, -.085), (.034, -.080), (.040, -.070), (.040, -.060), (.034, -.056), (.034, .056), (.040, .060), (.040, .070), (.034, .080), (0, .085)], 'copper' if yy > 2 else 'hide', (.72, yy, -.62), 'body', n=16)
    # somebody watches how long one waits
    box((-.90, 2.985, .300), (.070, .060, .130), 'dark', 'body', axis=(-.25, -.35, 1), by_=.008); spin([(.026, 0), (.028, .012), (.022, .014)], 'steel', (-.917, 2.962, .366), 'body', axis=(-.25, -.35, 1), n=16); spin([(.021, .008), (0, .012)], 'lens', (-.917, 2.962, .366), 'body', axis=(-.25, -.35, 1), n=14); spin([(.005, 0), (0, .004)], 'light', (-.882, 3.002, .358), 'body', axis=(-.25, -.35, 1), n=8, glow='red'); tube([(-.90, 2.93, .25), (-.90, 2.975, .27)], .010, 'dark', 'body', n=8, each=1)


def make(): joints(); base(); stall(); head(); shutter(); things(); outside()
VIEWS = (('vorn', (1.3, 1.9, 4.4), (-.05, 1.62, 0), 38), ('offen', (.55, 1.75, 2.1), (0, 1.55, 0), 34), ('offen-platte', (.25, 1.65, 1.25), (0, 1.10, .15), 34), ('hinten', (2.6, 2.2, -3.2), (.1, 1.6, 0), 36))
BURNS = tuple(((x, 2.318, .02), .016, .016, 46) for x in (-.5, -.25, 0, .25, .5))
SHARE = dict(oak=.75, plank=.9, paint=.6, terrazzo=.5, brass=1.1, enamel=1.15, shield=1.15, lino=1.2, drawers=1.0, telephone=2.2, bell=2.0, plant=1.0, folder=1.3, cup=1.3, paper=2.2, zinc=.6, steel=.6, dark=.6, black=.15, lacquer=1.5, light=.1, copper=.9, hide=.9, bakelite=1.0, wood=1.0, raw=.6, lens=.6)
FAR = 4500
def CLOSE(p): return .28 if p[2] < -.48 else .5 if p[1] > 2.89 and p[2] < .25 else 1.3 if 1.08 < p[1] < 1.5 and p[2] > -.2 else 1.0
