# python -I tools/site/webp.py <work> src/world/view/site: the four sheets of build.py as webp; needs Pillow
import site, sys; sys.path.append(site.getusersitepackages()); from PIL import Image; src, out = sys.argv[1:]
for name, q in (('own', 84), ('own-n', 86), ('raw', 84), ('raw-n', 86)): Image.open(f'{src}/{name}.png').convert('RGB').save(f'{out}/{name}.webp', quality=q, method=4)
