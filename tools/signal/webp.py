# python -I tools/signal/webp.py <work> <out> public/assets/signal: the model and its two sheets, half as fine as they were baked; needs Pillow
import shutil, site, sys; from pathlib import Path; sys.path.append(site.getusersitepackages()); from PIL import Image
work, out, to = map(Path, sys.argv[1:]); to.mkdir(parents=True, exist_ok=True); shutil.copy(out / 'site.glb', to / 'signal.glb')
for name, as_, q in (('own', 'signal', 84), ('own-n', 'signal-n', 86)): Image.open(work / f'{name}.png').convert('RGB').resize((2048, 2048), Image.BOX).save(to / f'{as_}.webp', quality=q, method=6)
print({f.name: f.stat().st_size for f in to.iterdir()})
