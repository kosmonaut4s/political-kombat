"""Step 6: hands.glb and its three pictures for the game: one left hand in two builds, with the names of its bones and the places of its joints.

Usage: export.py   (OUT_C and OUT_T lead model and pictures somewhere else than into the game)
"""
import json, os, struct, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from build import joints
from cage import J
from paths import HERE, ROOT, SCULPT, work
from relief import normals
from rig import BONES, CUP_AT, CUP_AX, DIGITS, SEG, pose, skin, weights

OUT_C, OUT_T = os.environ.get('OUT_C', f'{ROOT}/public/assets/characters'), os.environ.get('OUT_T', f'{ROOT}/public/assets/textures'); os.makedirs(OUT_C, exist_ok=True)
os.makedirs(OUT_T, exist_ok=True)
z = np.load(work('shape1.npz')); V, F, part, C2 = z['V'], z['F'], z['part'], z['C2']; o, w, *_ = weights(V, F, part); P = dict(np.load(work('builds.npz')))
N = {k: normals(P[k], F) for k in 'mf'}
# bones of the asset: `fore` is the skin inside the sleeve
names = ['hand' if b == 'hand' else 'fore_h' if b == 'fore' else b for b in BONES]
q = F[:, 3] >= 0; T = np.concatenate([F[:, :3], F[q][:, [0, 2, 3]]]); U = np.concatenate([C2[:, :3], C2[q][:, [0, 2, 3]]]); pt = part[np.r_[np.arange(len(F)), np.nonzero(q)[0]]]
order = np.lexsort((np.arange(len(T)), pt == 2)); T, U, pt = T[order], U[order], pt[order]  # nail plates last
key = np.concatenate([T.reshape(-1, 1), np.round(U.reshape(-1, 2) * 65535)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
inv = inv.ravel()
seen = np.argsort(np.argsort(first)); inv = seen[inv]; pick = np.sort(first); src = T.ravel()[pick]; uv = U.reshape(-1, 2)[pick]; tri = inv.reshape(-1, 3)
print(len(src), 'corners', len(tri), 'triangles'); R = 0.25  # the largest whole number of a place stands for so many metres
w8 = np.round(w / w.sum(1, keepdims=True) * 255).astype(int); w8[np.arange(len(w8)), w8.argmax(1)] += 255 - w8.sum(1); j = np.where(w8 > 0, o, 0)
# coarser levels: the triangles are thinned out so that a fist and the spread hand keep their shape as well
BENT = [dict(index=(-3.21, 74.47, 107.29, 64.01), middle=(-6.64, 83.24, 102.7, 64.06), ring=(-7.9, 81.07, 100.53, 61.82), pinky=(-4.13, 94, 108.18, 54.33), thumb=(28.31, 41.7, 82.09, 32.22, 78), cup=15, wrist=(40, -15)),
      dict(index=(14, 2, 10, 4), middle=(1, 2, 8, 4), ring=(-11, 3, 10, 4), pinky=(-25, 4, 13, 5), thumb=(46, 20, 72, 4, 2), cup=0, wrist=(-40, 10))]
tmp = tempfile.mkdtemp(); bent = [skin(P['m'], o, w, pose(p)) for p in BENT]
np.asarray(P['m'][src] / 1000, '<f4').tofile(tmp + '/lod_p.f32'); np.concatenate([N['m'][src]] + [b[src] / 1000 for b in bent], 1).astype('<f4').tofile(tmp + '/lod_a.f32')
tri.astype('<u4').tofile(tmp + '/lod_i.u32')
print(subprocess.run(['node', f'{HERE}/levels.mjs', tmp, str(int((pt != 2).sum())), '0.00018', '0.0005', '0.0012', '0.0026', '0.005'], capture_output=True, text=True, check=True).stdout, end='')
levels = json.load(open(tmp + '/lod_o.json'))


class Glb:
    def __init__(s): s.bin = bytearray(); s.views = []; s.acc = []
    def add(s, a, typ, comp, norm=False, target=34962, stride=None, mm=False):
        while len(s.bin) % 4: s.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(s.bin), 'byteLength': a.nbytes, 'target': target}
        if stride: v['byteStride'] = stride
        s.bin += a.tobytes(); s.views.append(v); d = {'bufferView': len(s.views) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = [int(x) for x in a[:, :3].min(0)], [int(x) for x in a[:, :3].max(0)]
        s.acc.append(d); return len(s.acc) - 1


g = Glb(); pad = lambda a, t: np.pad(a.astype(t), ((0, 0), (0, 1)))
pos = lambda k: g.add(pad(np.round(P[k][src] / 1000 / R * 32767), '<i2'), 'VEC3', 5122, True, stride=8, mm=True)
nor = lambda k: g.add(pad(np.round(N[k][src] * 127), 'i1'), 'VEC3', 5120, True, stride=4)
at = {'POSITION': pos('m'), 'NORMAL': nor('m'), 'TEXCOORD_0': g.add(np.round(uv * 65535).astype('<u2'), 'VEC2', 5123, True),
      'JOINTS_0': g.add(j[src].astype('u1'), 'VEC4', 5121), 'WEIGHTS_0': g.add(w8[src].astype('u1'), 'VEC4', 5121, True), '_SLIM': pos('f'), '_SLIMNORMAL': nor('f')}
# the frame of the hand in the rest pose of both skeletons, from the finger joints of the old hand
M = np.load(work('frame.npz'))['M']; t = json.load(open(f'{SCULPT}/template_rig.json'))


def rest(k):
    at = {}
    for y in t[k]['bones']: at[y['name']] = np.array(y['t'], float) + (at[y['parent']] if y['parent'] else 0)
    return at


rm, rf = rest('m'), rest('f'); fj = [f'{f}_0{k}_l' for f in DIGITS for k in (1, 2, 3)]; A = np.stack([rm[x] - rm['hand_l'] for x in fj]); B = np.stack([rf[x] - rf['hand_l'] for x in fj])
H = A.T @ B; u_, s_, vt = np.linalg.svd(H); Rf = vt.T @ np.diag([1, 1, np.sign(np.linalg.det(vt.T @ u_.T))]) @ u_.T
print('female rest turned by %.1f degrees' % np.degrees(np.arccos((np.trace(Rf) - 1) / 2)), 'left over mm', (np.linalg.norm(A @ Rf.T * (np.linalg.norm(B) / np.linalg.norm(A)) - B, axis=1) * 1000).round(1).max())
frame = {'m': M, 'f': Rf @ M}
SEGR = {f: [SEG[f][k] for k in range(3)] for f in DIGITS}
rot = lambda m: [round(float(x), 6) for x in m.ravel()]
extra = {'bones': names, 'length': round(float(P['m'][:, 0].max() - J['hand'][0]), 2), 'range': R, 'frame': {k: rot(v) for k, v in frame.items()},
         'joints': {k: {n: [round(float(x), 3) for x in v] for n, v in joints(m).items()} for k, m in (('m', 1.0), ('f', 0.0))},
         'turn': {f: [rot(x) for x in SEGR[f]] for f in DIGITS}, 'cup': {'at': CUP_AT.tolist(), 'axis': [round(float(x), 6) for x in CUP_AX]}}
extra['off'] = [0] + [l['off'] for l in levels]
pr = [{'attributes': at, 'indices': g.add(np.asarray(i, '<u2').ravel(), 'SCALAR', 5123, target=34963)} for i in [tri] + [l['list'] for l in levels]]
js = {'asset': {'version': '2.0', 'generator': 'political-kombat hands/export.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
      'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'hands', 'mesh': 0, 'extras': extra}], 'meshes': [{'name': 'hands', 'primitives': pr}], 'accessors': g.acc,
      'bufferViews': g.views, 'buffers': [{'byteLength': (len(g.bin) + 3) // 4 * 4}]}
jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4); bb = bytes(g.bin) + b'\0' * (-len(g.bin) % 4)
open(f'{OUT_C}/hands.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(bb)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(bb), 0x004E4942) + bb)
# textures: share of the tone of the skin, relief, roughness (green, as in the pictures of the figures)
x = np.load(work('skin.npz')); enc = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055); TONE = 0.6


def save(im, k, s, ql):
    Image.fromarray(np.clip(im + 0.5, 0, 255).astype(np.uint8)).resize((s, s), Image.LANCZOS).save(f'{OUT_T}/hands_{k}.webp', quality=ql, method=6)
    return os.path.getsize(f'{OUT_T}/hands_{k}.webp') // 1024


ro = x['rough']; mask = np.zeros((*ro.shape, 3)); mask[..., 1] = ro * 255
print('glb', os.path.getsize(f'{OUT_C}/hands.glb') // 1024, 'KB textures', save(enc(np.clip(x['ratio'] * TONE, 0, 1)) * 255, 'c', 1024, 84), save(x['normal'] * 127.5 + 127.5, 'n', 1024, 82), save(mask, 'm', 512, 72), 'KB')
