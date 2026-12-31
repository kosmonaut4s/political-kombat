"""Puts what build.py and band.py have made where the game reads it: `python -I tools/fountain/pack.py <folder> public/assets/fountain`. The model goes the same way as the figures on the domes, the sheets become webp, each of them once more in half its size for weak devices."""
import os, runpy, site, sys
sys.path.append(site.getusersitepackages())
from PIL import Image

src, out = sys.argv[1:]; sys.argv = ['pack.py', src, out, 'fountain']; runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../domes/pack.py'))
for name, sheet, part, quality in (('light', 'light', 1, 90), ('light-low', 'light', 2, 86), ('band', 'band', 1, 84), ('band-low', 'band', 2, 80), ('band-fine', 'band-fine', 1, 80)):
    im = Image.open(f'{src}/{sheet}.png').convert('RGB'); im = im.resize((im.width // part, im.height // part), Image.LANCZOS) if part > 1 else im; im.save(f'{out}/{name}.webp', quality=quality, method=6); print(name, im.size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'kB')
