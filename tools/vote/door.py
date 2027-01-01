"""
The door of the "Hammelsprung": the castle door of Poly Haven (Rico Cilliers, CC0), closed, with its wings around their hinges and its pictures in two.

  python -I tools/vote/door.py <site-packages with numpy, PIL> <folder with large_castle_door.gltf> <work> show      a picture of it
  python -I tools/vote/door.py <site-packages with numpy, PIL> <folder with large_castle_door.gltf> <work> <assets>  door.glb, door.webp (colour, metal), door-n.webp (normal, rough, hollow), and both with -low
"""
import json, sys
sys.path.append(sys.argv[1]); sys.path.insert(0, __file__.replace('\\', '/').rsplit('/', 1)[0])
from pathlib import Path
import numpy as np
from PIL import Image
from glb import write

FROM, WORK, WHAT = Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4]; WORK.mkdir(parents=True, exist_ok=True)
g = json.loads((FROM / 'large_castle_door.gltf').read_text()); data = (FROM / 'large_castle_door.bin').read_bytes()
def read(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = dict(SCALAR=1, VEC2=2, VEC3=3)[a['type']]; kind = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(data, kind, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
meshes = []
for node in g['nodes']:
    p = g['meshes'][node['mesh']]['primitives'][0]; at = p['attributes']; name = node['name'].rsplit('_', 1)[1]
    meshes.append((name, dict(POSITION=read(at['POSITION']).astype(float), NORMAL=read(at['NORMAL']).astype(float), TEXCOORD_0=read(at['TEXCOORD_0']).astype(float)), read(p['indices']).reshape(-1, 3).astype(int), np.array(node.get('translation', (0, 0, 0)))))
    uv = meshes[-1][1]['TEXCOORD_0']; print(name, len(uv), len(meshes[-1][2]), 'hinge', meshes[-1][3], 'uv', uv.min(0), uv.max(0))
pic = lambda k: Image.open(FROM / 'textures' / f'large_castle_door_{k}_2k.jpg').convert('RGB')
diff, nor, arm = (np.asarray(pic(k)) for k in ('diff', 'nor_gl', 'arm'))

if WHAT == 'show':
    W = 700; out = []
    for side in (1, -1):
        im = np.zeros((W, W, 3)); far = np.full((W, W), -np.inf); r = np.random.default_rng(2)
        for name, a, F, hinge in meshes:
            P, N, U = (a[k] for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); P = P + hinge; w = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); t = r.choice(len(F), 900000, p=w / w.sum()); u = r.random((len(t), 2)); u = np.where(u.sum(1, keepdims=True) > 1, 1 - u, u); k = np.c_[1 - u.sum(1), u]; mix = lambda A: (A[F[t]] * k[:, :, None]).sum(1)
            p, n, uv = mix(P), mix(N), mix(U) % 1; c = diff[(uv[:, 1] * 2047).astype(int), (uv[:, 0] * 2047).astype(int)] / 255; x = (W / 2 + side * p[:, 0] * 210).astype(int); y = (W - 30 - p[:, 1] * 210).astype(int); z = p[:, 2] * side; o = np.argsort(z); keep = o[(n[o, 2] * side > -.1)]; m = far[y[keep], x[keep]] <= z[keep] + .01
            keep = keep[m]; im[y[keep], x[keep]] = (c * (.35 + .8 * np.clip(n @ np.array([.4 * side, .5, .7 * side]), 0, 1))[:, None])[keep]; far[y[keep], x[keep]] = z[keep]
        out.append(im)
    Image.fromarray((np.clip(np.hstack(out), 0, 1) ** .7 * 255).astype(np.uint8)).save(WORK / 'door.png')
else:
    to = Path(WHAT); write(to / 'door.glb', [(name, a, F) for name, a, F, _ in meshes], unit=10000)
    # never quite see-through: some browsers forget the colour where the alpha is 0
    part = lambda a: (64 + a.astype(float) * 191 / 255).round().astype(np.uint8); colour = np.dstack([diff, part(255 - arm[:, :, 2])]); rest = np.dstack([nor[:, :, 0], nor[:, :, 1], arm[:, :, 1], part(arm[:, :, 0])])
    for name, a, q in (('door', colour, 62), ('door-n', rest, 70)):
        for end, size in (('', 2048), ('-low', 1024)): p = to / f'{name}{end}.webp'; Image.fromarray(a, 'RGBA').resize((size, size), Image.LANCZOS).save(p, quality=q, alpha_quality=40, method=6, exact=True); print(p.name, p.stat().st_size)
