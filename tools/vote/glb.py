"""A glb with whole numbers in it, as the other models of the game have them (tools/blender/kit.py does the same out of Blender)."""
import json, struct
import numpy as np


def write(path, meshes, unit=12000):
    """`meshes`: name, what every corner has (POSITION in metres, NORMAL, TEXCOORD_0 and numbers from 0 to 1 with names of their own; whole ones from 0 to 255 in _PART), triangles, and what else is to be known of it."""
    data, views, accessors, out, nodes = bytearray(), [], [], [], []
    def put(a, kind, target, **more):
        while len(data) % 4: data.append(0)
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes, target=target, **({'byteStride': a.itemsize * a.shape[1]} if target == 34962 else {}))); data.extend(a.tobytes())
        accessors.append(dict(bufferView=len(views) - 1, componentType={'i2': 5122, 'i1': 5120, 'u1': 5121, 'u2': 5123}[a.dtype.str[1:]], count=len(a), type=kind, **more)); return len(accessors) - 1
    for name, has, F, *more in meshes:
        n = len(has['POSITION']); assert n < 65536, (name, n); z = np.zeros((n, 1)); at = {}
        for key, a in has.items():
            if key == 'POSITION': q = (a * unit).round().astype('<i2'); assert abs(a * unit).max() < 32767, name; at[key] = put(np.c_[q, z].astype('<i2'), 'VEC3', 34962, min=q.min(0).tolist(), max=q.max(0).tolist())
            elif key == 'NORMAL': at[key] = put(np.c_[a * 127, z].round().astype('i1'), 'VEC3', 34962, normalized=True)
            elif key == 'TEXCOORD_0': at[key] = put((np.clip(a, 0, 1) * 65535).round().astype('<u2'), 'VEC2', 34962, normalized=True)
            elif key == '_PART': at[key] = put(a.round().astype('u1'), 'VEC4', 34962)
            else: at[key] = put((np.clip(a, 0, 1) * 255).round().astype('u1'), 'VEC4', 34962, normalized=True)
        # neighbours one after the other: the card keeps the last corners
        out.append(dict(name=name, primitives=[dict(attributes=at, indices=put(F.ravel().astype('<u2')[:, None], 'SCALAR', 34963))])); nodes.append(dict(name=name, mesh=len(out) - 1, scale=[1 / unit] * 3, **(dict(extras=more[0]) if more else {})))
    while len(data) % 4: data.append(0)
    j = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=out, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(data))]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data)); print('WROTE', path, path.stat().st_size)


def load(path):
    """Every part of a file: what its corners have, its triangles, the number of its material."""
    b = path.read_bytes()
    if path.suffix == '.glb': n = struct.unpack_from('<I', b, 12)[0]; g, data = json.loads(b[20:20 + n]), b[28 + n:]
    else: g = json.loads(b); data = (path.parent / g['buffers'][0]['uri']).read_bytes()
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = dict(SCALAR=1, VEC2=2, VEC3=3)[a['type']]; kind = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
        return np.frombuffer(data, kind, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    for node in g['nodes']:
        if 'mesh' not in node: continue
        assert 'rotation' not in node and 'scale' not in node and 'matrix' not in node, node
        for p in g['meshes'][node['mesh']]['primitives']: at = p['attributes']; yield node['name'], p.get('material', 0), read(at['POSITION']).astype(float) + np.array(node.get('translation', (0, 0, 0))), read(at['NORMAL']).astype(float), read(at['TEXCOORD_0']).astype(float), read(p['indices']).reshape(-1, 3).astype(int)


def paint(to, name, diff, nor, arm, dots=1024):
    """Two pictures: colour and metal, and (-n) normal, rough and hollow; both also at half the size (-low)."""
    from PIL import Image
    # never quite see-through: some browsers forget the colour where the alpha is 0
    part = lambda a: (64 + a.astype(float) * 191 / 255).round().astype(np.uint8); colour = np.dstack([diff, part(255 - arm[:, :, 2])]); rest = np.dstack([nor[:, :, 0], nor[:, :, 1], arm[:, :, 1], part(arm[:, :, 0])])
    for file, a, q in ((name, colour, 74), (f'{name}-n', rest, 78)):
        for end, size in (('', dots), ('-low', dots // 2)): p = to / f'{file}{end}.webp'; Image.fromarray(a, 'RGBA').resize((size, size), Image.LANCZOS).save(p, quality=q, alpha_quality=40, method=6, exact=True); print(p.name, p.stat().st_size)
