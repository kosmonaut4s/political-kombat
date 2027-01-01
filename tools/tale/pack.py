"""Step 3 of 3: the sheets as webp, each once more at half its size for weak machines, and the models: `python -I tools/tale/pack.py <work> public/assets/tale lantern fuse clerk`. Needs Pillow."""
import os, shutil, site, sys
sys.path.append(site.getusersitepackages())
from PIL import Image

src, out, *names = sys.argv[1:]
for n in names:
    shutil.copyfile(f'{src}/{n}.glb', f'{out}/{n}.glb'); all_ = [f'{n}.glb']
    # colour and small forms in full, what it is made of at half: that changes slowly
    # small forms need the better quality: below it a smooth sheet of iron shines in squares
    for part, quality, by in (('', 84, 1), ('-n', 92, 1), ('-m', 82, 2)):
        im = Image.open(f'{src}/{n}{part}.png').convert('RGB')
        for low in (1, 2): size = im.width // by // low; f = f'{n}{part}{"-low" if low == 2 else ""}.webp'; im.resize((size, size), Image.LANCZOS).save(f'{out}/{f}', quality=quality, method=6, use_sharp_yuv=True); all_.append(f)
    print(n, {f: os.path.getsize(f'{out}/{f}') // 1024 for f in all_}, 'kB, whole', sum(os.path.getsize(f'{out}/{f}') for f in all_) // 1024)
