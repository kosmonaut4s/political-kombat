"""Puts the pictures of shops.py on two sheets of three by four fields: python tools/shops/pack.py <folder>"""
import sys
from pathlib import Path
from PIL import Image
src, out, w, h = Path(sys.argv[1]), Path(__file__).parents[2] / 'public/assets/shops', 928, 512
for which, mode in (('back', 'RGB'), ('front', 'RGBA')):
    sheet = Image.new(mode, (3 * w, 4 * h))
    for i in range(12): sheet.paste(Image.open(src / f'{i:02d}-{which}.png').convert(mode), (i % 3 * w, i // 3 * h))
    sheet.save(out / f'{which}.webp', quality=82, alpha_quality=90, method=6); print(which, (out / f'{which}.webp').stat().st_size)
