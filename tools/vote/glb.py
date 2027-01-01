"""A glb with whole numbers in it, as the other models of the game have them (tools/blender/kit.py does the same out of Blender)."""
import json, struct
import numpy as np


def write(path, meshes, unit=12000):
    """`meshes`: name, what every corner has (POSITION in metres, NORMAL, TEXCOORD_0 and numbers from 0 to 1 with names of their own), triangles."""
    data, views, accessors, out, nodes = bytearray(), [], [], [], []
    def put(a, kind, target, **more):
        while len(data) % 4: data.append(0)
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes, target=target, **({'byteStride': a.itemsize * a.shape[1]} if target == 34962 else {}))); data.extend(a.tobytes())
        accessors.append(dict(bufferView=len(views) - 1, componentType={'i2': 5122, 'i1': 5120, 'u1': 5121, 'u2': 5123}[a.dtype.str[1:]], count=len(a), type=kind, **more)); return len(accessors) - 1
    for name, has, F in meshes:
        n = len(has['POSITION']); assert n < 65536, (name, n); z = np.zeros((n, 1)); at = {}
        for key, a in has.items():
            if key == 'POSITION': q = (a * unit).round().astype('<i2'); assert abs(a * unit).max() < 32767, name; at[key] = put(np.c_[q, z].astype('<i2'), 'VEC3', 34962, min=q.min(0).tolist(), max=q.max(0).tolist())
            elif key == 'NORMAL': at[key] = put(np.c_[a * 127, z].round().astype('i1'), 'VEC3', 34962, normalized=True)
            elif key == 'TEXCOORD_0': at[key] = put((np.clip(a, 0, 1) * 65535).round().astype('<u2'), 'VEC2', 34962, normalized=True)
            else: at[key] = put((np.clip(a, 0, 1) * 255).round().astype('u1'), 'VEC4', 34962, normalized=True)
        # neighbours one after the other: the card keeps the last corners
        out.append(dict(name=name, primitives=[dict(attributes=at, indices=put(F.ravel().astype('<u2')[:, None], 'SCALAR', 34963))])); nodes.append(dict(name=name, mesh=len(out) - 1, scale=[1 / unit] * 3))
    while len(data) % 4: data.append(0)
    j = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=out, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(data))]), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data)); print('WROTE', path, path.stat().st_size)
