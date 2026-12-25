"""Step 1: lays the hand of the kit over the old hand of the game, which the skeletons were made for, and turns it into the frame all further steps work in:
x from the wrist to the middle knuckle, y out of the back of the hand, z towards the thumb; millimetres, wrist at 0.

Usage: kit.py   (HANDS_KIT: folder with the files of the kit, see README.md)   ->   frame.npz
"""
import base64, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.spatial import cKDTree
from paths import SCULPT, kit, work


def gltf(path):
    """points, triangles and texture coordinates of the only mesh in a glTF file with everything inside, and its joints as they lie at rest"""
    j = json.load(open(path)); bufs = [base64.b64decode(b['uri'].split(',')[1]) for b in j['buffers']]
    T = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(bufs[v['buffer']], T[a['componentType']], a['count'] * C[a['type']], o).reshape(a['count'], -1)
    p = j['meshes'][0]['primitives'][0]; sk = j['skins'][0]; inverse = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    joints = {j['nodes'][a]['name'][:-2]: np.linalg.inv(m)[:3, 3] for a, m in zip(sk['joints'], inverse)}
    return acc(p['attributes']['POSITION']).astype(float), acc(p['indices']).reshape(-1, 3).astype(int), acc(p['attributes']['TEXCOORD_0']).astype(float), joints


def weld(P, tol=1e-6):
    """points that share a place are one: the first of each, and which one every point belongs to"""
    _, first, inv = np.unique(np.round(P / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True); return P[first], inv.ravel()


def register():
    """turn, size and shift that lay the kit over the old left hand of the men"""
    P = gltf(kit('hand_l.gltf'))[0]; P = weld(P)[0]; z = np.load(os.path.join(SCULPT, 'hands.npz')); at = dict(zip(z['m_names'], z['m_at'])); I = z['m_I']; old = z['m_P'].astype(float)
    used = np.unique(I[(old[I][:, :, 0] > 0).all(1)]); old = weld(old[used] - at['hand_l'])[0]
    # both start with their axes on each other, then every point goes to its nearest neighbour again and again
    al = at['middle_03_l'] - at['hand_l']; al /= np.linalg.norm(al); ac = at['index_01_l'] - at['pinky_01_l']; ac -= al * (ac @ al); ac /= np.linalg.norm(ac)
    ga, gc = np.array([0, 0, -1.0]), np.array([0, 1.0, 0])
    R = np.stack([al, ac, np.cross(al, ac)], 1) @ np.stack([ga, gc, np.cross(ga, gc)], 1).T; s = 1.0; t = old[(old @ al).argmax()] - R @ P[(P @ ga).argmax()]; tree = cKDTree(old)
    for _ in range(200):
        d, i = tree.query((P * s) @ R.T + t); w = d < np.quantile(d, 0.85); a = P[w]; b = old[i[w]]; ca, cb = a.mean(0), b.mean(0); u, sv, vt = np.linalg.svd((a - ca).T @ (b - cb))
        R = vt.T @ np.diag([1, 1, np.sign(np.linalg.det(vt.T @ u.T))]) @ u.T; s = sv.sum() / ((a - ca) ** 2).sum(); t = cb - s * R @ ca
    d, _ = tree.query((P * s) @ R.T + t); print('size %.4f, away from the old hand (half / nine tenths / all):' % s, (np.quantile(d, [0.5, 0.9, 1]) * 1000).round(1), 'mm'); return R, s, t


if __name__ == '__main__':
    R, s, t = register(); there = lambda p: (p * s) @ R.T + t; P, F, U, J = gltf(kit('Hand_Nails_L.gltf')); P, inv = weld(P); J = {k: there(v) for k, v in J.items()}
    x = J['Middle_Proximal'] - J['Wrist']; x /= np.linalg.norm(x); z = J['Index_Proximal'] - J['Little_Proximal']; z -= x * (z @ x); z /= np.linalg.norm(z)
    M = np.stack([x, np.cross(z, x), z], 1)
    L = there(P) @ M * 1000; np.savez(work('frame.npz'), M=M, L=L, T=inv[F], U=U[F], R=R, s=s, t=t)
    print(len(L), 'points,', len(F), 'triangles, from', L.min(0).round(1), 'to', L.max(0).round(1))
