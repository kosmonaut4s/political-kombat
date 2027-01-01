"""
What stands before Bellevue Palace for appointments, all of it from Poly Haven, CC0: "Brass Candleholders" (Tina), "Fancy Picture Frame 02" (Rob Tuytel, Rico Cilliers) around the certificate,
and "Horse Statue 01" (Rico Cilliers), the white horse of bureaucracy, as the handle of the stamp.

  python -I tools/office/parts.py <site-packages with numpy, PIL> <folder with the three downloads, and in duenn/ what thin.py has written> <assets>

  office.glb (lamp, frame, horse, each also -far, and tips with one corner for each flame), and for each a picture with colour and metal, one (-n) with normal, rough and hollow, and both with -low
  `_LAMP`: of the candleholder, which of the six steps of light a corner belongs to (1 to 6, in sixths), and how much it glows when that one is lit
"""
import sys
sys.path.append(sys.argv[1]); sys.path.insert(0, __file__.replace('\\', '/').rsplit('/', 2)[0] + '/vote')
from pathlib import Path
import numpy as np
from PIL import Image
from glb import load, paint, write

FROM, TO = Path(sys.argv[2]), Path(sys.argv[3]); TO.mkdir(parents=True, exist_ok=True); out = []
def put(name, P, N, U, F, lamp=None):
    N = N / np.linalg.norm(N, axis=1, keepdims=True); out.append((name, dict(POSITION=P, NORMAL=N, TEXCOORD_0=U, _LAMP=np.zeros((len(P), 4)) if lamp is None else lamp), F)); print(name, len(P), len(F), 'from', P.min(0).round(3), 'to', P.max(0).round(3))
def picture(folder, file): return np.asarray(Image.open(FROM / folder / 'textures' / f'{file}_2k.jpg').convert('RGB'))
def one(path):
    P, N, U, F = [], [], [], []; n = 0
    for _, _, p, q, u, f in load(path): P.append(p); N.append(q); U.append(u); F.append(f + n); n += len(p)
    return [np.concatenate(a) for a in (P, N, U, F)]

# the flames stand over seven candles: one in the middle and six around it, and the one in the middle is lit together with the first of them
art = [picture('brass_candleholders', f'brass_candleholders_03_{k}') for k in ('diff', 'nor_gl', 'arm')]; paint(TO, 'lamp', *art)
flames = next(p for name, m, p, *_ in load(FROM / 'brass_candleholders' / 'brass_candleholders.gltf') if name == 'brass_candleholder_03' and m == 1) - (.4, 0, 0); tips = []
while len(flames): near = np.hypot(*(flames - flames[0])[:, (0, 2)].T) < .02; tips.append(flames[near].mean(0)); flames = flames[~near]
tips = np.array(sorted(tips, key=lambda p: (np.hypot(p[0], p[2]) > .05, np.arctan2(p[2], p[0]) % (2 * np.pi - .01)))); step = np.array([1, 1, 2, 3, 4, 5, 6]); assert len(tips) == 7, tips
at = lambda a, U: a[np.clip((U[:, 1] * 2047).astype(int), 0, 2047), np.clip((U[:, 0] * 2047).astype(int), 0, 2047)].astype(int)
for end in ('', '-far'):
    P, N, U, F = one(FROM / 'duenn' / f'lamp{end}.glb'); P = P - ((.4, 0, 0) if P[:, 0].mean() > .2 else 0); near = np.hypot(P[:, None, 0] - tips[None, :, 0], P[:, None, 2] - tips[None, :, 2]); which = near.argmin(1); colour = at(art[0], U)
    wax = (near.min(1) < .021) & (at(art[2], U)[:, 2] < 70) & (colour.min(1) > 90) & (P[:, 1] > tips[which, 1] - .2); lamp = np.zeros((len(P), 4))
    lamp[:, 0] = np.where((np.hypot(P[:, 0], P[:, 2]) > .05) | wax, step[which] / 6, 0); lamp[:, 1] = np.where(wax, np.clip(1 - (tips[which, 1] - P[:, 1] - .012) / .17, .3, 1), 0)
    print('wax', [(int(((which == i) & wax).sum()), (P[(which == i) & wax][:, 1].min().round(3), P[(which == i) & wax][:, 1].max().round(3)) if ((which == i) & wax).any() else None) for i in range(7)]); put(f'lamp{end}', P, N, U, F, lamp)
lamp = np.zeros((7, 4)); lamp[:, 0] = step / 6; put('tips', tips, np.tile([0., 1, 0], (7, 1)), np.zeros((7, 2)), np.array([[0, 1, 2], [3, 4, 5], [6, 5, 4]]), lamp)

# the frame is gilded: the file has no picture of that
rough = picture('fancy_picture_frame_02', 'fancy_picture_frame_02_rough')[:, :, 0]; paint(TO, 'frame', picture('fancy_picture_frame_02', 'fancy_picture_frame_02_diff'), picture('fancy_picture_frame_02', 'fancy_picture_frame_02_nor_gl'), np.dstack([np.full_like(rough, 255), (rough * .8).astype(np.uint8), np.full_like(rough, 225)]))
paint(TO, 'horse', *(picture('horse_statue_01', f'horse_statue_01_{k}') for k in ('diff', 'nor_gl', 'arm')))
for name in ('frame', 'horse'):
    for end in ('', '-far'): P, N, U, F = one(FROM / 'duenn' / f'{name}{end}.glb'); put(name + end, P, N, U, F)
write(TO / 'office.glb', out)
