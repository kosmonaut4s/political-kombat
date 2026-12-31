"""
Step 1 of 2: what is printed, cut and scratched into the panels of the delivery robot, drawn from five sides in one picture.

  python tools/robot/art.py <work>

Every side is drawn in the measure of the drawing that the robot was built after: build.py knows how many metres one point is.
Writes art_color.png (what lies on the paint, with its cover) and art_height.png (grey is level, dark is cut in, light stands out).
"""
import random, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from fontTools.ttLib import TTFont

WORK = Path(sys.argv[1]); WORK.mkdir(parents=True, exist_ok=True); FONTS = Path(__file__).parents[2] / 'node_modules/@fontsource/barlow-condensed/files'
# where each side lies in the picture; build.py has the same list
SIDES = {'right': (0, 0, 1840, 1440), 'left': (1840, 0, 1840, 1440), 'top': (0, 1440, 1840, 1320), 'front': (1840, 1440, 1440, 1440), 'back': (3280, 1440, 1400, 1440), 'flag': (3700, 0, 960, 640)}
W, H, S = 4680, 2880, 2
INK, ORANGE, WHITE, GAP = (13, 14, 18), (238, 84, 10), (244, 244, 248), (9, 10, 13)
color, height = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0)), Image.new('L', (W * S, H * S), 128)


def font(weight, size):
    ttf = WORK / f'barlow{weight}.ttf'
    if not ttf.exists(): f = TTFont(FONTS / f'barlow-condensed-latin-{weight}-normal.woff'); f.flavor = None; f.save(ttf)
    return ImageFont.truetype(str(ttf), size)


class Side:
    """A sheet for one side. `line` cuts a gap, `slot` a hole, `print_` lies flat on the paint."""
    def __init__(self, name):
        self.at = SIDES[name]; size = (self.at[2] * S, self.at[3] * S); self.c, self.h = Image.new('RGBA', size, (0, 0, 0, 0)), Image.new('L', size, 128); self.dc, self.dh = ImageDraw.Draw(self.c), ImageDraw.Draw(self.h)
    def p(self, pts): return [(x * S, y * S) for x, y in pts]
    def line(self, *pts, w=3, deep=70, soft=170):
        self.dh.line(self.p(pts), fill=128 - deep, width=round(w * S), joint='curve'); self.dc.line(self.p(pts), fill=(*GAP, soft), width=round(w * S * 0.8), joint='curve')
    def slot(self, *pts, deep=90, ink=230, rim=True):
        self.dh.polygon(self.p(pts), fill=128 - deep); self.dc.polygon(self.p(pts), fill=(*GAP, ink))
        if rim: self.dh.line(self.p([*pts, pts[0]]), fill=165, width=2 * S)
    def raised(self, *pts, up=45): self.dh.polygon(self.p(pts), fill=128 + up)
    def print_(self, *pts, ink=INK, cover=255): self.dc.polygon(self.p(pts), fill=(*ink, cover))
    def dot(self, x, y, r, ink=INK, deep=0, cover=255):
        box = [(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S]; self.dc.ellipse(box, fill=(*ink, cover))
        if deep: self.dh.ellipse(box, fill=128 - deep)
    def bolt(self, x, y, r=5): self.dh.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=170); self.dh.line(self.p([(x - r * .6, y), (x + r * .6, y)]), fill=90, width=2 * S); self.dc.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=(40, 42, 48, 90))
    def text(self, words, weight, left, right, top, bottom, ink, mirror=False):
        """Letters that fill exactly this box, from the top of the capitals to the line they stand on."""
        f = font(weight, 400); a = f.getbbox('H'); w = f.getlength(words); ground = a[3]; pic = Image.new('L', (round(w) + 40, 620), 0); ImageDraw.Draw(pic).text((20, 40), words, font=f, fill=255); box = pic.getbbox()
        k = (bottom - top) * S / (a[3] - a[1]); wide = (right - left) * S; pic = pic.crop((box[0], 0, box[2], 620)).resize((round(wide), round(620 * k)), Image.LANCZOS)
        if mirror: pic = pic.transpose(Image.FLIP_LEFT_RIGHT)
        self.c.paste(Image.new('RGBA', pic.size, (*ink, 255)), (round(left * S), round(top * S - (40 + a[1]) * k)), pic)
    def done(self): x, y, _, _ = self.at; color.paste(self.c, (x * S, y * S)); height.paste(self.h, (x * S, y * S))


def tower(s, x, top, foot, k=1.0):
    """The television tower: a needle, the ball, a shaft that gets wider to its foot."""
    h = foot - top; y = lambda v: top + v * h
    s.print_((x - 1.6 * k, y(.05)), (x, y(0)), (x + 1.6 * k, y(.05)), (x + 3 * k, y(.25)), (x - 3 * k, y(.25))); s.print_((x - 6 * k, y(.25)), (x + 6 * k, y(.25)), (x + 7 * k, y(.29)), (x + 14 * k, y(.30)), (x + 14 * k, y(.33)), (x + 8 * k, y(.35)), (x - 8 * k, y(.35)), (x - 14 * k, y(.33)), (x - 14 * k, y(.30)), (x - 7 * k, y(.29)))
    s.dot(x, y(.43), 34 * k); s.print_((x - 17 * k, y(.52)), (x + 17 * k, y(.52)), (x + 15 * k, y(.565)), (x - 15 * k, y(.565))); s.print_((x - 9 * k, y(.55)), (x + 9 * k, y(.55)), (x + 17 * k, y(1)), (x - 17 * k, y(1)))


def flank(name, mirror):
    s = Side(name)
    s.print_((356, 698), (1450, 712), (1358, 808), (366, 804), ink=ORANGE); s.text('BACK SOON', 700, 412, 1045, 546, 662, INK, mirror); s.text('Berlin Delivery', 600, 470, 872, 728, 776, WHITE, mirror); tower(s, 1228, 448, 832)
    # the lid with its grip, and the gaps of the panels
    s.line((320, 466), (430, 466), (446, 440), (722, 440), (752, 465), (1084, 465), (1092, 446), (1290, 446)); s.slot((436, 462), (450, 445), (718, 445), (742, 462), deep=70); s.line((268, 372), (262, 430), w=2, deep=45, soft=110); s.line((446, 372), (436, 402), (446, 440), w=2, deep=45, soft=110); s.line((1086, 372), (1112, 380), (1106, 408), w=2, deep=45, soft=120)
    s.line((400, 832), (1340, 832), w=1.6, deep=35, soft=60); s.line((1540, 684), (1366, 846), w=2, deep=35, soft=70)
    # vents, plates and bolts of what is black
    s.line((204, 484), (212, 838), w=3); s.line((108, 530), (186, 530), (194, 560), w=2, deep=50)
    s.slot((560, 884), (650, 884), (664, 922), (584, 922), deep=60, ink=120); s.line((470, 872), (1360, 872), w=2, deep=45, soft=120); s.line((1204, 872), (1216, 930), (1200, 960), w=2, deep=45); s.line((720, 880), (740, 960), w=2, deep=40); s.dot(1142, 930, 11, (118, 122, 130), cover=130); s.dot(1142, 930, 6, GAP, cover=200)
    for x, y in ((130, 480), (318, 482), (358, 832), (1470, 930), (1010, 894), (690, 894), (1300, 894)): s.bolt(x, y)
    s.line((1500, 800), (1640, 830), (1680, 822), w=3, deep=60); s.line((1470, 850), (1560, 866), w=3, deep=60)
    s.done()


def top():
    s = Side('top')
    # rear deck, lids and the frame of the panel
    s.line((400, 296), (400, 1012), w=4); s.slot((330, 606), (366, 606), (366, 680), (330, 680), deep=60); s.line((262, 890), (376, 890), (376, 1000), w=3); s.line((374, 306), (374, 380), (300, 388), w=2, deep=50)
    s.slot((176, 566), (224, 566), (224, 750), (176, 750), deep=22, ink=60); s.line((160, 880), (226, 900), w=2); s.line((150, 424), (172, 424), (172, 486), w=2, deep=50)
    for tri in (((438, 344), (492, 344), (452, 392), (438, 390)), ((438, 890), (452, 888), (490, 950), (438, 950))): s.slot(*tri, deep=80, ink=200)
    s.line((300, 1030), (300, 1062), w=2); s.line((1144, 1034), (1144, 1064), (1056, 1072), w=2); s.line((1144, 250), (1170, 268), (1440, 268), w=2); s.line((1290, 948), (1420, 938), (1504, 936), w=2); s.line((1290, 360), (1504, 372), w=2)
    for x, y in ((430, 316), (1200, 316), (430, 996), (1200, 996), (830, 312), (830, 1000), (250, 300), (250, 1000)): s.bolt(x, y, 6)
    # the visor from above: four plates
    for y in (548, 752): s.line((1572, y), (1668, y), w=2, deep=40, soft=110)
    s.line((1572, 470), (1662, 470), (1662, 850), (1572, 850), w=2, deep=40, soft=110); s.done()


def front():
    s = Side('front')
    for m in (0, 1):
        x = (lambda v: 1410 - v) if m else (lambda v: v)
        s.line((x(350), 800), (x(520), 838), (x(512), 866), w=3); s.line((x(455), 846), (x(490), 894), w=2, deep=50); s.line((x(395), 935), (x(500), 905), w=2, deep=45); s.line((x(540), 1048), (x(578), 1172), w=3, deep=60); s.slot((x(540), 1018), (x(558), 1018), (x(558), 1048), (x(544), 1044), deep=80); s.bolt(x(548), 1140); s.line((x(545), 700), (x(566), 780), w=1.6, deep=30, soft=60); s.line((x(384), 560), (x(398), 632), w=1.6, deep=30, soft=80)
    s.line((560, 950), (850, 950), w=5, deep=60); s.done()


def back():
    s = Side('back')
    s.line((410, 474), (436, 762), w=4); s.line((984, 474), (946, 762), w=4); s.line((236, 474), (1160, 474), w=3)
    s.slot((478, 430), (892, 430), (904, 456), (888, 462), (482, 462), (466, 456), deep=90); s.dot(668, 450, 10, (70, 74, 84), cover=170); s.line((462, 478), (474, 488), (900, 488), (912, 478), w=2, deep=50)
    s.slot((498, 546), (872, 546), (872, 634), (498, 634), deep=60, ink=150); s.slot((506, 640), (866, 640), (852, 682), (520, 682), deep=60, ink=150); s.raised((516, 562), (856, 562), (856, 578), (516, 578), up=40); s.raised((530, 652), (846, 652), (840, 664), (536, 664), up=40); s.line((470, 752), (880, 752), (884, 728), w=2, deep=50)
    for y in (594, 672): s.dc.line(s.p([(520, y), (858, y)]), fill=(36, 120, 150, 190), width=2 * S)
    s.dot(684, 712, 22, (46, 48, 56), cover=210); s.line((676, 702), (676, 726), w=3); s.line((676, 702), (694, 702), (694, 714), (676, 714), w=3)
    s.line((540, 926), (540, 980), w=3); s.line((834, 926), (834, 980), w=3); s.dot(508, 955, 9, (150, 84, 30)); s.dot(866, 955, 12, (150, 84, 30)); s.line((572, 1010), (808, 1010), (780, 1130), (740, 1180), (630, 1180), (594, 1130), (572, 1010), w=4); s.slot((640, 1012), (742, 1012), (742, 1096), (640, 1096), deep=24, ink=70); s.slot((636, 1118), (744, 1118), (738, 1152), (642, 1152), deep=60)
    s.dc.line(s.p([(686, 1042), (706, 1080), (666, 1080), (686, 1042)]), fill=(226, 142, 40, 255), width=4 * S, joint='curve'); s.raised((340, 390), (352, 390), (352, 408), (340, 408)); s.slot((642, 388), (712, 388), (712, 397), (642, 397), deep=30, ink=90)
    for x, y in ((262, 760), (1130, 760), (450, 740), (932, 740), (480, 1130), (900, 1130)): s.bolt(x, y)
    s.done()


def flag():
    s = Side('flag'); s.print_((0, 0), (960, 0), (960, 640), (0, 640), ink=ORANGE); tower(s, 285, 40, 600, 1.35); s.print_((0, 0), (26, 0), (26, 640), (0, 640), ink=(120, 36, 4)); s.done()


random.seed(815); flag(); flank('right', False); flank('left', True); top(); front(); back()
# scratches in the paint: short, thin, in all directions, most of them low down
d, e = ImageDraw.Draw(color), ImageDraw.Draw(height)
for _ in range(1500):
    x, y, a, n = random.random() * W * S, random.random() * H * S, random.gauss(0, 0.5), random.expovariate(1 / 26) * S + 4; q = (x + n, y + n * a); d.line([(x, y), q], fill=(30, 31, 36, random.randint(40, 170)), width=random.choice((1, 1, 2, 3))); e.line([(x, y), q], fill=random.randint(86, 116), width=2)
color.resize((W, H), Image.LANCZOS).save(WORK / 'art_color.png'); height.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8)).save(WORK / 'art_height.png'); print('art', W, H)
