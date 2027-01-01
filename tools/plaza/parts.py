"""
What Alexanderplatz gets back, step 2 of 2: one file with all models and two sheets, `own` for what build.py has made of boards, `raw` for the free models; each as colour and as slopes with roughness.

  python -I tools/plaza/parts.py <folder with the downloads> <work with plaza.npz> public/assets/plaza

Free models from Poly Haven, all CC0: see ASSET_REGISTER.md. Needs numpy, scipy and Pillow.
"""
import io, json, math, site, struct, sys
from pathlib import Path
sys.path.append(site.getusersitepackages()); sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'vote'))
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from glb import write
SRC, WORK, TO = map(Path, sys.argv[1:4]); TO.mkdir(parents=True, exist_ok=True); data = np.load(WORK / 'plaza.npz'); rng = np.random.default_rng(5); SIDE = 2048; LEAF = 7

# ---------- the sheet of the free models: squares, in quarters of 1024 (column, row, width) ----------
SQUARE = {'sofa_02': (0, 0, 2), 'drum-kit': (2, 0, 2), 'studio-monitor-speaker': (0, 2, 2), 'electric-guitar': (2, 2, 1), 'bass-guitar': (3, 2, 1), 'guitar-amplifier': (2, 3, 1), 'synthesizer-keyboard': (3, 3, 1), 'microphone-stand': (4.5, 7, .5), 'handheld-stage-microphone': (4, 7.5, .5), 'flower_gazania': (4, 0, 2), 'flower_ursinia': (6, 0, 2), 'periwinkle_plant': (4, 2, 2), 'shrub_03': (6, 2, 2), 'outdoor_table_chair_set_01_chair': (0, 4, 2), 'outdoor_table_chair_set_01_table': (2, 4, 2), 'Television_01': (4, 4, 2), 'cardboard_box_01': (6, 4, 2),
          'old_tyre': (0, 6, 1), 'trashbag': (1, 6, 1), 'wicker_basket_01': (2, 6, 1), 'food_apple_01': (3, 6, 1), 'food_lime_01': (0, 7, 1), 'food_pomegranate_01': (1, 7, 1), 'food_pears_asian_01': (2, 7, 1), 'wooden_lantern_01': (3, 7, 1), 'jug_01': (4, 6, 1), 'standing_chalkboard_01_frame': (5, 6, 1), 'standing_chalkboard_01_board': (4, 7, .5), 'menu': (6, 6, 2)}
hue, fine, METAL = np.full((SIDE, SIDE, 3), 60, 'u1'), np.full((SIDE, SIDE, 3), (128, 128, 200), 'u1'), {}
def lay(name, c, f): x, y, w = (int(k * 256) for k in SQUARE[name]); hue[y:y + w, x:x + w] = np.asarray(Image.fromarray(c).resize((w, w), Image.LANCZOS)); fine[y:y + w, x:x + w] = np.asarray(Image.fromarray(f).resize((w, w), Image.LANCZOS))
for name in SQUARE:
    if name == 'menu': continue
    if (glb := SRC / 'buehne' / 'mint' / name / f'{name}.glb').exists():   # its three pictures are in the file
        b = glb.read_bytes(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); part = lambda i: np.asarray(Image.open(io.BytesIO(b[28 + n + (v := j['bufferViews'][j['images'][i]['bufferView']]).get('byteOffset', 0):][:v['byteLength']])).convert('RGB').resize((1024, 1024), Image.LANCZOS)); c, a, n = part(0), part(1), part(2); lay(name, c, np.dstack([n[..., 0], n[..., 1], a[..., 1]])); METAL[name] = a[..., 2]; continue
    folder = next(p for p in SRC.iterdir() if p.is_dir() and name.startswith(p.name)); c, n, a = (np.asarray(Image.open(next(f for k in ks for f in [folder / 'textures' / f'{name}_{k}_1k.jpg'] if f.exists())).convert('RGB')) for ks in (('diff', 'color', 'col'), ('nor_gl',), ('arm', 'rough')));
    if not (folder / 'textures' / f'{name}_arm_1k.jpg').exists(): a = a * np.array([1, 1, 0], 'u1')   # only how rough it is: no metal
    f = np.dstack([n[..., 0], n[..., 1], a[..., 1]])
    # around the leaves the picture is black, and from far away that would come in at their edges: what is nearest goes on there
    if name in ('flower_gazania', 'flower_ursinia', 'periwinkle_plant', 'shrub_03'): i = ndimage.distance_transform_edt(ndimage.binary_erosion(c.max(2) < 14, iterations=2, border_value=1), return_distances=False, return_indices=True); c, f = c[tuple(i)], f[tuple(i)]
    if name == 'sofa_02': c = (255 * (c / 255) ** .68).astype('u1')   # nearly black, nobody would see it at night
    lay(name, c, f); METAL[name] = a[..., 2]
# what the café has today, in chalk
g = Image.new('L', (1024, 1024), 0); d = ImageDraw.Draw(g); font = lambda s: ImageFont.truetype(sys.argv[4], s)
for y, s, t in ((110, 150, 'CAFÉ FORMLOS'), (290, 74, 'Heute ohne Termin:'), (420, 96, 'Kaffee, schwarz-rot'), (540, 96, 'Kaffee, schwarz-grün'), (660, 96, 'Kuchen für alle 3,50'), (830, 62, 'Bearbeitungszeit: 3 Minuten')): d.text((512, y), t, 255, font(s), 'mm')
for y in (205, 760): d.line([(150, y), (874, y + 4)], 255, 7)
dust = ndimage.gaussian_filter(rng.random((1024, 1024)), 1.1); dust = (dust - dust.min()) / np.ptp(dust); chalk = np.asarray(g) / 255 * np.clip(dust * 2.6 - .5, .15, 1); wiped = ndimage.gaussian_filter(rng.random((1024, 1024)), (14, 60)); wiped = (wiped - wiped.min()) / np.ptp(wiped)
lay('menu', (np.array([24, 30, 29]) + wiped[..., None] * 22 + chalk[..., None] * np.array([205, 202, 190])).clip(0, 255).astype('u1'), np.dstack([np.full((1024, 1024), 128), np.full((1024, 1024), 128), 205 + chalk * 40]).astype('u1'))

# ---------- the models ----------
out = []
def keep(name, sheet, *parts):
    """`parts`: places, normals, places on the sheet with 0 at the bottom, and for each corner its light and how much of a metal it is."""
    P, N, U, W = (np.concatenate(a) for a in zip(*parts)); N = np.nan_to_num(N / np.maximum(1e-6, np.linalg.norm(N, axis=1, keepdims=True))); W = np.c_[W[:, 0], W[:, 1] * 255, W * 0].round()
    q = np.hstack([(P * 10000).round(), (N * 127).round(), (U * 65535).round(), W]); _, one, back = np.unique(q, axis=0, return_index=True, return_inverse=True); order = np.argsort(one); rank = np.empty_like(order); rank[order] = np.arange(len(order)); F = rank[back.ravel()].reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]; one = one[order]
    out.append((name, dict(POSITION=P[one], NORMAL=N[one], TEXCOORD_0=U[one], _PART=W[one]), F, dict(sheet=sheet))); print(f'{name:14}{sheet:5}{len(F):7} triangles {len(one):7} corners', P.min(0).round(2), P.max(0).round(2))
def own(name): k = f'own/{name}/'; return [data[k + e].astype(float) for e in 'PNUW']
def raw(folder, *parts, light=0, foot=True):
    """The parts of a download as one, with its middle and its foot at 0."""
    got = []
    for key in sorted({k.rsplit('/', 1)[0] for k in data.files if k.startswith(f'raw/{folder}/')}):
        if parts and not any(key.endswith(p) for p in parts): continue
        P, N, U, M = (data[f'{key}/{e}'] for e in 'PNUM'); U = U % 1.0000001; V, metal = U.copy(), np.zeros(len(U))
        for m in np.unique(M):
            name = str(m); q = M == m
            if name not in SQUARE: name = folder   # the pane of a lantern
            x, y, w = SQUARE[name]; a = METAL[name]; u = U[q]; i = np.clip((u * (a.shape[1], a.shape[0])).astype(int), 0, a.shape[0] - 1); metal[q] = a[a.shape[0] - 1 - i[:, 1], i[:, 0]] / 255; V[q] = np.c_[(x + u[:, 0] * w) / 8, 1 - (y + (1 - u[:, 1]) * w) / 8]
        got.append([P.astype(float), N.astype(float), V, np.c_[np.full(len(P), light), metal]])
    P, N, U, W = (np.concatenate(a) for a in zip(*got))
    if foot: lo, hi = P.min(0), P.max(0); P = P - ((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2)
    return [P, N, U, W]
def moved(part, x=0, y=0, z=0, yaw=0, k=1, tilt=0):
    c, s, a, b = math.cos(yaw), math.sin(yaw), math.cos(tilt), math.sin(tilt); m = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) @ np.array([[1, 0, 0], [0, a, -b], [0, b, a]]); P, N, U, W = part; return [P * k @ m.T + (x, y, z), N @ m.T, U, W]
for n in ('tub', 'tubLight', 'bench', 'benchLight', 'parasol', 'parasolShut', 'parasolLight', 'stall', 'stallLight'): keep(n, 'own', own(n))
for n, folder, parts in (('gazania', 'flower_gazania', 'efgh'), ('ursinia', 'flower_ursinia', 'abc'), ('periwinkle', 'periwinkle_plant', '123'), ('shrub', 'shrub_03', 'ab')):
    for i, p in enumerate(parts): keep(f'{n}{i}', 'raw', raw(folder, f'_{p}_LOD0', f'_0{p}_LOD0', f'shrub_03_{p}', light=LEAF))
keep('table', 'raw', raw('outdoor_table_chair_set_01', 'table'))
# the seat looks to -z, to the table in front of it
chair = raw('outdoor_table_chair_set_01', 'chair_01'); keep('chair', 'raw', chair)
for n, folder in (('sofa', 'sofa_02'), ('tv', 'Television_01'), ('tyre', 'old_tyre'), ('trash', 'trashbag'), ('carton', 'cardboard_box_01')): keep(n, 'raw', raw(folder))
# the slate with what there is today
board = raw('standing_chalkboard_01'); key = 'raw/standing_chalkboard_01/standing_chalkboard_01/'; P, N, M = (data[key + e] for e in 'PNM'); lo, hi = P.min(0), P.max(0); P = P - ((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2)
q = np.char.endswith(M.astype(str), 'board') & (N[:, 2] > .5); n = N[q].mean(0); n /= np.linalg.norm(n); a = P[q]; x0, x1, y0, y1 = a[:, 0].min() + .01, a[:, 0].max() - .01, a[:, 1].min() + .01, a[:, 1].max() - .01; far = (a @ n).max() + .002; print('slate', x0, x1, y0, y1, n)
corner = lambda x, y: (x, y, (far - n[0] * x - n[1] * y) / n[2]); X, Y, S = SQUARE['menu']; uv = lambda u, v: ((X + u * S) / 8, 1 - (Y + (1 - v) * S) / 8); quad = [(corner(x0, y0), uv(0, 0)), (corner(x1, y0), uv(1, 0)), (corner(x1, y1), uv(1, 1)), (corner(x0, y1), uv(0, 1))]; quad = [quad[i] for i in (0, 1, 2, 0, 2, 3)]
keep('slate', 'raw', board, [np.array([p for p, _ in quad]), np.tile(n, (6, 1)), np.array([u for _, u in quad]), np.zeros((6, 2))])
# five crates lean towards whoever buys, full of fruit; behind them baskets, a jug and a lantern
crates, goods = [], []; lean = .2; c, s = math.cos(lean), math.sin(lean)
for k, (folder, size, nx, nz) in enumerate((('food_apple_01', 1.05, 4, 3), ('food_lime_01', 1.25, 6, 4), ('food_pomegranate_01', 1, 4, 3), ('food_pears_asian_01', 1.15, 0, 0), ('food_apple_01', 1.05, 4, 3))):
    x0 = -1.2 + k * .56; base = (x0, 1.085, .88); crates.append(moved(own('crate'), *base, tilt=lean)); fruit = raw(folder)
    if not nx: fruits = [(dx, .03 + .045 * up, dz, t) for up in (0, 1) for dx, dz, t in ((-.15, .02, 0), (0, -.03, 1.2), (.15, .03, 2.5))]
    else: fruits = [((i - (nx - 1 - up) / 2) * .44 / nx, .025 + up * .3 / nx / 1.2, (j - (nz - 1 - up) / 2) * .3 / nz, rng.random() * 6.3) for up in (0, 1) for i in range(nx - up) for j in range(nz - up)]
    for dx, dy, dz, t in fruits: dx, dz = dx + rng.normal() * .004, dz + rng.normal() * .004; goods.append(moved(fruit, base[0] + dx, base[1] + dy * c - dz * s, base[2] + dy * s + dz * c, t, size * rng.uniform(.92, 1.08), lean))
keep('crates', 'own', *crates); basket = raw('wicker_basket_01')
goods += [moved(basket, -1.1, 1.363, -.97, .1, 1.1), moved(basket, -.55, 1.363, -.98, -.15, 1.1), moved(raw('jug_01'), .15, 1.363, -.97, .6), moved(raw('jug_01'), .5, 1.363, -.95, 2.2, .85), moved(raw('wooden_lantern_01'), 1.15, 1.363, -.97, .2), moved(raw('wooden_lantern_01'), 1.53, 1.046, .78, .3, .8), moved(basket, .9, 1.813, -.97, 0, 1.2), moved(raw('cardboard_box_01'), -.9, 1.813, -.97, 1.5, .9)]
keep('goods', 'raw', *goods)
# the stage and its band
for n in ('deck', 'rig', 'rigLight', 'sheet'): keep(n, 'own', own(n))
TOP = .98; on = lambda name, k, x, y, z, yaw=0, tilt=0: moved(raw(name), x, TOP + y, z, yaw, k, tilt); stand = on('microphone-stand', .83, 0, 0, 1.45, math.pi / 2); tip = stand[0][stand[0][:, 2] < stand[0][:, 2].min() + .03].mean(0)
band = [on('drum-kit', .95, .05, .25, -.95), stand, moved(raw('handheld-stage-microphone', foot=False), *(tip + (0, .01, -.02)), 0, .1, -1.1), on('guitar-amplifier', .38, -2.35, 0, -1), on('electric-guitar', .53, -2.3, .02, -.62, .1, -.2), on('guitar-amplifier', .42, 2.35, 0, -1, -.15), on('bass-guitar', .6, 2.3, .02, -.58, -.2, -.2),
        on('synthesizer-keyboard', .52, -3.05, .7, .35, .5), *(on('studio-monitor-speaker', .3, x, .02, 2.1, math.pi, -.7) for x in (-1.3, 1.3)), *(on('studio-monitor-speaker', .6, s * 4.0, h, 1.75, -s * .12) for s in (-1, 1) for h in (0, 1.15))]
keep('band', 'raw', *band)
write(TO / 'plaza.glb', out, unit=5000)
for name, a, q in (('own', data['own_hue'], 82), ('own-n', data['own_fine'], 84), ('raw', hue, 82), ('raw-n', fine, 84)):
    f = TO / f'{name}.webp'; Image.fromarray(a).save(f, quality=q, method=6, use_sharp_yuv=True); print(f.name, f.stat().st_size)
