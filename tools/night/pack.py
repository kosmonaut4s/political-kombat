"""Puts the offices of rooms.py on two sheets, each once more at half its size for weak machines: `python -I tools/night/pack.py <work> public/assets/night`, and before rooms.py the plan for its board: `... pack.py <work> board`. Needs Pillow, NumPy and SciPy."""
import math, os, site, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt

WORK, OUT = sys.argv[1:3]; EACH = 512


def board():
    """The plan: everything leads round in a circle. It has no words, so nobody has to translate it."""
    im = Image.new('RGB', (1440, 880), '#f4f6f5'); d = ImageDraw.Draw(im); n, r = 7, (470, 300); pts = [(560 + r[0] * math.cos(i * 2 * math.pi / n - 1.5), 440 + r[1] * math.sin(i * 2 * math.pi / n - 1.5)) for i in range(n)]
    def arrow(a, b, c, w=9):
        d.line([a, b], fill=c, width=w); t = math.atan2(b[1] - a[1], b[0] - a[0])
        for s in (-.5, .5): d.line([b, (b[0] - 34 * math.cos(t + s), b[1] - 34 * math.sin(t + s))], fill=c, width=w)
    for i, p in enumerate(pts): q = pts[(i + 1) % n]; far = math.dist(p, q); u = ((q[0] - p[0]) / far, (q[1] - p[1]) / far); arrow((p[0] + u[0] * 85, p[1] + u[1] * 62), (q[0] - u[0] * 92, q[1] - u[1] * 68), ['#1b3fa8', '#c22734'][i % 2])
    for i, p in enumerate(pts): d.rounded_rectangle([p[0] - 78, p[1] - 44, p[0] + 78, p[1] + 44], 12, outline='#1d2430', width=7, fill=['#fff3a8', '#ffffff', '#c9f0d4'][i % 3]); d.line([p[0] - 48, p[1] - 10, p[0] + 48, p[1] - 12], fill='#39404d', width=6); d.line([p[0] - 48, p[1] + 14, p[0] + 20, p[1] + 13], fill='#39404d', width=6)
    d.ellipse([440, 350, 680, 530], outline='#c22734', width=10); d.line([500, 440, 620, 440], fill='#c22734', width=10)
    for k in range(5): y = 150 + k * 130; d.rectangle([1170, y, 1210, y + 40], outline='#1d2430', width=6); d.line([1240, y + 14, 1370, y + 12], fill='#39404d', width=6); d.line([1240, y + 32, 1330, y + 32], fill='#39404d', width=6)
    d.line([1172, 160, 1188, 186, 1222, 138], fill='#1c8a47', width=10); im.save(f'{WORK}/work/tafel.png')


def tile(name, clear):
    im = Image.open(f'{WORK}/work/{name}.png').convert('RGBA').resize((EACH, EACH), Image.LANCZOS)
    if not clear: return im.convert('RGB')
    # what cannot be seen has the colour of what is next to it, or dark edges would appear at a distance
    a = np.array(im); _, (y, x) = distance_transform_edt(a[..., 3] < 24, return_indices=True); a[..., :3] = a[y, x, :3]; return Image.fromarray(a)


if OUT == 'board': board(); sys.exit()
walls = Image.new('RGB', (EACH * 3, EACH * 3)); things = Image.new('RGBA', (EACH * 8, EACH * 4))
for i in range(9): walls.paste(tile(f'r{i}-back', False), (i % 3 * EACH, i // 3 * EACH))
for i in range(8):
    for row, name in enumerate(('mid0', 'mid1', 'mid2', 'near')): things.paste(tile(f'r{i}-{name}', True), (i * EACH, row * EACH))
for im, name, quality in ((walls, 'walls', 86), (things, 'things', 84)):
    for low in (1, 2): f = f'{OUT}/{name}{"-low" if low == 2 else ""}.webp'; im.resize((im.width // low, im.height // low), Image.LANCZOS).save(f, quality=quality, alpha_quality=90, method=6, exact=True); print(f, os.path.getsize(f) // 1024, 'kB')
