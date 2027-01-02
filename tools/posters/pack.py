"""Puts the faces of faces.py onto one sheet for the game, and how deep they lie onto a second one: python -I tools/posters/pack.py <work> <public/assets/posters>"""
import pathlib, site, sys
sys.path.append(site.getusersitepackages())
from PIL import Image
from scipy.ndimage import uniform_filter
import numpy as np

WORK, TO = map(pathlib.Path, sys.argv[1:3]); TO.mkdir(parents=True, exist_ok=True)
FACES, COLUMNS, W, H = 'm1 f1 m2 f3 m4 f4 m6 m7'.split(), 4, 640, 800
hue, deep = (Image.new(m, (COLUMNS * W, H * 2)) for m in ('RGBA', 'L'))
for i, f in enumerate(FACES):
    a, d = Image.open(WORK / f'{f}.png').convert('RGBA'), np.asarray(Image.open(WORK / f'{f}-deep.png').convert('RGBA')).astype(float)
    # beyond the outline the depth goes on as it was there: otherwise every outline would have a hem
    g, k = d[..., 0] * (d[..., 3] > 250), (d[..., 3] > 250).astype(float)
    for _ in range(48):
        s, n = uniform_filter(g, 5), uniform_filter(k, 5); hole = (k < .5) & (n > .01); g[hole] = (s / np.maximum(n, .01))[hole]; k[hole] = 1
    g[k < .5] = 0; p = (i % COLUMNS * W, i // COLUMNS * H)
    c = np.asarray(a).copy(); rgb = Image.fromarray(c[..., :3]); m = c[..., 3] > 8; c[~m] = 0; hue.paste(Image.fromarray(c).resize((W, H), Image.LANCZOS), p); deep.paste(Image.fromarray(g.clip(0, 255).astype('uint8')).resize((W, H), Image.LANCZOS), p)
for n, k in (('', 1), ('-low', .5)):
    size = (round(hue.width * k), round(hue.height * k)); hue.resize(size, Image.LANCZOS).save(TO / f'faces{n}.webp', quality=88, method=6, alpha_quality=90); deep.resize((size[0] // 2, size[1] // 2), Image.LANCZOS).convert('RGB').save(TO / f'depth{n}.webp', quality=90, method=6)
print({p.name: p.stat().st_size for p in TO.iterdir()})
