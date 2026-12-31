"""
Puts what cast.py has made where the game reads it: `python -I tools/domes/pack.py <folder> public/assets/domes religion virtue [more]`.
All models in one file, figures.glb, or in one with the name of the only one there is, with whole numbers instead of real ones (KHR_mesh_quantization), and the sheets as webp. Needs Pillow and numpy.
"""
import json, os, site, struct, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image

src, out, *names = sys.argv[1:]; os.makedirs(out, exist_ok=True)
KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}; data = bytearray(); views, acc, meshes, nodes = [], [], [], []


def put(a, kind, comp, norm=False, index=False, span=False):
    while len(data) % 4: data.append(0)
    n = a.shape[1] if a.ndim > 1 else 1; row = a.dtype.itemsize * n; wide = -(-row // 4) * 4 if not index else row; raw = np.zeros((len(a), wide), np.uint8); raw[:, :row] = np.frombuffer(np.ascontiguousarray(a).tobytes(), np.uint8).reshape(len(a), row)
    views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': raw.size, 'target': 34963 if index else 34962, **({} if index else {'byteStride': wide})}); data.extend(raw.tobytes()); acc.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': kind, **({'normalized': True} if norm else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if span else {})}); return len(acc) - 1


for name in names:
    b = open(f'{src}/{name}.glb', 'rb').read(); l = struct.unpack('<I', b[12:16])[0]; doc = json.loads(b[20:20 + l]); at = 28 + l
    def get(i): a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; n = WIDE[a['type']]; assert 'byteStride' not in v; return np.frombuffer(b, KIND[a['componentType']], a['count'] * n, at + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n) / (1 if not a.get('normalized') else {5121: 255, 5123: 65535}[a['componentType']])
    for node in doc['nodes']:
        assert not {'rotation', 'scale', 'matrix', 'translation'} & set(node), node; p = doc['meshes'][node['mesh']]['primitives'][0]; a = p['attributes']; P, N = get(a['POSITION']), get(a['NORMAL']); mid = (P.max(0) + P.min(0)) / 2; half = float(np.abs(P - mid).max()) * 1.0001; q = {}
        q['POSITION'] = put(np.round((P - mid) / half * 32767).astype(np.int16), 'VEC3', 5122, True, span=True); q['NORMAL'] = put(np.round(N / np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None] * 127).astype(np.int8), 'VEC3', 5120, True)
        if 'TEXCOORD_0' in a: q['TEXCOORD_0'] = put(np.round(np.clip(get(a['TEXCOORD_0']), 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, True)
        if 'TEXCOORD_1' in a: q['TEXCOORD_1'] = put(np.round(np.clip(get(a['TEXCOORD_1']), 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, True)
        if 'COLOR_0' in a: q['COLOR_0'] = put(np.round(np.clip(get(a['COLOR_0'])[:, :4], 0, 1) * 255).astype(np.uint8), 'VEC4', 5121, True)
        i = get(p['indices']).astype(np.uint32)[:, 0]; big = len(P) > 65535; ix = put(i if big else i.astype(np.uint16), 'SCALAR', 5125 if big else 5123, index=True); meshes.append({'name': node['name'], 'primitives': [{'attributes': q, 'indices': ix}]}); nodes.append({'name': node['name'], 'mesh': len(meshes) - 1, 'translation': mid.tolist(), 'scale': [half] * 3}); print(node['name'], len(P), 'corners', len(i) // 3, 'triangles')
        if os.path.exists(pic := f'{src}/{node["name"]}.png'): im = Image.open(pic).convert('RGB'); im.save(f'{out}/{node["name"]}.webp', quality=88, method=6); print('  sheet', im.size, os.path.getsize(f'{out}/{node["name"]}.webp') // 1024, 'kB')
while len(data) % 4: data.append(0)
doc = {'asset': {'version': '2.0', 'generator': 'tools/domes/pack.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]}
j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); file = 'figures.glb' if len(names) > 1 else names[0] + '.glb'; open(f'{out}/{file}', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data); print(file, os.path.getsize(f'{out}/{file}') // 1024, 'kB')
