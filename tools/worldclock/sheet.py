"""
The two bands of the drum as a picture: `python -I tools/worldclock/sheet.py <folder>` writes names.png. Red: the letters, cut through the metal like with a knife; green: the map of the world that is etched into it.
Four strips below each other: upper band fields 0-11, 12-23, then the lower band. A field is as wide as on the clock, seen from outside, its middle at 15 degrees times its number.
"""
import json, math, os, re, site, sys
sys.path.append(site.getusersitepackages()); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
from land import land

W, H = 4096, 2048; PART = W / 12; ROW = H // 4; plan = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/world/city/worldClock.ts'), encoding='utf8').read()
FIELDS = json.loads(re.search(r'\bFIELDS = (\[.*?\n\]) as const', plan, re.S)[1])
# each letter as strokes on a field of 4 by 6, y downwards: every stroke has its own two ends and gets a width of its own at each of them
S = {'A': '0,6 1.7,0|4,6 2.3,0|.8,4.2 3.2,4.2', 'B': '.4,0 .4,6|.4,.3 3,.5 3.2,2.2 .6,2.9|.6,2.9 3.7,3.4 3.5,5.4 .4,5.7', 'C': '3.7,.9 2.2,.2 .5,1.6 .4,4.3 2,5.8 3.7,5.1', 'D': '.4,0 .4,6|.4,.3 2.6,.6 3.7,2.4 3.5,4.2 2.2,5.6 .4,5.7', 'E': '.5,0 .5,6|.5,.3 3.6,.3|.5,2.9 3,2.9|.5,5.7 3.7,5.7', 'F': '.5,0 .5,6|.5,.3 3.7,.3|.5,3 3,3',
     'G': '3.6,.9 2.2,.2 .5,1.6 .4,4.3 2,5.8 3.6,5.2 3.6,3.3 2.2,3.3', 'H': '.4,0 .4,6|3.6,0 3.6,6|.4,3 3.6,3', 'I': '.5,0 .5,6', 'J': '3,0 3,4.6 1.9,5.7 .3,5', 'K': '.4,0 .4,6|3.5,0 .6,3.2|1.4,2.5 3.7,6', 'L': '.5,0 .5,6|.5,5.7 3.5,5.7', 'M': '.3,6 .6,0|.6,.2 2.2,3.8|2.2,3.8 3.8,.2|3.8,0 4.1,6', 'N': '.4,6 .4,0|.4,.2 3.6,5.8|3.6,6 3.6,0',
     'O': '2,.2 .5,1.5 .4,4.4 2,5.8 3.6,4.4 3.5,1.5 2,.2', 'P': '.5,0 .5,6|.5,.3 3.3,.6 3.5,2.5 .6,3.4', 'Q': '2,.2 .5,1.5 .4,4.4 2,5.8 3.6,4.4 3.5,1.5 2,.2|2.4,4.2 3.9,6.2', 'R': '.5,0 .5,6|.5,.3 3.3,.6 3.4,2.4 .6,3.1|1.7,3 3.8,6', 'S': '3.5,.9 2,.2 .6,1.3 .9,2.5 3,3.4 3.5,4.8 2.1,5.8 .4,5', 'T': '0,.3 3.9,.3|2,.3 2,6', 'U': '.4,0 .5,4.6 2,5.8 3.5,4.6 3.6,0', 'V': '0,0 1.9,6|3.9,0 2,6',
     'W': '0,0 1.1,6|1.1,5.8 2.3,1.4|2.3,1.4 3.5,5.8|3.5,6 4.6,0', 'X': '.2,0 3.7,6|3.7,0 .1,6', 'Y': '.1,0 2,3|3.9,0 2,3|2,2.8 2,6', 'Z': '.3,.3 3.6,.3|3.6,.3 .3,5.7|.3,5.7 3.8,5.7', '.': '.5,5.3 .5,6', '-': '.2,3.1 2,3.1', '+': '.3,3 3.1,3|1.7,1.6 1.7,4.4', "'": '.6,0 .3,1.6', '3': '.4,.4 3.3,.3|3.3,.3 1.6,2.5|1.6,2.5 3.5,3.6 3.2,5.2 1.7,5.8 .3,5.1', '0': '2,.2 .5,1.5 .4,4.4 2,5.8 3.6,4.4 3.5,1.5 2,.2'}
WIDE = {'I': 1, '.': 1, "'": 1, '-': 2.2, 'M': 4.4, 'W': 4.6, 'J': 3.4, 'L': 3.6, '+': 3.4}
rng = np.random.default_rng(1969)


def write(d, text, x, y, high, most):
    """in the middle of x, from y downwards; no two letters come out the same"""
    s = high / 6; bare = {'Ä': 'A', 'Ö': 'O', 'Ü': 'U'}; wide = lambda c: 2. if c == ' ' else WIDE.get(bare.get(c, c), 4) + 1.05; full = sum(map(wide, text)) - 1.05; sx = min(s, most / full); at = x - full * sx / 2
    for c in text:
        if c != ' ':
            lean, up, big = rng.normal(0, .035), rng.normal(0, .14), 1 + rng.normal(0, .035); place = lambda u, v: np.array([at + (u + lean * (3 - v)) * sx * big, y + (v * big + up) * s])
            for stroke in S[bare.get(c, c)].split('|'):
                pts = [tuple(float(v) for v in q.split(',')) for q in stroke.split()]
                for (a, b), (e, f) in zip(pts, pts[1:]):
                    p, q = place(a, b), place(e, f); l = np.linalg.norm(q - p) + 1e-6; n = np.array([-(q - p)[1], (q - p)[0]]) / l; t = (q - p) / l * .3 * sx; w0, w1 = [(.5 + rng.normal(0, .075)) * (s * .55 + sx * .45) for _ in '01']; d.polygon([tuple(p - t + n * w0), tuple(q + t + n * w1), tuple(q + t - n * w1), tuple(p - t - n * w0)], fill=255)
            if c in bare:
                for u in (1, 3): m = place(u, -1.35); r = .5 * s; d.polygon([tuple(m + (-r, -r * .8)), tuple(m + (r * .9, -r)), tuple(m + (r, r)), tuple(m + (-r * 1.1, r * .8))], fill=255)
        at += wide(c) * sx


def names():
    k = 3; im = Image.new('L', (W * k, H * k)); d = ImageDraw.Draw(im)
    for f, (up, low) in enumerate(FIELDS):
        for band, lines in enumerate((up, low)):
            if not lines: continue
            row = band * 2 + f // 12; x = (f % 12 + .5) * PART; step, high = (52, 32) if len(lines) < 8 else (49, 30); y = row * ROW + (.46 if band == 0 else .47) * ROW - (len(lines) * step - (step - high)) / 2
            for i, t in enumerate(lines): write(d, t, x * k, (y + i * step) * k, high * k, PART * .84 * k)
    return np.asarray(im.resize((W, H), Image.BOX), np.float32) / 255


def world():
    """the north on the upper band and the south on the lower one; what lies between them is behind the hours"""
    a = land(3600, 1800, 1.6); res = np.zeros((H, W), np.float32); from scipy.ndimage import map_coordinates
    for row in range(4):
        lat = np.linspace(80, 25, ROW) if row < 2 else np.linspace(17, -57, ROW); lon = ((np.arange(W) + .5) / PART - .5 + (row % 2) * 12) * 15; y, x = np.meshgrid((90 - lat) * 10, ((lon + 180) % 360) * 10, indexing='ij'); res[row * ROW:(row + 1) * ROW] = map_coordinates(a, [y, x], order=1, mode='grid-wrap')
    return res


if __name__ == '__main__':
    n, m = names(), world(); a = np.stack([n, m, np.zeros_like(n)], -1); Image.fromarray((a * 255 + .5).astype(np.uint8)).save(f'{sys.argv[1]}/names.png')
    t = np.where(n[..., None] > .5, .08, np.where(m[..., None] > .5, .5, .8)); Image.fromarray((t.repeat(3, 2) * 255).astype(np.uint8)).resize((2048, 1024), Image.LANCZOS).save(f'{sys.argv[1]}/names-look.png')
