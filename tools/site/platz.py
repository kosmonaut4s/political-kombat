# python -I tools/site/platz.py src/world/view/site public/assets/works: what the building sites on Alexanderplatz need out of site.glb and its four sheets, on one sheet half as fine; needs Pillow and numpy
import json, site, struct, sys; sys.path.append(site.getusersitepackages())
from pathlib import Path; import numpy as np; from PIL import Image
SRC, OUT = map(Path, sys.argv[1:]); BIG, SIDE, GAP = 4096, 2048, 4
# `raw`: the free models lie in squares of the sheet (column, row, width in quarters of 1024, as in sheets.py), the others in many small islands
RAW = {'lights': (8, 0, 4), 'mixer': (4, 0, 4), 'mixer-drum': (4, 0, 4), 'gravel': (8, 4, 4), 'spool': (8, 8, 4), 'generator': (0, 12, 4), 'barrow': (12, 0, 4), 'cone': None, 'cement': (8, 14, 2), 'toolbox': (10, 14, 2)}
OWN = ['fence', 'lamp', 'frame', 'post', 'foot', 'bay', 'brace', 'brace2', 'ladder', 'spot']
b = (SRC / 'site.glb').read_bytes(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); data = b[28 + n:]
KIND = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2'}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def read(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = np.dtype(KIND[a['componentType']]); w = WIDE[a['type']]; step = v.get('byteStride', w * t.itemsize); at = v['byteOffset'] + a.get('byteOffset', 0)
    return np.ndarray((a['count'], step // t.itemsize), t, data, at)[:, :max(w, step // t.itemsize)].copy()   # with what fills a row up
nodes = {o['name']: o for o in g['nodes']}
def square(name):
    if RAW[name]: c, r, w = RAW[name]; return c * 256, r * 256, w * 256
    uv = read(g['meshes'][nodes[name]['mesh']]['primitives'][0]['attributes']['TEXCOORD_0']) / 65535 * BIG; lo, hi = uv.min(0), uv.max(0); w = 256
    while (lo // w != np.ceil(hi / w) - 1).any(): w *= 2
    return int(lo[0] // w * w), int(lo[1] // w * w), w
def isles(uv, idx):
    """Which corner belongs to which island of the sheet: what shares a point of it hangs together."""
    _, one = np.unique(uv, axis=0, return_inverse=True); one = one.ravel(); up = np.arange(one.max() + 1)
    def root(i):
        while up[i] != i: up[i] = up[up[i]]; i = up[i]
        return i
    for a, c, d in one[idx.reshape(-1, 3)]: r = root(a); up[root(c)] = r; up[root(d)] = r
    return np.array([root(i) for i in one])
rects, users = [], {}   # rects: (sheet, x, y, w, h) in whole points of the large sheet
for name in [*RAW, *OWN]:
    p = g['meshes'][nodes[name]['mesh']]['primitives'][0]; uv = read(p['attributes']['TEXCOORD_0'])[:, :2] / 65535 * BIG
    if name in RAW: x, y, w = square(name); r = ('raw', x, y, w, w); rects += [r] if r not in rects else []; users[name] = np.full(len(uv), rects.index(r)); continue
    of = isles(uv, read(p['indices'])[:, 0]); mine = np.zeros(len(uv), int)
    for k in np.unique(of): q = uv[of == k]; lo = np.floor(q.min(0) / 2).astype(int) * 2 - GAP; hi = np.ceil(q.max(0) / 2).astype(int) * 2 + GAP; mine[of == k] = len(rects); rects.append(('own', *lo, *(hi - lo)))
    users[name] = mine
# laid down in rows, the highest first
put = {}; x = y = row = 0
for i in sorted(range(len(rects)), key=lambda i: (-rects[i][4], -rects[i][3])):
    w, h = rects[i][3] // 2, rects[i][4] // 2
    if x + w > SIDE: x, y, row = 0, y + row, 0
    put[i] = (x, y); x += w; row = max(row, h)
print('islands', len(rects), 'filled up to', y + row, 'of', SIDE); assert y + row <= SIDE
OUT.mkdir(parents=True, exist_ok=True)
for end, back, q in (('', (60, 60, 60), 82), ('-n', (128, 128, 200), 84)):
    # the first row of the file is the top of the picture, and the places on the sheet count from below
    src = {k: Image.open(SRC / f'{k}{end}.webp').transpose(Image.FLIP_TOP_BOTTOM) for k in ('own', 'raw')}; im = Image.new('RGB', (SIDE, SIDE), back)
    for i, (k, a, c, w, h) in enumerate(rects): im.paste(src[k].crop((a, c, a + w, c + h)).resize((w // 2, h // 2), Image.BOX), put[i])
    im.transpose(Image.FLIP_TOP_BOTTOM).save(OUT / f'works{end}.webp', quality=q, method=6)
views, accessors, meshes, out, chunks = [], [], [], [], []; at = 0
def add(a, old, target):
    global at; raw = a.tobytes(); pad = -len(raw) % 4; views.append(dict(buffer=0, byteOffset=at, byteLength=len(raw), target=target, **({'byteStride': a.shape[1] * a.itemsize} if target == 34962 else {}))); chunks.append(raw + bytes(pad)); at += len(raw) + pad
    accessors.append({**{k: v for k, v in old.items() if k != 'byteOffset'}, 'bufferView': len(views) - 1}); return len(accessors) - 1
for name in [*RAW, *OWN]:
    p = g['meshes'][nodes[name]['mesh']]['primitives'][0]; new = {}
    for key, i in p['attributes'].items():
        a = read(i)
        if key == 'TEXCOORD_0': from_ = np.array([r[1:3] for r in rects])[users[name]]; to = np.array([put[i] for i in range(len(rects))])[users[name]]; a[:, :2] = np.round(np.clip(((a[:, :2] / 65535 * BIG - from_) / 2 + to) / SIDE, 0, 1) * 65535)
        new[key] = add(a, g['accessors'][i], 34962)
    meshes.append(dict(name=name, primitives=[dict(attributes=new, indices=add(read(p['indices']), g['accessors'][p['indices']], 34963))])); o = {**nodes[name], 'mesh': len(meshes) - 1}; o['extras'] = {**o['extras'], 'sheet': 'own'}; out.append(o)
j = json.dumps({**g, 'scenes': [dict(nodes=list(range(len(out))))], 'nodes': out, 'meshes': meshes, 'accessors': accessors, 'bufferViews': views, 'buffers': [dict(byteLength=at)]}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); data = b''.join(chunks)
(OUT / 'works.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data)
print({f.name: f.stat().st_size for f in OUT.iterdir()})
