"""
What is written and drawn on the figures and the things of the story: number plates, a gauge, a circuit board, what is stamped into porcelain, and stickers on a suitcase.

  python tools/tale/art.py <work>

Writes hue.png (with its cover), high.png (grey is level, dark is cut in, light stands out) and art.json (where each print lies, from 0 to 1 and from below).
"""
import json, math, random, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from fontTools.ttLib import TTFont

WORK = Path(sys.argv[1]); WORK.mkdir(parents=True, exist_ok=True); FONTS = Path(__file__).parents[2] / 'node_modules/@fontsource/barlow-condensed/files'; SIZE = 2048; random.seed(1826)
hue, high, at = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0)), Image.new('L', (SIZE, SIZE), 128), {}
INK, WHITE, RED, GOLD = (16, 15, 14, 255), (236, 230, 212, 255), (168, 26, 20, 255), (214, 158, 62, 255)


def font(weight, size):
    ttf = WORK / f'barlow{weight}.ttf'
    if not ttf.exists(): f = TTFont(FONTS / f'barlow-condensed-latin-{weight}-normal.woff'); f.flavor = None; f.save(ttf)
    return ImageFont.truetype(str(ttf), size)


def put(name, x, y, w, h, draw):
    """`draw(c, r, w, h)` paints on the colour and on the relief."""
    a, b = Image.new('RGBA', (w * 2, h * 2), (0, 0, 0, 0)), Image.new('L', (w * 2, h * 2), 128); draw(ImageDraw.Draw(a), ImageDraw.Draw(b), w * 2, h * 2)
    hue.paste(a.resize((w, h), Image.LANCZOS), (x, y)); high.paste(b.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.7)), (x, y)); at[name] = [(x + 1) / SIZE, 1 - (y + h - 1) / SIZE, (x + w - 1) / SIZE, 1 - (y + 1) / SIZE]


def words(d, xy, text, weight, size, fill, anchor='mm', gap=0):
    f = font(weight, size)
    if not gap: d.text(xy, text, font=f, fill=fill, anchor=anchor); return
    long_ = sum(f.getlength(t) for t in text) + gap * (len(text) - 1); x = xy[0] - long_ / 2
    for t in text: d.text((x, xy[1]), t, font=f, fill=fill, anchor='l' + anchor[1]); x += f.getlength(t) + gap


def plate(c, r, w, h):
    c.rounded_rectangle((0, 0, w - 1, h - 1), 26, fill=WHITE); c.rounded_rectangle((16, 16, w - 17, h - 17), 16, outline=INK, width=9); words(c, (w / 2, h * .27), 'GASLATERNE', 600, 74, INK, gap=9); words(c, (w / 2, h * .62), '1826', 800, 270, INK, gap=8)
    for x in (44, w - 44): c.ellipse((x - 13, h / 2 - 13, x + 13, h / 2 + 13), fill=INK)
def dial(c, r, w, h):
    m = w / 2; c.ellipse((0, 0, w, h), fill=WHITE)
    def arc(a0, a1, rad, wide, fill): c.arc((m - rad, m - rad, m + rad, m + rad), a0, a1, fill=fill, width=wide)
    arc(135, 405, m * .88, 10, INK); arc(345, 405, m * .88, 40, RED)
    for i in range(31): a = math.radians(135 + i * 9); k = .70 if i % 5 == 0 else .78; c.line([(m + math.cos(a) * m * q, m + math.sin(a) * m * q) for q in (k, .88)], fill=INK, width=9 if i % 5 == 0 else 5)
    for i in range(7): a = math.radians(135 + i * 45); words(c, (m + math.cos(a) * m * .56, m + math.sin(a) * m * .56), str(i * 10), 700, 58, INK)
    words(c, (m, m * 1.42), 'mbar', 500, 50, INK); words(c, (m, m * .62), 'GAS', 700, 54, INK, gap=5)
def board(c, r, w, h):
    c.rectangle((0, 0, w, h), fill=(9, 44, 34, 255)); line = (52, 122, 88, 255)
    for i in range(70):
        x, y = random.randrange(20, w, 24), random.randrange(20, h, 24); pts = [(x, y)]
        for _ in range(random.randint(2, 4)): dx, dy = random.choice([(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1)]); q = random.randrange(48, 190, 24); x, y = x + dx * q, y + dy * q; pts.append((x, y))
        c.line(pts, fill=line, width=7, joint='curve'); r.line(pts, fill=150, width=7)
        for p in (pts[0], pts[-1]): c.ellipse([p[0] - 11, p[1] - 11, p[0] + 11, p[1] + 11], fill=GOLD); c.ellipse([p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4], fill=INK)
    for x, y, bw, bh, t in ((w * .16, h * .55, 210, 150, 'FLAMME 2.0'), (w * .60, h * .16, 170, 170, 'LICHT'), (w * .55, h * .74, 230, 110, 'OHNE STROM')):
        c.rectangle((x, y, x + bw, y + bh), fill=(17, 18, 20, 255)); r.rectangle((x, y, x + bw, y + bh), fill=225); words(c, (x + bw / 2, y + bh / 2), t, 600, 38, (196, 200, 196, 255))
        for i in range(8):
            for q in (-14, bh): c.rectangle((x + 10 + i * (bw - 20) / 8, y + q, x + 22 + i * (bw - 20) / 8, y + q + 14), fill=(190, 192, 196, 255))
def service(c, r, w, h):
    c.rectangle((0, 0, w, h), fill=(222, 206, 160, 255)); words(c, (w / 2, 46), 'WARTUNG', 700, 72, INK, gap=5); c.line((24, 88, w - 24, 88), fill=INK, width=6)
    for i, (y, t) in enumerate((('1826', '✓'), ('1897', '✓'), ('1931', '✓'), ('2026', '…'))):
        yy = 136 + i * 66; words(c, (34, yy), y, 600, 62, INK, 'lm'); x = w - 80
        if t == '✓': c.line([(x - 22, yy), (x - 4, yy + 20), (x + 34, yy - 26)], fill=(28, 62, 140, 255), width=11, joint='curve')
        else: words(c, (x, yy), 'fällt aus', 600, 40, RED)
def cut(text, weight, size, gap=0, fill=(58, 44, 32, 255)):
    def f(c, r, w, h): words(c, (w / 2, h / 2), text, weight, size, fill, gap=gap); words(r, (w / 2, h / 2), text, weight, size, 40, gap=gap)
    return f
def rating(c, r, w, h):
    for d, k in ((c, (44, 34, 26, 255)), (r, 40)): words(d, (w * .5, h * .36), '63 A', 800, 250, k, gap=10); words(d, (w * .5, h * .74), '500 V', 600, 130, k, gap=8)
def bolt(c, r, w, h):
    p = [(w * .60, h * .04), (w * .22, h * .56), (w * .47, h * .56), (w * .36, h * .96), (w * .78, h * .40), (w * .53, h * .40)]; c.polygon(p, fill=(150, 26, 16, 255)); r.polygon(p, fill=60)
def sea(c, r, w, h):
    c.rounded_rectangle((0, 0, w - 1, h - 1), 40, fill=WHITE); c.rounded_rectangle((14, 14, w - 15, h - 15), 30, fill=(236, 176, 74, 255)); c.ellipse((w * .52, h * .12, w * .84, h * .12 + w * .32), fill=(206, 62, 28, 255))
    for i in range(4): y = h * (.50 + i * .075); c.polygon([(14, h - 60)] + [(14 + (w - 28) * k / 40, y + 14 * math.sin(k * .9 + i * 1.7)) for k in range(41)] + [(w - 15, h - 60)], fill=((26, 96, 120, 255), (20, 78, 104, 255), (15, 62, 88, 255), (11, 48, 70, 255))[i])
    c.rounded_rectangle((14, h * .76, w - 15, h - 15), 30, fill=(20, 32, 46, 255)); words(c, (w / 2, h * .87), 'OSTSEE', 800, 104, WHITE, gap=8)
def frail(c, r, w, h): c.rectangle((0, 0, w, h), fill=RED); c.rectangle((12, 12, w - 13, h - 13), outline=WHITE, width=7); words(c, (w / 2, h * .33), 'VORSICHT', 800, 100, WHITE, gap=5); words(c, (w / 2, h * .70), 'PORZELLAN', 700, 84, WHITE, gap=4)
def spa(c, r, w, h): c.ellipse((0, 0, w - 1, h - 1), fill=(28, 74, 58, 255)); c.ellipse((16, 16, w - 17, h - 17), outline=WHITE, width=7); words(c, (w / 2, h * .32), 'KUR', 800, 130, WHITE, gap=8); words(c, (w / 2, h * .56), 'SEIT 1885', 600, 58, WHITE); words(c, (w / 2, h * .73), 'ÜBERFÄLLIG', 700, 54, GOLD)
def badge(c, r, w, h): c.rounded_rectangle((0, 0, w - 1, h - 1), 14, fill=WHITE); c.rounded_rectangle((8, 8, w - 9, h - 9), 9, outline=INK, width=5); words(c, (w / 2, h * .34), 'AMT FÜR LICHT', 600, 50, INK, gap=3); words(c, (w / 2, h * .70), 'HERR LAMPE', 800, 74, INK, gap=3)
def ring(c, r, w, h):
    for d, k in ((c, (226, 214, 180, 255)), (r, 70)):
        for i, t in enumerate(('1:1,8 / 26 mm', 'GLUT', '1826', 'BLICK')): words(d, (w * (.125 + .25 * i), h * .5), t, 600, 40, k, gap=3)
        for i in range(48): d.line((w * i / 48, 0, w * i / 48, h * (.22 if i % 4 else .3)), fill=k, width=3)
def stamp(c, r, w, h): c.rectangle((0, 0, w, h), fill=(120, 14, 14, 255)); c.rectangle((16, 16, w - 17, h - 17), outline=WHITE, width=9); words(c, (w / 2, h / 2), 'GENEHMIGT', 800, 120, WHITE, gap=6)

BLUE = (16, 34, 74, 255)
def bulb(c, x, y, r, fill):
    c.ellipse((x - r, y - r, x + r, y + r), outline=fill, width=max(3, int(r / 7))); c.rectangle((x - r * .42, y + r * .95, x + r * .42, y + r * 1.55), fill=fill); c.line([(x - r * .35, y + r * .8), (x - r * .25, y), (x, y + r * .3), (x + r * .25, y), (x + r * .35, y + r * .8)], fill=fill, width=max(3, int(r / 9)), joint='curve')
    for i in range(7): a = math.pi * (1 + i / 6); c.line([(x + math.cos(a) * r * k, y + math.sin(a) * r * k) for k in (1.25, 1.55)], fill=fill, width=max(3, int(r / 8)))
def office(c, r, w, h):
    c.rounded_rectangle((0, 0, w - 1, h - 1), 30, fill=WHITE); c.rounded_rectangle((12, 12, w - 13, h - 13), 22, fill=BLUE); bulb(c, h * .62, h * .52, h * .19, WHITE); words(c, (w * .57, h * .38), 'AMT FÜR LICHT', 800, 186, WHITE, gap=14); words(c, (w * .57, h * .78), 'NEBENSTELLE MITTE  ·  ABTEILUNG ABSCHALTEN', 600, 62, WHITE, gap=3)
def ticket(c, r, w, h): c.rectangle((0, 0, w, h), fill=(238, 232, 214, 255)); words(c, (w / 2, h * .17), 'NUMMER', 600, 54, INK); words(c, (w / 2, h * .46), '0815', 800, 150, INK); c.line((20, h * .68, w - 20, h * .68), fill=INK, width=4); words(c, (w / 2, h * .82), 'vor Ihnen: 4711', 600, 40, INK)
def paper(c, r, w, h):
    c.rectangle((0, 0, w, h), fill=(240, 236, 222, 255)); c.rectangle((40, 40, w - 40, 150), fill=BLUE); words(c, (w / 2, 96), 'ANTRAG AUF LICHT', 800, 76, WHITE); words(c, (44, 184), 'Formular L 26, dreifach', 600, 40, INK, 'lm')
    for i, t in enumerate(('Name', 'Straße', 'Lampe', 'Grund', 'seit wann dunkel', 'Hund')): y = 250 + i * 62; c.rectangle((44, y - 18, 80, y + 18), outline=INK, width=4); words(c, (100, y), t, 500, 42, INK, 'lm'); c.line((376, y + 20, w - 44, y + 20), fill=(90, 96, 112, 255), width=3)
    for i in (1, 3): y = 250 + i * 62; c.line([(50, y - 12), (74, y + 12)], fill=(28, 62, 140, 255), width=6); c.line([(74, y - 12), (50, y + 12)], fill=(28, 62, 140, 255), width=6)
    words(c, (w / 2, h - 210), 'HIER STEMPELN', 700, 58, (168, 26, 20, 255)); c.rectangle((60, h - 280, w - 60, h - 60), outline=(168, 26, 20, 255), width=5)
def meter(text, low, step, each, ok):
    def f(c, r, w, h):
        m = w / 2; c.ellipse((0, 0, w, h), fill=WHITE); q = m * 1.25
        def at(a, rad): a = math.radians(a); return m + math.cos(a) * rad, q + math.sin(a) * rad
        c.arc((m - m * .86, q - m * .86, m + m * .86, q + m * .86), ok[0], ok[1], fill=(40, 120, 70, 255), width=26)
        for i in range(31): a = 210 + i * 4; c.line([at(a, m * k) for k in ((.70 if i % 5 == 0 else .78), .88)], fill=INK, width=8 if i % 5 == 0 else 4)
        for i in range(7): words(c, at(210 + i * 20, m * .99), str(low + i * step), 700, 46, INK)
        words(c, (m, m * 1.02), text, 800, 88, INK); words(c, (m, m * 1.62), each, 500, 36, INK)
    return f
def pull(c, r, w, h): c.rounded_rectangle((0, 0, w - 1, h - 1), 20, fill=RED); c.rounded_rectangle((10, 10, w - 11, h - 11), 13, outline=WHITE, width=6); words(c, (w / 2, h * .34), 'BITTE NUMMER ZIEHEN', 800, 92, WHITE, gap=3); words(c, (w / 2, h * .74), 'und Geduld mitbringen', 600, 62, WHITE, gap=2)
def tags(*names):
    def f(c, r, w, h):
        for i, t in enumerate(names): x = w * i / len(names); c.rounded_rectangle((x + 6, 4, x + w / len(names) - 6, h - 4), 10, fill=WHITE); words(c, (x + w / len(names) / 2, h / 2), t, 700, 50 if len(t) < 9 else 40, INK)
    return f
def knot(c, r, w, h):
    c.rounded_rectangle((0, 0, w - 1, h - 1), 18, fill=(20, 22, 26, 255)); cy = (96, 214, 236, 255); words(c, (40, h * .24), 'NETZKNOTEN MITTE', 700, 92, WHITE, 'lm', 0); words(c, (40, h * .54), 'Nachrüstung 2026, Abnahme offen', 500, 56, cy, 'lm'); words(c, (40, h * .80), 'Bitte nicht gießen', 600, 56, GOLD, 'lm')

def emblem(c, r, w, h):
    for d, k in ((c, GOLD), (r, 205)): bulb(d, w * .5, h * .50, h * .20, k); d.ellipse((8, 8, w - 9, h - 9), outline=k, width=12)

def law(c, r, w, h):
    c.rectangle((0, 0, w, h), fill=(244, 240, 228, 255)); words(c, (w / 2, h * .085), 'GESETZENTWURF', 800, 84, INK); words(c, (w / 2, h * .16), 'fertig formuliert', 600, 50, RED); c.line((44, h * .20, w - 44, h * .20), fill=INK, width=5)
    for i in range(3):
        y = h * (.245 + i * .165); words(c, (48, y), f'§ {i + 1}', 700, 50, INK, 'lm')
        for k in range(3): c.line((48, y + 42 + k * 25, w - (48 if k < 2 else 210), y + 42 + k * 25), fill=(96, 98, 104, 255), width=6)
    c.rectangle((w * .30, h * .29, w * .78, h * .315), fill=INK); c.rectangle((w * .12, h * .47, w * .52, h * .495), fill=INK)   # somebody has blackened who wrote it
    words(c, (48, h * .775), 'Der Minister:', 600, 46, INK, 'lm'); c.line((270, h * .79, w - 48, h * .79), fill=INK, width=4); words(c, (w * .68, h * .825), 'hier unterschreiben', 600, 36, RED)
def guest(c, r, w, h):
    c.rounded_rectangle((0, 0, w - 1, h - 1), 26, fill=WHITE); c.rounded_rectangle((0, 0, w - 1, h * .30), 26, fill=BLUE); c.rectangle((0, h * .18, w, h * .30), fill=BLUE); words(c, (w / 2, h * .155), 'HAUSAUSWEIS', 800, 96, WHITE, gap=8)
    c.rounded_rectangle((36, h * .38, 236, h * .92), 12, fill=(196, 202, 212, 255)); c.rounded_rectangle((76, h * .55, 196, h * .76), 10, fill=(92, 50, 24, 255)); c.arc((110, h * .48, 162, h * .62), 180, 360, fill=(92, 50, 24, 255), width=9)   # a picture of a briefcase
    for y, t, s in ((.45, 'AKTENKOFFER', 78), (.64, 'nur zum Essen', 60), (.83, 'seit 1999', 60)): words(c, (270, h * y), t, 700, s, INK, 'lm')

# what stands beside the knobs of the machine: (words, middle and size on a picture of its front that is 1400 wide), see lever.py
MACHINE = (('BITTE WARTEN', 121, 191, 116, 48), ('V', 291, 126, 32, 36), ('Hz', 119, 290, 44, 32), ('AUS · EIN', 812, 143, 96, 26), ('ZU', 746, 178, 40, 26), ('LEGISLATUR', 1148, 184, 176, 38), ('JAHRE', 1286, 242, 74, 32), ('MEHRHEIT', 1104, 571, 168, 34), ('SCHULDEN', 1121, 708, 168, 28), ('DUNKEL', 172, 731, 72, 28), ('HELL', 172, 824, 72, 28), ('STIMMUNG', 729, 829, 156, 30))
def small(text):
    def f(c, r, w, h):
        c.rectangle((0, 0, w, h), fill=(24, 25, 27, 255)); c.rectangle((3, 3, w - 4, h - 4), outline=(150, 146, 130, 255), width=2); lines = text.split(' ') if h > 90 else [text]
        for i, t in enumerate(lines): words(c, (w / 2, h * (i + .5) / len(lines) + 1), t, 700, int(min(h / len(lines) * .74, 2.1 * w / max(2, len(t)))), WHITE)
    return f


for name, *q in (('plate', 8, 8, 512, 288, plate), ('dial', 536, 8, 384, 384, dial), ('board', 936, 8, 512, 704, board), ('service', 8, 312, 256, 192, service), ('rating', 8, 520, 512, 320, rating), ('bolt', 280, 312, 128, 192, bolt), ('made', 8, 856, 760, 88, cut('HAUPTSICHERUNG  ·  BERLIN 1885', 700, 104, 6)), ('sea', 1464, 8, 288, 352, sea), ('frail', 1464, 376, 352, 160, frail), ('spa', 1464, 552, 256, 256, spa),
                 ('badge', 1464, 824, 256, 104, badge), ('ring', 8, 960, 1400, 56, ring), ('stamp', 536, 408, 384, 112, stamp), ('cast', 8, 1032, 700, 80, cut('STÄDTISCHE GASWERKE 1826', 700, 96, 6, (0, 0, 0, 0))),
                 ('office', 8, 1130, 1000, 176, office), ('ticket', 1024, 1130, 144, 192, ticket), ('form', 1184, 1130, 320, 440, paper), ('volt', 1520, 1130, 256, 256, meter('V', 0, 100, 'Volt', (298, 320))), ('hertz', 1784, 1130, 256, 256, meter('Hz', 47, 1, 'Takt der Stadt', (262, 278))), ('pull', 8, 1320, 480, 120, pull),
                 ('tagsA', 504, 1332, 660, 48, tags('KANZLERAMT', 'BUNDESTAG', 'FINANZEN', 'SPÄTI', 'CLUB', 'DÖNER')), ('tagsB', 504, 1390, 660, 48, tags('OPPOSITION', 'VERKEHR', 'AMT', 'U-BAHN', 'TEGEL', 'RESERVE')), ('lit', 8, 1456, 760, 84, cut('LICHT FÜR BERLIN  ·  1885', 700, 104, 6)), ('knot', 8, 1556, 480, 200, knot), ('emblem', 504, 1556, 256, 256, emblem), ('law', 1728, 552, 312, 441, law), ('guest', 768, 1600, 400, 220, guest), *((f'm{i}', 8 + i % 6 * 300, 1830 + i // 6 * 90, round(w * 1.6), round(h * 1.6), small(t)) for i, (t, _, _, w, h) in enumerate(MACHINE))): put(name, *q)
hue.save(WORK / 'hue.png'); high.save(WORK / 'high.png'); (WORK / 'art.json').write_text(json.dumps(at)); (WORK / 'machine.json').write_text(json.dumps(MACHINE)); print('PRINTS', len(at))
